import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "wouter";
import { ArrowLeft, RotateCcw, Send } from "lucide-react";
import { usePageMeta } from "@/lib/page-meta";
import { trackEvent } from "@/lib/analytics";
import "@/components/rp/rayyan.css";
import { RayyanFace } from "@/components/rp/rayyan-face";
import { AnswerDetails, isKnowReply, type KnowReply } from "@/components/rp/rayyan-answer";
import { cardsAr, effectiveTotal, loadAsked, loadChoice } from "@/lib/my-wallet";
import { NAMES } from "@/lib/names";

/**
 * «صمّم محفظتك مع ريال+» — the wallet designer as a conversation (owner, 9 Nov 2026).
 * Rayyan asks the monthly total (never the salary), where most of it goes and how much,
 * and what the visitor wants back; the server engine ranks the cards and works out the riyals,
 * miles or points with the welcome bonus. Typed answers are read by the language model when it is
 * connected, by a built-in number reader otherwise. Nothing the visitor types is stored.
 *
 * Any question (13 Nov 2026): at any step the visitor can ask about any card, bank or programme. The server
 * answers from the whole catalogue with the cards and their sources, and the conversation resumes where it was.
 * «/rayyan?q=…» opens with a question already asked; the home page box hands over a spend it already computed.
 */

type CatKey = "dining" | "groceries" | "fuel" | "online" | "shopping" | "travel" | "international";
type Pref = "cash" | "miles" | "points" | "best";
/**
 * "known": the visitor answered «محفظتي» and his spend comes from there; the chat never asks it again (product
 * review, 15 Nov 2026). "total" is the start for everyone else: no spend chips or slider, the way to give a spend is
 * «صمّم محفظتي» (or typing it).
 */
type Step = "known" | "total" | "cats" | "amount" | "pref" | "loading" | "result";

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

const TOTAL_MIN = 1000;
const TOTAL_MAX = 50000;

const fmt = (n: number) => Math.round(n).toLocaleString("en-US");
const sar = (n: number) => `${fmt(n)} ريال`;
const roundTo = (n: number, step: number) => Math.round(n / step) * step;

interface Msg {
  id: number;
  from: "bot" | "me" | "cards" | "wallet" | "answer";
  text: string;
  wallet?: WalletPlan;
  /** For `answer`: the cards, ranking and sources under Rayyan's line. */
  reply?: KnowReply;
  /** For `cards`: the picks shown at this point of the conversation. */
  picks?: PlanResponse["picks"];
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
  bankSlug?: string | null;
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
  firstYearSarHigh?: number | null;
  rangeLowAr?: string | null;
  rangeHighAr?: string | null;
  annualFee: number | null;
  firstYearFee: number | null;
  netFirstYear: number | null;
  netYearly: number | null;
  topCategoryAr: string | null;
  bestUseAr: string | null;
  missingAr: string | null;
}

interface WalletLine {
  category: string;
  categoryAr: string;
  monthly: number;
  yearlySar: number | null;
  ratePct: number | null;
}

interface WalletPlan {
  size: 1 | 2 | 3;
  askedFor: boolean;
  gainTwoYears: number | null;
  nextGainTwoYears: number | null;
  netFirstYear: number;
  netYearly: number;
  twoYear: number;
  singleTwoYear: number | null;
  singleName: string | null;
  /** How many cards this customer's spend can usefully be split over (1–3). */
  maxSize?: number;
  cards: { card: CardFace; rewards: Rewards; categoriesAr: string[]; monthlySpend: number; lines: WalletLine[] }[];
}

const COUNT_AR = { 1: "بطاقة وحدة", 2: "بطاقتين", 3: "ثلاث بطاقات" } as const;
const pct = (n: number) => `${n >= 10 ? Math.round(n) : Math.round(n * 10) / 10}%`;

interface PlanResponse {
  picks: { card: CardFace; rewards: Rewards }[];
  wallet: WalletPlan | null;
  walletAr: string | null;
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
  noFee?: boolean;
  islamicOnly?: boolean;
  walletSize?: 1 | 2 | 3;
  groups?: string[][];
  clarifyAr?: string | null;
}

interface Filters {
  noFee?: boolean;
  islamicOnly?: boolean;
  walletSize?: 1 | 2 | 3;
  /** Categories pinned to each card («وحدة للمطاعم ووحدة للسفر»). */
  groups?: string[][];
}

const filterLabel = (f: Filters) => [f.noFee ? "بدون رسوم سنوية" : null, f.islamicOnly ? "متوافقة مع الشريعة" : null].filter(Boolean).join(" و");

const QUICK_QUESTIONS = ["أبغى وحدة بدون رسوم", "وش الفرق بينها؟", "كيف أستفيد من المكافأة؟", "وش العرض الترحيبي؟", "لو صرفي ضعف؟"];
/** Questions offered before any spend is given: they show that Rayyan answers more than the calculation. */
const OPEN_QUESTIONS = ["أي بطاقة أقل رسوم عملة برا؟", "أي بطاقة فيها صالات مطارات؟", "عندي 50 ألف ميل الفرسان وين أروح؟"];
/** With the spend known from «محفظتي»: the first runs the calculation, the other two are answered from the catalogue. */
const KNOWN_PLAN = "وش أنسب بطاقة لصرفي؟";
const KNOWN_QUESTIONS = [KNOWN_PLAN, "أي بطاقة أقل رسوم عملة برا؟", "أي بطاقة فيها صالات مطارات؟"];

/** What «محفظتي» already knows: the spend, how it splits, the kind of reward, and how many cards he holds. */
function fromMyWallet() {
  if (typeof window === "undefined" || !loadAsked()) return null;
  const c = loadChoice();
  const monthly = effectiveTotal(c);
  if (monthly < TOTAL_MIN) return null;
  return { monthly, amounts: c.amounts as Partial<Record<CatKey, number>>, pref: c.pref as Pref, held: c.ids.length };
}
/** The spend the home page box already computed, handed over for the full conversation. */
const RAYYAN_HANDOFF_KEY = "rp-rayyan-handoff";
interface Handoff {
  spend: { monthlyTotal: number } & Partial<Record<CatKey, number>>;
  preference: Pref;
  filters: Filters;
}
function readHandoff(): Handoff | null {
  if (typeof window === "undefined" || new URLSearchParams(window.location.search).get("from") !== "home") return null;
  try {
    const raw = window.sessionStorage.getItem(RAYYAN_HANDOFF_KEY);
    window.sessionStorage.removeItem(RAYYAN_HANDOFF_KEY);
    const v = raw ? (JSON.parse(raw) as Handoff) : null;
    return v && typeof v.spend?.monthlyTotal === "number" && v.spend.monthlyTotal >= TOTAL_MIN ? v : null;
  } catch {
    return null;
  }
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

function ResultCard({ card, r, rank }: { card: CardFace; r: Rewards; rank: number }) {
  const welcomeLine =
    r.welcomeUnits > 0 || r.welcomeCashSar > 0
      ? [r.welcomeUnits > 0 ? `${fmt(r.welcomeUnits)} ${r.unitAr} ترحيبية` : null, r.welcomeCashSar > 0 ? `${sar(r.welcomeCashSar)} كاش باك ترحيبي` : null].filter(Boolean).join(" و")
      : null;
  const fee = r.annualFee == null ? "رسومها غير معلنة" : r.annualFee === 0 ? "بدون رسوم سنوية" : r.firstYearFee === 0 ? `أول سنة مجانية، بعدها ${sar(r.annualFee)}` : `رسومها ${sar(r.annualFee)} بالسنة`;
  return (
    <article className="ry-card" data-testid={`rayyan-pick-${rank}`}>
      <header className="ry-card-head">
        <div className="ry-card-art" style={{ background: card.cardArtColor }}>
          {card.imageUrl ? <img src={card.imageUrl} alt={card.imageAltAr ?? card.nameAr} loading="lazy" /> : null}
        </div>
        <div className="ry-card-name">
          <span className={rank === 1 ? "ry-badge" : "ry-rank"}>{rank === 1 ? "الأفضل على سنتين بعد الرسوم" : rank === 2 ? "الخيار الثاني" : "الخيار الثالث"}</span>
          <h3>{card.nameAr}</h3>
          {card.bankNameAr ? <p>{card.bankNameAr}</p> : null}
        </div>
      </header>

      <div className="ry-figure">
        <b>{r.kind === "cash" ? sar(r.yearlyUnits + r.welcomeCashSar) : `${fmt(r.firstYearUnits)} ${r.unitAr}`}</b>
        <span>{r.kind === "cash" ? "كاش باك أول سنة" : r.welcomeUnits > 0 ? `أول سنة، منها ${fmt(r.welcomeUnits)} ترحيبية` : "أول سنة"}</span>
      </div>

      <ul className="ry-lines">
        {r.kind === "miles" && r.firstYearSar != null && r.firstYearSarHigh != null ? (
          <li>
            لو حجزت فيها تذاكر تعادل من <b>{sar(r.firstYearSar)}</b> إلى <b>{sar(r.firstYearSarHigh)}</b>
          </li>
        ) : r.kind === "points" && r.firstYearSar != null && r.firstYearSarHigh != null ? (
          <li>
            تعادل <b>{sar(r.firstYearSar)}</b> لو أخذتها {r.rangeLowAr}، و<b>{sar(r.firstYearSarHigh)}</b> لو أخذتها {r.rangeHighAr}
          </li>
        ) : r.kind !== "cash" && r.firstYearSar != null ? (
          <li>
            تعادل تقريباً <b>{sar(r.firstYearSar)}</b>
          </li>
        ) : null}
        {r.missingAr ? <li className="ry-missing">{r.missingAr}</li> : null}
        {r.netFirstYear != null && r.netYearly != null ? (
          <li>
            يبقى لك <b>{sar(r.netFirstYear + r.netYearly)}</b> على سنتين بعد الرسوم (أول سنة {sar(r.netFirstYear)}){r.firstYearSarHigh != null ? " بأقل تقدير" : ""}
          </li>
        ) : r.netFirstYear != null ? (
          <li>
            يبقى لك <b>{sar(r.netFirstYear)}</b> بعد الرسوم{r.firstYearSarHigh != null ? " بأقل تقدير" : ""}
          </li>
        ) : null}
        <li>{fee}</li>
      </ul>

      <details className="ry-more-box">
        <summary>التفاصيل وأفضل استخدام</summary>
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
              <dd>صرفك ما يوصل شرطه</dd>
            </div>
          ) : null}
          {r.topCategoryAr ? (
            <div>
              <dt>أكثر شي يكسبك منه</dt>
              <dd>{r.topCategoryAr}</dd>
            </div>
          ) : null}
          {r.valueBasisAr && r.kind !== "cash" ? (
            <div className="ry-fact-long">
              <dt>كيف حسبنا القيمة</dt>
              <dd>{r.valueBasisAr}</dd>
            </div>
          ) : null}
        </dl>
        {r.bestUseAr ? (
          <p className="ry-use">
            <b>أفضل استخدام: </b>
            {r.bestUseAr}
          </p>
        ) : null}
      </details>

      <div className="ry-actions">
        {card.applyUrl ? (
          <a className="ry-apply" href={card.applyUrl} target="_blank" rel="noopener" onClick={() => {
            trackEvent("rayyan_apply_click", { card: card.slug, rank });
            // 18 Nov 2026: the same bank event as every other «قدّم الآن», so Rayyan's clicks count per bank too.
            trackEvent("bank_outbound_click", { bank: card.bankSlug ?? "unknown", card: card.slug, source: "rayyan", link: "apply", destination: "apply_page" });
            trackEvent("apply_click", { card: card.id, slug: card.slug, page: "rayyan" });
          }}>
            قدّم الآن
          </a>
        ) : null}
        <Link className="ry-more" href={`/cards/${card.slug}`}>
          صفحة البطاقة <ArrowLeft size={16} aria-hidden />
        </Link>
      </div>
    </article>
  );
}

/** «محفظتك»: two cards, each with its job, and what they leave together. */
function WalletBlock({ w }: { w: WalletPlan }) {
  const gain = w.gainTwoYears;
  return (
    <section className="ry-wallet" data-testid="rayyan-wallet" aria-label="محفظتك المقترحة">
      <header className="ry-wallet-head">
        <span className="ry-badge">محفظتك المقترحة: {COUNT_AR[w.size]}</span>
        {gain != null && gain > 0 ? <span className="ry-wallet-gain">+{sar(gain)} على سنتين مقارنة ببطاقة وحدة</span> : null}
      </header>
      <ol className="ry-wallet-list">
        {w.cards.map((c, i) => {
          const r = c.rewards;
          const value =
            r.kind === "cash"
              ? `${sar(r.yearlyUnits + r.welcomeCashSar)} كاش باك أول سنة`
              : `${fmt(r.firstYearUnits)} ${r.unitAr} أول سنة${r.firstYearSar != null ? ` (≈ ${sar(r.firstYearSar)}${r.firstYearSarHigh != null ? ` إلى ${sar(r.firstYearSarHigh)}` : ""})` : ""}`;
          const fee = r.annualFee == null ? null : r.annualFee === 0 ? "بدون رسوم" : r.firstYearFee === 0 ? `أول سنة مجانية، بعدها ${sar(r.annualFee)}` : `رسومها ${sar(r.annualFee)}`;
          return (
            <li key={c.card.id} className="ry-wallet-card">
              <div className="ry-card-art" style={{ background: c.card.cardArtColor }}>
                {c.card.imageUrl ? <img src={c.card.imageUrl} alt={c.card.imageAltAr ?? c.card.nameAr} loading="lazy" /> : null}
              </div>
              <div className="ry-wallet-body">
                <h3>
                  <span className="ry-wallet-n">{i + 1}</span>
                  {c.card.nameAr}
                </h3>
                <p className="ry-wallet-job">
                  ادفع فيها <b>{c.categoriesAr.join("، ")}</b> ({sar(c.monthlySpend)} بالشهر)
                </p>
                {c.lines.length > 0 ? (
                  <ul className="ry-wallet-lines" aria-label="وش ترجع لك في كل نوع صرف">
                    {c.lines.map((l) => (
                      <li key={l.category}>
                        <span>{l.categoryAr}</span>
                        <span>{sar(l.monthly)} بالشهر</span>
                        <b>{l.ratePct != null ? `ترجع ${pct(l.ratePct)}` : "قيمتها غير معلنة"}</b>
                      </li>
                    ))}
                  </ul>
                ) : null}
                <p className="ry-wallet-value">
                  {value}
                  {fee ? ` · ${fee}` : ""}
                </p>
                <div className="ry-wallet-actions">
                  {c.card.applyUrl ? (
                    <a href={c.card.applyUrl} target="_blank" rel="noopener" onClick={() => {
                      trackEvent("rayyan_apply_click", { card: c.card.slug, wallet: true });
                      trackEvent("bank_outbound_click", { bank: c.card.bankSlug ?? "unknown", card: c.card.slug, source: "rayyan_wallet", link: "apply", destination: "apply_page" });
                      trackEvent("apply_click", { card: c.card.id, slug: c.card.slug, page: "rayyan_wallet" });
                    }}>
                      قدّم الآن
                    </a>
                  ) : null}
                  <Link href={`/cards/${c.card.slug}`}>صفحة البطاقة</Link>
                </div>
              </div>
            </li>
          );
        })}
      </ol>
      <p className="ry-wallet-total">
        مع بعض يبقى لك <b>{sar(w.netFirstYear)}</b> أول سنة، و<b>{sar(w.netYearly)}</b> كل سنة بعدها، بعد الرسوم{w.cards.some((c) => c.rewards.kind !== "cash") ? " وبأقل تقدير للأميال والنقاط" : ""}.
      </p>
    </section>
  );
}

export default function RayyanAdvisor() {
  usePageMeta({
    title: NAMES.ask,
    description: "ريال+ يسألك عن صرفك الشهري ويحسب لك كم ترجع لك كل بطاقة بالريال، مع الأميال والنقاط الترحيبية. بدون تسجيل.",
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
  // Conditions the visitor typed («أبغى وحدة بدون رسوم», «إسلامية بس»); a ref so a plan run right after sees them.
  const [filters, setFiltersState] = useState<Filters>({});
  const filtersRef = useRef<Filters>({});
  const setFilters = useCallback((f: Filters) => {
    filtersRef.current = f;
    setFiltersState(f);
  }, []);
  const [plan, setPlan] = useState<PlanResponse | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [, setAiOn] = useState(false);
  // «/rayyan?total=8000» from the cards page: answer the first question for the visitor.
  const [pendingTotal, setPendingTotal] = useState<number | null>(() => {
    if (typeof window === "undefined") return null;
    const v = Number(new URLSearchParams(window.location.search).get("total"));
    return Number.isFinite(v) && v >= TOTAL_MIN && v <= TOTAL_MAX * 10 ? v : null;
  });
  // «/rayyan?q=…»: a question asked on the home page or in a link, answered as soon as Rayyan has said hello.
  const [pendingQuestion, setPendingQuestion] = useState<string | null>(() => {
    if (typeof window === "undefined") return null;
    const q = new URLSearchParams(window.location.search).get("q")?.trim() ?? "";
    return q.length >= 2 ? q.slice(0, 300) : null;
  });
  const [handoff, setHandoff] = useState<Handoff | null>(readHandoff);
  /** Follow-up questions Rayyan suggested under his last catalogue answer. */
  const [nextAsks, setNextAsks] = useState<string[]>([]);
  const nextId = useRef(1);
  const chatRef = useRef<HTMLDivElement>(null);
  /** A message to stop at instead of the bottom (the suggested wallet, so it is read first). */
  const focusMsg = useRef<number | null>(null);
  const started = useRef(false);

  const say = useCallback((from: Msg["from"], body: string) => {
    // The visitor speaks: follow the conversation to the bottom again.
    if (from === "me") focusMsg.current = null;
    setMsgs((m) => [...m, { id: nextId.current++, from, text: body }]);
  }, []);

  /** An answer from the whole catalogue: Rayyan's line, then the cards and sources under it. */
  const showReply = useCallback((reply: KnowReply) => {
    const id = nextId.current++;
    // With cards under it the answer is long: stop at its first line, not at the bottom.
    if (reply.cards.length > 0) focusMsg.current = id;
    setMsgs((m) => [...m, { id, from: "answer", text: reply.answerAr, reply }]);
    setNextAsks(reply.suggestions);
    trackEvent("rayyan_answer", { topic: reply.topic, source: reply.source, cards: reply.cards.length });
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
    const known = fromMyWallet();
    // A link that already carries a spend or a question keeps its own way in.
    const carried = new URLSearchParams(window.location.search).has("total") || readHandoff() != null;
    if (known && !carried) {
      setTotal(known.monthly);
      setAmounts(known.amounts);
      setPicked(Object.keys(known.amounts) as CatKey[]);
      setPref(known.pref);
      setStep("known");
      void botSay(
        "هلا والله! أنا ريال+.",
        `أعرف صرفك من «محفظتي»: ${sar(known.monthly)} بالشهر${known.held > 0 ? `، ومعك ${cardsAr(known.held)}` : ""}. وش تبي تعرف؟`,
      );
    } else {
      void botSay("هلا والله! أنا ريال+. أقول لك أي بطاقة ترجع لك أكثر بالريال، وأجاوبك عن أي بطاقة أو بنك.", "عشان أحسبها على صرفك، جاوب أسئلة «صمّم محفظتي»، أو اسألني اللي تبي.");
    }
    trackEvent("rayyan_start", { known: known != null });
    trackEvent("chat_open", { known: known != null });
  }, [botSay]);

  useEffect(() => {
    const el = chatRef.current;
    if (!el) return;
    const go = () => {
      const target = focusMsg.current != null ? el.querySelector<HTMLElement>(`[data-msg="${focusMsg.current}"]`) : null;
      // Stop at the wallet: its top a little under the header, with Rayyan's line above it in view.
      const top = target ? Math.max(0, target.offsetTop - el.offsetTop - 120) : el.scrollHeight;
      el.scrollTo({ top, behavior: "smooth" });
    };
    go();
    // The result cards (and the dock shrinking under them) settle a moment later.
    const t = window.setTimeout(go, 450);
    return () => window.clearTimeout(t);
  }, [msgs, typing, step, plan]);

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
    async (rest: CatKey[], current: Partial<Record<CatKey, number>>, totalNow: number = total) => {
      setQueue(rest);
      const used = Object.values(current).reduce((s, v) => s + (v ?? 0), 0);
      if (rest.length === 0) {
        const other = Math.max(0, totalNow - used);
        if (other > 0) await botSay(`تمام، والباقي ${sar(other)} أحسبه على باقي مصاريفك.`);
        await askPref();
        return;
      }
      await askAmount(rest[0], Math.max(0, totalNow - used));
    },
    [askAmount, askPref, botSay, total],
  );

  const confirmTotal = useCallback(
    async (value: number) => {
      // «5» or «12» typed as a total almost always means thousands.
      const read = value > 0 && value < 100 ? value * 1000 : value;
      const v = Math.min(TOTAL_MAX * 10, Math.max(TOTAL_MIN, Math.round(read)));
      setTotal(v);
      say("me", `${sar(v)} بالشهر`);
      setStep("cats");
      const note =
        read !== value ? `حسبتها ${sar(v)} بالشهر، لو قصدك غير كذا عدّلها من «ابدأ من جديد». ` : value < TOTAL_MIN ? `أقل مجموع أحسب عليه ${sar(TOTAL_MIN)} بالشهر. ` : "";
      await botSay(`${note}حلو. وين يروح أغلب صرفك؟ اختر اللي ينطبق عليك، أو اكتب مثل «مطاعم 2000 وبنزين 500».`);
    },
    [botSay, say],
  );

  useEffect(() => {
    if (pendingTotal == null || typing || step !== "total" || msgs.length < 2) return;
    setPendingTotal(null);
    void confirmTotal(pendingTotal);
  }, [confirmTotal, msgs.length, pendingTotal, step, typing]);

  const confirmCats = useCallback(
    async (keys: CatKey[], preset: Partial<Record<CatKey, number>> = {}) => {
      if (keys.length === 0) {
        say("me", "صرفي متوزّع على كل شي");
        // No answer per category: spread with the usual Saudi mix so category rates still count — inside
        // Saudi only, so nobody is charged FX fees for travel they never told us about.
        const spread: Partial<Record<CatKey, number>> = {};
        const domestic = CATS.filter((c) => c.key !== "travel" && c.key !== "international");
        const share = domestic.reduce((t, c) => t + c.share, 0);
        for (const c of domestic) spread[c.key] = roundTo((total * c.share * 0.8) / share, 50);
        setAmounts(spread);
        setPicked([]);
        await botSay("ولا يهمك، وزّعته لك على المصاريف المعتادة داخل السعودية. لو تسافر أو تصرف برا قل لي «صرفي على السفر 2000» بعد النتيجة.");
        await askPref();
        return;
      }
      setPicked(keys);
      say("me", keys.map((k) => CAT_BY_KEY[k].label).join("، "));
      const known: Partial<Record<CatKey, number>> = {};
      let used = 0;
      for (const k of keys) {
        const v = preset[k];
        if (v != null && v > 0) {
          known[k] = roundTo(v, 10);
          used += known[k]!;
        }
      }
      setAmounts(known);
      // Amounts named with the categories add up to more than the total: the total was too low.
      let totalNow = total;
      if (used > total) {
        totalNow = used;
        setTotal(totalNow);
        await botSay(`اللي ذكرته أكثر من مجموعك، فرفعت مجموعك الشهري لـ${sar(totalNow)}.`);
      }
      const rest = keys.filter((k) => known[k] == null);
      await goNextAmount(rest, known, totalNow);
    },
    [askPref, botSay, goNextAmount, say, total],
  );

  const confirmAmount = useCallback(
    async (value: number) => {
      const key = queue[0];
      if (!key) return;
      const v = Math.max(0, roundTo(value, 10));
      say("me", `${CAT_BY_KEY[key].label}: ${sar(v)}`);
      const next = { ...amounts, [key]: v };
      setAmounts(next);
      // More than what is left of the total: the total was too low, so raise it instead of cutting the answer.
      let totalNow = total;
      if (v > remaining) {
        totalNow = total + (v - remaining);
        setTotal(totalNow);
        await botSay(`هذا أكثر من الباقي من مجموعك، فرفعت مجموعك الشهري لـ${sar(totalNow)}.`);
      }
      await goNextAmount(queue.slice(1), next, totalNow);
    },
    [amounts, botSay, goNextAmount, queue, remaining, say, total],
  );

  const runPlan = useCallback(
    async (p: Pref, spendAmounts: Partial<Record<CatKey, number>>, monthly: number) => {
      setPref(p);
      setStep("loading");
      setTyping(true);
      try {
        const body = {
          preference: p,
          filters: filtersRef.current,
          spend: {
            monthlyTotal: monthly,
            ...Object.fromEntries(CATS.map((c) => [c.key, spendAmounts[c.key] ?? 0])),
          },
        };
        const res = await post<PlanResponse>("plan", body);
        setTyping(false);
        setPlan(res);
        const two = res.wallet != null && res.wallet.size >= 2 && res.walletAr;
        if (two) {
          say("bot", res.walletAr!);
          const walletId = nextId.current++;
          focusMsg.current = walletId;
          setMsgs((m) => [...m, { id: walletId, from: "wallet", text: "", wallet: res.wallet! }]);
          if (res.picks.length > 0) say("bot", "ولو تبي بطاقة وحدة بس، هذي أعلاها قيمة على سنتين بعد الرسوم:");
        } else {
          say("bot", res.summaryAr);
          if (res.walletAr) say("bot", res.walletAr);
        }
        if (p === "points" && res.unvaluedCount > 0) {
          say("bot", `وفيه ${fmt(res.unvaluedCount)} بطاقة نقاط ثانية بنوكها ما تنشر كم تساوي النقطة بالريال، فما رتّبتها عشان ما أعطيك رقم مو أكيد.`);
        }
        if (res.picks.length > 0) {
          say("bot", "الأرقام تقديرية من بيانات البنوك المنشورة، تأكد من البنك قبل ما تقدّم.");
          setMsgs((m) => [...m, { id: nextId.current++, from: "cards", text: "", picks: res.picks }]);
        }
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

  // The home page box already has the spend: show the full result here without asking again.
  useEffect(() => {
    if (handoff == null || typing || step !== "total" || msgs.length < 2) return;
    setHandoff(null);
    setPendingTotal(null);
    const monthly = Math.round(handoff.spend.monthlyTotal);
    const given = Object.fromEntries(CATS.map((c) => [c.key, Math.max(0, Math.round(handoff.spend[c.key] ?? 0))]).filter(([, v]) => (v as number) > 0)) as Partial<Record<CatKey, number>>;
    setTotal(monthly);
    setAmounts(given);
    setPicked(Object.keys(given) as CatKey[]);
    setFilters(handoff.filters ?? {});
    say("me", `${sar(monthly)} بالشهر`);
    void runPlan(handoff.preference, given, monthly);
  }, [handoff, msgs.length, runPlan, say, setFilters, step, typing]);

  const restart = useCallback(async () => {
    setPlan(null);
    setNextAsks([]);
    setFilters({});
    setAmounts({});
    setPicked([]);
    setQueue([]);
    say("me", "ابدأ من جديد");
    const known = fromMyWallet();
    if (known) {
      setTotal(known.monthly);
      setAmounts(known.amounts);
      setPicked(Object.keys(known.amounts) as CatKey[]);
      setPref(known.pref);
      setStep("known");
      await botSay(`يلا. صرفك من «محفظتي» ${sar(known.monthly)} بالشهر. وش تبي تعرف؟`);
    } else {
      setStep("total");
      await botSay("يلا نبدأ. جاوب أسئلة «صمّم محفظتي» وأحسبها لك على صرفك، أو اسألني اللي تبي.");
    }
  }, [botSay, say, setFilters]);

  // -------------------------------------------------- typed answers

  /** A free question after the results; the server answers from the cards on screen. */
  const askFree = useCallback(
    async (value: string) => {
      say("me", value);
      setTyping(true);
      try {
        const res = await post<{
          answerAr: string | null;
          action?: { preference?: Pref; monthlyTotal?: number; amounts?: Partial<Record<CatKey, number>>; noFee?: boolean; islamicOnly?: boolean; walletSize?: 1 | 2 | 3; groups?: string[][] };
        }>("ask", {
          question: value,
          preference: pref,
          filters: filtersRef.current,
          spend: { monthlyTotal: total, ...Object.fromEntries(CATS.map((c) => [c.key, amounts[c.key] ?? 0])) },
        });
        setTyping(false);
        if (isKnowReply(res)) {
          showReply(res);
          return;
        }
        setNextAsks([]);
        say("bot", res.answerAr ?? "ما أقدر أجاوب هذا بدقة، تأكد من البنك مباشرة.");
        const a = res.action;
        trackEvent("rayyan_ask", { action: a ? Object.keys(a).join(",") : "answer" });
        if (!a || Object.keys(a).length === 0) return;
        // Everything asked in one message is applied together, then one recalculation.
        const next: Filters = { ...filtersRef.current };
        if (a.noFee !== undefined) next.noFee = a.noFee || undefined;
        if (a.islamicOnly !== undefined) next.islamicOnly = a.islamicOnly || undefined;
        if (a.walletSize !== undefined) next.walletSize = a.walletSize;
        if (a.groups !== undefined) next.groups = a.groups.length > 0 ? a.groups : undefined;
        setFilters(next);
        let spendNow = amounts;
        let totalNow = total;
        if (a.amounts) {
          // «صرفي على المطاعم 3000»: that category changes and the total moves by the difference.
          spendNow = { ...amounts };
          for (const [key, v] of Object.entries(a.amounts)) {
            const k = key as CatKey;
            const before = amounts[k] ?? 0;
            spendNow[k] = Math.max(0, roundTo(v ?? 0, 10));
            totalNow += spendNow[k]! - before;
          }
          totalNow = Math.max(TOTAL_MIN, totalNow);
        } else if (a.monthlyTotal) {
          // Scale the category amounts with the new total so the mix stays the same.
          const k = total > 0 ? a.monthlyTotal / total : 1;
          spendNow = Object.fromEntries(Object.entries(amounts).map(([key, v]) => [key, roundTo((v ?? 0) * k, 10)])) as Partial<Record<CatKey, number>>;
          totalNow = a.monthlyTotal;
        }
        if (totalNow !== total) setTotal(totalNow);
        if (spendNow !== amounts) setAmounts(spendNow);
        await runPlan(a.preference ?? pref, spendNow, totalNow);
      } catch {
        setTyping(false);
        say("bot", "صار خلل بسيط، جرّب تسأل مرة ثانية.");
      }
    },
    [amounts, pref, runPlan, say, setFilters, showReply, total],
  );

  /** Where the conversation was before a question interrupted it. */
  const resumeLine = useCallback(
    (askSpend: boolean): string | null =>
      step === "known"
        ? null
        : step === "total"
          ? askSpend
            ? "ولو تبي أحسبها على صرفك أنت، جاوب أسئلة «صمّم محفظتي»."
            : null
        : step === "cats"
          ? "نرجع لحسبتك: وين يروح أغلب صرفك؟"
          : step === "amount" && queue[0]
            ? `نرجع لحسبتك: كم تقريباً تصرف على ${CAT_BY_KEY[queue[0]].ask} بالشهر؟`
            : step === "pref"
              ? "نرجع لحسبتك: وش تحب ترجع لك البطاقة؟"
              : null,
    [queue, step],
  );

  /** A question before any result: answered from the catalogue, then the current step is asked again. */
  const askKnow = useCallback(
    async (question: string) => {
      say("me", question);
      setBusy(true);
      setTyping(true);
      try {
        const reply = await post<KnowReply>("know", { question });
        setTyping(false);
        showReply(reply);
        const line = resumeLine(reply.askSpend);
        if (line) await botSay(line);
      } catch {
        setTyping(false);
        say("bot", "صار خلل بسيط، جرّب تسأل مرة ثانية.");
      } finally {
        setBusy(false);
      }
    },
    [botSay, resumeLine, say, showReply],
  );

  useEffect(() => {
    if (pendingQuestion == null || typing || busy || (step !== "total" && step !== "known") || msgs.length < 2) return;
    setPendingQuestion(null);
    void askKnow(pendingQuestion);
  }, [askKnow, busy, msgs.length, pendingQuestion, step, typing]);

  const sendText = useCallback(async () => {
    const value = text.trim();
    if (!value || busy) return;
    setText("");
    setBusy(true);
    try {
      if (step === "result" || step === "known") {
        await askFree(value);
        return;
      }
      const apiStep = step === "cats" ? "categories" : step === "amount" ? "amount" : step === "pref" ? "preference" : "total";
      const res = await post<{ answer: Parsed; reply?: KnowReply }>("parse", {
        step: apiStep,
        text: value,
        context: { monthlyTotal: total, category: queue[0] ?? null, picked },
      });
      // A question in the middle of the steps: answer it, then ask the step again.
      if (res.reply) {
        say("me", value);
        showReply(res.reply);
        const line = resumeLine(res.reply.askSpend);
        if (line) await botSay(line);
        return;
      }
      const a = res.answer ?? {};
      const wanted: Filters = { ...filtersRef.current };
      if (a.noFee === true) wanted.noFee = true;
      if (a.noFee === false) wanted.noFee = undefined;
      if (a.islamicOnly === true) wanted.islamicOnly = true;
      if (a.islamicOnly === false) wanted.islamicOnly = undefined;
      if (a.walletSize) wanted.walletSize = a.walletSize;
      if (a.groups && a.groups.length >= 2) wanted.groups = a.groups;
      const addedFilter =
        (a.noFee && !filtersRef.current.noFee) ||
        (a.islamicOnly && !filtersRef.current.islamicOnly) ||
        (a.walletSize != null && a.walletSize !== filtersRef.current.walletSize) ||
        (wanted.groups != null && wanted.groups !== filtersRef.current.groups);
      if (addedFilter) setFilters(wanted);
      if (step === "total" && a.monthlyTotal) {
        await confirmTotal(a.monthlyTotal);
      } else if (step === "cats" && a.categories && a.categories.length > 0) {
        await confirmCats(a.categories, a.amounts ?? {});
      } else if (step === "amount" && queue[0] && a.amounts?.[queue[0]] != null) {
        await confirmAmount(a.amounts[queue[0]]!);
      } else if (step === "pref" && a.preference) {
        await choosePref(a.preference);
      } else if (addedFilter) {
        say("me", value);
        const next = step === "total" ? "بس قل لي أول، كم تصرف بالشهر تقريباً؟" : step === "cats" ? "ووين يروح أغلب صرفك؟" : step === "pref" ? "وش تحب ترجع لك؟ كاش باك ولا أميال ولا نقاط؟" : "كمّل معي.";
        const label = filterLabel(wanted);
        const ack = [
          label ? `بطلع لك بس البطاقات اللي ${label}` : null,
          wanted.groups ? `وبقسّم صرفك على ${COUNT_AR[wanted.groups.length as 2 | 3]} مثل ما تبي` : wanted.walletSize && wanted.walletSize >= 2 ? `وبشوف لك أفضل ${COUNT_AR[wanted.walletSize]} مع بعض` : wanted.walletSize === 1 ? "وبعطيك أفضل بطاقة وحدة بس" : null,
        ]
          .filter(Boolean)
          .join("، ")
          .replace(/^و/, "");
        await botSay(`أبشر، ${ack}. ${next}`);
      } else {
        say("me", value);
        await botSay(
          a.clarifyAr ||
            (step === "cats"
              ? "ما عرفت وين تصرف، اختر من الأزرار تحت أو اكتب مثل «مطاعم وبقالة»."
              : step === "pref"
                ? "اختر من الأزرار تحت: كاش باك، أميال، نقاط، أو «الأعلى قيمة» لو ما يفرق معك."
                : step === "amount"
                  ? "ما فهمت الرقم، اكتبه مثل: 1500 أو «ألف ونص»."
                  : "ما فهمت الرقم، اكتبه مثل: 5000 أو «خمس آلاف»."),
        );
      }
    } catch {
      say("me", value);
      await botSay("صار خلل بسيط، اختر من الأزرار تحت.");
    } finally {
      setBusy(false);
      setTyping(false);
    }
  }, [amounts, askFree, botSay, busy, choosePref, confirmAmount, confirmCats, confirmTotal, picked, queue, resumeLine, say, setFilters, showReply, step, text, total]);

  // -------------------------------------------------- render

  const inputDisabled = typing || busy || step === "loading";
  const placeholder =
    step === "result" || step === "known"
      ? "اسأل ريال+ عن أي بطاقة أو بنك"
      : step === "total"
        ? "اسأل عن أي بطاقة أو بنك"
        : step === "cats"
          ? "أو اكتب: مطاعم 2000 وبنزين 500"
          : step === "amount"
            ? "أو اكتب الرقم"
            : "أو اكتب: أبي أميال";

  return (
    <div className="ry-page rp-public" dir="rtl">
      <div className="ry-app">
        <header className="ry-top">
          <RayyanFace size={40} thinking={typing} />
          <div>
            <h1>ريال+</h1>
            <p>
              <i className="ry-online" aria-hidden />
              {typing ? "يكتب…" : "متصل، يحسب لك بالريال"}
            </p>
          </div>
          {msgs.length > 2 ? (
            <button type="button" className="ry-restart" onClick={() => void restart()} disabled={inputDisabled} aria-label="ابدأ من جديد">
              <RotateCcw size={18} aria-hidden />
            </button>
          ) : null}
        </header>

        <section className="ry-chat" aria-live="polite" ref={chatRef}>
          {msgs.map((m, i) => {
            if (m.from === "wallet" && m.wallet)
              return (
                <div key={m.id} data-msg={m.id}>
                  <WalletBlock w={m.wallet} />
                </div>
              );
            if (m.from === "cards" && m.picks) {
              return (
                <div key={m.id} className="ry-results">
                  {m.picks.map((p, k) => (
                    <ResultCard key={p.card.id} card={p.card} r={p.rewards} rank={k + 1} />
                  ))}
                </div>
              );
            }
            if (m.from === "answer" && m.reply) {
              return (
                <div key={m.id} className="ry-answer" data-msg={m.id}>
                  <div className="ry-row ry-bot">
                    <RayyanFace size={28} />
                    <p className="ry-bubble">{m.text}</p>
                  </div>
                  <AnswerDetails reply={m.reply} onCard={(slug) => trackEvent("rayyan_answer_card", { card: slug })} />
                </div>
              );
            }
            // Rayyan's face sits beside the last line of each run of his messages, like a messenger.
            const lastOfRun = m.from === "bot" && (msgs[i + 1]?.from !== "bot" || (i === msgs.length - 1 && typing));
            return (
              <div key={m.id} className={`ry-row ry-${m.from}`}>
                {m.from === "bot" ? lastOfRun && !typing ? <RayyanFace size={28} /> : <span className="ry-face-gap" /> : null}
                <p className="ry-bubble">{m.text}</p>
              </div>
            );
          })}
          {typing ? (
            <div className="ry-row ry-bot">
              <RayyanFace size={28} thinking />
              <p className="ry-bubble ry-typing" aria-label="ريال+ يكتب">
                <i />
                <i />
                <i />
              </p>
            </div>
          ) : null}

        </section>

        {step !== "loading" ? (
          <section className={`ry-dock${typing ? " is-waiting" : ""}`} aria-label="جاوب ريال+">
            {step === "known" ? (
              <div className="ry-chips ry-wrap" aria-label="اسأل ريال+">
                {KNOWN_QUESTIONS.map((qq) => (
                  <button
                    type="button"
                    key={qq}
                    className="ry-chip ry-chip-ask"
                    onClick={() => {
                      if (qq === KNOWN_PLAN) {
                        say("me", qq);
                        void runPlan(pref, amounts, total);
                      } else void askKnow(qq);
                    }}
                    disabled={inputDisabled}
                    data-testid={qq === KNOWN_PLAN ? "button-rayyan-known-plan" : undefined}
                  >
                    {qq}
                  </button>
                ))}
                <Link href="/my-wallet" className="ry-chip ry-chip-quiet" data-testid="link-rayyan-edit-wallet">
                  عدّل صرفك
                </Link>
              </div>
            ) : null}

            {step === "total" ? (
              <>
                <div className="ry-row-actions">
                  <Link href="/my-wallet" className="ry-go ry-go-link" data-testid="link-rayyan-my-wallet">
                    صمّم محفظتي <ArrowLeft size={16} aria-hidden />
                  </Link>
                </div>
                <div className="ry-chips" aria-label="أو اسأل ريال+">
                  {(nextAsks.length > 0 ? nextAsks : OPEN_QUESTIONS).map((qq) => (
                    <button type="button" key={qq} className="ry-chip ry-chip-ask" onClick={() => void askKnow(qq)} disabled={inputDisabled}>
                      {qq}
                    </button>
                  ))}
                </div>
              </>
            ) : null}

            {step === "cats" ? (
              <>
                <div className="ry-chips ry-wrap">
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
                {filters.noFee ? (
                  <button
                    type="button"
                    className="ry-chip is-on"
                    aria-label="شيل شرط بدون رسوم"
                    onClick={() => {
                      setFilters({ ...filtersRef.current, noFee: undefined });
                      say("me", "عادي فيها رسوم");
                      void runPlan(pref, amounts, total);
                    }}
                    disabled={inputDisabled}
                  >
                    بدون رسوم ✕
                  </button>
                ) : null}
                {filters.islamicOnly ? (
                  <button
                    type="button"
                    className="ry-chip is-on"
                    aria-label="شيل شرط الإسلامية"
                    onClick={() => {
                      setFilters({ ...filtersRef.current, islamicOnly: undefined });
                      say("me", "مو لازم إسلامية");
                      void runPlan(pref, amounts, total);
                    }}
                    disabled={inputDisabled}
                  >
                    إسلامية ✕
                  </button>
                ) : null}
                {[
                  ...nextAsks,
                  ...(plan?.wallet && plan.wallet.size >= 2
                    ? [
                        plan.wallet.size === 2 ? "ليش بطاقتين؟" : "ليش ثلاث؟",
                        "أبغى بطاقة وحدة بس",
                        plan.wallet.size === 3 ? "أبغى بطاقتين بس" : (plan.wallet.maxSize ?? 3) >= 3 ? "أبغى ثلاث بطاقات" : null,
                      ]
                    : plan?.wallet && (plan.wallet.maxSize ?? 3) >= 2
                      ? ["أبغى بطاقتين", "وحدة للمطاعم والبقالة ووحدة للباقي"]
                      : []
                  ).filter((qq): qq is string => qq != null),
                  ...QUICK_QUESTIONS,
                ]
                  .filter((qq) => !(filters.noFee && qq.includes("بدون رسوم")))
                  .filter((qq, i, all) => all.indexOf(qq) === i)
                  .map((qq) => (
                  <button type="button" key={qq} className="ry-chip ry-chip-ask" onClick={() => void askFree(qq)} disabled={inputDisabled}>
                    {qq}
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

            {(
              <form
                className="ry-input"
                onSubmit={(e) => {
                  e.preventDefault();
                  void sendText();
                }}
              >
                <input value={text} onChange={(e) => setText(e.target.value)} placeholder={placeholder} maxLength={300} disabled={inputDisabled} aria-label="اكتب لريال+" />
                <button type="submit" disabled={inputDisabled || text.trim().length === 0} aria-label="إرسال">
                  <Send size={18} aria-hidden />
                </button>
              </form>
            )}
          </section>
        ) : null}
      </div>
    </div>
  );
}
