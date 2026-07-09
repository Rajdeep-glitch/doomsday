import { DiscoveredCompany } from './types';

// Uses the Finnish Patent and Registration Office (PRH) YTJ open data API v3 — free, no key required.
// API docs: https://avoindata.prh.fi/en/ytj/swagger-ui

const BASE = 'https://avoindata.prh.fi/opendata-ytj-api/v3';

interface YtjName {
  name: string;
  type: string;
  registrationDate?: string;
  version: number;
  source: string;
}

interface YtjWebsite {
  url: string;
  registrationDate?: string;
  source: string;
}

interface YtjCompany {
  businessId: { value: string; registrationDate?: string; source: string };
  names: YtjName[];
  website?: YtjWebsite;
  companyForms?: any[];
  addresses?: any[];
  tradeRegisterStatus: string;
  registrationDate?: string;
  lastModified: string;
}

interface YtjSearchResponse {
  totalResults: number;
  companies: YtjCompany[];
}

const SEARCH_TERMS = [
  'teknologia', 'ohjelmisto', 'digitaalinen', 'pilvi', 'data', 'analytiikka',
  'konsultointi', 'it', 'ratkaisut', 'software', 'technology',
];

function delay(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

export async function discoverFromFinlandPrh(): Promise<DiscoveredCompany[]> {
  const results: DiscoveredCompany[] = [];
  const seenNames = new Set<string>();
  const seenDomains = new Set<string>();

  for (const term of SEARCH_TERMS) {
    let page = 1;

    while (results.length < 100) {
      try {
        const url = `${BASE}/companies?name=${encodeURIComponent(term)}&page=${page}`;
        const res = await fetch(url, {
          headers: { Accept: 'application/json' },
          signal: AbortSignal.timeout(15000),
        });

        if (!res.ok) {
          console.warn(`[finland-prh] HTTP ${res.status} on term "${term}" page ${page}, stopping`);
          break;
        }

        const data: YtjSearchResponse = await res.json();
        if (!data.companies || data.companies.length === 0) break;

        for (const company of data.companies) {
          const name = company.names?.[0]?.name;
          if (!name || seenNames.has(name.toLowerCase())) continue;
          seenNames.add(name.toLowerCase());

          if (results.length >= 100) break;

          if (!company.website?.url) {
            console.log(`[finland-prh]  ✗ ${name} — no website`);
            continue;
          }

          const domain = normalizeDomain(company.website.url);
          if (!domain || seenDomains.has(domain)) continue;
          seenDomains.add(domain);

          results.push({
            name,
            domain,
            country: 'Finland',
            countrySource: 'registry',
          });
          console.log(`[finland-prh]  ✓ ${name} -> ${domain}`);

          await delay(50);
        }

        if (data.companies.length < 100) break;
        page++;
        await delay(300);
      } catch (err) {
        console.warn(`[finland-prh] Error on term "${term}" page ${page}: ${err instanceof Error ? err.message : String(err)}`);
        break;
      }
    }

    if (results.length >= 100) break;
    await delay(500);
  }

  console.log(`[finland-prh] Found ${results.length} Finnish companies`);
  return results;
}

function normalizeDomain(raw: string): string | null {
  let d = raw.trim().toLowerCase();
  d = d.replace(/^https?:\/\//, '');
  d = d.replace(/\/.*$/, '');
  d = d.replace(/^www\./, '');
  if (!d.includes('.') || d.startsWith('.')) return null;
  const parts = d.split('.');
  if (parts.length < 2) return null;
  return d;
}

if (process.argv[1]?.includes('finlandPrh')) {
  import('dotenv').then((mod) => mod.config());
  discoverFromFinlandPrh().then((results) => {
    console.log('\n=== SAMPLE OUTPUT (first 10) ===');
    for (const r of results.slice(0, 10)) {
      console.log(JSON.stringify(r, null, 2));
    }
    console.log(`\nTotal: ${results.length}`);
    process.exit(0);
  }).catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
