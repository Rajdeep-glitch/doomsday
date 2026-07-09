export interface DetectionResult {
  technology: string;
  confidence: number;
  evidence: Array<{
    snippet: string;
    url: string;
    date: string;
  }>;
}

export interface Detector {
  technology: string;
  category: string;
  detectFromJobText(text: string, sourceUrl: string, postedAt: string): DetectionResult | null;
}

export function calculateScoreAndExtractEvidence(
  text: string,
  sourceUrl: string,
  postedAt: string,
  technology: string,
  keywords: string[]
): DetectionResult | null {
  const matches = new Set<string>();
  let bestSnippet = "";

  for (const keyword of keywords) {
    // Basic word boundary regex for keyword matching (case-insensitive)
    const regex = new RegExp(`\\b${escapeRegExp(keyword)}\\b`, 'gi');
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
    technology,
    confidence,
    evidence: [{
      snippet: `...${bestSnippet}...`,
      url: sourceUrl,
      date: postedAt
    }]
  };
}

function escapeRegExp(string: string) {
  return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); // $& means the whole matched string
}
