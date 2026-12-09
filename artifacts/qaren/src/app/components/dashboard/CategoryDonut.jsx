// Adapted for ريال+: the ring is drawn here in SVG (the same look as the design's), with no chart library.
import { useState } from "react";
import { categoryMeta } from "@/app/lib/categories";
import { money } from "@/app/lib/format";

const SIZE = 178;
const OUTER = 86;
const INNER = 56;
const GAP = (2 * Math.PI) / 180; // 2° between slices

const at = (radius, angle) => [SIZE / 2 + radius * Math.cos(angle), SIZE / 2 + radius * Math.sin(angle)];

function slicePath(start, end) {
  const large = end - start > Math.PI ? 1 : 0;
  const [x1, y1] = at(OUTER, start);
  const [x2, y2] = at(OUTER, end);
  const [x3, y3] = at(INNER, end);
  const [x4, y4] = at(INNER, start);
  return `M${x1},${y1} A${OUTER},${OUTER} 0 ${large} 1 ${x2},${y2} L${x3},${y3} A${INNER},${INNER} 0 ${large} 0 ${x4},${y4} Z`;
}

function Ring({ data, total, active, setActive }) {
  let angle = -Math.PI / 2;
  const gap = data.length > 1 ? GAP : 0;
  return (
    <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="h-full w-full" role="img" aria-label="توزيع المصاريف حسب الفئة">
      {data.map((row, index) => {
        const sweep = (row.spent / total) * Math.PI * 2;
        const start = angle + gap / 2;
        const end = angle + Math.max(sweep - gap / 2, gap / 2 + 0.001);
        angle += sweep;
        // One slice alone is a whole ring: two half arcs, since an arc cannot end where it starts.
        const d =
          data.length === 1
            ? `${slicePath(-Math.PI / 2, Math.PI / 2)} ${slicePath(Math.PI / 2, (3 * Math.PI) / 2)}`
            : slicePath(start, end);
        return (
          <path
            key={row.category}
            d={d}
            fill={row.color}
            opacity={active == null || active === index ? 1 : 0.3}
            className="transition-opacity"
            onMouseEnter={() => setActive(index)}
            onMouseLeave={() => setActive(null)}
            onClick={() => setActive(active === index ? null : index)}
          />
        );
      })}
    </svg>
  );
}

export default function CategoryDonut({ rows }) {
  const [active, setActive] = useState(null);

  const sorted = [...(rows ?? [])].sort((a, b) => b.spent - a.spent);
  const head = sorted.slice(0, 6);
  const tail = sorted.slice(6);

  if (tail.length) {
    const extra = tail.reduce((sum, row) => sum + row.spent, 0);
    const existing = head.findIndex((row) => row.category === "other");
    if (existing >= 0) head[existing] = { ...head[existing], spent: head[existing].spent + extra };
    else head.push({ category: "other", spent: extra });
  }

  const data = head.map((row) => {
    const meta = categoryMeta(row.category);
    return { ...row, label: meta.label, color: meta.ink };
  });

  const total = data.reduce((sum, row) => sum + row.spent, 0);
  const hovered = active != null ? data[active] : null;
  const share = hovered && total ? Math.round((hovered.spent / total) * 100) : 0;

  return (
    <section className="panel p-6">
      <p className="eyebrow">توزيع المصاريف</p>
      <h2 className="mt-1 text-[18px] font-extrabold text-ink">هذا الشهر حسب الفئة</h2>

      {total === 0 ? (
        <p className="mt-6 rounded-[20px] bg-canvas px-4 py-8 text-center text-[12px] font-semibold text-ink-soft">
          لا إنفاق مسجّل هذا الشهر بعد.
        </p>
      ) : (
        <div className="mt-3 flex flex-col items-center gap-4 sm:flex-row sm:items-center">
          <div className="relative h-[178px] w-[178px] shrink-0" dir="ltr">
            <Ring data={data} total={total} active={active} setActive={setActive} />
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
              <p className="text-[10px] font-bold text-ink-faint">{hovered ? hovered.label : "الإجمالي"}</p>
              <p className="num mt-0.5 text-[15px] font-extrabold text-ink">{money(hovered ? hovered.spent : total)}</p>
              {hovered && <p className="mt-0.5 text-[10px] font-bold text-ink-soft">{share}%</p>}
            </div>
          </div>

          <ul className="w-full space-y-1">
            {data.map((row, index) => (
              <li key={row.category}>
                <button
                  type="button"
                  onMouseEnter={() => setActive(index)}
                  onMouseLeave={() => setActive(null)}
                  onFocus={() => setActive(index)}
                  onBlur={() => setActive(null)}
                  className={`flex w-full items-center gap-2 rounded-xl px-2 py-1.5 text-start transition-colors ${
                    active === index ? "bg-canvas" : ""
                  }`}
                >
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: row.color }} />
                  <span className="flex-1 truncate text-[11.5px] font-semibold text-ink-soft">{row.label}</span>
                  <span className="num text-[11px] font-bold text-ink">
                    {total ? Math.round((row.spent / total) * 100) : 0}%
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}