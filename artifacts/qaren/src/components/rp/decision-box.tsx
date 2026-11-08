import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { ArrowLeft, Banknote, CreditCard, Tag, TrendingUp, Umbrella } from "lucide-react";
import { Link } from "wouter";
import { useListBanks, useListOffers, type Bank, type CreditCard as Card, type Offer } from "@workspace/api-client-react";
import { CardRender } from "@/components/rp/primitives";
import { getBrandLogo } from "@/lib/brand-assets";
import { useCardValuesFor } from "@/hooks/use-card-values";
import { useMyBank } from "@/hooks/use-my-bank";
import { formatNumber, formatSAR } from "@/lib/format";
import { HOME_SPEND_CHOICES, answerWhy, profileForSpend, type HomeSpend } from "@/lib/home-figures";
import { honestOrder, offerBankId, offerIsBound } from "@/lib/my-bank";
import { trackEvent } from "@/lib/analytics";
import "./decision-box.css";

/**
 * «وش قرارك؟» (home, 5 Nov 2026): one box under the hero with a tab per product. Every tab answers a
 * tap at once — the cards tab with the engine's real figure, the offers tab with the offers on the
 * chosen bank, and the three products whose data is still being collected with a published rule or
 * a plain explanation and the way in. No figure here is typed by hand or invented.
 */

type TabKey = "cards" | "offers" | "insurance" | "loans" | "investments";
const TABS: { key: TabKey; label: string; Icon: typeof CreditCard }[] = [
  { key: "cards", label: "بطاقة", Icon: CreditCard },
  { key: "offers", label: "عرض", Icon: Tag },
  { key: "insurance", label: "تأمين", Icon: Umbrella },
  { key: "loans", label: "تمويل", Icon: Banknote },
  { key: "investments", label: "استثمار", Icon: TrendingUp },
];

/** A number that rolls to its new value after a tap (skipped under reduced motion). */
function useCountUp(target: number | null, ms = 650): number | null {
  const [value, setValue] = useState<number | null>(target);
  const from = useRef<number>(target ?? 0);
  useEffect(() => {
    if (target == null) { setValue(null); return; }
    const start = from.current, delta = target - start;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce || delta === 0) { from.current = target; setValue(target); return; }
    let raf = 0; const t0 = performance.now();
    const tick = (t: number) => {
      const k = Math.min(1, (t - t0) / ms); const eased = 1 - Math.pow(1 - k, 3);
      setValue(Math.round(start + delta * eased));
      if (k < 1) raf = requestAnimationFrame(tick); else from.current = target;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return value;
}

function Chips<T extends string | number>({ label, options, value, onChange, name }: { label: string; options: readonly { value: T; text: string }[]; value: T | null; onChange: (v: T) => void; name: string }) {
  return (
    <div className="dbx-q">
      <b>{label}</b>
      <div className="dbx-chips" role="group" aria-label={label}>
        {options.map((o) => (
          <button key={String(o.value)} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)} data-testid={`button-dbx-${name}-${o.value}`}>{o.text}</button>
        ))}
      </div>
    </div>
  );
}

/* ---------------- cards: the live figure ---------------- */
function CardsPanel({ cards }: { cards: Card[] }) {
  const [spend, setSpend] = useState<HomeSpend>(6000);
  const profile = useMemo(() => profileForSpend(spend), [spend]);
  const values = useCardValuesFor(profile, "home");
  const byId = useMemo(() => new Map(cards.map((c) => [c.id, c])), [cards]);
  const top = useMemo(() => {
    const valued = values.results.filter((r) => r.status === "valued" && r.netValue != null && r.netValue > 0 && byId.has(r.cardId));
    valued.sort((a, b) => (a.rank ?? Infinity) - (b.rank ?? Infinity) || b.netValue! - a.netValue!);
    return valued[0] ?? null;
  }, [values.results, byId]);
  const card = top ? byId.get(top.cardId) : undefined;
  const net = useCountUp(top ? Math.round(top.netValue!) : null);
  const why = card ? answerWhy(card) : null;
  const pick = (v: HomeSpend) => { setSpend(v); trackEvent("home_answer_spend", { spend: v }); };
  const options = HOME_SPEND_CHOICES.map((v) => ({ value: v, text: formatNumber(v) }));

  return (
    <div className="dbx-panel" data-testid="dbx-cards">
      <Chips<HomeSpend> label="لو تصرف بالشهر" name="spend" options={options} value={spend} onChange={pick} />
      {card && top ? (
        <div className={`dbx-stage${values.isStale ? " is-stale" : ""}`} style={{ "--glow": card.cardArtColor } as CSSProperties}>
          <div className="dbx-art"><CardRender color={card.cardArtColor} bankName={card.bank.nameAr} bank={card.bank} cardName={card.nameAr} imageUrl={card.imageUrl} network={card.network} tier={card.tier} /></div>
          <div className="dbx-res">
            <b data-testid="text-home-answer-card">{card.nameAr}</b>
            <span>{card.bank.nameAr}</span>
            <strong className="dbx-pill" data-testid="text-home-answer-value">+{formatSAR(net ?? Math.round(top.netValue!))}<small>بالسنة بعد الرسوم</small></strong>
            {top.yearlyRewards != null && <em className="dbx-eq">مكافآت {formatNumber(Math.round(top.yearlyRewards))} − رسوم {formatNumber(top.annualFee ?? 0)}</em>}
          </div>
        </div>
      ) : (
        <div className="dbx-stage dbx-stage--empty" aria-hidden />
      )}
      {card && <p className="dbx-why">{why ? `ليش؟ ${why} ` : ""}<Link href={`/cards/${card.slug}`} data-testid="link-home-answer-card">الحسبة كاملة <ArrowLeft size={14} aria-hidden /></Link></p>}
    </div>
  );
}

/* ---------------- offers: on the chosen bank ---------------- */
const OFFER_BANKS = ["alrajhi", "snb", "riyad", "sab"];
function OffersPanel() {
  const { data: banks = [] } = useListBanks();
  const { data: offers = [] } = useListOffers({ limit: 100 });
  const my = useMyBank();
  const [picked, setPicked] = useState<number | null>(my.answer?.bankId ?? null);
  const options = useMemo(() => {
    const bySlug = new Map(banks.map((b) => [b.slug, b]));
    return OFFER_BANKS.map((s) => bySlug.get(s)).filter((b): b is Bank => !!b).map((b) => ({ value: b.id, text: b.shortNameAr || b.nameAr }));
  }, [banks]);
  const bank = picked != null ? banks.find((b) => b.id === picked) : undefined;
  const active = useMemo(() => offers.filter((o) => o.status === "active"), [offers]);
  const mine = useMemo(() => (bank ? active.filter((o) => offerBankId(o) === bank.id || !offerIsBound(o)) : active), [active, bank]);
  const ordered = useMemo(() => honestOrder(mine, (o: Offer) => (bank ? offerBankId(o) === bank.id : false)), [mine, bank]);
  const count = useCountUp(mine.length);
  const top = ordered[0];
  const pick = (id: number) => {
    setPicked(id);
    const b = banks.find((x) => x.id === id);
    if (b) my.set({ bankId: b.id, bankSlug: b.slug, at: new Date().toISOString() });
    trackEvent("home_answer_bank", { bankId: id });
  };
  const logo = top ? top.company.logoUrl || getBrandLogo(top.company.nameAr) : null;
  const urgency = top?.daysLeft === 0 ? "ينتهي اليوم" : top?.daysLeft === 1 ? "ينتهي غداً" : top?.daysLeft != null ? `باقي ${top.daysLeft} أيام` : null;
  const headline = top ? (top.discountPercent != null ? `${top.discountPercent}%` : top.discountValueAr || top.titleAr) : "";

  return (
    <div className="dbx-panel" data-testid="dbx-offers">
      <Chips<number> label="وش بطاقتك؟" name="bank" options={options} value={picked} onChange={pick} />
      <div className="dbx-stage dbx-stage--soft">
        <div className="dbx-big"><strong data-testid="text-home-offers-count">{formatNumber(count ?? mine.length)}</strong><span>{bank ? `عرض يشتغل على بطاقات ${bank.shortNameAr || bank.nameAr}` : "عرض هذا الأسبوع — اختر بنكك ونرتّبها على بطاقتك"}</span></div>
        {top && (
          <Link href={`/offers/${top.id}`} className="dbx-offer" data-testid="link-home-top-offer">
            <span className="dbx-offer-logo">{logo ? <img src={logo} alt="" loading="lazy" /> : <b>{top.company.nameAr.slice(0, 1)}</b>}</span>
            <span className="dbx-offer-t"><b>{top.company.nameAr}</b><span>{top.titleAr}</span></span>
            <span className="dbx-offer-v"><strong dir="ltr">{headline}</strong>{urgency && <small>{urgency}</small>}</span>
          </Link>
        )}
      </div>
      <p className="dbx-why">الأقرب انتهاءً أول، وما نرتّب بالمشاهدات. <Link href="/offers" data-testid="link-home-offers">{bank ? `كل عروض ${bank.shortNameAr || bank.nameAr}` : "كل العروض"} <ArrowLeft size={14} aria-hidden /></Link></p>
    </div>
  );
}

/* ---------------- insurance: what the choice means ---------------- */
const INSURANCE = [
  { value: "tpl", text: "ضد الغير", line: "الإلزامي: يغطي ضرر سيارة الطرف الثاني فقط، وسيارتك على حسابك.", tip: "نقارنه بالتقييم وسرعة التعويض قبل السعر." },
  { value: "comp", text: "شامل", line: "يغطي سيارتك وسيارة الغير. التحمّل والسيارة البديلة يغيّرون السعر أكثر من اسم الشركة.", tip: "نقارنه بالتغطية والتحمّل قبل السعر — الأنسب مو الأرخص." },
] as const;
function InsurancePanel() {
  const [v, setV] = useState<"tpl" | "comp">("comp");
  const pick = INSURANCE.find((x) => x.value === v)!;
  return (
    <div className="dbx-panel" data-testid="dbx-insurance">
      <Chips<"tpl" | "comp"> label="تأمين سيارتك: وش تبي؟" name="insurance" options={INSURANCE} value={v} onChange={(x) => setV(x)} />
      <div className="dbx-stage dbx-stage--soft"><p className="dbx-line"><b>{pick.text}</b>{pick.line}</p><p className="dbx-tip">{pick.tip}</p></div>
      <p className="dbx-why">4 أسئلة قصيرة وتطلع لك الأنسب بسبب ورقم. <Link href="/insurance" data-testid="link-home-insurance">قارن التأمين <ArrowLeft size={14} aria-hidden /></Link></p>
    </div>
  );
}

/* ---------------- loans: the one rule every bank applies ---------------- */
const SALARIES = [5000, 10000, 20000] as const;
function LoansPanel() {
  const [salary, setSalary] = useState<(typeof SALARIES)[number]>(10000);
  const max = useCountUp(Math.round(salary / 3));
  return (
    <div className="dbx-panel" data-testid="dbx-loans">
      <Chips<(typeof SALARIES)[number]> label="راتبك الشهري؟" name="salary" options={SALARIES.map((s) => ({ value: s, text: formatNumber(s) }))} value={salary} onChange={(x) => setSalary(x)} />
      <div className="dbx-stage dbx-stage--soft">
        <div className="dbx-big"><strong data-testid="text-home-max-installment">{formatSAR(max ?? Math.round(salary / 3))}</strong><span>أقصى قسط شهري تقريباً — مجموع أقساطك ما يتعدى ثلث الدخل (قاعدة البنك المركزي للموظفين)</span></div>
      </div>
      <p className="dbx-why">نرتّب التمويل بالتكلفة الكاملة على المدة نفسها، مو بالقسط. <Link href="/loans" data-testid="link-home-loans">قارن التمويل <ArrowLeft size={14} aria-hidden /></Link></p>
    </div>
  );
}

/* ---------------- investments: the horizon decides the level ---------------- */
const HORIZONS = [
  { value: "1", text: "خلال سنة", line: "المستويات الهادئة بس: صناديق المرابحة والصكوك — تسحب خلال أيام وتقلّبها قليل.", tip: "اللي يحجز فلوسك سنة وأكثر (العقار والتمويل الجماعي) نستبعده." },
  { value: "3", text: "1 – 3 سنوات", line: "الصناديق والمحافظ الآلية تدخل، ومعها التمويل الجماعي القصير — بشرط تتحمّل تقلّباً متوسطاً.", tip: "نرتّب داخل كل مستوى بالحد الأدنى الأقل ثم الرسوم." },
  { value: "5", text: "أكثر من 3", line: "كل المستويات تفتح، حتى الأسهم — السؤال الباقي: لو نزلت فلوسك 20% بشهر، وش تسوي؟", tip: "ما نرتّب بالعائد لأنه مو مضمون." },
] as const;
function InvestmentsPanel() {
  const [v, setV] = useState<"1" | "3" | "5">("3");
  const pick = HORIZONS.find((x) => x.value === v)!;
  return (
    <div className="dbx-panel" data-testid="dbx-investments">
      <Chips<"1" | "3" | "5"> label="متى تحتاج الفلوس؟" name="horizon" options={HORIZONS} value={v} onChange={(x) => setV(x)} />
      <div className="dbx-stage dbx-stage--soft"><p className="dbx-line"><b>{pick.text}</b>{pick.line}</p><p className="dbx-tip">{pick.tip}</p></div>
      <p className="dbx-why">منصات مرخّصة فقط، وفرز بشروطك — مو نصيحة استثمارية. <Link href="/investments" data-testid="link-home-investments">وين أحط فلوسي؟ <ArrowLeft size={14} aria-hidden /></Link></p>
    </div>
  );
}

export function DecisionBox({ cards }: { cards: Card[] }) {
  const [tab, setTab] = useState<TabKey>("cards");
  const pick = (k: TabKey) => { setTab(k); trackEvent("home_decision_tab", { tab: k }); };
  return (
    <section className="dbx" aria-label="وش قرارك؟" data-testid="home-decision-box">
      <div className="dbx-tabs" role="tablist" aria-label="نوع القرار">
        {TABS.map(({ key, label, Icon }) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key} id={`dbx-tab-${key}`} aria-controls={`dbx-panel-${key}`} onClick={() => pick(key)} data-testid={`tab-dbx-${key}`}>
            <Icon size={20} aria-hidden />{label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`dbx-panel-${tab}`} aria-labelledby={`dbx-tab-${tab}`}>
        {tab === "cards" && <CardsPanel cards={cards} />}
        {tab === "offers" && <OffersPanel />}
        {tab === "insurance" && <InsurancePanel />}
        {tab === "loans" && <LoansPanel />}
        {tab === "investments" && <InvestmentsPanel />}
      </div>
    </section>
  );
}
