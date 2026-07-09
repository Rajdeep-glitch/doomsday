import { Fetcher, JobPost } from './types';

function getSlug(domain: string, companyName: string | null) {
  if (companyName) return companyName.toLowerCase().replace(/[^a-z0-9]/g, '');
  return domain.split('.')[0];
}

export const fetchAshby: Fetcher = async (domain, companyName) => {
  const slug = getSlug(domain, companyName);
  try {
    const res = await fetch(`https://api.ashbyhq.com/posting-api/job-board/${slug}`, { signal: AbortSignal.timeout(10000) });
    if (!res.ok) return [];
    const data = await res.json();
    if (!data.jobs) return [];

    const jobs: JobPost[] = [];
    for (const job of data.jobs) {
      try {
        const jobRes = await fetch(`https://api.ashbyhq.com/posting-api/job-board/${slug}/posting/${job.id}`, { signal: AbortSignal.timeout(10000) });
        if (!jobRes.ok) continue;
        const jobData = await jobRes.json();
        
        jobs.push({
          title: jobData.posting.title,
          rawText: (jobData.posting.descriptionPlain || jobData.posting.descriptionHtml || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim(),
          sourceUrl: jobData.posting.jobUrl,
          postedAt: jobData.posting.publishedAt || new Date().toISOString()
        });
      } catch(e) {}
    }
    return jobs;
  } catch (e) {
    return [];
  }
};
