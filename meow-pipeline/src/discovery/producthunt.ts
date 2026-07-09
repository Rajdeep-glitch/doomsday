import { DiscoveredCompany } from './types';

const PH_API = 'https://api.producthunt.com/v2/api/graphql';

const LIST_POSTS_QUERY = `
query($after: String) {
  posts(first: 50, after: $after, order: RANKING) {
    edges {
      node {
        name
        website
        tagline
      }
    }
    pageInfo {
      hasNextPage
      endCursor
    }
  }
}
`;

interface PhPostNode {
  name: string;
  website: string;
  tagline: string;
}

interface PhPageInfo {
  hasNextPage: boolean;
  endCursor: string | null;
}

interface PhResponse {
  data?: {
    posts: {
      edges: { node: PhPostNode }[];
      pageInfo: PhPageInfo;
    };
  };
  errors?: Array<{ message: string }>;
}

function domainFromWebsite(website: string): string | null {
  if (!website) return null;
  let cleaned = website.trim().toLowerCase();
  cleaned = cleaned.replace(/^https?:\/\//, '');
  cleaned = cleaned.replace(/\/.*$/, '');
  if (!cleaned.includes('.') || cleaned.startsWith('.')) return null;
  return cleaned;
}

export async function discoverFromProductHunt(): Promise<DiscoveredCompany[]> {
  const token = process.env.PRODUCTHUNT_TOKEN;
  if (!token) {
    console.warn('[producthunt] PRODUCTHUNT_TOKEN not set, skipping Product Hunt discovery');
    return [];
  }

  const results: DiscoveredCompany[] = [];
  let after: string | null = null;
  let pagesFetched = 0;
  const maxPages = 3;

  while (pagesFetched < maxPages) {
    try {
      const res = await fetch(PH_API, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          query: LIST_POSTS_QUERY,
          variables: { after },
        }),
        signal: AbortSignal.timeout(15000),
      });

      if (!res.ok) {
        console.warn(`[producthunt] HTTP ${res.status}, skipping`);
        break;
      }

      const body: PhResponse = await res.json();

      if (body.errors) {
        console.warn(`[producthunt] GraphQL errors: ${body.errors.map((e) => e.message).join('; ')}`);
        break;
      }

      const posts = body.data?.posts;
      if (!posts || posts.edges.length === 0) break;

      for (const edge of posts.edges) {
        const domain = domainFromWebsite(edge.node.website);
        if (domain) {
          results.push({ name: edge.node.name, domain });
        }
      }

      if (!posts.pageInfo.hasNextPage) break;
      after = posts.pageInfo.endCursor;
      pagesFetched++;
    } catch (err) {
      console.warn(`[producthunt] Error: ${err instanceof Error ? err.message : err}`);
      break;
    }
  }

  console.log(`[producthunt] Found ${results.length} companies`);
  return results;
}
