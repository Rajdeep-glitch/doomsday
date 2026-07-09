const SUBSIDIARY_WORDS = new Set([
  'france', 'francaise', 'française',
  'uk', 'united kingdom', 'england', 'english', 'britain', 'british',
  'switzerland', 'swiss', 'suisse',
  'germany', 'german', 'deutschland', 'deutsche',
  'america', 'american', 'usa',
  'canada', 'canadian',
  'australia', 'australian',
  'italy', 'italian', 'italia',
  'spain', 'spanish', 'espana', 'españa',
  'netherlands', 'dutch', 'holland',
  'japan', 'japanese',
  'china', 'chinese',
  'india', 'indian',
  'brasil', 'brazil',
]);

const UK_LEGAL_SUFFIXES = new Set([
  'limited', 'ltd', 'plc', 'llp', 'unlimited',
]);

const ACCEPTABLE_COMPANY_TYPES = new Set([
  'ltd', 'plc', 'llp', 'limited', 'limited-partnership',
  'unlimited', 'private-limited-guarant-nsc',
  'private-limited-shares-section-30-exemption',
]);

const UK_COUNTRIES = new Set([
  'england', 'wales', 'scotland', 'northern ireland',
  'united kingdom', 'great britain',
]);

const BASE_URL = 'https://api.company-information.service.gov.uk';

interface CompanyHouseAddress {
  country?: string;
}

interface CompanyHouseItem {
  title: string;
  company_number: string;
  company_status: string;
  company_type?: string;
  address?: CompanyHouseAddress;
}

interface SearchResponse {
  items: CompanyHouseItem[];
  total_results: number;
}

function getApiKey(): string {
  const key = process.env.UK_COMPANIES_HOUSE_KEY;
  if (!key) {
    console.warn('[verify-uk-companies-house] UK_COMPANIES_HOUSE_KEY not set');
  }
  return key || '';
}

function suffixHasCountryWord(name: string, query: string): boolean {
  const suffix = name.slice(query.length);
  const words = suffix.split(/[\s,.-]+/).filter(Boolean);
  return words.some((w) => SUBSIDIARY_WORDS.has(w));
}

function suffixHasLegalForm(name: string, query: string): boolean {
  const suffix = name.slice(query.length);
  const words = suffix.split(/[\s,.-]+/).filter(Boolean);
  return words.some((w) => UK_LEGAL_SUFFIXES.has(w));
}

function logRejection(companyName: string, matchedName: string, companyNumber: string, reason: string): void {
  console.log(`  [uk-companies-house] REJECTED "${companyName}" match "${matchedName}" (number=${companyNumber}): ${reason}`);
}

export async function verifyCompanyCountry(companyName: string): Promise<{
  verified: boolean;
  country: string;
  source: string;
  confidence: 'high' | 'low';
} | null> {
  const apiKey = getApiKey();
  if (!apiKey) return null;

  try {
    const url = `${BASE_URL}/search/companies?q=${encodeURIComponent(companyName)}&items_per_page=10&start_index=0`;
    const res = await fetch(url, {
      headers: { Authorization: `Basic ${Buffer.from(apiKey + ':').toString('base64')}` },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) return null;

    const data: SearchResponse = await res.json();
    if (!data.items || data.items.length === 0) return null;

    const active = data.items.filter((i) => i.company_status === 'active');
    if (active.length === 0) return null;

    const lowerName = companyName.toLowerCase();

    const exactMatches = active.filter((i) => i.title.toLowerCase() === lowerName);
    if (exactMatches.length === 1) {
      const item = exactMatches[0];
      if (!passGuardrails(item, companyName, 1)) return null;
      return { verified: true, country: 'United Kingdom', source: 'uk_companies_house', confidence: 'low' };
    }

    const wordStartMatches = active.filter((i) => {
      const title = i.title.toLowerCase();
      if (title === lowerName) return true;
      if (title.startsWith(lowerName) && !/[a-z]/i.test(title[lowerName.length] || '')) {
        return !suffixHasCountryWord(title, lowerName);
      }
      return false;
    });
    if (wordStartMatches.length === 1) {
      const item = wordStartMatches[0];
      if (!passGuardrails(item, companyName, 3)) return null;
      return { verified: true, country: 'United Kingdom', source: 'uk_companies_house', confidence: 'high' };
    }

    return null;
  } catch {
    return null;
  }
}

function passGuardrails(item: CompanyHouseItem, companyName: string, tier: 1 | 3): boolean {
  if (!item.company_type || !ACCEPTABLE_COMPANY_TYPES.has(item.company_type)) {
    logRejection(companyName, item.title, item.company_number,
      `non-business company type (company_type=${item.company_type || 'null'})`);
    return false;
  }

  const country = item.address?.country?.toLowerCase().trim();
  if (country && !UK_COUNTRIES.has(country)) {
    logRejection(companyName, item.title, item.company_number,
      `foreign registered address (country="${item.address?.country}")`);
    return false;
  }

  if (tier === 3) {
    if (!suffixHasLegalForm(item.title.toLowerCase(), companyName.toLowerCase())) {
      logRejection(companyName, item.title, item.company_number,
        'Tier 3 match - suffix lacks a recognized legal form indicator');
      return false;
    }
  }

  return true;
}
