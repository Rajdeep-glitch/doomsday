import * as fs from 'fs';
import * as path from 'path';
import { parse } from 'csv-parse';
import * as dotenv from 'dotenv';

dotenv.config();

const MEOW_API_URL = process.env.MEOW_API_URL || 'http://localhost:3000';
const DELAY_MS = 500;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function scanDomain(domain: string): Promise<void> {
  const url = `${MEOW_API_URL}/scan`;
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ domain }),
    });

    if (res.ok) {
      const body = await res.json();
      console.log(`✅ [${domain}] Queued — companyId: ${body.companyId}`);
    } else {
      const text = await res.text();
      console.error(`❌ [${domain}] HTTP ${res.status}: ${text}`);
    }
  } catch (err: any) {
    console.error(`❌ [${domain}] Request failed: ${err.message}`);
  }
}

async function main(): Promise<void> {
  const csvPath = path.join(__dirname, '..', 'companies.csv');

  if (!fs.existsSync(csvPath)) {
    console.error(`companies.csv not found at ${csvPath}`);
    process.exit(1);
  }

  const domains: string[] = [];

  await new Promise<void>((resolve, reject) => {
    fs.createReadStream(csvPath)
      .pipe(
        parse({
          columns: true,
          skip_empty_lines: true,
          trim: true,
        })
      )
      .on('data', (row: { domain: string }) => {
        if (row.domain) {
          domains.push(row.domain.trim());
        }
      })
      .on('end', resolve)
      .on('error', reject);
  });

  console.log(`\n📋 Loaded ${domains.length} domains from companies.csv`);
  console.log(`🌐 Posting to: ${MEOW_API_URL}/scan\n`);

  for (let i = 0; i < domains.length; i++) {
    const domain = domains[i];
    await scanDomain(domain);
    if (i < domains.length - 1) {
      await sleep(DELAY_MS);
    }
  }

  console.log(`\n🎉 Done. ${domains.length} domains submitted.`);
}

main().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
