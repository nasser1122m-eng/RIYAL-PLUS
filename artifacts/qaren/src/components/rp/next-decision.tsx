import { Link } from "wouter";
import { ArrowLeft } from "lucide-react";
import { trackEvent } from "@/lib/analytics";
import "./box.css";

export type NextDecisionTile = {
  href: string;
  label: string;
  /** One real line from the record («عرضان الآن», «حسب الفئة المذكورة في العرض»); never a typed number. */
  sub?: string;
  testId?: string;
};

/**
 * «قرارك الجاي» (marketing brief 4, 2026-11-04): two or three next-decision tiles after a detail page's
 * content or a tool's result. Same-page anchors stay plain anchors; every click is recorded as
 * next_step_clicked { from, to }. Tiles are box-system tiles (r-2, line, shadow-1).
 */
export function NextDecision({ from, tiles, title = "قرارك الجاي", testId = "next-decision" }: { from: string; tiles: NextDecisionTile[]; title?: string; testId?: string }) {
  const shown = tiles.slice(0, 3);
  if (shown.length === 0) return null;
  const headingId = `next-decision-${from.replace(/[^a-z0-9]+/gi, "-")}`;
  return (
    <section className="rp-next-dec" aria-labelledby={headingId} data-testid={testId}>
      <h2 id={headingId} className="rp-next-dec-title">{title}</h2>
      <div className="rp-next-dec-grid">
        {shown.map((tile) => {
          const body = <><span className="rp-next-dec-text"><b>{tile.label}</b>{tile.sub && <small>{tile.sub}</small>}</span><ArrowLeft size={18} aria-hidden /></>;
          const onClick = () => trackEvent("next_step_clicked", { from, to: tile.href });
          return tile.href.startsWith("#")
            ? <a key={tile.href} href={tile.href} className="rp-next-dec-tile" data-testid={tile.testId} onClick={onClick}>{body}</a>
            : <Link key={tile.href} href={tile.href} className="rp-next-dec-tile" data-testid={tile.testId} onClick={onClick}>{body}</Link>;
        })}
      </div>
    </section>
  );
}
