import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "wouter";
import { ArrowLeft, RotateCcw, Send } from "lucide-react";
import { usePageMeta } from "@/lib/page-meta";
import { trackEvent } from "@/lib/analytics";
import "@/components/rp/rayyan.css";

/**
 * «صمّم محفظتك مع ريّان» — the wallet designer as a conversation (owner, 9 Nov 2026).
 * Rayyan asks the monthly total (never the salary), where most of it goes and how much,
 * and what the visitor wants back; the server engine ranks the cards and works out the riyals,
 * miles or points with the welcome bonus. Typed answers are read by the language model when it is
 * connected, by a built-in number reader otherwise. Nothing the visitor types is stored.
 */

type CatKey = "dining" | "groceries" | "fuel" | "online" | "shopping" | "travel" | "international";
type Pref = "cash" | "miles" | "points" | "best";
type Step = "total" | "cats" | "amount" | "pref" | "loading" | "result";

const CATS: { key: CatKey; label: string; ask: string; share: number }[] = [
  { key: "dining", label: "مطاعم وكافيهات", ask: "المطاعم والكافيهات", share: 0.15 },
  { key: "groceries", label: "بقالة وسوبرماركت", ask: "البقالة", share: 0.2 },
  { key: "fuel", label: "بنزين", ask: "البنزين", share: 0.08 },
  { key: "online", label: "أونلاين وتوصيل", ask: "التسوّق أونلاين والتوصيل", share: 0.12 },
  { key: "shopping", label: "ملابس ومولات", ask: "الملابس والمولات", share: 0.12 },
  { key: "travel", label: "طيران وفنادق", ask: "حجوزات الطيران والفنادق", share: 0.12 },
  { key: "international", label: "صرف برا السعودية", ask: "الصرف برا السعودية", share: 0.08 },
];
const CAT_BY_KEY = Object.fromEntries(CATS.map((c) => [c.key, c])) as Record<CatKey, (typeof CATS)[number]>;

const PREFS: { key: Pref; label: string }[] = [
  { key: "cash", label: "كاش باك" },
  { key: "miles", label: "أميال للسفر" },
  { key: "points", label: "نقاط" },
  { key: "best", label: "الأعلى قيمة" },
];
const PREF_LABEL = Object.fromEntries(PREFS.map((p) => [p.key, p.label])) as Record<Pref, string>;

const TOTAL_CHIPS = [3000, 5000, 8000, 12000, 20000];
const TOTAL_MIN = 1000;
const TOTAL_MAX = 50000;

const fmt = (n: number) => Math.round(n).toLocaleString("en-US");
const sar = (n: number) => `${fmt(n)} ر.س`;
const roundTo = (n: number, step: number) => Math.round(n / step) * step;

interface Msg {
  id: number;
  from: "bot" | "me";
  text: string;
}

interface CardFace {
  id: number;
  slug: string;
  nameAr: string;
  imageUrl: string | null;
  imageAltAr: string | null;
  cardArtColor: string;
  applyUrl: string | null;
  bankNameAr: string | null;
}

interface Rewards {
  kind: "cash" | "miles" | "points";
  unitAr: string;
  programAr: string | null;
  yearlyUnits: number;
  welcomeUnits: number;
  welcomeCashSar: number;
  welcomeAr: string | null;
  welcomeReached: boolean | null;
  firstYearUnits: number;
  unitValueSar: number | null;
  valueBasisAr: string | null;
  yearlySar: number | null;
  firstYearSar: number | null;
  annualFee: number | null;
  firstYearFee: number | null;
  netFirstYear: number | null;
  netYearly: number | null;
  topCategoryAr: string | null;
  bestUseAr: string | null;
  missingAr: string | null;
}

interface PlanResponse {
  picks: { card: CardFace; rewards: Rewards }[];
  unvaluedCount: number;
  summaryAr: string;
  aiUsed: boolean;
  disclaimerAr: string;
}

interface Parsed {
  monthlyTotal?: number | null;
  categories?: CatKey[];
  amounts?: Partial<Record<CatKey, number>>;
  preference?: Pref | null;
  clarifyAr?: string | null;
}

async function post<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`/api/advisor/${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(String(res.status));
  return (await res.json()) as T;
}

/** Rayyan's face: dark on light pages, lime on the dark header. */
function RayyanFace({ size = 40, onDark = false }: { size?: number; onDark?: boolean }) {
  const bg = onDark ? "var(--rp-lime)" : "var(--rp-green-900)";
  const fg = onDark ? "var(--rp-green-900)" : "#fff";
  const smile = onDark ? "var(--rp-green-900)" : "var(--rp-lime)";
  return (
    <svg className="ry-face" width={size} height={size} viewBox="0 0 40 40" aria-hidden>
      <circle cx="20" cy="20" r="20" fill={bg} />
      <circle cx="14" cy="17" r="2.6" fill={fg} />
      <circle cx="26" cy="17" r="2.6" fill={fg} />
      <path d="M12.5 24.5c2.2 3.2 12.8 3.2 15 0" stroke={smile} strokeWidth="2.6" strokeLinecap="round" fill="none" />
    </svg>
  );
}

function ResultCard({ card, r, rank }: { card: CardFace; r: Rewards; rank: number }) {
  const welcomeLine =
    r.welcomeUnits > 0 || r.welcomeCashSar > 0
      ? [r.welcomeUnits > 0 ? `${fmt(r.welcomeUnits)} ${r.unitAr} ترحيبية` : null, r.welcomeCashSar > 0 ? `${sar(r.welcomeCashSar)} كاش باك ترحيبي` : null].filter(Boolean).join(" و")
      : null;
  return (
    <article className="ry-card" data-testid={`rayyan-pick-${rank}`}>
      <header className="ry-card-head">
        <div className="ry-card-art" style={{ background: card.cardArtColor }}>
          {card.imageUrl ? <img src={card.imageUrl} alt={card.imageAltAr ?? card.nameAr} loading="lazy" /> : null}
        </div>
        <div className="ry-card-name">
          {rank === 1 ? <span className="ry-badge">الأفضل لك حسب صافي أول سنة</span> : <span className="ry-rank">الخيار {rank === 2 ? "الثاني" : "الثالث"}</span>}
          <h3>{card.nameAr}</h3>
          {card.bankNameAr ? <p>{card.bankNameAr}</p> : null}
        </div>
      </header>

      <div className="ry-figure">
        {r.kind === "cash" ? (
          <>
            <b>{sar(r.yearlyUnits)}</b>
            <span>كاش باك بالسنة</span>
          </>
        ) : (
          <>
            <b>
              {fmt(r.firstYearUnits)} {r.unitAr}
            </b>
            <span>أول سنة{r.welcomeUnits > 0 ? ` (منها ${fmt(r.welcomeUnits)} ترحيبية)` : ""}</span>
          </>
        )}
      </div>

      {r.kind !== "cash" && r.firstYearSar != null ? (
        <p className="ry-worth">
          تعادل تقريباً <b>{sar(r.firstYearSar)}</b>
          {r.kind === "miles" ? " لو استخدمتها للسفر" : ""}
          {r.valueBasisAr ? <span className="ry-basis">{r.valueBasisAr}</span> : null}
        </p>
      ) : null}
      {r.missingAr ? <p className="ry-worth ry-missing">{r.missingAr}</p> : null}

      <dl className="ry-facts">
        {r.kind !== "cash" ? (
          <div>
            <dt>من صرفك بالسنة</dt>
            <dd>
              {fmt(r.yearlyUnits)} {r.unitAr}
            </dd>
          </div>
        ) : null}
        {welcomeLine ? (
          <div>
            <dt>العرض الترحيبي</dt>
            <dd>{welcomeLine}</dd>
          </div>
        ) : r.welcomeAr && r.welcomeReached === false ? (
          <div>
            <dt>العرض الترحيبي</dt>
            <dd>صرفك ما يوصل شرطه، فما حسبناه</dd>
          </div>
        ) : null}
        <div>
          <dt>الرسوم السنوية</dt>
          <dd>{r.annualFee == null ? "غير معلنة" : r.annualFee === 0 ? "بدون رسوم" : `${sar(r.annualFee)}${r.firstYearFee === 0 ? "، السنة الأولى مجانية" : ""}`}</dd>
        </div>
        {r.netFirstYear != null ? (
          <div className="ry-net">
            <dt>يبقى لك أول سنة بعد الرسوم</dt>
            <dd>{sar(r.netFirstYear)}</dd>
          </div>
        ) : null}
        {r.topCategoryAr ? (
          <div>
            <dt>أكثر شي يكسبك منه</dt>
            <dd>{r.topCategoryAr}</dd>
          </div>
        ) : null}
      </dl>

      {r.bestUseAr ? (
        <p className="ry-use">
          <b>أفضل طريقة تستفيد منها: </b>
          {r.bestUseAr}
        </p>
      ) : null}

      <div className="ry-actions">
        {card.applyUrl ? (
          <a className="ry-apply" href={card.applyUrl} target="_blank" rel="noopener noreferrer" onClick={() => trackEvent("rayyan_apply_click", { card: card.slug, rank })}>
            قدّم الآن
          </a>
        ) : null}
        <Link className="ry-more" href={`/cards/${card.slug}`}>
          التفاصيل <ArrowLeft size={16} aria-hidden />
        </Link>
      </div>
    </article>
  );
}

export default function RayyanAdvisor() {
  usePageMeta({
    title: "صمّم محفظتك مع ريّان",
    description: "ريّان يسألك عن صرفك الشهري ويحسب لك كم ترجع لك كل بطاقة بالريال، مع الأميال والنقاط الترحيبية. بدون راتب وبدون تسجيل.",
  });

  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [typing, setTyping] = useState(false);
  const [step, setStep] = useState<Step>("total");
  const [total, setTotal] = useState(8000);
  const [picked, setPicked] = useState<CatKey[]>([]);
  const [queue, setQueue] = useState<CatKey[]>([]);
  const [amounts, setAmounts] = useState<Partial<Record<CatKey, number>>>({});
  const [amountDraft, setAmountDraft] = useState(0);
  const [pref, setPref] = useState<Pref>("best");
  const [plan, setPlan] = useState<PlanResponse | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [aiOn, setAiOn] = useState(false);
  const nextId = useRef(1);
  const bottom = useRef<HTMLDivElement>(null);
  const started = useRef(false);

  const say = useCallback((from: Msg["from"], body: string) => {
    setMsgs((m) => [...m, { id: nextId.current++, from, text: body }]);
  }, []);

  /** Bot lines arrive one after another with a short «typing» pause. */
  const botSay = useCallback(
    async (...lines: string[]) => {
      for (const line of lines) {
        setTyping(true);
        await new Promise((r) => setTimeout(r, Math.min(900, 350 + line.length * 6)));
        setTyping(false);
        say("bot", line);
      }
    },
    [say],
  );

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    fetch("/api/advisor/status")
      .then((r) => (r.ok ? r.json() : { ai: false }))
      .then((s: { ai?: boolean }) => setAiOn(Boolean(s.ai)))
      .catch(() => setAiOn(false));
    void botSay("هلا! أنا ريّان. أحسب لك كم ترجع لك كل بطاقة بالريال، بدون ما أسألك عن راتبك.", "أول سؤال: كم مجموع اللي تصرفه على البطاقة بالشهر تقريباً؟");
    trackEvent("rayyan_start", {});
  }, [botSay]);

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [msgs, typing, step]);

  const named = useMemo(() => Object.values(amounts).reduce((s, v) => s + (v ?? 0), 0), [amounts]);
  const remaining = Math.max(0, total - named);

  // -------------------------------------------------- step transitions

  const askPref = useCallback(async () => {
    setStep("pref");
    await botSay("آخر سؤال: وش تحب ترجع لك البطاقة؟");
  }, [botSay]);

  const askAmount = useCallback(
    async (key: CatKey, left: number) => {
      const suggested = Math.min(left, roundTo(total * CAT_BY_KEY[key].share, 50));
      setAmountDraft(suggested);
      setStep("amount");
      await botSay(`كم تقريباً تصرف على ${CAT_BY_KEY[key].ask} بالشهر؟`);
    },
    [botSay, total],
  );

  const goNextAmount = useCallback(
    async (rest: CatKey[], current: Partial<Record<CatKey, number>>) => {
      setQueue(rest);
      const used = Object.values(current).reduce((s, v) => s + (v ?? 0), 0);
      if (rest.length === 0) {
        const other = Math.max(0, total - used);
        if (other > 0) await botSay(`تمام، والباقي ${sar(other)} أحسبه على باقي مصاريفك.`);
        await askPref();
        return;
      }
      await askAmount(rest[0], Math.max(0, total - used));
    },
    [askAmount, askPref, botSay, total],
  );

  const confirmTotal = useCallback(
    async (value: number) => {
      const v = Math.min(TOTAL_MAX * 10, Math.max(TOTAL_MIN, Math.round(value)));
      setTotal(v);
      say("me", `${sar(v)} بالشهر`);
      setStep("cats");
      await botSay("حلو. وين يروح أغلب صرفك؟ اختر اللي ينطبق عليك.");
    },
    [botSay, say],
  );

  const confirmCats = useCallback(
    async (keys: CatKey[], preset: Partial<Record<CatKey, number>> = {}) => {
      if (keys.length === 0) {
        say("me", "صرفي متوزّع على كل شي");
        // No answer per category: spread with the usual Saudi mix so category rates still count.
        const spread: Partial<Record<CatKey, number>> = {};
        for (const c of CATS) spread[c.key] = roundTo(total * c.share * 0.8, 50);
        setAmounts(spread);
        setPicked([]);
        await botSay("ولا يهمك، وزّعته لك على المصاريف المعتادة.");
        await askPref();
        return;
      }
      setPicked(keys);
      say("me", keys.map((k) => CAT_BY_KEY[k].label).join("، "));
      const known: Partial<Record<CatKey, number>> = {};
      let used = 0;
      for (const k of keys) {
        const v = preset[k];
        if (v != null && used + v <= total) {
          known[k] = v;
          used += v;
        }
      }
      setAmounts(known);
      const rest = keys.filter((k) => known[k] == null);
      await goNextAmount(rest, known);
    },
    [askPref, botSay, goNextAmount, say, total],
  );

  const confirmAmount = useCallback(
    async (value: number) => {
      const key = queue[0];
      if (!key) return;
      const v = Math.min(remaining, Math.max(0, roundTo(value, 10)));
      say("me", `${CAT_BY_KEY[key].label}: ${sar(v)}`);
      const next = { ...amounts, [key]: v };
      setAmounts(next);
      await goNextAmount(queue.slice(1), next);
    },
    [amounts, goNextAmount, queue, remaining, say],
  );

  const runPlan = useCallback(
    async (p: Pref, spendAmounts: Partial<Record<CatKey, number>>, monthly: number) => {
      setPref(p);
      setStep("loading");
      setTyping(true);
      try {
        const body = {
          preference: p,
          spend: {
            monthlyTotal: monthly,
            ...Object.fromEntries(CATS.map((c) => [c.key, spendAmounts[c.key] ?? 0])),
          },
        };
        const res = await post<PlanResponse>("plan", body);
        setTyping(false);
        setPlan(res);
        say("bot", res.summaryAr);
        if (p === "points" && res.unvaluedCount > 0) {
          say("bot", `وفيه ${fmt(res.unvaluedCount)} بطاقة نقاط ثانية بنوكها ما تنشر كم تساوي النقطة بالريال، فما رتّبتها عشان ما أعطيك رقم مو أكيد.`);
        }
        if (res.picks.length > 0) say("bot", "الأرقام تقديرية من بيانات البنوك المنشورة، تأكد من البنك قبل ما تقدّم.");
        setStep("result");
        trackEvent("rayyan_result", { preference: p, picks: res.picks.length, ai: res.aiUsed });
      } catch {
        setTyping(false);
        say("bot", "صار خلل وأنا أحسب، جرّب مرة ثانية.");
        setStep("pref");
      }
    },
    [say],
  );

  const choosePref = useCallback(
    async (p: Pref) => {
      say("me", PREF_LABEL[p]);
      await runPlan(p, amounts, total);
    },
    [amounts, runPlan, say, total],
  );

  const restart = useCallback(async () => {
    setPlan(null);
    setAmounts({});
    setPicked([]);
    setQueue([]);
    setStep("total");
    say("me", "ابدأ من جديد");
    await botSay("يلا نبدأ. كم مجموع اللي تصرفه على البطاقة بالشهر تقريباً؟");
  }, [botSay, say]);

  // -------------------------------------------------- typed answers

  const sendText = useCallback(async () => {
    const value = text.trim();
    if (!value || busy) return;
    setText("");
    setBusy(true);
    try {
      if (step === "result") {
        say("me", value);
        if (!aiOn) {
          await botSay("الأسئلة الحرّة تشتغل قريب. الحين تقدر تغيّر نوع المكافأة أو تبدأ من جديد من الأزرار.");
          return;
        }
        setTyping(true);
        const res = await post<{ answerAr: string | null }>("ask", {
          question: value,
          preference: pref,
          spend: { monthlyTotal: total, ...Object.fromEntries(CATS.map((c) => [c.key, amounts[c.key] ?? 0])) },
        });
        setTyping(false);
        say("bot", res.answerAr ?? "ما أقدر أجاوب هذا بدقة، تأكد من البنك مباشرة.");
        return;
      }
      const apiStep = step === "cats" ? "categories" : step === "amount" ? "amount" : step === "pref" ? "preference" : "total";
      const res = await post<{ answer: Parsed }>("parse", {
        step: apiStep,
        text: value,
        context: { monthlyTotal: total, category: queue[0] ?? null, picked },
      });
      const a = res.answer ?? {};
      if (step === "total" && a.monthlyTotal) {
        await confirmTotal(a.monthlyTotal);
      } else if (step === "cats" && a.categories && a.categories.length > 0) {
        await confirmCats(a.categories, a.amounts ?? {});
      } else if (step === "amount" && queue[0] && a.amounts?.[queue[0]] != null) {
        await confirmAmount(a.amounts[queue[0]]!);
      } else if (step === "pref" && a.preference) {
        await choosePref(a.preference);
      } else {
        say("me", value);
        await botSay(a.clarifyAr || (step === "cats" ? "ما فهمت عليك، اختر من الأزرار تحت." : "ما فهمت الرقم، اكتبه مثل: 5000، أو اختر من الأزرار."));
      }
    } catch {
      say("me", value);
      await botSay("صار خلل بسيط، اختر من الأزرار تحت.");
    } finally {
      setBusy(false);
      setTyping(false);
    }
  }, [aiOn, amounts, botSay, busy, choosePref, confirmAmount, confirmCats, confirmTotal, picked, pref, queue, say, step, text, total]);

  // -------------------------------------------------- render

  const inputDisabled = typing || busy || step === "loading";
  const placeholder =
    step === "result"
      ? aiOn
        ? "اسأل ريّان عن هالبطاقات…"
        : "اكتب لريّان…"
      : step === "total"
        ? "أو اكتب بكلامك: تقريباً 7 آلاف"
        : step === "cats"
          ? "أو اكتب: مطاعم 2000 وبنزين 500"
          : step === "amount"
            ? "أو اكتب الرقم"
            : "أو اكتب: أبي أميال";

  return (
    <div className="ry-page rp-public" dir="rtl">
      <div className="ry-shell">
        <header className="ry-top">
          <RayyanFace size={48} onDark />
          <div>
            <h1>ريّان</h1>
            <p>يصمّم محفظتك ويحسب لك بالريال، بدون راتب وبدون تسجيل</p>
          </div>
          {msgs.length > 2 ? (
            <button type="button" className="ry-restart" onClick={() => void restart()} disabled={inputDisabled} aria-label="ابدأ من جديد">
              <RotateCcw size={18} aria-hidden />
            </button>
          ) : null}
        </header>

        <section className="ry-chat" aria-live="polite">
          {msgs.map((m) => (
            <div key={m.id} className={`ry-row ry-${m.from}`}>
              {m.from === "bot" ? <RayyanFace size={30} /> : null}
              <p className="ry-bubble">{m.text}</p>
            </div>
          ))}
          {typing ? (
            <div className="ry-row ry-bot">
              <RayyanFace size={30} />
              <p className="ry-bubble ry-typing" aria-label="ريّان يكتب">
                <i />
                <i />
                <i />
              </p>
            </div>
          ) : null}

          {step === "result" && plan ? (
            <div className="ry-results">
              {plan.picks.map((p, i) => (
                <ResultCard key={p.card.id} card={p.card} r={p.rewards} rank={i + 1} />
              ))}
            </div>
          ) : null}
        </section>

        {!typing ? (
          <section className="ry-dock" aria-label="جاوب ريّان">
            {step === "total" ? (
              <>
                <div className="ry-chips">
                  {TOTAL_CHIPS.map((v) => (
                    <button type="button" key={v} className="ry-chip" onClick={() => void confirmTotal(v)} disabled={inputDisabled}>
                      {fmt(v)}
                    </button>
                  ))}
                </div>
                <div className="ry-slider">
                  <label htmlFor="ry-total">
                    <span>أو حدّده بالضبط</span>
                    <b>{sar(total)}</b>
                  </label>
                  <input id="ry-total" type="range" min={TOTAL_MIN} max={TOTAL_MAX} step={500} value={Math.min(total, TOTAL_MAX)} onChange={(e) => setTotal(Number(e.target.value))} />
                  <button type="button" className="ry-go" onClick={() => void confirmTotal(total)} disabled={inputDisabled}>
                    تمام
                  </button>
                </div>
              </>
            ) : null}

            {step === "cats" ? (
              <>
                <div className="ry-chips">
                  {CATS.map((c) => {
                    const on = picked.includes(c.key);
                    return (
                      <button
                        type="button"
                        key={c.key}
                        className={`ry-chip${on ? " is-on" : ""}`}
                        aria-pressed={on}
                        onClick={() => setPicked((p) => (on ? p.filter((k) => k !== c.key) : [...p, c.key]))}
                        disabled={inputDisabled}
                      >
                        {c.label}
                      </button>
                    );
                  })}
                </div>
                <div className="ry-row-actions">
                  <button type="button" className="ry-go" onClick={() => void confirmCats(picked)} disabled={inputDisabled || picked.length === 0}>
                    كمّل
                  </button>
                  <button type="button" className="ry-ghost" onClick={() => void confirmCats([])} disabled={inputDisabled}>
                    صرفي متوزّع على كل شي
                  </button>
                </div>
              </>
            ) : null}

            {step === "amount" && queue[0] ? (
              <>
                <div className="ry-chips">
                  {[500, 1000, 2000, 3000, 5000]
                    .filter((v) => v <= remaining)
                    .map((v) => (
                      <button type="button" key={v} className="ry-chip" onClick={() => void confirmAmount(v)} disabled={inputDisabled}>
                        {fmt(v)}
                      </button>
                    ))}
                </div>
                <div className="ry-slider">
                  <label htmlFor="ry-amount">
                    <span>{CAT_BY_KEY[queue[0]].label}</span>
                    <b>{sar(amountDraft)}</b>
                  </label>
                  <input id="ry-amount" type="range" min={0} max={Math.max(remaining, 50)} step={50} value={Math.min(amountDraft, remaining)} onChange={(e) => setAmountDraft(Number(e.target.value))} />
                  <p className="ry-left">باقي من مجموعك: {sar(remaining)}</p>
                  <button type="button" className="ry-go" onClick={() => void confirmAmount(amountDraft)} disabled={inputDisabled}>
                    تمام
                  </button>
                </div>
              </>
            ) : null}

            {step === "pref" ? (
              <div className="ry-chips ry-chips-big">
                {PREFS.map((p) => (
                  <button type="button" key={p.key} className="ry-chip" onClick={() => void choosePref(p.key)} disabled={inputDisabled}>
                    {p.label}
                  </button>
                ))}
              </div>
            ) : null}

            {step === "result" ? (
              <div className="ry-chips">
                {PREFS.filter((p) => p.key !== pref).map((p) => (
                  <button
                    type="button"
                    key={p.key}
                    className="ry-chip"
                    onClick={() => {
                      say("me", `وش لو ${p.label}؟`);
                      void runPlan(p.key, amounts, total);
                    }}
                    disabled={inputDisabled}
                  >
                    جرّب {p.label}
                  </button>
                ))}
                <button type="button" className="ry-chip ry-chip-quiet" onClick={() => void restart()} disabled={inputDisabled}>
                  ابدأ من جديد
                </button>
              </div>
            ) : null}

            {step !== "loading" ? (
              <form
                className="ry-input"
                onSubmit={(e) => {
                  e.preventDefault();
                  void sendText();
                }}
              >
                <input value={text} onChange={(e) => setText(e.target.value)} placeholder={placeholder} maxLength={300} disabled={inputDisabled} aria-label="اكتب لريّان" />
                <button type="submit" disabled={inputDisabled || text.trim().length === 0} aria-label="إرسال">
                  <Send size={18} aria-hidden />
                </button>
              </form>
            ) : null}
          </section>
        ) : null}
        <div ref={bottom} />
      </div>
    </div>
  );
}
