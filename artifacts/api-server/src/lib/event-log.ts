import { sql } from "drizzle-orm";
import { db } from "@workspace/db";

/**
 * Riyal+'s own event log (17 Nov 2026, loop 1; bank clicks 18 Nov 2026): a few anonymous events that tell whether the
 * loop works and which banks we send people to, kept in our own database (no third-party script). Each event carries
 * an anonymous random id made in the visitor's browser, the page it happened on, and a little data (store, card,
 * bank, source). No name, phone, email, account or IP.
 *
 * The team marks its own browsers with a `?team=1` link; their events are kept (marked `team`) but left out of every
 * count, because the team's own testing could otherwise be most of the traffic.
 */
export const LOGGED_EVENTS = [
  "wallet_finish",
  "store_open",
  "store_click",
  "upgrade_click",
  "apply_click",
  "member_home_view",
  // 18 Nov 2026 (release A): every bank link («قدّم الآن», «تحقق لدى البنك», a bank's site) and «افتح العرض».
  "bank_outbound_click",
  "offer_click",
  // 19 Nov 2026 (release A3): the first page of each visit, with the `?src=` its link carried (Growth's channels).
  "visit_start",
  // 2 Dec 2026 (the first test with real people): a statement read on his device, or not read, with the file's kind
  // and the reason (locked, a scan, no rows…), and a press on «اشترك». Nothing of what a statement holds.
  "statement_ok",
  "statement_failed",
  "plus_offer_tap",
  // 23 Dec 2026 (the start journey): each step reached, by its name alone (name, spend, cards, subs, total), and
  // the sight of the figure with «افتح نتيجتي بـ 15 ريال» under it. With `plus_offer_tap` they say how many of
  // those who saw the price pressed it. No name, no figure, no card, no commitment.
  "journey_step",
  "plus_offer_seen",
] as const;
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
      await db.execute(sql`ALTER TABLE site_events ADD COLUMN IF NOT EXISTS team boolean NOT NULL DEFAULT false`);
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
  /** A team browser (marked with ?team=1): kept, never counted. */
  team?: boolean;
}

/** Records one event; anything not on the list, or without a usable visitor id, is dropped (false). */
export async function recordEvent(e: EventInput): Promise<boolean> {
  if (!isLogged(e.name)) return false;
  const visitor = String(e.visitor ?? "").trim();
  if (!/^[A-Za-z0-9-]{8,64}$/.test(visitor)) return false;
  const page = typeof e.page === "string" ? e.page.slice(0, 200) : null;
  await ensureEventTable();
  await db.execute(sql`INSERT INTO site_events (name, visitor, page, data, team) VALUES (${e.name}, ${visitor}, ${page}, ${JSON.stringify(cleanEventData(e.data))}::jsonb, ${e.team === true})`);
  return true;
}

const rowsOf = (r: unknown): any[] => (Array.isArray(r) ? r : ((r as { rows?: any[] })?.rows ?? []));
const span = (weeks: number) => Math.max(1, Math.min(52, Math.round(weeks)));
/** A Saudi week starts on Sunday (Riyadh time). */
const WEEK = sql`to_char(date_trunc('week', (created_at AT TIME ZONE 'Asia/Riyadh') + interval '1 day') - interval '1 day', 'YYYY-MM-DD')`;

/** For the admin: per Saudi week (Sunday first, Riyadh time), per event, how many times and how many different visitors. */
export async function weeklyEventCounts(weeks = 8): Promise<{ week: string; name: string; events: number; visitors: number }[]> {
  await ensureEventTable();
  const res = await db.execute(sql`SELECT ${WEEK} AS week, name,
      count(*)::int AS events, count(DISTINCT visitor)::int AS visitors
    FROM site_events
    WHERE NOT team AND created_at > now() - make_interval(weeks => ${span(weeks)})
    GROUP BY 1, 2 ORDER BY 1 DESC, 2`);
  return rowsOf(res).map((r) => ({ week: String(r.week), name: String(r.name), events: Number(r.events), visitors: Number(r.visitors) }));
}

/** For the admin: where store-page visits and «روح للمتجر» clicks came from (the page before), over the same weeks. */
export async function eventSources(weeks = 8): Promise<{ name: string; from: string; events: number; visitors: number }[]> {
  await ensureEventTable();
  const res = await db.execute(sql`SELECT name, coalesce(data->>'from', 'direct') AS src,
      count(*)::int AS events, count(DISTINCT visitor)::int AS visitors
    FROM site_events
    WHERE NOT team AND name IN ('store_open', 'store_click') AND created_at > now() - make_interval(weeks => ${span(weeks)})
    GROUP BY 1, 2 ORDER BY 3 DESC LIMIT 40`);
  return rowsOf(res).map((r) => ({ name: String(r.name), from: String(r.src), events: Number(r.events), visitors: Number(r.visitors) }));
}

/**
 * «قدّم الآن» clicks per bank, per Saudi week: clicks to the bank's page, not applications. Only `link = apply`
 * (the bank event also carries «تحقق لدى البنك», a card's source page and a bank's site, counted in `other`).
 */
export async function bankClicks(weeks = 8): Promise<{ week: string; bank: string; clicks: number; visitors: number; other: number }[]> {
  await ensureEventTable();
  const res = await db.execute(sql`SELECT ${WEEK} AS week, coalesce(data->>'bank', 'unknown') AS bank,
      count(*) FILTER (WHERE data->>'link' = 'apply')::int AS clicks,
      count(DISTINCT visitor) FILTER (WHERE data->>'link' = 'apply')::int AS visitors,
      count(*) FILTER (WHERE data->>'link' IS DISTINCT FROM 'apply')::int AS other
    FROM site_events
    WHERE NOT team AND name = 'bank_outbound_click' AND created_at > now() - make_interval(weeks => ${span(weeks)})
    GROUP BY 1, 2 ORDER BY 1 DESC, 3 DESC`);
  return rowsOf(res).map((r) => ({ week: String(r.week), bank: String(r.bank), clicks: Number(r.clicks), visitors: Number(r.visitors), other: Number(r.other) }));
}

/** «قدّم الآن» clicks per card over the same weeks, most first. */
export async function cardClicks(weeks = 8): Promise<{ bank: string; card: string; clicks: number; visitors: number }[]> {
  await ensureEventTable();
  const res = await db.execute(sql`SELECT coalesce(data->>'bank', 'unknown') AS bank, coalesce(data->>'card', 'unknown') AS card,
      count(*)::int AS clicks, count(DISTINCT visitor)::int AS visitors
    FROM site_events
    WHERE NOT team AND name = 'bank_outbound_click' AND data->>'link' = 'apply' AND created_at > now() - make_interval(weeks => ${span(weeks)})
    GROUP BY 1, 2 ORDER BY 3 DESC LIMIT 60`);
  return rowsOf(res).map((r) => ({ bank: String(r.bank), card: String(r.card), clicks: Number(r.clicks), visitors: Number(r.visitors) }));
}

/**
 * Release A3 (19 Nov 2026, Growth's channels): per `?src=` in the landing link, how many visits and different visitors,
 * how many visitors saved a wallet in a visit that came from it (`src`), and how many saved one after first coming from
 * it (`first`, kept in the browser). Visits without a source count as «direct». Wallets saved before A3 carry neither
 * key, so they are left out rather than counted as direct.
 */
export async function channelCounts(weeks = 8): Promise<{ src: string; visits: number; visitors: number; wallets: number; walletsFirst: number }[]> {
  await ensureEventTable();
  const since = sql`created_at > now() - make_interval(weeks => ${span(weeks)})`;
  const res = await db.execute(sql`WITH v AS (
      SELECT coalesce(data->>'src', 'direct') AS src, count(*)::int AS visits, count(DISTINCT visitor)::int AS visitors
      FROM site_events WHERE NOT team AND name = 'visit_start' AND ${since} GROUP BY 1
    ), w AS (
      SELECT data->>'src' AS src, count(DISTINCT visitor)::int AS wallets
      FROM site_events WHERE NOT team AND name = 'wallet_finish' AND data ? 'src' AND ${since} GROUP BY 1
    ), f AS (
      SELECT data->>'first' AS src, count(DISTINCT visitor)::int AS wallets_first
      FROM site_events WHERE NOT team AND name = 'wallet_finish' AND data ? 'first' AND ${since} GROUP BY 1
    ), s AS (SELECT src FROM v UNION SELECT src FROM w UNION SELECT src FROM f)
    SELECT s.src, coalesce(v.visits, 0) AS visits, coalesce(v.visitors, 0) AS visitors,
      coalesce(w.wallets, 0) AS wallets, coalesce(f.wallets_first, 0) AS wallets_first
    FROM s LEFT JOIN v ON v.src = s.src LEFT JOIN w ON w.src = s.src LEFT JOIN f ON f.src = s.src
    ORDER BY 2 DESC, 4 DESC, 1 LIMIT 40`);
  return rowsOf(res).map((r) => ({ src: String(r.src), visits: Number(r.visits), visitors: Number(r.visitors), wallets: Number(r.wallets), walletsFirst: Number(r.wallets_first) }));
}

/** How many events the team's own browsers sent over the same weeks (kept out of every count above). */
export async function teamEvents(weeks = 8): Promise<number> {
  await ensureEventTable();
  const [row] = rowsOf(await db.execute(sql`SELECT count(*)::int AS n FROM site_events WHERE team AND created_at > now() - make_interval(weeks => ${span(weeks)})`));
  return Number(row?.n ?? 0);
}

/**
 * «المحافظ اللي رجعت» (18 Nov 2026, Architect's update §2), the weekly measure until purchases are reported: browsers
 * that finished a wallet in the 30 days before the week, and came back in the week to the home page with it
 * (`member_home_view`) or to a store page (`store_open`; the finished wallet is what makes it «with a wallet»). Next to
 * it, how many times those browsers pressed «روح للمتجر» in the week. The team's browsers are left out. A floor and a
 * trend: Safari clears a site's saved data after 7 days without a visit, so some returns look new.
 */
export async function returningWallets(weeks = 8): Promise<{ week: string; returning: number; storeClicks: number }[]> {
  await ensureEventTable();
  const n = span(weeks);
  const res = await db.execute(sql`WITH weeks AS (
      SELECT generate_series(
        date_trunc('week', (now() AT TIME ZONE 'Asia/Riyadh') + interval '1 day') - interval '1 day' - make_interval(weeks => ${n - 1}),
        date_trunc('week', (now() AT TIME ZONE 'Asia/Riyadh') + interval '1 day') - interval '1 day',
        interval '1 week') AS ws
    ),
    ev AS (
      SELECT visitor, name, (created_at AT TIME ZONE 'Asia/Riyadh') AS t FROM site_events
      WHERE NOT team AND created_at > now() - make_interval(weeks => ${n}) - interval '31 days'
        AND name IN ('wallet_finish', 'member_home_view', 'store_open', 'store_click')
    ),
    back AS (
      SELECT DISTINCT w.ws, e.visitor
      FROM weeks w JOIN ev e ON e.t >= w.ws AND e.t < w.ws + interval '1 week'
      WHERE e.name IN ('member_home_view', 'store_open')
        AND EXISTS (SELECT 1 FROM ev f WHERE f.visitor = e.visitor AND f.name = 'wallet_finish' AND f.t >= w.ws - interval '30 days' AND f.t < w.ws)
    )
    SELECT to_char(w.ws, 'YYYY-MM-DD') AS week,
      (SELECT count(*) FROM back b WHERE b.ws = w.ws)::int AS returning,
      (SELECT count(*) FROM ev e JOIN back b ON b.visitor = e.visitor AND b.ws = w.ws
        WHERE e.name = 'store_click' AND e.t >= w.ws AND e.t < w.ws + interval '1 week')::int AS store_clicks
    FROM weeks w ORDER BY 1 DESC`);
  return rowsOf(res).map((r) => ({ week: String(r.week), returning: Number(r.returning), storeClicks: Number(r.store_clicks) }));
}

/**
 * For the owner: the start journey over the last `days` days: how many different visitors reached each step, saw
 * the price, and pressed it. The team's own browsers are left out.
 */
export async function journeyFunnel(days = 30): Promise<{ name: string; step: string | null; events: number; visitors: number }[]> {
  await ensureEventTable();
  const lookback = Math.max(1, Math.min(365, Math.round(days)));
  const res = await db.execute(sql`SELECT name, data->>'step' AS step, count(*)::int AS events, count(DISTINCT visitor)::int AS visitors
    FROM site_events
    WHERE NOT team AND created_at > now() - make_interval(days => ${lookback})
      AND name IN ('journey_step', 'plus_offer_seen', 'plus_offer_tap', 'statement_ok', 'statement_failed')
    GROUP BY 1, 2`);
  return rowsOf(res).map((r) => ({ name: String(r.name), step: r.step == null ? null : String(r.step), events: Number(r.events), visitors: Number(r.visitors) }));
}
