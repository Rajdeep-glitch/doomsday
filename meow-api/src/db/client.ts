import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema';

export function createDb(env: { HYPERDRIVE?: { connectionString: string }, DATABASE_URL?: string }) {
  const connectionString = env.DATABASE_URL || env.HYPERDRIVE?.connectionString;
  const queryClient = postgres(connectionString!, { prepare: false });
  return drizzle(queryClient, { schema });
}
