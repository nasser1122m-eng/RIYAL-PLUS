import { createHash, timingSafeEqual } from "node:crypto";
import { Router, type IRouter, type Request } from "express";
import { z } from "zod";
import { storeBySlug } from "../data/stores";
import { ensureShopRewards, shelfState } from "../seed/loyalty-rewards";
import { currentUser, optionalUser, requireAdmin, requireAuth } from "../lib/auth";
import { logger } from "../lib/logger";
import {
  adminShopActivity,
  applyPurchaseReport,
  myShopPoints,
  normalizeStatus,
  outboundUrl,
  programInfo,
  recordClick,
  setPurchaseStatus,
} from "../lib/shop-points";

/**
 * «نقاط ريال+» routes (17 Nov 2026).
 *
 * /api/go/:slug — every trip to a store goes through here: the click is counted (with the member when signed in) and
 * the visitor is sent on, through the affiliate link when there is one.
 * /api/affiliate/postback — the network reports a purchase (AFFILIATE_POSTBACK_KEY must match).
 */
const router: IRouter = Router();

router.get("/go/:slug", async (req, res) => {
  const store = storeBySlug(String(req.params.slug));
  if (!store) {
    res.status(404).json({ error: "not_found", messageAr: "ما لقينا هذا المتجر." });
    return;
  }
  let target = store.url;
  try {
    const user = await optionalUser(req);
    const clickId = await recordClick(store, user?.id ?? null);
    target = outboundUrl(store, clickId);
  } catch (err) {
    // Counting the click must never stop the visitor from reaching the store.
    logger.warn({ err, store: store.slug }, "Could not record a store click");
  }
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Robots-Tag", "noindex, nofollow");
  res.setHeader("Referrer-Policy", "no-referrer-when-downgrade");
  res.redirect(302, target);
});

router.get("/rewards/program", async (_req, res) => {
  await ensureShopRewards();
  res.setHeader("Cache-Control", "public, max-age=60");
  res.json({ ...programInfo(), shelf: shelfState });
});

router.get("/me/shop-points", requireAuth, async (req, res, next) => {
  try {
    res.setHeader("Cache-Control", "private, no-store");
    res.json(await myShopPoints(currentUser(req).id));
  } catch (err) {
    next(err);
  }
});

const sameSecret = (given: string, expected: string): boolean => {
  const a = createHash("sha256").update(given).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
};

/** Networks name their fields differently; take the first one present. */
function pick(req: Request, names: string[]): string | null {
  const src = { ...(req.body && typeof req.body === "object" ? req.body : {}), ...req.query } as Record<string, unknown>;
  for (const n of names) {
    const v = src[n];
    if (v != null && String(v).trim() !== "") return String(v).trim();
  }
  return null;
}
const money = (v: string | null): number | null => {
  if (v == null) return null;
  const n = Number(v.replace(/[^0-9.\-]/g, ""));
  return Number.isFinite(n) ? n : null;
};

async function postback(req: Request, res: import("express").Response) {
  const expected = process.env.AFFILIATE_POSTBACK_KEY ?? "";
  if (!expected) {
    res.status(503).json({ error: "not_configured" });
    return;
  }
  const key = pick(req, ["key", "secret", "token"]) ?? "";
  if (!sameSecret(key, expected)) {
    res.status(401).json({ error: "bad_key" });
    return;
  }
  const transactionId = pick(req, ["txn", "transaction_id", "conversion_id", "order_id", "id"]);
  if (!transactionId) {
    res.status(400).json({ error: "missing_transaction" });
    return;
  }
  const result = await applyPurchaseReport({
    network: (pick(req, ["network"]) ?? "arabclicks").toLowerCase().slice(0, 40),
    transactionId: transactionId.slice(0, 200),
    clickId: pick(req, ["click_id", "clickid", "subid", "sub_id", "aff_sub", "sub1"])?.slice(0, 80) ?? null,
    status: normalizeStatus(pick(req, ["status", "state"])),
    orderSar: money(pick(req, ["amount", "sale_amount", "order_amount", "order_value"])),
    commissionSar: money(pick(req, ["commission", "payout", "publisher_payout"])),
  });
  res.json({ ok: true, ...result });
}

router.get("/affiliate/postback", (req, res, next) => postback(req, res).catch(next));
router.post("/affiliate/postback", (req, res, next) => postback(req, res).catch(next));

router.get("/admin/shop-points", requireAdmin, async (req, res, next) => {
  try {
    const days = z.coerce.number().int().min(1).max(365).catch(30).parse(req.query.days);
    res.json(await adminShopActivity(days));
  } catch (err) {
    next(err);
  }
});

router.post("/admin/shop-points/purchases/:id", requireAdmin, async (req, res, next) => {
  try {
    const id = z.coerce.number().int().positive().parse(req.params.id);
    const status = z.enum(["pending", "approved", "rejected"]).parse(req.body?.status);
    const result = await setPurchaseStatus(id, status);
    if (!result) {
      res.status(404).json({ error: "not_found" });
      return;
    }
    res.json(result);
  } catch (err) {
    next(err);
  }
});

export default router;
