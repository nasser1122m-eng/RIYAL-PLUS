import { Router, type IRouter } from "express";
import { z } from "zod";
import type { CreditCard } from "@workspace/api-zod";
import { loadCatalog } from "../lib/catalog";
import { monthCardOf, scorableFace } from "../lib/purchase-cards";
import { valueByMonth, type MonthCard, type PurchaseFace, type PurchaseValue } from "../lib/purchase-value";
import { toScorable } from "./cards";

export type { PurchaseFace, PurchaseValue };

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
 *  - a purchase paid from his account (mada, `paid: 0`) returned nothing, and its lost riyal is the whole of what the
 *    best of his cards would have returned (30 Nov 2026: his statement's purchases, lib/purchase-value.ts). Abroad it
 *    has no figure: his account's card takes a foreign fee too, and what his bank takes is not in our data;
 *  - a card's monthly cap is counted once in a month (30 Nov 2026: a statement brings a whole month of purchases, and
 *    their lost riyals are added up). The purchases come the oldest first, each with its month's number (`g`); a
 *    purchase after the month's cap is filled is worth what is left under it, then nothing (lib/purchase-value.ts).
 *    The bank's spend tiers stay out, as on the single purchase: each is priced at the card's own rate.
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
        // One of his cards, or 0 for his account's own card, which returns nothing.
        paid: z.number().int().min(0),
        // Which of his months the purchase is in (a number, not a date): a card's monthly cap is counted within it.
        g: z.number().int().min(0).max(60).optional(),
      }),
    )
    .max(400),
});

/** One card on one purchase, or null when the calculator cannot read the card's rewards at all. */
export function purchaseFace(card: CreditCard, category: Category, amount: number): PurchaseFace | null {
  return scorableFace(toScorable(card), category, amount);
}

/** One of his cards for a month's valuing (lib/purchase-cards.ts). */
export const monthCard = (card: CreditCard): MonthCard => monthCardOf(toScorable(card));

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
    res.json({ results: valueByMonth(items, held.map(monthCard)) });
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
