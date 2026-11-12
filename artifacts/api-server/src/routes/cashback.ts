import { createHash, randomBytes } from "node:crypto";
import { Router, type ErrorRequestHandler, type IRouter, type Request } from "express";
import { sql } from "drizzle-orm";
import { z } from "zod";
import type { CreditCard } from "@workspace/api-zod";
import { db } from "@workspace/db";
import { isPersonalCreditCard, loadCatalog } from "../lib/catalog";
import { DEMO_WANTED } from "../lib/cashback/demo";
import { CashbackError, createCashbackEngine } from "../lib/cashback/engine";
import { ensureCashbackTables, sqlStore } from "../lib/cashback/sql-store";
import { SHOP_TYPES } from "../lib/cashback/types";
import { logger } from "../lib/logger";
import { rankPurchase } from "../lib/scoring/purchase";
import { toScorable } from "./cards";

/**
 * «كاش باك المحلات». The rules live in lib/cashback (levels, who brought the customer, commission); this file
 * is the HTTP surface:
 *  - the customer: a device account, the directory with their level at each shop, «فعّل الكاش باك», the table
 *    QR, bills, and their wallet;
 *  - the shop owner: sign-up with two numbers, and a private dashboard with every bill and its evidence;
 *  - Riyal+: approving shops, behind CASHBACK_ADMIN_KEY;
 *  - and, as before, what the best card would return on a bill, shop nominations, and the most wanted shops.
 *
 * Nothing here invents a shop or a cashback: the directory is the active rows of `cashback_shops`, or marked
 * examples while there are none, and a bill earns cashback only when its VAT number is an active partner's.
 */
const router: IRouter = Router();

/**
 * Shop cashback is closed since 13 Nov 2026 (the owner's decision): Riyal+ is a cards website and the cashback system
 * is becoming a separate business with its own name. The web pages are switched off in
 * artifacts/qaren/src/lib/features.ts (CASHBACK_ENABLED); this closes the API with them, so nothing is written while
 * nobody is looking. The tables and their rows stay as they are. Opening again is this constant and that one.
 */
const CASHBACK_OPEN = false;
router.use("/cashback", (req, res, next): void => {
  if (CASHBACK_OPEN || req.path === "/health") return next();
  res.status(503).json({ error: "closed", messageAr: "كاش باك المحلات مقفل مؤقتاً." });
});


const sessionSecret = process.env.SESSION_SECRET?.trim();
if (!sessionSecret) logger.warn("SESSION_SECRET is not set: cashback accounts will not survive a restart");
const engine = createCashbackEngine({
  store: sqlStore,
  secret: sessionSecret || randomBytes(32).toString("hex"),
  adminKey: process.env.CASHBACK_ADMIN_KEY?.trim() || null,
});

const ShopType = z.enum(SHOP_TYPES);
/** How each shop type is valued by the card engine. */
const SPEND_CATEGORY: Record<(typeof SHOP_TYPES)[number], "dining" | "groceries" | "fuel" | "shopping" | "other"> = {
  dining: "dining", cafes: "dining", groceries: "groceries", fuel: "fuel", pharmacy: "other", fashion: "shopping",
  electronics: "shopping", beauty: "other", car_services: "other", entertainment: "other", other: "other",
};

const rowsOf = <T>(result: unknown): T[] => ((result as { rows?: T[] }).rows ?? (result as T[])) as T[];
const clean = (v: string) => v.replace(/\s+/g, " ").trim();
const ensureTables = ensureCashbackTables;

// Writes are rare for a real visitor; a handful an hour each is plenty and keeps a script from filling a table.
function limiter(perHour: number) {
  const hits = new Map<string, number[]>();
  return (ip: string): boolean => {
    const now = Date.now();
    const mine = (hits.get(ip) ?? []).filter((t) => now - t < 3_600_000);
    if (mine.length >= perHour) return false;
    mine.push(now);
    hits.set(ip, mine);
    if (hits.size > 5000) for (const [k, v] of hits) if (v.every((t) => now - t >= 3_600_000)) hits.delete(k);
    return true;
  };
}
const allowWrite = limiter(8);
const allowSession = limiter(40);
const allowSignup = limiter(4);
/** One nomination per sender per shop counts; the sender is kept only as a salted hash. */
const senderHash = (ip: string) => createHash("sha256").update(`${process.env.SESSION_SECRET ?? "riyal"}:${ip}`).digest("hex").slice(0, 32);

const customerIn = (req: Request) => engine.customerOf(req.get("x-rp-customer"));
function customerOf(req: Request): string {
  const id = customerIn(req);
  if (!id) throw new CashbackError("no_session", "افتح حسابك في ريال+ أول.", 401);
  return id;
}
const tooMany = (messageAr: string) => new CashbackError("too_many_requests", messageAr, 429);

// ------------------------------------------------------------------ the customer
/** Opens the device account. The visitor has just agreed that Riyal+ keeps their bills from partner shops. */
router.post("/cashback/session", async (req, res): Promise<void> => {
  z.object({ consent: z.literal(true) }).parse(req.body);
  if (!allowSession(req.ip ?? "unknown")) throw tooMany("محاولات كثيرة، جرّب بعد ساعة.");
  res.json(await engine.newSession());
});

router.get("/cashback/shops", async (req, res): Promise<void> => {
  res.json(await engine.directory(customerIn(req)));
});

router.post("/cashback/activate", async (req, res): Promise<void> => {
  const body = z.object({ shopId: z.number().int() }).parse(req.body);
  res.json(await engine.activate(customerOf(req), body.shopId));
});

router.post("/cashback/table", async (req, res): Promise<void> => {
  const body = z.object({ code: z.string().min(4).max(12) }).parse(req.body);
  res.json(await engine.tableVisit(customerIn(req), body.code));
});

router.post("/cashback/claims", async (req, res): Promise<void> => {
  const body = z.union([z.object({ qr: z.string().min(20).max(4000) }), z.object({ shopId: z.number().int(), amount: z.number().positive() })]).parse(req.body);
  res.json(await engine.claim(customerOf(req), body));
});

router.get("/cashback/me", async (req, res): Promise<void> => {
  res.json(await engine.wallet(customerOf(req)));
});

// ------------------------------------------------------------------ the shop owner
const Signup = z.object({
  nameAr: z.string().min(2).max(120).transform(clean),
  type: ShopType,
  city: z.string().min(2).max(40).transform(clean),
  district: z.string().max(60).transform(clean).optional(),
  vatNumber: z.string().regex(/^3\d{13}3$/),
  basePercent: z.number().min(1).max(30),
  maxPercent: z.number().min(1).max(50),
  maxCashback: z.number().min(1).max(5000).nullable().optional(),
  contactName: z.string().min(2).max(80).transform(clean),
  phone: z.string().regex(/^(?:\+?966|0)?5\d{8}$/),
});

router.post("/cashback/merchants", async (req, res): Promise<void> => {
  const parsed = Signup.safeParse(req.body);
  if (!parsed.success) {
    const field = String(parsed.error.issues[0]?.path[0] ?? "");
    const messageAr =
      field === "vatNumber" ? "الرقم الضريبي 15 رقم، يبدأ بـ3 وينتهي بـ3." : field === "phone" ? "رقم الجوال غير صحيح. اكتبه مثل 05xxxxxxxx." : "تأكد من تعبئة كل الخانات.";
    throw new CashbackError("bad_input", messageAr, 422);
  }
  if (!allowSignup(req.ip ?? "unknown")) throw tooMany("وصلنا طلبك، جرّب بعد ساعة.");
  res.json(await engine.merchantSignup(parsed.data));
});

router.get("/cashback/merchant/:key", async (req, res): Promise<void> => {
  res.json(await engine.merchantView(String(req.params.key)));
});

router.patch("/cashback/merchant/:key", async (req, res): Promise<void> => {
  const body = z
    .object({ basePercent: z.number().optional(), maxPercent: z.number().optional(), maxCashback: z.number().nullable().optional(), paused: z.boolean().optional() })
    .parse(req.body);
  res.json(await engine.merchantUpdate(String(req.params.key), body));
});

router.post("/cashback/merchant/:key/claims/:id/dispute", async (req, res): Promise<void> => {
  res.json(await engine.merchantDispute(String(req.params.key), Number(req.params.id)));
});

// ------------------------------------------------------------------ Riyal+ itself
function admin(req: Request): void {
  if (!engine.adminAllowed(req.get("x-rp-admin"))) throw new CashbackError("forbidden", "المفتاح غير صحيح.", 403);
}

router.get("/cashback/admin", async (req, res): Promise<void> => {
  admin(req);
  res.json(await engine.adminView());
});

router.post("/cashback/admin/shops/:id", async (req, res): Promise<void> => {
  admin(req);
  const body = z.object({ status: z.enum(["pending", "active", "paused", "rejected"]) }).parse(req.body);
  res.json(await engine.adminSetStatus(Number(req.params.id), body.status));
});

/** Whether the cashback tables are in place with every column the code reads, and how much is in them. Used after a deploy. */
router.get("/cashback/health", async (_req, res): Promise<void> => {
  await ensureTables();
  // Naming the columns makes this fail loudly if one is missing, instead of the first customer finding out.
  await db.execute(sql`select max_percent, status, shop_key, table_code, contact_name, phone, invoice_clock from cashback_shops limit 0`);
  await db.execute(sql`select customer_id, shop_id, kind, created_at, expires_at from cashback_events limit 0`);
  await db.execute(sql`
    select customer_id, shop_id, invoice_key, invoice_at, amount, visit, level, cashback_percent, cashback_sar, first_at_shop, source,
           activation_at, commission_percent, commission_sar, status, demo, created_at, decided_at
    from cashback_claims limit 0`);
  const counts = rowsOf<{ shops: number; waiting: number; customers: number; bills: number; practice: number }>(
    await db.execute(sql`
      select (select count(*)::int from cashback_shops where status = 'active') as shops,
             (select count(*)::int from cashback_shops where status = 'pending') as waiting,
             (select count(*)::int from cashback_customers) as customers,
             (select count(*)::int from cashback_claims where not demo) as bills,
             (select count(*)::int from cashback_claims where demo) as practice`),
  )[0];
  res.json({ ok: true, open: CASHBACK_OPEN, adminKeySet: engine.adminAllowed(process.env.CASHBACK_ADMIN_KEY?.trim()), accountsSurviveRestart: !!sessionSecret, ...counts });
});

// ------------------------------------------------------------------ most wanted
/** What visitors asked for most, per city: real counts of distinct senders, nothing else. */
router.get("/cashback/wanted", async (req, res): Promise<void> => {
  await ensureTables();
  const city = typeof req.query.city === "string" ? clean(req.query.city).slice(0, 40) : "";
  const rows = rowsOf<{ shop_name: string; type: string | null; city: string | null; district: string | null; votes: number }>(
    await db.execute(sql`
      select min(shop_name) as shop_name, min(type) as type, min(city) as city, min(district) as district,
             count(distinct sender_hash)::int as votes
      from cashback_requests
      where kind = 'nomination' and (${city} = '' or city = ${city})
      group by lower(shop_name), city
      order by votes desc, min(created_at)
      limit 12`),
  );
  const wanted = rows.map((r) => ({ shopName: r.shop_name, type: r.type, city: r.city, district: r.district, votes: Number(r.votes), demo: false }));
  res.json({ wanted: wanted.length > 0 ? wanted : DEMO_WANTED.filter((w) => !city || w.city === city) });
});

// ------------------------------------------------------------------ the card side of a bill
const ReceiptBody = z.object({
  amount: z.number().positive().max(200_000),
  type: ShopType,
  /** The visitor's own cards, to say what they got against what the best card gives. */
  cardIds: z.array(z.number().int().positive()).max(12).optional(),
});

router.post("/cashback/receipt", async (req, res): Promise<void> => {
  const body = ReceiptBody.parse(req.body);
  const catalog = await loadCatalog();
  const category = SPEND_CATEGORY[body.type];
  const personal = catalog.cards.filter(isPersonalCreditCard);
  const ranked = rankPurchase(personal.map(toScorable), category, body.amount).filter((r) => r.status === "valued" && (r.rewardValue ?? 0) > 0);
  const out = (r: (typeof ranked)[number]) => {
    const card = catalog.cardById.get(r.cardId) as CreditCard & { bank?: { nameAr?: string } | null };
    return {
      cardId: r.cardId,
      slug: card.slug,
      nameAr: card.nameAr,
      bankNameAr: card.bank?.nameAr ?? null,
      rewardKind: r.rewardKind,
      ratePercent: r.ratePercent,
      rewardSar: r.rewardValue,
      capApplied: r.capApplied,
    };
  };
  const mineIds = new Set(body.cardIds ?? []);
  const mine = ranked.filter((r) => mineIds.has(r.cardId))[0] ?? null;

  res.json({
    amount: body.amount,
    type: body.type,
    best: ranked.slice(0, 3).map(out),
    mine: mine ? out(mine) : null,
    cardsCompared: personal.length,
  });
});

// ------------------------------------------------------------------ nominations and sign-ups
const Nomination = z.object({
  shopName: z.string().min(2).max(120).transform(clean),
  type: ShopType.optional(),
  city: z.string().min(2).max(40).transform(clean),
  district: z.string().max(60).transform(clean).optional(),
  vatNumber: z.string().regex(/^\d{15}$/).optional(),
});

router.post("/cashback/nominations", async (req, res): Promise<void> => {
  const body = Nomination.parse(req.body);
  const ip = req.ip ?? "unknown";
  if (!allowWrite(ip)) {
    throw tooMany("وصلتنا ترشيحاتك، جرّب بعد ساعة.");
  }
  await ensureTables();
  const sender = senderHash(ip);
  const again = rowsOf<{ id: number }>(
    await db.execute(sql`select id from cashback_requests where kind = 'nomination' and sender_hash = ${sender} and lower(shop_name) = lower(${body.shopName}) and city = ${body.city} limit 1`),
  );
  if (again.length === 0)
    await db.execute(sql`
      insert into cashback_requests (kind, shop_name, type, city, district, vat_number, sender_hash)
      values ('nomination', ${body.shopName}, ${body.type ?? null}, ${body.city}, ${body.district || null}, ${body.vatNumber ?? null}, ${sender})`);
  const votes = rowsOf<{ votes: number }>(
    await db.execute(sql`select count(distinct sender_hash)::int as votes from cashback_requests where kind = 'nomination' and lower(shop_name) = lower(${body.shopName}) and city = ${body.city}`),
  )[0]?.votes ?? 1;
  res.json({ ok: true, votes: Number(votes), counted: again.length === 0 });
});

const MerchantLead = z.object({
  shopName: z.string().min(2).max(120).transform(clean),
  type: ShopType,
  city: z.string().min(2).max(40).transform(clean),
  district: z.string().max(60).transform(clean).optional(),
  contactName: z.string().min(2).max(80).transform(clean),
  phone: z.string().regex(/^(?:\+?966|0)?5\d{8}$/, "رقم الجوال غير صحيح"),
});

router.post("/cashback/merchant-leads", async (req, res): Promise<void> => {
  const body = MerchantLead.parse(req.body);
  const ip = req.ip ?? "unknown";
  if (!allowWrite(ip)) {
    throw tooMany("وصلنا طلبك، جرّب بعد ساعة.");
  }
  await ensureTables();
  await db.execute(sql`
    insert into cashback_requests (kind, shop_name, type, city, district, contact_name, phone, sender_hash)
    values ('merchant_lead', ${body.shopName}, ${body.type}, ${body.city}, ${body.district || null}, ${body.contactName}, ${body.phone}, ${senderHash(ip)})`);
  res.json({ ok: true });
});

const refusals: ErrorRequestHandler = (err, _req, res, next) => {
  if (err instanceof CashbackError) {
    res.status(err.status).json({ error: err.code, messageAr: err.messageAr });
    return;
  }
  next(err);
};
router.use(refusals);

export default router;
