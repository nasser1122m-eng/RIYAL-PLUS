import express, { Router, type IRouter } from "express";
import { z } from "zod";
import { requireAdmin } from "../lib/auth";
import { logger } from "../lib/logger";
import { timingSafeEqual } from "node:crypto";
import { bankClicks, cardClicks, channelCounts, eventSources, journeyFunnel, recordEvent, returningWallets, teamEvents, weeklyEventCounts } from "../lib/event-log";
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

/**
 * GET /api/funnel?key=… — for the owner, without a sign-in (the site has none since 23 Dec 2026): the start
 * journey's counts over the last 7 and 30 days, as a small page. It answers only when STATS_KEY is set on the
 * server (12 characters or more) and the link carries it; otherwise it is not found. Counts only: no visitor ids.
 */
const FUNNEL_ROWS: [string, string | null, string][] = [
  ["journey_step", "name", "بدأ الرحلة (الاسم)"],
  ["journey_step", "spend", "وصل سؤال الصرف"],
  ["statement_ok", null, "قرأ كشف حسابه"],
  ["statement_failed", null, "كشف ما انقرأ"],
  ["journey_step", "cards", "وصل اختيار البطاقات"],
  ["journey_step", "subs", "وصل الالتزامات"],
  ["journey_step", "total", "وصل شاشة المجموع"],
  ["plus_offer_seen", null, "شاف زر 15 ريال"],
  ["plus_offer_tap", null, "ضغط زر 15 ريال"],
];
router.get("/funnel", async (req, res, next) => {
  try {
    const want = process.env.STATS_KEY ?? "";
    const got = typeof req.query.key === "string" ? req.query.key : "";
    const a = Buffer.from(got);
    const b = Buffer.from(want);
    if (want.length < 12 || a.length !== b.length || !timingSafeEqual(a, b)) {
      res.status(404).end();
      return;
    }
    const [week, month] = await Promise.all([journeyFunnel(7), journeyFunnel(30)]);
    // A statement event carries the file's kind in its data, so its rows are added up across kinds.
    const of = (rows: Awaited<ReturnType<typeof journeyFunnel>>, name: string, step: string | null) =>
      rows.filter((r) => r.name === name && (step === null || r.step === step)).reduce((sum, r) => sum + r.visitors, 0);
    const rate = (rows: Awaited<ReturnType<typeof journeyFunnel>>) => {
      const seen = of(rows, "plus_offer_seen", null);
      return seen > 0 ? `${Math.round((of(rows, "plus_offer_tap", null) / seen) * 100)}%` : "—";
    };
    const body = FUNNEL_ROWS.map(([name, step, label]) => `<tr><td>${label}</td><td>${of(week, name, step)}</td><td>${of(month, name, step)}</td></tr>`).join("");
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("X-Robots-Tag", "noindex");
    res.type("html").send(
      `<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ريال+ · عدّاد الرحلة</title>` +
        `<style>body{font-family:system-ui,sans-serif;background:#FFF4EC;color:#382D36;margin:0;padding:24px}table{border-collapse:collapse;width:100%;max-width:560px;background:#fff;border-radius:16px;overflow:hidden}td,th{padding:12px 14px;text-align:right;border-bottom:1px solid #f1e6dc}th{font-size:13px;color:#7a6c76}td:nth-child(n+2),th:nth-child(n+2){text-align:center;font-variant-numeric:tabular-nums}tfoot td{font-weight:700;border:0}p{max-width:560px;font-size:13px;color:#7a6c76;line-height:1.8}</style>` +
        `<h1 style="font-size:22px">عدّاد رحلة البداية</h1><table><thead><tr><th>الخطوة</th><th>آخر 7 أيام</th><th>آخر 30 يوم</th></tr></thead><tbody>${body}</tbody>` +
        `<tfoot><tr><td>نسبة اللي ضغطوا من اللي شافوا</td><td>${rate(week)}</td><td>${rate(month)}</td></tr></tfoot></table>` +
        `<p>الأرقام عدد زوار مختلفين (متصفحات)، بدون متصفحات الفريق اللي انفتحت برابط ?team=1. ولا اسم ولا رقم من أرقام الزوار محفوظ هنا.</p></html>`,
    );
  } catch (err) {
    next(err);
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
