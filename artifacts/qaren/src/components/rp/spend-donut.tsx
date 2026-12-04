import { useState } from "react";
import type { LucideIcon } from "lucide-react";

import { moneyAr } from "@/lib/daily";

/**
 * The ring on «صرفي» (27 Nov 2026, the owner: «فئات صرفه في باي شارت، تفاعلي»). Each part is one kind of spending in
 * its own fixed colour; he taps a part, or its name under the ring, and the middle reads that kind: its amount and its
 * share. At most six parts, with a gap between them, so each stays readable; the names and amounts are always in the
 * list under the ring, so the colour is never the only thing that says which is which.
 *
 * The six colours passed the palette check on a white surface (colour-blind separation and the normal-vision floor);
 * four of them are under 3:1 against white, which is why the list with names is always there.
 */
export interface DonutPart {
  key: string;
  label: string;
  value: number;
  color: string;
  Icon?: LucideIcon;
  /**
   * Its share in whole per cent, when the page has already worked the shares out so that they add up to 100
   * (lib/daily.ts, analyse): the ring then says the same number as the page's notes and lists. Without it, the share
   * is the part's own rounding.
   */
  share?: number;
}

/**
 * A kind of spending's colour, the same on every board («صرفي» and «محفظتي», 27 Nov 2026). Six colours for eight
 * kinds: the five largest have their own, and travel, abroad and the rest share the sixth.
 */
export const KIND_MAIN = ["dining", "groceries", "online", "shopping", "fuel"] as const;
const KIND_TONES: Record<string, string> = { dining: "#0e8f62", groceries: "#e9a514", online: "#2b7fd1", shopping: "#ef6c3d", fuel: "#8a63d2" };
export const kindTone = (key: string): string => KIND_TONES[key] ?? "#19b5a5";

const SIZE = 220;
const STROKE = 32;
const R = (SIZE - STROKE) / 2 - 6;
const AROUND = 2 * Math.PI * R;
const GAP = 3;

/**
 * `idle` (2 Dec 2026): what the middle reads before he taps a colour, in place of the total. «مديري المالي» prints the
 * month's total right above the ring, so its middle says which kind took most of it.
 */
export function SpendDonut({ parts, totalLabel, onPick, idle }: { parts: DonutPart[]; totalLabel: string; onPick?: (key: string | null) => void; idle?: { label: string; value: string; note: string } }) {
  const [active, setActive] = useState<string | null>(null);
  const total = parts.reduce((t, p) => t + p.value, 0);
  const on = parts.find((p) => p.key === active) ?? null;
  const shareOf = (p: DonutPart): number => p.share ?? (total > 0 ? Math.round((p.value / total) * 100) : 0);
  const pick = (key: string) => {
    const next = active === key ? null : key;
    setActive(next);
    onPick?.(next);
  };
  let offset = 0;
  return (
    <div className="sd" data-testid="spend-donut">
      <div className="sd-ring">
        <svg viewBox={`0 0 ${SIZE} ${SIZE}`} width={SIZE} height={SIZE} role="img" aria-label={`${totalLabel}: ${moneyAr(total)} ريال`}>
          <g transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}>
            {parts.map((p) => {
              const share = total > 0 ? p.value / total : 0;
              const length = Math.max(0, share * AROUND - GAP);
              const dash = `${length.toFixed(2)} ${(AROUND - length).toFixed(2)}`;
              const at = -offset;
              offset += share * AROUND;
              const lit = active == null || active === p.key;
              return (
                <circle
                  key={p.key}
                  className="sd-part"
                  cx={SIZE / 2}
                  cy={SIZE / 2}
                  r={R}
                  fill="none"
                  stroke={p.color}
                  strokeWidth={active === p.key ? STROKE + 8 : STROKE}
                  strokeDasharray={dash}
                  strokeDashoffset={at.toFixed(2)}
                  opacity={lit ? 1 : 0.28}
                  onClick={() => pick(p.key)}
                  data-testid={`donut-part-${p.key}`}
                />
              );
            })}
          </g>
        </svg>
        <div className="sd-center" aria-live="polite" data-testid="donut-center">
          {on ? (
            <>
              {on.Icon ? (
                <span className="sd-icon" style={{ background: on.color }} aria-hidden>
                  <on.Icon />
                </span>
              ) : null}
              <small>{on.label}</small>
              <b>{moneyAr(Math.round(on.value))}</b>
              <em>{shareOf(on)}% من المجموع</em>
            </>
          ) : idle ? (
            <>
              <small>{idle.label}</small>
              <b>{idle.value}</b>
              <em>{idle.note}</em>
            </>
          ) : (
            <>
              <small>{totalLabel}</small>
              <b>{moneyAr(Math.round(total))}</b>
              <em>ريال</em>
            </>
          )}
        </div>
      </div>
      <ul className="sd-legend">
        {parts.map((p) => (
          <li key={p.key}>
            <button type="button" className={active === p.key ? "is-on" : undefined} aria-pressed={active === p.key} onClick={() => pick(p.key)} data-testid={`donut-legend-${p.key}`}>
              <i style={{ background: p.color }} aria-hidden />
              {p.label}
              <b>{shareOf(p)}%</b>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
