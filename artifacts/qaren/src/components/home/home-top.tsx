import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "wouter";
import { ArrowDown, ArrowLeft, ChevronLeft, ChevronRight, CreditCard as CardIcon, Repeat, ShoppingBag, Sprout, Wallet } from "lucide-react";
import { useReducedMotion } from "framer-motion";
import type { CreditCard } from "@workspace/api-client-react";

import { categoryIcon } from "@/components/rp/category-icon";
import { CardArt, useHoldings } from "@/components/rp/wallet-phone";
import { trackEvent } from "@/lib/analytics";
import { num, type HeldLine } from "@/lib/my-wallet";
import { shortCardName } from "@/lib/offer-words";
import { MOBILE_BRANDS, MOBILE_PLANS, NEEDS, cheaperPlans, money } from "@/lib/subs-catalog";
import { BrandLogo } from "@/components/rp/wallet-parts";
import { WALLET } from "@/lib/site-tabs";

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

const HERO_TEXT =
  "ريال+ دليلك لإدارة الصرف بذكاء. نساعدك تختار البطاقة الائتمانية المناسبة لك وكيف تستخدمها في كل عملية، ونوريك كيف توفّر في اشتراكاتك المعتادة بدون ما نقول لك الغها، عشان تستفيد أكثر من كل ريال تصرفه.";

/** The subscriptions side of the hero: the page's own example plan, and the cheapest published plan that covers the need he taps. */
const SUBS_NOW = MOBILE_PLANS.find((p) => p.id === "stc-3plus") ?? MOBILE_PLANS[0];
const SUBS_NEEDS = NEEDS.filter((n) => n.gb != null && n.gb <= (SUBS_NOW.dataGb ?? 0));
const brandAr = (id: string) => MOBILE_BRANDS.find((b) => b.id === id);

function SubsDemo() {
  const [need, setNeed] = useState<number | null>(SUBS_NEEDS[1]?.gb ?? SUBS_NEEDS[0]?.gb ?? null);
  const best = cheaperPlans(SUBS_NOW, need, 1)[0] ?? null;
  const nowBrand = brandAr(SUBS_NOW.brand);
  const bestBrand = best ? brandAr(best.brand) : undefined;
  const saved = best ? SUBS_NOW.price - best.price : 0;
  return (
    <div className="rh-subs" data-testid="home-subs-demo">
      <p className="rh-q">كم جيجا تحتاج بالشهر؟</p>
      <div className="rh-chips" role="group" aria-label="حاجتك من الإنترنت">
        {SUBS_NEEDS.map((n) => (
          <button key={n.label} type="button" className={`rh-chip${n.gb === need ? " is-on" : ""}`} aria-pressed={n.gb === need} onClick={() => { setNeed(n.gb); trackEvent("home_subs_need", {}); }} data-testid={`button-home-subs-${n.gb}`}>
            {n.label}
          </button>
        ))}
      </div>
      <ul className="rh-plans" aria-live="polite">
        <li className="rh-plan rh-plan--now">
          {nowBrand ? <BrandLogo brand={nowBrand} size={40} /> : null}
          <span>
            <small>تدفع الحين · مثال</small>
            <b>{SUBS_NOW.name}</b>
          </span>
          <em><bdi>{money(SUBS_NOW.price)}</bdi> ريال</em>
        </li>
        {best ? (
          <li className="rh-plan rh-plan--best" key={best.id}>
            {bestBrand ? <BrandLogo brand={bestBrand} size={40} /> : null}
            <span>
              <small>نفس حاجتك، بسعر أقل</small>
              <b>{bestBrand?.nameAr} · {best.name}</b>
            </span>
            <em><bdi>{money(best.price)}</bdi> ريال</em>
          </li>
        ) : null}
      </ul>
      {best ? (
        <p className="rh-answer rh-answer--save" data-testid="text-home-subs-save">
          <span>توفّر</span>
          <em><bdi>{num(saved * 12)}</bdi> ريال بالسنة</em>
        </p>
      ) : (
        <p className="rh-answer">باقتك أرخص المنشور لهالحاجة.</p>
      )}
      <p className="rh-fine">أسعار الشركات المنشورة، شاملة الضريبة. المقارنة على السعر والإنترنت، وما نقول لك الغِ الخدمة.</p>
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
              ابدأ تصميم محفظتي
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
                    <span>{line.categoryAr}</span>
                    <b>{shortCardName(line.card.nameAr, line.card.bank.slug)}</b>
                    <em dir="ltr">{rate(line.ratePct!)}</em>
                  </p>
                  <p className="rh-q">وين تصرف؟ اضغط وشوف أي بطاقة تطلّع.</p>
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
                  <p className="rh-fine">مثال على صرف {num(example.monthly)} ريال بالشهر. النسب حسب شروط البنك.</p>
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
  text: string;
}

export function HomeJourney({ example }: { example: ExampleWallet | null }) {
  const reduce = useReducedMotion();
  const top = example?.lines[0] ?? null;
  const stations: Station[] = [
    { key: "out", node: "ريال", title: "يطلع منك ريال", text: "تدفعه مثل كل يوم: مقاضي، بنزين، مطعم، أو اشتراك يتجدد كل شهر." },
    {
      key: "card",
      node: "1",
      title: "بالبطاقة الصح",
      text: "لكل نوع صرف بطاقة ترجع لك أكثر. نقارن البطاقات الائتمانية على صرفك أنت، ونقول لك أي وحدة تدفع فيها للبنزين وأي وحدة تخليها للمقاضي.",
    },
    { key: "offer", node: "2", title: "عند متجر عليه عرض", text: "بنكك ينشر عروض على بطاقتك في المطاعم والفنادق والمتاجر. نجمعها لك تحت بطاقاتك، عشان ما يفوتك عرض وأنت تدفع." },
    { key: "bill", node: "3", title: "واشتراك بسعر أقل", text: "جوالك، مشاهدتك، وفواتير بيتك: نوريك وين تدفع أقل على نفس الخدمة، بأسعار الشركات المنشورة. بدون ما نقول لك الغها." },
    { key: "back", node: "ريال+", title: "ويرجع لك ريال+", text: "رقم واحد بالسنة على صرفك، وتحته خطة مرتّبة من الأكبر: أي بطاقة، أي عرض، وأي اشتراك." },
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
        <p className="rh-kicker">رحلة الريال</p>
        <h2 id="rh-journey-title">يطلع منك ريال… ويرجع لك ريال+</h2>
        <p className="rh-lead">في طريقه يمر على ثلاث محطات، وريال+ يتأكد إنه ما يعدّي وحدة منها بدون ما يرجّع لك شي. اضغط كل محطة.</p>

        <div className="rh-line" role="tablist" aria-label="محطات رحلة الريال" onKeyDown={onKeys} style={{ ["--at" as string]: at, ["--n" as string]: last }}>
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
              className={`rh-node${i === at ? " is-on" : i < at ? " is-done" : ""}${i === 0 ? " rh-node--coin" : i === last ? " rh-node--plus" : ""}`}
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
            <p>{s.text}</p>
          </div>
          <div className={`rh-show rh-show--${s.key}`}>
            {s.key === "out" ? (
              <ul className="rh-spends" aria-label="أمثلة على الصرف">
                {(example?.lines.slice(0, 4).map((l) => ({ key: l.category, label: l.categoryAr })) ?? [
                  { key: "groceries", label: "البقالة" },
                  { key: "fuel", label: "البنزين" },
                  { key: "dining", label: "المطاعم" },
                  { key: "online", label: "الأونلاين" },
                ]).map((k) => {
                  const Icon = categoryIcon(k.key) ?? Wallet;
                  return (
                    <li key={k.key}>
                      <Icon size={22} aria-hidden />
                      {k.label}
                    </li>
                  );
                })}
              </ul>
            ) : s.key === "card" ? (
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
            ) : s.key === "offer" ? (
              <ShoppingBag className="rh-big-icon" aria-hidden />
            ) : s.key === "bill" ? (
              <Repeat className="rh-big-icon" aria-hidden />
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

        <div className="rh-end">
          <Link href={WALLET} className="rh-btn rh-btn--plate" onClick={() => trackEvent("home_design_wallet", { from: "journey" })} data-testid="link-home-design-wallet-2">
            ابدأ تصميم محفظتي <ArrowLeft size={18} aria-hidden />
          </Link>
          <p>مجاناً، بدون تسجيل وبدون رقم بطاقة.</p>
        </div>
      </div>
    </section>
  );
}
