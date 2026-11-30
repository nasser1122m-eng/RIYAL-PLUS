import { sql } from "drizzle-orm";
import { db } from "@workspace/db";

/**
 * «وش الاشتراكات اللي يكتبونها العملاء؟» (30 Nov 2026, the owner: «ضيف العداد»). When a statement shows a payment
 * through a store (Apple, Google Play) and he names it himself, with a name the catalogue does not hold, that name
 * adds one to its count for the week. It tells us which subscriptions to read a price for next, as ChatGPT was.
 *
 * Only the count is kept: the name as he typed it (made plain below), the store, and the Saudi week. No visitor
 * id, no account, no amount, no page, no time beyond the week. The team's browsers aren't counted.
 */
export const VIA_STORES = ["apple", "google"] as const;
export type ViaStore = (typeof VIA_STORES)[number];
export const isViaStore = (v: unknown): v is ViaStore => typeof v === "string" && (VIA_STORES as readonly string[]).includes(v);

/**
 * A typed name as it is counted: one line of letters, digits and the few marks a name uses, forty at most, with no
 * run of four digits or more (a phone, a card, a reference) and in small letters, so «ChatGPT» and «chatgpt» are one
 * row. Null when nothing of a name is left.
 */
export function cleanViaName(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const name = raw
    .normalize("NFKC")
    .replace(/\d{4,}/g, " ")
    .replace(/[^\p{L}\p{N}\s.&'’+-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 40)
    .trim()
    .toLowerCase();
  return name.length >= 2 && /\p{L}/u.test(name) ? name : null;
}

let ready: Promise<void> | null = null;
export function ensureViaNames(): Promise<void> {
  if (!ready) {
    ready = (async () => {
      await db.execute(sql`CREATE TABLE IF NOT EXISTS via_name_counts (
        week date NOT NULL,
        store text NOT NULL,
        name text NOT NULL,
        count integer NOT NULL DEFAULT 0,
        PRIMARY KEY (week, store, name)
      )`);
    })();
    ready.catch(() => {
      ready = null;
    });
  }
  return ready;
}

const rowsOf = (r: unknown): any[] => (Array.isArray(r) ? r : ((r as { rows?: any[] })?.rows ?? []));
/** This Saudi week's Sunday (Riyadh time). */
const WEEK = sql`(date_trunc('week', (now() AT TIME ZONE 'Asia/Riyadh') + interval '1 day') - interval '1 day')::date`;

/** Adds one to the name's count for this week; false when the name or the store says nothing. */
export async function countViaName(store: unknown, raw: unknown): Promise<boolean> {
  const name = cleanViaName(raw);
  if (!name || !isViaStore(store)) return false;
  await ensureViaNames();
  await db.execute(sql`INSERT INTO via_name_counts (week, store, name, count) VALUES (${WEEK}, ${store}, ${name}, 1)
    ON CONFLICT (week, store, name) DO UPDATE SET count = via_name_counts.count + 1`);
  return true;
}

/** For the admin: the names typed most over the last weeks, most first. */
export async function topViaNames(weeks = 8, limit = 50): Promise<{ name: string; store: string; count: number }[]> {
  await ensureViaNames();
  const n = Math.max(1, Math.min(52, Math.round(weeks)));
  const res = await db.execute(sql`SELECT name, store, sum(count)::int AS n FROM via_name_counts
    WHERE week > (now() AT TIME ZONE 'Asia/Riyadh')::date - make_interval(weeks => ${n})
    GROUP BY 1, 2 ORDER BY 3 DESC, 1 LIMIT ${Math.max(1, Math.min(200, limit))}`);
  return rowsOf(res).map((r) => ({ name: String(r.name), store: String(r.store), count: Number(r.n) }));
}
