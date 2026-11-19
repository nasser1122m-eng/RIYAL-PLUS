import { Router, type IRouter } from "express";
import { z } from "zod";
import type { CreditCard } from "@workspace/api-zod";
import { isPersonalCreditCard, loadCatalog } from "../lib/catalog";
import { cardRewards, type AdvisorSpend } from "../lib/advisor/rewards";
import { riyadhDay } from "../lib/advisor/offers";
import { OFFICIAL_OFFERS, type OfficialOffer } from "../data/official-offers";
import { STORES, STORE_GROUPS, storeBySlug, type Store } from "../data/stores";
import { storePoints } from "../lib/shop-points";
import { offerPicture } from "../lib/offer-pictures";
import { toScorable } from "./cards";

/**
 * «المتاجر»: for one online store, which card returns most on a purchase of a given amount.
 *
 * What comes back = the bank's own offer at that store (when the bank publishes one for the card) + the card's
 * reward on the purchase, from the same engine as «صمّم محفظتي» (lib/advisor/rewards), so a card is worth the same
 * here as in the wallet. The reward is the engine's yearly figure for that monthly spend, divided by 12: caps apply,
 * fees and welcome bonuses do not (they are not earned by one purchase). Points with no published value are shown
 * as points, never turned into riyals.
 */
const router: IRouter = Router();

const norm = (s: string) => s.trim().toLowerCase();
const round1 = (n: number) => Math.round(n * 10) / 10;

/**
 * A row's total, as the sum of its lines as shown (decision 6, 18 Nov 2026): each part is rounded to one decimal
 * first, so a page that shows «10 ريال» and «≈ 1.6 ريال» says «11.6», and the store list says «11.6%» for 100 riyals.
 */
/**
 * A store's picture only when we host it ourselves (Head of Design, 18 Nov 2026): never a hotlink to a bank's site,
 * which can fail or change. Until we host the stores' logos, the store shows its letter tile.
 */
export const ownPicture = (url: string | null | undefined): string | null => (url && url.startsWith("/") ? url : null);

/**
 * 18 Nov 2026 (loop 1.1, Nasser: «add all images for all shops»): the store's logo, a file on our own site
 * (public/assets/brands, sources in sources.json there). No logo: null, and the page shows the store's letter.
 */
export const storeLogo = (s: Pick<Store, "logo">): string | null => (s.logo ? ownPicture(`/assets/brands/${s.logo}`) : null);

export const shownTotal = (offerSar: number, rewardSar: number | null): number => round1(round1(offerSar) + (rewardSar == null ? 0 : round1(rewardSar)));

function storeOffers(store: Store, today: string): OfficialOffer[] {
  const names = new Set(store.offerNames.map(norm));
  return OFFICIAL_OFFERS.filter((o) => o.endsAt >= today && names.has(norm(o.merchantAr))).sort((a, b) => (b.pct ?? -1) - (a.pct ?? -1));
}

type Bankish = CreditCard & { bank?: { slug?: string; nameAr?: string; shortNameAr?: string | null } | null };

const eligible = (o: OfficialOffer, c: Bankish) => isPersonalCreditCard(c) && c.bank?.slug === o.bankSlug && (o.network == null || c.network === o.network);

function spendFor(store: Store, amount: number): AdvisorSpend {
  const spend: AdvisorSpend = { monthlyTotal: amount, dining: 0, groceries: 0, fuel: 0, online: 0, shopping: 0, travel: 0, international: 0 };
  spend[store.category] = amount;
  return spend;
}

export interface StoreCardRow {
  cardId: number;
  slug: string;
  nameAr: string;
  /** The page names banks from Head of Product's fixed list by this slug; the full name is the fallback. */
  bankSlug: string;
  bankNameAr: string;
  imageUrl: string | null;
  cardArtColor: string | null;
  network: string | null;
  kind: "cash" | "miles" | "points";
  /** The bank's offer at this store for this card, when there is one. */
  offer: { id: string; bankSlug: string; titleAr: string; pct: number | null; endsAt: string; url: string } | null;
  offerSar: number;
  /** Reward on the purchase in its own unit (riyals for cash). */
  units: number;
  unitAr: string;
  programAr: string | null;
  /** Riyal value of the reward; null for points whose value no source states. */
  rewardSar: number | null;
  /** «تقدير ريال+» for miles, the source's wording for points. */
  valueBasisAr: string | null;
  totalSar: number;
  /** The total is offer + reward in riyals; false when the reward has no stated riyal value. */
  known: boolean;
}

async function rank(store: Store, amount: number, now: Date) {
  const catalog = await loadCatalog();
  const offers = storeOffers(store, riyadhDay(now));
  const spend = spendFor(store, amount);
  const rows: StoreCardRow[] = [];
  for (const card of catalog.cards as Bankish[]) {
    if (!isPersonalCreditCard(card)) continue;
    const r = cardRewards(toScorable(card), spend);
    if (!r) continue;
    const offer = offers.find((o) => eligible(o, card)) ?? null;
    const offerSar = offer?.pct ? (amount * offer.pct) / 100 : 0;
    const rewardSar = r.yearlySar == null ? null : r.yearlySar / 12;
    rows.push({
      cardId: card.id,
      slug: card.slug,
      nameAr: card.nameAr,
      bankSlug: card.bank?.slug ?? "",
      bankNameAr: card.bank?.nameAr || card.bank?.shortNameAr || "",
      imageUrl: card.imageUrl ?? null,
      cardArtColor: card.cardArtColor ?? null,
      network: card.network ?? null,
      kind: r.kind,
      offer: offer ? { id: offer.id, bankSlug: offer.bankSlug, titleAr: offer.titleAr, pct: offer.pct, endsAt: offer.endsAt, url: offer.url } : null,
      offerSar: round1(offerSar),
      units: round1(r.yearlyUnits / 12),
      unitAr: r.unitAr,
      programAr: r.programAr,
      rewardSar: rewardSar == null ? null : round1(rewardSar),
      valueBasisAr: r.valueBasisAr,
      totalSar: shownTotal(offerSar, rewardSar),
      known: rewardSar != null,
    });
  }
  // Riyal totals first, biggest first; cards whose reward has no riyal value after them.
  rows.sort((a, b) => Number(b.known) - Number(a.known) || b.totalSar - a.totalSar || b.offerSar - a.offerSar);
  return { offers, rows };
}

const publicStore = (s: Store) => ({
  slug: s.slug,
  nameAr: s.nameAr,
  nameEn: s.nameEn,
  kindAr: s.kindAr,
  category: s.category,
  group: s.group,
  /** Every trip to the store goes through /api/go (the click is counted, the affiliate link used when there is one). */
  url: `/api/go/${s.slug}`,
  /** Riyal+ may earn when the visitor buys through this link; the page says so. */
  affiliate: s.affiliateUrl != null,
  /** «نقاط ريال+» per riyal (= percent back), or null; `example` only in the local «demo» preview. */
  points: storePoints(s),
});

const Query = z.object({
  amount: z.coerce.number().int().min(1).max(100_000).default(100),
  /** The visitor's wallet («صمّم محفظتي», kept in his browser): their rows come back even outside the top. */
  mine: z
    .string()
    .optional()
    .transform((v) => [...new Set((v ?? "").split(",").map(Number).filter((n) => Number.isInteger(n) && n > 0))].slice(0, 12)),
});

// The list: each store with the most a card returns per 100 riyals there (offer + reward), and its bank offers.
interface ListStore {
  slug: string;
  [key: string]: unknown;
}
const listCache: { at: number; day: string; value: { stores: ListStore[]; groups: typeof STORE_GROUPS } | null; rows: Map<string, StoreCardRow[]> } = {
  at: 0,
  day: "",
  value: null,
  rows: new Map(),
};

/** The list and every store's ranking on 100 riyals, worked out once per day (and at most every 10 minutes). */
async function storeList(now: Date) {
  const day = riyadhDay(now);
  if (!listCache.value || listCache.day !== day || Date.now() - listCache.at > 10 * 60_000) {
    const stores: ListStore[] = [];
    const rowsBy = new Map<string, StoreCardRow[]>();
    for (const s of STORES) {
      const { offers, rows } = await rank(s, 100, now);
      rowsBy.set(s.slug, rows);
      const top = rows.find((r) => r.known) ?? null;
      stores.push({
        ...publicStore(s),
        imageUrl: storeLogo(s),
        offerCount: offers.length,
        bankCount: new Set(offers.map((o) => o.bankSlug)).size,
        bestPer100: top ? top.totalSar : null,
        // The card behind that figure (brief C2, 19 Nov 2026: an «up to» number names its card).
        best: top ? rowFace(top) : null,
      });
    }
    listCache.at = Date.now();
    listCache.day = day;
    listCache.value = { stores, groups: STORE_GROUPS };
    listCache.rows = rowsBy;
  }
  return { list: listCache.value, rows: listCache.rows };
}

/**
 * 18 Nov 2026 (loop 1.1, «ببطاقتك»): with the visitor's cards (`?mine=`, kept in his browser), each store also says what
 * his best card there returns on 100 riyals, from the same ranking as the store page.
 */
export function mineAt(rows: StoreCardRow[], mine: number[]): (RowFace & { per100: number | null; known: boolean }) | null {
  const his = rows.filter((r) => mine.includes(r.cardId));
  const best = his.find((r) => r.known) ?? his[0];
  return best ? { ...rowFace(best), per100: best.known ? best.totalSar : null, known: best.known } : null;
}

/** A card's row at a store, as a list tile names it: its name and bank, whether the bank has an offer for it there, and
 * whether its figure counts points or miles in riyals («≈»). */
export interface RowFace {
  nameAr: string;
  slug: string;
  bankSlug: string;
  bankNameAr: string;
  offer: boolean;
  approx: boolean;
}
export const rowFace = (r: StoreCardRow): RowFace => ({
  nameAr: r.nameAr,
  slug: r.slug,
  bankSlug: r.bankSlug,
  bankNameAr: r.bankNameAr,
  offer: r.offer != null,
  approx: r.kind !== "cash" && (r.rewardSar ?? 0) > 0,
});

router.get("/stores", async (req, res, next) => {
  try {
    const { mine } = Query.parse(req.query);
    const { list, rows } = await storeList(new Date());
    if (mine.length === 0) {
      res.setHeader("Cache-Control", "public, max-age=300");
      res.json(list);
      return;
    }
    res.setHeader("Cache-Control", "private, max-age=300");
    res.json({ ...list, stores: list.stores.map((s) => ({ ...s, mine: mineAt(rows.get(s.slug) ?? [], mine) })) });
  } catch (err) {
    next(err);
  }
});


router.get("/stores/:slug", async (req, res, next) => {
  try {
    const store = storeBySlug(String(req.params.slug));
    if (!store) {
      res.status(404).json({ error: "not_found", messageAr: "ما لقينا هذا المتجر." });
      return;
    }
    const { amount, mine } = Query.parse(req.query);
    const { offers, rows } = await rank(store, amount, new Date());
    res.setHeader("Cache-Control", mine.length ? "private, max-age=300" : "public, max-age=300");
    res.json({
      store: { ...publicStore(store), imageUrl: storeLogo(store) },
      amount,
      // 18 Nov 2026 (release A2): the whole offer, so the page shows the same one-link tile as /offers (its card line,
      // last day and conditions). The picture is our own copy of the bank's, else the store's own logo; never the
      // bank's address (lib/offer-pictures.ts).
      offers: offers.map((o) => ({ ...o, imageUrl: offerPicture(o) ?? storeLogo(store) })),
      cards: rows.slice(0, 8),
      mine: rows.filter((r) => mine.includes(r.cardId)),
      cardsCompared: rows.length,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
