import { sql } from "drizzle-orm";
import { db } from "@workspace/db";

/**
 * «التزاماتي» and «صرفي» in the signed-in account (28 Nov 2026, the owner: «اربطها بالحساب عشان ما تضيع»). Until now
 * both lived in the browser only, so a new phone or a cleared browser lost them. Each is one object, kept as the
 * browser made it (the pages clean it on every read, lib/commitments.ts and lib/daily.ts in the web app), with the
 * moment the browser last changed it. Newer wins: a browser never overwrites what the account saved after it.
 *
 * The pure rules sit here with no database, so they can be tested alone; the two functions at the foot do the saving.
 */
/** 30 Nov 2026: and «via», what he said a payment through a store (Apple, Google Play) is for. */
export const SAVED_KINDS = ["commitments", "daily", "via"] as const;
export type SavedKind = (typeof SAVED_KINDS)[number];
export const isSavedKind = (v: unknown): v is SavedKind => typeof v === "string" && (SAVED_KINDS as readonly string[]).includes(v);

/** One object, under 900 KB as text: a year of «صرفي» with every purchase is well under it. */
export const SAVED_MAX_BYTES = 900_000;

export interface Saved {
  data: Record<string, unknown>;
  /** When the browser last changed it (ms since 1970). */
  savedAt: number;
}

/** Whatever a browser sent, made safe; null when it is not something we keep. */
export function cleanSaved(raw: unknown, now = Date.now()): Saved | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.data !== "object" || r.data === null || Array.isArray(r.data)) return null;
  const data = r.data as Record<string, unknown>;
  if (data.v !== 1) return null;
  if (Buffer.byteLength(JSON.stringify(data), "utf8") > SAVED_MAX_BYTES) return null;
  const at = typeof r.savedAt === "number" && Number.isFinite(r.savedAt) && r.savedAt > 0 ? Math.round(r.savedAt) : now;
  // A browser whose clock runs ahead cannot lock the account against every later save.
  return { data, savedAt: Math.min(at, now + 60_000) };
}

/** Which of the two stays: the incoming one only when it is newer than what the account holds. */
export const keeps = (held: Saved | null, incoming: Saved): Saved => (held && held.savedAt >= incoming.savedAt ? held : incoming);

const rowsOf = (r: unknown): any[] => (Array.isArray(r) ? r : ((r as { rows?: any[] })?.rows ?? []));

let ready: Promise<void> | null = null;
function table(): Promise<void> {
  if (!ready) {
    ready = (async () => {
      await db.execute(sql`CREATE TABLE IF NOT EXISTS user_saved (
        user_id integer NOT NULL,
        kind text NOT NULL,
        data jsonb NOT NULL,
        saved_at bigint NOT NULL,
        updated_at timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY (user_id, kind)
      )`);
    })();
    ready.catch(() => {
      ready = null;
    });
  }
  return ready;
}

export async function getSaved(userId: number, kind: SavedKind): Promise<Saved | null> {
  await table();
  const [row] = rowsOf(await db.execute(sql`SELECT data, saved_at FROM user_saved WHERE user_id = ${userId} AND kind = ${kind} LIMIT 1`));
  return row ? { data: row.data as Record<string, unknown>, savedAt: Number(row.saved_at) } : null;
}

/** Saves it unless the account already holds a newer one; either way, answers with what the account holds now. */
export async function putSaved(userId: number, kind: SavedKind, raw: unknown): Promise<Saved | null> {
  const incoming = cleanSaved(raw);
  if (!incoming) return null;
  await table();
  await db.execute(sql`INSERT INTO user_saved (user_id, kind, data, saved_at)
    VALUES (${userId}, ${kind}, ${JSON.stringify(incoming.data)}::jsonb, ${incoming.savedAt})
    ON CONFLICT (user_id, kind) DO UPDATE SET data = EXCLUDED.data, saved_at = EXCLUDED.saved_at, updated_at = now()
    WHERE user_saved.saved_at < EXCLUDED.saved_at`);
  return getSaved(userId, kind);
}

/** Everything of his that this table holds goes (he deleted his account). */
export async function dropSaved(userId: number): Promise<void> {
  await table();
  await db.execute(sql`DELETE FROM user_saved WHERE user_id = ${userId}`);
}
