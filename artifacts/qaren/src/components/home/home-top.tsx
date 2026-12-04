import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "wouter";
import { ArrowDown, ArrowLeft, BadgePercent, CalendarCheck, CalendarClock, Check, ChevronLeft, ChevronRight, CircleDollarSign, CreditCard as CardIcon, LayoutDashboard, Link2, Lock, MapPin, RotateCcw, Sparkles, Tags, UserCheck, type LucideIcon } from "lucide-react";
import { useReducedMotion } from "framer-motion";
import type { CreditCard } from "@workspace/api-client-react";

import { CardArt, useHoldings } from "@/components/rp/wallet-phone";
import { trackEvent } from "@/lib/analytics";
import { guestStartsOver } from "@/lib/guest";
import { NAMES } from "@/lib/names";
import { num, type HeldLine } from "@/lib/my-wallet";
import { MOBILE_BRANDS, MOBILE_PLANS, cheaperPlans, money, monthOfPlan, perOfPlan, yearOfPlan } from "@/lib/subs-catalog";
import { BrandLogo } from "@/components/rp/wallet-parts";
import { categoryIcon } from "@/components/rp/category-icon";
import { shortCardName } from "@/lib/offer-words";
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
// Over a year as each plan is sold (a plan by thirty days is paid 365/30 times): the sum «التزاماتي» would show.
const PLAN_SAVES = PLAN_NOW && PLAN_BEST ? Math.floor(Math.round((yearOfPlan(PLAN_NOW) - yearOfPlan(PLAN_BEST)) * 100) / 100) : null;

// 28 Nov 2026, the polish: the title already says what Riyal+ is; the line under it says what he does here.
const HERO_TEXT = "اختر البطاقة اللي تناسبك، واعرف متى تستخدمها، ووفّر في مصاريفك واشتراكاتك.";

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
  { key: "card", node: "1", title: "بطاقاتي", short: "البطاقة الصح لكل فئة صرف", line: "ارفع كشف حسابك أو جاوب كم تصرف، ونقول لك أي بطاقة ترجع لك أكثر.", href: WALLET, cta: "ابدأ من بطاقاتي", Icon: CardIcon },
  { key: "bill", node: "2", title: "التزاماتي", short: "تعرف اشتراكاتك، وتدفع أقل", line: "نوريك كل اشتراكاتك، حتى اللي ناسيه عشان تلغيه. ونتابع فواتيرك، ونوريك وين أرخص ووين تفاوض.", href: SUBS, cta: "افتح التزاماتي", Icon: Tags },
  { key: "board", node: "3", title: "صرفي", short: "لوحة وحدة تتابع فيها كل شي", line: "لوحة تجمع أجوبتك: كم باقي لك، بنودك، ومواعيد التزاماتك.", href: DAILY, cta: "افتح صرفي", Icon: LayoutDashboard },
  { key: "back", node: "ريال+", title: "ويرجع لك ريال+", short: "وكل ريال يرجّع لك شي", line: "امشِ على الخطة، وكل ريال تصرفه يرجّع لك شي.", href: WALLET, cta: "ابدأ إدارة مصاريفي", Icon: Sparkles },
];

/** The small picture a station carries: a card and what it adds, a price and the cheaper one, a board, the total. */
export function StationArt({ station, example, size, figure }: { station: StationKey; example: ExampleWallet | null; size: "sm" | "lg"; figure?: number }) {
  const top = example?.lines[0]?.card ?? example?.cards[0] ?? null;
  if (station === "card")
    return (
      <span className={`rs-art rs-art--card rs-art--${size}`} aria-hidden>
        <span className="rs-face">{top ? <CardArt card={top} /> : <img src={`${import.meta.env.BASE_URL}assets/cards/official/${FALLBACK_FACE}.png`} alt="" />}</span>
        <b className="rs-plus">{example ? `+${num(figure ?? example.net)}` : "+"}</b>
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
      <b>{example && PLAN_SAVES ? `≈ ${num(figure ?? example.net + PLAN_SAVES)}` : "ريال+"}</b>
    </span>
  );
}

/**
 * The station's own picture, as he will meet it on the site (the owner, 26 Nov 2026: «صور واقعية»): his cards with
 * where each is used, a phone bill with the cheaper published plans, the board, and the receipt of what comes back.
 * The cards and their rates are the engine's example; the plans are the catalogue's; the board's spending is drawn
 * for the picture and says so.
 */
function StationPanel({ station, example }: { station: StationKey; example: ExampleWallet | null }) {
  if (station === "card") {
    const rows = example?.lines.slice(0, 3) ?? [];
    return (
      <div className="rp-shot" aria-hidden>
        <p className="rp-shot-t">وين تستخدم كل بطاقة؟</p>
        {rows.length > 0 ? (
          rows.map((l) => {
            const Icon = categoryIcon(l.category);
            return (
              <div key={l.category} className="rp-shot-row">
                <span className="rp-shot-card">
                  <CardArt card={l.card} />
                </span>
                <span className="rp-shot-w">
                  <b>{shortCardName(l.card.nameAr, l.card.bank.slug)}</b>
                  <span>
                    {Icon ? <Icon /> : null} {l.categoryAr}
                  </span>
                </span>
                <em dir="ltr">{Number.isInteger(l.ratePct!) ? l.ratePct : l.ratePct!.toFixed(1)}%</em>
              </div>
            );
          })
        ) : (
          <div className="rp-shot-row">
            <span className="rp-shot-card">
              <img src={`${import.meta.env.BASE_URL}assets/cards/official/${FALLBACK_FACE}.png`} alt="" />
            </span>
            <span className="rp-shot-w">
              <b>بطاقة لكل فئة</b>
              <span>على صرفك أنت</span>
            </span>
          </div>
        )}
        {example ? (
          <p className="rp-shot-sum">
            <span>ترجع لك بالسنة</span>
            <b>≈ {num(example.net)} ريال</b>
          </p>
        ) : null}
      </div>
    );
  }
  if (station === "bill") {
    const alts = PLAN_NOW ? cheaperPlans(PLAN_NOW, 30, 2) : [];
    const brand = (id: string) => MOBILE_BRANDS.find((b) => b.id === id);
    const nowBrand = PLAN_NOW ? brand(PLAN_NOW.brand) : undefined;
    return (
      <div className="rp-shot rp-shot--bill" aria-hidden>
        {PLAN_NOW ? (
          <div className="rp-shot-now">
            {nowBrand ? <BrandLogo brand={nowBrand} size={40} /> : null}
            <span className="rp-shot-w">
              <b>تدفع الحين {money(PLAN_NOW.price)} ريال</b>
              <span>
                {nowBrand?.nameAr} {PLAN_NOW.name} · يكفيك 30 جيجا
              </span>
            </span>
          </div>
        ) : null}
        {alts.map((p) => {
          const b = brand(p.brand);
          return (
            <div key={p.id} className="rp-shot-row">
              {b ? <BrandLogo brand={b} size={36} /> : null}
              <span className="rp-shot-w">
                <b>
                  {b?.nameAr} · {p.name}
                </b>
                <span>
                  {money(p.price)} ريال {perOfPlan(p)}
                </span>
              </span>
              <em>وفّر {money(Math.round((monthOfPlan(PLAN_NOW!) - monthOfPlan(p)) * 100) / 100)}</em>
            </div>
          );
        })}
        {PLAN_SAVES ? (
          <p className="rp-shot-sum">
            <span>توفّر بالسنة</span>
            <b>{num(PLAN_SAVES)} ريال</b>
          </p>
        ) : null}
      </div>
    );
  }
  if (station === "board") {
    const cats = (example?.lines.slice(0, 3) ?? []).map((l, i) => ({ key: l.category, label: l.categoryAr, limit: l.monthly, fill: [72, 45, 88][i] }));
    const budget = example?.monthly ?? EXAMPLE_MONTHLY;
    return (
      <div className="rp-shot rp-shot--board" aria-hidden>
        <div className="rp-shot-left">
          <span>باقي لك هالشهر</span>
          <b>{num(Math.round(budget * 0.4))} ريال</b>
          <i>
            <u style={{ inlineSize: "60%" }} />
          </i>
        </div>
        {cats.map((c) => {
          const Icon = categoryIcon(c.key);
          return (
            <div key={c.key} className="rp-shot-cat">
              <span>
                {Icon ? <Icon /> : null} {c.label}
              </span>
              <small>من {num(c.limit)}</small>
              <i>
                <u style={{ inlineSize: `${c.fill}%` }} />
              </i>
            </div>
          );
        })}
        <div className="rp-shot-due">
          <CalendarClock />
          <span>باقة الجوال</span>
          <b>باقي يومين</b>
        </div>
      </div>
    );
  }
  return (
    <div className="rp-shot rp-shot--receipt" aria-hidden>
      <p className="rp-shot-head">
        <b>
          ريال<i>+</i>
        </b>
        <span>إيصال استرجاع</span>
      </p>
      {example ? (
        <p className="rp-shot-line">
          <span>بطاقات على صرفك</span>
          <b>{num(example.net)}</b>
        </p>
      ) : null}
      {PLAN_SAVES ? (
        <p className="rp-shot-line">
          <span>باقة جوال أرخص</span>
          <b>{num(PLAN_SAVES)}</b>
        </p>
      ) : null}
      <p className="rp-shot-line">
        <span>عروض بنكك عند متاجرك</span>
        <b>+</b>
      </p>
      <p className="rp-shot-total">
        <span>يرجع لك بالسنة</span>
        <b>{example && PLAN_SAVES ? `≈ ${num(example.net + PLAN_SAVES)}` : "ريال+"}</b>
      </p>
    </div>
  );
}

/** What the picture's figure is, in a few words; null when the picture carries none. */
function artNote(station: StationKey, example: ExampleWallet | null): string | null {
  if (station === "card") return example ? `مثال على صرف ${num(example.monthly)} ريال بالشهر. النسب حسب شروط البنك.` : null;
  if (station === "bill") return PLAN_NOW ? "مثال بأسعار الشركات المنشورة، شاملة الضريبة." : null;
  if (station === "board") return "صورة توضيحية للوحة، بأرقام مثال.";
  return example && PLAN_SAVES ? "مثال: بطاقات والتزامات، ريال بالسنة." : null;
}

/** A figure that counts up from zero each time `run` turns true; still for visitors who ask for less motion. */
function useCountTo(target: number, run: boolean, still: boolean): number {
  const [shown, setShown] = useState(target);
  useEffect(() => {
    if (!run || still || target <= 0) return setShown(target);
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / 900);
      setShown(Math.round(target * (1 - Math.pow(1 - t, 3))));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, run, still]);
  return shown;
}

/**
 * The hero's moving ground (28 Nov 2026, the owner, twice the same day: «the hero is boring, can we add moving
 * waves or something», then «can we change it that gold + pluses raising from the ground»). The waves are gone:
 * the name's own gold «+» rises from the foot of the hero, in many sizes and at many paces, and fades before the
 * top. 28 Nov 2026, later (the owner: «أبي أحسّن شكلهم ويكون قريب من ثيم المنصة وهدفها»): each «+» is drawn, not
 * typed, in the name's gold or the page's mint, fewer and smaller, and it no longer tilts; two of them are small
 * amounts coming back («+25»), which is what the platform is for. They thin out over the words. Each one is a column as tall as its climb that slides up by its own height, so only
 * transforms and opacity move. A visitor who asked for less motion sees a few of them standing still.
 *
 * Each row: where across the hero (%), its size (px), a climb in seconds, where in the climb it starts (seconds,
 * negative so the hero is never empty), how far up it stops (% from the top), and how bright it is at most.
 */
const PLUSES: [number, number, number, number, number, number, "gold" | "mint" | string][] = [
  [5, 16, 15, -2, 8, 0.6, "gold"],
  [11, 0, 19, -9, 30, 0.55, "+25"],
  [17, 26, 17, -5, 0, 0.42, "mint"],
  [24, 12, 21, -13, 40, 0.6, "gold"],
  [31, 0, 16, -7, 18, 0.5, "+113"],
  [38, 20, 18, -1, 46, 0.5, "gold"],
  [46, 14, 20, -11, 12, 0.45, "mint"],
  [58, 18, 16, -4, 52, 0.4, "gold"],
  [69, 12, 22, -14, 58, 0.4, "mint"],
  [80, 22, 17, -8, 62, 0.36, "gold"],
  [90, 14, 19, -3, 66, 0.4, "mint"],
  [96, 18, 15, -12, 56, 0.4, "gold"],
];

function HeroPluses() {
  return (
    <div className="rh-pluses" aria-hidden>
      {PLUSES.map(([x, size, dur, delay, top, peak, kind]) => (
        <span key={x} className="rh-plus" style={{ ["--x" as string]: `${x}%`, ["--size" as string]: `${size}px`, ["--dur" as string]: `${dur}s`, ["--delay" as string]: `${delay}s`, ["--top" as string]: `${top}%`, ["--peak" as string]: peak }}>
          {kind === "gold" || kind === "mint" ? <i className={`rh-cross rh-cross--${kind}`} /> : <i className="rh-amt">{kind}</i>}
        </span>
      ))}
    </div>
  );
}

export function HomeHero({ example }: { example: ExampleWallet | null }) {
  const reduce = useReducedMotion();
  // The path plays by itself: each station lights in turn, its picture moves and its figure counts up. Under his
  // pointer or finger it stops on that station; it goes on again when he leaves.
  const [at, setAt] = useState(0);
  const [held, setHeld] = useState(false);
  useEffect(() => {
    if (held || reduce) return;
    const t = window.setInterval(() => setAt((i) => (i + 1) % STATIONS.length), 2400);
    return () => window.clearInterval(t);
  }, [held, reduce]);
  const net = useCountTo(example?.net ?? 0, at === 0, !!reduce);
  const total = useCountTo(example && PLAN_SAVES ? example.net + PLAN_SAVES : 0, at === STATIONS.length - 1, !!reduce);
  const toJourney = (station?: StationKey) => {
    trackEvent("home_more", station ? { station } : {});
    if (station) window.dispatchEvent(new CustomEvent("rp-station", { detail: station }));
    document.getElementById("journey")?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  };
  return (
    <section className="rh-hero" aria-labelledby="rh-hero-title" data-testid="home-hero">
      <span className="rh-glow rh-glow--a" aria-hidden />
      <span className="rh-glow rh-glow--b" aria-hidden />
      <HeroPluses />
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
            <Link href={WALLET} className="rh-btn rh-btn--gold" onClick={() => (guestStartsOver(), trackEvent("home_design_wallet", { from: "hero" }))} data-testid="link-home-design-wallet">
              ابدأ إدارة مصاريفي
            </Link>
          </div>
          <p className="rh-free">مجاناً، وبدون رقم بطاقة.</p>
        </div>

        {/* The path itself, as a short line: each station is a picture and a few words, and opens its card below. */}
        <div className="rh-path-box">
        <ol className="rh-path" aria-label="رحلتك مع ريال+" data-testid="home-path" onPointerLeave={() => setHeld(false)}>
          {STATIONS.map((s, i) => (
            <li key={s.key} className={`${i === STATIONS.length - 1 ? "is-end" : ""}${i === at ? " is-on" : i < at ? " is-done" : ""}`}>
              <button type="button" className="rh-path-row" onPointerEnter={() => (setHeld(true), setAt(i))} onFocus={() => (setHeld(true), setAt(i))} onBlur={() => setHeld(false)} onClick={() => toJourney(s.key)} data-testid={`button-home-path-${s.key}`}>
                <span className="rh-path-dot">{s.node}</span>
                <span className="rh-path-words">
                  <b>{s.title}</b>
                  <span>{s.short}</span>
                </span>
                <StationArt station={s.key} example={example} size="sm" figure={s.key === "card" ? net : s.key === "back" ? total : undefined} />
              </button>
            </li>
          ))}
        </ol>
        {example ? <p className="rh-path-note">مثال على صرف {num(example.monthly)} ريال بالشهر: الأرقام بالسنة، والباقة بالشهر.</p> : null}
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
        <h2 id="rh-journey-title">كل ريال له خطة</h2>

        {/* The numbers and the card under them are one piece: the stations are the card's own head. */}
        <div className="rh-unit">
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
            <StationPanel station={s.key} example={example} />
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
            <button type="button" className="rh-step" onClick={() => go(at + 1)} disabled={at === last} data-testid="button-home-station-next">
              التالي <ChevronLeft size={20} aria-hidden />
            </button>
          </div>
        </div>
        </div>
      </div>
    </section>
  );
}

// ------------------------------------------------------------------ اعرف أكثر

interface Feature {
  key: string;
  /** The face of the card: its section, and a few words under its picture. */
  where: string;
  word: string;
  /** Turned over: what the section does, a line each. `soon` marks one that is not built yet. */
  points: { text: string; soon?: boolean; trial?: boolean }[];
  href: string;
  Icon: LucideIcon;
}
/** The site's four sections, a card each (the owner, 26 Nov 2026: «بالكثير أربع بطاقات»). */
const FEATURES: Feature[] = [
  { key: "cards", where: "بطاقاتي", word: "البطاقة الصح لصرفك", href: WALLET, Icon: CardIcon, points: [{ text: "بطاقات تناسب صرفك، بعد رسومها." }, { text: "أي بطاقة تدفع فيها لكل فئة." }, { text: "قبل وبعد: بطاقاتك الحين مقابل اقتراحنا." }] },
  { key: "commit", where: "التزاماتي", word: "نفس الخدمة بأقل", href: SUBS, Icon: Tags, points: [{ text: "كل اشتراكاتك وفواتيرك ومواعيدها في مكان واحد." }, { text: "سعر أقل منشور لجوالك وإنترنتك واشتراكاتك وناديك." }, { text: "رسالة تفاوض جاهزة وين ما فيه مجال." }] },
  { key: "board", where: "صرفي", word: "لوحة تتابع كل ريال", href: DAILY, Icon: LayoutDashboard, points: [{ text: "مديرك المالي يرتّب صرفك وينبّهك." }, { text: "كم باقي لك هالشهر، وبنودك." }, { text: "مواعيد التزاماتك، وتذكير قبلها." }, { text: "ارفع كشف حسابك ونعبّي عنك.", trial: true }] },
  { key: "deals", where: "عروضي", word: "عروض على بطاقاتك", href: DEALS, Icon: BadgePercent, points: [{ text: "عروض بنكك على بطاقاتك أنت." }, { text: "في المتاجر والأونلاين." }, { text: "بدل ما تدوّر عليها." }] },
];

/**
 * A section's picture on the face of its card (28 Nov 2026, the owner: «تعبّي النواقص بصور ورسومات توضيحية»): the
 * example's own cards, a published price against the cheaper published one, the board's ring, the offers on a map.
 * Only the phone plans carry a figure, the catalogue's, and the face says «مثال».
 */
function FeatureArt({ feature, example }: { feature: string; example: ExampleWallet | null }) {
  if (feature === "cards") {
    const faces = (example?.cards ?? []).slice(0, 2);
    return (
      <span className={`rf-art rf-art--cards${faces.length > 1 ? " is-two" : ""}`} aria-hidden>
        {faces.length > 0 ? (
          faces.map((c) => (
            <span key={c.id} className="rf-art-face">
              <CardArt card={c} />
            </span>
          ))
        ) : (
          <span className="rf-art-face">
            <img src={`${import.meta.env.BASE_URL}assets/cards/official/${FALLBACK_FACE}.png`} alt="" />
          </span>
        )}
      </span>
    );
  }
  if (feature === "commit")
    return PLAN_NOW && PLAN_BEST ? (
      <span className="rf-art rf-art--commit" aria-hidden>
        <em>مثال</em>
        <span className="rf-bar is-now">
          <s>{money(PLAN_NOW.price)}</s>
          <i />
        </span>
        <span className="rf-bar is-best" style={{ ["--h" as string]: `${Math.round((PLAN_BEST.price / PLAN_NOW.price) * 100)}%` }}>
          <b>{money(PLAN_BEST.price)}</b>
          <i />
        </span>
      </span>
    ) : (
      <span className="rf-art rf-art--icon" aria-hidden>
        <Tags />
      </span>
    );
  if (feature === "board")
    return (
      <span className="rf-art rf-art--board" aria-hidden>
        <i className="rf-ring" />
        <span className="rf-legend">
          <i />
          <i />
          <i />
        </span>
      </span>
    );
  return (
    <span className="rf-art rf-art--deals" aria-hidden>
      <MapPin className="rf-pin rf-pin--a" />
      <MapPin className="rf-pin rf-pin--b" />
      <span className="rf-tag">
        <BadgePercent />
      </span>
    </span>
  );
}

export function HomeFeatures({ example }: { example: ExampleWallet | null }) {
  const [turned, setTurned] = useState<string[]>([]);
  const turn = (key: string) => {
    setTurned((now) => (now.includes(key) ? now.filter((k) => k !== key) : [...now, key]));
    trackEvent("home_feature", { key });
  };
  return (
    <section className="rf" aria-labelledby="rf-title" data-testid="home-features">
      <div className="rh-wrap">
        <p className="rh-kicker">اعرف أكثر</p>
        <h2 id="rf-title">كل اللي في ريال+</h2>
        <ul className="rf-cards">
          {FEATURES.map((f) => {
            const on = turned.includes(f.key);
            return (
              <li key={f.key} className={`rf-flip${on ? " is-on" : ""}`}>
                <div className="rf-inner">
                  <button type="button" className="rf-face rf-front" onClick={() => turn(f.key)} aria-expanded={on} aria-controls={`rf-back-${f.key}`} tabIndex={on ? -1 : 0} data-testid={`button-home-feature-${f.key}`}>
                    <FeatureArt feature={f.key} example={example} />
                    <b className="rf-name">{f.where}</b>
                    <span className="rf-word">{f.word}</span>
                    <span className="rf-turn" aria-hidden>
                      <RotateCcw /> اقلب
                    </span>
                  </button>
                  <div className="rf-face rf-back" id={`rf-back-${f.key}`} aria-hidden={!on} data-testid={`home-feature-back-${f.key}`}>
                    <div className="rf-back-head">
                      <h3>{f.where}</h3>
                      <button type="button" onClick={() => turn(f.key)} tabIndex={on ? 0 : -1} aria-label="ارجع لوجه البطاقة">
                        <RotateCcw />
                      </button>
                    </div>
                    <ul>
                      {f.points.map((pt) => (
                        <li key={pt.text}>
                          <Check aria-hidden />
                          <span>
                            {pt.text}
                            {pt.soon ? <i>قريباً</i> : null}
                            {pt.trial ? <i className="is-trial">تجريبي</i> : null}
                          </span>
                        </li>
                      ))}
                    </ul>
                    <Link href={f.href} tabIndex={on ? 0 : -1} onClick={() => trackEvent("home_feature_open", { key: f.key })} data-testid={`link-home-feature-${f.key}`}>
                      افتح {f.where} <ArrowLeft size={16} aria-hidden />
                    </Link>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
        <div className="rh-end">
          <Link href={WALLET} className="rh-btn rh-btn--plate" onClick={() => (guestStartsOver(), trackEvent("home_design_wallet", { from: "features" }))} data-testid="link-home-design-wallet-2">
            ابدأ إدارة مصاريفي <ArrowLeft size={18} aria-hidden />
          </Link>
        </div>
      </div>
    </section>
  );
}

// ------------------------------------------------------------------ ليش تثق في ريال+؟

/**
 * «ليش تثق في ريال+؟» (28 Nov 2026, the owner: «change it completely, we changed our business completely»). The
 * section used to answer for a comparison site: where the figure comes from, what «الأفضل» means, who is ranked
 * first. Riyal+ is now where a person runs his cards, his bills and his spending, so the reasons are about him:
 * what we never ask him for (the privacy page's own promise), where every figure comes from, who takes the
 * decision, and who pays us. The commission line is word for word what it was. A picture, a title, one line each.
 */
const TRUST: { key: string; title: string; line: string }[] = [
  { key: "private", title: "ما نطلب رقم بطاقتك", line: "ولا كلمة سر بنكك، وما نبيع بياناتك ولا نرسلها للبنوك." },
  { key: "source", title: "كل رقم له مصدر", line: "من موقع البنك أو الشركة نفسها، ومعه تاريخ آخر تحديث." },
  { key: "yours", title: "القرار قرارك", line: "نحسب ونقترح، وأنت اللي تقدّم أو تلغي عند البنك." },
  { key: "free", title: "ما أحد يدفع عشان يطلع فوق", line: "إذا قدّمت من عندنا قد نأخذ عمولة من البنك، وما تغيّر الترتيب ولا الرقم." },
];

function TrustArt({ reason }: { reason: string }) {
  if (reason === "private")
    return (
      <span className="rt-art rt-art--private" aria-hidden>
        <span className="rt-card">
          <i />
          <em>•••• •••• ••••</em>
        </span>
        <span className="rt-badge">
          <Lock />
        </span>
      </span>
    );
  if (reason === "source")
    return (
      <span className="rt-art rt-art--source" aria-hidden>
        <span className="rt-sheet">
          <i />
          <i />
          <i />
        </span>
        <span className="rt-badge">
          <Link2 />
        </span>
        <span className="rt-badge rt-badge--date">
          <CalendarCheck />
        </span>
      </span>
    );
  if (reason === "yours")
    return (
      <span className="rt-art rt-art--yours" aria-hidden>
        <span className="rt-say">
          <Sparkles />
        </span>
        <ArrowLeft className="rt-then" />
        <span className="rt-you">
          <UserCheck />
        </span>
      </span>
    );
  return (
    <span className="rt-art rt-art--free" aria-hidden>
      <span className="rt-coin">
        <CircleDollarSign />
      </span>
      <span className="rt-locked">
        <em />
        <em />
        <em />
        <Lock />
      </span>
    </span>
  );
}

export function HomeTrust() {
  return (
    <section className="rt" aria-labelledby="rt-title" data-testid="home-trust">
      <div className="rh-wrap">
        <h2 id="rt-title">ليش تثق في ريال+؟</h2>
        <ul className="rt-list">
          {TRUST.map((r) => (
            <li key={r.key} data-testid={`home-trust-${r.key}`}>
              <TrustArt reason={r.key} />
              <div>
                <b>{r.title}</b>
                <p>{r.line}</p>
              </div>
            </li>
          ))}
        </ul>
        <Link className="rt-link" href="/how-we-compare" data-testid="link-home-methodology">
          {NAMES.method} <ArrowLeft size={18} aria-hidden />
        </Link>
      </div>
    </section>
  );
}
