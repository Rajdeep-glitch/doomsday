import { Fetcher, JobPost } from './types';

function getSlug(domain: string, companyName: string | null) {
  if (companyName) return companyName.toLowerCase().replace(/[^a-z0-9]/g, '');
  return domain.split('.')[0];
}

export const fetchWorkable: Fetcher = async (domain, companyName) => {
  const slug = getSlug(domain, companyName);
  try {
    // Workable uses POST to their graphql/api for public career pages, or we can use the v3 api if it's public.
    // We will attempt the v3 accounts endpoint which sometimes works without auth for public listings.
    const res = await fetch(`https://apply.workable.com/api/v3/accounts/${slug}/jobs`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({query: "", location: [], department: [], worktype: [], remote: []}),
        signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) return [];
    const data = await res.json();
    if (!data.results) return [];

    const jobs: JobPost[] = [];
    for (const job of data.results) {
        jobs.push({
          title: job.title,
          rawText: (job.description || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim(),
          sourceUrl: `https://apply.workable.com/${slug}/j/${job.shortcode}`,
          postedAt: job.published_on || new Date().toISOString()
        });
    }
    return jobs;
  } catch (e) {
    return [];
  }
};
