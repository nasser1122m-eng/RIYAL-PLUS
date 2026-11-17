import { useState, type CSSProperties, type ReactNode } from "react";
import type { InsurancePlan, LoanProduct } from "@workspace/api-client-react";
import { ExternalLink, X } from "lucide-react";
import { Link } from "wouter";
import { ToolSlider } from "./tool-slider";
import { ComparisonCells } from "./listing";
import { PickLabel, StatusChip } from "./primitives";
import { FaqBlock, HowWePicked, MethodologyBlock, RelatedGuides } from "./template";
import { formatNumber, formatSAR } from "@/lib/format";
import { AGE_BAND_LABELS, DEFAULT_INSURANCE_INPUTS, REGION_LABELS, TYPICAL_LOAN_AMOUNT, UNPUBLISHED, leaderBy, type LoanQuote } from "@/lib/finance-estimates";
import { INSURANCE_TYPE_LABELS, LOAN_TYPE_LABELS } from "@/lib/labels";
import { InsurancePointsChip, LoanPointsChip } from "./points";
import { trackProductVisit } from "@/lib/apply-link";
import "./finance.css";

/* ------------------------------------------------------------------ */
/* Formatting                                                          */
/* ------------------------------------------------------------------ */

/** Riyal amounts on these pages are estimates, so whole riyals read more honestly than halalas. */
export const sarWhole = (n: number): string => formatSAR(Math.round(n));

export const orUnpublished = (value: number | null | undefined, format: (n: number) => string = sarWhole): string =>
  value == null ? UNPUBLISHED : format(value);

/** Large riyal amounts in words a visitor reads at a glance: «10 ملايين ريال». */
export function compactSAR(n: number | null | undefined): string {
  if (n == null) return UNPUBLISHED;
  if (n >= 1_000_000) {
    const m = n / 1_000_000;
    const text = formatNumber(Math.round(m * 10) / 10);
    return `${text} ${m >= 3 && m <= 10 && Number.isInteger(m) ? "ملايين" : "مليون"} ريال`;
  }
  return formatSAR(n);
}

/** Percent wrapped in a left-to-right isolate so «4.9%» never flips to «%4.9» inside Arabic text. */
export const percent = (n: number): string => `\u2066${formatNumber(n)}%\u2069`;

export function deductibleText(plan: Pick<InsurancePlan, "deductible" | "type">): string {
  if (plan.deductible == null) return UNPUBLISHED;
  if (plan.deductible === 0) return "بدون تحمّل";
  return `${formatSAR(plan.deductible)}${plan.type === "medical" ? " للزيارة" : ""}`;
}

export const premiumUnit = (type: InsurancePlan["type"]): string => (type === "travel" ? "للرحلة" : "سنوياً");

/** How the plan's price is built, in one sentence, from the stored inputs only. */
export function premiumBasisText(plan: InsurancePlan): string {
  const base = plan.basePremium;
  switch (plan.type) {
    case "motor_comprehensive":
      return plan.ratePercent == null ? UNPUBLISHED : `${percent(plan.ratePercent)} من قيمة المركبة سنوياً${base != null ? `، بحد أدنى ${formatSAR(base)}` : ""}`;
    case "home":
      return plan.ratePercent == null ? UNPUBLISHED : `${percent(plan.ratePercent)} من قيمة العقار سنوياً${base != null ? `، بحد أدنى ${formatSAR(base)}` : ""}`;
    case "motor_tpl":
      return base == null ? UNPUBLISHED : `من ${formatSAR(base)} سنوياً لسائق عمره 30 فأكثر`;
    case "medical":
      return base == null ? UNPUBLISHED : `من ${formatSAR(base)} سنوياً لفرد عمره 18–30`;
    case "travel":
      return base == null ? UNPUBLISHED : `من ${formatSAR(base)} لأسبوع في أوروبا`;
  }
}

export const aprRangeText = (p: Pick<LoanProduct, "aprMin" | "aprMax">): string =>
  p.aprMin == null ? UNPUBLISHED : p.aprMax != null && p.aprMax !== p.aprMin ? `${percent(p.aprMin)} – ${percent(p.aprMax)}` : `${percent(p.aprMin)}`;

export const termRangeText = (p: Pick<LoanProduct, "minTermMonths" | "maxTermMonths">): string =>
  p.maxTermMonths == null ? UNPUBLISHED : `${p.minTermMonths ?? 1}–${p.maxTermMonths} شهراً`;

export const adminFeeRuleText = (p: Pick<LoanProduct, "adminFeePercent" | "adminFeeMax">): string =>
  p.adminFeePercent == null ? UNPUBLISHED : `${percent(p.adminFeePercent)}${p.adminFeeMax != null ? ` بحد أقصى ${formatSAR(p.adminFeeMax)}` : ""}`;

/* ------------------------------------------------------------------ */
/* Compare helpers                                                     */
/* ------------------------------------------------------------------ */

/** Index of the unique best column, or null on a tie or with fewer than two known values. */
export function winnerIndex(values: (number | null)[], direction: "min" | "max"): number | null {
  const known = values.map((v, i) => ({ v, i })).filter((x) => x.v != null);
  if (known.length < 2) return null;
  const lead = leaderBy(known, (x) => x.v, direction);
  return lead && lead.tied === 1 ? lead.item.i : null;
}

export function parseIds(search: string): number[] {
  return Array.from(
    new Set(
      (new URLSearchParams(search).get("ids") || "")
        .split(",")
        .map(Number)
        .filter((id) => Number.isInteger(id) && id > 0),
    ),
  ).slice(0, 4);
}

/* ------------------------------------------------------------------ */
/* Provider mark                                                       */
/* ------------------------------------------------------------------ */

/**
 * Provider identity. Shows an uploaded logo when there is one; otherwise the
 * provider's name on a white tile with its brand colour as a thin top edge —
 * a plain name label, never an imitation logo.
 */
export function ProviderMark({ name, color, src, size = 96 }: { name: string; color: string; src?: string | null; size?: number }) {
  const [failed, setFailed] = useState(false);
  return (
    <div
      className="rp-provider-mark"
      style={{ inlineSize: size, blockSize: Math.round(size * 0.75), ["--rp-provider" as string]: color } as CSSProperties}
    >
      {src && !failed ? (
        <img src={src} alt={`شعار ${name}`} onError={() => setFailed(true)} />
      ) : (
        <span className="rp-provider-mark-name" style={{ fontSize: Math.max(12, Math.round(size * 0.15)) }}>
          {name}
        </span>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Form controls                                                       */
/* ------------------------------------------------------------------ */

export function AmountField({
  label,
  value,
  onChange,
  min,
  max,
  step,
  unit = "ريال",
  hint,
  testId,
  action,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  step: number;
  unit?: string;
  hint?: string;
  testId?: string;
  /** An optional button beside the input, e.g. «الحد الأعلى». */
  action?: { label: string; onClick: () => void; testId?: string };
}) {
  const id = `field-${testId ?? label}`;
  const clamp = (n: number) => Math.min(max, Math.max(min, n));
  return (
    <div className="rp-field">
      <label htmlFor={id} className="rp-field-label">
        <span>{label}</span>
        <output htmlFor={id}>{formatNumber(value)} {unit}</output>
      </label>
      {action && <div className="rp-field-row"><button type="button" className="rp-field-action" onClick={action.onClick} data-testid={action.testId}>{action.label}</button></div>}
      <input
        id={id}
        type="number"
        inputMode="numeric"
        dir="ltr"
        min={min}
        max={max}
        step={step}
        value={Number.isFinite(value) ? value : ""}
        data-testid={testId}
        onChange={(e) => {
          const n = Number(e.target.value);
          if (Number.isFinite(n)) onChange(n);
        }}
        onBlur={(e) => onChange(clamp(Number(e.target.value) || min))}
      />
      <ToolSlider
        dir="ltr"
        min={min}
        max={max}
        step={step}
        value={[clamp(value)]}
        aria-label={label}
        onValueChange={(v) => onChange(v[0]!)}
      />
      {hint && <p className="rp-field-hint">{hint}</p>}
    </div>
  );
}

/** A labelled select in the estimate panel's field anatomy. */
export function SelectField<T extends string>({ label, value, options, onChange, testId, placeholder, hint }: {
  label: string; value: T | ""; options: { value: T; label: string }[]; onChange: (value: T | "") => void; testId: string; placeholder?: string; hint?: string;
}) {
  const id = `field-${testId}`;
  return (
    <div className="rp-field">
      <label htmlFor={id} className="rp-field-label"><span>{label}</span></label>
      <select id={id} className="rp-field-select" value={value} data-testid={testId} onChange={(e) => onChange(e.target.value as T | "")}>
        {placeholder && <option value="">{placeholder}</option>}
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      {hint && <p className="rp-field-hint">{hint}</p>}
    </div>
  );
}

/** A labelled free-text field (an employer name, say). */
export function TextField({ label, value, onChange, testId, placeholder, hint }: { label: string; value: string; onChange: (value: string) => void; testId: string; placeholder?: string; hint?: string }) {
  const id = `field-${testId}`;
  return (
    <div className="rp-field">
      <label htmlFor={id} className="rp-field-label"><span>{label}</span></label>
      <input id={id} type="text" className="rp-field-text" value={value} placeholder={placeholder} data-testid={testId} onChange={(e) => onChange(e.target.value)} />
      {hint && <p className="rp-field-hint">{hint}</p>}
    </div>
  );
}

/** Two or three choices that need a sentence each (the down-payment strategy). */
export function ChoiceCards<T extends string>({ legend, value, options, onChange, name }: {
  legend: string; value: T; options: { value: T; label: string; text: string }[]; onChange: (value: T) => void; name: string;
}) {
  return (
    <fieldset className="rp-field rp-field--wide">
      <legend className="rp-field-label"><span>{legend}</span></legend>
      <div className="rp-choices" role="radiogroup" aria-label={legend}>
        {options.map((o) => (
          <label key={o.value} className={`rp-choice${value === o.value ? " is-on" : ""}`}>
            <input type="radio" name={name} value={o.value} checked={value === o.value} data-testid={`radio-${name}-${o.value}`} onChange={() => onChange(o.value)} />
            <b>{o.label}</b>
            <span>{o.text}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function Segments<T extends string>({
  legend,
  value,
  options,
  onChange,
  name,
}: {
  legend: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  name: string;
}) {
  return (
    <fieldset className="rp-field">
      <div className="rp-segments" role="radiogroup" aria-label={legend}>
        <legend className="w-full">{legend}</legend>
        {options.map((o) => (
          <label key={o.value} className="rp-segment">
            <input
              type="radio"
              name={name}
              value={o.value}
              checked={value === o.value}
              data-testid={`radio-${name}-${o.value}`}
              onChange={() => onChange(o.value)}
            />
            <span>{o.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function EstimatePanel({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="rp-estimate" aria-label={title} data-testid="estimate-panel">
      <div className="rp-estimate-head">
        <h2>{title}</h2>
        {note && <p>{note}</p>}
      </div>
      <div className="rp-estimate-fields">{children}</div>
    </section>
  );
}

export function IndicativeLine({ kind }: { kind: "insurance" | "loans" }) {
  return (
    <p className="rp-indicative" data-testid="text-indicative">
      {kind === "insurance"
        ? "الأقساط هنا تقديرية للمقارنة وفق معادلة منشورة في «كيف نقارن؟»، والسعر النهائي يحدده المزوّد بعد التسعير. تأكد منه لدى شركة التأمين قبل الشراء."
        : "النسب والأقساط هنا تقديرية للمقارنة، والعرض النهائي يحدده الممول بعد دراسة طلبك. تأكد من التكلفة الفعلية لدى الجهة قبل التقديم."}
    </p>
  );
}

/* ------------------------------------------------------------------ */
/* Rows                                                                */
/* ------------------------------------------------------------------ */

function CompareToggle({ checked, onChange, testId }: { checked: boolean; onChange: (checked: boolean) => void; testId: string }) {
  return (
    <label
      className={`inline-flex h-9 cursor-pointer select-none items-center gap-2 rounded-full border px-3 text-[14px] font-semibold ${checked ? "border-[var(--rp-green-700)] bg-[var(--rp-green-50)] text-[var(--rp-green-700)]" : "border-[var(--rp-line-strong)] text-[var(--rp-ink-900)] hover:bg-[var(--rp-surface-2)]"}`}
    >
      <input type="checkbox" data-testid={testId} className="h-4 w-4 accent-[var(--rp-green-600)]" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {checked ? "مضافة للمقارنة" : "قارن"}
    </label>
  );
}

function VisitLink({ href, label, testId, onClick }: { href: string | null; label: string; testId: string; onClick?: () => void }) {
  return href ? (
    <a data-testid={testId} href={href} target="_blank" rel="noreferrer" onClick={onClick} className="rp-ct-link flex w-full items-center justify-center gap-1 no-underline">
      {label} <ExternalLink className="h-4 w-4" aria-hidden />
    </a>
  ) : (
    <p className="text-center text-[13px] font-semibold text-[var(--rp-ink-500)]">رابط الموقع غير متاح</p>
  );
}

export function InsuranceRow({
  plan,
  estimate,
  pick,
  isCompared,
  onCompareToggle,
}: {
  plan: InsurancePlan;
  estimate: number | null;
  pick?: string;
  isCompared: boolean;
  onCompareToggle: (id: number, checked: boolean) => void;
}) {
  const href = `/insurance/${plan.slug}`;
  return (
    <article data-testid={`insurance-row-${plan.id}`} className="rp-platform-row rp-card @container border border-[var(--rp-line)] bg-white p-4 md:p-6" data-layout="table">
      {pick && <div className="rp-row-pick"><PickLabel reason={pick} /></div>}
      <ComparisonCells
        media={<Link href={href} aria-label={plan.nameAr} className="block"><ProviderMark name={plan.providerNameAr} color={plan.brandColor} src={plan.logoUrl} size={96} /></Link>}
        title={<Link href={href} data-testid={`link-insurance-${plan.id}`} className="rp-ct-title">{plan.nameAr}</Link>}
        sub={<span className="inline-flex flex-wrap items-center gap-2">{plan.providerNameAr}{plan.isShariaCompliant && <StatusChip tone="green">تكافلي</StatusChip>}</span>}
        cells={[
          { label: "التكلفة التقديرية", value: estimate == null ? UNPUBLISHED : formatSAR(estimate), sub: estimate == null ? undefined : premiumUnit(plan.type), testId: `text-insurance-estimate-${plan.id}` },
          { label: "التحمّل", value: deductibleText(plan) },
          { label: "حد التغطية", value: compactSAR(plan.coverageLimit), sub: plan.networkSize != null ? `شبكة ${formatNumber(plan.networkSize)} مقدم خدمة` : undefined },
          { label: "أبرز تغطية", value: plan.coverageAr[0] ?? UNPUBLISHED, sub: [plan.coverageAr.length > 1 ? (plan.coverageAr.length === 2 ? "وتغطية أخرى في التفاصيل" : `و${formatNumber(plan.coverageAr.length - 1)} تغطيات أخرى في التفاصيل`) : null, plan.exclusionsAr[0] ? `لا يشمل: ${plan.exclusionsAr[0]}` : null].filter(Boolean).join(" · ") || undefined },
        ]}
        actions={
          <>
            <InsurancePointsChip plan={plan} premium={estimate} className="rp-ct-points" />
            <VisitLink href={plan.website} label="زيارة الشركة" testId={`link-visit-insurance-${plan.id}`} onClick={() => trackProductVisit("insurance", plan, "insurance_list")} />
            <Link href={href} data-testid={`link-insurance-details-${plan.id}`} className="btn-primary flex w-full items-center justify-center no-underline">التفاصيل</Link>
            <div className="rp-ct-toggles">
              <CompareToggle checked={isCompared} onChange={(c) => onCompareToggle(plan.id, c)} testId={`button-compare-insurance-${plan.id}`} />
            </div>
          </>
        }
      />
    </article>
  );
}

export function LoanRow({
  product,
  quote,
  amount,
  pick,
  isCompared,
  onCompareToggle,
}: {
  product: LoanProduct;
  quote: LoanQuote;
  /** The amount the person typed, so the points chip follows it. */
  amount?: number;
  pick?: string;
  isCompared: boolean;
  onCompareToggle: (id: number, checked: boolean) => void;
}) {
  const href = `/loans/${product.slug}`;
  return (
    <article
      data-testid={`loan-row-${product.id}`}
      data-eligible={quote.eligible ? "true" : "false"}
      className="rp-platform-row rp-card @container border border-[var(--rp-line)] bg-white p-4 md:p-6"
      data-layout="table"
    >
      {pick && <div className="rp-row-pick"><PickLabel reason={pick} /></div>}
      <ComparisonCells
        media={<Link href={href} aria-label={product.nameAr} className="block"><ProviderMark name={product.providerNameAr} color={product.brandColor} src={product.logoUrl} size={96} /></Link>}
        title={<Link href={href} data-testid={`link-loan-${product.id}`} className="rp-ct-title">{product.nameAr}</Link>}
        sub={<span className="inline-flex flex-wrap items-center gap-2">{product.providerNameAr}{product.isShariaCompliant && <StatusChip tone="green">متوافق مع الشريعة</StatusChip>}</span>}
        cells={[
          { label: "القسط الشهري", value: orUnpublished(quote.monthly), sub: quote.apr != null ? `النسبة السنوية من ${percent(quote.apr)}` : undefined, testId: `text-loan-monthly-${product.id}` },
          { label: "إجمالي السداد", value: orUnpublished(quote.total), sub: `رسوم إدارية: ${orUnpublished(quote.adminFee)}` },
          { label: "الشروط", value: `راتب من ${orUnpublished(product.minSalary)}`, sub: `حتى ${compactSAR(product.maxAmount)} · ${termRangeText(product)}` },
          {
            label: "الأهلية",
            testId: `text-loan-eligibility-${product.id}`,
            value: quote.eligible ? <span className="rp-eligibility-yes">مؤهل</span> : <span className="rp-eligibility-no">غير مؤهل</span>,
            sub: quote.eligible ? (product.salaryTransferRequired ? "يتطلب تحويل الراتب" : "بدون تحويل راتب") : quote.reasons.join("، "),
          },
        ]}
        actions={
          <>
            <LoanPointsChip product={product} amount={amount} className="rp-ct-points" />
            <VisitLink href={product.website} label="زيارة الجهة" testId={`link-visit-loan-${product.id}`} onClick={() => trackProductVisit("loan", product, "loans_list")} />
            <Link href={href} data-testid={`link-loan-details-${product.id}`} className="btn-primary flex w-full items-center justify-center no-underline">التفاصيل</Link>
            <div className="rp-ct-toggles">
              <CompareToggle checked={isCompared} onChange={(c) => onCompareToggle(product.id, c)} testId={`button-compare-loan-${product.id}`} />
            </div>
          </>
        }
      />
    </article>
  );
}

/* ------------------------------------------------------------------ */
/* Compare tray                                                        */
/* ------------------------------------------------------------------ */

export function FinanceCompareTray({
  section,
  items,
  onRemove,
  onClear,
}: {
  section: "insurance" | "loans";
  items: { id: number; name: string }[];
  onRemove: (id: number) => void;
  onClear: () => void;
}) {
  if (!items.length) return null;
  const noun = section === "insurance" ? (items.length === 1 ? "خطة" : "خطط") : items.length === 1 ? "منتج" : "منتجات";
  return (
    <div className="rp-finance-tray" data-testid={`tray-compare-${section}`}>
      <div className="rp-container flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-2 text-[15px] font-semibold">
          <span>اخترت {items.length} {noun}</span>
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              data-testid={`button-remove-${section}-${item.id}`}
              onClick={() => onRemove(item.id)}
              aria-label={`إزالة ${item.name} من المقارنة`}
              className="inline-flex min-h-9 items-center gap-1 rounded-full border border-[var(--rp-line)] px-3 text-[13px]"
            >
              <span className="max-w-[140px] truncate">{item.name}</span>
              <X className="h-4 w-4" aria-hidden />
            </button>
          ))}
        </div>
        <div className="flex items-center gap-3">
          <Link
            href={`/${section}/compare?ids=${items.map((i) => i.id).join(",")}`}
            data-testid={`link-compare-${section}`}
            aria-disabled={items.length < 2}
            className={`btn-primary no-underline ${items.length < 2 ? "pointer-events-none opacity-50" : ""}`}
          >
            {items.length < 2 ? "اختر عنصراً آخر" : "قارن الآن"}
          </Link>
          <button type="button" data-testid={`button-clear-${section}`} className="min-h-11 text-[14px] font-semibold" onClick={onClear}>
            مسح
          </button>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Hub guidance                                                        */
/* ------------------------------------------------------------------ */

export function FinanceHubGuide({ kind }: { kind: "insurance" | "loans" }) {
  const insurance = kind === "insurance";
  return (
    <>
      <HowWePicked
        intro={insurance ? "نحسب تكلفة تقديرية لكل خطة من سعرها الأساسي وإجاباتك، ثم نرتبها بالمعيار الذي تختاره." : "نحسب القسط الشهري وإجمالي السداد لكل منتج من النسبة السنوية المعلنة ومبلغك ومدتك، ونوضح سبب عدم الأهلية بدل إخفاء المنتج."}
        criteria={
          insurance
            ? [
                { title: "الأنسب لك", text: "أقل تكلفة تقديرية لإجاباتك؛ وعند التعادل نختار الأقل تحمّلاً ونذكر ذلك." },
                { title: "معادلة منشورة", text: "نشرح معادلة كل نوع في صفحة «كيف نقارن؟» حتى تعرف من أين جاء الرقم." },
                { title: "ما لا نعرفه", text: "إذا لم تُعلن الخطة رقماً نحتاجه نكتب «غير معلن» ولا نخمّن." },
              ]
            : [
                { title: "الأنسب لك", text: "أقل إجمالي سداد شاملاً الرسوم الإدارية بين المنتجات المؤهلة لمدخلاتك." },
                { title: "الأهلية", text: "نتحقق من الحد الأدنى للراتب والمبلغ والمدة وتحويل الراتب ونسبة الاستقطاع من الراتب." },
                { title: "النسبة المستخدمة", text: "نحسب بأقل نسبة سنوية معلنة؛ نسبتك الفعلية قد تكون أعلى حسب ملفك الائتماني." },
              ]
        }
      />
      <MethodologyBlock
        href="/how-we-compare#finance-estimates"
        points={[
          { title: "أرقام تقديرية", text: insurance ? "التسعير النهائي يعتمد على بيانات لا نطلبها هنا، مثل سجل المطالبات الكامل وطراز المركبة والحالة الصحية." : "العرض النهائي يعتمد على سجلك الائتماني والتزاماتك الحالية وسياسة الجهة." },
          { title: "«غير معلن»", text: "تعني أن المعلومة غير متاحة في السجل؛ لا تعني صفراً أو إعفاءً." },
          { title: "قبل اتخاذ القرار", text: insurance ? "اقرأ وثيقة التأمين واستثناءاتها لدى الشركة." : "اطلب جدول السداد ونسبة التكلفة الفعلية من الجهة قبل التوقيع." },
        ]}
      />
      <FaqBlock
        jsonLd
        items={
          insurance
            ? [
                { q: "هل السعر المعروض نهائي؟", a: "لا. هو تقدير للمقارنة من السعر الأساسي وإجاباتك. شركة التأمين تحدد السعر النهائي." },
                { q: "ما الفرق بين الشامل وضد الغير؟", a: "ضد الغير يغطي أضرار الآخرين فقط وهو الحد النظامي. الشامل يغطي مركبتك أيضاً." },
                { q: "ما التحمّل؟", a: "المبلغ الذي تدفعه أنت من كل مطالبة قبل أن تدفع الشركة الباقي. تحمّل أقل يعني قسطاً أعلى غالباً." },
              ]
            : [
                { q: "لماذا يظهر منتج «غير مؤهل»؟", a: "لأن مدخلاتك لا توافق أحد شروطه، مثل الحد الأدنى للراتب أو الحد الأقصى للمبلغ. نذكر السبب بجانبه." },
                { q: "ما النسبة السنوية؟", a: "معدل النسبة السنوي يعبّر عن تكلفة التمويل سنوياً. نحسب القسط بطريقة السداد المتناقص المعتادة." },
                { q: "هل تشمل التكلفة الرسوم الإدارية؟", a: "نعم، إجمالي السداد = مجموع الأقساط + الرسوم الإدارية المعلنة. التأمين والرسوم الأخرى غير مشمولة." },
              ]
        }
      />
      <RelatedGuides category={insurance ? "التأمين" : "التمويل"} />
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Finance calculator defaults                                         */
/* ------------------------------------------------------------------ */

/** Sensible starting points and slider ranges per finance type. */
export const LOAN_TYPE_DEFAULTS: Record<LoanProduct["type"], { amount: number; term: number; amountMin: number; amountMax: number; amountStep: number; termMin: number; termMax: number; termStep: number; question: string }> = {
  personal: { amount: TYPICAL_LOAN_AMOUNT.personal, term: 60, amountMin: 5_000, amountMax: 2_500_000, amountStep: 5_000, termMin: 6, termMax: 60, termStep: 6, question: "كم بيكلفني التمويل الشخصي؟" },
  auto: { amount: TYPICAL_LOAN_AMOUNT.auto, term: 60, amountMin: 20_000, amountMax: 600_000, amountStep: 5_000, termMin: 12, termMax: 60, termStep: 6, question: "أي تمويل سيارة أوفر لي؟" },
  home: { amount: TYPICAL_LOAN_AMOUNT.home, term: 240, amountMin: 100_000, amountMax: 7_000_000, amountStep: 50_000, termMin: 60, termMax: 300, termStep: 12, question: "أي تمويل عقاري أقل تكلفة؟" },
};

/** The reference profile behind the example price, in words. */
export function exampleProfileText(type: InsurancePlan["type"]): string {
  const d = DEFAULT_INSURANCE_INPUTS;
  switch (type) {
    case "motor_comprehensive":
      return `مركبة قيمتها ${formatSAR(d.carValue)}، سائق عمره ${d.driverAge}، ${d.claimFreeYears} سنوات بدون مطالبات`;
    case "motor_tpl":
      return `سائق عمره ${d.driverAge}، ${d.claimFreeYears} سنوات بدون مطالبات`;
    case "medical":
      return `فرد عمره ${AGE_BAND_LABELS[d.ageBand]} بدون تابعين`;
    case "travel":
      return `رحلة ${d.tripDays} يوماً إلى ${REGION_LABELS[d.region]}`;
    case "home":
      return `منزل ومحتويات بقيمة ${formatSAR(d.propertyValue)}`;
  }
}

export const insuranceTypeLabel = (t: InsurancePlan["type"]) => INSURANCE_TYPE_LABELS[t];
export const loanTypeLabel = (t: LoanProduct["type"]) => LOAN_TYPE_LABELS[t];
