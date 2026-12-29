// «رجع لك»: the bar that fills in front of him (29 Dec 2026, the owner chose this moment). FillBar is the bar
// alone, as the home page draws it; GotBack is the dark strip shown right after he presses «أخذت المقترحة» or
// «بدّلتها»: the figure moves from what it was to what it is, and the bar fills to its new share of the whole.
import { useEffect, useState } from "react";
import Count, { lastSeen, remember } from "@/app/components/Count";
import { money } from "@/app/lib/format";
import { cn } from "@/app/lib/utils";
import { shareOf } from "@/lib/count";

export function FillBar({ value, whole, from, seen, className, label }) {
  const to = shareOf(value, whole);
  const [width, setWidth] = useState(() => {
    const before = lastSeen(seen);
    return shareOf(before !== null ? before : from ?? value, whole);
  });
  useEffect(() => {
    remember(seen, value);
    // Two frames: the first paints the bar where it was, the second lets it grow from there.
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => setWidth(to));
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  }, [to, seen, value]);
  return (
    <div className={cn("h-2 overflow-hidden rounded-full bg-white/10", className)} role="img" aria-label={label} data-testid="fill-bar" data-share={to}>
      <i className="block h-full rounded-full bg-gain transition-[width] duration-500 ease-out motion-reduce:transition-none" style={{ width: `${width}%` }} />
    </div>
  );
}

export default function GotBack({ from = 0, to, whole, className, children }) {
  return (
    <div className={cn("rounded-[22px] bg-ink px-4 py-3.5 text-start text-white", className)} data-testid="got-back-strip" data-value={to} role="status">
      <p className="flex items-baseline justify-between gap-3">
        <span className="text-[15px] font-bold text-white/75">رجع لك</span>
        <span className="text-[13px] text-white/65">
          <b className="num text-[20px] font-black text-gain">
            <Count from={from} to={to} format={money} ms={500} />
          </b>{" "}
          بالسنة
        </span>
      </p>
      <FillBar value={to} from={from} whole={whole} className="mt-2.5" label={`رجع لك ${money(to)} من ${money(whole)}`} />
      {children}
    </div>
  );
}
