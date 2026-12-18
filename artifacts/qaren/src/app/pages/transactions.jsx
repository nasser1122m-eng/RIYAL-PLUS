// Adapted for ريال+: wording only (a statement is uploaded and read on the device; no bank is linked).
import { useEffect, useState } from "react";
import { createFileRoute } from "@/app/shim/router";
import { ArrowDownWideNarrow, ArrowUpNarrowWide, LayoutGrid, Search } from "lucide-react";
import PageHeader from "@/app/components/PageHeader";
import MonthSelector from "@/app/components/MonthSelector";
import { useMonth } from "@/app/components/MonthProvider";
import { Input } from "@/app/components/ui/input";
import TransactionRow from "@/app/components/transactions/TransactionRow";
import { CATEGORIES, categoryMeta } from "@/app/lib/categories";
import { fmtDate, money } from "@/app/lib/format";
import { useServerData } from "@/app/hooks/useServerData";
import { listTransactions } from "@/app/lib/server-fns";
import { cn } from "@/app/lib/utils";

export const Route = createFileRoute("/_authed/transactions")({
  ssr: false,
  head: () => ({ meta: [{ title: "العمليات · ريال+" }] }),
  component: TransactionsPage,
});

const FILTERS = [{ key: "all", label: "الكل" }, ...CATEGORIES, { key: "uncategorized", label: "غير مصنّف" }];

const SORTS = [
  { key: "date_desc", label: "الأحدث أولاً", Icon: ArrowDownWideNarrow },
  { key: "date_asc", label: "الأقدم أولاً", Icon: ArrowUpNarrowWide },
  { key: "category", label: "حسب الفئة", Icon: LayoutGrid },
];

function buildGroups(items, sort) {
  if (sort === "category") {
    const byCategory = new Map();
    for (const tx of items) {
      const key = tx.category || "other";
      if (!byCategory.has(key)) byCategory.set(key, []);
      byCategory.get(key).push(tx);
    }
    return [...byCategory.entries()]
      .sort((a, b) => categoryMeta(a[0]).label.localeCompare(categoryMeta(b[0]).label, "ar"))
      .map(([key, rows]) => ({
        key,
        label: categoryMeta(key).label,
        count: rows.length,
        rows: [...rows].sort((a, b) => String(b.date || "").localeCompare(String(a.date || ""))),
      }));
  }

  const direction = sort === "date_asc" ? 1 : -1;
  const dates = [...new Set(items.map((tx) => tx.date || "—"))].sort(
    (a, b) => direction * String(a).localeCompare(String(b)),
  );

  return dates.map((date) => ({
    key: date,
    label: fmtDate(date),
    count: null,
    rows: items.filter((tx) => (tx.date || "—") === date),
  }));
}

export function TransactionsPage({ embedded = false }) {
  const [category, setCategory] = useState("all");
  const [search, setSearch] = useState("");
  const [term, setTerm] = useState("");
  const [sort, setSort] = useState("date_desc");
  const { month } = useMonth();

  const serverSort = sort === "date_asc" ? "date" : sort === "category" ? "category" : "-date";
  const { data, loading } = useServerData(listTransactions, { category, search: term, sort: serverSort, month });

  useEffect(() => {
    const timer = setTimeout(() => setTerm(search.trim()), 320);
    return () => clearTimeout(timer);
  }, [search]);

  const items = data?.items ?? [];
  const spent = items.filter((tx) => tx.type !== "income").reduce((sum, tx) => sum + tx.amount, 0);
  const groups = buildGroups(items, sort);

  return (
    <div className="space-y-5">
      {!embedded && (
        <PageHeader
          title="العمليات"
          subtitle="كل عملية في كشفك مصنّفة في بندها. وتقدر تغيّر بند أي عملية بنفسك."
        >
          <MonthSelector className="w-full sm:w-[248px]" />
        </PageHeader>
      )}

      <div className="panel p-5">
        <div className="relative">
          <Search className="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="ابحث عن متجر"
            className="h-12 rounded-full border-transparent bg-[#FFF4EC] pr-11 text-[13px] focus-visible:ring-brand/40"
          />
        </div>

        <div className="mt-3.5 flex gap-2 overflow-x-auto pb-1">
          {FILTERS.map((filter) => (
            <button
              key={filter.key}
              type="button"
              onClick={() => setCategory(filter.key)}
              className={cn(
                "focus-ring shrink-0 rounded-full px-4 py-2 text-[12.5px] font-bold transition-colors",
                category === filter.key
                  ? "bg-brand text-white"
                  : "bg-[#FFF4EC] text-ink-soft hover:bg-[#FFE9B8] hover:text-[#8A5A00]",
              )}
            >
              {filter.label}
            </button>
          ))}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-ink/[0.06] pt-3">
          <span className="text-[11px] font-extrabold text-ink-faint">الترتيب</span>
          {SORTS.map((option) => {
            const Icon = option.Icon;
            const active = sort === option.key;
            return (
              <button
                key={option.key}
                type="button"
                onClick={() => setSort(option.key)}
                className={cn(
                  "focus-ring inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11.5px] font-bold transition-colors",
                  active
                    ? "border-ink bg-ink text-white"
                    : "border-ink/[0.08] bg-white text-ink-soft hover:border-brand/40 hover:text-brand-deep",
                )}
              >
                <Icon className="h-3.5 w-3.5" /> {option.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex items-center justify-between px-1">
        <p className="text-[11.5px] text-ink-soft">
          {loading ? "جارٍ التحميل…" : `${items.length} عملية`}
          {term && !loading ? ` تطابق «${term}»` : ""}
        </p>
        {!loading && <p className="num text-[11.5px] font-semibold text-ink">−{money(spent, { decimals: 2 })}</p>}
      </div>

      {loading && (
        <div className="space-y-2">
          {[0, 1, 2, 3, 4].map((row) => (
            <div key={row} className="h-[62px] animate-pulse rounded-2xl bg-white/70" />
          ))}
        </div>
      )}

      {!loading && items.length === 0 && (
        <div className="panel px-6 py-12 text-center">
          <p className="text-[13px] font-semibold text-ink">لا شيء هنا بعد</p>
          <p className="mt-1 text-[12px] text-ink-soft">
            {term ? "لا يوجد متجر يطابق بحثك." : "جرّب شهراً آخر من المحدّد أعلاه، أو استورد كشفاً من صفحة الحسابات."}
          </p>
        </div>
      )}

      {!loading &&
        groups.map((group) => (
          <section key={group.key}>
            <div className="flex items-center justify-between px-1 pb-2">
              <p className="text-[11px] font-extrabold text-ink-faint">{group.label}</p>
              {group.count != null && (
                <p className="text-[10.5px] font-semibold text-ink-faint">{group.count} عملية</p>
              )}
            </div>
            <div className="panel divide-y divide-ink/[0.06] px-5">
              {group.rows.map((tx) => (
                <TransactionRow key={tx.id} tx={tx} showDate={sort === "category"} />
              ))}
            </div>
          </section>
        ))}
    </div>
  );
}