import type { ReactNode } from "react";

/**
 * Title-band art (DESIGN.md §4.2 / §8.6): one decorative object on a mint disc,
 * ringed by two thin lines, at the end of hub and tool title bands. Either an
 * illustration from the natural-colour family or a fan of
 * card art (`CardRender`: saved photo or the announced illustrative face). Decorative only — the band's parent marks it `aria-hidden`.
 */
export type BandIllustration =
  | "bank"
  | "book"
  | "calc"
  | "compare"
  | "gift"
  | "growth"
  | "heart"
  | "insurance"
  | "loans"
  | "tag"
  | "travel"
  | "wallet"
  | "empty-search";

export function BandArt({ illus, fan = [] }: { illus?: BandIllustration; fan?: { key: string | number; node: ReactNode }[] }) {
  const shown = fan.slice(0, 3);
  if (shown.length >= 2) {
    return (
      <div className="rp-band-disc rp-band-disc--fan">
        {shown.map((item, index) => (
          <div key={item.key} className={`rp-band-fan-card is-${index + 1}-of-${shown.length}`}>{item.node}</div>
        ))}
      </div>
    );
  }
  if (!illus) return null;
  return (
    <div className="rp-band-disc">
      <img src={`${import.meta.env.BASE_URL}images/riyal-illus/${illus}.webp`} alt="" loading="eager" decoding="async" />
    </div>
  );
}
