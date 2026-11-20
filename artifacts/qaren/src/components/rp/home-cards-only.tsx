import { useEffect, useMemo, useState } from "react";
import { Link } from "wouter";
import { ArrowLeft, Bike, Calculator, Gift, Landmark, Plane, ReceiptText, Shirt, ShoppingBag, Smartphone, Sofa, Sparkles } from "lucide-react";
import type { CreditCard } from "@workspace/api-client-react";
import { CardRow, rowFigure } from "@/components/rp/card-row";
import { cardGroup, groupMembers, type CardGroupKey } from "@/lib/card-groups";
import { formatNumber } from "@/lib/format";
import { DEFAULT_BUCKET } from "@/lib/wallet-designer";
import { trackEvent } from "@/lib/analytics";
import { StoreTileLink, storeTotal, storesUrl, type StoreTileData } from "@/components/rp/store-tile";
import { fmtPoints, rewardLook, useRewards, useRewardsProgram } from "@/lib/rewards";
import "./home-cards-only.css";
import "./my-wallet.css";
import "./shops.css";
import { CardPointsNote } from "@/components/rp/card-shop-points";
import { COUNT, NAMES, countAr } from "@/lib/names";

/**
 * The home page under the hero on the cards website (product review, 15 Nov 2026): three numbered steps, the top
 * cards behind one row of type tabs, then (in decision-home) why the number can be trusted and the questions.
 */
export function HomeSteps() {
  // 17 Nov 2026 (owner's brief): three steps that say the product. Points join as a step when they are live.
  const steps = [
    // 20 Nov 2026 (Nasser's builder prompt): the three steps in the order the visitor walks them.
    { icon: Calculator, title: "جاوب عن صرفك", text: "كم تصرف بالشهر وعلى وش. أربع ضغطات، بدون تسجيل." },
    { icon: ReceiptText, title: "شوف كم ضاع عليك ووين", text: "رقم واحد بالسنة، وتحته الأسباب مرتّبة من الأكبر." },
    { icon: Landmark, title: "امشِ على الخطة، خطوة خطوة", text: "كل خطوة صفحة وحدة وزر واحد، وتبدأ بالأكبر." },
  ];
  return (
    <section className="hf-wrap hco-steps" aria-labelledby="hco-steps-title">
      <h2 id="hco-steps-title">كيف نشتغل؟</h2>
      <ol>
        {steps.map((s, i) => (
          <li key={s.title}>
            <span className="hco-step-num" aria-hidden>
              {i + 1}
            </span>
            <b>
              <s.icon className="hco-step-icon" size={20} aria-hidden />
              {s.title}
            </b>
            <span className="hco-step-text">{s.text}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

const SHELF_ICONS: Record<string, typeof Shirt> = { fashion: Shirt, tech: Smartphone, beauty: Sparkles, travel: Plane, delivery: Bike, home: Sofa };

/** «نقاط ريال+» under the hero: what it is, or «قريباً» while the program is off (17 Nov 2026). */
export function HomePointsStrip() {
  const program = useRewardsProgram();
  if (!program || program === "failed") return null;
  const live = program.mode !== "off";
  return (
    <section className="hf-wrap hco-pts" aria-labelledby="hco-pts-title" data-testid="home-points">
      <div className="hco-pts-box">
        <span className="hco-pts-coin" aria-hidden>+</span>
        <div className="hco-pts-text">
          <h2 id="hco-pts-title">{live ? "نقاط ريال+" : "قريباً: نقاط ريال+"}</h2>
          <p>
            {live
              ? `تسوّق من ${countAr(program.storesWithPoints, COUNT.store)} عن طريقنا، واكسب نقاط فوق خصم البنك ومكافأة بطاقتك. كل 100 نقطة = 1 ريال.`
              : "تسوّق من متاجرك عن طريقنا، ونعطيك نص عمولتنا نقاط تبدّلها بهدايا. فوق خصم البنك ومكافأة بطاقتك."}
          </p>
        </div>
        <Link href="/rewards" className="hco-pts-go" data-testid="link-home-rewards">
          {live ? "متجر المكافآت" : "اعرف أكثر"} <ArrowLeft size={16} aria-hidden />
        </Link>
      </div>
    </section>
  );
}

/** «وش بتشتري اليوم؟»: the store shelves, each opening «تسوّق» on that shelf. */
export function HomeShelves() {
  const shelves = [
    ["fashion", "أزياء"],
    ["tech", "إلكترونيات"],
    ["beauty", "عطور وجمال"],
    ["travel", "سفر وفنادق"],
    ["delivery", "توصيل ومشاوير"],
    ["home", "البيت"],
  ] as const;
  return (
    <section className="hf-wrap hco-shelves" aria-labelledby="hco-shelves-title">
      <h2 id="hco-shelves-title">وش بتشتري اليوم؟</h2>
      <ul>
        {shelves.map(([key, label]) => {
          const Icon = SHELF_ICONS[key] ?? ShoppingBag;
          return (
            <li key={key}>
              <Link href={`/shops?group=${key}`} onClick={() => trackEvent("home_shelf", { shelf: key })} data-testid={`link-home-shelf-${key}`}>
                <Icon size={26} strokeWidth={1.8} aria-hidden />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** «اللي يرجّع لك أكثر»: the stores where the most comes back, all on /shops. */
export function HomeShops() {
  const [stores, setStores] = useState<StoreTileData[] | null>(null);
  useEffect(() => {
    let alive = true;
    fetch(storesUrl())
      .then((r) => (r.ok ? (r.json() as Promise<{ stores: StoreTileData[] }>) : Promise.reject(new Error(String(r.status)))))
      .then((d) => alive && setStores(d.stores))
      .catch(() => alive && setStores([]));
    return () => {
      alive = false;
    };
  }, []);
  if (stores && stores.length === 0) return null;
  const shown = (stores ?? []).slice().sort((a, b) => storeTotal(b) - storeTotal(a) || b.offerCount - a.offerCount).slice(0, 6);
  const withPoints = shown.some((s) => s.points && !s.points.example);
  // «اللمسة» (Design, 18 Nov 2026): «مثال» once for the section, not on every tile.
  const examplePoints = shown.some((s) => s.points?.example);
  return (
    <section className="hf-wrap hco-shops" aria-labelledby="hco-shops-title" data-testid="home-shops">
      <div className="hco-shops-head">
        <div>
          <h2 id="hco-shops-title">{NAMES.storesHeadline}</h2>
          <p>اختر المتجر، ونقول لك بأي بطاقة تدفع وكم ترجع لك.</p>
        </div>
        <Link href="/shops" className="hco-shops-all" data-testid="link-home-shops-all">
          كل المتاجر <ArrowLeft size={16} aria-hidden />
        </Link>
      </div>
      <ul className="sh-grid">
        {stores
          ? shown.map((s) => (
              <li key={s.slug}>
                <StoreTileLink s={s} onClick={() => trackEvent("home_shop", { store: s.slug })} testId={`link-home-shop-${s.slug}`} />
              </li>
            ))
          : Array.from({ length: 6 }, (_, i) => (
              <li key={i}>
                <div className="sh-tile is-ghost" />
              </li>
            ))}
      </ul>
      <p className="hco-shops-note">النسبة = أعلى ما يرجع لك في المتجر: خصم البنك + مكافأة البطاقة{withPoints ? " + نقاط ريال+" : ""}.{examplePoints ? " نقاط ريال+ بالذهبي مثال، قريباً." : ""}</p>
    </section>
  );
}

/** «بدّل نقاطك بهدايا»: three rewards from the shop; «قريباً» while the program is off. */
export function HomeRewards() {
  const program = useRewardsProgram();
  const rewards = useRewards();
  if (!rewards || rewards === "failed" || !program || program === "failed") return null;
  const shown = rewards.filter((r) => r.pointsCost <= 20_000).slice(0, 3);
  if (shown.length === 0) return null;
  const live = program.mode !== "off";
  return (
    <section className="hf-wrap hco-rewards" aria-labelledby="hco-rewards-title" data-testid="home-rewards">
      <div className="hco-shops-head">
        <div>
          <h2 id="hco-rewards-title">{live ? "بدّل نقاطك بهدايا" : "هدايا تبدّل فيها نقاطك (قريباً)"}</h2>
          <p>كل 100 نقطة = 1 ريال.</p>
        </div>
        <Link href="/rewards" className="hco-shops-all" data-testid="link-home-rewards-all">
          متجر المكافآت <ArrowLeft size={16} aria-hidden />
        </Link>
      </div>
      <ul className="hco-rw-list">
        {shown.map((r) => {
          const look = rewardLook(r.nameAr);
          return (
            <li key={r.id}>
              <Link href="/rewards" className="hco-rw">
                <span className="hco-rw-card" style={{ background: look.bg, color: look.fg }} aria-hidden>
                  <b>{look.brand}</b>
                  <span>{r.faceValueSar != null ? `${r.faceValueSar.toLocaleString("en-US")} ريال` : ""}</span>
                </span>
                <span className="hco-rw-name">{r.nameAr}</span>
                <span className="hco-rw-cost rp-points">
                  {fmtPoints(r.pointsCost)} نقطة{r.isExample ? " (مثال)" : ""}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

const TABS: { key: CardGroupKey; label: string }[] = [
  { key: "cashback", label: "كاش باك" },
  { key: "miles", label: "أميال" },
  { key: "no_fee", label: "بدون رسوم" },
];

export function HomeTopCards({ cards }: { cards: CreditCard[] }) {
  const [tab, setTab] = useState<CardGroupKey>("cashback");
  const group = cardGroup(tab);
  const top = useMemo(() => groupMembers(cards, group).slice(0, 3), [cards, group]);
  const criterion = tab === "cashback" ? `مرتبة بكم ترجع لك بالسنة بعد الرسوم، لو تصرف ${formatNumber(DEFAULT_BUCKET)} ريال بالشهر.` : `${group.criterion}.`;
  return (
    <section className="hf-wrap hco-top" aria-labelledby="hco-top-title">
      <h2 id="hco-top-title">البطاقات اللي ترجع أكثر</h2>
      <div className="hco-tabs" role="tablist" aria-label="نوع البطاقة">
        {TABS.map((t) => (
          <button
            type="button"
            role="tab"
            key={t.key}
            id={`hco-tab-${t.key}`}
            aria-selected={tab === t.key}
            aria-controls="hco-top-panel"
            className={`hco-tab${tab === t.key ? " is-on" : ""}`}
            onClick={() => {
              setTab(t.key);
              trackEvent("home_top_tab", { tab: t.key });
            }}
            data-testid={`tab-home-top-${t.key}`}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div id="hco-top-panel" role="tabpanel" aria-labelledby={`hco-tab-${tab}`}>
        <p className="hco-criterion">
          {criterion}
          <CardPointsNote />
        </p>
        <div className="crow-list hco-rows">
          {top.map((c, i) => (
            <CardRow key={c.id} card={c} rank={i + 1} figure={rowFigure(c)} />
          ))}
        </div>
        <Link href={`/cards?group=${tab}`} className="hco-all" data-testid="link-home-top-all">
          كل بطاقات {group.title} <ArrowLeft size={16} aria-hidden />
        </Link>
      </div>
    </section>
  );
}
