import express, { Router, type IRouter } from "express";
import { z } from "zod";
import { requireAdmin } from "../lib/auth";
import { logger } from "../lib/logger";
import { bankClicks, cardClicks, eventSources, recordEvent, returningWallets, teamEvents, weeklyEventCounts } from "../lib/event-log";

/**
 * POST /api/events — Riyal+'s own event log (17 Nov 2026, loop 1). The browser sends a few anonymous events
 * (lib/event-log.ts lists them) with its random id; the reply is always 204 so a page never waits on it.
 * GET /api/admin/events?weeks=8 — per week and event: how many times, how many different visitors; where the
 * store-page visits and clicks came from; «قدّم الآن» clicks per bank (each week) and per card; returning wallets
 * each week and their store clicks. The team's own browsers (?team=1) are left out of every count.
 */
const router: IRouter = Router();

// sendBeacon posts the JSON as text/plain (no preflight, every browser); a fetch posts JSON. Both arrive here.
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
    const [rows, sources, banks, cards, team, returning] = await Promise.all([weeklyEventCounts(weeks), eventSources(weeks), bankClicks(weeks), cardClicks(weeks), teamEvents(weeks), returningWallets(weeks)]);
    res.json({ weeks, rows, sources, banks, cards, team, returning });
  } catch (err) {
    next(err);
  }
});

export default router;
