import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { DEMO_SHOPS } from "./demo";
import { parseInvoiceQr } from "./invoice";
import {
  ACTIVATION_HOURS, CLAIM_MAX_AGE_HOURS, COMMISSION, CONFIRM_DAYS, LEAD_MINUTES, LEVELS, LIMITS, MIN_BILL_SAR, WINDOW_DAYS,
  cashbackFor, commissionFor, invoiceInstant, levelsOf, percentFor, qualifyingActivation, round2, standing, type Level,
} from "./rules";
import type { CbEvent, Claim, NewShop, Shop, ShopStatus, ShopType, Store } from "./types";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** The owner's numbers are counted over this many of the shop's latest bills; the statement shows the latest 100. */
const STATS_BILLS = 5000;

/** A refusal the visitor can act on: a stable code for the client and a sentence to show. */
export class CashbackError extends Error {
  constructor(
    readonly code: string,
    readonly messageAr: string,
    readonly status = 400,
  ) {
    super(code);
  }
}

export interface EngineOptions {
  store: Store;
  /** Signs customer tokens and labels. */
  secret: string;
  /** Without a key nobody reaches the admin view. */
  adminKey?: string | null;
  now?: () => Date;
}

export interface MerchantSignup {
  nameAr: string;
  type: ShopType;
  city: string;
  district?: string | null;
  vatNumber: string;
  basePercent: number;
  maxPercent: number;
  maxCashback?: number | null;
  contactName: string;
  phone: string;
}

export type ClaimInput = { qr: string } | { shopId: number; amount: number };

export function createCashbackEngine(opts: EngineOptions) {
  const { store } = opts;
  const now = opts.now ?? (() => new Date());
  const hmac = (text: string) => createHmac("sha256", opts.secret).update(text).digest("hex");
  const sign = (id: string) => hmac(`cashback:${id}`).slice(0, 20);
  const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

  // ---------------------------------------------------------------- customers
  /** An account that lives on the visitor's device: a random id and its signature, no name and no phone. */
  async function newSession(): Promise<{ token: string }> {
    const id = randomBytes(12).toString("hex");
    await store.touchCustomer(id, now());
    return { token: `${id}.${sign(id)}` };
  }

  function customerOf(token: string | null | undefined): string | null {
    if (!token) return null;
    const [id, sig] = token.trim().split(".");
    if (!id || !sig || !/^[0-9a-f]{24}$/.test(id)) return null;
    return same(sig, sign(id)) ? id : null;
  }

  // ---------------------------------------------------------------- shops
  async function directoryShops(): Promise<{ shops: Shop[]; demo: boolean }> {
    const real = await store.activeShops();
    // Until the first real partner is active the page shows marked examples, never mixed with real shops.
    return real.length > 0 ? { shops: real, demo: false } : { shops: DEMO_SHOPS, demo: true };
  }

  async function findShop(id: number): Promise<Shop | null> {
    if (id < 0) {
      const { demo } = await directoryShops();
      return demo ? DEMO_SHOPS.find((s) => s.id === id) ?? null : null;
    }
    const shop = await store.shopById(id);
    return shop && shop.status === "active" ? shop : null;
  }

  interface CustomerState {
    claims: Claim[];
    /** Not rejected. */
    live: Claim[];
    byShop: Map<number, Claim[]>;
    events: CbEvent[];
    activeUntil: Map<number, Date>;
  }

  async function customerState(customerId: string, t: Date): Promise<CustomerState> {
    const [claims, events] = await Promise.all([store.claimsOfCustomer(customerId), store.eventsOf(customerId, new Date(t.getTime() - 7 * DAY))]);
    const live = claims.filter((c) => c.status !== "rejected");
    const byShop = new Map<number, Claim[]>();
    for (const c of live) byShop.set(c.shopId, [...(byShop.get(c.shopId) ?? []), c]);
    const activeUntil = new Map<number, Date>();
    for (const e of events)
      if (e.kind === "activate" && e.expiresAt && e.expiresAt > t && e.expiresAt > (activeUntil.get(e.shopId) ?? new Date(0))) activeUntil.set(e.shopId, e.expiresAt);
    return { claims, live, byShop, events, activeUntil };
  }

  function mineAt(shop: Shop, times: Date[], activeUntil: Date | null, t: Date) {
    const st = standing(times, t);
    return {
      bills: st.bills,
      level: st.level,
      levelNameAr: st.levelNameAr,
      /** What the next bill is paid at. */
      percent: percentFor(st.level, shop.basePercent, shop.maxPercent),
      toNext: st.toNext,
      nextLevelNameAr: st.nextLevelNameAr,
      nextPercent: st.toNext == null ? null : percentFor((st.level + 1) as Level, shop.basePercent, shop.maxPercent),
      dropsAt: st.dropsAt,
      activeUntil,
    };
  }
  const mineFor = (shop: Shop, state: CustomerState, t: Date) =>
    mineAt(shop, (state.byShop.get(shop.id) ?? []).map((c) => c.invoiceAt), state.activeUntil.get(shop.id) ?? null, t);

  function publicShop(shop: Shop, mine?: ReturnType<typeof mineAt>) {
    return {
      id: shop.id,
      nameAr: shop.nameAr,
      type: shop.type,
      city: shop.city,
      district: shop.district,
      basePercent: shop.basePercent,
      maxPercent: Math.max(shop.basePercent, shop.maxPercent),
      maxCashback: shop.maxCashback,
      mapUrl: shop.mapUrl,
      demo: !!shop.demo,
      levels: levelsOf(shop.basePercent, shop.maxPercent),
      ...(mine ? { mine } : {}),
    };
  }

  async function directory(customerId: string | null) {
    const t = now();
    const { shops, demo } = await directoryShops();
    const state = customerId ? await customerState(customerId, t) : null;
    return { demo, shops: shops.map((s) => publicShop(s, state ? mineFor(s, state, t) : undefined)) };
  }

  // ---------------------------------------------------------------- the customer's path
  /** «فعّل الكاش باك»: pressed before going. Its time is the proof that Riyal+ sent the customer. */
  async function activate(customerId: string, shopId: number) {
    const shop = await findShop(shopId);
    if (!shop) throw new CashbackError("no_shop", "المحل غير متاح الحين.", 404);
    const t = now();
    await store.touchCustomer(customerId, t);
    const live = (await store.eventsOf(customerId, new Date(t.getTime() - 7 * DAY))).filter((e) => e.kind === "activate" && e.expiresAt != null && e.expiresAt > t);
    // An activation is never renewed while it runs: the first press is the evidence.
    const have = live.find((e) => e.shopId === shopId);
    if (have) return { shopId, activeUntil: have.expiresAt!, already: true };
    if (new Set(live.map((e) => e.shopId)).size >= LIMITS.activeActivations)
      throw new CashbackError("too_many", `عندك ${LIMITS.activeActivations} محلات مفعّلة. زر واحد منها أول، أو انتظر ينتهي تفعيله.`, 429);
    const event = await store.addEvent({ customerId, shopId, kind: "activate", createdAt: t, expiresAt: new Date(t.getTime() + ACTIVATION_HOURS * HOUR) });
    return { shopId, activeUntil: event.expiresAt!, already: false };
  }

  /** The table QR: the customer is inside the shop. Recorded so a later activation there is not read as "we sent them". */
  async function tableVisit(customerId: string | null, rawCode: string) {
    const code = rawCode.trim().toUpperCase();
    const t = now();
    const { demo } = await directoryShops();
    const shop = code.startsWith("DEMO") ? (demo ? DEMO_SHOPS.find((s) => s.tableCode === code) ?? null : null) : await store.shopByTableCode(code);
    if (!shop || shop.status !== "active") throw new CashbackError("no_shop", "هذا الباركود مو مربوط بمحل شغّال الحين.", 404);
    let mine: ReturnType<typeof mineAt> | undefined;
    if (customerId) {
      await store.touchCustomer(customerId, t);
      const state = await customerState(customerId, t);
      const recent = state.events.some((e) => e.kind === "table" && e.shopId === shop.id && t.getTime() - e.createdAt.getTime() < 30 * 60_000);
      if (!recent) await store.addEvent({ customerId, shopId: shop.id, kind: "table", createdAt: t, expiresAt: null });
      mine = mineFor(shop, state, t);
    }
    return { shop: publicShop(shop, mine), demo: !!shop.demo };
  }

  // ---------------------------------------------------------------- bills
  function claimOut(claim: Claim, shopNameAr: string) {
    return {
      id: claim.id,
      shopId: claim.shopId,
      shopNameAr,
      amount: claim.amount,
      cashbackPercent: claim.cashbackPercent,
      cashbackSar: claim.cashbackSar,
      visit: claim.visit,
      level: claim.level,
      levelNameAr: LEVELS[claim.level - 1].nameAr,
      status: claim.status,
      confirmsAt: new Date(claim.createdAt.getTime() + CONFIRM_DAYS * DAY),
      createdAt: claim.createdAt,
      demo: claim.demo,
    };
  }

  async function record(args: {
    customerId: string; shop: Shop; state: CustomerState; t: Date; invoiceKey: string; sellerName: string; vatNumber: string | null;
    invoiceAt: Date; amount: number; demo: boolean; leadMinutes: number;
  }) {
    const { customerId, shop, state, t, invoiceAt, amount, demo } = args;
    const before = (state.byShop.get(shop.id) ?? []).slice().sort((a, b) => a.invoiceAt.getTime() - b.invoiceAt.getTime());
    const today = state.live.filter((c) => c.demo === demo && t.getTime() - c.createdAt.getTime() < DAY);
    if (today.filter((c) => c.shopId === shop.id).length >= (demo ? LIMITS.demoPerShopPerDay : LIMITS.perShopPerDay))
      throw new CashbackError("limit_shop", "وصلت حد الفواتير اليومي لهذا المحل. جرّب بكرة.", 429);
    if (today.length >= (demo ? LIMITS.demoPerDay : LIMITS.perDay)) throw new CashbackError("limit_day", "وصلت حد الفواتير اليومي. جرّب بكرة.", 429);

    const st = standing(before.map((c) => c.invoiceAt), t);
    const percent = percentFor(st.level, shop.basePercent, shop.maxPercent);
    const firstAtShop = before.length === 0;
    // Who brought the customer is decided once, on the first bill, and carried on every bill after it.
    const activation = firstAtShop ? qualifyingActivation(state.events, shop.id, invoiceAt, args.leadMinutes) : null;
    const source = firstAtShop ? (activation ? "riyal" : "shop") : before[0].source;
    const fee = commissionFor(amount, firstAtShop && activation != null);

    let claim: Claim;
    try {
      claim = await store.insertClaim({
        customerId, shopId: shop.id, invoiceKey: args.invoiceKey, sellerName: args.sellerName, vatNumber: args.vatNumber, invoiceAt, amount,
        visit: st.bills + 1, level: st.level, cashbackPercent: percent, cashbackSar: cashbackFor(amount, percent, shop.maxCashback),
        firstAtShop, source, activationAt: activation?.createdAt ?? null, commissionPercent: fee.percent, commissionSar: fee.sar,
        status: "pending", demo, createdAt: t, decidedAt: null,
      });
    } catch (err) {
      // Two uploads of one invoice at the same moment: the first one in keeps it. Any other failure is not hidden.
      const taken = await store.claimByInvoiceKey(args.invoiceKey);
      if (!taken) throw err;
      if (taken.customerId === customerId) return claimed(taken, shop, state, t, true);
      throw new CashbackError("already_claimed", "هذي الفاتورة مرفوعة من قبل.", 409);
    }
    state.byShop.set(shop.id, [...before, claim]);
    return claimed(claim, shop, state, t, false);
  }

  function claimed(claim: Claim, shop: Shop, state: CustomerState, t: Date, again: boolean) {
    return { kind: "claimed" as const, again, claim: claimOut(claim, shop.nameAr), shop: publicShop(shop, mineFor(shop, state, t)) };
  }

  /**
   * A bill. From a real invoice's QR text: cashback only if its VAT number is an active partner's, once per
   * invoice. From an example shop: a practice bill, marked as such.
   */
  async function claim(customerId: string, input: ClaimInput) {
    const t = now();
    await store.touchCustomer(customerId, t);
    if ("qr" in input) {
      const invoice = parseInvoiceQr(input.qr);
      if (!invoice) throw new CashbackError("not_invoice", "هذا مو باركود فاتورة ضريبية سعودية.", 422);
      const branches = (await store.activeShops()).filter((s) => s.vatNumber === invoice.vatNumber);
      if (branches.length === 0) return { kind: "not_partner" as const, sellerName: invoice.sellerName, vatNumber: invoice.vatNumber, total: invoice.total };
      const state = await customerState(customerId, t);
      // Branches share one VAT number: the bill goes to the branch the customer last activated or scanned.
      const touched = (s: Shop) => Math.max(0, ...state.events.filter((e) => e.shopId === s.id).map((e) => e.createdAt.getTime()));
      const shop = branches.slice().sort((a, b) => touched(b) - touched(a) || a.id - b.id)[0];

      const when = invoiceInstant(invoice.stamp, t, shop.invoiceClock);
      if (!when.valid) throw new CashbackError("future", "تاريخ الفاتورة في المستقبل. تأكد إنها الفاتورة الصح.", 422);
      if (when.clock !== shop.invoiceClock) await store.updateShop(shop.id, { invoiceClock: when.clock });
      if (t.getTime() - when.at.getTime() > CLAIM_MAX_AGE_HOURS * HOUR)
        throw new CashbackError("too_old", "الفاتورة أقدم من 3 أيام. الكاش باك للفواتير اللي تنرفع خلال 3 أيام من الشراء.", 422);
      if (when.at.getTime() < shop.createdAt.getTime()) throw new CashbackError("before_join", "هذي الفاتورة قبل ما يشترك المحل في ريال+.", 422);
      if (invoice.total < MIN_BILL_SAR) throw new CashbackError("too_small", `أقل فاتورة عليها كاش باك ${MIN_BILL_SAR} ريال.`, 422);

      const taken = await store.claimByInvoiceKey(invoice.key);
      if (taken) {
        if (taken.customerId === customerId) return claimed(taken, shop, state, t, true);
        throw new CashbackError("already_claimed", "هذي الفاتورة مرفوعة من قبل.", 409);
      }
      return record({ customerId, shop, state, t, invoiceKey: invoice.key, sellerName: invoice.sellerName, vatNumber: invoice.vatNumber, invoiceAt: when.at, amount: invoice.total, demo: false, leadMinutes: LEAD_MINUTES });
    }

    const shop = input.shopId < 0 ? await findShop(input.shopId) : null;
    if (!shop?.demo) throw new CashbackError("needs_qr", "الكاش باك يحتاج صورة باركود الفاتورة.", 422);
    if (!(input.amount >= MIN_BILL_SAR && input.amount <= 100_000)) throw new CashbackError("bad_amount", `اكتب مبلغ الفاتورة، من ${MIN_BILL_SAR} ريال.`, 422);
    const state = await customerState(customerId, t);
    return record({
      customerId, shop, state, t, invoiceKey: `demo:${customerId}:${shop.id}:${t.getTime()}`, sellerName: shop.nameAr, vatNumber: null,
      invoiceAt: t, amount: round2(input.amount), demo: true, leadMinutes: 0,
    });
  }

  async function wallet(customerId: string) {
    const t = now();
    await store.confirmDue(new Date(t.getTime() - CONFIRM_DAYS * DAY), t);
    const { shops, demo } = await directoryShops();
    const state = await customerState(customerId, t);
    const byId = new Map(shops.map((s) => [s.id, s]));
    const mine = state.claims.filter((c) => c.demo === demo && byId.has(c.shopId));
    const sum = (status: Claim["status"]) => round2(mine.filter((c) => c.status === status).reduce((s, c) => s + c.cashbackSar, 0));
    const held = shops
      .map((s) => publicShop(s, mineFor(s, state, t)))
      .filter((s) => s.mine!.bills > 0 || s.mine!.activeUntil != null)
      .sort((a, b) => b.mine!.bills - a.mine!.bills);
    return {
      demo,
      totals: { pendingSar: sum("pending"), confirmedSar: sum("confirmed"), bills: mine.filter((c) => c.status !== "rejected").length },
      shops: held,
      recent: mine.slice().sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()).slice(0, 15).map((c) => claimOut(c, byId.get(c.shopId)!.nameAr)),
      confirmDays: CONFIRM_DAYS,
      windowDays: WINDOW_DAYS,
    };
  }

  // ---------------------------------------------------------------- shop owners
  const TABLE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  function checkNumbers(base: number, max: number, cap: number | null | undefined) {
    if (!(base >= 1 && base <= 30)) throw new CashbackError("bad_base", "نسبة البداية من 1% إلى 30%.", 422);
    if (!(max >= base && max <= 50)) throw new CashbackError("bad_max", "النسبة الأعلى لازم تكون مثل نسبة البداية أو أكثر، ولين 50%.", 422);
    if (cap != null && !(cap >= 1 && cap <= 5000)) throw new CashbackError("bad_cap", "الحد الأعلى للفاتورة من 1 إلى 5,000 ريال.", 422);
  }

  /** A shop signs itself up with its two numbers. It stays «بانتظار التفعيل» until Riyal+ approves it. */
  async function merchantSignup(input: MerchantSignup) {
    checkNumbers(input.basePercent, input.maxPercent, input.maxCashback);
    // Bills are matched to the shop by this number, so a wrong one would mean a shop that never pays cashback.
    if (!/^3\d{13}3$/.test(input.vatNumber)) throw new CashbackError("bad_vat", "الرقم الضريبي 15 رقم، يبدأ بـ3 وينتهي بـ3.", 422);
    const t = now();
    const twin = (await store.allShops()).find(
      (s) => s.vatNumber === input.vatNumber && s.nameAr === input.nameAr && (s.district ?? "") === (input.district ?? "") && s.status !== "rejected",
    );
    if (twin) throw new CashbackError("duplicate", "هذا المحل مسجّل من قبل. افتح رابط لوحتك اللي حفظته، أو كلّمنا.", 409);
    let tableCode = "";
    for (let tries = 0; tries < 6; tries++) {
      const bytes = randomBytes(6);
      tableCode = Array.from(bytes, (b) => TABLE_ALPHABET[b % TABLE_ALPHABET.length]).join("");
      if (!(await store.shopByTableCode(tableCode))) break;
    }
    const shop: NewShop = {
      nameAr: input.nameAr, type: input.type, city: input.city, district: input.district || null, vatNumber: input.vatNumber,
      basePercent: input.basePercent, maxPercent: input.maxPercent, maxCashback: input.maxCashback ?? null, status: "pending",
      shopKey: randomBytes(18).toString("base64url"), tableCode, contactName: input.contactName, phone: input.phone,
    };
    const saved = await store.insertShop(shop, t);
    return { shopKey: saved.shopKey!, status: saved.status };
  }

  async function ownShop(key: string): Promise<Shop> {
    const shop = /^[A-Za-z0-9_-]{20,40}$/.test(key) ? await store.shopByKey(key) : null;
    if (!shop) throw new CashbackError("no_shop", "الرابط غير صحيح.", 404);
    return shop;
  }

  /** The owner's view: their numbers, what Riyal+ brought, what they owe, and every bill with its evidence. */
  async function merchantView(key: string) {
    const shop = await ownShop(key);
    const t = now();
    await store.confirmDue(new Date(t.getTime() - CONFIRM_DAYS * DAY), t);
    const claims = (await store.claimsOfShop(shop.id, STATS_BILLS)).filter((c) => !c.demo);
    const live = claims.filter((c) => c.status !== "rejected");
    const firsts = live.filter((c) => c.firstAtShop);
    const acquired = firsts.filter((c) => c.source === "riyal");
    const total = (list: Claim[], pick: (c: Claim) => number) => round2(list.reduce((s, c) => s + pick(c), 0));
    const customers = new Map<string, number>();
    for (const c of live) customers.set(c.customerId, (customers.get(c.customerId) ?? 0) + 1);
    return {
      shop: {
        id: shop.id, nameAr: shop.nameAr, type: shop.type, city: shop.city, district: shop.district, vatNumber: shop.vatNumber,
        basePercent: shop.basePercent, maxPercent: shop.maxPercent, maxCashback: shop.maxCashback, status: shop.status, tableCode: shop.tableCode,
      },
      levels: levelsOf(shop.basePercent, shop.maxPercent),
      terms: { commission: COMMISSION, confirmDays: CONFIRM_DAYS, windowDays: WINDOW_DAYS, leadMinutes: LEAD_MINUTES, activationHours: ACTIVATION_HOURS },
      stats: {
        bills: live.length,
        salesSar: total(live, (c) => c.amount),
        cashbackSar: total(live, (c) => c.cashbackSar),
        commissionSar: total(live, (c) => c.commissionSar),
        customers: customers.size,
        /** First bills of customers Riyal+ sent, and of the shop's own customers. */
        acquired: acquired.length,
        own: firsts.length - acquired.length,
        returning: [...customers.values()].filter((n) => n >= 2).length,
        costPerAcquiredSar: acquired.length > 0 ? round2(total(acquired, (c) => c.cashbackSar + c.commissionSar) / acquired.length) : null,
        rejected: claims.length - live.length,
      },
      statement: claims.slice(0, 100).map((c) => ({
        id: c.id,
        customer: hmac(`label:${shop.id}:${c.customerId}`).slice(0, 4).toUpperCase(),
        invoiceAt: c.invoiceAt,
        uploadedAt: c.createdAt,
        amount: c.amount,
        visit: c.visit,
        levelNameAr: LEVELS[c.level - 1].nameAr,
        cashbackPercent: c.cashbackPercent,
        cashbackSar: c.cashbackSar,
        commissionPercent: c.commissionPercent,
        commissionSar: c.commissionSar,
        firstAtShop: c.firstAtShop,
        source: c.source,
        activationAt: c.activationAt,
        status: c.status,
        canDispute: c.status === "pending" && t.getTime() - c.createdAt.getTime() < CONFIRM_DAYS * DAY,
      })),
    };
  }

  async function merchantUpdate(key: string, patch: { basePercent?: number; maxPercent?: number; maxCashback?: number | null; paused?: boolean }) {
    const shop = await ownShop(key);
    const base = patch.basePercent ?? shop.basePercent;
    const max = patch.maxPercent ?? shop.maxPercent;
    const cap = patch.maxCashback === undefined ? shop.maxCashback : patch.maxCashback;
    checkNumbers(base, max, cap);
    let status: ShopStatus = shop.status;
    if (patch.paused !== undefined) {
      if (shop.status !== "active" && shop.status !== "paused") throw new CashbackError("not_live", "المحل لسا ما تفعّل.", 409);
      status = patch.paused ? "paused" : "active";
    }
    await store.updateShop(shop.id, { basePercent: base, maxPercent: max, maxCashback: cap, status });
    return merchantView(key);
  }

  /** «مو من فواتيري»: the owner refuses a bill inside the confirmation window; it stops counting anywhere. */
  async function merchantDispute(key: string, claimId: number) {
    const shop = await ownShop(key);
    const t = now();
    const found = await store.claimById(claimId);
    if (!found || found.shopId !== shop.id) throw new CashbackError("no_claim", "الفاتورة غير موجودة.", 404);
    if (found.status !== "pending" || t.getTime() - found.createdAt.getTime() >= CONFIRM_DAYS * DAY)
      throw new CashbackError("too_late", `الاعتراض خلال ${CONFIRM_DAYS} أيام من رفع الفاتورة فقط.`, 409);
    await store.setClaimStatus(claimId, "rejected", t);
    return merchantView(key);
  }

  // ---------------------------------------------------------------- Riyal+ itself
  const adminAllowed = (key: string | null | undefined) => !!opts.adminKey && opts.adminKey.length >= 16 && !!key && same(key, opts.adminKey);

  async function adminView() {
    const t = now();
    await store.confirmDue(new Date(t.getTime() - CONFIRM_DAYS * DAY), t);
    const shops = await store.allShops();
    return {
      shops: shops
        .slice()
        .sort((a, b) => Number(b.status === "pending") - Number(a.status === "pending") || b.createdAt.getTime() - a.createdAt.getTime())
        .map((s) => ({
          id: s.id, nameAr: s.nameAr, type: s.type, city: s.city, district: s.district, vatNumber: s.vatNumber, basePercent: s.basePercent,
          maxPercent: s.maxPercent, maxCashback: s.maxCashback, status: s.status, contactName: s.contactName, phone: s.phone, shopKey: s.shopKey,
          tableCode: s.tableCode, createdAt: s.createdAt,
        })),
      requests: await store.requests(200),
    };
  }

  async function adminSetStatus(shopId: number, status: ShopStatus) {
    const shop = await store.shopById(shopId);
    if (!shop) throw new CashbackError("no_shop", "المحل غير موجود.", 404);
    await store.updateShop(shopId, { status });
    return adminView();
  }

  return {
    newSession, customerOf, directory, activate, tableVisit, claim, wallet,
    merchantSignup, merchantView, merchantUpdate, merchantDispute, adminAllowed, adminView, adminSetStatus,
  };
}

export type CashbackEngine = ReturnType<typeof createCashbackEngine>;
