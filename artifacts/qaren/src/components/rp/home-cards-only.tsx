import { useMemo, useState } from "react";
import { Link } from "wouter";
import { ArrowLeft, Building2, Calculator, ReceiptText } from "lucide-react";
import type { CreditCard } from "@workspace/api-client-react";
import { CardRow, rowFigure } from "@/components/rp/card-row";
import { cardGroup, groupMembers, type CardGroupKey } from "@/lib/card-groups";
import { formatNumber } from "@/lib/format";
import { DEFAULT_BUCKET } from "@/lib/wallet-designer";
import { trackEvent } from "@/lib/analytics";
import "./home-cards-only.css";

/**
 * The home page under the hero on the cards website (product review, 15 Nov 2026): three numbered steps, the top
 * cards behind one row of type tabs, then (in decision-home) why the number can be trusted and the questions.
 */
export function HomeSteps() {
  const steps = [
    { icon: Calculator, title: "قل لنا كم تصرف", text: "كم تصرف على كل شي بالشهر. بدون تسجيل." },
    { icon: ReceiptText, title: "نرتّب لك البطاقات", text: "بكم ترجّع لك كل وحدة بالسنة بعد الرسوم." },
    { icon: Building2, title: "قدّم من موقع البنك", text: "الزر يوديك لصفحة البنك نفسها. ما نطلب بياناتك." },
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
