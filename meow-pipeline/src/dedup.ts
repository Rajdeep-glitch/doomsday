import crypto from 'crypto';

export function generateDedupeHash(companyId: string, title: string, rawText: string): string {
  // Use first 500 chars of rawText for deduping to handle slight variations in footers etc.
  const excerpt = rawText.substring(0, 500);
  const data = `${companyId}|${title}|${excerpt}`;
  return crypto.createHash('sha256').update(data).digest('hex');
}
