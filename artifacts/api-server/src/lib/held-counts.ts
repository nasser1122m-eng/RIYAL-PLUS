import { sql } from "drizzle-orm";
import { db } from "@workspace/db";

/**
 * «كم واحد معه هذي البطاقة؟» (18 Nov 2026, Head of Product's words §7): how many finished wallets said they hold each
 * card, per Saudi week. Only the count is kept: no visitor id, no page, no time beyond the week. After a couple of weeks
 * it ranks the most-held cards, which tells the Data Analyst which cards to check first (the gap leads only on checked
 * cards) and answers a bank's first question: how many of our visitors hold its cards. The team's browsers aren't
 * counted.
 */
let ready: Promise<void> | null = null;
export function ensureHeldCounts(): Promise<void> {
  if (!ready) {
    ready = (async () => {
      await db.execute(sql`CREATE TABLE IF NOT EXISTS held_card_counts (
        week date NOT NULL,
        card_id integer NOT NULL,
        count integer NOT NULL DEFAULT 0,
        PRIMARY KEY (week, card_id)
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

/** Adds one to each card's count for this week. At most 12 cards, each once. */
export async function countHeldCards(cardIds: number[]): Promise<number> {
  const ids = [...new Set(cardIds.filter((id) => Number.isSafeInteger(id) && id > 0))].slice(0, 12);
  if (ids.length === 0) return 0;
  await ensureHeldCounts();
  for (const id of ids) {
    await db.execute(sql`INSERT INTO held_card_counts (week, card_id, count) VALUES (${WEEK}, ${id}, 1)
      ON CONFLICT (week, card_id) DO UPDATE SET count = held_card_counts.count + 1`);
  }
  return ids.length;
}

/** For the admin: the most-held cards over the last weeks, most first. */
export async function mostHeldCards(weeks = 8, limit = 30): Promise<{ cardId: number; count: number }[]> {
  await ensureHeldCounts();
  const n = Math.max(1, Math.min(52, Math.round(weeks)));
  const res = await db.execute(sql`SELECT card_id, sum(count)::int AS n FROM held_card_counts
    WHERE week > (now() AT TIME ZONE 'Asia/Riyadh')::date - make_interval(weeks => ${n})
    GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT ${Math.max(1, Math.min(100, limit))}`);
  return rowsOf(res).map((r) => ({ cardId: Number(r.card_id), count: Number(r.n) }));
}
