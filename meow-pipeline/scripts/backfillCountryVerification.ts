/**
 * One-time manual backfill script: upgrades existing companies where
 * countrySource is "ip_geolocation" or null, using ccTLD and registry
 * verification to get more accurate country data.
 *
 * Priority for each company:
 *   1. ccTLD domain suffix (fast, no network)
 *   2. Registry verification by company name (UK Companies House, France Sirene, Switzerland Zefix)
 *
 * Only updates if the result is BETTER than current (higher priority source).
 * This is a MANUAL script — run explicitly, not part of the automatic pipeline.
 *
 * Usage: npx tsx scripts/backfillCountryVerification.ts [--preview]
 *   --preview  Show what would change without applying updates
 */

import { db } from '../src/db/client';
import { companies } from '../src/db/schema';
import { eq, or, isNull } from 'drizzle-orm';
import { getCountryFromCcTld } from '../src/sources/enrichCompany';
import { verifyCompanyCountry as verifyFrance } from '../src/sources/verifyFranceSirene';
import { verifyCompanyCountry as verifySwitzerland } from '../src/sources/verifySwissZefix';
import { verifyCompanyCountry as verifyUk } from '../src/sources/verifyUkCompaniesHouse';

const SOURCE_PRIORITY: Record<string, number> = {
  uk_companies_house: 30,
  france_sirene: 30,
  swiss_zefix: 30,
  cctld: 20,
  whois: 10,
  ip_geolocation: 0,
};

interface BackfillResult {
  id: string;
  domain: string;
  name: string | null;
  oldCountry: string | null;
  oldSource: string | null;
  newCountry: string;
  newSource: string;
  confidence: 'high' | 'low';
}

function isCorroborated(
  result: { country: string; source: string; confidence: 'high' | 'low' },
  priorCountry: string | null,
  priorSource: string | null,
): boolean {
  if (result.confidence === 'high') return true;
  if (priorCountry && priorCountry === result.country) return true;
  if (priorSource && (SOURCE_PRIORITY[priorSource] ?? -1) >= SOURCE_PRIORITY.whois) return true;
  return false;
}

async function main() {
  const isPreview = process.argv.includes('--preview');

  console.log('=== Country Verification Backfill ===\n');

  if (isPreview) {
    console.log('Mode: PREVIEW (no changes will be made)\n');
  } else {
    console.log('Mode: LIVE (changes WILL be applied)\n');
  }

  const candidates = await db.select({
    id: companies.id,
    domain: companies.domain,
    name: companies.name,
    country: companies.country,
    countrySource: companies.countrySource,
  })
    .from(companies)
    .where(
      or(
        isNull(companies.country),
        eq(companies.countrySource, 'ip_geolocation')
      )
    );

  console.log(`Companies needing upgrade: ${candidates.length}\n`);

  const upgrades: BackfillResult[] = [];

  for (const c of candidates) {
    const oldPriority = c.countrySource ? (SOURCE_PRIORITY[c.countrySource] ?? -1) : -1;

    // 1. Try ccTLD
    const cctldCountry = getCountryFromCcTld(c.domain);
    if (cctldCountry) {
      if (oldPriority >= SOURCE_PRIORITY.cctld) {
        console.log(`  ~ ${c.domain} (${c.country}) — ccTLD matches but current source is same or better, skipping`);
        continue;
      }
      if (c.country === cctldCountry && c.countrySource === 'ip_geolocation') {
        console.log(`  ~ ${c.domain} (${c.country}) — already matches ccTLD, skipping`);
        continue;
      }
      upgrades.push({
        id: c.id, domain: c.domain, name: c.name,
        oldCountry: c.country, oldSource: c.countrySource,
        newCountry: cctldCountry, newSource: 'cctld',
      });
      console.log(`  ✓ ${c.domain}: ${c.country ?? 'NULL'}${c.countrySource ? ` (${c.countrySource})` : ''} -> ${cctldCountry} (cctld)`);
      continue;
    }

    // 2. Registry verification (requires company name)
    if (!c.name || c.name === 'not resolved') {
      console.log(`  - ${c.domain}: no company name, skipping registry check`);
      continue;
    }

    const verifiers = [
      { label: 'UK Companies House', fn: verifyUk, source: 'uk_companies_house' as const },
      { label: 'France Sirene', fn: verifyFrance, source: 'france_sirene' as const },
      { label: 'Switzerland Zefix', fn: verifySwitzerland, source: 'swiss_zefix' as const },
    ];

    let matched = false;
    for (const { label, fn, source } of verifiers) {
      try {
        const result = await fn(c.name);
        if (result) {
          const newPriority = SOURCE_PRIORITY[source] ?? 0;
          if (oldPriority >= newPriority) {
            console.log(`  ~ ${c.domain} — ${label} matched but current source is same or better, skipping`);
            matched = true;
            break;
          }
          if (isCorroborated(result, c.country, c.countrySource)) {
            upgrades.push({
              id: c.id, domain: c.domain, name: c.name,
              oldCountry: c.country, oldSource: c.countrySource,
              newCountry: result.country, newSource: source,
              confidence: 'high',
            });
            console.log(`  ✓ ${c.domain}: ${c.country ?? 'NULL'}${c.countrySource ? ` (${c.countrySource})` : ''} -> ${result.country} (${source})`);
          } else {
            console.log(`  ? ${c.domain}: ${c.country ?? 'NULL'}${c.countrySource ? ` (${c.countrySource})` : ''} -> ${result.country} (${source}) — LOW CONFIDENCE, needs manual review`);
            upgrades.push({
              id: c.id, domain: c.domain, name: c.name,
              oldCountry: c.country, oldSource: c.countrySource,
              newCountry: result.country, newSource: source,
              confidence: 'low',
            });
          }
          matched = true;
          break;
        }
      } catch {
        continue;
      }
    }

    if (!matched) {
      console.log(`  - ${c.domain}: no ccTLD or registry match`);
    }
  }

  if (upgrades.length === 0) {
    console.log('\nNo upgrades to apply.');
    process.exit(0);
  }

  const highConfidence = upgrades.filter((u) => u.confidence === 'high');
  const lowConfidence = upgrades.filter((u) => u.confidence === 'low');

  console.log(`\n--- Summary ---`);
  console.log(`  Candidates evaluated: ${candidates.length}`);
  console.log(`  Total matches found:  ${upgrades.length}`);
  console.log(`  High confidence:      ${highConfidence.length} (safe to auto-apply)`);
  console.log(`  Low confidence:       ${lowConfidence.length} (needs manual review)`);
  console.log('');

  if (highConfidence.length > 0) {
    console.log(`--- High Confidence Upgrades (${highConfidence.length}) ---`);
    for (const u of highConfidence) {
      console.log(`  ${u.domain}: ${u.oldCountry ?? 'NULL'}${u.oldSource ? ` (${u.oldSource})` : ''} -> ${u.newCountry} (${u.newSource})`);
    }
  }

  if (lowConfidence.length > 0) {
    console.log(`\n--- Low Confidence — Needs Manual Review (${lowConfidence.length}) ---`);
    console.log('  These are Tier 1 exact-name matches with no corroborating prior signal.');
    console.log('  Review each manually before applying:\n');
    for (const u of lowConfidence) {
      console.log(`  ${u.domain}: ${u.oldCountry ?? 'NULL'}${u.oldSource ? ` (${u.oldSource})` : ''} -> ${u.newCountry} (${u.newSource})`);
    }
  }

  if (isPreview) {
    console.log('\nPreview mode — no changes made. Run without --preview to apply.');
    process.exit(0);
  }

  console.log(`\nApplying high-confidence updates...`);
  let updatedCount = 0;
  for (const u of highConfidence) {
    try {
      await db.update(companies)
        .set({
          country: u.newCountry,
          countrySource: u.newSource,
        })
        .where(eq(companies.id, u.id));
      updatedCount++;
    } catch (err) {
      console.error(`  ✗ Failed to update ${u.domain}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  console.log(`\nDone. ${updatedCount}/${highConfidence.length} high-confidence companies updated.`);
  if (lowConfidence.length > 0) {
    console.log(`Skipped ${lowConfidence.length} low-confidence matches — review manually.`);
  }
  process.exit(0);
}

main().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
