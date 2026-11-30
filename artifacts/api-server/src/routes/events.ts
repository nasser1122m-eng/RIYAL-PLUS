import express, { Router, type IRouter } from "express";
import { z } from "zod";
import { requireAdmin } from "../lib/auth";
import { logger } from "../lib/logger";
import { bankClicks, cardClicks, channelCounts, eventSources, recordEvent, returningWallets, teamEvents, weeklyEventCounts } from "../lib/event-log";
import { countHeldCards, mostHeldCards } from "../lib/held-counts";
import { countViaName, topViaNames } from "../lib/via-names";

/**
 * POST /api/events — Riyal+'s own event log (17 Nov 2026, loop 1). The browser sends a few anonymous events
 * (lib/event-log.ts lists them) with its random id; the reply is always 204 so a page never waits on it.
 * GET /api/admin/events?weeks=8 — per week and event: how many times, how many different visitors; where the
 * store-page visits and clicks came from; «قدّم الآن» clicks per bank (each week) and per card; returning wallets
 * each week and their store clicks. The team's own browsers (?team=1) are left out of every count.
 */
const router: IRouter = Router();

// sendBeacon posts the JSON as text/plain (no preflight, every browser); a fetch posts JSON. Both arrive here.
/**
 * POST /api/held-cards — on «صمّم محفظتي», the cards the visitor says he holds add one to each card's weekly count
 * (lib/held-counts.ts). Nothing else is kept: no visitor id, no page. The team's browsers aren't counted. Always 204.
 */
router.post("/held-cards", express.text({ type: "text/plain", limit: "2kb" }), async (req, res) => {
  res.status(204).end();
  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body.slice(0, 1000)) : req.body;
    if (!body || typeof body !== "object" || body.team === true || !Array.isArray(body.cardIds)) return;
    await countHeldCards(body.cardIds.map(Number));
  } catch (err) {
    logger.warn({ err }, "held-cards: dropped");
  }
});

/**
 * POST /api/via-names — a subscription he named by hand for a payment through a store adds one to that name's
 * weekly count (lib/via-names.ts). Nothing else is kept: no visitor id, no account, no amount, no page. The team's
 * browsers aren't counted. Always 204.
 */
router.post("/via-names", express.text({ type: "text/plain", limit: "1kb" }), async (req, res) => {
  res.status(204).end();
  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body.slice(0, 500)) : req.body;
    if (!body || typeof body !== "object" || body.team === true) return;
    await countViaName(body.store, body.name);
  } catch (err) {
    logger.warn({ err }, "via-names: dropped");
  }
});

router.post("/events", express.text({ type: "text/plain", limit: "8kb" }), async (req, res) => {
  res.status(204).end();
  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body.slice(0, 4000)) : req.body;
    if (!body || typeof body !== "object") return;
    await recordEvent({ name: String(body.name ?? ""), visitor: String(body.visitor ?? ""), page: typeof body.page === "string" ? body.page : null, data: body.data, team: body.team === true });
  } catch (err) {
    logger.warn({ err }, "Could not record an event");
  }
});

router.get("/admin/events", requireAdmin, async (req, res, next) => {
  try {
    const weeks = z.coerce.number().int().min(1).max(52).catch(8).parse(req.query.weeks);
    res.setHeader("Cache-Control", "private, no-store");
    const [rows, sources, banks, cards, team, returning, held, channels, viaNames] = await Promise.all([
      weeklyEventCounts(weeks),
      eventSources(weeks),
      bankClicks(weeks),
      cardClicks(weeks),
      teamEvents(weeks),
      returningWallets(weeks),
      mostHeldCards(weeks),
      // Release A3: visits and saved wallets per ?src=.
      channelCounts(weeks),
      // 30 Nov 2026: the subscriptions named by hand for a payment through a store. A count that cannot be read
      // must not take the whole page down with it.
      topViaNames(weeks).catch(() => []),
    ]);
    res.json({ weeks, rows, sources, banks, cards, team, returning, held, channels, viaNames });
  } catch (err) {
    next(err);
  }
});

export default router;
