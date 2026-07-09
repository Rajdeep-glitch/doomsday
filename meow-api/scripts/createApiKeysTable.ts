import postgres from 'postgres';
import * as dotenv from 'dotenv';

dotenv.config();

const connectionString = process.env.DATABASE_URL as string;
if (!connectionString) {
  throw new Error("DATABASE_URL is not set");
}

const sql = postgres(connectionString);

async function run() {
  console.log("Creating api_keys table...");
  await sql`
    CREATE TABLE IF NOT EXISTS api_keys (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      key text NOT NULL UNIQUE,
      name text,
      created_at timestamp NOT NULL DEFAULT now()
    );
  `;
  console.log("Inserting default API key...");
  await sql`
    INSERT INTO api_keys (key, name)
    VALUES ('test-key-12345', 'Vercel Test Client')
    ON CONFLICT (key) DO NOTHING;
  `;
  console.log("Table and default key created successfully!");
  process.exit(0);
}

run().catch(err => {
  console.error("Migration failed:", err);
  process.exit(1);
});
