import { sql } from "drizzle-orm";
import { db } from "@workspace/db";
import { OFFICIAL_OFFERS } from "../data/official-offers";
import { ALERT_DAYS } from "./offer-alerts";

/**
 * The day the server first saw each of the banks' offers (28 Nov 2026), for «عرض جديد على بطاقتك»
 * (lib/offer-alerts.ts has the rules). Kept apart from the rules so they can be tested with no database.
 */
const DAY_MS = 86_400_000;

const rowsOf = (r: unknown): any[] => (Array.isArray(r) ? r : ((r as { rows?: any[] })?.rows ?? []));

let synced: Promise<void> | null = null;
/**
 * Once per server start: the table exists, and every offer in the list has a row. The first fill marks all of them
 * as the starting point; an offer added to the list later gets the moment of the start that first carried it.
 */
function syncFirstSeen(): Promise<void> {
  if (!synced) {
    synced = (async () => {
      await db.execute(sql`CREATE TABLE IF NOT EXISTS offer_first_seen (
        offer_id text PRIMARY KEY,
        first_seen timestamptz NOT NULL DEFAULT now(),
        baseline boolean NOT NULL DEFAULT false
      )`);
      const [count] = rowsOf(await db.execute(sql`SELECT count(*)::int AS n FROM offer_first_seen`));
      const baseline = Number(count?.n ?? 0) === 0;
      const ids = OFFICIAL_OFFERS.map((o) => o.id);
      for (let i = 0; i < ids.length; i += 200) {
        const part = ids.slice(i, i + 200);
        await db.execute(sql`INSERT INTO offer_first_seen (offer_id, baseline)
          SELECT x, ${baseline}::boolean FROM unnest(${sql.raw(`ARRAY[${part.map((id) => `'${id.replace(/'/g, "''")}'`).join(",")}]::text[]`)}) AS x
          ON CONFLICT (offer_id) DO NOTHING`);
      }
    })();
    synced.catch(() => {
      synced = null;
    });
  }
  return synced;
}

/** The offers that came after the starting point and were first seen within the alert's days. Never throws. */
export async function recentFirstSeen(now: Date): Promise<Map<string, Date>> {
  try {
    await syncFirstSeen();
    const since = new Date(now.getTime() - ALERT_DAYS * DAY_MS);
    const rows = rowsOf(await db.execute(sql`SELECT offer_id, first_seen FROM offer_first_seen WHERE baseline = false AND first_seen >= ${since.toISOString()}::timestamptz`));
    return new Map(rows.map((r) => [String(r.offer_id), new Date(r.first_seen)]));
  } catch {
    // Without the table there are no «new» alerts; the «ending» ones need no table and still show.
    return new Map();
  }
}
