import { useMemo } from "react";
import { getGetInsurancePlanQueryKey, useGetInsurancePlan, useListInsurancePlans } from "@workspace/api-client-react";
import { Link, useRoute } from "wouter";
import { ChevronLeft } from "lucide-react";
import { NoticeBox, SectionHeading } from "@/components/rp/primitives";
import { PageBand } from "@/components/rp/shell";
import { FaqBlock, MethodologyBlock, ReviewLayout, TemplateSection } from "@/components/rp/template";
import {
  IndicativeLine,
  ProviderMark,
  compactSAR,
  deductibleText,
  exampleProfileText,
  premiumBasisText,
  premiumUnit,
} from "@/components/rp/finance-ui";
import { InsuranceBox, InsuranceCoverLists, type InsuranceReason } from "@/components/rp/insurance-box";
import { useCompare } from "@/hooks/use-compare";
import { DEFAULT_INSURANCE_INPUTS, estimatePremium, uniqueLeaderId } from "@/lib/finance-estimates";
import { formatDate, formatNumber, formatSAR } from "@/lib/format";
import { INSURANCE_TYPE_LABELS } from "@/lib/labels";
import "@/components/rp/reviews.css";
import "@/components/rp/finance.css";
import { isNotFoundError, usePageMeta } from "@/lib/page-meta";

const TOC = [
  { id: "summary", label: "الخلاصة" },
  { id: "cover", label: "يغطي ولا يغطي" },
  { id: "costs", label: "التكلفة والتحمّل" },
  { id: "pros-cons", label: "لها وعليها" },
  { id: "similar", label: "خطط شبهها" },
];

/** «خطتين», «5 خطط», «12 خطة» — Arabic counting for plans. */
const plansText = (n: number): string => (n === 2 ? "خطتين" : n >= 3 && n <= 10 ? `${n} خطط` : `${n} خطة`);

export default function InsuranceDetail() {
  const [, params] = useRoute("/insurance/:slug");
  const slug = params?.slug || "";
  const { data: plan, isLoading, error, refetch } = useGetInsurancePlan(slug, {
    query: { enabled: !!slug, queryKey: getGetInsurancePlanQueryKey(slug) },
  });
  const { data: all } = useListInsurancePlans({ limit: 100 });
  usePageMeta({
    title: plan ? `${plan.nameAr} من ${plan.providerNameAr}` : null,
    description: plan?.summaryAr || null,
    noindex: isNotFoundError(error),
  });
  const { insuranceIds, toggleInsurance } = useCompare();

  // Same type, same reference profile: the plan's place in the list is measured, never asserted.
  const sameType = useMemo(() => {
    if (!plan || !all) return [];
    const list = all.filter((p) => p.type === plan.type);
    // The list may be stale or paged; the plan on this page is always the fresh copy.
    return [plan, ...list.filter((p) => p.id !== plan.id)].map((p) => ({ plan: p, id: p.id, estimate: estimatePremium(p, DEFAULT_INSURANCE_INPUTS) }));
  }, [plan, all]);
  const similar = useMemo(
    () => sameType.filter((r) => r.id !== plan?.id).sort((a, b) => (a.estimate ?? Infinity) - (b.estimate ?? Infinity)).slice(0, 3),
    [sameType, plan],
  );

  if (isLoading) {
    return (
      <div className="rp-review">
        <PageBand title="تفاصيل الخطة" crumbs={[{ label: "التأمين", href: "/insurance" }]} />
        <div className="rp-container space-y-4 py-12" role="status" aria-label="جارٍ تحميل الخطة">
          <div className="h-10 w-2/3 animate-pulse rounded-[14px] bg-[var(--rp-surface-2)]" />
          <div className="h-80 max-w-[640px] animate-pulse rounded-[22px] bg-[var(--rp-surface-2)]" />
        </div>
      </div>
    );
  }
  if (error || !plan) {
    return (
      <div className="rp-review">
        <PageBand title="الخطة غير متاحة" crumbs={[{ label: "التأمين", href: "/insurance" }]} />
        <div className="rp-container py-20">
          <NoticeBox tone="error">ما لقينا خطة التأمين هذي. يمكن انحذفت أو تغيّر رابطها.</NoticeBox>
          <div className="mt-4 flex flex-wrap gap-3">
            {!isNotFoundError(error) && <button type="button" className="btn-outline" onClick={() => void refetch()}>جرّب مرة ثانية</button>}
            <Link href="/insurance" className="btn-primary inline-flex no-underline">ارجع للتأمين</Link>
          </div>
        </div>
      </div>
    );
  }

  const example = estimatePremium(plan, DEFAULT_INSURANCE_INPUTS);
  const compared = insuranceIds.includes(plan.id);
  const typeHref = `/insurance?type=${plan.type}`;
  const typeLabel = INSURANCE_TYPE_LABELS[plan.type];
  const profile = exampleProfileText(plan.type);
  const priced = sameType.filter((r) => r.estimate != null);
  const lowestDeductibleId = uniqueLeaderId(sameType, (r) => r.plan.deductible, "min");
  const widestCoverId = uniqueLeaderId(sameType, (r) => r.plan.coverageLimit, "max");
  const cheaper = example == null ? 0 : priced.filter((r) => (r.estimate as number) < example).length;
  const sameCost = example == null ? 0 : priced.filter((r) => r.id !== plan.id && r.estimate === example).length;

  // «وين تقف؟» — each line is a measured fact about this plan against the other plans of its type.
  const reasons: InsuranceReason[] = [];
  if (example != null && priced.length > 1) {
    reasons.push({
      text:
        cheaper === 0 && sameCost === 0
          ? <>الأقل تكلفة تقديرية بين <b>{plansText(priced.length)}</b> من {typeLabel} عندنا، لـ{profile}.</>
          : <>ترتيبها <b>{cheaper + 1}</b> من {priced.length} بالتكلفة التقديرية{sameCost > 0 ? ` (بالتساوي مع ${sameCost})` : ""}، لـ{profile}.</>,
      tone: cheaper === 0 ? "good" : "note",
    });
  }
  if (plan.id === lowestDeductibleId && plan.deductible != null) reasons.push({ text: <>تحمّلها <b>{formatSAR(plan.deductible)}</b>، الأقل بين خطط {typeLabel} عندنا.</> });
  if (plan.id === widestCoverId && plan.coverageLimit != null) reasons.push({ text: <>حد تغطيتها <b>{compactSAR(plan.coverageLimit)}</b>، الأعلى بين خطط {typeLabel} عندنا.</> });
  // The first exclusion is a fact row in the box; the full list is the next section.
  if (plan.exclusionsAr.length > 1) reasons.push({ tone: "note", text: <>فيه {plan.exclusionsAr.length === 2 ? "استثناءين" : `${plan.exclusionsAr.length} استثناءات`}، كلها تحت «يغطي ولا يغطي». راجع الوثيقة قبل تشتري.</> });

  const badge = cheaper === 0 && sameCost === 0 && example != null && priced.length > 1
    ? "الأقل تكلفة للمثال"
    : plan.id === lowestDeductibleId
      ? "الأقل تحمّلاً في القائمة"
      : plan.id === widestCoverId
        ? "الأعلى حد تغطية في القائمة"
        : undefined;
  const toc = TOC.filter((t) => (t.id !== "pros-cons" || plan.prosAr.length || plan.consAr.length) && (t.id !== "cover" || plan.coverageAr.length || plan.exclusionsAr.length));

  return (
    <div className="rp-review rp-finance">
      <PageBand
        tone="band"
        updated={formatDate(plan.updatedAt)}
        title={plan.nameAr}
        dek={plan.summaryAr}
        crumbs={[
          { label: "التأمين", href: "/insurance" },
          { label: typeLabel, href: typeHref },
          { label: plan.nameAr },
        ]}
      />
      <div className="rp-container rp-review-content">
        <ReviewLayout toc={toc}>
          <div id="summary" className="ib-winner scroll-mt-24" data-testid="answer-insurance-verdict">
            <InsuranceBox
              plan={plan}
              variant="page"
              featured
              headingLevel={2}
              testIdPrefix="insurance-page"
              estimate={example}
              estimateLabel="مثال على التكلفة"
              badge={badge}
              reasons={reasons}
              reasonsTitle={priced.length > 1 ? "وين تقف بين الخطط؟" : "قبل تشتري"}
              money={example == null ? undefined : { label: `مثال تقديري ${premiumUnit(plan.type)}`, sub: profile, value: formatSAR(example) }}
              peers={sameType.map((r) => r.plan)}
              isCompared={compared}
              onCompareToggle={toggleInsurance}
              estimateHref={typeHref}
            />
          </div>

          {(plan.coverageAr.length > 0 || plan.exclusionsAr.length > 0) && (
            <TemplateSection id="cover" title="يغطي ولا يغطي">
              <InsuranceCoverLists plan={plan} show="cover" headingLevel={3} />
            </TemplateSection>
          )}

          <TemplateSection id="costs" title="التكلفة والتحمّل">
            <dl className="rp-review-facts">
              <div><dt>{example == null ? "التكلفة" : `مثال: ${profile}`}</dt><dd>{example == null ? "غير معلن" : `${formatSAR(example)} ${premiumUnit(plan.type)}`}</dd></div>
              <div><dt>أساس التسعير</dt><dd>{premiumBasisText(plan)}</dd></div>
              <div><dt>التحمّل</dt><dd>{deductibleText(plan)}</dd></div>
              <div><dt>حد التغطية</dt><dd>{compactSAR(plan.coverageLimit)}</dd></div>
              {plan.type === "medical" && <div><dt>شبكة مقدمي الخدمة</dt><dd>{plan.networkSize == null ? "غير معلن" : `${formatNumber(plan.networkSize)} مقدم خدمة`}</dd></div>}
              <div><dt>تكافلي متوافق مع الشريعة</dt><dd>{plan.isShariaCompliant == null ? "غير معلن" : plan.isShariaCompliant ? "نعم" : "لا"}</dd></div>
            </dl>
            <p className="mt-3 text-[14px]">
              <Link href={typeHref} className="font-semibold text-[var(--rp-green-700)]">احسب تكلفتك بإجاباتك أنت ←</Link>
            </p>
            <div className="mt-4"><IndicativeLine kind="insurance" /></div>
          </TemplateSection>

          {(plan.prosAr.length > 0 || plan.consAr.length > 0) && (
            <TemplateSection id="pros-cons" title="لها وعليها">
              <InsuranceCoverLists plan={plan} show="proscons" headingLevel={3} />
            </TemplateSection>
          )}

          <section id="similar" className="scroll-mt-24">
            <SectionHeading title={`خطط ${typeLabel} ثانية`} href={typeHref} linkLabel="قارن الكل" />
            <div className="rp-similar mt-5">
              {similar.length ? similar.map(({ plan: p, estimate }) => (
                <Link key={p.id} href={`/insurance/${p.slug}`} data-testid={`link-similar-insurance-${p.id}`}>
                  <ProviderMark name={p.providerNameAr} color={p.brandColor} src={p.logoUrl} size={64} />
                  <div className="min-w-0">
                    <strong>{p.providerNameAr} · {p.nameAr}</strong>
                    <span>
                      {estimate == null ? premiumBasisText(p) : `مثال: ${formatSAR(estimate)} ${premiumUnit(p.type)}`}
                      {` · التحمّل ${deductibleText(p)}`}
                    </span>
                  </div>
                </Link>
              )) : <p>ما عندنا خطط ثانية من هذا النوع الحين.</p>}
            </div>
          </section>

          <MethodologyBlock
            href="/how-we-compare#finance-estimates"
            points={[
              { title: "تقدير لا عرض سعر", text: "نقدّر التكلفة من السعر الأساسي المسجّل وإجاباتك وفق معادلة منشورة. السعر النهائي تحدده الشركة." },
              { title: "اقرأ الوثيقة", text: "حدود التغطية والاستثناءات هنا مختصرة. الوثيقة الرسمية لدى الشركة هي المرجع." },
            ]}
          />
          <FaqBlock
            jsonLd
            items={[
              { q: "كم تكلفة هذه الخطة؟", a: example == null ? "غير معلن" : `تقديرياً ${formatSAR(example)} ${premiumUnit(plan.type)} لـ${profile}. تختلف حسب بياناتك.` },
              { q: "كم التحمّل؟", a: deductibleText(plan) },
              { q: "ما حد التغطية؟", a: compactSAR(plan.coverageLimit) },
            ]}
          />
          <nav className="flex flex-wrap gap-x-6 gap-y-2 border-t border-[var(--rp-line)] pt-6 text-[15px] font-semibold">
            <Link href={typeHref}>كل خطط {typeLabel} <ChevronLeft className="inline h-4 w-4" aria-hidden /></Link>
            {insuranceIds.length >= 2 && (
              <Link href={`/insurance/compare?ids=${insuranceIds.join(",")}`} data-testid="link-view-insurance-compare">شوف المقارنة ({insuranceIds.length}) <ChevronLeft className="inline h-4 w-4" aria-hidden /></Link>
            )}
          </nav>
        </ReviewLayout>
      </div>
    </div>
  );
}
