import { randomBytes } from "node:crypto";
import { desc, eq, sql } from "drizzle-orm";
import { db, loyaltyLedgerTable } from "@workspace/db";
import { LOYALTY_LEVELS, levelFor } from "@workspace/loyalty-rules";
import { STORES, storeBySlug, type Store } from "../data/stores";
import { appendLedger, balanceOf, lifetimeOf, lockMember, type Tx } from "./loyalty";
import { logger } from "./logger";

/**
 * «نقاط ريال+» from store purchases (owner's decision, 17 Nov 2026).
 *
 * The visitor goes to a store through Riyal+'s affiliate link; the network (ArabClicks) reports the purchase against
 * the click's ID; Riyal+ gives the visitor half of its commission as points, 100 points to the riyal. Points wait as
 * «معلّقة» until the store approves the purchase (after its return window), then join the balance in the same ledger as
 * the rewards shop (lib/loyalty.ts), so redeeming works as it already does.
 *
 * SHOP_POINTS: «off» shows nothing about points. «on» shows points only for stores with a real affiliate link and
 * commission. «demo» fills example commissions; the API marks them `example: true` and the pages say «مثال». Unset
 * means SHOP_POINTS_DEFAULT below (the examples, since 18 Nov 2026).
 */
export type ShopPointsMode = "off" | "demo" | "on";
/**
 * With SHOP_POINTS unset: the example rates, marked «مثال» on every page (Nasser, 18 Nov 2026, 20:30: «show the points
 * for now even if its example»). No store has signed yet, so nobody earns them; the pages say «قريباً», and example
 * rates are never added to a riyal total. SHOP_POINTS=off hides them again; «on» once a store has signed.
 */
export const SHOP_POINTS_DEFAULT: ShopPointsMode = "demo";
export const shopPointsMode = (): ShopPointsMode => {
  const v = (process.env.SHOP_POINTS ?? "").trim().toLowerCase();
  return v === "on" ? "on" : v === "demo" ? "demo" : v === "off" ? "off" : SHOP_POINTS_DEFAULT;
};

/**
 * The visitor's share of Riyal+'s commission: 80% (Nasser, 18 Nov 2026, 21:05: «أنا 80% من العمولة حقتي بعطيها نقاط
 * للعميل»; it was half since 17 Nov). The share published on the site: verify with a professional.
 */
export const USER_SHARE = 0.8;
export const POINTS_PER_SAR = 100;
export const MIN_REDEEM_POINTS = 2500;
export const WELCOME_BONUS = 1000;
export const CHALLENGE = { stores: 3, bonus: 500 } as const;
/** Extra points on every approved purchase, by level (the level comes from the points ever earned). */
export const LEVEL_BONUS_PCT: Record<string, number> = { bronze: 0, silver: 5, gold: 10, platinum: 15 };

/** Example commissions for «demo»: the low end of what the 11 Nov review found, always marked «مثال», never shown as real. */
const DEMO_COMMISSION_PCT: Record<string, number> = {
  noon: 4, amazon: 4, namshi: 6, shein: 6, trendyol: 6, farfetch: 6, ounass: 6, vogacloset: 6, goldenscent: 6,
  niceone: 6, sephora: 6, jarir: 6, extra: 4, ikea: 4, booking: 4, agoda: 4, almosafer: 4, halalbooking: 4,
  hungerstation: 2, careem: 2,
};

const round1 = (n: number) => Math.round(n * 10) / 10;
/** node-postgres and Neon return rows in slightly different shapes. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const rowsOf = (result: unknown): any[] => ((result as { rows?: unknown[] }).rows ?? (result as unknown[]));

/** Points per riyal at a store (= percent back), or null when this store earns no points right now. */
export function storePoints(store: Store): { rate: number; example: boolean } | null {
  const mode = shopPointsMode();
  if (mode === "off") return null;
  if (store.affiliateUrl && store.commissionPct != null) return { rate: round1(store.commissionPct * USER_SHARE), example: false };
  if (mode === "demo" && DEMO_COMMISSION_PCT[store.slug] != null) return { rate: round1(DEMO_COMMISSION_PCT[store.slug]! * USER_SHARE), example: true };
  return null;
}

/** The program as the pages need it. */
export function programInfo() {
  const mode = shopPointsMode();
  return {
    mode,
    sharePct: USER_SHARE * 100,
    pointsPerSar: POINTS_PER_SAR,
    minRedeem: MIN_REDEEM_POINTS,
    welcomeBonus: WELCOME_BONUS,
    challenge: { ...CHALLENGE },
    levels: LOYALTY_LEVELS.map((l) => ({ key: l.key, labelAr: l.labelAr, min: l.min, bonusPct: LEVEL_BONUS_PCT[l.key] ?? 0 })),
    storesWithPoints: STORES.filter((s) => storePoints(s) != null).length,
  };
}

/* ------------------------------------------------------------------ */
/* Tables: created on first use, additive and safe to repeat.          */
/* ------------------------------------------------------------------ */

let ready: Promise<void> | null = null;
export function ensureShopPointsTables(): Promise<void> {
  ready ??= (async () => {
    await db.execute(sql`
      create table if not exists shop_clicks (
        id text primary key,
        user_id integer,
        store_slug text not null,
        created_at timestamptz not null default now()
      )`);
    await db.execute(sql`create index if not exists shop_clicks_user on shop_clicks (user_id, created_at)`);
    await db.execute(sql`create index if not exists shop_clicks_store on shop_clicks (store_slug, created_at)`);
    await db.execute(sql`
      create table if not exists shop_purchases (
        id serial primary key,
        network text not null,
        transaction_id text not null,
        click_id text,
        user_id integer,
        store_slug text,
        order_sar numeric(12,2),
        commission_sar numeric(12,2),
        points integer not null default 0,
        status text not null,
        ledger_id integer,
        created_at timestamptz not null default now(),
        updated_at timestamptz not null default now(),
        unique (network, transaction_id)
      )`);
    await db.execute(sql`create index if not exists shop_purchases_user on shop_purchases (user_id, created_at)`);
    await db.execute(sql`
      create table if not exists shop_bonuses (
        user_id integer not null,
        key text not null,
        points integer not null,
        created_at timestamptz not null default now(),
        primary key (user_id, key)
      )`);
  })().catch((err) => {
    ready = null;
    throw err;
  });
  return ready;
}

/* ------------------------------------------------------------------ */
/* Clicks: one ID per trip to a store, passed to the network.          */
/* ------------------------------------------------------------------ */

const CLICK_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";
export function newClickId(): string {
  const bytes = randomBytes(14);
  let s = "rp";
  for (const b of bytes) s += CLICK_ALPHABET[b % CLICK_ALPHABET.length];
  return s;
}

/** Where the visitor lands: the affiliate link with this click's ID, or the store's own page. */
export function outboundUrl(store: Store, clickId: string): string {
  if (!store.affiliateUrl) return store.url;
  return store.affiliateUrl.includes("{click_id}") ? store.affiliateUrl.split("{click_id}").join(encodeURIComponent(clickId)) : store.affiliateUrl;
}

export async function recordClick(store: Store, userId: number | null): Promise<string> {
  const id = newClickId();
  await ensureShopPointsTables();
  await db.execute(sql`insert into shop_clicks (id, user_id, store_slug) values (${id}, ${userId}, ${store.slug})`);
  return id;
}

/* ------------------------------------------------------------------ */
/* Purchases reported by the network.                                  */
/* ------------------------------------------------------------------ */

export type PurchaseStatus = "pending" | "approved" | "rejected";

/** Networks name statuses differently; anything not clearly approved or rejected waits as pending. */
export function normalizeStatus(raw: unknown): PurchaseStatus {
  const v = String(raw ?? "").trim().toLowerCase();
  if (["approved", "approve", "confirmed", "paid", "1", "accepted", "valid"].includes(v)) return "approved";
  if (["rejected", "reject", "declined", "cancelled", "canceled", "reversed", "invalid", "-1", "2"].includes(v)) return "rejected";
  return "pending";
}

/** Base points for a commission (before any level bonus). */
export const pointsForCommission = (commissionSar: number): number => Math.max(0, Math.round(commissionSar * USER_SHARE * POINTS_PER_SAR));

export interface PurchaseReport {
  network: string;
  transactionId: string;
  clickId: string | null;
  status: PurchaseStatus;
  orderSar: number | null;
  commissionSar: number | null;
}

interface PurchaseRow {
  id: number;
  user_id: number | null;
  store_slug: string | null;
  status: PurchaseStatus;
  points: number;
  ledger_id: number | null;
  created_at: string | Date;
}

const riyadhMonth = (d: Date): string => new Date(d.getTime() + 3 * 3600_000).toISOString().slice(0, 7);

async function giveBonusOnce(tx: Tx, userId: number, key: string, points: number, noteAr: string): Promise<boolean> {
  const res = await tx.execute(sql`insert into shop_bonuses (user_id, key, points) values (${userId}, ${key}, ${points}) on conflict do nothing returning user_id`);
  if (!rowsOf(res).length) return false;
  await appendLedger(tx, { userId, kind: "earn", points, noteAr });
  return true;
}

/** Approval: points (with the level's bonus) into the balance, then the welcome and monthly bonuses when due. */
async function approve(tx: Tx, row: PurchaseRow, base: number): Promise<{ points: number; ledgerId: number | null }> {
  if (row.user_id == null || base <= 0) return { points: base, ledgerId: null };
  const userId = row.user_id;
  await lockMember(tx, userId);
  const { level } = levelFor(await lifetimeOf(tx, userId));
  const points = Math.round(base * (1 + (LEVEL_BONUS_PCT[level.key] ?? 0) / 100));
  const store = row.store_slug ? storeBySlug(row.store_slug) : undefined;
  await appendLedger(tx, { userId, kind: "earn", points, noteAr: `شراء من ${store?.nameAr ?? "متجر"}` });
  const [last] = await tx.select({ id: loyaltyLedgerTable.id }).from(loyaltyLedgerTable)
    .where(eq(loyaltyLedgerTable.userId, userId)).orderBy(desc(loyaltyLedgerTable.id)).limit(1);
  await giveBonusOnce(tx, userId, "welcome", WELCOME_BONUS, "مكافأة الترحيب: أول شراء مؤكد");
  const month = riyadhMonth(new Date(row.created_at));
  const stores = await tx.execute(sql`
    select count(distinct store_slug)::int as n from shop_purchases
    where user_id = ${userId} and status = 'approved' and to_char(created_at + interval '3 hours', 'YYYY-MM') = ${month}`);
  const n = Number((rowsOf(stores)[0] as { n?: number } | undefined)?.n ?? 0);
  if (n >= CHALLENGE.stores) await giveBonusOnce(tx, userId, `challenge-${month}`, CHALLENGE.bonus, `تحدي الشهر ${month}: ${CHALLENGE.stores} متاجر`);
  return { points, ledgerId: last?.id ?? null };
}

/** A purchase approved earlier and now cancelled: take its points back (as far as the balance allows; logged). */
async function reverse(tx: Tx, row: PurchaseRow): Promise<void> {
  if (row.user_id == null || row.points <= 0) return;
  await lockMember(tx, row.user_id);
  const balance = await balanceOf(tx, row.user_id);
  const take = Math.min(row.points, Math.max(0, balance));
  if (take < row.points) logger.warn({ purchaseId: row.id, points: row.points, balance }, "Shop purchase reversed after its points were spent");
  if (take > 0) {
    const store = row.store_slug ? storeBySlug(row.store_slug) : undefined;
    await appendLedger(tx, { userId: row.user_id, kind: "reverse", points: -take, noteAr: `إلغاء شراء من ${store?.nameAr ?? "متجر"}` });
  }
}

/** Apply one report from the network. Safe to repeat: the same report twice changes nothing. */
export async function applyPurchaseReport(report: PurchaseReport): Promise<{ id: number; status: PurchaseStatus; points: number }> {
  await ensureShopPointsTables();
  return db.transaction(async (tx) => {
    let userId: number | null = null;
    let storeSlug: string | null = null;
    if (report.clickId) {
      const click = await tx.execute(sql`select user_id, store_slug from shop_clicks where id = ${report.clickId}`);
      const c = rowsOf(click)[0] as { user_id: number | null; store_slug: string } | undefined;
      userId = c?.user_id ?? null;
      storeSlug = c?.store_slug ?? null;
    }
    const base = report.commissionSar != null ? pointsForCommission(report.commissionSar) : 0;
    const found = await tx.execute(sql`
      select id, user_id, store_slug, status, points, ledger_id, created_at from shop_purchases
      where network = ${report.network} and transaction_id = ${report.transactionId} for update`);
    let row = rowsOf(found)[0] as PurchaseRow | undefined;
    if (!row) {
      const ins = await tx.execute(sql`
        insert into shop_purchases (network, transaction_id, click_id, user_id, store_slug, order_sar, commission_sar, points, status)
        values (${report.network}, ${report.transactionId}, ${report.clickId}, ${userId}, ${storeSlug}, ${report.orderSar}, ${report.commissionSar}, ${base}, 'pending')
        returning id, user_id, store_slug, status, points, ledger_id, created_at`);
      row = rowsOf(ins)[0] as PurchaseRow;
    } else if (report.commissionSar != null && row.status === "pending") {
      await tx.execute(sql`update shop_purchases set order_sar = ${report.orderSar}, commission_sar = ${report.commissionSar}, points = ${base}, updated_at = now() where id = ${row.id}`);
      row.points = base;
    }
    const from = row.status;
    const to = report.status;
    if (from === to || from === "rejected") return { id: row.id, status: from, points: row.points };
    if (to === "approved") {
      const { points, ledgerId } = await approve(tx, row, row.points);
      await tx.execute(sql`update shop_purchases set status = 'approved', points = ${points}, ledger_id = ${ledgerId}, updated_at = now() where id = ${row.id}`);
      return { id: row.id, status: "approved" as const, points };
    }
    if (to === "rejected") {
      if (from === "approved") await reverse(tx, row);
      await tx.execute(sql`update shop_purchases set status = 'rejected', updated_at = now() where id = ${row.id}`);
      return { id: row.id, status: "rejected" as const, points: row.points };
    }
    // approved → pending is not a real move: keep approved.
    return { id: row.id, status: from, points: row.points };
  });
}

/* ------------------------------------------------------------------ */
/* What a member sees.                                                 */
/* ------------------------------------------------------------------ */

export async function myShopPoints(userId: number, now = new Date()) {
  await ensureShopPointsTables();
  const rows = rowsOf(await db.execute(sql`
    select id, store_slug, order_sar, points, status, created_at from shop_purchases
    where user_id = ${userId} order by created_at desc limit 100`)) as {
    id: number; store_slug: string | null; order_sar: string | null; points: number; status: PurchaseStatus; created_at: string | Date;
  }[];
  const month = riyadhMonth(now);
  const monthStores = [...new Set(rows
    .filter((r) => r.status !== "rejected" && riyadhMonth(new Date(r.created_at)) === month && r.store_slug)
    .map((r) => r.store_slug!))];
  const bonus = rowsOf(await db.execute(sql`select 1 from shop_bonuses where user_id = ${userId} and key = ${`challenge-${month}`}`)).length > 0;
  const lifetime = await lifetimeOf(db, userId);
  const { level, next, progress } = levelFor(lifetime);
  return {
    program: programInfo(),
    balance: await balanceOf(db, userId),
    lifetime,
    level: { key: level.key, labelAr: level.labelAr, min: level.min, bonusPct: LEVEL_BONUS_PCT[level.key] ?? 0 },
    nextLevel: next ? { key: next.key, labelAr: next.labelAr, min: next.min, bonusPct: LEVEL_BONUS_PCT[next.key] ?? 0 } : null,
    levelProgress: progress,
    pendingPoints: rows.filter((r) => r.status === "pending").reduce((s, r) => s + r.points, 0),
    challenge: {
      month,
      target: CHALLENGE.stores,
      bonus: CHALLENGE.bonus,
      done: bonus,
      stores: monthStores.map((slug) => storeBySlug(slug)?.nameAr ?? slug),
    },
    purchases: rows.map((r) => ({
      id: r.id,
      storeSlug: r.store_slug,
      storeNameAr: (r.store_slug && storeBySlug(r.store_slug)?.nameAr) || "متجر",
      orderSar: r.order_sar == null ? null : Number(r.order_sar),
      points: r.points,
      status: r.status,
      createdAt: new Date(r.created_at).toISOString(),
    })),
  };
}

/* ------------------------------------------------------------------ */
/* Owner's view.                                                       */
/* ------------------------------------------------------------------ */

export async function adminShopActivity(days = 30) {
  await ensureShopPointsTables();
  const clicks = rowsOf(await db.execute(sql`
    select store_slug, count(*)::int as clicks, count(user_id)::int as signed_in from shop_clicks
    where created_at > now() - make_interval(days => ${days}) group by store_slug order by clicks desc`));
  const purchases = rowsOf(await db.execute(sql`
    select p.id, p.network, p.transaction_id, p.store_slug, p.order_sar, p.commission_sar, p.points, p.status, p.created_at, p.updated_at, u.email
    from shop_purchases p left join users u on u.id = p.user_id order by p.created_at desc limit 200`));
  return { days, clicks, purchases };
}

export async function setPurchaseStatus(id: number, status: PurchaseStatus) {
  await ensureShopPointsTables();
  const row = rowsOf(await db.execute(sql`select network, transaction_id from shop_purchases where id = ${id}`))[0] as { network: string; transaction_id: string } | undefined;
  if (!row) return null;
  return applyPurchaseReport({ network: row.network, transactionId: row.transaction_id, clickId: null, status, orderSar: null, commissionSar: null });
}

