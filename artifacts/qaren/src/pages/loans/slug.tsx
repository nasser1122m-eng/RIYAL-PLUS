import { useMemo, useState } from "react";
import { getGetLoanProductQueryKey, useGetLoanProduct, useListBanks, useListLoanProducts, type Bank, type LoanProduct } from "@workspace/api-client-react";
import { Link, useRoute } from "wouter";
import { Check, ChevronLeft, ExternalLink } from "lucide-react";
import { NoticeBox, SectionHeading } from "@/components/rp/primitives";
import { PageBand } from "@/components/rp/shell";
import { FaqBlock, MethodologyBlock, ProsCons, ReviewLayout, TemplateSection, VerdictBox } from "@/components/rp/template";
import {
  AmountField,
  IndicativeLine,
  LOAN_TYPE_DEFAULTS,
  ProviderMark,
  adminFeeRuleText,
  aprRangeText,
  compactSAR,
  orUnpublished,
  percent,
  sarWhole,
  termRangeText,
} from "@/components/rp/finance-ui";
import { termText } from "@/components/rp/loan-box";
import { useCompare } from "@/hooks/use-compare";
import { UNPUBLISHED, loanQuote, type LoanQuote } from "@/lib/finance-estimates";
import { formatDate, formatSAR } from "@/lib/format";
import { LOAN_TYPE_LABELS } from "@/lib/labels";
import { loanLogoUrl } from "@/lib/loan-brand";
import "@/components/rp/reviews.css";
import "@/components/rp/finance.css";
import "@/components/rp/loan-box.css";
import { isNotFoundError, usePageMeta } from "@/lib/page-meta";
import { LoanPointsChip } from "@/components/rp/points";
import { trackProductVisit } from "@/lib/apply-link";

const TOC = [
  { id: "summary", label: "الخلاصة" },
  { id: "costs", label: "كم يكلفك؟" },
  { id: "eligibility", label: "الأهلية والشروط" },
  { id: "pros-cons", label: "له وعليه" },
  { id: "similar", label: "منتجات مشابهة" },
];

export default function LoanDetail() {
  const [, params] = useRoute("/loans/:slug");
  const slug = params?.slug || "";
  const { data: product, isLoading, error, refetch } = useGetLoanProduct(slug, {
    query: { enabled: !!slug, queryKey: getGetLoanProductQueryKey(slug) },
  });
  const { data: all } = useListLoanProducts({ limit: 100 });
  const { data: banks } = useListBanks();
  usePageMeta({
    title: product ? `${product.nameAr} من ${product.providerNameAr}` : null,
    description: product?.summaryAr || null,
    noindex: isNotFoundError(error),
  });
  const { loanIds, toggleLoan } = useCompare();
  const similar = useMemo(() => (product && all ? all.filter((p) => p.type === product.type && p.id !== product.id).slice(0, 3) : []), [product, all]);

  if (isLoading) {
    return (
      <div className="rp-review">
        <PageBand title="تفاصيل التمويل" crumbs={[{ label: "التمويل", href: "/loans" }]} />
        <div className="rp-container space-y-4 py-12" role="status" aria-label="جارٍ تحميل المنتج">
          <div className="h-10 w-2/3 animate-pulse bg-[var(--rp-surface-2)]" />
          <div className="h-64 animate-pulse bg-[var(--rp-surface-2)]" />
        </div>
      </div>
    );
  }
  if (error || !product) {
    return (
      <div className="rp-review">
        <PageBand title="المنتج غير متاح" crumbs={[{ label: "التمويل", href: "/loans" }]} />
        <div className="rp-container py-20">
          <NoticeBox tone="error">لم نتمكن من العثور على منتج التمويل هذا.</NoticeBox>
          <button type="button" className="btn-outline mt-4" onClick={() => void refetch()}>إعادة المحاولة</button>
          <Link href="/loans" className="btn-primary mt-4 inline-flex no-underline">العودة إلى التمويل</Link>
        </div>
      </div>
    );
  }

  return <LoanDetailBody product={product} banks={banks} similar={similar} compared={loanIds.includes(product.id)} comparedCount={loanIds.length} comparedIds={loanIds} toggleLoan={toggleLoan} />;
}

function LoanDetailBody({
  product,
  banks,
  similar,
  compared,
  comparedCount,
  comparedIds,
  toggleLoan,
}: {
  product: LoanProduct;
  banks: Bank[] | undefined;
  similar: LoanProduct[];
  compared: boolean;
  comparedCount: number;
  comparedIds: number[];
  toggleLoan: (id: number, checked: boolean) => void;
}) {
  const d = LOAN_TYPE_DEFAULTS[product.type];
  // Calculator bounds: the type's slider range, narrowed to what this product actually offers.
  const amountMin = Math.max(d.amountMin, product.minAmount ?? d.amountMin);
  const amountMax = Math.max(amountMin, Math.min(d.amountMax, product.maxAmount ?? d.amountMax));
  const termMin = Math.max(d.termMin, product.minTermMonths ?? d.termMin);
  const termMax = Math.max(termMin, Math.min(d.termMax, product.maxTermMonths ?? d.termMax));
  const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
  const [amount, setAmount] = useState(() => clamp(d.amount, amountMin, amountMax));
  const [term, setTerm] = useState(() => clamp(d.term, termMin, termMax));
  // Salary is not asked here, so the quote is about cost only; eligibility lives in the box on the list page.
  const quote: LoanQuote = loanQuote(product, { amount, termMonths: term, salary: Number.MAX_SAFE_INTEGER, salaryTransfer: true });
  const financeCost = quote.total == null ? null : Math.max(0, quote.total - amount);
  const typeHref = `/loans?type=${product.type}`;
  const logo = loanLogoUrl(product, banks);

  return (
    <div className="rp-review rp-finance">
      <PageBand
        tone="band"
        updated={formatDate(product.updatedAt)}
        title={product.nameAr}
        dek={product.summaryAr}
        crumbs={[
          { label: "التمويل", href: "/loans" },
          { label: LOAN_TYPE_LABELS[product.type], href: typeHref },
          { label: product.nameAr },
        ]}
      />
      <div className="rp-container rp-review-content">
        <ReviewLayout toc={TOC.filter((t) => t.id !== "pros-cons" || product.prosAr.length || product.consAr.length)}>
          <div id="summary" data-testid="answer-loan-verdict">
            <VerdictBox
              heading={product.nameAr}
              sub={<><span>{product.providerNameAr}</span> <LoanPointsChip product={product} amount={amount} size="md" /></>}
              media={<ProviderMark name={product.providerNameAr} color={product.brandColor} src={logo} size={120} />}
              facts={[
                { label: "القسط الشهري", value: orUnpublished(quote.monthly), sub: quote.monthly != null ? `لمبلغ ${compactSAR(amount)} على ${termText(term)}` : undefined },
                { label: "الكلفة الإجمالية", value: orUnpublished(quote.total) },
                { label: "النسبة السنوية", value: aprRangeText(product) },
                { label: "الرسوم الإدارية", value: quote.adminFee == null ? UNPUBLISHED : quote.adminFee === 0 ? "بدون رسوم" : sarWhole(quote.adminFee), sub: quote.adminFee != null && quote.adminFee > 0 ? adminFeeRuleText(product) : undefined },
                { label: "الحد الأدنى للراتب", value: orUnpublished(product.minSalary) },
                { label: "تحويل الراتب", value: product.salaryTransferRequired ? "مطلوب" : "غير مطلوب" },
              ]}
              actions={
                <>
                  {product.website && (
                    <a href={product.website} target="_blank" rel="noreferrer" className="btn-primary" data-testid="link-visit-lender" onClick={() => trackProductVisit("loan", product, "loan_page")}>
                      اطلب التمويل <ExternalLink size={16} aria-hidden />
                    </a>
                  )}
                  <a href="#costs" className="btn-outline" data-testid="link-loan-calculate">احسب كلفتك</a>
                  <button type="button" className="btn-outline" data-testid={`button-compare-loan-${product.id}`} onClick={() => toggleLoan(product.id, !compared)}>
                    {compared ? "إزالة من المقارنة" : "أضف للمقارنة"}
                  </button>
                </>
              }
            >
              <p>{product.summaryAr}</p>
              {product.website && <p className="text-[13px] text-[var(--rp-ink-500)]">الطلب على موقع {product.providerNameAr}. نحن نقارن ولا نبيع.</p>}
            </VerdictBox>
          </div>

          <TemplateSection id="costs" title="كم يكلفك؟" description="حرّك المبلغ والمدة، والأرقام تتحدث فوراً بأقل نسبة معلنة.">
            <div className="rp-estimate-fields">
              <AmountField label="مبلغ التمويل" testId="input-loan-amount" value={amount} min={amountMin} max={amountMax} step={d.amountStep} onChange={setAmount} hint={product.maxAmount != null ? `هذا المنتج حتى ${compactSAR(product.maxAmount)}` : undefined} />
              <AmountField label="مدة السداد" testId="input-loan-term" unit="شهراً" value={term} min={termMin} max={termMax} step={d.termStep} onChange={setTerm} hint={term >= 12 ? termText(term) : undefined} />
            </div>
            <dl className="rp-review-facts" data-testid="loan-example">
              <div><dt>القسط الشهري</dt><dd>{orUnpublished(quote.monthly)}{quote.apr != null ? ` · بنسبة ${percent(quote.apr)}` : ""}</dd></div>
              <div><dt>الرسوم الإدارية</dt><dd>{orUnpublished(quote.adminFee)}</dd></div>
              <div><dt>الكلفة الإجمالية</dt><dd>{orUnpublished(quote.total)}</dd></div>
              <div><dt>أرباح ورسوم فوق مبلغك</dt><dd>{financeCost == null ? "غير معلن" : sarWhole(financeCost)}</dd></div>
            </dl>
            {quote.total != null && (
              <div className="lb-money mt-4">
                <span className="lb-money-l">الكلفة الإجمالية لمبلغك<small>{formatSAR(amount)} على {termText(term)} · أقساط + رسوم</small></span>
                <span className="lb-money-n">{sarWhole(quote.total)}</span>
              </div>
            )}
            <div className="mt-4"><IndicativeLine kind="loans" /></div>
            <p className="mt-3 text-[14px]">
              <Link href={typeHref} className="font-semibold text-[var(--rp-green-700)]">قارنه مع باقي {LOAN_TYPE_LABELS[product.type]} براتبك ومدخلاتك ←</Link>
            </p>
          </TemplateSection>

          <TemplateSection id="eligibility" title="الأهلية والشروط">
            <dl className="rp-review-facts">
              <div><dt>الحد الأدنى للراتب</dt><dd>{orUnpublished(product.minSalary)}</dd></div>
              <div><dt>المبلغ</dt><dd>{product.maxAmount == null ? "غير معلن" : `${product.minAmount != null ? `من ${compactSAR(product.minAmount)} ` : ""}حتى ${compactSAR(product.maxAmount)}`}</dd></div>
              <div><dt>مدة السداد</dt><dd>{termRangeText(product)}</dd></div>
              <div><dt>تحويل الراتب</dt><dd>{product.salaryTransferRequired ? "مطلوب" : "غير مطلوب"}</dd></div>
              <div><dt>أقصى نسبة استقطاع من الراتب</dt><dd>{product.maxDsrPercent == null ? "غير معلن" : percent(product.maxDsrPercent)}</dd></div>
              <div><dt>متوافق مع الشريعة</dt><dd>{product.isShariaCompliant == null ? "غير معلن" : product.isShariaCompliant ? "نعم" : "لا"}</dd></div>
            </dl>
            {product.featuresAr.length > 0 && (
              <ul className="mt-5 space-y-2">{product.featuresAr.map((f) => <li key={f} className="flex gap-2"><Check className="mt-1 h-4 w-4 shrink-0 text-[var(--rp-green-700)]" aria-hidden /><span>{f}</span></li>)}</ul>
            )}
          </TemplateSection>

          {(product.prosAr.length > 0 || product.consAr.length > 0) && (
            <TemplateSection id="pros-cons" title="له وعليه"><ProsCons pros={product.prosAr} cons={product.consAr} /></TemplateSection>
          )}

          <section id="similar" className="scroll-mt-24">
            <SectionHeading title={`${LOAN_TYPE_LABELS[product.type]} من جهات أخرى`} href={typeHref} linkLabel="قارن الكل" />
            <div className="rp-similar mt-5">
              {similar.length ? similar.map((p) => (
                <Link key={p.id} href={`/loans/${p.slug}`} data-testid={`link-similar-loan-${p.id}`}>
                  <ProviderMark name={p.providerNameAr} color={p.brandColor} src={loanLogoUrl(p, banks)} size={64} />
                  <div className="min-w-0"><strong>{p.nameAr}</strong><span>{p.providerNameAr} · النسبة السنوية {aprRangeText(p)}</span></div>
                </Link>
              )) : <p>ما فيه منتجات أخرى من هذا النوع حالياً.</p>}
            </div>
          </section>

          <MethodologyBlock
            href="/how-we-compare#finance-estimates"
            points={[
              { title: "كيف نحسب القسط", text: "بطريقة السداد المتناقص المعتادة وبأقل نسبة سنوية معلنة. نسبتك الفعلية قد تكون أعلى حسب ملفك الائتماني." },
              { title: "قبل التوقيع", text: "اطلب جدول السداد ونسبة التكلفة الفعلية والرسوم كاملة من الجهة." },
            ]}
          />
          <FaqBlock
            jsonLd
            items={[
              { q: "كم القسط الشهري؟", a: quote.monthly == null ? "غير معلن" : `تقديرياً ${sarWhole(quote.monthly)} لمبلغ ${formatSAR(amount)} على ${termText(term)} بأقل نسبة معلنة.` },
              { q: "ما الحد الأدنى للراتب؟", a: orUnpublished(product.minSalary) },
              { q: "هل يشترط تحويل الراتب؟", a: product.salaryTransferRequired ? "نعم، يشترط تحويل الراتب." : "لا يشترط تحويل الراتب." },
            ]}
          />
          <nav className="flex flex-wrap gap-x-6 gap-y-2 border-t border-[var(--rp-line)] pt-6 text-[15px] font-semibold">
            <Link href={typeHref}>كل منتجات {LOAN_TYPE_LABELS[product.type]} <ChevronLeft className="inline h-4 w-4" aria-hidden /></Link>
            {comparedCount >= 2 && (
              <Link href={`/loans/compare?ids=${comparedIds.join(",")}`} data-testid="link-view-loan-compare">عرض المقارنة ({comparedCount}) <ChevronLeft className="inline h-4 w-4" aria-hidden /></Link>
            )}
          </nav>
        </ReviewLayout>
      </div>
    </div>
  );
}
