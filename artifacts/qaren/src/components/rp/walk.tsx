import { Link, useLocation, useSearch } from "wouter";
import { ArrowRight, ChevronLeft } from "lucide-react";

import { pathOf, readWalk, stepHref, type Walk } from "@/lib/walk";

import "./wallet-parts.css";

/** Where this address stands in the visitor's walk, or null when it was not opened as a step. */
function usePlace(): { walk: Walk; at: number } | null {
  const [loc] = useLocation();
  const search = useSearch();
  const step = Number(new URLSearchParams(search).get("step"));
  if (!Number.isInteger(step) || step < 1) return null;
  const walk = readWalk();
  if (!walk || step > walk.steps.length || pathOf(walk.steps[step - 1].href) !== pathOf(loc)) return null;
  return { walk, at: step - 1 };
}

/** The slim bar on a step's page: the way back to «حصادي» and the place in the walk. */
export function WalkBar() {
  const place = usePlace();
  if (!place) return null;
  return (
    <div className="wk-bar" data-testid="walk-bar">
      <div className="wk-bar-in">
        <Link href={place.walk.home} className="wk-back" data-testid="link-walk-back">
          <ArrowRight aria-hidden /> حصادي
        </Link>
        <span data-testid="walk-place">
          الخطوة {place.at + 1} من {place.walk.steps.length}
        </span>
      </div>
    </div>
  );
}

/** At the bottom of a step's page: «الخطوة الجاية» with the next row's name; after the last, the way back (or the end). */
export function WalkNext() {
  const place = usePlace();
  if (!place) return null;
  const { walk, at } = place;
  const next = walk.steps[at + 1];
  const to = next ? { label: "الخطوة الجاية", name: next.name, href: stepHref(next.href, at + 1) } : walk.end ? { label: "بعد آخر خطوة", name: walk.end.name, href: walk.end.href } : { label: "خلصت الخطة", name: "ارجع لحصادي", href: walk.home };
  return (
    <div className="wk-next" data-testid="walk-next">
      <Link href={to.href} className="wk-next-link" data-testid="link-walk-next">
        <span>{to.label}</span>
        <b>{to.name}</b>
        <ChevronLeft aria-hidden />
      </Link>
    </div>
  );
}
