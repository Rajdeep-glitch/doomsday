import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import { createDb } from './db/client';
import { companies, crawlJobs, technologies, detections, apiKeys } from './db/schema';
import { eq, ilike, and, gte, desc, sql, asc } from 'drizzle-orm';

type Env = {
  HYPERDRIVE: { connectionString: string };
  DATABASE_URL: string;
};

const app = new Hono<{ Bindings: Env }>();

app.use('*', cors({
  origin: (origin, c) => {
    if (!origin) return '*';
    // Local development
    if (origin.startsWith('http://localhost:')) return origin;
    if (origin.startsWith('http://127.0.0.1:')) return origin;
    // Production
    if (origin === 'https://meow-dashboard.pages.dev' || origin.endsWith('.meow-dashboard.pages.dev')) return origin;
    return 'https://meow-dashboard.pages.dev';
  },
  allowMethods: ['GET', 'POST', 'OPTIONS'],
  allowHeaders: ['Content-Type', 'X-API-Key'],
}));

function getConfidenceTier(confidence: number): 'Verified' | 'Likely' | 'Low' {
  if (confidence >= 90) return 'Verified';
  if (confidence >= 70) return 'Likely';
  return 'Low';
}

app.get('/health', (c) => c.text('OK'));

app.get('/stats', async (c) => {
  const db = createDb(c.env);
  try {
    const [companiesCount] = await db.select({ count: sql<number>`count(*)` }).from(companies);
    const [techsCount] = await db.select({ count: sql<number>`count(*)` }).from(technologies);
    const [detectionsCount] = await db.select({ count: sql<number>`count(*)` }).from(detections);
    const [pendingCrawlsCount] = await db.select({ count: sql<number>`count(*)` }).from(crawlJobs).where(eq(crawlJobs.status, 'pending'));
    return c.json({
      companiesCount: Number(companiesCount?.count || 0),
      techsCount: Number(techsCount?.count || 0),
      detectionsCount: Number(detectionsCount?.count || 0),
      pendingCrawlsCount: Number(pendingCrawlsCount?.count || 0),
    });
  } catch (err: any) {
    return c.json({ error: 'Failed to fetch statistics', details: err.message }, 500);
  }
});

app.get('/detections/recent', async (c) => {
  const db = createDb(c.env);
  try {
    const results = await db.select({
      id: detections.id,
      companyDomain: companies.domain,
      companyName: companies.name,
      techName: technologies.name,
      confidence: detections.confidence,
      detectedAt: detections.detectedAt,
      sourceType: detections.sourceType,
    })
    .from(detections)
    .innerJoin(companies, eq(companies.id, detections.companyId))
    .innerJoin(technologies, eq(technologies.id, detections.technologyId))
    .orderBy(desc(detections.detectedAt))
    .limit(10);
    return c.json(results);
  } catch (err: any) {
    return c.json({ error: 'Failed to fetch recent detections', details: err.message }, 500);
  }
});

app.get('/company/:domain', async (c) => {
  const db = createDb(c.env);
  const domain = c.req.param('domain');
  const includeLowConfidence = c.req.query('includeLowConfidence') === 'true';

  const companyWithTechs = await db.select({
    company: companies,
    detection: detections,
    technology: technologies,
  })
  .from(companies)
  .where(eq(companies.domain, domain))
  .leftJoin(detections, eq(detections.companyId, companies.id))
  .leftJoin(technologies, eq(technologies.id, detections.technologyId));

  if (companyWithTechs.length === 0) {
    return c.json({ error: 'Company not found' }, 404);
  }

  const company = companyWithTechs[0].company;
  const techDetections = companyWithTechs
    .filter(r => r.detection && r.technology)
    .map(r => {
      const conf = r.detection!.confidence;
      return {
        technology: r.technology,
        confidence: conf,
        confidenceTier: getConfidenceTier(conf),
        corroboratedSources: r.detection!.corroboratedSources,
        sourceType: r.detection!.sourceType,
        detectedAt: r.detection!.detectedAt,
      };
    })
    .filter(r => includeLowConfidence || r.confidenceTier !== 'Low');

  return c.json({
    ...company,
    technologies: techDetections
  });
});

app.get('/technologies/search', async (c) => {
  const db = createDb(c.env);
  const q = c.req.query('q') || '';
  const results = await db.select({
    id: technologies.id,
    name: technologies.name,
    category: technologies.category
  })
  .from(technologies)
  .where(ilike(technologies.name, `%${q}%`))
  .limit(10);
  return c.json(results);
});

const technologiesListQuerySchema = z.object({
  category: z.string().optional(),
  sort: z.enum(['companyCount', 'name']).optional().default('companyCount'),
  limit: z.string().optional().transform(v => v ? Math.min(parseInt(v, 10), 200) : 50),
  offset: z.string().optional().transform(v => v ? parseInt(v, 10) : 0),
});

app.get('/technologies', zValidator('query', technologiesListQuerySchema), async (c) => {
  const db = createDb(c.env);
  const query = c.req.valid('query');

  const companyCount = sql<number>`COUNT(DISTINCT ${detections.companyId})`.as('company_count');

  let q = db
    .select({
      id: technologies.id,
      name: technologies.name,
      category: technologies.category,
      companyCount,
    })
    .from(technologies)
    .leftJoin(detections, eq(detections.technologyId, technologies.id))
    .groupBy(technologies.id, technologies.name, technologies.category)
    .$dynamic();

  if (query.category) {
    q = q.where(ilike(technologies.category, query.category));
  }

  if (query.sort === 'name') {
    q = q.orderBy(asc(technologies.name));
  } else {
    q = q.orderBy(sql`company_count DESC`);
  }

  const results = await q.limit(query.limit).offset(query.offset);

  return c.json(results);
});

app.get('/technologies/:name/stats', async (c) => {
  const db = createDb(c.env);
  const name = c.req.param('name');

  const tech = await db.query.technologies.findFirst({
    where: ilike(technologies.name, name),
  });

  if (!tech) {
    return c.json({ error: 'Technology not found' }, 404);
  }

  const [agg] = await db
    .select({
      totalCompanies: sql<number>`COUNT(DISTINCT ${detections.companyId})`,
      avgConfidence: sql<number>`ROUND(AVG(${detections.confidence})::numeric, 1)`,
    })
    .from(detections)
    .where(eq(detections.technologyId, tech.id));

  const byCountry = await db
    .select({
      country: sql<string>`COALESCE(${companies.country}, 'Unknown')`.as('country'),
      count: sql<number>`COUNT(DISTINCT ${detections.companyId})`.as('count'),
    })
    .from(detections)
    .innerJoin(companies, eq(companies.id, detections.companyId))
    .where(eq(detections.technologyId, tech.id))
    .groupBy(sql`COALESCE(${companies.country}, 'Unknown')`)
    .orderBy(sql`count DESC`);

  const byIndustry = await db
    .select({
      industry: sql<string>`COALESCE(${companies.industry}, 'Unknown')`.as('industry'),
      count: sql<number>`COUNT(DISTINCT ${detections.companyId})`.as('count'),
    })
    .from(detections)
    .innerJoin(companies, eq(companies.id, detections.companyId))
    .where(eq(detections.technologyId, tech.id))
    .groupBy(sql`COALESCE(${companies.industry}, 'Unknown')`)
    .orderBy(sql`count DESC`);

  const recentlyDetected = await db
    .select({
      domain: companies.domain,
      name: companies.name,
      confidence: detections.confidence,
      detectedAt: detections.detectedAt,
    })
    .from(detections)
    .innerJoin(companies, eq(companies.id, detections.companyId))
    .where(eq(detections.technologyId, tech.id))
    .orderBy(desc(detections.detectedAt))
    .limit(5);

  return c.json({
    technology: { name: tech.name, category: tech.category },
    totalCompanies: Number(agg.totalCompanies),
    avgConfidence: agg.avgConfidence !== null ? Number(agg.avgConfidence) : null,
    byCountry,
    byIndustry,
    recentlyDetected,
  });
});

const companyTechQuerySchema = z.object({
  country: z.string().optional(),
  state: z.string().optional(),
  industry: z.string().optional(),
  minConfidence: z.string().optional().transform(v => v ? parseInt(v, 10) : 0),
  includeLowConfidence: z.string().optional().transform(v => v === 'true'),
  limit: z.string().optional().transform(v => v ? Math.min(parseInt(v, 10), 100) : 25),
  offset: z.string().optional().transform(v => v ? parseInt(v, 10) : 0),
});

app.get('/technologies/:name/companies', zValidator('query', companyTechQuerySchema), async (c) => {
  const db = createDb(c.env);
  const name = c.req.param('name');
  const query = c.req.valid('query');
  const includeLowConfidence = query.includeLowConfidence ?? false;

  const effectiveMinConfidence = query.minConfidence > 0
    ? query.minConfidence
    : (includeLowConfidence ? 0 : 70);

  const tech = await db.query.technologies.findFirst({
    where: ilike(technologies.name, name)
  });

  if (!tech) {
    return c.json({ error: 'Technology not found' }, 404);
  }

  const conditions = [
    eq(detections.technologyId, tech.id),
    gte(detections.confidence, effectiveMinConfidence),
  ];
  if (query.country) conditions.push(eq(companies.country, query.country));
  if (query.state) conditions.push(eq(companies.state, query.state));
  if (query.industry) conditions.push(eq(companies.industry, query.industry));

  // Get total count matching conditions
  const countResult = await db.select({ count: sql<number>`COUNT(DISTINCT ${companies.id})` })
    .from(companies)
    .innerJoin(detections, eq(detections.companyId, companies.id))
    .where(and(...conditions));
  
  const total = Number(countResult[0]?.count || 0);

  const results = await db.select({
    domain: companies.domain,
    name: companies.name,
    industry: companies.industry,
    country: companies.country,
    countrySource: companies.countrySource,
    state: companies.state,
    confidence: detections.confidence,
    corroboratedSources: detections.corroboratedSources,
    sourceType: detections.sourceType,
    detectedAt: detections.detectedAt,
  })
  .from(companies)
  .innerJoin(detections, eq(detections.companyId, companies.id))
  .where(and(...conditions))
  .orderBy(desc(detections.confidence))
  .limit(query.limit)
  .offset(query.offset);

  const withTier = results.map(r => ({
    ...r,
    confidenceTier: getConfidenceTier(r.confidence),
    logoUrl: `https://logo.clearbit.com/${r.domain}`,
  }));

  return c.json({
    results: withTier,
    total,
  });
});

app.get('/detections/:domain/:technology', async (c) => {
  const db = createDb(c.env);
  const apiKeyHeader = c.req.header('X-API-Key');
  if (!apiKeyHeader) {
    return c.json({ error: 'Unauthorized: Missing X-API-Key header' }, 401);
  }

  const validKey = await db.query.apiKeys.findFirst({
    where: eq(apiKeys.key, apiKeyHeader)
  });
  if (!validKey) {
    return c.json({ error: 'Unauthorized: Invalid API key' }, 401);
  }

  const domain = c.req.param('domain');
  const technologyName = c.req.param('technology');

  const company = await db.query.companies.findFirst({
    where: eq(companies.domain, domain),
  });
  if (!company) {
    return c.json({ error: 'Company not found' }, 404);
  }

  const tech = await db.query.technologies.findFirst({
    where: ilike(technologies.name, technologyName),
  });
  if (!tech) {
    return c.json({ error: 'Technology not found' }, 404);
  }

  const rows = await db
    .select({
      sourceType: detections.sourceType,
      confidence: detections.confidence,
      evidence: detections.evidence,
      detectedAt: detections.detectedAt,
      corroboratedSources: detections.corroboratedSources,
    })
    .from(detections)
    .where(
      and(
        eq(detections.companyId, company.id),
        eq(detections.technologyId, tech.id)
      )
    )
    .orderBy(desc(detections.confidence));

  if (rows.length === 0) {
    return c.json({ error: 'No detections found' }, 404);
  }

  const overallConfidence = Math.max(...rows.map(r => r.confidence));
  const distinctSourceTypes = [...new Set(rows.map(r => r.sourceType))];

  return c.json({
    domain,
    technology: tech.name,
    overallConfidence,
    confidenceTier: getConfidenceTier(overallConfidence),
    corroboratedSources: distinctSourceTypes,
    detections: rows,
  });
});

const scanSchema = z.object({
  domain: z.string(),
});

app.post('/scan', zValidator('json', scanSchema), async (c) => {
  const db = createDb(c.env);
  const { domain } = c.req.valid('json');

  const [company] = await db.insert(companies)
    .values({ domain })
    .onConflictDoUpdate({
      target: companies.domain,
      set: { domain },
    })
    .returning();

  await db.insert(crawlJobs)
    .values({
      companyId: company.id,
      status: 'pending',
    });

  return c.json({ message: 'Scan queued', companyId: company.id }, 202);
});

export default app;