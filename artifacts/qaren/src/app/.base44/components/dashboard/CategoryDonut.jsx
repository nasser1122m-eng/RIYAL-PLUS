import { useState } from "react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { categoryMeta } from "@/app/lib/categories";
import { money } from "@/app/lib/format";

function DonutTip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload;
  return (
    <div className="rounded-2xl bg-ink px-3.5 py-2.5 text-white shadow-lift">
      <p className="text-[10.5px] font-semibold text-white/70">{row.label}</p>
      <p className="num mt-0.5 text-[13.5px] font-extrabold">{money(row.spent)}</p>
    </div>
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
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data}
                  dataKey="spent"
                  nameKey="label"
                  innerRadius={56}
                  outerRadius={86}
                  paddingAngle={2}
                  stroke="none"
                  onMouseEnter={(_, index) => setActive(index)}
                  onMouseLeave={() => setActive(null)}
                >
                  {data.map((row, index) => (
                    <Cell
                      key={row.category}
                      fill={row.color}
                      opacity={active == null || active === index ? 1 : 0.3}
                    />
                  ))}
                </Pie>
                <Tooltip content={<DonutTip />} />
              </PieChart>
            </ResponsiveContainer>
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