// Adapted for ريال+: the chart is drawn here in SVG (the same look as the design's), with no chart library.
import { useId, useState } from "react";
import { TrendingDown, TrendingUp } from "lucide-react";
import { money } from "@/app/lib/format";
import { cn } from "@/app/lib/utils";

const W = 320;
const H = 210;
const PAD = { top: 14, side: 22, bottom: 30 };

// A smooth line through the points that never overshoots between them (a monotone curve).
function smoothPath(points) {
  if (points.length < 2) return points.length ? `M${points[0].x},${points[0].y}` : "";
  const n = points.length;
  const slope = [];
  for (let i = 0; i < n - 1; i += 1) slope.push((points[i + 1].y - points[i].y) / (points[i + 1].x - points[i].x));
  const tangent = [slope[0]];
  for (let i = 1; i < n - 1; i += 1) tangent.push(slope[i - 1] * slope[i] <= 0 ? 0 : (slope[i - 1] + slope[i]) / 2);
  tangent.push(slope[n - 2]);
  for (let i = 0; i < n - 1; i += 1) {
    if (slope[i] === 0) {
      tangent[i] = 0;
      tangent[i + 1] = 0;
      continue;
    }
    const a = tangent[i] / slope[i];
    const b = tangent[i + 1] / slope[i];
    const reach = a * a + b * b;
    if (reach > 9) {
      const t = 3 / Math.sqrt(reach);
      tangent[i] = t * a * slope[i];
      tangent[i + 1] = t * b * slope[i];
    }
  }
  let d = `M${points[0].x},${points[0].y}`;
  for (let i = 0; i < n - 1; i += 1) {
    const dx = (points[i + 1].x - points[i].x) / 3;
    d += ` C${points[i].x + dx},${points[i].y + tangent[i] * dx} ${points[i + 1].x - dx},${points[i + 1].y - tangent[i + 1] * dx} ${points[i + 1].x},${points[i + 1].y}`;
  }
  return d;
}

function TrendArea({ rows }) {
  const fillId = useId();
  const [active, setActive] = useState(null);
  const max = Math.max(1, ...rows.map((row) => row.spent));
  const innerW = W - PAD.side * 2;
  const innerH = H - PAD.top - PAD.bottom;
  // The oldest month sits on the right and the newest on the left, the way the page is read.
  const points = rows.map((row, i) => ({
    x: rows.length > 1 ? W - PAD.side - (i / (rows.length - 1)) * innerW : W / 2,
    y: PAD.top + innerH - (row.spent / max) * innerH,
    row,
  }));
  const ordered = [...points].sort((a, b) => a.x - b.x);
  const line = smoothPath(ordered);
  const floor = PAD.top + innerH;
  const area = ordered.length > 1 ? `${line} L${ordered[ordered.length - 1].x},${floor} L${ordered[0].x},${floor} Z` : "";
  const shown = active != null ? points[active] : null;

  const pick = (event) => {
    const box = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - box.left) / box.width) * W;
    let best = 0;
    points.forEach((point, i) => {
      if (Math.abs(point.x - x) < Math.abs(points[best].x - x)) best = i;
    });
    setActive(best);
  };

  return (
    <div className="relative h-full w-full">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        className="h-full w-full touch-pan-y"
        role="img"
        aria-label="الإنفاق في كل شهر"
        onPointerMove={pick}
        onPointerDown={pick}
        onPointerLeave={() => setActive(null)}
      >
        <defs>
          <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#F36B4F" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#F36B4F" stopOpacity="0.02" />
          </linearGradient>
        </defs>
        {[0, 0.25, 0.5, 0.75, 1].map((step) => (
          <line
            key={step}
            x1="0"
            x2={W}
            y1={PAD.top + innerH * step}
            y2={PAD.top + innerH * step}
            stroke="#F1E4DA"
            strokeDasharray="4 6"
            vectorEffect="non-scaling-stroke"
          />
        ))}
        {area && <path d={area} fill={`url(#${fillId})`} />}
        <path d={line} fill="none" stroke="#F36B4F" strokeWidth="3" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        {shown && (
          <line
            x1={shown.x}
            x2={shown.x}
            y1={PAD.top}
            y2={floor}
            stroke="#F36B4F"
            strokeOpacity="0.5"
            strokeDasharray="4 4"
            vectorEffect="non-scaling-stroke"
          />
        )}
      </svg>

      {/* Month names and the picked point are plain elements over the drawing, so they never stretch with it. */}
      {points.map((point, i) => (
        <span
          key={`${point.row.month}-${i}`}
          className="pointer-events-none absolute bottom-1 -translate-x-1/2 text-[11px] text-ink-faint"
          style={{ left: `${(point.x / W) * 100}%` }}
        >
          {point.row.month}
        </span>
      ))}
      {shown && (
        <>
          <span
            className="pointer-events-none absolute h-[10px] w-[10px] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-brand"
            style={{ left: `${(shown.x / W) * 100}%`, top: `${(shown.y / H) * 100}%` }}
          />
          <div
            className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-2xl bg-ink px-3.5 py-2.5 text-white shadow-lift"
            dir="rtl"
            style={{
              left: `${Math.min(84, Math.max(16, (shown.x / W) * 100))}%`,
              top: `${Math.max(26, (shown.y / H) * 100 - 5)}%`,
            }}
          >
            <p className="whitespace-nowrap text-[10.5px] font-semibold text-white/70">{shown.row.month}</p>
            <p className="num mt-0.5 whitespace-nowrap text-[13.5px] font-extrabold">{money(shown.row.spent)}</p>
          </div>
        </>
      )}
    </div>
  );
}

export default function SpendTrendChart({ series }) {
  // Months before the first statement have no rows: they are not months he spent nothing, so they are left out.
  const all = series ?? [];
  const first = all.findIndex((row) => row.spent > 0);
  const rows = first < 0 ? [] : all.slice(first);
  const last = rows[rows.length - 1]?.spent ?? 0;
  const previous = rows[rows.length - 2]?.spent ?? 0;
  const change = previous ? Math.round(((last - previous) / previous) * 100) : 0;
  const average = rows.length ? Math.round(rows.reduce((sum, row) => sum + row.spent, 0) / rows.length) : 0;
  const down = change <= 0;

  return (
    <section className="panel p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="eyebrow">اتجاه الإنفاق</p>
          <h2 className="mt-1 text-[18px] font-extrabold text-ink">{rows.length > 1 ? `آخر ${rows.length} أشهر` : "هذا الشهر"}</h2>
        </div>
        {previous > 0 && (
          <span
            className={cn(
              "chip gap-1 px-2.5 py-1 text-[11px]",
              down ? "bg-[#E9F7EF] text-[#0F7B4E]" : "bg-[#FDE0E4] text-[#B32348]",
            )}
          >
            {down ? <TrendingDown className="h-3.5 w-3.5" /> : <TrendingUp className="h-3.5 w-3.5" />}
            {Math.abs(change)}%
          </span>
        )}
      </div>

      <div className="mt-4 h-[210px] w-full" dir="ltr">
        <TrendArea rows={rows} />
      </div>

      <p className="mt-2 flex items-center justify-between text-[11px] font-semibold text-ink-faint">
        <span>المتوسط الشهري</span>
        <span className="num text-ink">{money(average)}</span>
      </p>
    </section>
  );
}