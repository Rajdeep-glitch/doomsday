import { Fetcher, JobPost } from './types';
import * as cheerio from 'cheerio';

function getSlug(domain: string, companyName: string | null) {
  if (companyName) return companyName.toLowerCase().replace(/[^a-z0-9]/g, '');
  return domain.split('.')[0];
}

export const fetchLever: Fetcher = async (domain, companyName) => {
  const slug = getSlug(domain, companyName);
  try {
    const res = await fetch(`https://api.lever.co/v0/postings/${slug}?mode=json`, { signal: AbortSignal.timeout(10000) });
    if (!res.ok) return [];
    const jobsData = await res.json();
    if (!Array.isArray(jobsData)) return [];

    const jobs: JobPost[] = [];
    for (const job of jobsData) {
      jobs.push({
        title: job.text,
        rawText: (job.descriptionPlain || job.description || '').replace(/\s+/g, ' ').trim(),
        sourceUrl: job.hostedUrl,
        postedAt: new Date(job.createdAt).toISOString()
      });
    }
    return jobs;
  } catch (e) {
    return [];
  }
};
