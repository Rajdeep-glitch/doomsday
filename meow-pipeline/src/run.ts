import { db } from './db/client';
import { companies, crawlJobs, detections, jobPosts, technologies } from './db/schema';
import { eq, inArray, and } from 'drizzle-orm';
import { generateDedupeHash } from './dedup';
import { aggregateConfidence } from './confidence';
import * as sources from './sources';
import { loadAllTechnologies, detectGeneric } from './detectors/generic';
import { detectFromDns, DirectDetection } from './sources/dnsLookup';
import { detectFromWebsite } from './sources/httpHeaders';
import { enrichCompanyCountry, enrichCompanyName } from './sources/enrichCompany';
import { ssrfCheck, SafeFetchError, classifyError } from './fetch';

// Global safety-net handlers — prevent rare async errors from crashing the process
process.on('uncaughtException', (err) => {
  console.error('Uncaught exception (continuing):', err);
});
process.on('unhandledRejection', (err) => {
  console.error('Unhandled rejection (continuing):', err);
});

const PER_COMPANY_TIMEOUT_MS = 60000;

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: NodeJS.Timeout;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new SafeFetchError('timeout', `${label} exceeded ${ms}ms`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer!));
}

const fetchers = [
  sources.fetchGreenhouse,
  sources.fetchLever,
  sources.fetchAshby,
  sources.fetchWorkable,
  sources.fetchCareerPage
];

/**
 * Normalise a string to lowercase alphanumeric only, for self-reference comparison.
 */
function normalise(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]/g, '');
}

/**
 * Returns true if the technology name is self-referential to the company
 * (i.e. the tech name appears inside the company domain or company name).
 * Skip writing such detections.
 */
function isSelfReference(
  techName: string,
  companyDomain: string,
  companyName: string | null
): boolean {
  const tech = normalise(techName);
  if (!tech) return false;
  const domain = normalise(companyDomain);
  const name = normalise(companyName ?? '');
  return domain.includes(tech) || (name.length > 0 && name.includes(tech));
}

async function getOrInsertTechnology(name: string, category: string) {
  const existing = await db.query.technologies.findFirst({
    where: eq(technologies.name, name)
  });
  if (existing) return existing.id;

  const [inserted] = await db.insert(technologies).values({ name, category })
    .onConflictDoUpdate({ target: technologies.name, set: { name } })
    .returning();
  return inserted.id;
}

/**
 * Insert a detection, or if one already exists for (companyId, technologyId),
 * update confidence if higher and increment corroboratedSources.
 */
async function upsertDetection(
  companyId: string,
  technologyId: string,
  confidence: number,
  evidence: any[],
  sourceType: string
) {
  const existing = await db.query.detections.findFirst({
    where: and(
      eq(detections.companyId, companyId),
      eq(detections.technologyId, technologyId)
    )
  });

  if (existing) {
    // Merge evidence (cap at 5), update confidence if new is higher, bump corroborated count
    const mergedEvidence = [...(existing.evidence ?? []), ...evidence].slice(0, 5);
    const newConfidence = Math.max(existing.confidence, confidence);
    const newCorroborated = existing.corroboratedSources + 1;

    await db.update(detections)
      .set({
        confidence: newConfidence,
        evidence: mergedEvidence,
        corroboratedSources: newCorroborated,
        detectedAt: new Date(),
      })
      .where(eq(detections.id, existing.id));
  } else {
    await db.insert(detections).values({
      companyId,
      technologyId,
      confidence,
      evidence,
      sourceType,
      corroboratedSources: 1,
    });
  }
}

async function insertDirectDetections(
  companyId: string,
  companyDomain: string,
  companyName: string | null,
  directDetections: DirectDetection[]
) {
  for (const det of directDetections) {
    // Self-reference guard
    if (isSelfReference(det.technology, companyDomain, companyName)) {
      console.log(`  ⚠️  Skipping self-reference: "${det.technology}" for ${companyDomain}`);
      continue;
    }
    const techId = await getOrInsertTechnology(det.technology, det.category);
    await upsertDetection(companyId, techId, det.confidence, det.evidence, det.sourceType);
  }
}

async function run() {
  console.log("Starting pipeline...");
  const allTechs = await loadAllTechnologies();
  console.log(`Loaded ${allTechs.length} technologies from database.`);

  // Fetch ALL pending jobs — no limit
  const pendingJobs = await db.query.crawlJobs.findMany({
    where: eq(crawlJobs.status, 'pending')
  });
  console.log(`Found ${pendingJobs.length} pending jobs.`);

  for (const job of pendingJobs) {
    try {
      await db.update(crawlJobs).set({ status: 'running', attempts: job.attempts + 1 }).where(eq(crawlJobs.id, job.id));

      const company = await db.query.companies.findFirst({
        where: eq(companies.id, job.companyId)
      });
      if (!company) throw new Error("Company not found");

      console.log(`\nProcessing company: ${company.domain}`);
      const domain = company.domain;

      // SSRF protection — verify domain resolves to a public IP before any network operations
      await ssrfCheck(domain);

      await withTimeout((async () => {

      // 1. Run direct detectors (DNS & Website)
      console.log('  Running DNS lookup...');
      const dnsDetections = await detectFromDns(domain);
      await insertDirectDetections(company.id, domain, company.name, dnsDetections);
      console.log(`  Found ${dnsDetections.length} DNS detections.`);

      console.log('  Running Website check...');
      const webDetections = await detectFromWebsite(domain);
      await insertDirectDetections(company.id, domain, company.name, webDetections);
      console.log(`  Found ${webDetections.length} Website detections.`);

      // 1b. Enrich country and name if not already set
      if (!company.country) {
        console.log('  Enriching company country...');
        const enrich = await enrichCompanyCountry(domain, company.name ?? undefined);
        if (enrich) {
          await db.update(companies).set({
            country: enrich.country,
            countrySource: enrich.source,
          }).where(eq(companies.id, company.id));
          console.log(`  Country: ${enrich.country} (via ${enrich.source})`);
        } else {
          console.log('  Country: not resolved');
        }
      }

      if (!company.name) {
        console.log('  Enriching company name...');
        const name = await enrichCompanyName(domain);
        if (name) {
          await db.update(companies).set({ name }).where(eq(companies.id, company.id));
          console.log(`  Name: ${name}`);
        } else {
          console.log('  Name: not resolved');
        }
      }

      // 2. Fetch job posts
      const allJobs: sources.JobPost[] = [];
      for (const fetcher of fetchers) {
        const fetched = await fetcher(domain, company.name);
        allJobs.push(...fetched);
      }

      console.log(`  Fetched ${allJobs.length} jobs total.`);

      // Dedup and Insert Job Posts
      const validJobPosts = [];
      for (const j of allJobs) {
        const hash = generateDedupeHash(company.id, j.title, j.rawText);
        const exists = await db.query.jobPosts.findFirst({
          where: eq(jobPosts.dedupeHash, hash)
        });
        if (!exists) {
          const [inserted] = await db.insert(jobPosts).values({
            companyId: company.id,
            sourceUrl: j.sourceUrl,
            sourceType: 'job_board',
            title: j.title,
            rawText: j.rawText,
            postedAt: new Date(j.postedAt),
            dedupeHash: hash
          }).returning();
          validJobPosts.push(inserted);
        }
      }

      // Fetch all posts for this company to run confidence aggregation across ALL
      const companyJobs = await db.query.jobPosts.findMany({
        where: eq(jobPosts.companyId, company.id)
      });

      const techDetections: Record<string, any[]> = {};

      for (const cJob of companyJobs) {
        for (const tech of allTechs) {
          // Self-reference guard at detection-time too
          if (isSelfReference(tech.name, domain, company.name)) {
            continue;
          }

          // Also check if any keyword is self-referential
          let hasSelfRefKeyword = false;
          const keywords = tech.keywords.length > 0 ? tech.keywords : [tech.name];
          for (const keyword of keywords) {
            if (isSelfReference(keyword, domain, company.name)) {
              hasSelfRefKeyword = true;
              break;
            }
          }
          if (hasSelfRefKeyword) {
            continue;
          }

          const res = detectGeneric(
            cJob.rawText,
            cJob.sourceUrl,
            cJob.postedAt ? cJob.postedAt.toISOString() : new Date().toISOString(),
            tech.name,
            keywords,
            tech.regexes
          );
          if (res) {
            if (!techDetections[tech.name]) {
              techDetections[tech.name] = [];
            }
            techDetections[tech.name].push({
              ...res,
              category: tech.category,
              jobTitle: cJob.title
            });
          }
        }
      }

      // Aggregate and Write Detections
      for (const techName of Object.keys(techDetections)) {
        const tech = allTechs.find(t => t.name === techName)!;
        const aggregated = aggregateConfidence(techDetections[techName]);
        if (aggregated) {
          await upsertDetection(company.id, tech.id, aggregated.confidence, aggregated.evidence, 'job_text');
        }
      }

      await db.update(crawlJobs).set({ status: 'done', updatedAt: new Date() }).where(eq(crawlJobs.id, job.id));
      console.log(`  ✅ Completed job for ${company.domain}`);
      })(), PER_COMPANY_TIMEOUT_MS, `Processing ${company.domain}`);
    } catch (e: any) {
      const reason = classifyError(e);
      console.error(`Error processing job ${job.id} (${reason}):`, e.message);
      await db.update(crawlJobs).set({
        status: 'failed',
        lastError: e.message,
        failureReason: reason,
        updatedAt: new Date(),
      }).where(eq(crawlJobs.id, job.id));
    }
  }

  process.exit(0);
}

run().catch(console.error);
