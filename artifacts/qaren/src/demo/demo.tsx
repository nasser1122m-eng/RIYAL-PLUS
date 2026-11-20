import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, useLocation, useRoute } from "wouter";
import { CalendarPlus, Check, ChevronLeft, Copy, ExternalLink, FileText, Lock } from "lucide-react";
import { useListCards, type CreditCard } from "@workspace/api-client-react";

import { KBar, KButton, KCard, KCardPicture, KCardRow, KChip, KLabel, KPageHeader, KPic, KSheet, KTile, kNum } from "@/components/kit";
import { cardShortName } from "@/lib/card-names";
import { usePageMeta } from "@/lib/page-meta";

import { BillArt, BrandMark } from "./pictures";
import { saveWalk, stepHref } from "@/lib/walk";
import billsFile from "./fixtures/bills.sample.json";
import statementFile from "./fixtures/statement.sample.json";
import tourFile from "./fixtures/tour.json";
import "./demo.css";

/**
 * The investor demo (/demo), Nasser's brief of 20 Nov 2026. A clickable picture of the next Riyal+: the customer's
 * money agent. It is not the production feature.
 *
 * What is real: every card, fee and offer, read from the site's database through the site's own engine
 * (POST /api/advisor/demo/holdings, POST /api/advisor/holdings/offers, GET /api/cards). No card figure is typed here.
 * What is a sample: the customer, their purchases and their bills, all in ./fixtures (three files Nasser edits).
 * The demo stores nothing, sends no analytics (lib/analytics.ts leaves /demo out) and asks search engines to stay out.
 *
 * Built from the live site's own parts (the kit) and tokens only. The one new part is the trace sheet's amount
 * button, the ribbon and the tour bar (demo.css), all drawn from the kit's tokens.
 */

// ------------------------------------------------------------------ the sample

type Cat = "dining" | "groceries" | "fuel" | "online" | "shopping" | "travel" | "international" | "other";
interface Purchase {
  date: string;
  merchantAr: string;
  amount: number;
  category: Cat;
}
/** A made-up company, for show: drawn in ./pictures, never a real one beside a sample price. */
interface Provider {
  nameAr: string;
  mark: string;
  fictional: boolean;
}
interface Suggestion {
  kind: string;
  provider?: Provider;
  tagAr: string;
  titleAr: string;
  monthly: number | null;
  stepsAr: string[];
}
interface Bill {
  id: string;
  nameAr: string;
  nowMonthly: number;
  verified: boolean;
  category?: string;
  rightCardOnly?: boolean;
  provider?: Provider;
  suggestions: Suggestion[];
}

const CUSTOMER = statementFile.customer;
/** What the Sharia answer keeps: the database's card flag («card»), or only Islamic banks' cards («bank»). */
const SHARIA_BY: "card" | "bank" = (statementFile.customer as { shariaMeans?: string }).shariaMeans === "bank" ? "bank" : "card";
const compliant = (c: CreditCard): boolean => c.isIslamic === true && (SHARIA_BY === "card" || c.bank?.isIslamic === true);
const CAT_AR = statementFile.categories as Record<Cat, string>;
const CATS = Object.keys(CAT_AR) as Cat[];
const PURCHASES = (statementFile.purchases as Purchase[]).slice().sort((a, b) => b.date.localeCompare(a.date));
const BILLS = billsFile.bills as Bill[];
const TOUR = tourFile.stops as { screen: string; captionAr: string }[];

const MONTHLY: Record<Cat, number> = Object.fromEntries(CATS.map((c) => [c, PURCHASES.filter((p) => p.category === c).reduce((t, p) => t + p.amount, 0)])) as Record<Cat, number>;
const MONTHLY_TOTAL = CATS.reduce((t, c) => t + MONTHLY[c], 0);

/** A bill's best priced alternative, and what it saves a year. */
function billSaving(b: Bill): { yearly: number; with: Suggestion | null } {
  let best: Suggestion | null = null;
  for (const s of b.suggestions) if (s.monthly != null && s.monthly < b.nowMonthly && (best == null || s.monthly < (best.monthly ?? Infinity))) best = s;
  return { yearly: best ? (b.nowMonthly - (best.monthly ?? 0)) * 12 : 0, with: best };
}
const BILLS_SORTED = BILLS.slice().sort((a, b) => billSaving(b).yearly - billSaving(a).yearly);
const BILLS_SAVING = BILLS.reduce((t, b) => t + billSaving(b).yearly, 0);
const BILLS_EXAMPLE = BILLS.some((b) => !b.verified);

const dayAr = (iso: string) => new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn", { day: "numeric", month: "long", year: "numeric" }).format(new Date(`${iso}T12:00:00`));
const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");

// ------------------------------------------------------------------ the engine

interface Line {
  category: Cat;
  categoryAr: string;
  monthly: number;
  cardId: number;
  ratePct: number | null;
}
interface HeldCard {
  cardId: number;
  categoriesAr: string[];
  monthlySpend: number;
  rewardsSar: number;
  fee: number;
  fxCost: number;
  net: number;
}
interface Holdings {
  net: number;
  rewards: number;
  fees: number;
  fxCost: number;
  cards: HeldCard[];
  guide: Line[];
}
interface EngineReply {
  holdings: Holdings | null;
  suggested: { cardIds: number[]; holdings: Holdings | null; net: number; heldNet: number | null; gap: number | null } | null;
}
interface Offer {
  id: string;
  merchantAr: string;
  titleAr: string;
  pct: number | null;
  endsAt: string | null;
  url: string;
  /** The merchant's own picture, as the site's offer tiles show it. */
  imageUrl?: string | null;
  cardsAr: string | null;
  cardIds: number[];
}

type Loaded<T> = { state: "loading" } | { state: "error" } | { state: "ok"; data: T };
const memo = new Map<string, Promise<unknown>>();
function post<T>(url: string, body: unknown): Promise<T> {
  const key = url + JSON.stringify(body);
  let hit = memo.get(key) as Promise<T> | undefined;
  if (!hit) {
    hit = fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).then((r) => (r.ok ? (r.json() as Promise<T>) : Promise.reject(new Error(String(r.status)))));
    memo.set(key, hit);
    hit.catch(() => memo.delete(key));
  }
  return hit;
}
function useLoaded<T>(url: string, body: unknown | null, again: number): Loaded<T> {
  const key = body == null ? "" : JSON.stringify(body);
  const [got, setGot] = useState<Loaded<T>>({ state: "loading" });
  useEffect(() => {
    if (body == null) return;
    let alive = true;
    setGot({ state: "loading" });
    post<T>(url, body)
      .then((data) => alive && setGot({ state: "ok", data }))
      .catch(() => alive && setGot({ state: "error" }));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, key, again]);
  return got;
}

// ------------------------------------------------------------------ the visitor's answer, and the tour

type Compare = "islamic" | "all";
const COMPARE_KEY = "rp-demo-compare";
const TOUR_KEY = "rp-demo-tour";
const readSession = (k: string) => {
  try {
    return window.sessionStorage.getItem(k);
  } catch {
    return null;
  }
};
const writeSession = (k: string, v: string | null) => {
  try {
    if (v == null) window.sessionStorage.removeItem(k);
    else window.sessionStorage.setItem(k, v);
  } catch {
    // The demo still works for this page view.
  }
};

const SCREENS = ["start", "question", "reading", "harvest", "share", "cards", "fees", "offers", "alternatives", "purchases", "guard"] as const;
type Screen = (typeof SCREENS)[number];
const pathOf = (s: string) => (s === "start" ? "/demo" : `/demo/${s}`);

// ------------------------------------------------------------------ «من وين هالرقم؟»

interface Trace {
  ruleAr: string;
  lines?: { label: string; value: string; example?: boolean }[];
  purchases?: Purchase[];
  category?: Cat;
}
const TraceCtx = createContext<(t: Trace) => void>(() => {});

/** Every amount in the demo is a button: tapping it says where the number came from (rule 7). */
function Amount({ sar, trace, approx = false, unit = "ريال", per, tone = "back", testId }: { sar: number; trace: Trace; approx?: boolean; unit?: string; per?: string; tone?: "back" | "ink" | "panel"; testId?: string }) {
  const open = useContext(TraceCtx);
  return (
    <button type="button" className={`demo-amount is-${tone}`} onClick={() => open(trace)} aria-label={`${kNum(sar)} ${unit}. من وين هالرقم؟`} data-testid={testId}>
      <b>
        {approx ? "≈ " : ""}
        {kNum(sar)} {unit}
      </b>
      {per ? <span> {per}</span> : null}
    </button>
  );
}

function PurchaseList({ items }: { items: Purchase[] }) {
  return (
    <ul className="demo-list">
      {items.map((p, i) => (
        <li key={`${p.date}-${p.merchantAr}-${i}`} className="demo-line">
          <span>
            <b>{p.merchantAr}</b>
            <span className="k-text-2"> · {dayAr(p.date)}</span>
          </span>
          <span className="demo-line-end">{kNum(p.amount)} ريال</span>
        </li>
      ))}
    </ul>
  );
}

// ------------------------------------------------------------------ the page

export default function DemoPage() {
  usePageMeta({ title: "وكيل ريالاتك: صرفك واشتراكاتك | ريال+", description: "صرفك، اشتراكاتك والاشتراك. عرض تجريبي بعميل نموذجي وأرقام بطاقات حقيقية.", noindex: true });
  const [, params] = useRoute("/demo/:screen?");
  const [, navigate] = useLocation();
  const screen: Screen = (SCREENS as readonly string[]).includes(params?.screen ?? "start") ? ((params?.screen ?? "start") as Screen) : "start";
  const go = useCallback((s: string, replace = false) => navigate(pathOf(s), { replace }), [navigate]);

  // The visitor's one answer, kept for the session; without one the comparison is with every card.
  const [compare, setCompareState] = useState<Compare | null>(() => (readSession(COMPARE_KEY) as Compare | null));
  const setCompare = (c: Compare) => {
    writeSession(COMPARE_KEY, c);
    setCompareState(c);
  };
  const islamicOnly = compare === "islamic";

  // The tour: on with ?tour=1, off with ?tour=0 or its own «إنهاء».
  const [tour, setTour] = useState<boolean>(() => {
    const q = new URLSearchParams(window.location.search).get("tour");
    if (q === "1") writeSession(TOUR_KEY, "1");
    if (q === "0") writeSession(TOUR_KEY, null);
    return readSession(TOUR_KEY) === "1";
  });
  const pricing = (new URLSearchParams(window.location.search).get("pricing") ?? readSession("rp-demo-pricing") ?? tourFile.pricing) === "share" ? "share" : "monthly";
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("pricing");
    if (q) writeSession("rp-demo-pricing", q);
  }, []);

  // Real cards, from the site's own list.
  const { data: all = [], isLoading: loadingCards } = useListCards({ limit: 250 });
  const byId = useMemo(() => new Map(all.map((c) => [c.id, c])), [all]);
  const held = useMemo(() => CUSTOMER.heldCardSlugs.map((slug) => all.find((c) => c.slug === slug)).filter((c): c is CreditCard => c != null), [all]);
  const heldIds = useMemo(() => held.map((c) => c.id), [held]);

  // The one engine call: the sample customer's cards and month, and the visitor's answer.
  const [again, setAgain] = useState(0);
  const amounts = useMemo(() => Object.fromEntries(CATS.filter((c) => c !== "other" && MONTHLY[c] > 0).map((c) => [c, MONTHLY[c]])), []);
  const engine = useLoaded<EngineReply>("/api/advisor/demo/holdings", heldIds.length > 0 ? { cardIds: heldIds, monthlyTotal: MONTHLY_TOTAL, amounts, islamicOnly, islamicBy: SHARIA_BY } : null, again);
  const reply = engine.state === "ok" ? engine.data : null;
  const h = reply?.holdings ?? null;
  const s = reply?.suggested ?? null;
  // Rule 8, held a second time on this side: with the Sharia answer no conventional card is ever drawn.
  const allowed = useCallback((c: CreditCard | undefined): c is CreditCard => c != null && (!islamicOnly || compliant(c)), [islamicOnly]);
  const suggestedCards = useMemo(() => (s?.cardIds ?? []).map((id) => byId.get(id)).filter(allowed), [s, byId, allowed]);
  const offerIds = useMemo(() => [...new Set([...heldIds, ...suggestedCards.map((c) => c.id)])].sort((a, b) => a - b), [heldIds, suggestedCards]);
  const offersGot = useLoaded<{ offers: Offer[] }>("/api/advisor/holdings/offers", offerIds.length > 0 && reply ? { cardIds: offerIds } : null, again);
  const heldOffersGot = useLoaded<{ offers: Offer[] }>("/api/advisor/holdings/offers", heldIds.length > 0 ? { cardIds: heldIds } : null, again);
  const offers = offersGot.state === "ok" ? offersGot.data.offers : [];
  const heldOfferCount = heldOffersGot.state === "ok" ? heldOffersGot.data.offers.length : null;

  // The numbers, every one from the engine's reply or the bills file.
  const n = useMemo(() => {
    if (!h || !s) return null;
    const fee = Math.round(h.fees);
    const fx = Math.round(h.fxCost);
    const heldRewards = Math.round(h.rewards);
    const bestNet = Math.round(s.net);
    const wrongCard = Math.max(0, bestNet - heldRewards);
    const cards = wrongCard + fee + fx;
    return { fee, fx, heldRewards, heldNet: Math.round(h.net), bestNet, wrongCard, cards, harvest: cards + BILLS_SAVING };
  }, [h, s]);
  const rightCard = useCallback(
    (cat: Cat): CreditCard | null => {
      const line = s?.holdings?.guide.find((g) => g.category === cat);
      if (!line || heldIds.includes(line.cardId)) return null;
      const c = byId.get(line.cardId);
      return allowed(c) ? c : null;
    },
    [s, heldIds, byId, allowed],
  );
  const matched = useMemo(() => {
    const byMerchant = new Map<string, Offer>();
    for (const o of offers) if (!byMerchant.has(norm(o.merchantAr))) byMerchant.set(norm(o.merchantAr), o);
    return PURCHASES.map((p) => ({ p, o: byMerchant.get(norm(p.merchantAr)) })).filter((x): x is { p: Purchase; o: Offer } => x.o != null);
  }, [offers]);

  const [trace, setTrace] = useState<Trace | null>(null);
  const [traceOpen, setTraceOpen] = useState(false);
  const openTrace = useCallback((t: Trace) => {
    setTrace(t);
    setTraceOpen(true);
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
    setTraceOpen(false);
  }, [screen]);

  // Traces shared by more than one screen.
  const heldName = held[0] ? cardShortName(held[0].nameAr, held[0].bank?.slug) : "بطاقتك";
  const tWrong: Trace | null = n && h && s?.holdings
    ? {
        ruleAr: `المحفظة اللي نقترحها ترجع لك ${kNum(n.bestNet)} ريال بالسنة بعد رسومها، وبطاقتك الحين رجّعت ${kNum(n.heldRewards)} ريال على نفس المشتريات. الفرق هو اللي فاتك.`,
        lines: s.holdings.guide.map((g) => {
          const mine = h.guide.find((x) => x.category === g.category);
          const c = byId.get(g.cardId);
          return { label: `${CAT_AR[g.category] ?? g.categoryAr}: ${kNum(g.monthly)} ريال بالشهر`, value: `${mine?.ratePct ?? 0}% ببطاقتك، ${g.ratePct ?? 0}% ب${c ? cardShortName(c.nameAr, c.bank?.slug) : "البطاقة الصح"}` };
        }),
      }
    : null;
  const tFee: Trace | null = n
    ? { ruleAr: `الرسوم السنوية اللي ينشرها البنك ل${heldName}. موعدها الجاي ${dayAr(CUSTOMER.nextFeeDate)} (موعد العميل النموذجي).`, lines: [{ label: "الرسوم السنوية المنشورة", value: `${kNum(n.fee)} ريال` }] }
    : null;
  const tFx: Trace | null = n
    ? {
        ruleAr: `مشترياتك برا السعودية بالشهر، في 12 شهر، في رسوم العملة اللي ينشرها البنك ل${heldName}${held[0]?.foreignTxFee != null ? ` (${held[0].foreignTxFee}%)` : ""}.`,
        purchases: PURCHASES.filter((p) => p.category === "international"),
        category: "international",
      }
    : null;
  const tBills: Trace = {
    ruleAr: "لكل فاتورة: اللي تدفعه الحين ناقص البديل الأرخص، في 12 شهر. هذي أمثلة، مو أسعار مؤكدة.",
    lines: BILLS_SORTED.filter((b) => billSaving(b).yearly > 0).map((b) => ({ label: `${b.nameAr}: ${kNum(b.nowMonthly)} ← ${kNum(billSaving(b).with?.monthly ?? 0)} ريال بالشهر`, value: `${kNum(billSaving(b).yearly)} ريال بالسنة`, example: !b.verified })),
  };
  const tHarvest: Trace | null = n
    ? {
        ruleAr: "مجموع أربعة أرقام: ثلاثة من محرّك البطاقات على أرقام البنوك المنشورة، وواحد من فواتيرك.",
        lines: [
          { label: "البطاقة الغلط", value: `${kNum(n.wrongCard)} ريال` },
          { label: "الرسوم السنوية", value: `${kNum(n.fee)} ريال` },
          { label: "رسوم العملة", value: `${kNum(n.fx)} ريال` },
          { label: "فواتيرك واشتراكاتك", value: `${kNum(BILLS_SAVING)} ريال`, example: BILLS_EXAMPLE },
          { label: "المجموع", value: `${kNum(n.harvest)} ريال` },
        ],
      }
    : null;

  const shared = { n, h, s, held, heldIds, byId, suggestedCards, islamicOnly, compare, setCompare, go, matched, offers, heldOfferCount, rightCard, heldName, tWrong, tFee, tFx, tBills, tHarvest, pricing } as const;
  const loading = loadingCards || engine.state === "loading";
  const needsEngine = !["start", "question", "reading"].includes(screen);
  const tourAt = TOUR.findIndex((t) => t.screen === screen);

  return (
    <TraceCtx.Provider value={openTrace}>
      <p className="demo-ribbon" data-testid="demo-ribbon">
        عرض تجريبي · عميل نموذجي وأرقام بطاقات حقيقية
      </p>
      <div className={`k k-page demo-page${tour ? " is-tour" : ""}`} data-testid={`demo-${screen}`}>
        {needsEngine && engine.state === "error" ? (
          <KCard>
            <p className="k-text">ما قدرنا نحسب الحين.</p>
            <KButton variant="secondary" onClick={() => setAgain((x) => x + 1)}>
              جرّب مرة ثانية
            </KButton>
          </KCard>
        ) : needsEngine && (loading || !n) ? (
          <p className="k-text" aria-live="polite">
            نحسب على أرقام البنوك…
          </p>
        ) : screen === "start" ? (
          <Start go={go} tour={tour} />
        ) : screen === "question" ? (
          <Question compare={compare} setCompare={setCompare} go={go} />
        ) : screen === "reading" ? (
          <Reading go={go} />
        ) : screen === "harvest" ? (
          <Harvest {...shared} tour={tour} />
        ) : screen === "share" ? (
          <Share {...shared} />
        ) : screen === "cards" ? (
          <Cards {...shared} />
        ) : screen === "fees" ? (
          <Fees {...shared} />
        ) : screen === "offers" ? (
          <Offers {...shared} />
        ) : screen === "alternatives" ? (
          <Alternatives {...shared} />
        ) : screen === "purchases" ? (
          <Purchases {...shared} />
        ) : (
          <Guard {...shared} tour={tour} />
        )}
      </div>
      {tour ? (
        <div className="k demo-tour" role="region" aria-label="جولة المستثمر" data-testid="demo-tour">
          <p className="demo-tour-text">
            <b>
              {tourAt >= 0 ? tourAt + 1 : "·"} من {TOUR.length}
            </b>{" "}
            {tourAt >= 0 ? TOUR[tourAt].captionAr : "هالشاشة خارج الجولة. «التالي» يرجّعك لها."}
          </p>
          <div className="demo-tour-acts">
            <KButton variant="secondary" size="row" disabled={tourAt <= 0} onClick={() => go(TOUR[Math.max(0, tourAt - 1)].screen)} testId="demo-tour-back">
              السابق
            </KButton>
            <KButton
              size="row"
              disabled={tourAt === TOUR.length - 1}
              onClick={() => {
                if (!compare) setCompare("all");
                go(TOUR[tourAt < 0 ? 0 : Math.min(TOUR.length - 1, tourAt + 1)].screen);
              }}
              testId="demo-tour-next"
            >
              التالي
            </KButton>
            <button
              type="button"
              className="k-link"
              onClick={() => {
                writeSession(TOUR_KEY, null);
                setTour(false);
              }}
            >
              إنهاء الجولة
            </button>
          </div>
        </div>
      ) : null}
      <KSheet open={traceOpen} onOpenChange={setTraceOpen} title="من وين هالرقم؟">
        {trace ? (
          <div className="k-stack" data-testid="demo-trace">
            <p className="k-text">{trace.ruleAr}</p>
            {trace.lines ? (
              <ul className="demo-list">
                {trace.lines.map((l) => (
                  <li key={l.label} className="demo-line">
                    <span>
                      {l.label} {l.example ? <KLabel>مثال</KLabel> : null}
                    </span>
                    <span className="demo-line-end">{l.value}</span>
                  </li>
                ))}
              </ul>
            ) : null}
            {trace.purchases ? <PurchaseList items={trace.purchases.slice(0, 8)} /> : null}
            <Link href={`/demo/purchases${trace.category ? `?cat=${trace.category}` : ""}`} className="k-link">
              شوف المشتريات النموذجية
            </Link>
          </div>
        ) : null}
      </KSheet>
    </TraceCtx.Provider>
  );
}

type Shared = {
  n: { fee: number; fx: number; heldRewards: number; heldNet: number; bestNet: number; wrongCard: number; cards: number; harvest: number } | null;
  h: Holdings | null;
  s: EngineReply["suggested"];
  held: CreditCard[];
  heldIds: number[];
  byId: Map<number, CreditCard>;
  suggestedCards: CreditCard[];
  islamicOnly: boolean;
  compare: Compare | null;
  setCompare: (c: Compare) => void;
  go: (s: string, replace?: boolean) => void;
  matched: { p: Purchase; o: Offer }[];
  offers: Offer[];
  heldOfferCount: number | null;
  rightCard: (cat: Cat) => CreditCard | null;
  heldName: string;
  tWrong: Trace | null;
  tFee: Trace | null;
  tFx: Trace | null;
  tBills: Trace;
  tHarvest: Trace | null;
  pricing: "monthly" | "share";
};

const BACK = { label: "حصادي", href: "/demo/harvest" };

// ------------------------------------------------------------------ 1. start

function Start({ go, tour }: { go: (s: string) => void; tour: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [picked, setPicked] = useState(false);
  // The picker is real, the file is never read: either way it closes, the demo says it uses the sample.
  const closed = useCallback(() => {
    setPicked(true);
    window.setTimeout(() => go("question"), 1400);
  }, [go]);
  useEffect(() => {
    const el = input.current;
    if (!el) return;
    el.addEventListener("cancel", closed);
    return () => el.removeEventListener("cancel", closed);
  }, [closed]);
  return (
    <>
      <div className="k k-panel demo-hero">
        <p className="k-total-label">كل بنك عنده فريق يشتغل على فلوسك. الحين أنت عندك واحد.</p>
        <h1 className="demo-hero-title">كم ضاع عليك هالسنة؟</h1>
        <p className="k-total-sub">ارفع كشف حسابك من البنك لآخر 3 شهور. في أقل من دقيقة تشوف وين راحت ريالاتك، وكم ضاع عليك، وكيف يرجع.</p>
      </div>
      {picked ? (
        <p className="k-text demo-note" role="status" data-testid="demo-sample-note">
          عرض تجريبي: نستخدم كشفاً نموذجياً
        </p>
      ) : null}
      {/* On the site (20 Nov 2026, Nasser: «sample now, real reading next»): said before he picks a file, not after. */}
      {!tour ? (
        <KCard testId="demo-start-honest">
          <p className="k-text">
            <KLabel>عرض تجريبي</KLabel> قراءة كشفك الحقيقي نجهّزها. الحين نوريك النتيجة على عميل نموذجي، وأي ملف تختاره ما نقراه ولا نرفعه.
          </p>
        </KCard>
      ) : null}
      <KCard soft>
        <p className="demo-trust-title">
          <Lock aria-hidden /> كشفك ما يطلع من جوالك
        </p>
        <p className="k-text">ما نطلب رقم بطاقة، ولا كلمة سر، ولا ربط بالبنك.</p>
      </KCard>
      <input ref={input} type="file" accept=".pdf,.csv,.xls,.xlsx,image/*" className="demo-file" tabIndex={-1} aria-hidden onChange={closed} />
      <KBar>
        <KButton block onClick={() => input.current?.click()} testId="demo-upload">
          <FileText aria-hidden /> ارفع كشفي
        </KButton>
        <KButton block variant="secondary" onClick={() => go("question")} testId="demo-sample">
          جرّب بمثال
        </KButton>
      </KBar>
    </>
  );
}

// ------------------------------------------------------------------ 2. one question

function Question({ compare, setCompare, go }: { compare: Compare | null; setCompare: (c: Compare) => void; go: (s: string) => void }) {
  const pick = (c: Compare) => {
    setCompare(c);
    go("reading");
  };
  return (
    <>
      <h1 className="k-title" id="demo-q">
        وش نقارن بطاقتك فيه؟
      </h1>
      <div className="k-stack" role="group" aria-labelledby="demo-q">
        <KTile chosen={compare === "islamic"} onClick={() => pick("islamic")} testId="demo-compare-islamic">
          المتوافقة مع الشريعة بس
        </KTile>
        <KTile chosen={compare === "all"} onClick={() => pick("all")} testId="demo-compare-all">
          كل البطاقات
        </KTile>
      </div>
      <p className="k-text">نسألك قبل ما نعرض أي بطاقة، ونلتزم باختيارك.</p>
      <KBar>
        <Link href="/demo" className="k-link">
          رجوع
        </Link>
      </KBar>
    </>
  );
}

// ------------------------------------------------------------------ 3. reading

function Reading({ go }: { go: (s: string, replace?: boolean) => void }) {
  const [at, setAt] = useState(0);
  useEffect(() => {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timers = calm ? [window.setTimeout(() => setAt(3), 0)] : [1, 2, 3].map((i) => window.setTimeout(() => setAt(i), i * 420));
    timers.push(window.setTimeout(() => go("harvest", true), 1800));
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [go]);
  return (
    <div className="k-stack demo-reading" aria-live="polite">
      <h1 className="k-title">نقرأ كشفك على جوالك</h1>
      <ul className="demo-list">
        {["العمليات", "المتاجر", "البطاقات"].map((t, i) => (
          <li key={t} className={`demo-tick${at > i ? " is-done" : ""}`}>
            <Check aria-hidden /> {t}
          </li>
        ))}
      </ul>
    </div>
  );
}

// ------------------------------------------------------------------ 4. the harvest

function Row({ n, title, line, to, end, example = false, testId, onOpen }: { n: number; title: string; line: ReactNode; to: string; end: ReactNode; example?: boolean; testId: string; onOpen?: () => void }) {
  return (
    <li className="demo-row" data-testid={testId}>
      <span className="hv-step-n" aria-hidden>
        {n}
      </span>
      <Link href={to} className="demo-row-main" onClick={onOpen}>
        <b>
          {title} {example ? <KLabel>مثال</KLabel> : null}
        </b>
        <span className="k-text-2">{line}</span>
      </Link>
      <span className="demo-row-end">
        {end}
        <Link href={to} className="demo-row-go" aria-label={`افتح ${title}`} onClick={onOpen}>
          <ChevronLeft aria-hidden />
        </Link>
      </span>
    </li>
  );
}

/**
 * «حصادي» of the demo: the same order as the site's (Nasser's builder prompt, 20 Nov 2026). The number, then «خطتك،
 * بالترتيب» with the rows numbered and sorted by riyals, the two fee rows merged into «الرسوم», and the offers last
 * (they carry no riyal figure). One filled button, «ابدأ بالخطوة 1»; «خلّ وكيلك يحرسها» waits at the end of the walk.
 * The riyal rows still add up to the number.
 */
function Harvest({ n, compare, setCompare, heldOfferCount, tWrong, tFee, tFx, tBills, tHarvest, tour }: Shared & { tour: boolean }) {
  const open = useContext(TraceCtx);
  if (!n || !tWrong || !tFee || !tFx || !tHarvest) return null;
  const tFees: Trace = { ruleAr: "الرسوم السنوية اللي ينشرها البنك لبطاقتك، ومعها رسوم العملة على مشترياتك برا السعودية في 12 شهر.", lines: [{ label: "الرسوم السنوية", value: `${kNum(n.fee)} ريال` }, { label: "رسوم العملة", value: `${kNum(n.fx)} ريال` }, { label: "المجموع", value: `${kNum(n.fee + n.fx)} ريال` }] };
  const rows: { key: string; title: string; line: string; to: string; sar: number | null; trace?: Trace; example?: boolean }[] = [
    { key: "card", title: "بدّل بطاقتك", line: "مكافآت تفوتك بالسنة", to: "cards", sar: n.wrongCard, trace: tWrong },
    { key: "bills", title: "خفّض فواتيرك", line: "بدائل أرخص لاشتراكاتك", to: "alternatives", sar: BILLS_SAVING, trace: tBills, example: BILLS_EXAMPLE },
    { key: "fees", title: "الرسوم", line: "سنوية وعملة", to: "fees", sar: n.fee + n.fx, trace: tFees },
  ];
  const plan = [
    ...rows.filter((r) => (r.sar ?? 0) >= 1).sort((x, y) => (y.sar ?? 0) - (x.sar ?? 0)),
    ...(heldOfferCount ? [{ key: "offers", title: "عروض بطاقتك", line: "عروض على بطاقتك", to: "offers", sar: null } as (typeof rows)[number]] : []),
  ];
  const start = () => saveWalk({ steps: plan.map((r) => ({ name: r.title, href: pathOf(r.to) })), home: "/demo/harvest", end: { name: "خلّ وكيلك يحرسها", href: "/demo/guard" } });
  return (
    <>
      {/* The page's name for a screen reader; on screen the lit tab says it, and the number leads. */}
      <h1 className="sr-only">حصادي</h1>
      <div className="k k-panel" data-testid="demo-harvest-panel">
        <p className="k-total-label">ضاع عليك هالسنة</p>
        <p className="k-total-figure is-total demo-harvest-figure">
          <button type="button" className="demo-figure" onClick={() => open(tHarvest)} aria-label={`${kNum(n.harvest)} ريال. من وين هالرقم؟`} data-testid="demo-harvest-number">
            {kNum(n.harvest)}
          </button>
          <small>ريال</small>
        </p>
        <p className="k-total-sub">مو لأنك تصرف كثير. لأنك تدفع بالبطاقة الغلط.</p>
      </div>
      <section className="k-stack" aria-labelledby="demo-plan-t">
        <h2 id="demo-plan-t" className="k-section-title">
          خطتك، بالترتيب
        </h2>
        <ol className="demo-rows" data-testid="demo-plan">
          {plan.map((r, i) => (
            <Row
              key={r.key}
              n={i + 1}
              testId={`demo-row-${r.key}`}
              title={r.title}
              line={r.line}
              to={stepHref(pathOf(r.to), i)}
              onOpen={start}
              example={r.example}
              end={r.sar != null && r.trace ? <Amount sar={r.sar} trace={r.trace} testId={`demo-amount-${r.key}`} /> : <b className="demo-count">{`${kNum(heldOfferCount ?? 0)} عرض`}</b>}
            />
          ))}
        </ol>
      </section>
      <KCard soft>
        <p className="k-text" id="demo-compare-label">
          نقارن بطاقتك مع:
        </p>
        <div className="k-row" role="group" aria-labelledby="demo-compare-label">
          <KChip chosen={compare === "islamic"} onClick={() => setCompare("islamic")} testId="demo-switch-islamic">
            المتوافقة مع الشريعة بس
          </KChip>
          <KChip chosen={compare !== "islamic"} onClick={() => setCompare("all")} testId="demo-switch-all">
            كل البطاقات
          </KChip>
        </div>
      </KCard>
      <p className="hv-links">
        <Link href="/demo/purchases" className="k-link">
          شوف مشترياتي
        </Link>
        <Link href="/demo/share" className="k-link" data-testid="demo-go-share">
          شارك حصادك
        </Link>
      </p>
      {tour || !plan[0] ? null : (
        <KBar>
          <KButton block href={stepHref(pathOf(plan[0].to), 0)} onClick={start} testId="demo-start-walk">
            ابدأ بالخطوة 1
          </KButton>
        </KBar>
      )}
    </>
  );
}

// ------------------------------------------------------------------ 5. the share card

const SITE = "riyal-plus.onrender.com";
function Share({ n }: Shared) {
  const [src, setSrc] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const probe = useRef<HTMLDivElement>(null);
  const harvest = n?.harvest ?? 0;
  useEffect(() => {
    let alive = true;
    const draw = () => {
      const el = probe.current;
      if (!el || !alive) return;
      const cs = getComputedStyle(el);
      const W = 1080;
      const H = 1350;
      const cv = document.createElement("canvas");
      cv.width = W;
      cv.height = H;
      const c = cv.getContext("2d");
      if (!c) return;
      const family = getComputedStyle(document.body).fontFamily;
      c.fillStyle = cs.backgroundColor;
      c.fillRect(0, 0, W, H);
      c.direction = "rtl";
      c.textAlign = "center";
      c.fillStyle = cs.color;
      c.font = `600 54px ${family}`;
      c.fillText("حصاد بطاقتي 2026", W / 2, 190);
      c.font = `600 72px ${family}`;
      c.fillText("ضاع علي", W / 2, 470);
      c.fillStyle = cs.outlineColor;
      c.font = `700 250px ${family}`;
      c.direction = "ltr";
      c.fillText(kNum(harvest), W / 2, 740);
      c.direction = "rtl";
      c.fillStyle = cs.color;
      c.font = `600 72px ${family}`;
      c.fillText("ريال هالسنة", W / 2, 870);
      c.font = `500 46px ${family}`;
      c.fillText("وأنت؟ احسبها في أقل من دقيقة", W / 2, 1130);
      c.direction = "ltr";
      c.font = `600 44px ${family}`;
      c.fillText(SITE, W / 2, 1220);
      setSrc(cv.toDataURL("image/png"));
    };
    (document.fonts?.ready ?? Promise.resolve()).then(draw).catch(draw);
    return () => {
      alive = false;
    };
  }, [harvest]);
  const file = async () => (src ? new File([await (await fetch(src)).blob()], "riyal-plus-harvest.png", { type: "image/png" }) : null);
  const share = async () => {
    try {
      const f = await file();
      if (f && navigator.canShare?.({ files: [f] })) {
        await navigator.share({ files: [f], text: `ضاع علي ${kNum(harvest)} ريال هالسنة. وأنت؟ ${SITE}` });
        return;
      }
      if (navigator.share) {
        await navigator.share({ text: `ضاع علي ${kNum(harvest)} ريال هالسنة. وأنت؟`, url: `https://${SITE}` });
        return;
      }
      await navigator.clipboard.writeText(`ضاع علي ${kNum(harvest)} ريال هالسنة. وأنت؟ https://${SITE}`);
      setSaid("نسخنا النص. الصقه وين ما تبي.");
    } catch {
      setSaid("ما قدرنا نشاركها من هالمتصفح. اضغط على الصورة مطوّلاً واحفظها.");
    }
  };
  const save = () => {
    if (!src) return;
    const a = document.createElement("a");
    a.href = src;
    a.download = "riyal-plus-harvest.png";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setSaid("لو ما نزلت الصورة، اضغط عليها مطوّلاً واحفظها.");
  };
  return (
    <>
      <KPageHeader back={BACK} title="شارك حصادك" line="صورة بدون اسمك، وبدون اسم بطاقتك أو بنكك." />
      <div ref={probe} className="k k-panel demo-probe" aria-hidden />
      {src ? <img className="demo-share" src={src} width={1080} height={1350} alt={`حصاد بطاقتي 2026. ضاع علي ${kNum(harvest)} ريال هالسنة. وأنت؟ احسبها في أقل من دقيقة. ${SITE}`} data-testid="demo-share-image" /> : <p className="k-text">نجهّز الصورة…</p>}
      {said ? (
        <p className="k-text" role="status">
          {said}
        </p>
      ) : null}
      <KBar>
        <KButton block onClick={share} disabled={!src} testId="demo-share-go">
          شاركها
        </KButton>
        <KButton block variant="secondary" onClick={save} disabled={!src} testId="demo-share-save">
          احفظ الصورة
        </KButton>
      </KBar>
    </>
  );
}

// ------------------------------------------------------------------ 6. cards

function Cards({ n, h, s, held, suggestedCards, islamicOnly, heldName, tWrong }: Shared) {
  if (!n || !s?.holdings || !tWrong) return null;
  const tBest: Trace = {
    ruleAr: "اللي ترجعه لك هالبطاقات بالسنة على مشترياتك النموذجية، بعد رسومها السنوية ورسوم العملة. من أرقام البنوك المنشورة.",
    lines: s.holdings.cards.map((r) => {
      const c = suggestedCards.find((x) => x.id === r.cardId) ?? held.find((x) => x.id === r.cardId);
      return { label: c ? cardShortName(c.nameAr, c.bank?.slug) : "بطاقة", value: `${kNum(Math.round(r.net))} ريال بالسنة` };
    }),
  };
  const tHeld: Trace = {
    ruleAr: `${heldName} رجّعت ${kNum(n.heldRewards)} ريال، ورسومها السنوية ${kNum(n.fee)} ريال، ورسوم العملة ${kNum(n.fx)} ريال.`,
    lines: [
      { label: "مكافآتها بالسنة", value: `${kNum(n.heldRewards)} ريال` },
      { label: "الرسوم السنوية", value: `${kNum(n.fee)} ريال` },
      { label: "رسوم العملة", value: `${kNum(n.fx)} ريال` },
    ],
  };
  return (
    <>
      <KPageHeader back={BACK} title="البطاقة الصح" line={islamicOnly ? "نعرض البطاقات المتوافقة مع الشريعة بس، مثل ما اخترت." : "نقارن مع كل البطاقات، مثل ما اخترت."} />
      <div className="k k-panel">
        <p className="k-total-label">المحفظة اللي نقترحها ترجع لك</p>
        <p className="k-total-figure is-total">
          <Amount sar={n.bestNet} trace={tBest} tone="panel" unit="" testId="demo-best-net" />
          <small>ريال بالسنة</small>
        </p>
        <p className="k-total-sub">
          {n.heldNet < 0 ? "بطاقتك الحين تكلّفك " : "بطاقتك الحين ترجع لك "}
          <Amount sar={Math.abs(n.heldNet)} trace={tHeld} tone="panel" testId="demo-held-net" /> بالسنة
        </p>
      </div>
      <div className="k-stack demo-cards">
        {suggestedCards.map((c, at) => {
          const r = s.holdings!.cards.find((x) => x.cardId === c.id);
          const tCard: Trace = {
            ruleAr: `على ${r?.categoriesAr.join("، ") ?? "مشترياتك"}: ${kNum(r?.monthlySpend ?? 0)} ريال بالشهر. المكافآت ${kNum(Math.round(r?.rewardsSar ?? 0))} ريال بالسنة، ناقص رسومها ${kNum(Math.round(r?.fee ?? 0))} ريال ورسوم العملة ${kNum(Math.round(r?.fxCost ?? 0))} ريال.`,
            purchases: PURCHASES.filter((p) => h?.guide && s.holdings!.guide.some((g) => g.cardId === c.id && g.category === p.category)),
          };
          return (
            <KCard key={c.id} testId={`demo-card-${c.slug}`}>
              <KCardRow
                as="div"
                size="standard"
                art={<KCardPicture imageUrl={c.imageUrl} color={c.cardArtColor} name={c.nameAr} />}
                name={cardShortName(c.nameAr, c.bank?.slug)}
                bank={c.bank?.shortNameAr || c.bank?.nameAr}
                tag={held.some((x) => x.id === c.id) ? "معك" : "نقترح"}
              />
              <p className="k-row">
                <KLabel>{c.isIslamic ? "متوافقة مع الشريعة" : "تقليدية"}</KLabel>
              </p>
              <p className="k-text">
                ترجع لك <Amount sar={Math.round(r?.net ?? 0)} trace={tCard} testId={`demo-card-net-${c.slug}`} /> بالسنة بعد رسومها
              </p>
              <p className="k-text">{c.minSalary ? `الحد الأدنى للراتب اللي ينشره البنك: ${kNum(c.minSalary)} ريال` : "البنك ما ينشر حد أدنى للراتب"}</p>
              {c.applyUrl ? (
                <KButton block variant={at === 0 ? "primary" : "secondary"} href={c.applyUrl} external rel="noopener noreferrer">
                  قدّم من موقع البنك <ExternalLink aria-hidden />
                </KButton>
              ) : null}
            </KCard>
          );
        })}
      </div>
      <p className="k-text">تقدير من أرقام البنوك المنشورة، مو توصية ائتمانية، ولو تسدد المبلغ كامل كل شهر.</p>
    </>
  );
}

// ------------------------------------------------------------------ 7. fees

function Fees({ n, held, byId, suggestedCards, islamicOnly, heldName, tFee, tFx }: Shared) {
  const [letter, setLetter] = useState(false);
  const [fxOpen, setFxOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  if (!n || !tFee || !tFx) return null;
  const card = held[0];
  const remind = new Date(`${CUSTOMER.nextFeeDate}T09:00:00`);
  remind.setDate(remind.getDate() - 14);
  const ymd = (d: Date) => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
  const calendar = () => {
    const next = new Date(remind);
    next.setDate(next.getDate() + 1);
    const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Riyal+//Demo//AR", "BEGIN:VEVENT", `UID:riyal-plus-fee-${CUSTOMER.nextFeeDate}@demo`, `DTSTAMP:${ymd(new Date())}T000000Z`, `DTSTART;VALUE=DATE:${ymd(remind)}`, `DTEND;VALUE=DATE:${ymd(next)}`, `SUMMARY:الرسوم السنوية ل${heldName} بعد 14 يوم (${kNum(n.fee)} ريال)`, "DESCRIPTION:تذكير من ريال+ (عرض تجريبي). قرّر: تكمل بالبطاقة أو تطلب إعفاء أو تلغيها.", "END:VEVENT", "END:VCALENDAR"].join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([ics], { type: "text/calendar;charset=utf-8" }));
    a.download = "riyal-plus-fee-reminder.ics";
    document.body.appendChild(a);
    a.click();
    a.remove();
  };
  const text = `السادة خدمة عملاء ${card?.bank?.nameAr ?? "البنك"}،\n\nالسلام عليكم ورحمة الله وبركاته،\n\nأنا عميلكم وحامل ${card?.nameAr ?? "بطاقتكم الائتمانية"}. الرسوم السنوية للبطاقة ${kNum(n.fee)} ريال، وموعدها ${dayAr(CUSTOMER.nextFeeDate)}.\n\nأرجو إعفائي من الرسوم السنوية لهذه السنة، أو تحويلي لبطاقة بدون رسوم سنوية.\n\nوإذا ما كان الإعفاء ممكناً، أرجو إفادتي قبل موعد الرسوم حتى أقرر في البطاقة.\n\nشاكر لكم تعاونكم.`;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };
  const lowFx = [...byId.values()]
    .filter((c) => !c.slug.endsWith("-business") && c.foreignTxFee != null && (!islamicOnly || compliant(c)) && !held.some((x) => x.id === c.id) && !suggestedCards.some((x) => x.id === c.id))
    .sort((a, b) => (a.foreignTxFee ?? 0) - (b.foreignTxFee ?? 0))
    .slice(0, 3);
  return (
    <>
      <KPageHeader back={BACK} title="الرسوم" line={`على ${heldName}`} />
      <KCard testId="demo-fee-annual">
        <h2 className="k-section-title">الرسوم السنوية</h2>
        <p className="k-text">
          <Amount sar={n.fee} trace={tFee} tone="ink" testId="demo-fee-amount" /> · موعدها الجاي {dayAr(CUSTOMER.nextFeeDate)}
        </p>
        <p className="k-text">البنك ينبّهك قبل الرسوم بـ14 يوم على الأقل، وتقدر تلغي خلالها بدون رسوم.</p>
        <KButton block onClick={calendar} testId="demo-fee-calendar">
          <CalendarPlus aria-hidden /> أضف التذكير للتقويم
        </KButton>
        <KButton block variant="secondary" onClick={() => setLetter(true)} testId="demo-fee-letter">
          اكتب لي طلب إعفاء
        </KButton>
      </KCard>
      <KCard testId="demo-fee-fx">
        <h2 className="k-section-title">رسوم العملة</h2>
        <p className="k-text">
          دفعت <Amount sar={n.fx} trace={tFx} tone="ink" testId="demo-fx-amount" /> هالسنة على مشترياتك برا السعودية
        </p>
        <button type="button" className="k-link" onClick={() => setFxOpen(true)} data-testid="demo-fx-compare">
          قارن رسوم العملة بين البطاقات <ChevronLeft aria-hidden />
        </button>
      </KCard>
      <KSheet open={letter} onOpenChange={setLetter} title="طلب إعفاء من الرسوم السنوية" line="انسخه وأرسله لبنكك من قنواته الرسمية.">
        <p className="k-text demo-letter" data-testid="demo-letter-text">
          {text}
        </p>
        <KButton block onClick={copy}>
          <Copy aria-hidden /> {copied ? "نسخناه" : "انسخ الطلب"}
        </KButton>
      </KSheet>
      <KSheet open={fxOpen} onOpenChange={setFxOpen} title="رسوم العملة بين البطاقات" line="النسبة اللي ينشرها كل بنك على المشتريات برا السعودية.">
        <ul className="demo-list">
          {[...held, ...suggestedCards.filter((c) => !held.some((x) => x.id === c.id)), ...lowFx].map((c) => (
            <li key={c.id} className="demo-line">
              <span>
                {cardShortName(c.nameAr, c.bank?.slug)} {held.some((x) => x.id === c.id) ? <KLabel>معك</KLabel> : null}
              </span>
              <span className="demo-line-end">{c.foreignTxFee != null ? `${c.foreignTxFee}%` : "البنك ما ينشرها"}</span>
            </li>
          ))}
        </ul>
      </KSheet>
    </>
  );
}

// ------------------------------------------------------------------ 8. offers

function Offers({ matched, byId, heldIds, islamicOnly }: Shared) {
  const today = new Date().toISOString().slice(0, 10);
  const who = (o: Offer) => {
    const names = o.cardIds
      .map((id) => byId.get(id))
      .filter((c): c is CreditCard => c != null && (!islamicOnly || compliant(c)))
      .map((c) => `${cardShortName(c.nameAr, c.bank?.slug)}${heldIds.includes(c.id) ? " (معك)" : ""}`);
    return names.length > 0 ? names.join("، ") : (o.cardsAr ?? "بطاقتك");
  };
  const running = [...new Map(matched.filter((x) => !x.o.endsAt || x.o.endsAt >= today).map((x) => [x.o.id, x.o])).values()];
  const [allNext, setAllNext] = useState(false);
  // What the missed offers would have saved, on the offers that publish a percent (the same sum their rows show).
  const missedTotal = matched.reduce((t, { p, o }) => t + (o.pct != null ? Math.round((p.amount * o.pct) / 100) : 0), 0);
  return (
    <>
      <KPageHeader back={BACK} title="عروض على مشترياتك" line="بس العروض اللي تطابق متجر اشتريت منه وبطاقة معك أو اقترحناها." />
      <section className="k-stack" data-testid="demo-offers-next">
        <h2 className="k-section-title">الجاية</h2>
        {running.length === 0 ? <p className="k-text">ما فيه عرض شغّال الحين على متاجرك.</p> : null}
        <div className="k-stack">
          {running.slice(0, allNext ? running.length : 5).map((o, at) => (
            <KCard key={o.id} soft>
              <p className="k-text demo-with-pic">
                <KPic src={o.imageUrl} name={o.merchantAr} small />
                <span>
                  <b>{o.merchantAr}</b> · {o.titleAr}
                </span>
              </p>
              <p className="k-text">
                البطاقة: {who(o)} · {o.endsAt ? `لين ${dayAr(o.endsAt)}` : "بدون تاريخ نهاية منشور"} · حسب شروط البنك
              </p>
              {at === 0 ? (
                <KButton size="row" href={o.url} external rel="noopener noreferrer" testId="demo-offer-first">
                  صفحة العرض عند البنك <ExternalLink aria-hidden />
                </KButton>
              ) : (
                <a className="k-link" href={o.url} target="_blank" rel="noopener noreferrer">
                  المصدر: صفحة العرض عند البنك <ExternalLink aria-hidden />
                </a>
              )}
            </KCard>
          ))}
        </div>
        {!allNext && running.length > 5 ? (
          <button type="button" className="k-link" onClick={() => setAllNext(true)} data-testid="demo-offers-more">
            شوف الباقي ({kNum(running.length - 5)})
          </button>
        ) : null}
      </section>
      <details className="demo-fold" data-testid="demo-offers-missed">
        <summary>
          <b>فاتتك</b> {kNum(matched.length)} {matched.length === 1 ? "عرض" : "عروض"}
          {missedTotal > 0 ? <> · كانت توفّر لك ≈ {kNum(missedTotal)} ريال</> : null}
        </summary>
        {matched.length === 0 ? <p className="k-text">ما لقينا عرضاً منشوراً يطابق مشترياتك النموذجية الحين.</p> : null}
        <div className="k-stack">
          {matched.map(({ p, o }, i) => {
            const saving = o.pct != null ? Math.round((p.amount * o.pct) / 100) : null;
            return (
              <KCard key={`${o.id}-${i}`}>
                <p className="k-text demo-with-pic">
                  <KPic src={o.imageUrl} name={p.merchantAr} small />
                  <span>
                    <b>{p.merchantAr}</b> · اشتريت بـ{kNum(p.amount)} ريال يوم {dayAr(p.date)}
                  </span>
                </p>
                <p className="k-text">
                  {o.titleAr}
                  {saving != null ? (
                    <>
                      {" "}
                      · كان يوفّر لك <Amount sar={saving} approx trace={{ ruleAr: `مبلغ العملية ${kNum(p.amount)} ريال في نسبة العرض المنشور (${o.pct}%). تقدير: العرض منشور اليوم، وما نعرف لو كان شغّال يوم الشراء.`, purchases: [p] }} />
                    </>
                  ) : null}
                </p>
                <p className="k-text">
                  البطاقة: {who(o)} · {o.endsAt ? `لين ${dayAr(o.endsAt)}` : "بدون تاريخ نهاية منشور"} · حسب شروط البنك
                </p>
                <a className="k-link" href={o.url} target="_blank" rel="noopener noreferrer">
                  المصدر: صفحة العرض عند البنك <ExternalLink aria-hidden />
                </a>
              </KCard>
            );
          })}
        </div>
      </details>
      <KCard soft testId="demo-offers-members">
        <h2 className="k-section-title">
          عروض حصرية لأعضاء ريال+ <KLabel>مثال</KLabel>
        </h2>
        <p className="k-text">هنا تطلع لك عروض ما يلقاها غير أعضاء ريال+، على المتاجر اللي تشتري منها.</p>
      </KCard>
    </>
  );
}

// ------------------------------------------------------------------ 9. cheaper alternatives

function Alternatives({ matched, rightCard, tBills }: Shared) {
  const [how, setHow] = useState<{ bill: Bill; s: Suggestion } | null>(null);
  return (
    <>
      <KPageHeader back={BACK} title="اشتراكاتك وفواتيرك" line="بدائل أرخص لكل وحدة، من الأكبر توفيراً." />
      <div className="k-stack">
        {BILLS_SORTED.map((b, billAt) => {
          const best = billSaving(b);
          const right = b.category ? rightCard(b.category as Cat) : null;
          const offersHere = b.category ? matched.filter((x) => x.p.category === b.category) : [];
          return (
            <KCard key={b.id} testId={`demo-bill-${b.id}`}>
              <div className="demo-bill-head">
                <BillArt id={b.id} />
                <div className="demo-bill-words">
                  <h2 className="k-section-title">
                    {b.nameAr} {!b.verified ? <KLabel>مثال</KLabel> : null}
                  </h2>
                  <p className="k-text">تدفع الحين {kNum(b.nowMonthly)} ريال بالشهر</p>
                  {b.provider ? (
                    <p className="k-text demo-provider" data-testid={`demo-bill-provider-${b.id}`}>
                      <BrandMark mark={b.provider.mark} small /> عند {b.provider.nameAr} {b.provider.fictional ? <KLabel>شركة خيالية</KLabel> : null}
                    </p>
                  ) : null}
                </div>
              </div>
              {b.rightCardOnly ? (
                <>
                  <p className="k-text">
                    <b>ادفع بالبطاقة الصح</b>
                    {right ? `: ${cardShortName(right.nameAr, right.bank?.slug)}` : ""}
                  </p>
                  {offersHere.length > 0 ? (
                    <ul className="demo-list">
                      {offersHere.map(({ o }, i) => (
                        <li key={`${o.id}-${i}`} className="demo-line demo-line--pic">
                          <span className="demo-with-pic">
                            <KPic src={o.imageUrl} name={o.merchantAr} small />
                            {o.merchantAr}
                          </span>
                          <span className="demo-line-end">{o.titleAr}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="k-text">ما فيه عرض منشور يطابق مشترياتك هنا الحين.</p>
                  )}
                </>
              ) : (
                <>
                  {best.yearly > 0 ? (
                    <p className="k-text">
                      توفّر <Amount sar={best.yearly} trace={tBills} per="بالسنة" testId={`demo-bill-saving-${b.id}`} />
                    </p>
                  ) : null}
                  <ul className="demo-list">
                    {b.suggestions.map((sg) => (
                      <li key={sg.titleAr} className={`demo-suggest${sg.provider ? " has-mark" : ""}`}>
                        {sg.provider ? <BrandMark mark={sg.provider.mark} /> : null}
                        <div className="demo-suggest-words">
                          <p className="k-text">
                            <KLabel>{sg.tagAr}</KLabel> {sg.titleAr}
                          </p>
                          {sg.provider ? (
                            <p className="k-text demo-provider">
                              <b>{sg.provider.nameAr}</b> {sg.provider.fictional ? <KLabel>شركة خيالية</KLabel> : null}
                            </p>
                          ) : null}
                          <p className="k-text">{sg.monthly != null ? `تقدر تدفع ${kNum(sg.monthly)} ريال بالشهر` : "السعر يعتمد على باقتك، شوفه عند مزوّدك"}</p>
                          {/* The step's one action (Nasser's builder prompt): how to switch to the biggest saving. */}
                          {billAt === 0 && sg === best.with ? (
                            <KButton size="row" onClick={() => setHow({ bill: b, s: sg })} testId="demo-how-best">
                              كيف أبدّل؟
                            </KButton>
                          ) : (
                            <button type="button" className="k-link" onClick={() => setHow({ bill: b, s: sg })}>
                              كيف أبدّل؟ <ChevronLeft aria-hidden />
                            </button>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </KCard>
          );
        })}
      </div>
      <KSheet open={how != null} onOpenChange={(v) => !v && setHow(null)} title="كيف أبدّل؟" line={how ? `${how.bill.nameAr}: ${how.s.titleAr}` : undefined}>
        <ol className="demo-steps">{how?.s.stepsAr.map((t) => <li key={t}>{t}</li>)}</ol>
      </KSheet>
    </>
  );
}

// ------------------------------------------------------------------ 10. purchases

function Purchases({ rightCard }: Shared) {
  const [cat, setCat] = useState<Cat | "all">(() => {
    const q = new URLSearchParams(window.location.search).get("cat");
    return q && (CATS as string[]).includes(q) ? (q as Cat) : "all";
  });
  const shown = PURCHASES.filter((p) => cat === "all" || p.category === cat);
  const [list, setList] = useState(() => new URLSearchParams(window.location.search).has("cat"));
  return (
    <>
      <KPageHeader back={BACK} title="مشترياتي" line={`${kNum(MONTHLY_TOTAL)} ريال في ${kNum(PURCHASES.length)} عملية، من كشف العميل النموذجي.`} />
      <ul className="demo-list" data-testid="demo-purchase-totals">
        {CATS.filter((c) => MONTHLY[c] > 0)
          .sort((x, y) => MONTHLY[y] - MONTHLY[x])
          .map((c) => (
            <li key={c} className="demo-line">
              <span>
                <b>{CAT_AR[c]}</b>
                <span className="k-text-2"> · {kNum(PURCHASES.filter((p) => p.category === c).length)} عملية</span>
              </span>
              <span className="demo-line-end">{kNum(MONTHLY[c])} ريال</span>
            </li>
          ))}
      </ul>
      {!list ? (
        <button type="button" className="k-link" onClick={() => setList(true)} data-testid="demo-purchases-open">
          شوف العمليات ({kNum(PURCHASES.length)})
        </button>
      ) : null}
      {list ? (
        <>
      <div className="k-row" role="group" aria-label="نوع الصرف">
        <KChip chosen={cat === "all"} onClick={() => setCat("all")}>
          الكل
        </KChip>
        {CATS.filter((c) => MONTHLY[c] > 0).map((c) => (
          <KChip key={c} chosen={cat === c} onClick={() => setCat(c)} testId={`demo-cat-${c}`}>
            {CAT_AR[c]}
          </KChip>
        ))}
      </div>
      <ul className="demo-list" data-testid="demo-purchase-list">
        {shown.map((p, i) => {
          const right = rightCard(p.category);
          return (
            <li key={`${p.date}-${p.merchantAr}-${i}`} className="demo-line demo-purchase">
              <span>
                <b>{p.merchantAr}</b>
                <span className="k-text-2">
                  {" "}
                  · {CAT_AR[p.category]} · {dayAr(p.date)}
                </span>
                {right ? <span className="demo-right">البطاقة الصح: {cardShortName(right.nameAr, right.bank?.slug)}</span> : null}
              </span>
              <span className="demo-line-end">{kNum(p.amount)} ريال</span>
            </li>
          );
        })}
      </ul>
        </>
      ) : null}
    </>
  );
}

// ------------------------------------------------------------------ 11. the guard

function Guard({ n, rightCard, pricing, tour }: Shared & { tour: boolean }) {
  const [booked, setBooked] = useState(false);
  if (!n) return null;
  const wrong = PURCHASES.filter((p) => rightCard(p.category) != null);
  return (
    <>
      <KPageHeader back={BACK} title="ريال+ يحرس ريالاتك كل شهر" />
      <KCard testId="demo-guard-report">
        <h2 className="k-section-title">
          تقرير هالشهر <KLabel>عميل نموذجي</KLabel>
        </h2>
        <ul className="demo-list">
          <li className="demo-line">
            <span>
              <b>الرسوم السنوية</b>
              <span className="k-text-2"> · {dayAr(CUSTOMER.nextFeeDate)}، ونذكّرك قبلها بـ14 يوم</span>
            </span>
            <span className="demo-line-end">{kNum(n.fee)} ريال</span>
          </li>
          <li className="demo-line">
            <span>
              <b>تغيّر في مزايا بطاقتك</b> <KLabel>مثال</KLabel>
              <span className="k-text-2"> · البنك غيّر نسبة المكافآت على نوع من مشترياتك</span>
            </span>
          </li>
          <li className="demo-line">
            <span>
              <b>مشتريات بالبطاقة الغلط</b>
              <span className="k-text-2"> · كان لها بطاقة ترجع لك أكثر</span>
            </span>
            <span className="demo-line-end">{kNum(wrong.length)} عملية</span>
          </li>
        </ul>
        <Link href="/demo/purchases" className="k-link">
          شوف العمليات <ChevronLeft aria-hidden />
        </Link>
      </KCard>
      <div className="k k-panel" data-testid="demo-guard-counter">
        <p className="k-total-label">
          رجّعنا لك هالسنة {CUSTOMER.recoveredIsExample ? <KLabel>مثال</KLabel> : null}
        </p>
        <p className="k-total-figure is-total">
          <Amount sar={CUSTOMER.recoveredThisYear} tone="panel" unit="" trace={{ ruleAr: "رقم نموذجي من ملف العميل النموذجي، يوضّح شكل العدّاد. مو رقم حقيقي ولا من المحرّك." }} />
          <small>ريال</small>
        </p>
      </div>
      <KCard testId="demo-guard-price">
        <h2 className="k-section-title">السعر</h2>
        {/* The brackets are Nasser's to fill, and the investor's tour shows them as his brief says. On the site a visitor
            is never shown a blank: until the price is set, the page says so. */}
        {!tour ? (
          <p className="k-text demo-price" data-testid="demo-guard-price-soon">
            السعر نعلنه قبل ما نفتح الاشتراك.
          </p>
        ) : pricing === "share" ? <p className="k-text demo-price">ناخذ [النسبة]٪ من اللي نوفّره لك. ما وفّرنا، ما تدفع.</p> : <p className="k-text demo-price">[السعر] ريال بالشهر</p>}
        <KButton block onClick={() => setBooked(true)} testId="demo-guard-book">
          احجز مكاني
        </KButton>
        {booked ? (
          <p className="k-text" role="status" data-testid="demo-guard-booked">
            تم. هذا عرض تجريبي، ما حفظنا شيء.
          </p>
        ) : null}
      </KCard>
      <p className="k-text">ريال+ يشتغل لك، مو للبنك. وإذا بنك دفع لنا عمولة، نكتبها لك في نفس الصفحة.</p>
    </>
  );
}
