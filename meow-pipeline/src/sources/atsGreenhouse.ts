import { Fetcher, JobPost } from './types';
import * as cheerio from 'cheerio';

function getSlug(domain: string, companyName: string | null) {
  if (companyName) return companyName.toLowerCase().replace(/[^a-z0-9]/g, '');
  return domain.split('.')[0];
}

export const fetchGreenhouse: Fetcher = async (domain, companyName) => {
  const slug = getSlug(domain, companyName);
  try {
    const res = await fetch(`https://boards-api.greenhouse.io/v1/boards/${slug}/jobs`, { signal: AbortSignal.timeout(10000) });
    if (!res.ok) return [];
    const data = await res.json();
    if (!data.jobs) return [];

    const jobs: JobPost[] = [];
    for (const job of data.jobs) {
      // Greenhouse gives a link to the job, we might need to fetch the individual job to get the full description, 
      // but some endpoints provide `content` if requested, or we fetch the absolute_url and parse it.
      // For MVP, if we fetch the absolute_url with cheerio:
      try {
        const jobRes = await fetch(job.absolute_url, { signal: AbortSignal.timeout(10000) });
        if (!jobRes.ok) continue;
        const html = await jobRes.text();
        const $ = cheerio.load(html);
        const rawText = $('#content').text() || $('body').text();
        jobs.push({
          title: job.title,
          rawText: rawText.replace(/\s+/g, ' ').trim(),
          sourceUrl: job.absolute_url,
          postedAt: job.updated_at || new Date().toISOString()
        });
      } catch(e) {
        // ignore individual job errors
      }
    }
    return jobs;
  } catch (e) {
    return [];
  }
};
