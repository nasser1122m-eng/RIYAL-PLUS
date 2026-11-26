import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "wouter";
import { ArrowDown, ArrowLeft, BadgePercent, BellRing, CalendarClock, ChevronLeft, ChevronRight, CreditCard as CardIcon, GitCompareArrows, Handshake, LayoutDashboard, Sparkles, Tags, Wallet, type LucideIcon } from "lucide-react";
import { useReducedMotion } from "framer-motion";
import type { CreditCard } from "@workspace/api-client-react";

import { CardArt, useHoldings } from "@/components/rp/wallet-phone";
import { trackEvent } from "@/lib/analytics";
import { num, type HeldLine } from "@/lib/my-wallet";
import { MOBILE_PLANS, cheaperPlans, money } from "@/lib/subs-catalog";
import { DAILY, DEALS, SUBS, WALLET } from "@/lib/site-tabs";

import "./home-top.css";

/**
 * The home page's first screens (26 Nov 2026, the owner: «أسهل وأقل كلام، ورموز أكثر، بدون تقليل المعلومات»).
 *  - The hero: the title, one line, two buttons, and beside them the path itself as a short line of stations
 *    (design 9 of the ten, «رحلة الريال»), the site's own sections in the order he walks them.
 *  - «رحلتك»: the same stations, one at a time, each a picture and a sentence or two.
 *  - «اكتشف أكثر»: for the visitor who wants to read on, every feature behind a question he might ask.
 *
 * No figure is typed. The card and the yearly total are the engine's answer for a wallet built from nothing on 8,000
 * riyals a month (POST /api/advisor/holdings); the phone plans are the subscriptions catalogue's published prices.
 * Each is marked «مثال». Until the engine answers, the pictures stay without a figure.
 */
const EXAMPLE_MONTHLY = 8000;
const NO_IDS: number[] = [];
const NO_AMOUNTS = {};
const FALLBACK_FACE = "alrajhi-signature-cashback-plus";

export interface ExampleWallet {
  cards: CreditCard[];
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

/** The subscriptions page's own example: a published phone plan, and the cheapest published one that covers 30 GB. */
const PLAN_NOW = MOBILE_PLANS.find((p) => p.id === "stc-3plus") ?? null;
const PLAN_BEST = PLAN_NOW ? (cheaperPlans(PLAN_NOW, 30, 1)[0] ?? null) : null;
const PLAN_SAVES = PLAN_NOW && PLAN_BEST ? Math.round((PLAN_NOW.price - PLAN_BEST.price) * 12) : null;

const HERO_TEXT = "ريال+ دليلك للصرف بذكاء. اختر البطاقة اللي تناسبك، واعرف متى تستخدمها، ووفّر في مصاريفك واشتراكاتك.";

type StationKey = "card" | "bill" | "board" | "back";
interface Station {
  key: StationKey;
  node: string;
  title: string;
  /** A few words for the hero's line of stations. */
  short: string;
  /** A sentence or two for the station's own card. */
  line: string;
  href: string;
  cta: string;
  Icon: LucideIcon;
}
const STATIONS: Station[] = [
  { key: "card", node: "1", title: "بطاقاتي", short: "البطاقة الصح لكل فئة صرف", line: "جاوب كم تصرف على كل فئة، ونقول لك أي بطاقة ترجع لك أكثر.", href: WALLET, cta: "ابدأ من بطاقاتي", Icon: CardIcon },
  { key: "bill", node: "2", title: "التزاماتي", short: "نفس الخدمة، بسعر أقل", line: "أضف اشتراكاتك وفواتيرك، ونوريك وين أرخص ووين تفاوض.", href: SUBS, cta: "افتح التزاماتي", Icon: Tags },
  { key: "board", node: "3", title: "صرفي", short: "لوحة وحدة تتابع فيها كل شي", line: "لوحة تجمع أجوبتك: كم باقي لك، بنودك، ومواعيد التزاماتك.", href: DAILY, cta: "افتح صرفي", Icon: LayoutDashboard },
  { key: "back", node: "ريال+", title: "ويرجع لك ريال+", short: "وكل ريال يرجّع لك شي", line: "امشِ على الخطة، وكل ريال تصرفه يرجّع لك شي.", href: WALLET, cta: "ابدأ إدارة بطاقاتي", Icon: Sparkles },
];

/** The small picture a station carries: a card and what it adds, a price and the cheaper one, a board, the total. */
function StationArt({ station, example, size }: { station: StationKey; example: ExampleWallet | null; size: "sm" | "lg" }) {
  const top = example?.lines[0]?.card ?? example?.cards[0] ?? null;
  if (station === "card")
    return (
      <span className={`rs-art rs-art--card rs-art--${size}`} aria-hidden>
        <span className="rs-face">{top ? <CardArt card={top} /> : <img src={`${import.meta.env.BASE_URL}assets/cards/official/${FALLBACK_FACE}.png`} alt="" />}</span>
        <b className="rs-plus">{example ? `+${num(example.net)}` : "+"}</b>
      </span>
    );
  if (station === "bill")
    return (
      <span className={`rs-art rs-art--bill rs-art--${size}`} aria-hidden>
        {PLAN_NOW && PLAN_BEST ? (
          <>
            <s>{money(PLAN_NOW.price)}</s>
            <ArrowLeft />
            <b>{money(PLAN_BEST.price)}</b>
          </>
        ) : (
          <Tags />
        )}
      </span>
    );
  if (station === "board")
    return (
      <span className={`rs-art rs-art--board rs-art--${size}`} aria-hidden>
        <i className="rs-ring" />
        <span className="rs-bars">
          <i style={{ inlineSize: "82%" }} />
          <i style={{ inlineSize: "56%" }} />
          <i style={{ inlineSize: "34%" }} />
        </span>
        <CalendarClock />
      </span>
    );
  return (
    <span className={`rs-art rs-art--back rs-art--${size}`} aria-hidden>
      <b>{example && PLAN_SAVES ? `≈ ${num(example.net + PLAN_SAVES)}` : "ريال+"}</b>
    </span>
  );
}

/** What the picture's figure is, in a few words; null when the picture carries none. */
function artNote(station: StationKey, example: ExampleWallet | null): string | null {
  if (station === "card") return example ? `مثال: ريال بالسنة على صرف ${num(example.monthly)} بالشهر` : null;
  if (station === "bill") return PLAN_SAVES ? `مثال: باقة جوال، وفّر ${num(PLAN_SAVES)} ريال بالسنة` : null;
  if (station === "back") return example && PLAN_SAVES ? "مثال: ريال بالسنة، بطاقات والتزامات" : null;
  return null;
}

export function HomeHero({ example }: { example: ExampleWallet | null }) {
  const reduce = useReducedMotion();
  const toJourney = (station?: StationKey) => {
    trackEvent("home_more", station ? { station } : {});
    if (station) window.dispatchEvent(new CustomEvent("rp-station", { detail: station }));
    document.getElementById("journey")?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  };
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
            <button type="button" className="rh-btn rh-btn--ghost" onClick={() => toJourney()} data-testid="button-home-more">
              اعرف أكثر <ArrowDown size={18} aria-hidden />
            </button>
            <Link href={WALLET} className="rh-btn rh-btn--gold" onClick={() => trackEvent("home_design_wallet", { from: "hero" })} data-testid="link-home-design-wallet">
              ابدأ إدارة بطاقاتي
            </Link>
          </div>
          <p className="rh-free">مجاناً، وبدون رقم بطاقة.</p>
        </div>

        {/* The path itself, as a short line: each station is a picture and a few words, and opens its card below. */}
        <div className="rh-path-box">
        <ol className="rh-path" aria-label="رحلتك مع ريال+" data-testid="home-path">
          {STATIONS.map((s, i) => (
            <li key={s.key} className={i === STATIONS.length - 1 ? "is-end" : undefined}>
              <button type="button" className="rh-path-row" onClick={() => toJourney(s.key)} data-testid={`button-home-path-${s.key}`}>
                <span className="rh-path-dot">{s.node}</span>
                <span className="rh-path-words">
                  <b>{s.title}</b>
                  <span>{s.short}</span>
                </span>
                <StationArt station={s.key} example={example} size="sm" />
              </button>
            </li>
          ))}
        </ol>
        {example ? <p className="rh-path-note">الأرقام مثال: ريال بالسنة على صرف {num(example.monthly)} بالشهر، وباقة جوال بسعر الشهر.</p> : null}
        </div>
      </div>
    </section>
  );
}

// ------------------------------------------------------------------ رحلتك، محطة محطة

export function HomeJourney({ example }: { example: ExampleWallet | null }) {
  const reduce = useReducedMotion();
  const last = STATIONS.length - 1;
  const [at, setAt] = useState(0);
  const [touched, setTouched] = useState(false);
  const [seen, setSeen] = useState(false);
  const box = useRef<HTMLDivElement | null>(null);
  // The path walks by itself once it is on screen, and stops as soon as he takes over.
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
  // A station tapped in the hero opens here.
  useEffect(() => {
    const open = (e: Event) => {
      const i = STATIONS.findIndex((s) => s.key === (e as CustomEvent<StationKey>).detail);
      if (i >= 0) {
        setAt(i);
        setTouched(true);
      }
    };
    window.addEventListener("rp-station", open);
    return () => window.removeEventListener("rp-station", open);
  }, []);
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
  const s = STATIONS[at];
  const note = artNote(s.key, example);

  return (
    <section id="journey" className="rh-journey" aria-labelledby="rh-journey-title" data-testid="home-journey">
      <div className="rh-wrap" ref={box}>
        <p className="rh-kicker">رحلتك مع ريال+</p>
        <h2 id="rh-journey-title">جاوب مرة وحدة، وأجوبتك تمشي معك</h2>
        <p className="rh-lead">كل محطة تبني على اللي قبلها، لين لوحة وحدة تتابع فيها كل ريال: صرفك، التزاماتك، وبطاقاتك.</p>

        <div className="rh-line" role="tablist" aria-label="محطات الرحلة" onKeyDown={onKeys} style={{ ["--at" as string]: at, ["--n" as string]: last, ["--count" as string]: STATIONS.length }}>
          <span className="rh-track" aria-hidden>
            <i />
          </span>
          {STATIONS.map((st, i) => (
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
          <div className="rh-show">
            <StationArt station={s.key} example={example} size="lg" />
            {note ? <small>{note}</small> : null}
          </div>
          <div className="rh-panel-words">
            <h3>
              <s.Icon aria-hidden /> {s.title}
            </h3>
            <p>{s.line}</p>
            <Link href={s.href} className="rh-open" onClick={() => trackEvent("home_station_open", { station: s.key })} data-testid={`link-home-station-${s.key}`}>
              {s.cta} <ArrowLeft size={18} aria-hidden />
            </Link>
          </div>
          <div className="rh-steps">
            <button type="button" className="rh-step" onClick={() => go(at - 1)} disabled={at === 0} data-testid="button-home-station-prev">
              <ChevronRight size={20} aria-hidden /> السابق
            </button>
            <span aria-hidden>
              {at + 1} / {STATIONS.length}
            </span>
            <button type="button" className="rh-step" onClick={() => go(at + 1)} disabled={at === last} data-testid="button-home-station-next">
              التالي <ChevronLeft size={20} aria-hidden />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

// ------------------------------------------------------------------ اكتشف أكثر

interface Feature {
  key: string;
  /** The question he might ask, as the chip reads. */
  ask: string;
  title: string;
  line: string;
  where: string;
  href: string;
  Icon: LucideIcon;
  soon?: boolean;
}
/** Every feature of the site behind a question, in the path's order. */
const FEATURES: Feature[] = [
  { key: "pick", ask: "أي بطاقة تناسبني؟", title: "بطاقات على صرفك أنت", line: "تجاوب كم تصرف على كل فئة، ونقترح لك بطاقتين أو ثلاث ترجع لك أكثر بعد رسومها. ما فيه «أفضل بطاقة» للكل.", where: "بطاقاتي", href: WALLET, Icon: CardIcon },
  { key: "use", ask: "أدفع بأي بطاقة؟", title: "بطاقة لكل فئة", line: "لكل نوع صرف نقول لك أي بطاقة تطلّع: المقاضي، البنزين، المطاعم، والأونلاين، مع نسبة كل وحدة.", where: "بطاقاتي", href: WALLET, Icon: Wallet },
  { key: "before", ask: "وش يتغيّر عن بطاقاتي الحين؟", title: "قبل وبعد", line: "أضف بطاقاتك الحالية، وتشوف كم ترجع لك الحين، وكم بترجع بعد اقتراحنا، والفرق بالريال.", where: "بطاقاتي", href: WALLET, Icon: GitCompareArrows },
  { key: "cheaper", ask: "وين ألقى اشتراكي أرخص؟", title: "نفس الخدمة، بسعر أقل", line: "جوالك واشتراكاتك وفواتيرك: نقارن سعرك بالمنشور عند الشركات، ونوريك الأرخص وكم توفّر بالسنة. بدون ما تلغي شي.", where: "التزاماتي", href: SUBS, Icon: Tags },
  { key: "talk", ask: "أقدر أفاوض؟", title: "رسالة تفاوض جاهزة", line: "وين ما فيه مجال تفاوض، مثل تجديد الإيجار، نجهّز لك الرسالة ومعها المصدر الرسمي، وترسلها أنت.", where: "التزاماتي", href: SUBS, Icon: Handshake },
  { key: "left", ask: "كم باقي لي أصرف؟", title: "لوحة صرفك", line: "بنودك وكم حطّيت لكل بند، وكم باقي لك هالشهر. تسجّل مشترياتك وتشوف أي بند زاد.", where: "صرفي", href: DAILY, Icon: LayoutDashboard },
  { key: "dates", ask: "متى تنسحب اشتراكاتي؟", title: "مواعيد التزاماتك", line: "كل التزام بموعده، مرتّب بالأقرب. تاخذ تذكير قبله، وتوقّفه أو تكمّله متى ما تبي.", where: "صرفي", href: DAILY, Icon: BellRing },
  { key: "deals", ask: "فيه عروض على بطاقتي؟", title: "عروض بطاقاتك", line: "العروض اللي ينشرها بنكك على بطاقاتك أنت، بدل ما تدوّر عليها.", where: "عروضي", href: DEALS, Icon: BadgePercent },
  { key: "ai", ask: "أبي أحد يساعدني", title: "مديرك المالي الذكي", line: "تحط هدف، ويرتّب لك أذكى طريق له من صرفك والتزاماتك، وتسأله متى ما احتجت.", where: "قريباً", href: DAILY, Icon: Sparkles, soon: true },
];

export function HomeFeatures() {
  const [on, setOn] = useState(FEATURES[0].key);
  const f = FEATURES.find((x) => x.key === on) ?? FEATURES[0];
  return (
    <section className="rf" aria-labelledby="rf-title" data-testid="home-features">
      <div className="rh-wrap">
        <p className="rh-kicker">اكتشف أكثر</p>
        <h2 id="rf-title">وش تبي تعرف؟</h2>
        <p className="rh-lead">اضغط سؤالك، ونوريك وين تلقى جوابه في ريال+.</p>
        <div className="rf-grid">
          <div className="rf-asks" role="tablist" aria-label="أسئلة">
            {FEATURES.map((x) => (
              <button key={x.key} type="button" role="tab" aria-selected={x.key === on} aria-controls="rf-card" className={`rf-ask${x.key === on ? " is-on" : ""}`} onClick={() => { setOn(x.key); trackEvent("home_feature", { key: x.key }); }} data-testid={`button-home-feature-${x.key}`}>
                <x.Icon aria-hidden />
                {x.ask}
              </button>
            ))}
          </div>
          <div id="rf-card" role="tabpanel" className="rf-card" key={f.key} data-testid="home-feature-card">
            <span className="rf-icon" aria-hidden>
              <f.Icon />
            </span>
            <p className={`rf-where${f.soon ? " is-soon" : ""}`}>{f.soon ? "قريباً" : `في «${f.where}»`}</p>
            <h3>{f.title}</h3>
            <p className="rf-line">{f.line}</p>
            {f.soon ? null : (
              <Link href={f.href} className="rh-open" onClick={() => trackEvent("home_feature_open", { key: f.key })} data-testid="link-home-feature-open">
                افتح {f.where} <ArrowLeft size={18} aria-hidden />
              </Link>
            )}
          </div>
        </div>
        <div className="rh-end">
          <Link href={WALLET} className="rh-btn rh-btn--plate" onClick={() => trackEvent("home_design_wallet", { from: "features" })} data-testid="link-home-design-wallet-2">
            ابدأ إدارة بطاقاتي <ArrowLeft size={18} aria-hidden />
          </Link>
          <p>مجاناً، وبدون رقم بطاقة.</p>
        </div>
      </div>
    </section>
  );
}
