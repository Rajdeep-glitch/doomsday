/**
 * src/local.ts
 * ─────────────
 * Local development server — wraps the Hono app in Node's http module.
 * Uses direct DATABASE_URL instead of Cloudflare Hyperdrive.
 *
 * Usage: npm run dev:local
 */
import 'dotenv/config';
import { serve } from '@hono/node-server';
import app from './index';

const PORT = Number(process.env.PORT ?? 3001);

if (!process.env.DATABASE_URL) {
  console.error('ERROR: DATABASE_URL environment variable is not set.');
  console.error('Copy .env.example to .env and set your PostgreSQL connection string.');
  process.exit(1);
}

serve(
  {
    fetch: (req) => {
      // Inject DATABASE_URL into the Hono env bindings expected by createDb()
      return app.fetch(req, {
        DATABASE_URL: process.env.DATABASE_URL!,
      });
    },
    port: PORT,
  },
  (info) => {
    console.log(`\n  🐱 Meow API running locally`);
    console.log(`  ➜  http://localhost:${info.port}/health`);
    console.log(`  ➜  http://localhost:${info.port}/technologies`);
    console.log(`\n  Database: ${process.env.DATABASE_URL!.replace(/:([^@]+)@/, ':***@')}\n`);
  },
);
