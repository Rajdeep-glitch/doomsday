import * as fs from 'fs';
import * as path from 'path';
import { stringify } from 'csv-stringify';
import * as dotenv from 'dotenv';

dotenv.config();

const MEOW_API_URL = process.env.MEOW_API_URL || 'http://localhost:3000';

interface CompanyResult {
  domain: string;
  name: string | null;
  country: string | null;
  confidence: number;
  source: string;
  evidence: string;
}

async function main(): Promise<void> {
  const techName = process.argv[2];
  if (!techName) {
    console.error('Usage: tsx src/exportClientCsv.ts <TechnologyName>');
    console.error('Example: tsx src/exportClientCsv.ts PostgreSQL');
    process.exit(1);
  }

  console.log(`\n🔍 Querying companies using: ${techName}`);
  const url = `${MEOW_API_URL}/technologies/${encodeURIComponent(techName)}/companies?includeLowConfidence=true`;

  let data: any[];
  try {
    const res = await fetch(url);
    if (!res.ok) {
      const body = await res.text();
      console.error(`API error ${res.status}: ${body}`);
      process.exit(1);
    }
    data = await res.json();
  } catch (err: any) {
    console.error(`Request failed: ${err.message}`);
    process.exit(1);
  }

  if (!Array.isArray(data) || data.length === 0) {
    console.log('No results found.');
    process.exit(0);
  }

  console.log(`📊 Found ${data.length} companies`);

  const rows: CompanyResult[] = data.map((item: any) => {
    // Collapse evidence array to a readable string
    let evidenceSummary = '';
    if (Array.isArray(item.evidence) && item.evidence.length > 0) {
      evidenceSummary = item.evidence
        .slice(0, 3)
        .map((e: any) => `[${e.source}] ${e.url || ''}: ${e.snippet || ''}`.trim())
        .join(' | ');
    }

    return {
      domain: item.domain,
      name: item.name ?? '',
      country: item.country ?? '',
      confidence: item.confidence,
      source: item.sourceType,
      evidence: evidenceSummary,
    };
  });

  const safeTechName = techName.replace(/[^a-zA-Z0-9_-]/g, '_');
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const outputFile = path.join(process.cwd(), `export_${safeTechName}_${timestamp}.csv`);

  await new Promise<void>((resolve, reject) => {
    const columns = ['domain', 'name', 'country', 'confidence', 'source', 'evidence'];
    const stringifier = stringify({ header: true, columns });
    const writeStream = fs.createWriteStream(outputFile);

    stringifier.pipe(writeStream);
    for (const row of rows) {
      stringifier.write(row);
    }
    stringifier.end();

    writeStream.on('finish', resolve);
    writeStream.on('error', reject);
    stringifier.on('error', reject);
  });

  console.log(`\n✅ Exported to: ${outputFile}`);
}

main().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
