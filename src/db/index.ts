import "server-only";

import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

export type DbSchema = typeof schema;
export type Database = NodePgDatabase<DbSchema>;

const globalForDb = globalThis as unknown as {
  __applytrackPool?: Pool;
  __applytrackDb?: Database;
};

/**
 * Returns the shared pg.Pool instance, initializing it lazily from DATABASE_URL.
 */
export function getPool(): Pool {
  if (globalForDb.__applytrackPool) {
    return globalForDb.__applytrackPool;
  }

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error(
      "DATABASE_URL must be set before initializing the database pool."
    );
  }

  const pool = new Pool({
    connectionString: databaseUrl,
  });

  globalForDb.__applytrackPool = pool;
  return pool;
}

/**
 * Returns the shared Drizzle database instance, initializing it lazily.
 */
export function getDb(): Database {
  if (globalForDb.__applytrackDb) {
    return globalForDb.__applytrackDb;
  }

  const db = drizzle(getPool(), { schema });
  globalForDb.__applytrackDb = db;
  return db;
}
