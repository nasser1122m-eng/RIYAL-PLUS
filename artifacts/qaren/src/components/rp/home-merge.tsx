import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link, useLocation } from "wouter";
import { ArrowLeft, ChevronLeft, ChevronRight, CreditCard as CardIcon, Landmark, Search, ShieldCheck } from "lucide-react";
import { useListBanks, useListLoanProducts, type CreditCard } from "@workspace/api-client-react";
import { INSURANCE_ENABLED, LOANS_ENABLED, HOME_EXTRAS } from "@/lib/features";
import { loanLogoUrl } from "@/lib/loan-brand";
import { groupCards, type CardGroupKey } from "@/lib/card-groups";
import { formatNumber } from "@/lib/format";
import { feeLine } from "@/lib/card-facts";
import { CardRender } from "./primitives";
import { RayyanFace } from "./rayyan-face";
import { AnswerDetails, type KnowReply } from "./rayyan-answer";
import { trackEvent } from "@/lib/analytics";
import "./home-merge.css";
import "./home-quick.css";

/**
 * The merge of the two home designs (owner's call, 6 Nov 2026): the green home keeps its identity — photo, colours,
 * Arabic logo — and takes two working pieces from the indigo twin (/v2): the search with tabs in the hero, and the
 * three boxes under it (lowest personal-finance rates, top cashback cards, the wallet designer).
 */

type Tab = "cards" | "loans" | "insurance";

export function HeroSearch() {
  const [, navigate] = useLocation();
  const [tab, setTab] = useState<Tab>("cards");
  const [q, setQ] = useState("");
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const term = q.trim();
    if (tab === "cards") navigate(term ? `/cards?q=${encodeURIComponent(term)}` : "/cards");
    else if (tab === "loans") navigate("/loans");
  };
  const tabBtn = (key: Tab, label: string, Icon: typeof CardIcon, disabled = false) => (
    <button type="button" role="tab" aria-selected={tab === key} className={tab === key ? "is-on" : ""} disabled={disabled} onClick={() => setTab(key)} data-testid={`tab-hero-${key}`}>
      <Icon size={17} aria-hidden />{label}{disabled && <em>قريباً</em>}
    </button>
  );
  return (
    <form className={`hm-search is-${tab}`} onSubmit={submit} role="search" aria-label="قارن">
      <div className="hm-tabs" role="tablist">
        {tabBtn("cards", "البطاقات", CardIcon)}
        {tabBtn("loans", "التمويل", Landmark)}
        {tabBtn("insurance", "التأمين", ShieldCheck, !INSURANCE_ENABLED)}
      </div>
      <div className="hm-row">
        {tab === "cards" ? (
          <label className="hm-field">
            <Search size={19} aria-hidden />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="اسم البطاقة أو البنك" aria-label="ابحث عن بطاقة" data-testid="input-hero-search" />
          </label>
        ) : (
          <p className="hm-hint">قل لنا الراتب والمبلغ، ونرتّب لك عروض البنوك بالقسط والتكلفة الكاملة.</p>
        )}
        <button type="submit" className="hm-go" aria-label={tab === "loans" ? "قارن عروض التمويل" : "قارن الآن"} data-testid="button-hero-compare"><span className="hm-go-label">{tab === "loans" ? "قارن عروض التمويل" : "قارن الآن"}</span> <ArrowLeft size={18} aria-hidden /></button>
      </div>
    </form>
  );
}

/** The monthly amounts offered as one-tap answers; the field takes any other, or a question. */
const SPEND_CHIPS = [3000, 5000, 8000, 12000];
/** Questions offered under the field: they show the box answers more than a number. */
const ASK_CHIPS = ["أي بطاقة أقل رسوم عملة برا؟", "عندي 50 ألف ميل الفرسان وين أروح؟", "أي بطاقة فيها صالات مطارات؟"];
const COUNT_AR: Record<number, string> = { 2: "بطاقتين", 3: "ثلاث بطاقات" };
const PREF_AR: Record<string, string> = { cash: "كاش باك", miles: "أميال", points: "نقاط" };

interface QuickPick {
  card: { id: number; slug: string; nameAr: string; bankNameAr: string | null; imageUrl: string | null; imageAltAr: string | null; cardArtColor: string; applyUrl: string | null };
  rewards: { kind: "cash" | "miles" | "points"; unitAr: string; firstYearUnits: number; annualFee: number | null; firstYearFee: number | null; netFirstYear: number | null; netYearly: number | null; firstYearSarHigh?: number | null };
}
interface QuickPlan {
  kind: "plan";
  spend: { monthlyTotal: number } & Record<string, number>;
  preference: "cash" | "miles" | "points" | "best";
  filters: { noFee?: boolean; islamicOnly?: boolean };
  mixAr: string | null;
  picks: QuickPick[];
  wallet: { size: number; gainTwoYears: number } | null;
  summaryAr: string;
}
type QuickResult = QuickPlan | ({ kind: "answer" } & KnowReply);

export interface Quick {
  state: "idle" | "loading" | "done" | "error";
  /** What the visitor typed or tapped for the result on screen. */
  asked: string;
  result: QuickResult | null;
  ask: (text: string) => void;
  clear: () => void;
}

/** One question or one spend at a time; a newer request replaces an older one still on its way. */
export function useQuick(): Quick {
  const [state, setState] = useState<Quick["state"]>("idle");
  const [asked, setAsked] = useState("");
  const [result, setResult] = useState<QuickResult | null>(null);
  const turn = useRef(0);
  const ask = useCallback((raw: string) => {
    const text = raw.trim();
    if (!text) return;
    const mine = ++turn.current;
    setAsked(text);
    setState("loading");
    fetch("/api/advisor/quick", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: text.slice(0, 300) }) })
      .then((r) => (r.ok ? (r.json() as Promise<QuickResult>) : Promise.reject(new Error(String(r.status)))))
      .then((data) => {
        if (mine !== turn.current) return;
        setResult(data);
        setState("done");
        trackEvent("home_quick", data.kind === "plan" ? { kind: "plan", picks: data.picks.length } : { kind: "answer", topic: data.topic, source: data.source });
      })
      .catch(() => {
        if (mine !== turn.current) return;
        setResult(null);
        setState("error");
      });
  }, []);
  const clear = useCallback(() => {
    turn.current++;
    setState("idle");
    setResult(null);
    setAsked("");
  }, []);
  return { state, asked, result, ask, clear };
}

const HERO_INPUT_ID = "hm-ask-input";
/** Read by the Rayyan page («/rayyan?from=home»). */
const RAYYAN_HANDOFF_KEY = "rp-rayyan-handoff";

/**
 * The hero of the cards website: one box that takes the monthly spend or any question about cards. The answer is
 * drawn right under the hero by <QuickAnswer>, on the same screen; the full conversation is one tap further.
 */
export function HeroStarter({ quick }: { quick: Quick }) {
  const [text, setText] = useState("");
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (text.trim()) quick.ask(text);
    else document.getElementById(HERO_INPUT_ID)?.focus();
  };
  const tap = (value: string) => {
    setText(value);
    quick.ask(value);
  };
  const busy = quick.state === "loading";
  return (
    <form className="hm-search hm-starter" onSubmit={submit} aria-labelledby="hm-starter-q">
      <p className="hm-q" id="hm-starter-q">كم تصرف على بطاقتك بالشهر؟</p>
      <div className="hm-tabs" role="group" aria-label="مبالغ جاهزة">
        {SPEND_CHIPS.map((n) => (
          <button key={n} type="button" className={quick.asked === formatNumber(n) ? "is-on" : ""} aria-pressed={quick.asked === formatNumber(n)} onClick={() => tap(formatNumber(n))} disabled={busy} data-testid={`chip-hero-spend-${n}`}>
            <bdi dir="ltr">{formatNumber(n)}</bdi>
          </button>
        ))}
      </div>
      <div className="hm-row">
        <label className="hm-field">
          <input
            id={HERO_INPUT_ID}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="اكتب المبلغ، أو اسأل عن أي بطاقة"
            enterKeyHint="go"
            maxLength={300}
            aria-label="صرفك الشهري بالريال، أو سؤالك عن البطاقات"
            data-testid="input-hero-spend"
          />
        </label>
        <button type="submit" className="hm-go" aria-label="اسأل ريال بلس" disabled={busy} data-testid="button-hero-start">
          <span className="hm-go-label">{busy ? "لحظة…" : "احسب لي"}</span> <ArrowLeft size={18} aria-hidden />
        </button>
      </div>
      <div className="hm-asks" role="group" aria-label="أو اسأل ريال بلس">
        {ASK_CHIPS.map((q) => (
          <button key={q} type="button" onClick={() => tap(q)} disabled={busy} data-testid="chip-hero-ask">
            {q}
          </button>
        ))}
      </div>
    </form>
  );
}

const sar = (n: number) => `${formatNumber(Math.round(n))} ر.س`;
const twoYears = (r: QuickPick["rewards"]) => (r.netFirstYear ?? 0) + (r.netYearly ?? r.netFirstYear ?? 0);
const feeAr = (r: QuickPick["rewards"]) =>
  r.annualFee == null ? "رسومها السنوية غير معلنة" : r.annualFee === 0 ? "بدون رسوم سنوية" : r.firstYearFee === 0 ? `أول سنة مجانية، بعدها ${sar(r.annualFee)} بالسنة` : `رسومها ${sar(r.annualFee)} بالسنة`;

function Art({ card }: { card: QuickPick["card"] }) {
  return (
    <div className="hq-art" style={{ background: card.cardArtColor }}>
      {card.imageUrl ? <img src={card.imageUrl} alt={card.imageAltAr ?? card.nameAr} loading="lazy" /> : null}
    </div>
  );
}

function PlanAnswer({ plan }: { plan: QuickPlan }) {
  const [top, ...others] = plan.picks;
  const about = [PREF_AR[plan.preference], plan.filters.noFee ? "بدون رسوم سنوية" : null, plan.filters.islamicOnly ? "متوافقة مع الشريعة" : null].filter(Boolean).join("، ");
  const handOver = () => {
    try {
      window.sessionStorage.setItem(RAYYAN_HANDOFF_KEY, JSON.stringify({ spend: plan.spend, preference: plan.preference, filters: plan.filters }));
    } catch {
      /* private mode: Rayyan asks the spend again */
    }
    trackEvent("home_quick_continue", { kind: "plan" });
  };
  return (
    <>
      <p className="hq-lead">
        على صرف <b>{sar(plan.spend.monthlyTotal)}</b> بالشهر{about ? ` (${about})` : ""}:
      </p>
      {top ? (
        <div className="hq-plan">
          <article className="hq-top" data-testid="home-quick-top">
            <Art card={top.card} />
            <div className="hq-top-name">
              <span className="hq-tag">الأعلى على سنتين بعد الرسوم</span>
              <h3>{top.card.nameAr}</h3>
              {top.card.bankNameAr ? <p>{top.card.bankNameAr}</p> : null}
            </div>
            <p className="hq-figure">
              <b>{sar(twoYears(top.rewards))}</b>
              <span>
                يبقى لك على سنتين بعد الرسوم{top.rewards.firstYearSarHigh != null ? " بأقل تقدير" : ""}
                {top.rewards.netFirstYear != null ? `، منها ${sar(top.rewards.netFirstYear)} أول سنة` : ""}
              </span>
            </p>
            <p className="hq-fee">
              {top.rewards.kind !== "cash" ? `تجمع ${formatNumber(top.rewards.firstYearUnits)} ${top.rewards.unitAr} أول سنة. ` : ""}
              {feeAr(top.rewards)}.
            </p>
            <Link className="hq-link" href={`/cards/${top.card.slug}`}>
              صفحة البطاقة <ArrowLeft size={15} aria-hidden />
            </Link>
          </article>
          <div className="hq-side">
            {others.length > 0 ? (
              <ul className="hq-others">
                {others.map((p, i) => (
                  <li key={p.card.id}>
                    <Art card={p.card} />
                    <div>
                      <span>{i === 0 ? "الخيار الثاني" : "الخيار الثالث"}</span>
                      <Link href={`/cards/${p.card.slug}`}>{p.card.nameAr}</Link>
                      <p>
                        {p.card.bankNameAr ? `${p.card.bankNameAr}، ` : ""}يبقى لك {sar(twoYears(p.rewards))} على سنتين
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            ) : null}
            {plan.wallet ? (
              <p className="hq-note">
                ولو قسّمت صرفك على {COUNT_AR[plan.wallet.size] ?? "أكثر من بطاقة"} يزيد لك <b>{sar(plan.wallet.gainTwoYears)}</b> على سنتين. ريال بلس يوريك التقسيم.
              </p>
            ) : null}
            {plan.mixAr ? <p className="hq-note">{plan.mixAr}</p> : null}
          </div>
        </div>
      ) : (
        <p className="hq-text">{plan.summaryAr}</p>
      )}
      <div className="hq-actions">
        <Link className="hq-go" href="/rayyan?from=home" onClick={handOver} data-testid="link-home-quick-continue">
          كمّل مع ريال بلس <ArrowLeft size={17} aria-hidden />
        </Link>
        <p>الأرقام تقديرية من بيانات البنوك المنشورة، تأكد من البنك قبل ما تقدّم.</p>
      </div>
    </>
  );
}

/** Rayyan's answer to the hero box, drawn right under the hero. Nothing is drawn until something is asked. */
export function QuickAnswer({ quick }: { quick: Quick }) {
  const ref = useRef<HTMLElement>(null);
  const { state, result } = quick;
  useEffect(() => {
    if (state === "idle") return;
    // Bring the answer under the header without losing the hero completely on a tall screen.
    ref.current?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
  }, [state, result]);
  if (state === "idle") return null;
  const again = () => {
    quick.clear();
    const input = document.getElementById(HERO_INPUT_ID) as HTMLInputElement | null;
    input?.scrollIntoView({ block: "center" });
    input?.focus();
  };
  return (
    <section className="hf-wrap hq" ref={ref} aria-live="polite" aria-busy={state === "loading"} data-testid="home-quick">
      <div className="hq-card">
        <header className="hq-head">
          <RayyanFace size={36} thinking={state === "loading"} />
          <div>
            <h2>ريال بلس</h2>
            <p>«{quick.asked}»</p>
          </div>
          <button type="button" className="hq-close" onClick={again} data-testid="button-home-quick-again">
            سؤال جديد
          </button>
        </header>
        {state === "loading" ? <p className="hq-text hq-wait">لحظة، أحسبها لك…</p> : null}
        {state === "error" ? <p className="hq-text">صار خلل وأنا أجاوب. جرّب مرة ثانية.</p> : null}
        {state === "done" && result?.kind === "plan" ? <PlanAnswer plan={result} /> : null}
        {state === "done" && result?.kind === "answer" ? (
          <>
            <p className="hq-text" data-testid="home-quick-text">{result.answerAr}</p>
            <AnswerDetails reply={result} onCard={(slug) => trackEvent("home_quick_card", { card: slug })} />
            {result.suggestions.length > 0 || result.askSpend ? (
              <div className="hq-chips">
                {result.askSpend ? (
                  <button type="button" className="is-main" onClick={again}>
                    احسبها على صرفي
                  </button>
                ) : null}
                {result.suggestions.map((s) => (
                  <button type="button" key={s} onClick={() => quick.ask(s)}>
                    {s}
                  </button>
                ))}
              </div>
            ) : null}
            <div className="hq-actions">
              <Link className="hq-go" href={`/rayyan?q=${encodeURIComponent(quick.asked)}`} onClick={() => trackEvent("home_quick_continue", { kind: "answer" })} data-testid="link-home-quick-continue">
                كمّل مع ريال بلس <ArrowLeft size={17} aria-hidden />
              </Link>
            </div>
          </>
        ) : null}
      </div>
    </section>
  );
}

const face = (c: CreditCard) => <CardRender size="sm" color={c.cardArtColor} bankName={c.bank.nameAr} bank={c.bank} cardName={c.nameAr} imageUrl={c.imageUrl} network={c.network} tier={c.tier} />;

/** One box of the trio: the first five cards of a group, one at a time, in the cards page's own order. */
function TopCards({ cards, groupKey, title }: { cards: CreditCard[]; groupKey: CardGroupKey; title: string }) {
  const [pick, setPick] = useState(0);
  // Same order and criterion as the cards page's row for this group.
  const group = useMemo(() => groupCards(cards).find((g) => g.group.key === groupKey), [cards, groupKey]);
  const featured = (group?.cards ?? []).slice(0, 5);
  const shown = featured.length ? featured[pick % featured.length] : undefined;
  return (
    <article className="hm-box" data-testid={`box-home-top-${groupKey}`}>
      <header className="hm-box-head"><h2>{title}</h2><Link href={`/cards?group=${groupKey}`} className="hm-more">الكل <ArrowLeft size={15} aria-hidden /></Link></header>
      {shown && group && (
        <div className="hm-feat">
          <button type="button" className="hm-arrow" aria-label="البطاقة السابقة" onClick={() => setPick((p) => (p + featured.length - 1) % featured.length)}><ChevronRight size={19} /></button>
          <Link href={`/cards/${shown.slug}`} className="hm-feat-body" data-testid={groupKey === "cashback" ? "link-home-featured-card" : `link-home-featured-${groupKey}`}>
            <span className="hm-feat-art">{face(shown)}</span>
            <span className="hm-feat-name">{shown.nameAr}</span>
            <span className="hm-feat-facts"><bdi dir="auto">{group.group.pill(shown)}</bdi><small>{feeLine(shown)}</small></span>
          </Link>
          <button type="button" className="hm-arrow" aria-label="البطاقة التالية" onClick={() => setPick((p) => (p + 1) % featured.length)}><ChevronLeft size={19} /></button>
        </div>
      )}
      <p className="hm-crit">{group?.group.criterion}</p>
    </article>
  );
}

export function HomeTrio({ cards }: { cards: CreditCard[] }) {
  const { data: loans } = useListLoanProducts({ limit: 100 }, { query: { enabled: LOANS_ENABLED, queryKey: ["/api/loans", "home-trio"] } });
  const { data: banks } = useListBanks({ query: { enabled: LOANS_ENABLED, queryKey: ["/api/banks", "home-trio"] } });

  const topLoans = useMemo(
    () => (loans ?? []).filter((l) => l.type === "personal" && l.aprMin != null).sort((a, b) => (a.aprMin ?? 99) - (b.aprMin ?? 99)).slice(0, 3),
    [loans],
  );

  return (
    <section className={`hf-wrap hm-trio${LOANS_ENABLED ? "" : " hm-trio--cards"}`} aria-label="ابدأ من هنا">
      {LOANS_ENABLED && <article className="hm-box">
        <header className="hm-box-head"><h2>أقل نسب التمويل الشخصي</h2><Link href="/loans" className="hm-more">الكل <ArrowLeft size={15} aria-hidden /></Link></header>
        <div className="hm-loans">
          {topLoans.map((l, i) => {
            const logo = loanLogoUrl(l, banks);
            return (
              <Link key={l.id} href={`/loans/${l.slug}`} className="hm-loan" data-testid={`link-home-loan-${l.slug}`}>
                {i === 0 && <span className="hm-flag">الأقل نسبة</span>}
                <span className="hm-loan-logo">{logo ? <img src={logo} alt="" loading="lazy" /> : <b>{l.providerNameAr.charAt(0)}</b>}</span>
                <span className="hm-loan-name">{l.providerNameAr}</span>
                <span className="hm-loan-label">نسبة تبدأ من</span>
                <strong><span className="hm-from">من </span><bdi dir="ltr">{l.aprMin}%</bdi></strong>
              </Link>
            );
          })}
        </div>
        <p className="hm-crit">مرتبة بأقل نسبة سنوية معلنة</p>
      </article>}

      <TopCards cards={cards} groupKey="cashback" title="أعلى بطاقات الكاش باك" />
      {!LOANS_ENABLED && <TopCards cards={cards} groupKey="miles" title="أعلى بطاقات الأميال" />}
      {/* The hero box is the wallet designer now, so its place goes to a third kind of card. */}
      {!HOME_EXTRAS && !LOANS_ENABLED && <TopCards cards={cards} groupKey="no_fee" title="أعلى البطاقات بدون رسوم سنوية" />}

      {(HOME_EXTRAS || LOANS_ENABLED) && <article className="hm-box hm-box--wallet">
        <img src={`${import.meta.env.BASE_URL}images/riyal-illus/wallet.webp`} alt="" className="hm-wallet-art" loading="lazy" />
        <div className="hm-wallet-text">
          <h2>صمّم محفظتك</h2>
          <p>ريال بلس يسولف معك عن صرفك، ويحسب لك كم ترجّع لك كل بطاقة بالسنة.</p>
        </div>
        <Link href="/rayyan" className="hm-wallet-cta" data-testid="link-home-design-wallet">ابدأ الحين <ArrowLeft size={18} aria-hidden /></Link>
      </article>}
    </section>
  );
}
