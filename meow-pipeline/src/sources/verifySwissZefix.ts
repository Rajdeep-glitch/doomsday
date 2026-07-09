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

const SWISS_LEGAL_SUFFIXES = new Set([
  'ag', 'gmbh', 'sa', 'sarl', 'sagl', 'sàrl', 'sa',
  'générale', 'generale',
]);

const ACCEPTABLE_STATUS = new Set(['active', 'actif', 'attivo']);

interface CompanyShort {
  name: string;
  uid: string;
  status: string;
}

function getCredentials(): { username: string; password: string } | null {
  const username = process.env.ZEFIX_USERNAME;
  const password = process.env.ZEFIX_PASSWORD;
  if (!username || !password) {
    console.warn('[verify-swiss-zefix] ZEFIX_USERNAME/ZEFIX_PASSWORD not set — Zefix requires credentials from zefix@bj.admin.ch');
    return null;
  }
  return { username, password };
}

function suffixHasCountryWord(name: string, query: string): boolean {
  const suffix = name.slice(query.length);
  const words = suffix.split(/[\s,.-]+/).filter(Boolean);
  return words.some((w) => SUBSIDIARY_WORDS.has(w));
}

function suffixHasLegalForm(name: string, query: string): boolean {
  const suffix = name.slice(query.length);
  const words = suffix.split(/[\s,.-]+/).filter(Boolean);
  return words.some((w) => SWISS_LEGAL_SUFFIXES.has(w));
}

function logRejection(companyName: string, matchedName: string, uid: string, reason: string): void {
  console.log(`  [swiss-zefix] REJECTED "${companyName}" match "${matchedName}" (uid=${uid}): ${reason}`);
}

export async function verifyCompanyCountry(companyName: string): Promise<{
  verified: boolean;
  country: string;
  source: string;
  confidence: 'high' | 'low';
} | null> {
  const creds = getCredentials();
  if (!creds) return null;

  try {
    const res = await fetch('https://www.zefix.admin.ch/ZefixPublicREST/api/v1/company/search', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: 'Basic ' + Buffer.from(creds.username + ':' + creds.password).toString('base64'),
      },
      body: JSON.stringify({ name: companyName, activeOnly: true }),
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) return null;

    const data = await res.json() as CompanyShort[];
    if (!data || data.length === 0) return null;

    const active = data.filter((e) => ACCEPTABLE_STATUS.has(e.status.toLowerCase()));
    if (active.length === 0) return null;

    const lowerName = companyName.toLowerCase();

    const exactMatches = active.filter((e) => e.name.toLowerCase() === lowerName);
    if (exactMatches.length === 1) {
      return { verified: true, country: 'Switzerland', source: 'swiss_zefix', confidence: 'low' };
    }

    const wordStartMatches = active.filter((e) => {
      const name = e.name.toLowerCase();
      if (name === lowerName) return true;
      if (name.startsWith(lowerName) && !/[a-z]/i.test(name[lowerName.length] || '')) {
        return !suffixHasCountryWord(name, lowerName);
      }
      return false;
    });
    if (wordStartMatches.length === 1) {
      const item = wordStartMatches[0];
      if (!suffixHasLegalForm(item.name.toLowerCase(), lowerName)) {
        logRejection(companyName, item.name, item.uid,
          'Tier 3 match - suffix lacks a recognized legal form indicator');
        return null;
      }
      return { verified: true, country: 'Switzerland', source: 'swiss_zefix', confidence: 'high' };
    }

    return null;
  } catch {
    return null;
  }
}
