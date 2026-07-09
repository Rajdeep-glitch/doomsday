import { DiscoveredCompany } from './types';

// Uses the Danish CVR API (datacvr.virk.dk) — open data, no key required.
// Docs: https://datacvr.virk.dk/artikler/api

const BASE = 'https://datacvr.virk.dk/api';

interface CvrSearchResponse {
  total: number;
  results: CvrCompanyResult[];
}

interface CvrCompanyResult {
  enhedsnummer: number;
  enhedstype: string;
  navn: string;
  cvrNummer: number;
  hjemmeside?: string;
  status?: { kode?: string; tekst?: string };
  virksomhed?: {
    cvrNummer: number;
    virksomhedsnavn?: string;
    hjemmeside?: string;
    reklamebeskyttet?: boolean;
  };
}

const SEARCH_TERMS = [
  'teknologi', 'software', 'digital', 'cloud', 'data', 'analyse',
  'konsulent', 'it', 'solutions', 'consulting', 'system',
];

function delay(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

export async function discoverFromDenmarkCvr(): Promise<DiscoveredCompany[]> {
  const results: DiscoveredCompany[] = [];
  const seenNames = new Set<string>();
  const seenDomains = new Set<string>();

  for (const term of SEARCH_TERMS) {
    let page = 1;
    const pageSize = 50;

    while (results.length < 100) {
      try {
        const url = `${BASE}/virksomhed?navn=${encodeURIComponent(term)}&side=${page}&size=${pageSize}`;
        const res = await fetch(url, {
          headers: { Accept: 'application/json' },
          signal: AbortSignal.timeout(15000),
        });

        if (!res.ok) {
          console.warn(`[denmark-cvr] HTTP ${res.status} on term "${term}" page ${page}, stopping`);
          break;
        }

        // The CVR API may return different envelope shapes; try common formats
        const raw = await res.json();
        const items = extractItems(raw);
        if (!items || items.length === 0) break;

        for (const item of items) {
          const name = item.navn || item.virksomhed?.virksomhedsnavn;
          if (!name || seenNames.has(name.toLowerCase())) continue;
          seenNames.add(name.toLowerCase());

          if (results.length >= 100) break;

          let website = item.hjemmeside || item.virksomhed?.hjemmeside;
          if (!website) {
            console.log(`[denmark-cvr]  ✗ ${name} — no hjemmeside`);
            continue;
          }

          const domain = normalizeDomain(website);
          if (!domain || seenDomains.has(domain)) continue;
          seenDomains.add(domain);

          results.push({
            name,
            domain,
            country: 'Denmark',
            countrySource: 'registry',
          });
          console.log(`[denmark-cvr]  ✓ ${name} -> ${domain}`);

          await delay(50);
        }

        page++;
        await delay(300);
      } catch (err) {
        console.warn(`[denmark-cvr] Error on term "${term}" page ${page}: ${err instanceof Error ? err.message : String(err)}`);
        break;
      }
    }

    if (results.length >= 100) break;
    await delay(500);
  }

  console.log(`[denmark-cvr] Found ${results.length} Danish companies`);
  return results;
}

function extractItems(raw: any): CvrCompanyResult[] | null {
  if (Array.isArray(raw)) return raw;
  if (raw.results && Array.isArray(raw.results)) return raw.results;
  if (raw.virksomheder && Array.isArray(raw.virksomheder)) return raw.virksomheder;
  if (raw.data && Array.isArray(raw.data)) return raw.data;
  if (raw._embedded?.enheder && Array.isArray(raw._embedded.enheder)) return raw._embedded.enheder;
  return null;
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

if (process.argv[1]?.includes('denmarkCvr')) {
  import('dotenv').then((mod) => mod.config());
  discoverFromDenmarkCvr().then((results) => {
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
