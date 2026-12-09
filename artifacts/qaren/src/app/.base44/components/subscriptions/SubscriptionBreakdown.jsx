import { categoryMeta } from "@/app/lib/categories";
import { money } from "@/app/lib/format";

const BAR_COLORS = ["#F36B4F", "#FFD98A", "#ff9d85"];

export default function SubscriptionBreakdown({ rows, total }) {
  if (!rows.length) return null;

  return (
    <section className="rounded-[30px] bg-ink p-7 text-white sm:px-8">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-extrabold tracking-[0.04em] text-[#FFD98A]">أين تذهب الأموال</p>
          <h2 className="mt-1 text-[19px] font-extrabold">التكلفة الشهرية حسب الفئة</h2>
        </div>
        <span className="num rounded-full bg-white/[0.12] px-3.5 py-1.5 text-[12.5px] font-bold">
          {money(total, { decimals: 2 })} / شهر
        </span>
      </div>

      <div className="grid gap-x-7 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
        {rows.map((row, i) => {
          const meta = categoryMeta(row.category);
          const share = total ? Math.round((row.monthly / total) * 100) : 0;
          return (
            <div key={row.category}>
              <div className="flex justify-between gap-2.5 text-[13px] font-bold">
                <span className="min-w-0 truncate">
                  {meta.label}{" "}
                  <small className="font-medium text-[#d9c9d0]">
                    · {row.count} {row.count === 1 ? "خدمة" : "خدمات"}
                  </small>
                </span>
                <span className="num shrink-0">
                  {money(row.monthly, { decimals: 2 })}{" "}
                  <small className="font-medium text-[#d9c9d0]">· {share}%</small>
                </span>
              </div>
              <div className="mt-2 h-[9px] overflow-hidden rounded-full bg-white/[0.14]">
                <div
                  className="fill-bar h-full rounded-full"
                  style={{ width: `${Math.max(share, 2)}%`, background: BAR_COLORS[i % BAR_COLORS.length] }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}