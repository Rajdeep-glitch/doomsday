export interface JobPost {
  title: string;
  rawText: string;
  sourceUrl: string;
  postedAt: string;
}

export type Fetcher = (domain: string, companyName: string | null) => Promise<JobPost[]>;
