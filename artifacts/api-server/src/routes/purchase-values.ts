import { Router, type IRouter } from "express";
import { z } from "zod";
import type { CreditCard } from "@workspace/api-zod";
import { loadCatalog } from "../lib/catalog";
import { cardRewards, type AdvisorSpend } from "../lib/advisor/rewards";
import { toScorable } from "./cards";

/**
 * «صرفي اليومي», «الريال الضائع» (26 Nov 2026, the owner's brief): for each purchase he recorded, what the card he paid
 * with returned, and what the best of his own cards would have returned on the same purchase.
 *
 * The figures are the wallet's own (lib/advisor/rewards, as «محفظتي» and «المتاجر» use it): the card's reward on that
 * amount in that kind of spending, a year's figure for that monthly spend divided by 12. So:
 *  - only his cards are compared; no other card is ever named here;
 *  - bank offers are left out: we cannot know whether an offer's conditions were met on a past purchase, and a «lost
 *    riyal» must be one the card's own rules would have paid;
 *  - abroad, the card's foreign fee comes off its reward, and a card whose fee the bank does not publish has no figure;
 *  - points with no published riyal value have no figure, and a purchase paid with such a card has no «lost» line;
 *  - each purchase is valued on its own: a monthly cap he had already filled that month is not seen here.
 *
 * Nothing sent here is kept or logged: amounts and kinds of spending come in, figures go out.
 */
const router: IRouter = Router();

const CATEGORIES = ["dining", "groceries", "fuel", "online", "shopping", "travel", "international", "other"] as const;
type Category = (typeof CATEGORIES)[number];

const Body = z.object({
  mine: z.array(z.number().int().positive()).min(1).max(12),
  items: z
    .array(
      z.object({
        id: z.string().min(1).max(40),
        amount: z.number().positive().max(1_000_000),
        category: z.enum(CATEGORIES),
        paid: z.number().int().positive(),
      }),
    )
    .max(300),
});

const round1 = (n: number): number => Math.round(n * 10) / 10;

function spendFor(category: Category, amount: number): AdvisorSpend {
  const spend: AdvisorSpend = { monthlyTotal: amount, dining: 0, groceries: 0, fuel: 0, online: 0, shopping: 0, travel: 0, international: 0 };
  if (category !== "other") spend[category] = amount;
  return spend;
}

export interface PurchaseFace {
  cardId: number;
  /** Riyals back on this purchase; null when the card's reward has no stated riyal value (or its foreign fee is unknown). */
  sar: number | null;
  /** The figure counts points or miles in riyals («≈»). */
  approx: boolean;
}

/** One card on one purchase, or null when the calculator cannot read the card's rewards at all. */
export function purchaseFace(card: CreditCard, category: Category, amount: number): PurchaseFace | null {
  // One purchase is not a month: it is priced at the card's own rate, without the bank's spend tiers.
  const r = cardRewards({ ...toScorable(card), spendTiers: null }, spendFor(category, amount));
  if (!r) return null;
  const reward = r.yearlySar == null ? null : r.yearlySar / 12;
  const fx = category === "international" ? (r.fxCost == null ? null : r.fxCost / 12) : 0;
  const sar = reward == null || fx == null ? null : round1(reward - fx);
  return { cardId: card.id, sar, approx: r.kind !== "cash" && (reward ?? 0) > 0 };
}

export interface PurchaseValue {
  id: string;
  paid: PurchaseFace | null;
  /** The best of his cards on this purchase. The card he paid with, when nothing beats it. */
  best: PurchaseFace | null;
  /** best − paid, never below zero; null when either has no figure. */
  lostSar: number | null;
}

export function valuePurchase(cards: CreditCard[], item: { id: string; amount: number; category: Category; paid: number }): PurchaseValue {
  const faces = cards.map((c) => purchaseFace(c, item.category, item.amount)).filter((f): f is PurchaseFace => f != null);
  const paid = faces.find((f) => f.cardId === item.paid) ?? null;
  const known = faces.filter((f) => f.sar != null).sort((a, b) => (b.sar ?? 0) - (a.sar ?? 0));
  // A tie goes to the card he paid with: it was as good as any.
  const top = known[0] ?? null;
  const best = top && paid && paid.sar != null && paid.sar >= (top.sar ?? 0) ? paid : top;
  const lostSar = paid?.sar != null && best?.sar != null ? Math.max(0, round1(best.sar - paid.sar)) : null;
  return { id: item.id, paid, best, lostSar };
}

router.post("/purchase-values", async (req, res, next) => {
  try {
    const parsed = Body.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "bad_request", messageAr: "ما قدرنا نقرأ العمليات." });
      return;
    }
    const { mine, items } = parsed.data;
    const catalog = await loadCatalog();
    const held = (catalog.cards as CreditCard[]).filter((c) => mine.includes(c.id));
    res.setHeader("Cache-Control", "no-store");
    res.json({ results: items.map((item) => valuePurchase(held, item)) });
  } catch (err) {
    next(err);
  }
});

/**
 * «عروضي» (26 Nov 2026): what each of his cards returns on a bill in a kind of spending, so the page can show his
 * best card at a shop before he pays. The same figures as above, one row per card; nothing is kept.
 */
const FacesBody = z.object({
  mine: z.array(z.number().int().positive()).min(1).max(12),
  items: z.array(z.object({ id: z.string().min(1).max(40), amount: z.number().positive().max(1_000_000), category: z.enum(CATEGORIES) })).max(40),
});

router.post("/purchase-faces", async (req, res, next) => {
  try {
    const parsed = FacesBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "bad_request", messageAr: "ما قدرنا نقرأ الطلب." });
      return;
    }
    const { mine, items } = parsed.data;
    const catalog = await loadCatalog();
    const held = (catalog.cards as CreditCard[]).filter((c) => mine.includes(c.id));
    res.setHeader("Cache-Control", "no-store");
    res.json({
      results: items.map((item) => ({
        id: item.id,
        faces: held.map((c) => purchaseFace(c, item.category, item.amount)).filter((f): f is PurchaseFace => f != null),
      })),
    });
  } catch (err) {
    next(err);
  }
});

export default router;
