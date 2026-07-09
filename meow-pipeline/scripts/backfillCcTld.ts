/**
 * One-time manual backfill script: updates companies.country based on ccTLD.
 *
 * For EXISTING companies where country IS NULL or countrySource = 'ip_geolocation',
 * check if the domain's TLD maps to a country. If so, update country + set
 * countrySource = 'cctld'.
 *
 * This is a MANUAL script — run explicitly, not part of the automatic pipeline.
 * Usage: npx tsx scripts/backfillCcTld.ts [--preview]
 *   --preview  Show what would change without applying updates
 */

import { db } from '../src/db/client';
import { companies } from '../src/db/schema';
import { eq, or, isNull, sql } from 'drizzle-orm';

const CCTLD_MAP: Record<string, string> = {
  de: 'Germany',
  fr: 'France',
  ch: 'Switzerland',
  at: 'Austria',
  uk: 'United Kingdom',
  dk: 'Denmark',
  fi: 'Finland',
  no: 'Norway',
  se: 'Sweden',
  is: 'Iceland',
  it: 'Italy',
  es: 'Spain',
  pt: 'Portugal',
  nl: 'Netherlands',
  be: 'Belgium',
  ie: 'Ireland',
  pl: 'Poland',
  cz: 'Czech Republic',
  sk: 'Slovakia',
  hu: 'Hungary',
  ro: 'Romania',
  bg: 'Bulgaria',
  gr: 'Greece',
  hr: 'Croatia',
  lt: 'Lithuania',
  lv: 'Latvia',
  ee: 'Estonia',
  si: 'Slovenia',
  lu: 'Luxembourg',
  mt: 'Malta',
  cy: 'Cyprus',
  jp: 'Japan',
  kr: 'South Korea',
  cn: 'China',
  in: 'India',
  au: 'Australia',
  nz: 'New Zealand',
  br: 'Brazil',
  mx: 'Mexico',
  ar: 'Argentina',
  cl: 'Chile',
  co: 'Colombia',
  za: 'South Africa',
  ng: 'Nigeria',
  sg: 'Singapore',
  hk: 'Hong Kong',
  tw: 'Taiwan',
  il: 'Israel',
  tr: 'Turkey',
  ru: 'Russia',
};

const SPECIAL_SUFFIXES: Array<{ suffix: string; country: string }> = [
  { suffix: 'co.uk', country: 'United Kingdom' },
  { suffix: 'org.uk', country: 'United Kingdom' },
  { suffix: 'ac.uk', country: 'United Kingdom' },
  { suffix: 'gov.uk', country: 'United Kingdom' },
  { suffix: 'com.au', country: 'Australia' },
  { suffix: 'co.nz', country: 'New Zealand' },
  { suffix: 'co.jp', country: 'Japan' },
  { suffix: 'co.in', country: 'India' },
  { suffix: 'co.il', country: 'Israel' },
  { suffix: 'com.br', country: 'Brazil' },
  { suffix: 'co.za', country: 'South Africa' },
  { suffix: 'com.mx', country: 'Mexico' },
  { suffix: 'co.kr', country: 'South Korea' },
  { suffix: 'com.cn', country: 'China' },
  { suffix: 'com.sg', country: 'Singapore' },
  { suffix: 'com.hk', country: 'Hong Kong' },
];

function getCountryFromDomain(domain: string): string | null {
  const lower = domain.toLowerCase().trim();

  // Check multi-part suffixes first (e.g. company.co.uk -> .co.uk)
  for (const { suffix, country } of SPECIAL_SUFFIXES) {
    if (lower.endsWith('.' + suffix)) {
      return country;
    }
  }

  // Extract last two dot-separated parts for ccTLD
  const parts = lower.split('.');
  if (parts.length < 2) return null;
  const tld = parts[parts.length - 1];

  // Handle two-part TLDs like .co.uk — already handled above
  // For standard ccTLDs, check the last part
  return CCTLD_MAP[tld] || null;
}

async function main() {
  const isPreview = process.argv.includes('--preview');

  console.log('=== ccTLD Country Backfill ===\n');

  if (isPreview) {
    console.log('Mode: PREVIEW (no changes will be made)\n');
  } else {
    console.log('Mode: LIVE (changes WILL be applied)\n');
  }

  // Fetch companies where country is NULL or countrySource is ip_geolocation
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

  console.log(`Companies without country or with ip_geolocation: ${candidates.length}`);

  let matchedCount = 0;
  let updatedCount = 0;

  for (const c of candidates) {
    const mappedCountry = getCountryFromDomain(c.domain);
    if (!mappedCountry) continue;

    matchedCount++;

    // Skip if the mapped country matches the existing ip_geolocation guess
    if (c.country === mappedCountry && c.countrySource === 'ip_geolocation') {
      console.log(`  ~ ${c.domain} (${c.country}) — already matches ccTLD, skipping`);
      continue;
    }

    if (isPreview) {
      console.log(`  ▶ Would update ${c.domain}: ${c.country ?? 'NULL'}${c.countrySource ? ` (${c.countrySource})` : ''} -> ${mappedCountry} (cctld)`);
      continue;
    }

    try {
      await db.update(companies)
        .set({
          country: mappedCountry,
          countrySource: 'cctld',
        })
        .where(eq(companies.id, c.id));
      console.log(`  ✓ ${c.domain}: ${c.country ?? 'NULL'}${c.countrySource ? ` (${c.countrySource})` : ''} -> ${mappedCountry} (cctld)`);
      updatedCount++;
    } catch (err) {
      console.error(`  ✗ Failed to update ${c.domain}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  console.log(`\n--- Summary ---`);
  console.log(`  Candidates evaluated: ${candidates.length}`);
  console.log(`  ccTLD matched:        ${matchedCount}`);
  if (isPreview) {
    console.log(`  Would update:         ${matchedCount} (preview mode, no changes made)`);
  } else {
    console.log(`  Updated:              ${updatedCount}`);
  }
  process.exit(0);
}

main().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
