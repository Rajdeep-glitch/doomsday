import { DiscoveredCompany } from './types';

const ALGOLIA_APP_ID = '45BWZJ1SGC';
const ALGOLIA_API_KEY = 'NzllNTY5MzJiZGM2OTY2ZTQwMDEzOTNhYWZiZGRjODlhYzVkNjBmOGRjNzJiMWM4ZTU0ZDlhYTZjOTJiMjlhMWFuYWx5dGljc1RhZ3M9eWNkYyZyZXN0cmljdEluZGljZXM9WUNDb21wYW55X3Byb2R1Y3Rpb24lMkNZQ0NvbXBhbnlfQnlfTGF1bmNoX0RhdGVfcHJvZHVjdGlvbiZ0YWdGaWx0ZXJzPSU1QiUyMnljZGNfcHVibGljJTIyJTVE';
const INDEX_NAME = 'YCCompany_production';

interface AlgoliaHit {
  name: string;
  website: string;
  slug: string;
}

interface AlgoliaResponse {
  results: Array<{
    hits: AlgoliaHit[];
    nbPages: number;
    page: number;
    nbHits: number;
  }>;
}

function domainFromWebsite(website: string): string | null {
  if (!website) return null;
  let cleaned = website.trim().toLowerCase();
  cleaned = cleaned.replace(/^https?:\/\//, '');
  cleaned = cleaned.replace(/\/.*$/, '');
  if (!cleaned.includes('.') || cleaned.startsWith('.')) return null;
  return cleaned;
}

export async function discoverFromYCombinator(): Promise<DiscoveredCompany[]> {
  const results: DiscoveredCompany[] = [];
  let page = 0;
  let totalPages: number | null = null;
  const hitsPerPage = 200;

  while (totalPages === null || page < totalPages) {
    try {
      const res = await fetch('https://' + ALGOLIA_APP_ID + '-dsn.algolia.net/1/indexes/*/queries', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Algolia-Application-Id': ALGOLIA_APP_ID,
          'X-Algolia-API-Key': ALGOLIA_API_KEY,
        },
        body: JSON.stringify({
          requests: [{
            indexName: INDEX_NAME,
            params: 'hitsPerPage=' + hitsPerPage + '&page=' + page,
          }],
        }),
        signal: AbortSignal.timeout(15000),
      });

      if (!res.ok) {
        console.warn('[ycombinator] HTTP ' + res.status + ' on page ' + page + ', stopping');
        break;
      }

      const data: AlgoliaResponse = await res.json();
      const result = data.results?.[0];
      if (!result || result.hits.length === 0) break;

      if (totalPages === null) {
        totalPages = result.nbPages;
        console.log('[ycombinator] Total pages: ' + totalPages + ', total hits: ' + result.nbHits);
      }

      for (const hit of result.hits) {
        const domain = domainFromWebsite(hit.website);
        if (domain) {
          results.push({ name: hit.name, domain });
        }
      }

      page++;
    } catch (err) {
      console.warn('[ycombinator] Error on page ' + page + ': ' + (err instanceof Error ? err.message : String(err)));
      break;
    }
  }

  console.log('[ycombinator] Found ' + results.length + ' companies');
  return results;
}
