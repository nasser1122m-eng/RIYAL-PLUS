import { useEffect, useMemo, useState } from "react";
import { Link } from "wouter";
import { ArrowLeft, Calculator, ReceiptText, ShoppingBag } from "lucide-react";
import type { CreditCard } from "@workspace/api-client-react";
import { CardRow, rowFigure } from "@/components/rp/card-row";
import { cardGroup, groupMembers, type CardGroupKey } from "@/lib/card-groups";
import { formatNumber } from "@/lib/format";
import { DEFAULT_BUCKET } from "@/lib/wallet-designer";
import { trackEvent } from "@/lib/analytics";
import { OfferPicture } from "@/components/rp/offer-tile";
import "./home-cards-only.css";
import "./my-wallet.css";
import "./shops.css";

/**
 * The home page under the hero on the cards website (product review, 15 Nov 2026): three numbered steps, the top
 * cards behind one row of type tabs, then (in decision-home) why the number can be trusted and the questions.
 */
export function HomeSteps() {
  const steps = [
    { icon: Calculator, title: "قل لنا كم تصرف", text: "كم تصرف على كل شي بالشهر. بدون تسجيل." },
    { icon: ReceiptText, title: "نصمّم لك محفظتك", text: "البطاقات اللي ترجّع لك أكثر بالسنة بعد الرسوم." },
    { icon: ShoppingBag, title: "ادفع بالبطاقة الصح", text: "قبل ما تشتري، اختر المتجر ونقول لك بأي بطاقة تدفع." },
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

interface StoreTile {
  slug: string;
  nameAr: string;
  kindAr: string;
  imageUrl: string | null;
  offerCount: number;
  bankCount: number;
  bestPer100: number | null;
}

/** «وين بتتسوّق؟» on the home page (17 Nov 2026): the stores with bank offers first, then the rest; all on /shops. */
export function HomeShops() {
  const [stores, setStores] = useState<StoreTile[] | null>(null);
  useEffect(() => {
    let alive = true;
    fetch("/api/stores")
      .then((r) => (r.ok ? (r.json() as Promise<{ stores: StoreTile[] }>) : Promise.reject(new Error(String(r.status)))))
      .then((d) => alive && setStores(d.stores))
      .catch(() => alive && setStores([]));
    return () => {
      alive = false;
    };
  }, []);
  if (stores && stores.length === 0) return null;
  const shown = (stores ?? []).slice().sort((a, b) => (b.bestPer100 ?? 0) - (a.bestPer100 ?? 0) || b.offerCount - a.offerCount).slice(0, 6);
  const num = (n: number) => (n % 1 ? n.toFixed(1) : String(n));
  return (
    <section className="hf-wrap hco-shops" aria-labelledby="hco-shops-title" data-testid="home-shops">
      <div className="hco-shops-head">
        <div>
          <h2 id="hco-shops-title">وين بتتسوّق؟</h2>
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
                <Link href={`/shops/${s.slug}`} className="sh-tile" onClick={() => trackEvent("home_shop", { store: s.slug })} data-testid={`link-home-shop-${s.slug}`}>
                  <OfferPicture src={s.imageUrl} name={s.nameAr} />
                  <span className="sh-tile-text">
                    <b>{s.nameAr}</b>
                    <span>{s.kindAr}</span>
                    {s.offerCount > 0 ? <span className="sh-tag">عرض من {s.bankCount === 1 ? "بنك" : `${s.bankCount} بنوك`}</span> : null}
                  </span>
                  {s.bestPer100 != null ? (
                    <span className="sh-best">
                      <small>يرجع لك حتى</small>
                      <b dir="ltr">{num(s.bestPer100)}%</b>
                    </span>
                  ) : null}
                </Link>
              </li>
            ))
          : Array.from({ length: 6 }, (_, i) => (
              <li key={i}>
                <div className="sh-tile is-ghost" />
              </li>
            ))}
      </ul>
      <p className="hco-shops-note">النسبة = أعلى ما ترجّعه بطاقة في المتجر: عرض البنك + مكافأة البطاقة.</p>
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
  const criterion = tab === "cashback" ? `مرتبة بكم ترجّع لك بالسنة بعد الرسوم، لو تصرف ${formatNumber(DEFAULT_BUCKET)} ريال بالشهر.` : `${group.criterion}.`;
  return (
    <section className="hf-wrap hco-top" aria-labelledby="hco-top-title">
      <h2 id="hco-top-title">البطاقات اللي ترجّع أكثر</h2>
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
        <p className="hco-criterion">{criterion}</p>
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
