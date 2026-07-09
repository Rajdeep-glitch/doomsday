import * as dotenv from 'dotenv';
dotenv.config();

import { db } from '../db/client';
import { companies } from '../db/schema';
import { eq, inArray } from 'drizzle-orm';
import { discoverFromYCombinator } from './ycombinator';
import { discoverFromProductHunt } from './producthunt';
import { discoverFromMcaIndia } from './mcaIndia';
import { discoverFromNorwayBrreg } from './norwayBrreg';
import { discoverFromDenmarkCvr } from './denmarkCvr';
import { discoverFromFinlandPrh } from './finlandPrh';
import { DiscoveredCompany } from './types';

const MEOW_API_URL = process.env.MEOW_API_URL || 'http://localhost:3000';
const DELAY_MS = 500;

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function scanDomain(domain: string, extra?: { country?: string; countrySource?: string }): Promise<boolean> {
  try {
    const res = await fetch(`${MEOW_API_URL}/scan`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ domain }),
      signal: AbortSignal.timeout(10000),
    });

    if (res.ok) {
      const body = await res.json();
      const companyId: string = body.companyId;

      if (extra?.country) {
        await db.update(companies)
          .set({
            country: extra.country,
            countrySource: extra.countrySource || null,
          })
          .where(eq(companies.id, companyId));
      }

      return true;
    }

    const text = await res.text();
    console.error(`  [scan] HTTP ${res.status} for ${domain}: ${text}`);
    return false;
  } catch (err) {
    console.error(`  [scan] Request failed for ${domain}: ${err instanceof Error ? err.message : err}`);
    return false;
  }
}

async function main() {
  console.log('=== Company Discovery Run ===\n');

  // 1. Query existing domains from DB
  const existingRows = await db.select({ domain: companies.domain }).from(companies);
  const existingDomains = new Set(existingRows.map((r) => r.domain));
  console.log(`Existing companies in DB: ${existingDomains.size}`);

  // 2. Run all discovery sources
  const sources: Array<{ label: string; fn: () => Promise<DiscoveredCompany[]> }> = [
    { label: 'Y Combinator', fn: discoverFromYCombinator },
    { label: 'Product Hunt', fn: discoverFromProductHunt },
    { label: 'MCA India', fn: discoverFromMcaIndia },
    { label: 'Norway Brreg', fn: discoverFromNorwayBrreg },
    { label: 'Denmark CVR', fn: discoverFromDenmarkCvr },
    { label: 'Finland PRH', fn: discoverFromFinlandPrh },
  ];

  const sourceLabels = sources.map((s) => s.label);

  const allDiscovered: Array<{ source: string; company: DiscoveredCompany }> = [];

  for (const source of sources) {
    console.log(`\n[${source.label}] Running discovery...`);
    try {
      const discovered = await source.fn();
      console.log(`[${source.label}] Discovered ${discovered.length} companies`);
      for (const c of discovered) {
        allDiscovered.push({ source: source.label, company: c });
      }
    } catch (err) {
      console.error(`[${source.label}] Discovery failed: ${err instanceof Error ? err.message : err}`);
    }
  }

  // 3. Deduplicate against existing DB and within discovery results
  const seen = new Set<string>();
  const newCompanies: Array<{ source: string; company: DiscoveredCompany }> = [];
  const duplicateCompanies: Array<{ source: string; company: DiscoveredCompany }> = [];

  for (const item of allDiscovered) {
    const domain = item.company.domain.toLowerCase().replace(/^www\./, '');
    if (existingDomains.has(domain)) {
      duplicateCompanies.push(item);
    } else if (seen.has(domain)) {
      duplicateCompanies.push(item);
    } else {
      seen.add(domain);
      newCompanies.push({ ...item, company: { ...item.company, domain } });
    }
  }

  console.log(`\n--- Deduplication ---`);
  console.log(`  New domains:        ${newCompanies.length}`);
  console.log(`  Duplicates:         ${duplicateCompanies.length}`);
  console.log(`  Total discovered:   ${allDiscovered.length}`);

  // 4. POST new domains to /scan
  if (newCompanies.length === 0) {
    console.log('\nNo new companies to scan.');
    process.exit(0);
  }

  console.log(`\nSubmitting ${newCompanies.length} domains to scan API...\n`);

  let successCount = 0;
  let failCount = 0;

  for (let i = 0; i < newCompanies.length; i++) {
    const { source, company } = newCompanies[i];
    const extra = company.country ? { country: company.country, countrySource: company.countrySource } : undefined;
    const ok = await scanDomain(company.domain, extra);
    if (ok) {
      successCount++;
      const extraInfo = extra ? ` (${extra.country}, ${extra.countrySource})` : '';
      console.log(`  [${i + 1}/${newCompanies.length}] ✅ ${company.domain} [${source}]${extraInfo}`);
    } else {
      failCount++;
      console.log(`  [${i + 1}/${newCompanies.length}] ❌ ${company.domain} [${source}]`);
    }

    if (i < newCompanies.length - 1) {
      await sleep(DELAY_MS);
    }
  }

  // 5. Summary
  console.log(`\n=== Discovery Summary ===`);
  for (const label of sourceLabels) {
    const count = allDiscovered.filter((d) => d.source === label).length;
    console.log(`  ${label}: ${count} found`);
  }
  console.log(`  New to DB:     ${newCompanies.length}`);
  console.log(`  Duplicates:    ${duplicateCompanies.length}`);
  console.log(`  Successfully queued: ${successCount}`);
  console.log(`  Failed:            ${failCount}`);
  console.log(`\nDone.`);
}

main().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
