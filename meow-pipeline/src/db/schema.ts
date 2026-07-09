import { pgTable, text, timestamp, integer, uuid, jsonb } from "drizzle-orm/pg-core";

export const companies = pgTable("companies", {
  id: uuid("id").defaultRandom().primaryKey(),
  domain: text("domain").notNull().unique(),
  name: text("name"),
  industry: text("industry"),
  employeeCount: integer("employee_count"),
  country: text("country"),
  countrySource: text("country_source"),
  state: text("state"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const technologies = pgTable("technologies", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull().unique(),
  category: text("category"),
  keywords: jsonb("keywords").$type<string[]>(),
});

export const detections = pgTable("detections", {
  id: uuid("id").defaultRandom().primaryKey(),
  companyId: uuid("company_id").notNull().references(() => companies.id),
  technologyId: uuid("technology_id").notNull().references(() => technologies.id),
  confidence: integer("confidence").notNull(), // 0-100
  evidence: jsonb("evidence").$type<{source: string, url: string, snippet: string, date: string}[]>(),
  sourceType: text("source_type").notNull(), // job_text|website
  corroboratedSources: integer("corroborated_sources").notNull().default(1), // count of distinct sourceTypes that confirmed this detection
  detectedAt: timestamp("detected_at").defaultNow().notNull(),
});

export const jobPosts = pgTable("job_posts", {
  id: uuid("id").defaultRandom().primaryKey(),
  companyId: uuid("company_id").notNull().references(() => companies.id),
  sourceUrl: text("source_url").notNull(),
  sourceType: text("source_type").notNull(), // greenhouse|lever|ashby|workable|career_page|job_board
  title: text("title").notNull(),
  rawText: text("raw_text").notNull(),
  postedAt: timestamp("posted_at"),
  dedupeHash: text("dedupe_hash").notNull().unique(),
  fetchedAt: timestamp("fetched_at").defaultNow().notNull(),
});

export const crawlJobs = pgTable("crawl_jobs", {
  id: uuid("id").defaultRandom().primaryKey(),
  companyId: uuid("company_id").notNull().references(() => companies.id),
  status: text("status").notNull().default("pending"), // pending|running|done|failed
  attempts: integer("attempts").notNull().default(0),
  lastError: text("last_error"),
  failureReason: text("failure_reason"), // timeout|ssrf_blocked|dns_failed|http_error|parse_error|unknown
  scheduledFor: timestamp("scheduled_for").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const apiKeys = pgTable("api_keys", {
  id: uuid("id").defaultRandom().primaryKey(),
  key: text("key").notNull().unique(),
  name: text("name"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
