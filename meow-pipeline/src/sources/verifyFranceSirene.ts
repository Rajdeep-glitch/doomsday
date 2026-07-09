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

const FRENCH_LEGAL_SUFFIXES = new Set([
  'sas', 'sarl', 'sa', 'sasu', 'eurl', 'snc', 'sca', 'ei', 'eirl', 'societe',
]);

function normalize(s: string): string {
  return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function suffixHasCountryWord(name: string, query: string): boolean {
  const suffix = name.slice(query.length);
  const words = suffix.split(/[\s,.-]+/).filter(Boolean);
  return words.some((w) => SUBSIDIARY_WORDS.has(w));
}

function suffixHasLegalForm(name: string, query: string): boolean {
  const suffix = name.slice(query.length);
  const words = suffix.split(/[\s,.-]+/).filter(Boolean);
  return words.some((w) => FRENCH_LEGAL_SUFFIXES.has(w));
}

interface FranceSiege {
  code_pays_etranger?: string | null;
  libelle_pays_etranger?: string | null;
}

interface RechercheEntrepriseResult {
  siren: string;
  nom_raison_sociale: string;
  denomination?: string;
  etat_administratif?: string;
  nature_juridique?: string;
  siege?: FranceSiege;
}

interface RechercheEntrepriseResponse {
  results: RechercheEntrepriseResult[];
  total_results: number;
}

function isBusinessLegalForm(natureJuridique: string | null | undefined): boolean {
  if (!natureJuridique) return false;
  const firstDigit = natureJuridique[0];
  return firstDigit === '1' || firstDigit === '2' || firstDigit === '3' || firstDigit === '4' || firstDigit === '5';
}

function logRejection(companyName: string, matchedName: string, siren: string, reason: string): void {
  console.log(`  [france-sirene] REJECTED "${companyName}" match "${matchedName}" (siren=${siren}): ${reason}`);
}

function getNormName(r: RechercheEntrepriseResult): string {
  return normalize(r.nom_raison_sociale || r.denomination || '');
}

function passGuardrails(r: RechercheEntrepriseResult, companyName: string, tier: 1 | 3, suffixCheckRequired: boolean): boolean {
  const normName = getNormName(r);

  if (r.etat_administratif !== 'A') {
    logRejection(companyName, r.nom_raison_sociale, r.siren,
      `active status is "${r.etat_administratif}" (expected "A")`);
    return false;
  }

  if (r.siege?.code_pays_etranger || r.siege?.libelle_pays_etranger) {
    logRejection(companyName, r.nom_raison_sociale, r.siren,
      `foreign entity (code_pays_etranger=${r.siege.code_pays_etranger}, libelle=${r.siege.libelle_pays_etranger})`);
    return false;
  }

  if (!isBusinessLegalForm(r.nature_juridique)) {
    logRejection(companyName, r.nom_raison_sociale, r.siren,
      `non-business legal form (nature_juridique=${r.nature_juridique || 'null'})`);
    return false;
  }

  if (suffixCheckRequired && tier === 3) {
    const normQuery = normalize(companyName);
    if (!suffixHasLegalForm(normName, normQuery)) {
      logRejection(companyName, r.nom_raison_sociale, r.siren,
        'Tier 3 match - suffix lacks a recognized legal form indicator');
      return false;
    }
  }

  return true;
}

export async function verifyCompanyCountry(companyName: string): Promise<{
  verified: boolean;
  country: string;
  source: string;
  confidence: 'high' | 'low';
} | null> {
  try {
    const url = `https://recherche-entreprises.api.gouv.fr/search?q=${encodeURIComponent(companyName)}&page=1&per_page=10`;
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) return null;

    const data: RechercheEntrepriseResponse = await res.json();
    if (!data.results || data.results.length === 0) return null;

    const normQuery = normalize(companyName);

    const exactMatches = data.results.filter(
      (r) => normalize(r.nom_raison_sociale || r.denomination || '') === normQuery
    );
    if (exactMatches.length === 1) {
      if (passGuardrails(exactMatches[0], companyName, 1, false)) {
        return { verified: true, country: 'France', source: 'france_sirene', confidence: 'low' };
      }
    }

    const wordStartMatches = data.results.filter((r) => {
      const name = normalize(r.nom_raison_sociale || r.denomination || '');
      if (name === normQuery) return true;
      if (name.startsWith(normQuery) && !/[a-z]/i.test(name[normQuery.length] || '')) {
        return !suffixHasCountryWord(name, normQuery);
      }
      return false;
    });
    if (wordStartMatches.length === 1) {
      if (passGuardrails(wordStartMatches[0], companyName, 3, true)) {
        return { verified: true, country: 'France', source: 'france_sirene', confidence: 'high' };
      }
    }

    return null;
  } catch {
    return null;
  }
}
