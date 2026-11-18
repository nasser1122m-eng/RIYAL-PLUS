import { Link } from "wouter";
import { OfferPicture } from "@/components/rp/offer-tile";
import { loadChoice } from "@/lib/my-wallet";

/** «نقاط ريال+» at a store: points per riyal (= percent back). `example` only in the local preview. */
export interface StorePoints {
  rate: number;
  example: boolean;
}

export interface StoreTileData {
  slug: string;
  nameAr: string;
  kindAr: string;
  group: string;
  imageUrl: string | null;
  offerCount: number;
  bankCount: number;
  /** The most a card returns per 100 riyals there: the bank's offer + the card's reward. */
  bestPer100: number | null;
  points: StorePoints | null;
  /** With the visitor's cards (`?mine=`): his best card there and what it returns on 100 riyals. */
  mine?: { per100: number | null; nameAr: string; slug: string; known: boolean } | null;
}

export interface StoreGroup {
  key: string;
  labelAr: string;
}

const num = (n: number) => (n % 1 ? n.toFixed(1) : String(n));
export const pctText = (n: number) => `${num(Math.round(n * 10) / 10)}%`;

/**
 * Points that count as money back: real ones only. Example rates («مثال», no store has signed yet) are shown in gold
 * beside the figure but never added to it (18 Nov 2026: no fake numbers in a total).
 */
export const realPoints = (p: StorePoints | null | undefined): number => (p && !p.example ? p.rate : 0);

/** What comes back per 100 riyals at the store with the best card, real Riyal+ points included. */
export const storeTotal = (s: Pick<StoreTileData, "bestPer100" | "points">): number => (s.bestPer100 ?? 0) + realPoints(s.points);

/** The same for the visitor's own best card there, or null without his cards (or when its reward has no riyal value). */
export const mineTotal = (s: Pick<StoreTileData, "mine" | "points">): number | null => (s.mine?.per100 != null ? s.mine.per100 + realPoints(s.points) : null);

/** The stores list, with «ببطاقتك» when this browser holds his cards (his own cards only, never the suggested ones). */
export function storesUrl(): string {
  const ids = loadChoice().ids;
  return ids.length > 0 ? `/api/stores?mine=${ids.join(",")}` : "/api/stores";
}

/** One store in a list: green = riyals back, gold = «نقاط ريال+» (colour rules, 17 Nov 2026). */
export function StoreTileLink({ s, onClick, testId }: { s: StoreTileData; onClick?: () => void; testId?: string }) {
  const total = storeTotal(s);
  const mine = mineTotal(s);
  return (
    <Link href={`/shops/${s.slug}`} className="sh-tile" onClick={onClick} data-testid={testId ?? `link-shop-${s.slug}`}>
      <OfferPicture src={s.imageUrl} name={s.nameAr} />
      <span className="sh-tile-text">
        <b>{s.nameAr}</b>
        <span>{s.kindAr}</span>
        {s.offerCount > 0 ? <span className="sh-tag">عرض من {s.bankCount === 1 ? "بنك" : s.bankCount === 2 ? "بنكين" : `${s.bankCount} بنوك`}</span> : null}
      </span>
      {total > 0 || s.points ? (
        <span className="sh-best">
          {total > 0 ? (
            <>
              <small>يرجع لك حتى</small>
              <b className="rp-money" dir="ltr">{pctText(total)}</b>
            </>
          ) : null}
          {/* Loop 1.1 (Nasser, 18 Nov 2026): with his cards, what his own best card returns here. */}
          {mine != null ? (
            <span className="sh-best-mine" data-testid={`tile-mine-${s.slug}`}>
              ببطاقتك: <b className="rp-money" dir="ltr">{pctText(mine)}</b>
            </span>
          ) : null}
          {s.points ? (
            <span className="sh-best-pts rp-points">
              {s.points.example ? `+ ${pctText(s.points.rate)} نقاط ريال+ (مثال)` : `منها ${pctText(s.points.rate)} نقاط ريال+`}
            </span>
          ) : null}
        </span>
      ) : null}
    </Link>
  );
}
