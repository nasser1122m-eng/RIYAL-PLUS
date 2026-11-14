import { useMemo, useState, type ReactNode } from "react";
import {
  BadgePercent,
  Calculator,
  ChevronLeft,
  Coins,
  CreditCard,
  Percent,
  TrendingUp,
  Scale,
  Store,
  Wallet,
} from "lucide-react";
import { Link } from "wouter";
import { PageBand } from "@/components/rp/shell";
import { ToolLayout } from "@/components/rp/template";
import { ToolGuide } from "@/components/rp/tool-guide";
import "@/components/rp/tools.css";
import {
  DataTable,
  type DataColumn,
} from "@/components/rp/primitives";
import {
  calculateCashback,
  calculateCompoundInterest,
  calculateInvestmentReturn,
  calculateMilesValue,
  calculatePointsValue,
} from "@/lib/calculators";
import { formatNumber, formatSAR } from "@/lib/format";
import { BandArt } from "@/components/rp/band-art";
import { usePageMeta } from "@/lib/page-meta";
import { INVESTMENTS_ENABLED, SALARY_QUESTIONS, isClosed } from "@/lib/features";

/* ------------------------------------------------------------------ */
/* Small page-local form pieces (tokens only, no new visual language)  */
/* ------------------------------------------------------------------ */

function NumberField({
  id,
  label,
  value,
  onChange,
  suffix,
  step = 1,
  min = 0,
}: {
  id: string;
  label: string;
  value: number;
  onChange: (v: number) => void;
  suffix?: string;
  step?: number;
  min?: number;
}) {
  const [invalid, setInvalid] = useState(false);

  return (
    <label className="block text-[14px]">
      <span className="font-semibold text-[var(--rp-ink-900)]">{label}</span>
      <span
        className={`mt-1 flex h-11 items-center border bg-white focus-within:border-[var(--rp-green-500)] ${invalid ? "border-[var(--rp-red-600)]" : "border-[var(--rp-line-strong)]"}`}
      >
        <input
          id={id}
          data-testid={`input-${id}`}
          type="number"
          dir="ltr"
          inputMode="decimal"
          min={min}
          step={step}
          value={Number.isFinite(value) ? value : ""}
          aria-invalid={invalid}
          onChange={(e) => {
            const next = e.currentTarget.valueAsNumber;
            if (!Number.isFinite(next)) {
              setInvalid(false);
              onChange(0);
            } else if (next < min) {
              setInvalid(true);
              onChange(min);
            } else {
              setInvalid(false);
              onChange(next);
            }
          }}
          className="h-full min-w-0 flex-1 bg-transparent px-3 text-[15px] tabular-nums outline-none"
        />
        {suffix && (
          <span className="shrink-0 border-s border-[var(--rp-line)] px-3 text-[13px] text-[var(--rp-ink-500)]">
            {suffix}
          </span>
        )}
      </span>
      {invalid && (
        <span
          role="alert"
          className="mt-1 block text-[13px] text-[var(--rp-red-600)]"
        >
          {min < 0
            ? `لا يمكن أن تقل القيمة عن ${min}.`
            : "لا يمكن إدخال قيمة سالبة."}
        </span>
      )}
    </label>
  );
}

function Result({
  label,
  value,
  big = false,
}: {
  label: string;
  value: string;
  big?: boolean;
}) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-t border-[var(--rp-line)] py-3 first:border-t-0">
      <span className="text-[14px] text-[var(--rp-ink-500)]">{label}</span>
      <b
        className={`tabular-nums ${big ? "text-[28px] text-[var(--rp-green-700)]" : "text-[17px]"}`}
      >
        {value}
      </b>
    </div>
  );
}

function CalcSection({
  id,
  icon: Icon,
  title,
  description,
  inputs,
  results,
  footnote,
  children,
}: {
  id: string;
  icon: typeof Calculator;
  title: string;
  description: string;
  inputs: ReactNode;
  results: ReactNode;
  footnote?: string;
  children?: ReactNode;
}) {
  return (
    <section
      id={id}
      className="rp-tool-section scroll-mt-24 border-t border-[var(--rp-line)]"
    >
      <div className="flex items-start gap-3">
        <Icon className="mt-1 h-6 w-6 text-[var(--rp-green-700)]" aria-hidden />
        <div>
          <h2 className="text-[22px] font-bold md:text-[24px]">{title}</h2>
          <p className="mt-1 text-[15px] leading-7 text-[var(--rp-ink-500)]">
            {description}
          </p>
        </div>
      </div>
      <ToolLayout inputs={<div className="rp-tool-fields">{inputs}</div>} result={<div className="rp-tool-calculation">{results}</div>} resultId={`${id}-result`} />
      {footnote && (
        <p className="mt-3 text-[13px] text-[var(--rp-ink-500)]">{footnote}</p>
      )}
      {children}
    </section>
  );
}

const TOC = [
  { id: "cashback", label: "حساب الكاش باك" },
  { id: "points", label: "قيمة النقاط" },
  { id: "miles", label: "قيمة الأميال" },
  { id: "investment-return", label: "العائد الاستثماري" },
  { id: "compound-interest", label: "العائد المركب" },
  { id: "estimates", label: "كيف تعمل التقديرات؟" },
].filter((item) => !isClosed(`/calculators#${item.id}`));

const fmtNumber = formatNumber;

type TimelineRow = {
  year: number;
  balance: number;
  contributions: number;
  profit: number;
};

const TIMELINE_COLUMNS: DataColumn<TimelineRow>[] = [
  { key: "year", header: "السنة", cell: (r) => r.year },
  {
    key: "contributions",
    header: "إجمالي المساهمات",
    cell: (r) => formatSAR(r.contributions),
  },
  {
    key: "profit",
    header: "الأرباح المتراكمة",
    cell: (r) => formatSAR(r.profit),
  },
  {
    key: "balance",
    header: "الرصيد",
    cell: (r) => <b>{formatSAR(r.balance)}</b>,
  },
];

export default function CalculatorsHub() {
  usePageMeta(INVESTMENTS_ENABLED
    ? { title: "الحاسبات المالية", description: "حاسبات مجانية لاختيار البطاقة وتقدير الكاش باك والرسوم وعائد الاستثمار بحسب أرقامك أنت." }
    : { title: "حاسبات البطاقات", description: "حاسبات مجانية لاختيار البطاقة وتقدير الكاش باك وقيمة النقاط والأميال بحسب أرقامك أنت." });
  // Cashback
  const [cbSpend, setCbSpend] = useState(5000);
  const [cbRate, setCbRate] = useState(2);
  const [cbCap, setCbCap] = useState(300);
  const cashback = useMemo(
    () => calculateCashback(cbSpend, cbRate, cbCap > 0 ? cbCap : null),
    [cbSpend, cbRate, cbCap],
  );

  // Points
  const [ptMode, setPtMode] = useState<"spend" | "points">("spend");
  const [ptAmount, setPtAmount] = useState(5000);
  const [ptPerRiyal, setPtPerRiyal] = useState(1.5);
  const [ptValue, setPtValue] = useState(0.01);
  const pointsValue = useMemo(
    () =>
      calculatePointsValue(ptAmount, ptMode === "spend", ptPerRiyal, ptValue),
    [ptAmount, ptMode, ptPerRiyal, ptValue],
  );
  const pointsEarned = ptMode === "spend" ? ptAmount * ptPerRiyal : ptAmount;

  // Miles
  const [miSpend, setMiSpend] = useState(5000);
  const [miPerRiyal, setMiPerRiyal] = useState(1);
  const [miValue, setMiValue] = useState(0.05);
  const milesValue = useMemo(
    () => calculateMilesValue(miSpend, miPerRiyal, miValue),
    [miSpend, miPerRiyal, miValue],
  );

  // Investment return
  const [irPrincipal, setIrPrincipal] = useState(10000);
  const [irRate, setIrRate] = useState(5);
  const [irYears, setIrYears] = useState(5);
  const invest = useMemo(
    () => calculateInvestmentReturn(irPrincipal, irRate, irYears),
    [irPrincipal, irRate, irYears],
  );

  // Compound interest
  const [ciPrincipal, setCiPrincipal] = useState(10000);
  const [ciMonthly, setCiMonthly] = useState(500);
  const [ciRate, setCiRate] = useState(5);
  const [ciYears, setCiYears] = useState(10);
  const compound = useMemo(
    () => calculateCompoundInterest(ciPrincipal, ciMonthly, ciRate, ciYears),
    [ciPrincipal, ciMonthly, ciRate, ciYears],
  );

  return (
    <div className="rp-tool">
      <PageBand art={<BandArt illus="calc" />}
        title="الحاسبات"
        dek={INVESTMENTS_ENABLED ? "أدوات حسابية تقرّب أثر الرسوم والمكافآت والعائد باستخدام الأرقام التي تدخلها أنت — لا نفترض أي عائد غير منشور." : "أدوات حسابية تقرّب قيمة الكاش باك والنقاط والأميال بالأرقام التي تدخلها أنت."}
        crumbs={[{ label: "الحاسبات" }]}
      />
      <div className="rp-container py-8">
        <nav className="rp-tool-nav" aria-label="الحاسبات">{TOC.map(item => <a key={item.id} href={`#${item.id}`}>{item.label}</a>)}</nav>
        <div className="min-w-0">
          {/* Entry rows to the two data-backed tools */}
          <details className="rp-expander divide-y divide-[var(--rp-line)] border border-[var(--rp-line)]">
            <summary>تبحث عن بطاقة أو محفظة؟</summary>
            {/* The three tools that begin with the salary are closed with it (lib/features.ts); Rayyan does their job from spending alone. */}
            {SALARY_QUESTIONS ? <>
            <div className="grid grid-cols-[32px_minmax(0,1fr)] items-start gap-3 p-5 sm:grid-cols-[32px_minmax(0,1fr)_110px]">
              <CreditCard
                className="mt-1 h-6 w-6 text-[var(--rp-green-700)]"
                aria-hidden
              />
              <div>
                <h2 className="text-[17px] font-bold">أفضل بطاقة لك</h2>
                <p className="mt-1 text-[15px] leading-7 text-[var(--rp-ink-500)]">
                  رتّب البطاقات الفعلية حسب صافي قيمة المكافآت السنوية بعد
                  الرسوم، بناءً على راتبك وإنفاقك.
                </p>
              </div>
              <Link
                href="/best-card"
                data-testid="link-calculator-best-card"
                className="btn-primary col-start-2 inline-flex items-center justify-center no-underline sm:col-start-3"
              >
                ابدأ
              </Link>
            </div>
            <div className="grid grid-cols-[32px_minmax(0,1fr)] items-start gap-3 p-5 sm:grid-cols-[32px_minmax(0,1fr)_110px]">
              <Wallet
                className="mt-1 h-6 w-6 text-[var(--rp-green-700)]"
                aria-hidden
              />
              <div>
                <h2 className="text-[17px] font-bold">صمّم محفظتك</h2>
                <p className="mt-1 text-[15px] leading-7 text-[var(--rp-ink-500)]">
                  أفضل تركيبة من بطاقتين أو ثلاث: كل فئة إنفاق على البطاقة
                  التي تكافئها أكثر، والصافي بعد كل الرسوم.
                </p>
              </div>
              <Link
                href="/wallet"
                data-testid="link-calculator-wallet"
                className="btn-primary col-start-2 inline-flex items-center justify-center no-underline sm:col-start-3"
              >
                ابدأ
              </Link>
            </div>
            <div className="grid grid-cols-[32px_minmax(0,1fr)] items-start gap-3 p-5 sm:grid-cols-[32px_minmax(0,1fr)_110px]">
              <Scale
                className="mt-1 h-6 w-6 text-[var(--rp-green-700)]"
                aria-hidden
              />
              <div>
                <h2 className="text-[17px] font-bold">هل بطاقتك الحالية تخسّرك؟</h2>
                <p className="mt-1 text-[15px] leading-7 text-[var(--rp-ink-500)]">
                  اختر بطاقتك وإنفاقك، ونقارن صافي قيمتها السنوية بأفضل بطاقة
                  لنفس الإنفاق، مع أسباب الفرق.
                </p>
              </div>
              <Link
                href="/current-card"
                data-testid="link-calculator-current-card"
                className="btn-primary col-start-2 inline-flex items-center justify-center no-underline sm:col-start-3"
              >
                ابدأ
              </Link>
            </div>
            </> : <>
            <div className="grid grid-cols-[32px_minmax(0,1fr)] items-start gap-3 p-5 sm:grid-cols-[32px_minmax(0,1fr)_110px]">
              <CreditCard
                className="mt-1 h-6 w-6 text-[var(--rp-green-700)]"
                aria-hidden
              />
              <div>
                <h2 className="text-[17px] font-bold">صمّم محفظتك مع ريال بلس</h2>
                <p className="mt-1 text-[15px] leading-7 text-[var(--rp-ink-500)]">
                  قل لريال بلس كم تصرف وعلى وش، ويحسب لك كم ترجّع لك كل بطاقة بالريال في السنة بعد الرسوم.
                </p>
              </div>
              <Link
                href="/rayyan"
                data-testid="link-calculator-rayyan"
                className="btn-primary col-start-2 inline-flex items-center justify-center no-underline sm:col-start-3"
              >
                ابدأ
              </Link>
            </div>
            </>}
            {!isClosed("/where-to-pay") && <>
            <div className="grid grid-cols-[32px_minmax(0,1fr)] items-start gap-3 p-5 sm:grid-cols-[32px_minmax(0,1fr)_110px]">
              <Store
                className="mt-1 h-6 w-6 text-[var(--rp-green-700)]"
                aria-hidden
              />
              <div>
                <h2 className="text-[17px] font-bold">وين أدفع اليوم؟</h2>
                <p className="mt-1 text-[15px] leading-7 text-[var(--rp-ink-500)]">
                  اختر بطاقاتك والمتجر والمبلغ، ونقول لك أي بطاقة تكسب أكثر في
                  هذه العملية مع العرض الساري إن وُجد.
                </p>
              </div>
              <Link
                href="/where-to-pay"
                data-testid="link-calculator-where-to-pay"
                className="btn-primary col-start-2 inline-flex items-center justify-center no-underline sm:col-start-3"
              >
                ابدأ
              </Link>
            </div>
            </>}
            <div className="grid grid-cols-[32px_minmax(0,1fr)] items-start gap-3 p-5 sm:grid-cols-[32px_minmax(0,1fr)_110px]">
              <Calculator
                className="mt-1 h-6 w-6 text-[var(--rp-green-700)]"
                aria-hidden
              />
              <div>
                <h2 className="text-[17px] font-bold">قيمة البطاقة السنوية</h2>
                <p className="mt-1 text-[15px] leading-7 text-[var(--rp-ink-500)]">
                  كل صفحة بطاقة تحتوي حاسبة «كم تستفيد منها فعلياً؟» بمعدلات تلك
                  البطاقة ورسومها المنشورة.
                </p>
              </div>
              <Link
                href="/cards"
                data-testid="link-calculator-annual-value"
                className="col-start-2 inline-flex min-h-11 items-center gap-1 text-[15px] font-semibold sm:col-start-3 sm:justify-end"
              >
                اختر بطاقة
                <ChevronLeft className="h-4 w-4" aria-hidden />
              </Link>
            </div>
          </details>

          <div className="mt-8">
            <CalcSection
              id="cashback"
              icon={BadgePercent}
              title="حساب الكاش باك"
              description="الاسترداد الشهري والسنوي بعد تطبيق الحد الأقصى الشهري المنشور."
              inputs={
                <>
                  <NumberField
                    id="cb-spend"
                    label="الإنفاق الشهري"
                    value={cbSpend}
                    onChange={setCbSpend}
                    suffix="ر.س"
                    step={100}
                  />
                  <NumberField
                    id="cb-rate"
                    label="نسبة الكاش باك"
                    value={cbRate}
                    onChange={setCbRate}
                    suffix="%"
                    step={0.25}
                  />
                  <NumberField
                    id="cb-cap"
                    label="الحد الأقصى الشهري (0 = بلا حد)"
                    value={cbCap}
                    onChange={setCbCap}
                    suffix="ر.س"
                    step={50}
                  />
                </>
              }
              results={
                <>
                  <Result
                    label="الاسترداد الشهري"
                    value={formatSAR(cashback.monthly)}
                  />
                  <Result
                    label="الاسترداد السنوي"
                    value={formatSAR(cashback.yearly)}
                    big
                  />
                  {cbCap > 0 && (cbSpend * cbRate) / 100 > cbCap && (
                    <p className="border-t border-[var(--rp-line)] py-3 text-[13px] text-[var(--rp-amber-700)]">
                      وصلت للحد الأقصى: الإنفاق فوق{" "}
                      {formatSAR((cbCap * 100) / cbRate)} شهرياً لا يزيد
                      الاسترداد.
                    </p>
                  )}
                </>
              }
            />

            <CalcSection
              id="points"
              icon={Coins}
              title="قيمة النقاط"
              description="حوّل رصيد نقاطك أو إنفاقك إلى قيمة بالريال حسب معدل الكسب وقيمة النقطة التي ينشرها البرنامج."
              inputs={
                <>
                  <fieldset className="sm:col-span-2">
                    <legend className="text-[14px] font-semibold">
                      أحسب من
                    </legend>
                    <div className="mt-1 flex gap-4 text-[14px]">
                      {(["spend", "points"] as const).map((m) => (
                        <label
                          key={m}
                          className="inline-flex min-h-11 items-center gap-2"
                        >
                          <input
                            type="radio"
                            name="pt-mode"
                            data-testid={`radio-points-${m}`}
                            checked={ptMode === m}
                            onChange={() => setPtMode(m)}
                            className="h-4 w-4 accent-[var(--rp-green-600)]"
                          />
                          {m === "spend" ? "الإنفاق الشهري" : "رصيد النقاط"}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                  <NumberField
                    id="pt-amount"
                    label={
                      ptMode === "spend" ? "الإنفاق الشهري" : "رصيد النقاط"
                    }
                    value={ptAmount}
                    onChange={setPtAmount}
                    suffix={ptMode === "spend" ? "ر.س" : "نقطة"}
                    step={100}
                  />
                  {ptMode === "spend" && (
                    <NumberField
                      id="pt-per-riyal"
                      label="نقاط لكل ريال"
                      value={ptPerRiyal}
                      onChange={setPtPerRiyal}
                      step={0.25}
                    />
                  )}
                  <NumberField
                    id="pt-value"
                    label="قيمة النقطة"
                    value={ptValue}
                    onChange={setPtValue}
                    suffix="ر.س"
                    step={0.005}
                  />
                </>
              }
              results={
                <>
                  <Result label="النقاط" value={fmtNumber(pointsEarned)} />
                  <Result
                    label={
                      ptMode === "spend" ? "القيمة الشهرية" : "قيمة الرصيد"
                    }
                    value={formatSAR(pointsValue)}
                    big
                  />
                  {ptMode === "spend" && (
                    <Result
                      label="القيمة السنوية"
                      value={formatSAR(pointsValue * 12)}
                    />
                  )}
                </>
              }
              footnote="قيمة النقطة تختلف حسب طريقة الاستبدال (تذاكر، قسائم، استرداد نقدي). استخدم القيمة المنشورة لطريقة الاستبدال التي تستخدمها فعلاً."
            />

            <CalcSection
              id="miles"
              icon={TrendingUp}
              title="قيمة الأميال"
              description="تقدير قيمة الأميال المكتسبة من إنفاقك وفق معدل الأميال وقيمة الميل."
              inputs={
                <>
                  <NumberField
                    id="mi-spend"
                    label="الإنفاق الشهري"
                    value={miSpend}
                    onChange={setMiSpend}
                    suffix="ر.س"
                    step={100}
                  />
                  <NumberField
                    id="mi-per-riyal"
                    label="أميال لكل ريال"
                    value={miPerRiyal}
                    onChange={setMiPerRiyal}
                    step={0.25}
                  />
                  <NumberField
                    id="mi-value"
                    label="قيمة الميل"
                    value={miValue}
                    onChange={setMiValue}
                    suffix="ر.س"
                    step={0.01}
                  />
                </>
              }
              results={
                <>
                  <Result
                    label="الأميال الشهرية"
                    value={fmtNumber(miSpend * miPerRiyal)}
                  />
                  <Result
                    label="القيمة الشهرية"
                    value={formatSAR(milesValue)}
                  />
                  <Result
                    label="القيمة السنوية"
                    value={formatSAR(milesValue * 12)}
                    big
                  />
                </>
              }
            />

            {/* The two investment calculators go with the investments section (lib/features.ts). */}
            {INVESTMENTS_ENABLED && <>
            <CalcSection
              id="investment-return"
              icon={Percent}
              title="العائد الاستثماري"
              description="نمو مبلغ واحد وفق عائد سنوي ومدة تحددهما أنت (تراكم سنوي)."
              inputs={
                <>
                  <NumberField
                    id="ir-principal"
                    label="المبلغ المستثمر"
                    value={irPrincipal}
                    onChange={setIrPrincipal}
                    suffix="ر.س"
                    step={1000}
                  />
                  <NumberField
                    id="ir-rate"
                    label="العائد السنوي المفترض"
                    value={irRate}
                    onChange={setIrRate}
                    suffix="%"
                    step={0.5}
                    min={-100}
                  />
                  <NumberField
                    id="ir-years"
                    label="المدة"
                    value={irYears}
                    onChange={setIrYears}
                    suffix="سنة"
                    min={0}
                  />
                </>
              }
              results={
                <>
                  <Result
                    label="إجمالي الربح"
                    value={formatSAR(invest.totalProfit)}
                  />
                  <Result
                    label="القيمة النهائية"
                    value={formatSAR(invest.finalValue)}
                    big
                  />
                </>
              }
              footnote="العائد رقم تدخله أنت؛ ريال بلس لا يفترض عائداً لأي منصة ولا يضمن نتائج مستقبلية."
            />

            <CalcSection
              id="compound-interest"
              icon={Calculator}
              title="العائد المركب"
              description="أثر المساهمات الشهرية والتراكم الشهري على قيمة الاستثمار عبر السنوات."
              inputs={
                <>
                  <NumberField
                    id="ci-principal"
                    label="المبلغ الابتدائي"
                    value={ciPrincipal}
                    onChange={setCiPrincipal}
                    suffix="ر.س"
                    step={1000}
                  />
                  <NumberField
                    id="ci-monthly"
                    label="المساهمة الشهرية"
                    value={ciMonthly}
                    onChange={setCiMonthly}
                    suffix="ر.س"
                    step={100}
                  />
                  <NumberField
                    id="ci-rate"
                    label="العائد السنوي المفترض"
                    value={ciRate}
                    onChange={setCiRate}
                    suffix="%"
                    step={0.5}
                    min={-100}
                  />
                  <NumberField
                    id="ci-years"
                    label="المدة"
                    value={ciYears}
                    onChange={setCiYears}
                    suffix="سنة"
                    min={0}
                  />
                </>
              }
              results={
                <>
                  <Result
                    label="إجمالي المساهمات"
                    value={formatSAR(compound.totalContributions)}
                  />
                  <Result
                    label="إجمالي الربح"
                    value={formatSAR(compound.totalProfit)}
                  />
                  <Result
                    label="الرصيد النهائي"
                    value={formatSAR(compound.finalBalance)}
                    big
                  />
                </>
              }
            >
              {compound.timeline.length > 0 && (
                <div className="mt-5">
                  <DataTable
                    caption="نمو الرصيد سنة بسنة"
                    columns={TIMELINE_COLUMNS}
                    rows={compound.timeline.slice(0, 30)}
                    rowKey={(r) => r.year}
                  />
                </div>
              )}
            </CalcSection>
            </>}
          </div>

          <section
            id="estimates"
            className="scroll-mt-24 border-t border-[var(--rp-line)] py-8"
          >
            <h2 className="text-[22px] font-bold md:text-[24px]">
              كيف تعمل التقديرات؟
            </h2>
            <div className="mt-3 space-y-3 text-[17px] leading-8 text-[var(--rp-ink-700)]">
              <p>
                تستخدم الحاسبات الأرقام التي تدخلها أنت مع معدلات المكافآت
                والرسوم المنشورة. النتيجة مثال حسابي وليست وعداً بقيمة فعلية؛
                فقد تتغير الشروط أو حدود الاسترداد.
              </p>
              {INVESTMENTS_ENABLED && <p>
                في حسابات الاستثمار لا نفترض عائداً لأي منصة. أدخل النسبة التي
                نشرها المصدر بنفسك، وراجع الرسوم والسيولة والمخاطر قبل اتخاذ
                القرار.
              </p>}
            </div>
          </section>
        </div>

        <ToolGuide kind="calculators" />
      </div>
    </div>
  );
}
