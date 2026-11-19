import { Link } from "wouter";
import { ChevronLeft } from "lucide-react";
import { OfferPicture } from "@/components/rp/offer-tile";
import { loadChoice } from "@/lib/my-wallet";
import { storeFace, type StoreCardFace } from "@/lib/store-order";
import "./door.css";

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
  /** The card behind `bestPer100` (19 Nov 2026: an «up to» number names its card). */
  best?: StoreCardFace | null;
  /** With the visitor's cards (`?mine=`): his best card there and what it returns on 100 riyals. */
  mine?: (StoreCardFace & { per100: number | null; known: boolean }) | null;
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

/**
 * One store in a list, with one number (Innovation Scout's brief C2, 19 Nov 2026): what comes back per 100 riyals,
 * green, with the card it needs named under it; then at most one small line. With his cards on this browser, the
 * number is his own best card's; without them, the most any card returns there, with its bank. Riyal+ points (examples
 * for now) stay on the store's page and in the gold section, never in this number.
 */
export function StoreTileLink({ s, onClick, testId }: { s: StoreTileData; onClick?: () => void; testId?: string }) {
  const withWallet = loadChoice().ids.length > 0;
  const face = storeFace(s, withWallet);
  return (
    <Link href={`/shops/${s.slug}`} className="sh-tile sh-tile--one" onClick={onClick} data-testid={testId ?? `link-shop-${s.slug}`}>
      <OfferPicture src={s.imageUrl} name={s.nameAr} />
      <span className="sh-tile-text">
        <b>{s.nameAr}</b>
        <span>{s.kindAr}</span>
        {s.offerCount > 0 ? <span className="sh-tag">عرض من {s.bankCount === 1 ? "بنك" : s.bankCount === 2 ? "بنكين" : `${s.bankCount} بنوك`}</span> : null}
      </span>
      {face ? (
        <>
          <span className="sh-best" data-testid={`tile-figure-${s.slug}`}>
            <small>{face.lead}</small>
            <b className="rp-money">{face.figure}</b>
          </span>
          <span className="sh-tile-card">{face.card}</span>
          {face.hint ? (
            <span className="sh-tile-hint" data-testid={`tile-hint-${s.slug}`}>
              {face.hint} <ChevronLeft aria-hidden />
            </span>
          ) : null}
        </>
      ) : null}
    </Link>
  );
}
