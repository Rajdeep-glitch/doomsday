require('dotenv').config();
const postgres = require('postgres');
const sql = postgres(process.env.DATABASE_URL);
sql`ALTER TABLE detections ADD COLUMN IF NOT EXISTS corroborated_sources integer NOT NULL DEFAULT 1`
  .then(() => { console.log('Column corroborated_sources added successfully'); process.exit(0); })
  .catch(e => { console.error(e); process.exit(1); });
