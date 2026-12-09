import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { TrendingDown, TrendingUp } from "lucide-react";
import { money } from "@/app/lib/format";
import { cn } from "@/app/lib/utils";

function TrendTip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-2xl bg-ink px-3.5 py-2.5 text-white shadow-lift">
      <p className="text-[10.5px] font-semibold text-white/70">{label}</p>
      <p className="num mt-0.5 text-[13.5px] font-extrabold">{money(payload[0].value)}</p>
    </div>
  );
}

export default function SpendTrendChart({ series }) {
  const rows = series ?? [];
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
          <h2 className="mt-1 text-[18px] font-extrabold text-ink">آخر 6 أشهر</h2>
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
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={rows} margin={{ top: 10, right: 10, left: 10, bottom: 0 }}>
            <defs>
              <linearGradient id="trendFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#F36B4F" stopOpacity={0.35} />
                <stop offset="100%" stopColor="#F36B4F" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke="#F1E4DA" strokeDasharray="4 6" />
            <XAxis
              dataKey="month"
              reversed
              axisLine={false}
              tickLine={false}
              tick={{ fontSize: 11, fill: "#A08E98", fontFamily: "inherit" }}
            />
            <YAxis hide domain={[0, "dataMax"]} />
            <Tooltip content={<TrendTip />} cursor={{ stroke: "#F36B4F", strokeDasharray: "4 4", strokeOpacity: 0.5 }} />
            <Area
              type="monotone"
              dataKey="spent"
              stroke="#F36B4F"
              strokeWidth={3}
              fill="url(#trendFill)"
              activeDot={{ r: 5, fill: "#F36B4F", stroke: "#fff", strokeWidth: 2 }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      <p className="mt-2 flex items-center justify-between text-[11px] font-semibold text-ink-faint">
        <span>المتوسط الشهري</span>
        <span className="num text-ink">{money(average)}</span>
      </p>
    </section>
  );
}