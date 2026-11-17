import { useEffect, useMemo, useState, type ReactNode } from "react";
import { LoanType, useListBanks, useListLoanProducts, type LoanProduct } from "@workspace/api-client-react";
import { Link, useSearch } from "wouter";
import { Check, ChevronDown, ListChecks, Percent, FileText } from "lucide-react";
import { NoticeBox } from "@/components/rp/primitives";
import { cheapestEligibleLoan, loanQuote, sortLoanQuotes, uniqueLeaderId, type LoanInputs } from "@/lib/finance-estimates";
import { formatNumber, formatSAR } from "@/lib/format";
import { LOAN_TYPE_LABELS } from "@/lib/labels";
import { loanLogoUrl } from "@/lib/loan-brand";
import { trackEvent } from "@/lib/analytics";
import { trackProductVisit } from "@/lib/apply-link";
import { usePageMeta } from "@/lib/page-meta";
import "@/components/rp/loans-page.css";

/**
 * The loans page (Nov 2026 v2): the anatomy of the Saudi financing aggregators, on the Riyal+ layout — the /offers
 * hero with the kinds as chips · «قارن أفضل النسب» (three request tabs, the same questions in the same order) ·
 * «ابحث» · one row per product with the figures a person compares · «ليش تقارن على ريال+؟».
 * No small grey text. Only the salary, the amount, the years and the salary bank move the figures today; the sector,
 * the employer and the mortgage context are kept with the answers for the day the bank sheets carry employer offers.
 */

type Request = "new" | "buyout" | "refinance";
type Sector = "government" | "semi_government" | "private" | "military";
type Obligation = "personal" | "card" | "auto" | "home";
type Ctx = {
  request: Request; sector: Sector; employer: string; salaryBankId: number | null; obligation: Obligation;
  nationality: "saudi" | "resident"; sakani: "yes" | "no"; downPayment: "cash" | "financed"; homeKind: "off_plan" | "ready";
};
const REQUESTS: { value: Request; label: string; sub: string }[] = [
  { value: "new", label: "تمويل جديد", sub: "تمويل بمبلغ جديد" },
  { value: "buyout", label: "شراء المديونية", sub: "إلى بنك مختلف" },
  { value: "refinance", label: "إعادة تمويل", sub: "من نفس البنك" },
];
const SECTORS: { value: Sector; label: string }[] = [{ value: "government", label: "قطاع حكومي" }, { value: "semi_government", label: "قطاع شبه حكومي" }, { value: "private", label: "قطاع خاص" }, { value: "military", label: "قطاع عسكري" }];
const OBLIGATIONS: { value: Obligation; label: string }[] = [{ value: "personal", label: "تمويل شخصي" }, { value: "card", label: "بطاقة ائتمانية" }, { value: "auto", label: "تمويل سيارة" }, { value: "home", label: "تمويل عقاري" }];
const YEARS: Record<LoanType, number[]> = { personal: [1, 2, 3, 4, 5], auto: [1, 2, 3, 4, 5], home: [5, 10, 15, 20, 25, 30] };
const START: Record<LoanType, { amount: number; years: number; amountMax: number }> = {
  personal: { amount: 100_000, years: 5, amountMax: 2_500_000 },
  auto: { amount: 120_000, years: 5, amountMax: 600_000 },
  home: { amount: 900_000, years: 20, amountMax: 7_000_000 },
};
const TYPES = Object.keys(LOAN_TYPE_LABELS) as LoanType[];
const NA = "غير معلن";

/* ------------------------------------------------------------------ */
export default function LoansPage() {
  usePageMeta({ title: "قارن أفضل عروض التمويل في السعودية", description: "قارن عروض التمويل الشخصي وشراء المديونية والتمويل العقاري من البنوك السعودية: معدل النسبة السنوية، القسط الشهري، الإجمالي، الرسوم، وهل يلزم تحويل الراتب." });
  const search = useSearch();
  const params = useMemo(() => new URLSearchParams(search), [search]);
  const requested = params.get("type");
  const type: LoanType = requested && requested in LOAN_TYPE_LABELS ? (requested as LoanType) : LoanType.personal;
  const start = START[type];

  const [inputs, setInputs] = useState<LoanInputs>({ amount: start.amount, termMonths: start.years * 12, salary: 10_000, salaryTransfer: true });
  const [ctx, setCtx] = useState<Ctx>({ request: "new", sector: "government", employer: params.get("employer")?.trim().slice(0, 120) ?? "", salaryBankId: null, obligation: "personal", nationality: "saudi", sakani: "no", downPayment: "cash", homeKind: "off_plan" });
  const [searched, setSearched] = useState(false);
  const set = <K extends keyof LoanInputs>(key: K, value: LoanInputs[K]) => setInputs((prev) => ({ ...prev, [key]: value }));
  const setC = <K extends keyof Ctx>(key: K, value: Ctx[K]) => setCtx((prev) => ({ ...prev, [key]: value }));
  // A new kind starts from its own amount and years and waits for «ابحث» again; the salary carries over.
  useEffect(() => { setInputs((prev) => ({ ...prev, amount: start.amount, termMonths: start.years * 12 })); setSearched(false); }, [type, start.amount, start.years]);

  const { data: products, isLoading, error, refetch } = useListLoanProducts({ limit: 100 });
  const { data: banks } = useListBanks();

  const ofType = useMemo(() => (products ?? []).filter((p) => p.type === type && !p.archivedAt), [products, type]);
  const maxAmount = useMemo(() => {
    const caps = ofType.map((p) => p.maxAmount).filter((n): n is number => n != null);
    return caps.length ? Math.min(start.amountMax, Math.max(...caps)) : start.amountMax;
  }, [ofType, start.amountMax]);
  // Salary already at the bank counts as transferred there; elsewhere the product's own requirement decides.
  const rows = useMemo(() => sortLoanQuotes(ofType.map((product) => ({ product, id: product.id, quote: loanQuote(product, { ...inputs, salaryTransfer: ctx.salaryBankId == null ? true : product.bankId === ctx.salaryBankId }) })), "total"), [ofType, inputs, ctx.salaryBankId]);
  const eligible = rows.filter((r) => r.quote.eligible);
  const lead = useMemo(() => cheapestEligibleLoan(rows), [rows]);
  const lowestAprId = uniqueLeaderId(eligible, (r) => r.quote.apr, "min");
  const years = Math.max(1, Math.round(inputs.termMonths / 12));
  const bankOptions = (banks ?? []).map((b) => ({ value: String(b.id), label: b.shortNameAr || b.nameAr }));

  const submit = () => {
    setSearched(true);
    trackEvent("calculator_submitted", { calculator: "loans", type, request: ctx.request, years });
    requestAnimationFrame(() => document.getElementById("loan-results")?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

  const money = (
    <Field label="الراتب الأساسي" required>
      <NumberInput id="loan-salary" value={inputs.salary} onChange={(v) => set("salary", v)} min={0} max={1_000_000} step={500} placeholder="10,000" currency testId="input-loan-salary" />
    </Field>
  );
  const sector = <Field label="مجال العمل" required half><Select id="loan-sector" value={ctx.sector} onChange={(v) => setC("sector", v as Sector)} options={SECTORS} testId="select-loan-sector" /></Field>;
  const employer = <Field label="جهة العمل" half><input id="loan-employer" className="lf-in" value={ctx.employer} onChange={(e) => setC("employer", e.target.value)} placeholder="اسم الجهة" data-testid="input-loan-employer" /></Field>;
  const salaryBank = (label: string, required = false, half = true) => (
    <Field label={label} required={required} half={half}><Select id="loan-salary-bank" value={ctx.salaryBankId == null ? "" : String(ctx.salaryBankId)} onChange={(v) => setC("salaryBankId", v ? Number(v) : null)} options={bankOptions} placeholder="اختر البنك" testId="select-loan-salary-bank" /></Field>
  );
  const yearsField = (label: string) => (
    <Field label={label} half><Select id="loan-years" value={String(years)} onChange={(v) => v && set("termMonths", Number(v) * 12)} options={YEARS[type].map((y) => ({ value: String(y), label: String(y) }))} testId="select-loan-years" /></Field>
  );
  const amount = (label: string, placeholder: string, withMax: boolean) => (
    <Field label={label} required>
      <div className={withMax ? "lf-amount" : undefined}>
        <NumberInput id="loan-amount" value={inputs.amount} onChange={(v) => set("amount", v)} min={0} max={start.amountMax} step={1000} placeholder={placeholder} testId="input-loan-amount" />
        {withMax && <button type="button" className="lf-max" onClick={() => set("amount", maxAmount)} data-testid="button-loan-max-amount">الحد الأعلى</button>}
      </div>
    </Field>
  );

  const fields = type === "home" ? (
    <>
      <Field label="الجنسية"><Seg value={ctx.nationality} onChange={(v) => setC("nationality", v as Ctx["nationality"])} options={[{ value: "resident", label: "مقيم" }, { value: "saudi", label: "سعودي" }]} name="nationality" /></Field>
      <Field label="هل أنت مستحق لبرنامج الدعم سكني؟"><Seg value={ctx.sakani} onChange={(v) => setC("sakani", v as Ctx["sakani"])} options={[{ value: "yes", label: "نعم" }, { value: "no", label: "لا" }]} name="sakani" /></Field>
      <Field label="استراتيجية الدفعة الأولى (10%)" wide>
        <div className="lf-choices" role="radiogroup" aria-label="استراتيجية الدفعة الأولى">
          {([["cash", "دفع نقدًا (كاش)", "ادفع الـ 10% من مدخراتك لتحصل على أقل قسط."], ["financed", "تمويل الدفعة (2 في 1)", "يغطي البنك الدفعة عنك. تزيد الأقساط أول 5 سنوات، ولكنك تحتفظ بالكاش وتقلل إجمالي الفائدة العقارية."]] as const).map(([v, l, t]) => (
            <button key={v} type="button" role="radio" aria-checked={ctx.downPayment === v} className={`lf-choice${ctx.downPayment === v ? " is-on" : ""}`} onClick={() => setC("downPayment", v)} data-testid={`choice-down-${v}`}>
              <b>{l}{ctx.downPayment === v && <Check size={18} aria-hidden />}</b><span>{t}</span>
            </button>
          ))}
        </div>
      </Field>
      {money}{sector}{employer}{salaryBank("الراتب على البنك", false, false)}
      {amount("مبلغ التمويل", "900,000", true)}
      <Field label="نوع التمويل العقاري" half><Select id="loan-home-kind" value={ctx.homeKind} onChange={(v) => v && setC("homeKind", v as Ctx["homeKind"])} options={[{ value: "off_plan", label: "البيع على الخارطة" }, { value: "ready", label: "الوحدات الجاهزة" }]} testId="select-loan-home-kind" /></Field>
      {yearsField("المدة (سنوات)")}
    </>
  ) : ctx.request === "buyout" ? (
    <>
      {money}
      {amount("الرصيد المتبقي المراد تسويته", "أدخل مبلغ المديونية المتبقية", false)}
      <Field label="نوع الالتزام" half><Select id="loan-obligation" value={ctx.obligation} onChange={(v) => v && setC("obligation", v as Obligation)} options={OBLIGATIONS} testId="select-loan-obligation" /></Field>
      {yearsField("المدة")}
      {sector}{employer}{salaryBank("الالتزام على بنك", false, false)}
    </>
  ) : ctx.request === "refinance" ? (
    <>
      {money}
      {amount("الرصيد المتبقي المراد إعادة تمويله", "أدخل مبلغ التمويل المتبقي", false)}
      {yearsField("المدة المتبقية (سنوات)")}
      {sector}{employer}{salaryBank("الراتب على البنك", true)}
    </>
  ) : (
    <>
      {money}
      {amount("مبلغ التمويل", "100,000", true)}
      {yearsField("المدة (سنوات)")}
      {sector}{employer}{salaryBank("الراتب على البنك")}
    </>
  );

  const kindTitle = LOAN_TYPE_LABELS[type];
  return (
    <div className="rp-lists rp-loans-page">
      <section className="lh" aria-labelledby="lh-title">
        <div className="rp-container lh-in">
          <nav className="lh-crumb" aria-label="مسار الصفحة"><Link href="/">الرئيسية</Link> › <Link href="/loans">التمويل</Link> › {kindTitle}</nav>
          <h1 id="lh-title">{type === "home" ? <>قارن بين أفضل عروض <b>التمويل العقاري</b></> : type === "auto" ? <>قارن بين أفضل عروض <b>تمويل السيارات</b></> : <>قارن بين أفضل عروض <b>التمويل الشخصي</b></>}</h1>
          <p>{type === "home" ? "امتلك منزل أحلامك مع أفضل خيارات التمويل العقاري." : "نعرض لك جميع خيارات التمويل وشراء المديونية، وأنت تختار الأفضل."}</p>
          <nav className="lh-cats" aria-label="أنواع التمويل">
            {TYPES.map((t) => <Link key={t} href={`/loans?type=${t}`} className="lh-cat" aria-current={t === type ? "page" : undefined} data-testid={`chip-loan-type-${t}`}>{LOAN_TYPE_LABELS[t]}</Link>)}
          </nav>
        </div>
      </section>

      <div className="rp-container rp-list-page">
        <section className="lf" aria-labelledby="lf-title">
          <h2 id="lf-title">{type === "home" ? "قارن بين أفضل عروض التمويل العقاري" : "قارن أفضل النسب"}</h2>
          {type !== "home" && (
            <div className="lf-tabs" role="tablist" aria-label="نوع الطلب">
              {REQUESTS.map((r) => (
                <button key={r.value} type="button" role="tab" aria-selected={ctx.request === r.value} className={`lf-tab${ctx.request === r.value ? " is-on" : ""}`} onClick={() => { setC("request", r.value); setSearched(false); }} data-testid={`tab-request-${r.value}`}>
                  <b>{r.label}</b><span>{r.sub}</span>
                </button>
              ))}
            </div>
          )}
          <form className="lf-grid" onSubmit={(e) => { e.preventDefault(); submit(); }}>
            {fields}
            <button type="submit" className="lf-go" data-testid="button-loan-search">ابحث</button>
          </form>
        </section>

        <div id="loan-results" className="scroll-mt-24">
          {!searched ? (
            <p className="lr-wait" data-testid="text-loan-wait">{type === "home" ? "أدخل بياناتك أعلاه لمشاهدة العروض المناسبة." : `سيتم عرض أفضل عروض ${kindTitle} هنا بعد إدخال بياناتك`}</p>
          ) : isLoading ? (
            <div className="lr-skeleton" role="status" aria-label="جارٍ تحميل العروض">{[1, 2, 3].map((i) => <div key={i} />)}</div>
          ) : error ? (
            <div className="lr-msg"><NoticeBox tone="error"><div className="space-y-2"><p>تعذر تحميل عروض التمويل مؤقتاً.</p><button type="button" className="btn-outline" onClick={() => void refetch()}>إعادة المحاولة</button></div></NoticeBox></div>
          ) : rows.length === 0 ? (
            <div className="lr-msg"><NoticeBox>ما عندنا عروض {kindTitle} حالياً.</NoticeBox></div>
          ) : (
            <section className="lr" aria-labelledby="lr-title">
              <div className="lr-h">
                <h2 id="lr-title">أفضل عروض {kindTitle} لك</h2>
                <span data-testid="text-loan-count">{eligible.length === 0 ? `ما فيه عرض ينطبق عليك من ${rows.length}` : `${eligible.length === 1 ? "عرض واحد ينطبق" : `${formatNumber(eligible.length)} عروض تنطبق`} · لراتب ${formatNumber(inputs.salary)} ومبلغ ${formatNumber(inputs.amount)} على ${years === 1 ? "سنة" : years === 2 ? "سنتين" : `${years} سنوات`}`}</span>
              </div>
              <div className="lr-list rp-swipe">
              {rows.map((r) => (
                <LoanRow key={r.id} product={r.product} quote={r.quote} logo={loanLogoUrl(r.product, banks)} tag={lead && r.id === lead.item.id ? "الأقل كلفة إجمالية لإجاباتك" : r.id === lowestAprId ? "الأقل نسبة سنوية" : null} featured={!!lead && r.id === lead.item.id} />
              ))}
              </div>
            </section>
          )}
        </div>

        <section className="lw" aria-labelledby="lw-title">
          <h2 id="lw-title">ليش تقارن التمويل على ريال+؟</h2>
          <div className="lw-grid rp-swipe">
            <div className="lw-c"><span className="lw-ic" aria-hidden><ListChecks size={22} /></span><b>مقارنة التمويل وشراء المديونية بسهولة</b><span>كل عروض البنوك وشركات التمويل في مكان واحد: النسبة، القسط، الرسوم، وهل يلزم تحويل راتب.</span></div>
            <div className="lw-c"><span className="lw-ic" aria-hidden><Percent size={22} /></span><b>أقل معدل نسبة سنوية (APR)</b><span>نرتّب لك العروض بالكلفة الفعلية على مبلغك ومدتك، مو بالنسبة الدعائية.</span></div>
            <div className="lw-c"><span className="lw-ic" aria-hidden><FileText size={22} /></span><b>متطلبات التقديم واضحة</b><span>الحد الأدنى للراتب، أقصى مبلغ، وأقصى مدة لكل بنك قبل ما تقدّم.</span></div>
          </div>
        </section>

        <p className="lr-last">القسط والإجمالي تقديري على معدل النسبة السنوية المعلن، والعرض النهائي من البنك بعد دراسة طلبك. <Link href="/how-we-compare">كيف نرتّب؟</Link></p>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
function LoanRow({ product: p, quote: q, logo, tag, featured }: { product: LoanProduct; quote: ReturnType<typeof loanQuote>; logo: string | null; tag: string | null; featured: boolean }) {
  const href = `/loans/${p.slug}`;
  const [failed, setFailed] = useState(false);
  return (
    <article className={`lrow${featured ? " is-featured" : ""}${q.eligible ? "" : " is-off"}`} data-testid={`loan-row-${p.id}`}>
      {tag && q.eligible && <span className="lrow-tag"><Check size={16} aria-hidden />{tag}</span>}
      <div className="lrow-co">
        <span className="lrow-lg" style={{ ["--lg-brand" as string]: p.brandColor || "var(--rp-green-900)" }} aria-hidden>
          {logo && !failed ? <img src={logo} alt="" loading="lazy" onError={() => setFailed(true)} /> : <b>{Array.from(p.providerNameAr.trim().replace(/^(ال|بنك |مصرف )/, ""))[0] ?? "؟"}</b>}
        </span>
        <div className="lrow-nm"><Link href={href} className="lrow-name">{p.providerNameAr}</Link><span>{p.nameAr}</span></div>
      </div>
      <div className="lrow-apr"><b>{q.apr == null ? NA : `${q.apr}%`}</b><span>معدل النسبة السنوية</span></div>
      <dl className="lrow-fx">
        <div><dt>القسط الشهري</dt><dd>{q.monthly == null ? NA : formatSAR(Math.round(q.monthly))}</dd></div>
        <div><dt>إجمالي المبلغ</dt><dd>{q.total == null ? NA : formatSAR(Math.round(q.total))}</dd></div>
        <div><dt>الرسوم الإدارية</dt><dd>{q.adminFee == null ? NA : q.adminFee === 0 ? "بدون رسوم" : formatSAR(Math.round(q.adminFee))}</dd></div>
        <div><dt>تحويل الراتب</dt><dd>{p.salaryTransferRequired ? "مطلوب" : "غير مطلوب"}</dd></div>
      </dl>
      {!q.eligible && <p className="lrow-why">ما ينطبق عليك: {q.reasons.join("، ")}.</p>}
      <div className="lrow-acts">
        {q.eligible && p.website && <a href={p.website} target="_blank" rel="noreferrer" className="lrow-apply" onClick={() => trackProductVisit("loan", p, "loans_list")} data-testid={`link-apply-${p.id}`}>قدّم الآن</a>}
        <Link href={href} className="lrow-det" data-testid={`link-details-${p.id}`}>التفاصيل</Link>
      </div>
    </article>
  );
}

/* ------------------------------------------------------------------ */
/** One question. `half`: on a phone it shares its row with the next short question; `wide`: always the full row. */
function Field({ label, required, wide, half, children }: { label: string; required?: boolean; wide?: boolean; half?: boolean; children: ReactNode }) {
  return <div className={`lf-f${wide ? " lf-f--wide" : ""}${half ? " lf-f--half" : ""}`}><span className="lf-label">{label}{required && <i aria-label="مطلوب">*</i>}</span>{children}</div>;
}

function NumberInput({ id, value, onChange, min, max, step, placeholder, currency, testId }: { id: string; value: number; onChange: (v: number) => void; min: number; max: number; step: number; placeholder: string; currency?: boolean; testId: string }) {
  const [text, setText] = useState(value ? formatNumber(value) : "");
  useEffect(() => { setText(value ? formatNumber(value) : ""); }, [value]);
  return (
    <div className={`lf-num${currency ? " lf-num--cur" : ""}`}>
      {currency && <span className="lf-cur" aria-hidden>ريال</span>}
      <input id={id} className="lf-in" inputMode="numeric" dir="ltr" value={text} placeholder={placeholder} aria-label={placeholder} data-testid={testId}
        onChange={(e) => { setText(e.target.value); const n = Number(e.target.value.replace(/[^\d.]/g, "")); if (Number.isFinite(n)) onChange(Math.max(min, Math.min(max, n))); }}
        onBlur={() => setText(value ? formatNumber(value) : "")} step={step} />
    </div>
  );
}

function Select({ id, value, onChange, options, placeholder, testId }: { id: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[]; placeholder?: string; testId: string }) {
  return (
    <span className="lf-sel">
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)} data-testid={testId}>
        {placeholder && <option value="">{placeholder}</option>}
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      <ChevronDown size={18} aria-hidden />
    </span>
  );
}

function Seg({ value, onChange, options, name }: { value: string; onChange: (v: string) => void; options: { value: string; label: string }[]; name: string }) {
  return (
    <div className="lf-seg" role="radiogroup">
      {options.map((o) => <button key={o.value} type="button" role="radio" aria-checked={value === o.value} className={value === o.value ? "is-on" : undefined} onClick={() => onChange(o.value)} data-testid={`seg-${name}-${o.value}`}>{o.label}</button>)}
    </div>
  );
}
