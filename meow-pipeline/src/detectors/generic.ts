import { db } from '../db/client';
import { technologies } from '../db/schema';
import { DetectionResult } from './base';

export interface TechItem {
  id: string;
  name: string;
  category: string;
  keywords: string[];
  regexes: RegExp[];
}

export async function loadAllTechnologies(): Promise<TechItem[]> {
  const allTechs = await db.select({
    id: technologies.id,
    name: technologies.name,
    category: technologies.category,
    keywords: technologies.keywords,
  }).from(technologies);

  return allTechs.map(t => {
    const name = t.name;
    const keywords = (t.keywords as string[]) ?? [name];
    const regexes = keywords.map(kw => getKeywordRegex(kw));
    return {
      id: t.id,
      name,
      category: t.category ?? 'Other',
      keywords,
      regexes
    };
  });
}

function escapeRegExp(string: string) {
  return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Generates a RegExp for a keyword that handles word boundaries.
 * Standard \b fails for keywords starting or ending with non-word chars (like .NET or C++).
 */
export function getKeywordRegex(keyword: string): RegExp {
  const escaped = escapeRegExp(keyword);
  // If keyword starts with alphanumeric or underscore, require word boundary. Otherwise, require space or start.
  const startBoundary = /^\w/.test(keyword) ? '\\b' : '(?:^|\\s|[^a-zA-Z0-9_])';
  // If keyword ends with alphanumeric or underscore, require word boundary. Otherwise, require space or end.
  const endBoundary = /\w$/.test(keyword) ? '\\b' : '(?:$|\\s|[^a-zA-Z0-9_])';
  
  return new RegExp(startBoundary + escaped + endBoundary, 'gi');
}

/**
 * Checks a job post's text against a technology's keyword list for case-insensitive match
 * and scores confidence using the standard formula.
 */
export function detectGeneric(
  text: string,
  sourceUrl: string,
  postedAt: string,
  techName: string,
  keywords: string[],
  regexes: RegExp[]
): DetectionResult | null {
  const matches = new Set<string>();
  let bestSnippet = "";

  for (let i = 0; i < keywords.length; i++) {
    const keyword = keywords[i];
    const regex = regexes[i];
    
    // Reset global RegExp state
    regex.lastIndex = 0;
    const match = regex.exec(text);
    if (match) {
      matches.add(keyword.toLowerCase());
      if (!bestSnippet) {
        // Extract ~50 chars before and after the match
        const start = Math.max(0, match.index - 50);
        const end = Math.min(text.length, match.index + keyword.length + 50);
        bestSnippet = text.substring(start, end).trim();
      }
    }
  }

  if (matches.size === 0) return null;

  // Formula: base 60, +15 per additional distinct hit, cap 95
  let confidence = 60 + ((matches.size - 1) * 15);
  if (confidence > 95) confidence = 95;

  return {
    technology: techName,
    confidence,
    evidence: [{
      snippet: `...${bestSnippet}...`,
      url: sourceUrl,
      date: postedAt
    }]
  };
}
