import { DiscoveredCompany } from './types';
import { resolve4 } from 'dns/promises';

const SEARCH_KEYWORDS = [
  'software', 'technology', 'digital', 'technologies', 'solutions',
  'consulting', 'services', 'analytics', 'data', 'cloud',
  'enterprise', 'cyber', 'mobile', 'ai', 'machine learning',
];

const MAX_RESULTS = 100;

function slugToName(slug: string): string {
  return slug
    .split('-')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

function domainFromName(companyName: string): string[] {
  const normalized = companyName
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, '')
    .trim();

  const parts = normalized.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return [];

  const candidates: string[] = [];

  // Remove common legal suffixes for domain generation
  const suffixes = [
    'private limited', 'limited', 'pvt ltd', 'ltd', 'llp', 'p ltd',
    'corporation', 'corp', 'inc', 'incorporated', 'company',
  ];

  let base = normalized;
  for (const suffix of suffixes) {
    if (base.endsWith(' ' + suffix) || base.endsWith(' ' + suffix.replace(/\./g, '').trim())) {
      base = base.slice(0, -suffix.length).trim();
    }
  }

  // Also try removing the last word if it's a common corporate suffix
  const lastWord = parts[parts.length - 1];
  if (lastWord && ['pvt', 'ltd', 'llp', 'inc', 'corp', 'co', 'limited', 'private'].includes(lastWord)) {
    base = parts.slice(0, -1).join(' ');
  }

  // Generate slug
  const slug = base.replace(/[^a-z0-9]+/g, '');

  if (slug.length >= 4) {
    candidates.push(slug + '.com');
    candidates.push(slug + '.in');
  }

  // Also try the first meaningful words
  const meaningfulWords = parts.filter(
    (w) => !['the', 'and', 'of', 'for', 'in', 'pvt', 'ltd', 'llp', 'inc', 'corp', 'co', 'services', 'solutions', 'technologies', 'software', 'technology', 'consulting', 'systems', 'digital', 'global', 'india', 'private', 'limited'].includes(w)
  );
  if (meaningfulWords.length >= 2) {
    const shortSlug = meaningfulWords.slice(0, 2).join('');
    if (shortSlug.length >= 3) {
      candidates.push(shortSlug + '.com');
      candidates.push(shortSlug + '.in');
    }
  }

  return [...new Set(candidates)];
}

async function verifyDomain(domain: string): Promise<boolean> {
  try {
    await resolve4(domain);
    return true;
  } catch {
    return false;
  }
}

async function searchCompanyNames(keyword: string): Promise<string[]> {
  const names: string[] = [];
  const url = 'https://www.quickcompany.in/company?utf8=%E2%9C%93&q=' + encodeURIComponent(keyword) + '&commit=Search';

  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
      signal: AbortSignal.timeout(15000),
    });

    if (!res.ok) return names;

    const html = await res.text();
    const matches = html.match(/href="\/company\/([^"]+)"/g);
    if (!matches) return names;

    const slugs = [...new Set(matches.map((m) => m.replace('href="/company/', '').replace('"', '')))];
    for (const slug of slugs) {
      names.push(slugToName(slug));
    }
  } catch {
    // skip on failure
  }

  return names;
}

export async function discoverFromMcaIndia(): Promise<DiscoveredCompany[]> {
  const results: DiscoveredCompany[] = [];
  const seenNames = new Set<string>();
  const seenDomains = new Set<string>();

  for (const keyword of SEARCH_KEYWORDS) {
    const names = await searchCompanyNames(keyword);
    console.log('[mca-india] Keyword "' + keyword + '" -> ' + names.length + ' names');

    for (const name of names) {
      if (seenNames.has(name.toLowerCase())) continue;
      seenNames.add(name.toLowerCase());

      if (results.length >= MAX_RESULTS) break;

      const domainCandidates = domainFromName(name);
      for (const domain of domainCandidates) {
        if (seenDomains.has(domain)) continue;
        seenDomains.add(domain);

        const verified = await verifyDomain(domain);
        if (verified) {
          results.push({
            name,
            domain,
            country: 'India',
            countrySource: 'registry',
          });
          console.log('[mca-india]  ✓ ' + name + ' -> ' + domain);
          break;
        }
      }

      // Small delay between DNS checks
      await new Promise((r) => setTimeout(r, 100));
    }

    if (results.length >= MAX_RESULTS) break;
    await new Promise((r) => setTimeout(r, 500));
  }

  console.log('[mca-india] Found ' + results.length + ' Indian companies');
  return results;
}
