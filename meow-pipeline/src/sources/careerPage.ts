import { Fetcher, JobPost } from './types';
import * as cheerio from 'cheerio';
import { safeFetch, isRobotsAllowed } from '../fetch';

export const fetchCareerPage: Fetcher = async (domain) => {
  try {
    const paths = ['/careers', '/jobs'];
    const jobs: JobPost[] = [];

    for (const path of paths) {
      // Check robots.txt before scraping
      const allowed = await isRobotsAllowed(domain, path);
      if (!allowed) {
        console.log(`  ⚠️  robots.txt blocks ${domain}${path} — skipping`);
        continue;
      }

      const url = `https://${domain}${path}`;
      try {
        const res = await safeFetch(url);
        if (!res.ok) continue;
        const html = await res.text();
        const $ = cheerio.load(html);
        const rawText = $('body').text().replace(/\s+/g, ' ').trim();
        jobs.push({
          title: 'Career Page',
          rawText,
          sourceUrl: url,
          postedAt: new Date().toISOString()
        });
        break;
      } catch (e: any) {
        console.log(`  Career page fetch failed for ${url}: ${e.message}`);
      }
    }

    return jobs;
  } catch (e) {
    return [];
  }
};
