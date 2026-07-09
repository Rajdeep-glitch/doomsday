import postgres from 'postgres';
import * as dotenv from 'dotenv';

dotenv.config();

const connectionString = process.env.DATABASE_URL as string;
if (!connectionString) {
  throw new Error("DATABASE_URL is not set");
}

const sql = postgres(connectionString);

async function run() {
  console.log("Adding country_source column to companies table...");
  await sql`
    ALTER TABLE companies ADD COLUMN IF NOT EXISTS country_source text;
  `;
  console.log("Column added successfully!");
  process.exit(0);
}

run().catch(err => {
  console.error("Migration failed:", err);
  process.exit(1);
});
