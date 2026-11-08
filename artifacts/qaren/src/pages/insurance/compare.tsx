import { useMemo } from "react";
import { getCompareInsurancePlansQueryKey, useCompareInsurancePlans, type InsurancePlan } from "@workspace/api-client-react";
import { Link, useLocation, useSearch } from "wouter";
import { Check, ExternalLink, Minus, X } from "lucide-react";
import { BooleanCell, CompareTable, EmptyState, NoticeBox, TrustLine, type CompareRow } from "@/components/rp/primitives";
import { PageBand } from "@/components/rp/shell";
import { CompareVerdict } from "@/components/rp/decision";
import {
  IndicativeLine,
  ProviderMark,
  compactSAR,
  deductibleText,
  exampleProfileText,
  premiumBasisText,
  parseIds,
  premiumUnit,
  winnerIndex,
} from "@/components/rp/finance-ui";
import { useCompare } from "@/hooks/use-compare";
import { DEFAULT_INSURANCE_INPUTS, estimatePremium } from "@/lib/finance-estimates";
import { formatDate, formatNumber, formatSAR } from "@/lib/format";
import { INSURANCE_TYPE_LABELS } from "@/lib/labels";
import "@/components/rp/compare.css";
import "@/components/rp/insurance-box.css";
import "@/components/rp/finance.css";
import { BandArt } from "@/components/rp/band-art";
import { usePageMeta } from "@/lib/page-meta";
import { InsurancePointsChip } from "@/components/rp/points";
import { usePoints } from "@/hooks/use-points";
import { trackProductVisit } from "@/lib/apply-link";

export default function CompareInsurancePage() {
  usePageMeta({ title: "مقارنة خطط التأمين", description: "قارن خطط التأمين جنباً إلى جنب: ما تغطيه كل خطة، وما تستثنيه، والسعر التقديري." });
  const [, setLocation] = useLocation();
  const search = useSearch();
  const ids = useMemo(() => parseIds(search), [search]);
  const idsKey = ids.join(",");
  const canCompare = ids.length >= 2;
  const { toggleInsurance } = useCompare();
  const { data, isLoading, error } = useCompareInsurancePlans(
    { ids: idsKey },
    { query: { enabled: canCompare, queryKey: getCompareInsurancePlansQueryKey({ ids: idsKey }) } },
  );
  const plans = data?.plans ?? [];
  const sameType = plans.length > 0 && plans.every((p) => p.type === plans[0]!.type);
  const points = usePoints();
  // Points sit in their own row and never choose a winner.
  const rows = useMemo<CompareRow[]>(() => [...buildRows(plans, sameType), ...(points && plans.length ? [{ label: "نقاط «نجوم ريال+»", values: plans.map((p) => <InsurancePointsChip key={p.id} plan={p} />) }] : [])], [plans, sameType, points]);

  if (!canCompare) {
    return (
      <div className="rp-compare">
        <PageBand title="مقارنة خطط التأمين" crumbs={[{ label: "التأمين", href: "/insurance" }, { label: "المقارنة" }]} />
        <div className="rp-container py-16">
          <EmptyState
            art="search"
            title="اختر خطتين على الأقل عشان نقارن"
            text="من صفحة التأمين اضغط «أضف للمقارنة» على خطتين إلى 4 خطط من نفس النوع."
            action={<Link href="/insurance" className="btn-primary inline-flex no-underline">وش تبي تأمّن؟</Link>}
          />
        </div>
      </div>
    );
  }

  const remove = (id: number) => {
    toggleInsurance(id, false);
    const next = ids.filter((v) => v !== id);
    setLocation(next.length >= 2 ? `/insurance/compare?ids=${next.join(",")}` : "/insurance");
  };

  return (
    <div className="rp-compare rp-finance">
      <PageBand art={<BandArt illus="compare" />}
        title="مقارنة خطط التأمين"
        updated={plans.length ? formatDate(plans.map((p) => p.updatedAt).sort().at(-1)) : undefined}
        dek="كل معلومة في سطر. نعلّم «الأفضل» بس في الأرقام اللي تنقارن، وإذا ما فيه تعادل."
        crumbs={[{ label: "التأمين", href: "/insurance" }, { label: "المقارنة" }]}
      />
      <div className="rp-container space-y-5 py-8">
        <IndicativeLine kind="insurance" />
        {!sameType && plans.length > 0 && (
          <NoticeBox>هذي الخطط من أنواع تأمين مختلفة، فما نقارن تكلفتها ببعض. اختر خططاً من نفس النوع عشان نعلّم الأقل تكلفة.</NoticeBox>
        )}
        {isLoading ? (
          <div className="h-[560px] animate-pulse rounded-[22px] bg-[var(--rp-surface-2)]" role="status" aria-label="جارٍ تحميل المقارنة" />
        ) : error || plans.length < 2 ? (
          <NoticeBox tone="error">ما قدرنا نحمّل المقارنة الحين. حدّث الصفحة أو ارجع للتأمين.</NoticeBox>
        ) : (
          <>
            <CompareVerdict
              rows={rows}
              names={plans.map((p) => `${p.providerNameAr} · ${p.nameAr}`)}
              hrefs={plans.map((p) => `/insurance/${p.slug}`)}
              primary={{ label: "كل خطط التأمين", href: `/insurance?type=${plans[0]!.type}`, testId: "link-verdict-insurance" }}
            />
            <div className="rp-compare-grid" data-testid="table-compare-insurance">
              <CompareTable
                headers={plans.map((p) => (
                  <div key={p.id} className="min-w-[190px]">
                    <div className="flex items-start justify-between gap-3">
                      <ProviderMark name={p.providerNameAr} color={p.brandColor} src={p.logoUrl} size={64} />
                      <button
                        type="button"
                        data-testid={`button-remove-insurance-${p.id}`}
                        onClick={() => remove(p.id)}
                        aria-label={`إزالة ${p.providerNameAr} ${p.nameAr} من المقارنة`}
                        className="grid h-11 w-11 place-items-center text-[var(--rp-ink-500)]"
                      >
                        <X className="h-4 w-4" aria-hidden />
                      </button>
                    </div>
                    <Link href={`/insurance/${p.slug}`} className="mt-3 block text-[17px] font-bold text-[var(--rp-ink-900)]">{p.providerNameAr}</Link>
                    <p className="mt-1 text-[13px] font-semibold text-[var(--rp-ink-700)]">{p.nameAr}{p.isShariaCompliant ? " · تكافلي" : ""}</p>
                    <p className="mt-0.5 text-[12.5px] text-[var(--rp-ink-500)]">{INSURANCE_TYPE_LABELS[p.type]}</p>
                    <InsurancePointsChip plan={p} className="mt-2" />
                    <div className="mt-3 flex flex-col gap-1">
                    {p.website ? (
                      <>
                        <a
                          href={p.website}
                          target="_blank"
                          rel="noreferrer"
                          data-testid={`link-visit-insurance-compare-${p.id}`}
                          onClick={() => trackProductVisit("insurance", p, "insurance_compare")}
                          className="ib-apply w-full no-underline"
                        >
                          اطلب عرض السعر <ExternalLink className="h-4 w-4" aria-hidden />
                        </a>
                        <p className="ib-note">على موقع <bdi>{p.providerNameAr}</bdi></p>
                      </>
                    ) : (
                      <p className="ib-nolink">رابط الشركة غير متاح عندنا الحين</p>
                    )}
                    </div>
                  </div>
                ))}
                rows={rows}
              />
            </div>
          </>
        )}
        {plans.length > 0 && (
          <div className="space-y-1" data-testid="list-insurance-compare-updated">
            {plans.map((p) => <TrustLine key={p.id} label={p.providerNameAr} updatedAt={p.updatedAt} />)}
          </div>
        )}
        <Link href={plans[0] ? `/insurance?type=${plans[0].type}` : "/insurance"} className="btn-outline inline-flex no-underline">أضف خطة ثانية</Link>
      </div>
    </div>
  );
}

function buildRows(plans: InsurancePlan[], sameType: boolean): CompareRow[] {
  if (!plans.length) return [];
  const estimates = plans.map((p) => estimatePremium(p, DEFAULT_INSURANCE_INPUTS));
  const type = plans[0]!.type;
  const rows: CompareRow[] = [
    { label: "التكلفة", values: [], section: true },
    {
      label: sameType ? `مثال: ${exampleProfileText(type)}` : "مثال على التكلفة",
      values: estimates.map((e, i) => (e == null ? "غير معلن" : `${formatSAR(e)} ${premiumUnit(plans[i]!.type)}`)),
      winner: sameType ? winnerIndex(estimates, "min") : null,
    },
    { label: "أساس التسعير", values: plans.map(premiumBasisText) },
    { label: "التحمّل", values: plans.map(deductibleText), winner: sameType ? winnerIndex(plans.map((p) => p.deductible), "min") : null },
    { label: "التغطية", values: [], section: true },
    { label: "حد التغطية", values: plans.map((p) => compactSAR(p.coverageLimit)), winner: sameType ? winnerIndex(plans.map((p) => p.coverageLimit), "max") : null },
  ];
  if (plans.some((p) => p.type === "medical")) {
    rows.push({
      label: "شبكة مقدمي الخدمة",
      values: plans.map((p) => (p.networkSize == null ? "غير معلن" : `${formatNumber(p.networkSize)} مقدم خدمة`)),
      winner: sameType ? winnerIndex(plans.map((p) => p.networkSize), "max") : null,
    });
  }
  rows.push(
    { label: "يغطي", values: plans.map((p) => <CellList key={p.id} items={p.coverageAr} tone="yes" />) },
    { label: "لا يغطي", values: plans.map((p) => <CellList key={p.id} items={p.exclusionsAr} tone="no" />) },
    { label: "لها وعليها", values: [], section: true },
    { label: "لها", values: plans.map((p) => <CellList key={p.id} items={p.prosAr} tone="yes" />) },
    { label: "عليها", values: plans.map((p) => <CellList key={p.id} items={p.consAr} tone="no" />) },
    { label: "عن الشركة", values: [], section: true },
    { label: "الشركة", values: plans.map((p) => p.providerNameAr) },
    { label: "تكافلي متوافق مع الشريعة", values: plans.map((p) => (p.isShariaCompliant == null ? "غير معلن" : <BooleanCell value={p.isShariaCompliant} />)) },
  );
  return rows;
}

/** Short list inside a compare cell: one line per item, check or minus, «غير معلن» when empty. */
function CellList({ items, tone }: { items: string[]; tone: "yes" | "no" }) {
  if (!items.length) return <>غير معلن</>;
  const Icon = tone === "yes" ? Check : Minus;
  return (
    <ul className="m-0 grid list-none gap-1.5 p-0 text-[14px] leading-6">
      {items.map((item, i) => (
        <li key={`${i}-${item}`} className="flex items-start gap-1.5">
          <Icon className={`mt-1 h-4 w-4 shrink-0 ${tone === "yes" ? "text-[var(--rp-green-700)]" : "text-[var(--rp-amber-700)]"}`} aria-hidden />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}
