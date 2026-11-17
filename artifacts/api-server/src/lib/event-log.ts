import { sql } from "drizzle-orm";
import { db } from "@workspace/db";

/**
 * Riyal+'s own event log (17 Nov 2026, loop 1): a few anonymous events that tell whether the loop works, kept in
 * our own database (no third-party script). Each event carries an anonymous random id made in the visitor's
 * browser, the page it happened on, and a little data (store, card, source). No name, phone or account.
 */
export const LOGGED_EVENTS = ["wallet_finish", "store_open", "store_click", "upgrade_click", "apply_click", "member_home_view"] as const;
export type LoggedEvent = (typeof LOGGED_EVENTS)[number];

const isLogged = (name: string): name is LoggedEvent => (LOGGED_EVENTS as readonly string[]).includes(name);

let ready: Promise<void> | null = null;
export function ensureEventTable(): Promise<void> {
  if (!ready) {
    ready = (async () => {
      await db.execute(sql`CREATE TABLE IF NOT EXISTS site_events (
        id bigserial PRIMARY KEY,
        name text NOT NULL,
        visitor text NOT NULL,
        page text,
        data jsonb,
        created_at timestamptz NOT NULL DEFAULT now()
      )`);
      await db.execute(sql`CREATE INDEX IF NOT EXISTS site_events_name_time ON site_events (name, created_at)`);
    })();
    ready.catch(() => {
      ready = null;
    });
  }
  return ready;
}

/** Only small flat values are kept: strings (cut to 80), finite numbers and booleans, at most 8 keys. */
export function cleanEventData(raw: unknown): Record<string, string | number | boolean> {
  const out: Record<string, string | number | boolean> = {};
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return out;
  for (const [k, v] of Object.entries(raw).slice(0, 8)) {
    if (!/^[a-z_]{1,24}$/i.test(k)) continue;
    if (typeof v === "string") out[k] = v.slice(0, 80);
    else if (typeof v === "number" && Number.isFinite(v)) out[k] = v;
    else if (typeof v === "boolean") out[k] = v;
  }
  return out;
}

export interface EventInput {
  name: string;
  visitor: string;
  page?: string | null;
  data?: unknown;
}

/** Records one event; anything not on the list, or without a usable visitor id, is dropped (false). */
export async function recordEvent(e: EventInput): Promise<boolean> {
  if (!isLogged(e.name)) return false;
  const visitor = String(e.visitor ?? "").trim();
  if (!/^[A-Za-z0-9-]{8,64}$/.test(visitor)) return false;
  const page = typeof e.page === "string" ? e.page.slice(0, 200) : null;
  await ensureEventTable();
  await db.execute(sql`INSERT INTO site_events (name, visitor, page, data) VALUES (${e.name}, ${visitor}, ${page}, ${JSON.stringify(cleanEventData(e.data))}::jsonb)`);
  return true;
}

const rowsOf = (r: unknown): any[] => (Array.isArray(r) ? r : ((r as { rows?: any[] })?.rows ?? []));

/** For the admin: per Saudi week (Sunday first, Riyadh time), per event, how many times and how many different visitors. */
export async function weeklyEventCounts(weeks = 8): Promise<{ week: string; name: string; events: number; visitors: number }[]> {
  await ensureEventTable();
  const n = Math.max(1, Math.min(52, Math.round(weeks)));
  const res = await db.execute(sql`SELECT to_char(date_trunc('week', (created_at AT TIME ZONE 'Asia/Riyadh') + interval '1 day') - interval '1 day', 'YYYY-MM-DD') AS week, name,
      count(*)::int AS events, count(DISTINCT visitor)::int AS visitors
    FROM site_events
    WHERE created_at > now() - make_interval(weeks => ${n})
    GROUP BY 1, 2 ORDER BY 1 DESC, 2`);
  return rowsOf(res).map((r) => ({ week: String(r.week), name: String(r.name), events: Number(r.events), visitors: Number(r.visitors) }));
}

/** For the admin: where store-page visits and «روح للمتجر» clicks came from (the page before), over the same weeks. */
export async function eventSources(weeks = 8): Promise<{ name: string; from: string; events: number; visitors: number }[]> {
  await ensureEventTable();
  const n = Math.max(1, Math.min(52, Math.round(weeks)));
  const res = await db.execute(sql`SELECT name, coalesce(data->>'from', 'direct') AS src,
      count(*)::int AS events, count(DISTINCT visitor)::int AS visitors
    FROM site_events
    WHERE name IN ('store_open', 'store_click') AND created_at > now() - make_interval(weeks => ${n})
    GROUP BY 1, 2 ORDER BY 3 DESC LIMIT 40`);
  return rowsOf(res).map((r) => ({ name: String(r.name), from: String(r.src), events: Number(r.events), visitors: Number(r.visitors) }));
}
