import { useMemo } from "react";
import { getCompareLoanProductsQueryKey, useCompareLoanProducts, useListBanks, type LoanProduct } from "@workspace/api-client-react";
import { Link, useLocation, useSearch } from "wouter";
import { ExternalLink, X } from "lucide-react";
import { BooleanCell, CompareTable, EmptyState, NoticeBox, type CompareRow } from "@/components/rp/primitives";
import { PageBand } from "@/components/rp/shell";
import { CompareVerdict } from "@/components/rp/decision";
import {
  IndicativeLine,
  LOAN_TYPE_DEFAULTS,
  ProviderMark,
  adminFeeRuleText,
  aprRangeText,
  compactSAR,
  orUnpublished,
  parseIds,
  termRangeText,
  winnerIndex,
} from "@/components/rp/finance-ui";
import { termText } from "@/components/rp/loan-box";
import { useCompare } from "@/hooks/use-compare";
import { loanQuote } from "@/lib/finance-estimates";
import { formatDate, formatSAR } from "@/lib/format";
import { LOAN_TYPE_LABELS } from "@/lib/labels";
import { loanLogoUrl } from "@/lib/loan-brand";
import "@/components/rp/compare.css";
import "@/components/rp/finance.css";
import { BandArt } from "@/components/rp/band-art";
import { usePageMeta } from "@/lib/page-meta";
import { LoanPointsChip } from "@/components/rp/points";
import { usePoints } from "@/hooks/use-points";
import { trackProductVisit } from "@/lib/apply-link";

export default function CompareLoansPage() {
  usePageMeta({ title: "مقارنة منتجات التمويل", description: "قارن منتجات التمويل جنباً إلى جنب: التكلفة، والرسوم، والمدة، والقسط التقديري." });
  const [, setLocation] = useLocation();
  const search = useSearch();
  const ids = useMemo(() => parseIds(search), [search]);
  const idsKey = ids.join(",");
  const canCompare = ids.length >= 2;
  const { toggleLoan } = useCompare();
  const { data, isLoading, error } = useCompareLoanProducts(
    { ids: idsKey },
    { query: { enabled: canCompare, queryKey: getCompareLoanProductsQueryKey({ ids: idsKey }) } },
  );
  const products = data?.products ?? [];
  const points = usePoints();
  const { data: banks } = useListBanks();
  // Points sit in their own row and never choose a winner.
  const rows = useMemo<CompareRow[]>(() => [...buildRows(products), ...(points && products.length ? [{ label: "نقاط «نجوم ريال+»", values: products.map((p) => <LoanPointsChip product={p} />) }] : [])], [products, points]);

  if (!canCompare) {
    return (
      <div className="rp-compare">
        <PageBand title="مقارنة منتجات التمويل" crumbs={[{ label: "التمويل", href: "/loans" }, { label: "المقارنة" }]} />
        <div className="rp-container py-16">
          <EmptyState
            art="search"
            title="اختر منتجين على الأقل للمقارنة"
            text="يمكنك اختيار حتى 4 منتجات من صفحة التمويل."
            action={<Link href="/loans" className="btn-primary inline-flex no-underline">تصفح منتجات التمويل</Link>}
          />
        </div>
      </div>
    );
  }

  const remove = (id: number) => {
    toggleLoan(id, false);
    const next = ids.filter((v) => v !== id);
    setLocation(next.length >= 2 ? `/loans/compare?ids=${next.join(",")}` : "/loans");
  };

  return (
    <div className="rp-compare rp-finance">
      <PageBand art={<BandArt illus="compare" />}
        title="مقارنة منتجات التمويل"
        updated={products.length ? formatDate(products.map((p) => p.updatedAt).sort().at(-1)) : undefined}
        dek="كل معلومة في سطر، ونفس المبلغ والمدة للكل عشان تكون المقارنة عادلة. الأخضر = الأفضل في السطر."
        crumbs={[{ label: "التمويل", href: "/loans" }, { label: "المقارنة" }]}
      />
      <div className="rp-container space-y-5 py-8">
        <IndicativeLine kind="loans" />
        {isLoading ? (
          <div className="h-[560px] animate-pulse bg-[var(--rp-surface-2)]" />
        ) : error || products.length < 2 ? (
          <NoticeBox tone="error">تعذر تحميل بيانات المقارنة.</NoticeBox>
        ) : (
          <>
            <CompareVerdict
              rows={rows}
              names={products.map((p) => p.nameAr)}
              hrefs={products.map((p) => `/loans/${p.slug}`)}
              primary={{ label: "كل منتجات التمويل", href: `/loans?type=${products[0]!.type}`, testId: "link-verdict-loans" }}
            />
            <div className="rp-compare-grid" data-testid="table-compare-loans">
              <CompareTable
                headers={products.map((p) => (
                  <div key={p.id} className="min-w-[190px]">
                    <div className="flex items-start justify-between gap-3">
                      <ProviderMark name={p.providerNameAr} color={p.brandColor} src={loanLogoUrl(p, banks)} size={64} />
                      <button
                        type="button"
                        data-testid={`button-remove-loan-${p.id}`}
                        onClick={() => remove(p.id)}
                        aria-label={`إزالة ${p.nameAr}`}
                        className="grid h-11 w-11 place-items-center text-[var(--rp-ink-500)]"
                      >
                        <X className="h-4 w-4" aria-hidden />
                      </button>
                    </div>
                    <Link href={`/loans/${p.slug}`} className="mt-3 block text-[17px] font-bold text-[var(--rp-ink-900)]">{p.nameAr}</Link>
                    <p className="mt-1 text-[13px] text-[var(--rp-ink-500)]">{p.providerNameAr} · {LOAN_TYPE_LABELS[p.type]}</p>
                    <LoanPointsChip product={p} className="mt-2" />
                    {p.website ? (
                      <a href={p.website} target="_blank" rel="noreferrer" onClick={() => trackProductVisit("loan", p, "loans_compare")} className="btn-primary mt-3 flex w-full items-center justify-center gap-1 no-underline">
                        اطلب التمويل <ExternalLink className="h-4 w-4" aria-hidden />
                      </a>
                    ) : (
                      <p className="mt-3 border border-[var(--rp-line)] bg-[var(--rp-surface-2)] p-2 text-[13px] font-semibold text-[var(--rp-ink-500)]">رابط الجهة غير متاح</p>
                    )}
                  </div>
                ))}
                rows={rows}
              />
            </div>
          </>
        )}
        <Link href="/loans" className="btn-outline inline-flex no-underline">أضف منتجاً آخر</Link>
      </div>
    </div>
  );
}

function buildRows(products: LoanProduct[]): CompareRow[] {
  if (!products.length) return [];
  // One shared example for every column: the first product's type reference amount and term.
  const d = LOAN_TYPE_DEFAULTS[products[0]!.type];
  const quotes = products.map((p) => {
    const q = loanQuote(p, { amount: d.amount, termMonths: d.term, salary: Number.MAX_SAFE_INTEGER, salaryTransfer: true });
    return { ...q, inRange: q.eligible };
  });
  const inRange = (values: (number | null)[]) => values.map((v, i) => (quotes[i]!.inRange ? v : null));
  const outOfRange = "خارج حدود المنتج";
  return [
    { label: `مثال: ${formatSAR(d.amount)} على ${termText(d.term)}`, values: [], section: true },
    {
      label: "القسط الشهري",
      values: quotes.map((q) => (q.inRange ? orUnpublished(q.monthly) : outOfRange)),
      winner: winnerIndex(inRange(quotes.map((q) => q.monthly)), "min"),
    },
    {
      label: "الكلفة الإجمالية",
      values: quotes.map((q) => (q.inRange ? orUnpublished(q.total) : outOfRange)),
      winner: winnerIndex(inRange(quotes.map((q) => q.total)), "min"),
    },
    {
      label: "الرسوم الإدارية",
      values: quotes.map((q) => (q.inRange ? orUnpublished(q.adminFee) : outOfRange)),
      winner: winnerIndex(inRange(quotes.map((q) => q.adminFee)), "min"),
    },
    { label: "التسعير", values: [], section: true },
    { label: "النسبة السنوية", values: products.map(aprRangeText), winner: winnerIndex(products.map((p) => p.aprMin), "min") },
    { label: "قاعدة الرسوم الإدارية", values: products.map(adminFeeRuleText) },
    { label: "الأهلية", values: [], section: true },
    { label: "الحد الأدنى للراتب", values: products.map((p) => orUnpublished(p.minSalary)), winner: winnerIndex(products.map((p) => p.minSalary), "min") },
    { label: "الحد الأقصى للمبلغ", values: products.map((p) => compactSAR(p.maxAmount)), winner: winnerIndex(products.map((p) => p.maxAmount), "max") },
    { label: "مدة السداد", values: products.map(termRangeText) },
    { label: "تحويل الراتب", values: products.map((p) => (p.salaryTransferRequired ? "مطلوب" : "غير مطلوب")) },
    { label: "متوافق مع الشريعة", values: products.map((p) => (p.isShariaCompliant == null ? "غير معلن" : <BooleanCell value={p.isShariaCompliant} />)) },
    { label: "الجهة", values: products.map((p) => p.providerNameAr) },
  ];
}
