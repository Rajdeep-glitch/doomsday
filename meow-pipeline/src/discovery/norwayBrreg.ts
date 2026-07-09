import { DiscoveredCompany } from './types';

// Uses Brønnøysundregistrene (Brreg) open API — free, no key required.
// API docs: https://data.brreg.no/enhetsregisteret/api/

interface BrregItem {
  organisasjonsnummer: string;
  navn: string;
  organisasjonsform?: { kode: string; beskrivelse: string };
  hjemmeside?: string;
  forretningsadresse?: {
    land?: string;
    landkode?: string;
    poststed?: string;
    kommune?: string;
  };
  registreringsdatoEnhetsregisteret?: string;
}

interface BrregResponse {
  _embedded?: {
    enheter: BrregItem[];
  };
  page?: {
    totalElements: number;
    totalPages: number;
    number: number;
    size: number;
  };
}

const SEARCH_TERMS = [
  'teknologi', 'programvare', 'digital', 'cloud', 'data', 'analyse',
  'konsulent', 'it', 'solutions', 'software', 'consulting',
];

function delay(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

export async function discoverFromNorwayBrreg(): Promise<DiscoveredCompany[]> {
  const results: DiscoveredCompany[] = [];
  const seenNames = new Set<string>();
  const seenDomains = new Set<string>();

  for (const term of SEARCH_TERMS) {
    let page = 0;
    const pageSize = 50;

    while (results.length < 100) {
      try {
        const url = `https://data.brreg.no/enhetsregisteret/api/enheter?navn=${encodeURIComponent(term)}&page=${page}&size=${pageSize}&konkurs=false&underAvvikling=false`;
        const res = await fetch(url, {
          headers: { Accept: 'application/json' },
          signal: AbortSignal.timeout(15000),
        });

        if (!res.ok) {
          console.warn(`[norway-brreg] HTTP ${res.status} on term "${term}" page ${page}, stopping`);
          break;
        }

        const data: BrregResponse = await res.json();
        const items = data._embedded?.enheter;
        if (!items || items.length === 0) break;

        for (const item of items) {
          if (seenNames.has(item.navn.toLowerCase())) continue;
          seenNames.add(item.navn.toLowerCase());

          if (results.length >= 100) break;

          if (!item.hjemmeside) {
            console.log(`[norway-brreg]  ✗ ${item.navn} — no hjemmeside`);
            continue;
          }

          const domain = normalizeDomain(item.hjemmeside);
          if (!domain || seenDomains.has(domain)) continue;
          seenDomains.add(domain);

          results.push({
            name: item.navn,
            domain,
            country: 'Norway',
            countrySource: 'registry',
          });
          console.log(`[norway-brreg]  ✓ ${item.navn} -> ${domain}`);

          await delay(50);
        }

        if (!data.page || page >= data.page.totalPages - 1) break;
        page++;
        await delay(300);
      } catch (err) {
        console.warn(`[norway-brreg] Error on term "${term}" page ${page}: ${err instanceof Error ? err.message : String(err)}`);
        break;
      }
    }

    if (results.length >= 100) break;
    await delay(500);
  }

  console.log(`[norway-brreg] Found ${results.length} Norwegian companies`);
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

if (process.argv[1]?.includes('norwayBrreg')) {
  import('dotenv').then((mod) => mod.config());
  discoverFromNorwayBrreg().then((results) => {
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
