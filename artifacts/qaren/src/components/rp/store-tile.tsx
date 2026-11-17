import { Link } from "wouter";
import { OfferPicture } from "@/components/rp/offer-tile";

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
}

export interface StoreGroup {
  key: string;
  labelAr: string;
}

const num = (n: number) => (n % 1 ? n.toFixed(1) : String(n));
export const pctText = (n: number) => `${num(Math.round(n * 10) / 10)}%`;

/** What comes back per 100 riyals at the store with the best card, Riyal+ points included. */
export const storeTotal = (s: Pick<StoreTileData, "bestPer100" | "points">): number => (s.bestPer100 ?? 0) + (s.points?.rate ?? 0);

/** One store in a list: green = riyals back, gold = «نقاط ريال+» (colour rules, 17 Nov 2026). */
export function StoreTileLink({ s, onClick, testId }: { s: StoreTileData; onClick?: () => void; testId?: string }) {
  const total = storeTotal(s);
  return (
    <Link href={`/shops/${s.slug}`} className="sh-tile" onClick={onClick} data-testid={testId ?? `link-shop-${s.slug}`}>
      <OfferPicture src={s.imageUrl} name={s.nameAr} />
      <span className="sh-tile-text">
        <b>{s.nameAr}</b>
        <span>{s.kindAr}</span>
        {s.offerCount > 0 ? <span className="sh-tag">عرض من {s.bankCount === 1 ? "بنك" : s.bankCount === 2 ? "بنكين" : `${s.bankCount} بنوك`}</span> : null}
      </span>
      {total > 0 ? (
        <span className="sh-best">
          <small>يرجع لك حتى</small>
          <b className="rp-money" dir="ltr">{pctText(total)}</b>
          {s.points ? (
            <span className="sh-best-pts rp-points">
              منها {pctText(s.points.rate)} نقاط{s.points.example ? " (مثال)" : ""}
            </span>
          ) : null}
        </span>
      ) : null}
    </Link>
  );
}
