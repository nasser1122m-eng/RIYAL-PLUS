import { drizzle as drizzlePg, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { drizzle as drizzleNeon } from "drizzle-orm/neon-serverless";
import { Pool as NeonPool } from "@neondatabase/serverless";
import pg from "pg";
import * as schema from "./schema";

if (!process.env.DATABASE_URL) {
  throw new Error(
    "DATABASE_URL must be set. Did you forget to provision a database?",
  );
}

// Neon is reached over a WebSocket on port 443 (Node 22's built-in WebSocket), not raw Postgres on port 5432:
// some networks (hospital or office Wi-Fi) block 5432, and then every query timed out and the site showed empty
// lists (seen 8 Nov 2026: "timeout exceeded when trying to connect" while https to the same host worked).
// Any other Postgres (a local one, Docker) still uses the plain pg driver.
const overWebSocket = /\.neon\.tech([:/?]|$)/.test(process.env.DATABASE_URL);
const Pool = (overWebSocket ? NeonPool : pg.Pool) as typeof pg.Pool;

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  // Hosted Postgres (Neon) drops connections that sit idle; let the pool retire them first and keep the rest alive.
  idleTimeoutMillis: 30_000,
  // A sleeping Neon database wakes in seconds; a connection still pending after 20 s is dropped and retried, not left hanging.
  connectionTimeoutMillis: 20_000,
  keepAlive: true,
});

// An idle connection closed by the database emits 'error' on the pool. Without a listener Node treats it as
// unhandled and the whole server exits (seen 6 Nov 2026: "Connection terminated unexpectedly"). The pool already
// discards the broken client and opens a fresh one on the next query, so logging is all that is needed here.
pool.on("error", (err) => {
  console.warn(`[db] idle connection closed by the database, a new one will be opened: ${err.message}`);
});
// A connection that drops while a query is using it (e.g. the Mac loses its network) emits 'error' on that client,
// not on the pool, and without a listener Node exits the whole server (seen 6 Nov 2026: "read EHOSTUNREACH", which
// took the friends' link down). The query itself still fails and gets an error reply; the pool opens a new client.
pool.on("connect", (client) => {
  client.on("error", (err) => {
    console.warn(`[db] connection lost, a new one will be opened: ${err.message}`);
  });
});
export const db: NodePgDatabase<typeof schema> = overWebSocket
  ? (drizzleNeon(pool as unknown as NeonPool, { schema }) as unknown as NodePgDatabase<typeof schema>)
  : drizzlePg(pool, { schema });

export * from "./schema";
