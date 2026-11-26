import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "wouter";
import { ArrowDown, ArrowLeft, CalendarClock, Check, ChevronLeft, ChevronRight, CreditCard as CardIcon, LayoutDashboard, Repeat, ShoppingBag, Sparkles, Sprout, Wallet } from "lucide-react";
import { useReducedMotion } from "framer-motion";
import type { CreditCard } from "@workspace/api-client-react";

import { categoryIcon } from "@/components/rp/category-icon";
import { CardArt, useHoldings } from "@/components/rp/wallet-phone";
import { trackEvent } from "@/lib/analytics";
import { num, type HeldLine } from "@/lib/my-wallet";
import { shortCardName } from "@/lib/offer-words";
import { BILL_TYPES, MOBILE_BRANDS, MOBILE_PLANS, SERVICES, cheaperPlans, serviceTips } from "@/lib/subs-catalog";
import { DAILY, SUBS, WALLET } from "@/lib/site-tabs";

import "./home-top.css";

/**
 * The home page's first two screens (25 Nov 2026, the owner's pick from «عشر صفحات رئيسية»): the hero says what
 * Riyal+ is for and shows it with real cards, and «رحلة الريال» (design 9 of the ten) explains the three places a
 * riyal comes back from, one station at a time.
 *
 * Nothing here is a typed figure. The cards, the «which card for which spending» lines, the rates and the yearly
 * total are the engine's own answer for a wallet built from nothing on 8,000 riyals a month (POST
 * /api/advisor/holdings, the request «محفظتي» sends), and are labelled as an example. Until it answers, or if it
 * fails, the hero shows three card faces with no claim on them and the stations keep their words without figures.
 */
const EXAMPLE_MONTHLY = 8000;
const NO_IDS: number[] = [];
const NO_AMOUNTS = {};
const FALLBACK_FACES = ["sab-cashback-visa", "alrajhi-signature-cashback-plus", "riyad-alhilal-platinum-cashback"];
const rate = (pct: number) => `${Number.isInteger(pct) ? pct : pct.toFixed(1)}%`;

export interface ExampleWallet {
  cards: CreditCard[];
  /** Which card carries each kind of spending, biggest spending first. */
  lines: (HeldLine & { card: CreditCard })[];
  net: number;
  monthly: number;
}

/** The wallet the engine suggests from nothing on the example spend; null until it answers. */
export function useExampleWallet(all: CreditCard[]): ExampleWallet | null {
  const { reply } = useHoldings(NO_IDS, EXAMPLE_MONTHLY, NO_AMOUNTS, "best", false, true);
  return useMemo(() => {
    const sug = reply?.suggested;
    if (!sug?.holdings || sug.net <= 0 || all.length === 0) return null;
    const byId = new Map(all.map((c) => [c.id, c]));
    const cards = sug.cardIds.map((id) => byId.get(id)).filter((c): c is CreditCard => c != null);
    const lines = sug.holdings.guide
      .filter((g) => g.monthly > 0 && g.ratePct != null && g.category !== "other" && byId.has(g.cardId))
      .sort((a, b) => b.monthly - a.monthly)
      .slice(0, 5)
      .map((g) => ({ ...g, card: byId.get(g.cardId)! }));
    if (cards.length === 0 || lines.length < 2) return null;
    return { cards, lines, net: sug.net, monthly: EXAMPLE_MONTHLY };
  }, [reply, all]);
}

const HERO_TEXT = "ريال+ دليلك للصرف بذكاء. اختر البطاقة الائتمانية اللي تناسبك، واعرف متى تستخدمها، ووفّر في اشتراكاتك بدون إلغائها.";

/**
 * The subscriptions side of the hero: a refund receipt (design 5 of the ten), because what comes back from
 * subscriptions is more than a cheaper price. Three ways, each from the subscriptions page's own catalogue: a
 * published phone plan that covers the same need, a subscription paid by the year at the company's own yearly price,
 * and the ready message to negotiate a lease from the official rent index. He ticks what he has and the total follows.
 */
interface ReceiptLine {
  key: string;
  way: string;
  title: string;
  line: string;
  /** Riyals a year; null when it is a way with no published figure. */
  yearly: number | null;
  valueAr?: string;
}
const RECEIPT: ReceiptLine[] = (() => {
  const out: ReceiptLine[] = [];
  const now = MOBILE_PLANS.find((p) => p.id === "stc-3plus");
  const best = now ? cheaperPlans(now, 30, 1)[0] : undefined;
  if (now && best) {
    const brand = MOBILE_BRANDS.find((b) => b.id === best.brand)?.nameAr ?? "";
    out.push({ key: "mobile", way: "بدّل", title: "باقة جوال تغطي حاجتك بأقل", line: `${best.name} عند ${brand} بدل ${now.name}، على 30 جيجا.`, yearly: (now.price - best.price) * 12 });
  }
  const video = SERVICES.find((s) => s.kind === "video" && s.plans.some((p) => p.yearly != null && p.price * 12 - p.yearly >= 1));
  const plan = video?.plans.find((p) => p.yearly != null && p.price * 12 - p.yearly >= 1);
  const tip = video && plan ? serviceTips({ [video.id]: plan.id })[0] : undefined;
  if (tip && tip.yearly != null) out.push({ key: "yearly", way: "سنوي", title: tip.titleAr, line: tip.lineAr, yearly: tip.yearly });
  const rent = BILL_TYPES.flatMap((b) => b.fixes).find((f) => f.copyAr);
  if (rent) out.push({ key: "talk", way: "فاوض", title: "فاوض على إيجارك قبل التجديد", line: "رسالة جاهزة ترسلها أنت، ومعها مؤشر الإيجار الرسمي لمدينتك.", yearly: null, valueAr: "رسالة جاهزة" });
  return out;
})();

function SubsDemo() {
  const reduce = useReducedMotion();
  const all = RECEIPT.map((l) => l.key);
  const [on, setOn] = useState<string[]>(all);
  const [touched, setTouched] = useState(false);
  // The receipt plays by itself: one line is struck out, the total drops, the line comes back, then the next one.
  // It stops as soon as he ticks a line himself; still for visitors who ask for less motion.
  const beat = useRef(0);
  useEffect(() => {
    if (touched || reduce || RECEIPT.length < 2) return;
    const t = window.setInterval(() => {
      beat.current += 1;
      const off = beat.current % 2 === 1 ? RECEIPT[((beat.current - 1) / 2) % RECEIPT.length].key : null;
      setOn(RECEIPT.map((l) => l.key).filter((k) => k !== off));
    }, 1700);
    return () => window.clearInterval(t);
  }, [touched, reduce]);
  const total = RECEIPT.filter((l) => on.includes(l.key)).reduce((t, l) => t + (l.yearly ?? 0), 0);
  const toggle = (key: string) => {
    setTouched(true);
    setOn((now) => (now.includes(key) ? now.filter((k) => k !== key) : [...now, key]));
    trackEvent("home_receipt_toggle", {});
  };
  return (
    <div className="rh-subs" data-testid="home-subs-demo">
      <p className="rh-q">وش عندك منها؟ اشطب اللي ما عندك، والمجموع يتغيّر.</p>
      <div className="rh-receipt">
        <p className="rh-receipt-head">
          <b>ريال<i>+</i></b>
          <span>إيصال استرجاع · مثال</span>
        </p>
        <ul>
          {RECEIPT.map((l) => {
            const picked = on.includes(l.key);
            return (
              <li key={l.key}>
                <button type="button" className={`rh-rline${picked ? " is-on" : ""}`} aria-pressed={picked} onClick={() => toggle(l.key)} data-testid={`button-home-receipt-${l.key}`}>
                  <span className="rh-rcheck" aria-hidden>{picked ? <Check size={16} /> : null}</span>
                  <span className="rh-rwords">
                    <span className="rh-rtop">
                      <i>{l.way}</i>
                      <b>{l.title}</b>
                    </span>
                    <small>{l.line}</small>
                  </span>
                  <em>{l.yearly != null ? <bdi>{num(l.yearly)}</bdi> : l.valueAr}</em>
                </button>
              </li>
            );
          })}
        </ul>
        <p className="rh-receipt-total" aria-live="polite" data-testid="text-home-receipt-total">
          <span>يرجع لك بالسنة</span>
          <b>≈ <bdi>{num(total)}</bdi> <small>ريال</small></b>
        </p>
      </div>
      <p className="rh-fine">من أسعار الشركات المنشورة والمصادر الرسمية. نبدّل ونفاوض ونرتّب، وما نقول لك الغِ الخدمة.</p>
    </div>
  );
}

export function HomeHero({ example }: { example: ExampleWallet | null }) {
  const reduce = useReducedMotion();
  const [side, setSide] = useState<"cards" | "subs">("cards");
  const [active, setActive] = useState(0);
  const [touched, setTouched] = useState(false);
  const lines = example?.lines ?? [];
  // The deck plays by itself until he picks a kind of spending; still for visitors who ask for less motion.
  useEffect(() => {
    if (touched || reduce || side !== "cards" || lines.length < 2) return;
    const t = window.setInterval(() => setActive((i) => (i + 1) % lines.length), 2800);
    return () => window.clearInterval(t);
  }, [touched, reduce, side, lines.length]);
  const line = lines[Math.min(active, Math.max(0, lines.length - 1))];
  const pick = (i: number) => {
    setActive(i);
    if (!touched) {
      setTouched(true);
      trackEvent("home_deck_pick", {});
    }
  };
  // The card that carries the chosen spending comes to the front; the others keep their order behind it.
  const order = example ? [...example.cards].sort((a, b) => Number(b.id === line?.cardId) - Number(a.id === line?.cardId)) : [];
  const more = () => {
    trackEvent("home_more", {});
    document.getElementById("journey")?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  };
  // On a computer the deck leans toward the pointer, a few degrees.
  const stage = useRef<HTMLDivElement | null>(null);
  const lean = (e: React.PointerEvent) => {
    if (reduce || e.pointerType !== "mouse" || !stage.current) return;
    const r = stage.current.getBoundingClientRect();
    stage.current.style.setProperty("--lx", String(((e.clientX - r.left) / r.width - 0.5) * 2));
    stage.current.style.setProperty("--ly", String(((e.clientY - r.top) / r.height - 0.5) * 2));
  };
  const rest = () => {
    stage.current?.style.setProperty("--lx", "0");
    stage.current?.style.setProperty("--ly", "0");
  };
  const tabs: { key: "cards" | "subs"; label: string; Icon: typeof CardIcon }[] = [
    { key: "cards", label: "بطاقاتك", Icon: CardIcon },
    { key: "subs", label: "اشتراكاتك", Icon: Repeat },
  ];

  return (
    <section className="rh-hero" aria-labelledby="rh-hero-title" data-testid="home-hero">
      <span className="rh-glow rh-glow--a" aria-hidden />
      <span className="rh-glow rh-glow--b" aria-hidden />
      <div className="rh-hero-in">
        <div className="rh-copy">
          <h1 id="rh-hero-title">
            <span className="rh-brand">ريال+</span> هنا تعرف كيف تستغل كل ريال، <em>وتستفيد منه.</em>
          </h1>
          <p className="rh-text">{HERO_TEXT}</p>
          <div className="rh-act">
            <button type="button" className="rh-btn rh-btn--ghost" onClick={more} data-testid="button-home-more">
              اعرف أكثر <ArrowDown size={18} aria-hidden />
            </button>
            <Link href={WALLET} className="rh-btn rh-btn--gold" onClick={() => trackEvent("home_design_wallet", { from: "hero" })} data-testid="link-home-design-wallet">
              ابدأ إدارة محفظتك
            </Link>
          </div>
          <p className="rh-free">مجاناً، بدون تسجيل وبدون رقم بطاقة.</p>
        </div>

        <div className="rh-stage" ref={stage} onPointerMove={lean} onPointerLeave={rest} data-testid="home-deck">
          <div className="rh-tabs" role="tablist" aria-label="جرّب بنفسك">
            {tabs.map(({ key, label, Icon }) => (
              <button key={key} type="button" role="tab" aria-selected={side === key} className={`rh-tab${side === key ? " is-on" : ""}`} onClick={() => { setSide(key); setTouched(true); trackEvent("home_stage_tab", { tab: key }); }} data-testid={`button-home-tab-${key}`}>
                <Icon size={18} aria-hidden /> {label}
              </button>
            ))}
          </div>
          {side === "subs" ? (
            <SubsDemo />
          ) : (
            <div className="rh-cards">
              <div className={`rh-deck rh-deck--${Math.min(3, Math.max(1, order.length || 3))}`} aria-hidden>
                {example
                  ? order.map((card, slot) => (
                      <div key={card.id} className={`rh-card rh-card--${slot}`}>
                        <CardArt card={card} />
                      </div>
                    ))
                  : FALLBACK_FACES.map((slug, slot) => (
                      <div key={slug} className={`rh-card rh-card--${slot}`}>
                        <img src={`${import.meta.env.BASE_URL}assets/cards/official/${slug}.png`} alt="" />
                      </div>
                    ))}
              </div>
              {example && line ? (
                <>
                  <p className="rh-answer" aria-live="polite" data-testid="text-home-deck-answer">
                    <i>مثال</i>
                    <span>{line.categoryAr}</span>
                    <b>{shortCardName(line.card.nameAr, line.card.bank.slug)}</b>
                    <em dir="ltr">{rate(line.ratePct!)}</em>
                  </p>
                  <p className="rh-q">وين تصرف؟ اضغط وشوف أي بطاقة ترجع لك أكثر.</p>
                  <div className="rh-chips" role="group" aria-label="نوع الصرف">
                    {lines.map((l, i) => {
                      const Icon = categoryIcon(l.category);
                      return (
                        <button key={l.category} type="button" className={`rh-chip${i === active ? " is-on" : ""}`} aria-pressed={i === active} onClick={() => pick(i)} data-testid={`button-home-deck-${l.category}`}>
                          {Icon ? <Icon size={18} aria-hidden /> : null}
                          {l.categoryAr}
                        </button>
                      );
                    })}
                  </div>
                  <p className="rh-note">ما فيه شي اسمه «أفضل بطاقة» بشكل عام. أفضل بطاقة لك تعتمد على صرفك، وفئاته، ووش تبي من المردود. وهنا نساعدك تعرفها.</p>
                </>
              ) : (
                <p className="rh-fine">لكل نوع صرف بطاقة ترجع لك أكثر. نرتّبها لك على صرفك أنت.</p>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

// ------------------------------------------------------------------ رحلة الريال

interface Station {
  key: string;
  node: string;
  title: string;
  /** What he does at this step, and what he gets from it. */
  doAr: string;
  getAr: string;
  href: string;
  cta: string;
}

export function HomeJourney({ example }: { example: ExampleWallet | null }) {
  const reduce = useReducedMotion();
  const top = example?.lines[0] ?? null;
  // 26 Nov 2026 (the owner: one path, clear stations): the stations are the site's own steps in the order he walks
  // them. Each says what he does there and what he gets, and opens its page.
  const stations: Station[] = [
    { key: "card", node: "1", title: "محفظتي", doAr: "جاوب كم تصرف على كل فئة: مقاضي، بنزين، مطاعم وغيرها. أربع خطوات، بدون تسجيل.", getAr: "نقترح لك البطاقات اللي تناسب صرفك، ونقول لك أي بطاقة تدفع فيها لكل فئة، وكم ترجع لك بالسنة.", href: WALLET, cta: "ابدأ من محفظتي" },
    { key: "bill", node: "2", title: "التزاماتي", doAr: "أضف اللي يتكرر عليك دفعه: جوالك، اشتراكاتك، وفواتيرك.", getAr: "تشوف كم تطلع بالشهر والسنة، وموعد كل واحد، ووين تقدر توفّر أو تفاوض. توقف أي التزام، تكمله، أو تاخذ تذكير قبل موعده.", href: SUBS, cta: "افتح التزاماتي" },
    { key: "board", node: "3", title: "صرفي", doAr: "ما تعبّي شي من جديد: اللوحة تجمع أجوبتك من «محفظتي» و«التزاماتي».", getAr: "بنود صرفك وكم حطّيت لكل بند، كم باقي لك هالشهر، ومواعيد التزاماتك. كل شي قدّامك وتتابعه بسهولة.", href: DAILY, cta: "افتح صرفي" },
    { key: "back", node: "ريال+", title: "ويرجع لك ريال+", doAr: "امشِ على الخطة: البطاقة الصح، والاشتراك الأرخص، والعرض اللي على بطاقتك.", getAr: "كل ريال تصرفه يرجّع لك شي. وقريباً تحط هدف، ومديرك المالي الذكي يساعدك توصله.", href: WALLET, cta: "ابدأ إدارة محفظتك" },
  ];
  const last = stations.length - 1;
  const [at, setAt] = useState(0);
  const [touched, setTouched] = useState(false);
  const [seen, setSeen] = useState(false);
  const box = useRef<HTMLDivElement | null>(null);
  // The riyal starts walking when the section is on screen, and stops as soon as he takes over.
  useEffect(() => {
    const el = box.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setSeen(e.isIntersecting), { threshold: 0.4 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    if (!seen || touched || reduce || at >= last) return;
    const t = window.setTimeout(() => setAt((i) => Math.min(last, i + 1)), 3200);
    return () => window.clearTimeout(t);
  }, [seen, touched, reduce, at, last]);
  const go = (i: number) => {
    setAt(Math.max(0, Math.min(last, i)));
    if (!touched) {
      setTouched(true);
      trackEvent("home_journey_step", {});
    }
  };
  const onKeys = (e: React.KeyboardEvent) => {
    // Right-to-left: the next station is to the left.
    if (e.key === "ArrowLeft") go(at + 1);
    else if (e.key === "ArrowRight") go(at - 1);
    else return;
    e.preventDefault();
    window.requestAnimationFrame(() => box.current?.querySelector<HTMLButtonElement>('[aria-selected="true"]')?.focus());
  };
  const s = stations[at];

  return (
    <section id="journey" className="rh-journey" aria-labelledby="rh-journey-title" data-testid="home-journey">
      <div className="rh-wrap" ref={box}>
        <p className="rh-kicker">رحلتك مع ريال+</p>
        <h2 id="rh-journey-title">أربع محطات، وكل ريال يرجّع لك شي</h2>
        <p className="rh-lead">كل محطة تبني على اللي قبلها: تجاوب مرة وحدة، وأجوبتك تمشي معك لين لوحتك. اضغط كل محطة وشوف وش تسوي فيها ووش تستفيد.</p>

        <div className="rh-line" role="tablist" aria-label="محطات رحلة الريال" onKeyDown={onKeys} style={{ ["--at" as string]: at, ["--n" as string]: last, ["--count" as string]: stations.length }}>
          <span className="rh-track" aria-hidden>
            <i />
          </span>
          {stations.map((st, i) => (
            <button
              key={st.key}
              type="button"
              role="tab"
              id={`rh-tab-${st.key}`}
              aria-selected={i === at}
              aria-controls="rh-panel"
              tabIndex={i === at ? 0 : -1}
              className={`rh-node${i === at ? " is-on" : i < at ? " is-done" : ""}${i === last ? " rh-node--plus" : ""}`}
              onClick={() => go(i)}
              data-testid={`button-home-station-${st.key}`}
            >
              <span className="rh-dot">{st.node}</span>
              <span className="rh-node-name">{st.title}</span>
            </button>
          ))}
        </div>

        <div id="rh-panel" role="tabpanel" aria-labelledby={`rh-tab-${s.key}`} className="rh-panel" key={s.key} data-testid="home-station-panel">
          <div className="rh-panel-words">
            <h3>{s.title}</h3>
            <dl className="rh-dl">
              <div>
                <dt>وش تسوي؟</dt>
                <dd>{s.doAr}</dd>
              </div>
              <div>
                <dt>وش تستفيد؟</dt>
                <dd>{s.getAr}</dd>
              </div>
            </dl>
            <Link href={s.href} className="rh-open" onClick={() => trackEvent("home_station_open", { station: s.key })} data-testid={`link-home-station-${s.key}`}>
              {s.cta} <ArrowLeft size={18} aria-hidden />
            </Link>
          </div>
          <div className={`rh-show rh-show--${s.key}`}>
            {s.key === "card" ? (
              top ? (
                <div className="rh-proof">
                  <div className="rh-proof-art" aria-hidden>
                    <CardArt card={top.card} />
                  </div>
                  <p>
                    <span>مثال: {top.categoryAr}</span>
                    <b>{shortCardName(top.card.nameAr, top.card.bank.slug)}</b>
                    <em dir="ltr">{rate(top.ratePct!)}</em>
                  </p>
                </div>
              ) : (
                <CardIcon className="rh-big-icon" aria-hidden />
              )
            ) : s.key === "bill" ? (
              <CalendarClock className="rh-big-icon" aria-hidden />
            ) : s.key === "board" ? (
              <LayoutDashboard className="rh-big-icon" aria-hidden />
            ) : example ? (
              <p className="rh-total">
                <span>مثال: يرجع بالسنة</span>
                <b>≈ {num(example.net)}</b>
                <em>ريال، على صرف {num(example.monthly)} بالشهر، بعد الرسوم.</em>
              </p>
            ) : (
              <Sprout className="rh-big-icon" aria-hidden />
            )}
          </div>
          <div className="rh-steps">
            <button type="button" className="rh-step" onClick={() => go(at - 1)} disabled={at === 0} data-testid="button-home-station-prev">
              <ChevronRight size={20} aria-hidden /> السابق
            </button>
            <span aria-hidden>
              {at + 1} / {stations.length}
            </span>
            <button type="button" className="rh-step" onClick={() => go(at + 1)} disabled={at === last} data-testid="button-home-station-next">
              التالي <ChevronLeft size={20} aria-hidden />
            </button>
          </div>
        </div>

        {/* 25 Nov 2026 (the owner: «وضّح موضوع التكامل»): the three stations are one picture of his money, not three tools. */}
        <div className="rh-one" aria-labelledby="rh-one-t" data-testid="home-one-place">
          <p className="rh-one-tag">لوحة «صرفي»</p>
          <h3 id="rh-one-t">وكل هذا قدّامك في مكان واحد</h3>
          <p>ما نجاوبك مرة ونمشي. لوحة متابعة وحدة تخليك على اطلاع بكل ريال يطلع منك: صرفك وفئاته، اشتراكاتك ومواعيدها، وبطاقاتك وعروضها. ومعك مساعدك المالي الذكي، تسأله ويجاوبك من أرقامك أنت.</p>
          <ul>
            <li>
              <Wallet aria-hidden />
              <b>صرفك وفئاته</b>
              <span>وين يروح كل شهر، على أي فئة، وبأي بطاقة دفعته.</span>
            </li>
            <li>
              <CalendarClock aria-hidden />
              <b>اشتراكاتك ومواعيدها</b>
              <span>كل اشتراك وفاتورة: كم تدفع عليه، ومتى موعده الجاي، ووين تقدر توفّر أو تفاوض.</span>
            </li>
            <li>
              <CardIcon aria-hidden />
              <b>بطاقاتك وعروضها</b>
              <span>كم ترجع لك كل وحدة بعد رسومها، وأي عرض عليها الحين.</span>
            </li>
            <li>
              <Sparkles aria-hidden />
              <b>مساعدك المالي الذكي <i>قريباً</i></b>
              <span>تحط هدف ويرتّب لك أذكى طريق له، وتسأله عن صرفك والتزاماتك.</span>
            </li>
          </ul>
        </div>

        <div className="rh-end">
          <Link href={WALLET} className="rh-btn rh-btn--plate" onClick={() => trackEvent("home_design_wallet", { from: "journey" })} data-testid="link-home-design-wallet-2">
            ابدأ إدارة محفظتك <ArrowLeft size={18} aria-hidden />
          </Link>
          <p>مجاناً، بدون تسجيل وبدون رقم بطاقة.</p>
        </div>
      </div>
    </section>
  );
}
