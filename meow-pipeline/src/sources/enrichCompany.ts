import { resolve4 } from 'dns/promises';
import { safeFetch } from '../fetch';
import { verifyCompanyCountry as verifyFrance } from './verifyFranceSirene';
import { verifyCompanyCountry as verifySwitzerland } from './verifySwissZefix';
import { verifyCompanyCountry as verifyUk } from './verifyUkCompaniesHouse';

// ip-api.com rate limiting: free tier allows ~45 requests/minute
let lastIpApiCall = 0;
const IP_API_DELAY_MS = 1500;

async function rateLimitedIpApi(url: string, options?: RequestInit): Promise<Response> {
  const now = Date.now();
  const elapsed = now - lastIpApiCall;
  if (elapsed < IP_API_DELAY_MS) {
    await new Promise(resolve => setTimeout(resolve, IP_API_DELAY_MS - elapsed));
  }
  lastIpApiCall = Date.now();
  return fetch(url, options);
}

interface CountryEnrichment {
  country: string;
  source: 'cctld' | 'france_sirene' | 'swiss_zefix' | 'uk_companies_house' | 'whois' | 'ip_geolocation';
}

const CCTLD_MAP: Record<string, string> = {
  de: 'Germany', fr: 'France', ch: 'Switzerland', at: 'Austria',
  uk: 'United Kingdom', dk: 'Denmark', fi: 'Finland', no: 'Norway',
  se: 'Sweden', is: 'Iceland', it: 'Italy', es: 'Spain', pt: 'Portugal',
  nl: 'Netherlands', be: 'Belgium', ie: 'Ireland', pl: 'Poland',
  cz: 'Czech Republic', sk: 'Slovakia', hu: 'Hungary', ro: 'Romania',
  bg: 'Bulgaria', gr: 'Greece', hr: 'Croatia', lt: 'Lithuania',
  lv: 'Latvia', ee: 'Estonia', si: 'Slovenia', lu: 'Luxembourg',
  mt: 'Malta', cy: 'Cyprus', jp: 'Japan', kr: 'South Korea',
  cn: 'China', in: 'India', au: 'Australia', nz: 'New Zealand',
  br: 'Brazil', mx: 'Mexico', ar: 'Argentina', za: 'South Africa',
  sg: 'Singapore', hk: 'Hong Kong', tw: 'Taiwan', il: 'Israel',
  tr: 'Turkey', ru: 'Russia',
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

/**
 * Extract a country name from a domain's ccTLD, if one exists.
 * Checks multi-part suffixes first (e.g. company.co.uk), then single ccTLD.
 */
export function getCountryFromCcTld(domain: string): string | null {
  const lower = domain.toLowerCase().trim();
  for (const { suffix, country } of SPECIAL_SUFFIXES) {
    if (lower.endsWith('.' + suffix)) return country;
  }
  const parts = lower.split('.');
  if (parts.length < 2) return null;
  return CCTLD_MAP[parts[parts.length - 1]] || null;
}

function isPrivacyMasked(entityName?: string): boolean {
  if (!entityName) return false;
  const lower = entityName.toLowerCase();
  return lower.includes('privacy') || 
         lower.includes('proxy') || 
         lower.includes('whoisguard') || 
         lower.includes('withheld') ||
         lower.includes('domainsbyproxy') || 
         lower.includes('contactprivacy') ||
         lower.includes('identity protection') ||
         lower.includes('whois protect');
}

function findWhoisCountry(entities: any[]): string | null {
  for (const entity of entities) {
    const vcard = entity.vcardArray?.[1] as any[] | undefined;
    let fn = '';
    let country = '';
    if (vcard) {
      for (const field of vcard) {
        if (field[0] === 'fn' || field[0] === 'org') {
          fn = typeof field[3] === 'string' ? field[3] : '';
        }
        if (field[0] === 'adr') {
          const value = field[3];
          country = Array.isArray(value) ? (value[6] || '') : '';
        }
      }
    }
    if (country && country.trim().length > 0 && !isPrivacyMasked(fn)) {
      return country.trim();
    }
    if (entity.entities) {
      const nested = findWhoisCountry(entity.entities);
      if (nested) return nested;
    }
  }
  return null;
}

/**
 * Attempt to get a country name for a domain using:
 * 1. ccTLD domain suffix (fast, no network)
 * 2. Registry verification by company name (UK Companies House, France Sirene, Switzerland Zefix)
 * 3. RDAP lookup (rdap.org) — free, no key (WHOIS registrant country)
 * 4. Fallback: resolve domain IP → ip-api.com geolocation (free tier)
 */
export async function enrichCompanyCountry(domain: string, companyName?: string): Promise<CountryEnrichment | null> {
  // 1. Try ccTLD first (fastest, no network)
  const cctldCountry = getCountryFromCcTld(domain);
  if (cctldCountry) {
    return { country: cctldCountry, source: 'cctld' };
  }

  // 2. Registry verification (requires a resolved company name)
  if (companyName && companyName !== 'not resolved') {
    const verifiers = [verifyUk, verifyFrance, verifySwitzerland];
    for (const verify of verifiers) {
      try {
        const result = await verify(companyName);
        if (result) {
          return { country: result.country, source: result.source as CountryEnrichment['source'] };
        }
      } catch {
        continue;
      }
    }
  }

  // 3. Try RDAP
  try {
    const rdapRes = await safeFetch(`https://rdap.org/domain/${domain}`, {
      headers: { Accept: 'application/json' },
    });
    if (rdapRes.ok) {
      const data = await rdapRes.json() as any;
      const whoisCountry = findWhoisCountry(data.entities ?? []);
      if (whoisCountry) {
        return { country: whoisCountry, source: 'whois' };
      }
    }
  } catch {
    // fall through
  }

  // 4. IP geolocation fallback (rate-limited for ip-api.com free tier)
  try {
    const ips = await resolve4(domain).catch(() => null);
    if (ips && ips.length > 0) {
      const ip = ips[0];
      const geoRes = await rateLimitedIpApi(`http://ip-api.com/json/${ip}?fields=country,status`, {
        signal: AbortSignal.timeout(5000),
      });
      if (geoRes.status === 429) {
        console.log(`  ⚠️  Rate-limited by ip-api.com for ${domain} (HTTP 429) — will retry on next run`);
      } else if (geoRes.ok) {
        const geo = await geoRes.json() as { status: string; country: string };
        if (geo.status === 'success' && geo.country) {
          return { country: geo.country, source: 'ip_geolocation' };
        }
      }
    }
  } catch {
    // Both methods failed
  }

  return null;
}

/**
 * Fetch the domain's homepage and extract the company/site name from title or og:site_name.
 * Cleans common suffixes.
 */
export async function enrichCompanyName(domain: string): Promise<string | null> {
  const urls = [`https://${domain}`, `http://${domain}`];
  for (const url of urls) {
    try {
      const res = await safeFetch(url, {
        headers: { 'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8' },
      });

      if (res.ok) {
        const html = await res.text();

        // 1. Try og:site_name first
        const ogMatch = html.match(/<meta\s+property=["']og:site_name["']\s+content=["']([^"']+)["']/i)
          || html.match(/<meta\s+content=["']([^"']+)["']\s+property=["']og:site_name["']/i);

        let rawName = '';
        if (ogMatch && ogMatch[1]) {
          rawName = ogMatch[1].trim();
        } else {
          // 2. Try title tag
          const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
          if (titleMatch && titleMatch[1]) {
            rawName = titleMatch[1].trim();
          }
        }

        if (rawName) {
          // HTML entity decode for common ones
          let cleanName = rawName
            .replace(/&amp;/g, '&')
            .replace(/&lt;/g, '<')
            .replace(/&gt;/g, '>')
            .replace(/&quot;/g, '"')
            .replace(/&#39;/g, "'");

          // Clean using domain-based title parsing heuristic
          const parts = cleanName.split(/\s*[\-\|–——:]\s*/);
          const domainKeyword = domain.split('.')[0].toLowerCase();

          let foundMatch = false;
          for (const part of parts) {
            const trimmed = part.trim();
            if (trimmed.toLowerCase().includes(domainKeyword)) {
              let cleaned = trimmed.replace(/\b(Home|Official Site|Official Website|Website|Homepage|Welcome|Online|App|SaaS|Software)\b/gi, '').trim();
              if (cleaned.length > 0) {
                cleanName = cleaned;
                foundMatch = true;
                break;
              }
            }
          }

          if (!foundMatch) {
            // Strip standard suffixes from first part
            let firstPart = parts[0]?.trim() || cleanName;
            cleanName = firstPart.replace(/\b(Home|Official Site|Official Website|Website|Homepage|Welcome|Online|App|SaaS|Software)\b/gi, '').trim();
          }

          if (cleanName.length > 0) {
            return cleanName;
          }
        }
      }
    } catch {
      // ignore and try http if https failed, or return null
    }
  }

  return null;
}
