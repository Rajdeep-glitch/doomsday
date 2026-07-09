const postgres = require('postgres');
const sql = postgres('postgresql://postgres.eberxyrkzbbxxddmeabx:netaji1001200@aws-0-ap-northeast-1.pooler.supabase.com:6543/postgres', { ssl: 'require' });
sql`SELECT 1 as x`.then(console.log).catch(console.error).finally(() => sql.end());
