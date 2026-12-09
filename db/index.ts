/**
 * Database client. Production (Neon) uses the @neondatabase/serverless Pool,
 * which supports real transactions. A localhost DATABASE_URL (local dev or
 * CI) uses node-postgres instead, because the Neon driver needs Neon's proxy.
 */
import { Pool as NeonPool } from "@neondatabase/serverless";
import { drizzle as drizzleNeon, type NeonDatabase } from "drizzle-orm/neon-serverless";
import { drizzle as drizzlePg } from "drizzle-orm/node-postgres";
import { Pool as PgPool } from "pg";
import * as schema from "./schema";

export type DB = NeonDatabase<typeof schema>;
export type Tx = Parameters<Parameters<DB["transaction"]>[0]>[0];

function isLocal(url: string) {
  try {
    const host = new URL(url).hostname;
    return host === "localhost" || host === "127.0.0.1" || host === "::1";
  } catch {
    return false;
  }
}

function create(): DB {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  if (isLocal(url)) {
    return drizzlePg(new PgPool({ connectionString: url, max: 5 }), { schema }) as unknown as DB;
  }
  return drizzleNeon(new NeonPool({ connectionString: url }), { schema });
}

const g = globalThis as unknown as { __db?: DB };

/** Lazily created so `next build` does not need a database. */
export function getDb(): DB {
  if (!g.__db) g.__db = create();
  return g.__db;
}

export { schema };
