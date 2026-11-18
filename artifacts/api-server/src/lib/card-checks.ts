import { sql } from "drizzle-orm";
import { db } from "@workspace/db";

/**
 * «مدقّقة» (18 Nov 2026, Architect's update §1.2): the Data Analyst's mark that a card's annual fee, fee waivers, caps
 * and minimum spend were checked against the bank's own terms. The wallet result leads with the gap («يفوتك») only
 * when every card in both wallets carries the mark; otherwise it leads with the total and marks the gap «تقدير».
 * The list starts empty, so until someone checks the cards every result leads with the total.
 */
let ready: Promise<void> | null = null;
export function ensureCardChecks(): Promise<void> {
  if (!ready) {
    ready = (async () => {
      // A mark taken away is kept as `checked = false` with its note, so nothing the analyst wrote is lost.
      await db.execute(sql`CREATE TABLE IF NOT EXISTS card_checks (
        card_id integer PRIMARY KEY,
        checked boolean NOT NULL DEFAULT true,
        checked_at timestamptz NOT NULL DEFAULT now(),
        note text
      )`);
    })();
    ready.catch(() => {
      ready = null;
    });
  }
  return ready;
}

const rowsOf = (r: unknown): any[] => (Array.isArray(r) ? r : ((r as { rows?: any[] })?.rows ?? []));

/** The checked cards, read at most once a minute (every wallet result asks). */
const TTL_MS = 60_000;
let cache: { at: number; ids: Promise<Set<number>> } | null = null;

export function checkedCardIds(now = Date.now()): Promise<Set<number>> {
  if (cache && now - cache.at < TTL_MS) return cache.ids;
  const ids = (async () => {
    await ensureCardChecks();
    return new Set(rowsOf(await db.execute(sql`SELECT card_id FROM card_checks WHERE checked`)).map((r) => Number(r.card_id)));
  })();
  cache = { at: now, ids };
  ids.catch(() => {
    cache = null;
  });
  return ids;
}

/** True when every one of these cards is checked (and there is at least one). */
export async function allChecked(cardIds: number[]): Promise<boolean> {
  if (cardIds.length === 0) return false;
  const checked = await checkedCardIds().catch(() => new Set<number>());
  return cardIds.every((id) => checked.has(id));
}

export interface CardCheck {
  cardId: number;
  checked: boolean;
  /** When the mark was last set or taken away. */
  checkedAt: string;
  note: string | null;
}

export async function listCardChecks(): Promise<CardCheck[]> {
  await ensureCardChecks();
  return rowsOf(await db.execute(sql`SELECT card_id, checked, checked_at, note FROM card_checks ORDER BY checked_at DESC`)).map((r) => ({
    cardId: Number(r.card_id),
    checked: r.checked === true || r.checked === "t",
    checkedAt: new Date(r.checked_at).toISOString(),
    note: r.note == null ? null : String(r.note),
  }));
}

/** Marks a card checked (with an optional note: what was checked, against which page) or takes the mark away. */
export async function setCardCheck(cardId: number, checked: boolean, note: string | null = null): Promise<void> {
  await ensureCardChecks();
  await db.execute(sql`INSERT INTO card_checks (card_id, checked, note) VALUES (${cardId}, ${checked}, ${note})
    ON CONFLICT (card_id) DO UPDATE SET checked = EXCLUDED.checked, checked_at = now(), note = coalesce(EXCLUDED.note, card_checks.note)`);
  cache = null;
}
