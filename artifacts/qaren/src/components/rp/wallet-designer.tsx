import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { ArrowLeft, X } from "lucide-react";
import { usePlanWallet, type SpendingProfile } from "@workspace/api-client-react";
import { useMySpending } from "@/hooks/use-my-spending";
import { formatNumber, formatSAR } from "@/lib/format";
import { rewardSummary } from "@/lib/card-reward";
import type { ApplySource } from "@/lib/apply-link";
import { trackEvent } from "@/lib/analytics";
import { MILE_VALUE_HALALA } from "@/lib/miles";
import { CATEGORY_MAX, DEFAULT_SALARY, DEFAULT_SPEND, SALARY_MAX } from "@/lib/spending";
import {
  COUNT_HEADING,
  FOCUS_LABELS,
  buildWalletView,
  categoriesText,
  profileTotal,
  sizeForCount,
  type WalletChoice,
  type WalletFocus,
  type WalletView,
  type WalletViewCard,
} from "@/lib/wallet-designer";
import { NoticeBox } from "./primitives";
import { Link } from "wouter";
import { CardRender } from "./primitives";
import { cardApplyTarget, trackCardApplyClick } from "@/lib/apply-link";
import { annualFeeFact } from "./product-row";
import "./wallet-designer.css";

const RESULT_ID = "wallet-result";
const FOCUSES: WalletFocus[] = ["cash", "miles", "both"];
const APPLY_SOURCE: ApplySource = "cards_list";

type HeadingRef = RefObject<HTMLHeadingElement | null>;

/** The wizard's six figures. Fuel, shops and foreign purchases are folded into «باقي صرفك» (counted as «أخرى»). */
type Answers = { salary: number; groceries: number; dining: number; online: number; travel: number; rest: number };
type NumKey = keyof Answers;

function answersFromProfile(p: SpendingProfile | null): Answers {
  if (!p) return { salary: DEFAULT_SALARY, groceries: DEFAULT_SPEND.groceries, dining: DEFAULT_SPEND.dining, online: DEFAULT_SPEND.online, travel: DEFAULT_SPEND.travel, rest: DEFAULT_SPEND.fuel + DEFAULT_SPEND.shopping + DEFAULT_SPEND.international + DEFAULT_SPEND.other };
  const named = p.dining + p.travel + p.groceries + p.fuel + p.online + p.shopping + p.international;
  const other = Math.max(0, (p.monthlySpend ?? named) - named);
  return { salary: p.monthlySalary ?? DEFAULT_SALARY, groceries: p.groceries, dining: p.dining, online: p.online, travel: p.travel, rest: p.fuel + p.shopping + p.international + other };
}

function profileFromAnswers(a: Answers): SpendingProfile {
  const spend = { dining: a.dining, travel: a.travel, groceries: a.groceries, fuel: 0, online: a.online, shopping: 0, international: 0 };
  const named = spend.dining + spend.travel + spend.groceries + spend.online;
  return { ...spend, monthlySalary: a.salary, monthlySpend: named + a.rest };
}

/** One question per step; a quick pick answers and moves on, or type a figure and press Enter. */
const STEPS: { key: NumKey; q: string; picks: number[]; max: number }[] = [
  { key: "salary", q: "كم راتبك بالشهر؟", picks: [8000, 12000, 18000, 25000, 35000], max: SALARY_MAX },
  { key: "groceries", q: "كم تصرف على البقالة بالشهر؟", picks: [500, 1000, 2000, 3000], max: CATEGORY_MAX },
  { key: "dining", q: "والمطاعم والكافيهات؟", picks: [300, 800, 1500, 2500], max: CATEGORY_MAX },
  { key: "online", q: "والتسوق الإلكتروني؟", picks: [0, 500, 1000, 2000], max: CATEGORY_MAX },
  { key: "travel", q: "والسفر، طيران وفنادق، بالمتوسط كل شهر؟", picks: [0, 500, 1500, 3000], max: CATEGORY_MAX },
  { key: "rest", q: "وباقي صرفك بالبطاقة؟ وقود، محلات، فواتير", picks: [0, 1000, 2000, 4000], max: CATEGORY_MAX },
];
const LAST = STEPS.length; // the focus question comes after the figures
const TOTAL_STEPS = STEPS.length + 1;

/**
 * «صمّم محفظتك» (cards page; owner's call 6 Nov 2026): a lime button that opens the questions one at a time —
 * salary, four spend questions, the rest of the spend, then what matters more (with the Shariah filter) — and
 * «احسب» shows the result with the saving first. `/cards?design=1` opens the questions straight away.
 */
export function WalletDesigner({ islamicOnly, onIslamicOnlyChange }: { islamicOnly: boolean; onIslamicOnlyChange: (v: boolean) => void }) {
  const fromHome = typeof window !== "undefined" && new URLSearchParams(window.location.search).get("design") === "1";
  const [open, setOpen] = useState<boolean>(fromHome);
  const [step, setStep] = useState(0);
  const [asked, setAsked] = useState(false);
  const count: WalletChoice = "auto";
  const [focus, setFocus] = useState<WalletFocus>("cash");
  const saved = useMySpending();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const boxRef = useRef<HTMLElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const touched = useRef(false);

  const [answers, setAnswers] = useState<Answers>(() => answersFromProfile(saved.profile));
  const [draft, setDraft] = useState<string>(() => String(answersFromProfile(saved.profile).salary));
  const [base, setBase] = useState<SpendingProfile>(() => profileFromAnswers(answersFromProfile(saved.profile)));

  const plan = usePlanWallet();
  const mutate = plan.mutate;
  const tracked = useRef<unknown>(undefined);

  useEffect(() => {
    if (!asked) return;
    mutate({ data: { profile: base, size: sizeForCount(count), includeOwnedCards: false } });
  }, [asked, base, mutate, count]);
  useEffect(() => {
    if (!plan.data || tracked.current === plan.data) return;
    tracked.current = plan.data;
    trackEvent("calculator_result_shown", { calculator: "cards_wallet", verdict: plan.data.verdict });
  }, [plan.data]);

  // Arriving from the home page: bring the questions into view.
  useEffect(() => {
    if (fromHome) requestAnimationFrame(() => boxRef.current?.scrollIntoView({ block: "center" }));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on arrival
  }, []);
  // Each new step: show its current figure. The cursor goes into the box only when the visitor is typing (Enter, or a
  // mouse on a desktop) — after a tap on a quick pick the phone keyboard stays down so the next picks stay visible.
  useEffect(() => {
    if (step < LAST) setDraft(String(answers[STEPS[step].key]));
    if (touched.current) inputRef.current?.focus({ preventScroll: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only on a step change
  }, [step, open]);

  const commit = (key: NumKey, v: number, max: number, typed: boolean) => {
    const n = Math.max(0, Math.min(max, Math.round(v) || 0));
    setAnswers((a) => ({ ...a, [key]: n }));
    touched.current = typed || window.matchMedia("(pointer: fine)").matches;
    setStep((s) => s + 1);
  };
  const start = () => { touched.current = window.matchMedia("(pointer: fine)").matches; setOpen(true); setStep(0); };
  const calculate = () => {
    const profile = profileFromAnswers(answers);
    trackEvent("calculator_submitted", { calculator: "cards_wallet", saved: true });
    setBase(profile);
    try { saved.save(profile); } catch { /* out-of-range figures: the result still uses what was typed */ }
    setAsked(true);
    setOpen(false);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    requestAnimationFrame(() => document.getElementById(RESULT_ID)?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" }));
  };

  const [served, setServed] = useState<{ data: NonNullable<typeof plan.data>; count: WalletChoice } | null>(null);
  useEffect(() => {
    if (plan.data) setServed({ data: plan.data, count });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a newly served plan updates the view
  }, [plan.data]);
  const view = useMemo<WalletView | null>(
    () => (served ? buildWalletView(served.data, served.count, focus, base, islamicOnly) : null),
    [served, focus, base, islamicOnly],
  );
  const baseTotal = profileTotal(base);
  const cur = step < LAST ? STEPS[step] : null;

  return (
    <>
      {!open ? (
        <button type="button" className="wz-open" onClick={start} data-testid="button-open-wallet">
          <span className="wz-open-text">
            <b>{asked ? "عدّل إجاباتك" : "صمّم محفظتك"}</b>
            <span>{asked ? "غيّر أي رقم ونحسب من جديد" : "سبعة أسئلة سريعة، ونقول لك كم ترجّع لك بطاقاتك بالسنة"}</span>
          </span>
          <ArrowLeft size={24} aria-hidden />
        </button>
      ) : (
        <section className="wz" ref={boxRef} aria-labelledby="wz-q" data-testid="wallet-box">
          <div className="wz-top">
            <span className="wz-count">{step + 1} من {TOTAL_STEPS}</span>
            <ol className="wz-bar" aria-hidden>{Array.from({ length: TOTAL_STEPS }, (_, i) => <li key={i} className={i <= step ? "is-done" : ""} />)}</ol>
            <button type="button" className="wz-close" aria-label="سكّر" onClick={() => setOpen(false)}><X size={20} /></button>
          </div>

          {cur ? (
            <form key={cur.key} className="wz-step" onSubmit={(e) => { e.preventDefault(); commit(cur.key, Number(draft), cur.max, true); }}>
              <h2 id="wz-q" className="wz-q">{cur.q}</h2>
              <label className="wz-field">
                <input ref={inputRef} type="number" inputMode="numeric" dir="ltr" min={0} max={cur.max} step={cur.key === "salary" ? 500 : 100} value={draft} enterKeyHint={step === LAST - 1 ? "done" : "next"} onChange={(e) => setDraft(e.target.value)} aria-labelledby="wz-q" data-testid={`input-wallet-${cur.key}`} />
                <span>ريال</span>
              </label>
              <div className="wz-picks" role="group" aria-label="اختيار سريع">
                {cur.picks.map((v, i) => (
                  <button key={v} type="button" className={`wz-pick${answers[cur.key] === v ? " is-on" : ""}`} onClick={() => commit(cur.key, v, cur.max, false)} data-testid={`pick-${cur.key}-${v}`}>
                    {v === 0 ? "ولا شي" : <bdi dir="ltr">{formatNumber(v)}{i === cur.picks.length - 1 ? "+" : ""}</bdi>}
                  </button>
                ))}
              </div>
              <div className="wz-actions">
                {step > 0 && <button type="button" className="wz-back" onClick={() => setStep((s) => s - 1)}>رجوع</button>}
                <button type="submit" className="wz-next" data-testid="button-wallet-next">التالي <ArrowLeft size={18} aria-hidden /></button>
              </div>
            </form>
          ) : (
            <div className="wz-step">
              <h2 id="wz-q" className="wz-q">وش يهمك أكثر؟</h2>
              <div className="wz-picks wz-picks--focus" role="group" aria-label="وش يهمك أكثر؟">
                {FOCUSES.map((f) => (
                  <button key={f} type="button" className={`wz-pick${focus === f ? " is-on" : ""}`} aria-pressed={focus === f} onClick={() => setFocus(f)} data-testid={`chip-focus-${f}`}>{FOCUS_LABELS[f]}</button>
                ))}
              </div>
              <label className="wz-check">
                <input type="checkbox" checked={islamicOnly} onChange={(e) => onIslamicOnlyChange(e.currentTarget.checked)} data-testid="checkbox-islamic-only" />
                متوافقة مع الشريعة فقط
              </label>
              <div className="wz-actions">
                <button type="button" className="wz-back" onClick={() => setStep((s) => s - 1)}>رجوع</button>
                <button type="button" className="wz-next" onClick={calculate} data-testid="button-design-wallet">احسب كم توفّر <ArrowLeft size={18} aria-hidden /></button>
              </div>
            </div>
          )}
        </section>
      )}

      {asked && (
        <section className="wr" id={RESULT_ID} aria-labelledby="wr-title" aria-busy={plan.isPending || undefined} data-testid="wallet-result">
          <WalletResult
            view={view}
            total={baseTotal}
            saved
            focus={focus}
            count={count}
            pending={plan.isPending}
            error={plan.isError}
            onRetry={() => mutate({ data: { profile: base, size: sizeForCount(count), includeOwnedCards: false } })}
            headingRef={headingRef}
            islamicOnly={islamicOnly}
            onIslamicOnlyChange={onIslamicOnlyChange}
          />
        </section>
      )}
    </>
  );
}

function WalletResult({
  view,
  total,
  saved,
  focus,
  count,
  pending,
  error,
  onRetry,
  headingRef,
  islamicOnly,
  onIslamicOnlyChange,
}: {
  view: WalletView | null;
  total: number;
  saved: boolean;
  focus: WalletFocus;
  count: WalletChoice;
  pending: boolean;
  error: boolean;
  onRetry: () => void;
  headingRef: HeadingRef;
  islamicOnly: boolean;
  onIslamicOnlyChange: (v: boolean) => void;
}) {
  const totalText = `${formatNumber(total)} ريال/شهر`;
  const shownCount = view?.shownCount ?? (count === "auto" ? 2 : count);
  const heading = `محفظتك: ${COUNT_HEADING[shownCount]}${focus === "both" && view?.hasMiles ? " + بطاقة أميال" : ""}`;
  const plan = view?.plan ?? null;
  // The saving: the plan's net value, or for one cash card the engine's net value for it (its fee from the card itself).
  const single = !plan && view?.cards.length === 1 && view.cards[0]?.kind === "cash" ? view.cards[0] : null;
  const saving = plan ? plan.netValue : single ? single.netValue : null;
  const fees = plan ? plan.totalFees : single ? single.card.annualFee : null;

  return (
    <>
      {saving != null && !view?.emptyAr && view?.nonIslamic.length === 0 && (
        <div className={`wr-save${pending ? " is-stale" : ""}`} data-testid="wallet-saving">
          <span className="wr-save-label">توفّر تقريباً</span>
          <b data-testid="wallet-net-value">{formatSAR(Math.round(saving))}<small>في السنة</small></b>
          <span className="wr-save-sub">
            بعد الرسوم السنوية{fees != null && <> ({fees === 0 ? "بدون رسوم" : formatSAR(Math.round(fees))})</>}، لصرف {totalText}
            {view?.hasMiles && <>. بطاقة الأميال خارج هذا الرقم</>}
          </span>
        </div>
      )}

      <div className="wr-head">
        <h2 id="wr-title" tabIndex={-1} ref={headingRef}>{heading}</h2>
        {!saved && <p>الأرقام لإنفاق {totalText} موزّع على فئات نموذجية</p>}
      </div>

      {error && (
        <NoticeBox tone="error">
          <div className="space-y-2">
            <p>تعذر حساب المحفظة مؤقتاً.</p>
            <button type="button" className="btn-outline" onClick={onRetry}>إعادة المحاولة</button>
          </div>
        </NoticeBox>
      )}

      {!view && !error && (
        <div className="wr-skeleton" role="status" aria-label="جارٍ حساب محفظتك">
          {Array.from({ length: shownCount }, (_, i) => <div key={i} className="wr-skeleton-box" />)}
        </div>
      )}

      {view && (
        <div className={`wr-body${pending ? " is-stale" : ""}`}>
          {view.nonIslamic.length > 0 ? (
            <NoticeBox>
              <p>
                فلتر الشريعة: المحرك اختار <b>{view.nonIslamic.map((c) => c.nameAr).join("، ")}</b>، وهي غير معلنة كمتوافقة مع الشريعة، وما يقدر يستبعدها من الحساب بعد.{" "}
                <button type="button" className="wd-link" onClick={() => onIslamicOnlyChange(false)}>شِل الفلتر</button> لعرض المحفظة، أو تصفّح البطاقات المتوافقة تحت.
              </p>
            </NoticeBox>
          ) : view.emptyAr ? (
            <NoticeBox>{view.emptyAr}</NoticeBox>
          ) : (
            <>
              {view.chosenNoteAr && <p className="wr-note" data-testid="text-wallet-chosen">{view.chosenNoteAr}</p>}
              {view.smallerNoteAr && <p className="wr-note" data-testid="text-wallet-smaller">{view.smallerNoteAr}</p>}
              <div className="wr-cards" data-testid="wallet-cards">
                {view.cards.map((item, i) => <WalletCardBox key={`${item.kind}-${item.card.id}`} item={item} index={i} />)}
              </div>
            </>
          )}
          <p className="wr-disclaimer">
            الكاش باك من أرقام البنوك المنشورة. قيمة الميل تقدير ريال+ ({MILE_VALUE_HALALA} هللات) وتختلف حسب الوجهة وتوفر المقاعد — مو رقم البنك.
          </p>
          {islamicOnly && view.nonIslamic.length === 0 && <p className="wr-fine">فلتر الشريعة: كل بطاقة هنا يعلن بنكها أنها متوافقة مع الشريعة.</p>}
        </div>
      )}
    </>
  );
}

/**
 * One wallet card as one tidy row (owner's call, 6 Nov 2026 — the catalogue tile with its dark value box was too big
 * here): the card, its role, name and bank; then its value for the visitor on one line; what it earns on and its fee;
 * then «قدّم الآن» and «التفاصيل».
 */
export function WalletCardBox({ item, index }: { item: WalletViewCard; index: number }) {
  const { card } = item;
  const reward = rewardSummary(card);
  const fee = annualFeeFact(card);
  const apply = cardApplyTarget(card);
  const feeText = fee.value === "بدون رسوم" ? "بدون رسوم سنوية" : `رسومها ${fee.value}${fee.sub ? `، ${fee.sub}` : ""}`;

  let value: string;
  let valueSub: string | null = null;
  let earns: string;
  let note = item.noteAr;
  if (item.kind === "miles") {
    value = `${formatNumber(Math.round(item.yearlyMiles))} ميل`;
    valueSub = `≈ ${formatSAR(Math.round(item.estimateSar))} بتقدير ريال+ (${MILE_VALUE_HALALA} هللات للميل)`;
    earns = reward.value ? `الأميال: ${reward.value}` : "أميال";
    const w = item.welcome;
    if (w) {
      const { miles, spendTarget, windowDays } = w.welcome;
      const head = `ترحيب ${formatNumber(miles)} ميل`;
      const line = spendTarget == null
        ? `${head} بدون شرط إنفاق.`
        : windowDays == null
          ? `${head} بشرط إنفاق ${formatSAR(spendTarget)}.`
          : w.reached
            ? `${head} بشرط إنفاق ${formatSAR(spendTarget)} خلال ${formatNumber(windowDays)} يوم، وبصرفك تحققه.`
            : `${head} بشرط إنفاق ${formatSAR(spendTarget)} خلال ${formatNumber(windowDays)} يوم، وبصرفك ما تحققه.`;
      note = note ? `${line} ${note}` : line;
    }
  } else if (item.yearlyRewards != null) {
    const on = categoriesText(item.categories);
    value = formatSAR(Math.round(item.yearlyRewards));
    earns = `${reward.kind === "points" ? "نقاط" : "كاش باك"}${on ? ` على ${on}` : ""}`;
  } else {
    value = formatSAR(Math.round(item.netValue));
    earns = "صافي بعد الرسوم";
  }

  return (
    <article className="wc" data-testid={`wallet-card-${index + 1}`}>
      <Link href={`/cards/${card.slug}`} className="wc-top">
        <span className="wc-art">
          <CardRender size="sm" color={card.cardArtColor} bankName={card.bank.nameAr} bank={card.bank} cardName={card.nameAr} imageUrl={card.imageUrl} network={card.network} tier={card.tier} />
        </span>
        <span className="wc-id">
          <span className="wc-role">{item.roleAr}</span>
          <b className="wc-name">{card.nameAr}</b>
          <span className="wc-bank">{card.bank.shortNameAr || card.bank.nameAr}</span>
        </span>
      </Link>
      <div className="wc-value">
        <span>{item.kind === "miles" ? "تجمع بالسنة" : item.yearlyRewards != null ? "مكافآتها لك بالسنة" : "صافيها لك بالسنة"}</span>
        <strong>{value}</strong>
      </div>
      {valueSub && <p className="wc-line">{valueSub}</p>}
      <p className="wc-line">{earns} · {feeText}</p>
      {note && <p className="wc-line">{note}</p>}
      <div className="wc-actions">
        {apply ? (
          <a href={apply.href} target="_blank" rel="noopener noreferrer" className="wc-apply" onClick={() => trackCardApplyClick(card, APPLY_SOURCE, "apply", apply.destination)} data-testid={`button-wallet-apply-${index + 1}`}>قدّم الآن</a>
        ) : (
          <span className="wc-apply is-off">قدّم من البنك</span>
        )}
        <Link href={`/cards/${card.slug}`} className="wc-more">التفاصيل</Link>
      </div>
    </article>
  );
}
