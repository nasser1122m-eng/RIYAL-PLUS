import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Link } from "wouter";
import { ArrowLeft, CheckCircle2, ChevronDown, CreditCard as CardIcon, Dumbbell, FileUp, Fuel, Info, LockKeyhole, PieChart, Play, Plus, Route, ShoppingBag, ShoppingCart, Smartphone, TrendingDown, Utensils, Wifi } from "lucide-react";
import { useListCards, type CreditCard } from "@workspace/api-client-react";
import { useHoldings } from "@/components/rp/wallet-phone";
import { CardRender } from "@/components/rp/primitives";
import { num, type Holdings } from "@/lib/my-wallet";
import { keptCardPic } from "./card-pics";
import { shortCardName } from "@/lib/offer-words";
import { usePageMeta } from "@/lib/page-meta";
import { V4_HOME } from "@/lib/features";
import { trackEvent } from "@/lib/analytics";
import { V4Foot, V4Nav, V4Tabs, V4_START, startFromHome } from "./chrome";
import { Toast, useCount, useInView, useScene } from "./ds";
import "./v4.css";

/**
 * V4 home (5 Dec 2026): the home page the owner picked in Figma («الهجين»), built as a new page. It does not use the
 * older shell or the older home's parts. Every figure on it is one worked example, said so on the page («مثال»): the
 * same example the Figma page tells (a month of 8,000 riyals). The real figures are on the pages its buttons open.
 */

const css = (vars: Record<string, string | number>) => vars as CSSProperties;
const START = V4_START;

function Amount({ value, className = "v4-strong" }: { value: string; className?: string }) {
  return (
    <span className="v4-amount">
      <b className={`v4-num ${className}`}>{value}</b>
      <span className="v4-unit">ر.س</span>
    </span>
  );
}

const Example = () => <span className="v4-tag">مثال</span>;

// 5 Dec 2026 (Renad): the cashback comes first and says it is the cards'; then the subscriptions, then the budget.
const LEAKS = [
  { label: "كاش باك ما أخذته", value: "150", c: "var(--v4-sky)", h: 69, b: 0, wm: "24.6%", bm: "0%", cards: true },
  { label: "اشتراكات منسية وأرخص", value: "261", c: "var(--v4-amber)", h: 120, b: 69, wm: "42.7%", bm: "24.6%", cards: false },
  { label: "صرف فوق الميزانية", value: "200", c: "var(--v4-violet)", h: 92, b: 189, wm: "32.7%", bm: "67.3%", cards: false },
];
const BEST: { key: string; icon: ReactNode; cat: string; spend: string; w: string; bank: string; card: string; rate: string }[] = [
  { key: "groceries", icon: <ShoppingCart />, cat: "البقالة", spend: "2,200 ر.س في الشهر", w: "76.3%", bank: "var(--v4-ink)", card: "كاش باك البقالة", rate: "5%" },
  { key: "dining", icon: <Utensils />, cat: "المطاعم", spend: "1,450 ر.س في الشهر", w: "50.3%", bank: "var(--v4-gain)", card: "كاش باك المطاعم", rate: "5%" },
  { key: "online", icon: <ShoppingBag />, cat: "التسوق أونلاين", spend: "1,800 ر.س في الشهر", w: "62.5%", bank: "var(--v4-indigo)", card: "بطاقة التسوق", rate: "2%" },
  { key: "fuel", icon: <Fuel />, cat: "الوقود", spend: "600 ر.س في الشهر", w: "20.8%", bank: "var(--v4-ink)", card: "كاش باك البقالة", rate: "1%" },
];
// 5 Dec 2026 (Renad): the example's dates are Gregorian; what the strip shows is that there is a calendar.
const WEEK: [string, string, string, boolean][] = [["السبت", "س", "5", false], ["الأحد", "ح", "6", false], ["الاثنين", "ن", "7", false], ["الثلاثاء", "ث", "8", true], ["الأربعاء", "ر", "9", false], ["الخميس", "خ", "10", true], ["الجمعة", "ج", "11", false]];
const DUES: { icon: ReactNode; name: string; when: string; tag?: [string, string]; amount: string; note?: boolean }[] = [
  { icon: <Dumbbell />, name: "النادي الرياضي", when: "يتجدد الثلاثاء 8 ديسمبر", tag: ["warn", "بعد 3 أيام"], amount: "350" },
  { icon: <Wifi />, name: "الإنترنت المنزلي", when: "يتجدد 10 ديسمبر", amount: "299" },
  { icon: <Smartphone />, name: "باقة الجوال", when: "يتجدد 14 ديسمبر", tag: ["gain", "بديل أرخص بـ 100"], amount: "240", note: true },
  { icon: <Play />, name: "البث الترفيهي", when: "يتجدد 21 ديسمبر", tag: ["warn", "ما زلت تستخدمه؟"], amount: "56" },
];
const CATS: [string, string, string, boolean][] = [["المطاعم", "285 من 1,200", "23.75%", true], ["البقالة", "450 من 2,200", "20.45%", false], ["التسوق أونلاين", "325 من 1,800", "18.06%", false], ["الوقود", "140 من 600", "23.33%", false]];
const STEPS: [string, ReactNode, string, string][] = [["1", <FileUp />, "ابدأ بكشف حسابك", "أو جرّب بكشف تجريبي."], ["2", <PieChart />, "شوف كم ضاع ووين", "رقم واحد، وتحته الأسباب."], ["3", <Route />, "امشِ على الخطة", "كل خطوة صفحة وحدة وزر واحد."]];

// The answers are the site's own (the older home's «أسئلة تتكرر», the statement sheet's promise), each cut to a line.
const FAQ: [string, string][] = [
  ["هل ريال+ مجاني؟", "نعم. إذا قدّمت على بطاقة من رابطنا قد يدفع لنا البنك عمولة، وهذا ما يغيّر الترتيب ولا الأرقام."],
  ["لازم أسجّل؟", "لا. تجرّب وتشوف نتيجتك بدون حساب، والحساب بس عشان تحفظ بياناتك."],
  ["هل كشف حسابي آمن؟", "يُقرأ على جهازك فقط: ما يُرفع لنا وما نحفظه."],
  ["من وين تجيبون الأرقام؟", "من صفحة البنك نفسها، وعند كل رقم مصدره وتاريخ تحديثه."],
  ["هل تقدّمون نصيحة مالية؟", "لا. نحسب ونرتّب بمعيار مكتوب، والقرار لك."],
];

const fmt = (n: number) => Math.round(n).toLocaleString("en-US");

/**
 * The three panels tell a short story each, then a notice rises (the owner, 5 Dec 2026: «someone changing his phone
 * sub from 240 to 140 with same features and pop up that he saved 1200 a year, same for cards and daily spending»).
 * Nothing changes size while a story plays, so the page under it does not move. The figures are the page's one example.
 */

/** The card as the rest of the site shows it: its own picture where the catalogue has one, else the bank's face (name, mark, colour). */
/**
 * 6 Dec 2026 (Renad: «حط صور لبطاقات حقيقية مثل هذولي»): the example's wallet is the real cards she chose. Their
 * pictures are the catalogue's own; where a record holds none, the site's kept official picture of that card is drawn.
 */
const EXAMPLE_CARDS = ["enbd-mazeed-platinum", "riyad-visa-signature-cashback-islamic", "sab-cashback-visa"];
// The same three by their names, for a catalogue that files one under another slug.
const EXAMPLE_NAMES = [/مزيد/, /riyad.*(سيقنتشر|سيجنتشر) كاش باك/, /sab.*(للاسترداد النقدي|كاش باك)/];
function CardPic({ card, small = false }: { card: CreditCard; small?: boolean }) {
  return <span className={`v4-face${small ? " v4-face--s" : ""}`}><CardRender size={small ? "sm" : "md"} color={card.cardArtColor} bankName={card.bank.nameAr} bank={card.bank} cardName={card.nameAr} imageUrl={card.imageUrl || keptCardPic(card.slug)} network={card.network} tier={card.tier} /></span>;
}

/**
 * Each purchase finds its card (four rows), the month's figure runs up, the notice.
 *
 * 5 Dec 2026 (Renad: «نبغاها بطاقات حقيقية… يعطي مصداقية»): the cards are real ones. The engine is asked which cashback
 * cards suit the page's one example (the four rows' sums, in a month of 8,000), and the rows show the cards it answers
 * with: their pictures, their names and the rates it counted. No card's name or rate is written here. Until the answer
 * is in, or when it does not come, the rows keep the plain drawing with no bank's name on it.
 */
const EXAMPLE_SPEND = Object.fromEntries(BEST.map((r) => [r.key, Number(r.spend.replace(/[^\d]/g, ""))]));
const CARDS_AT = [700, 1150, 1600, 2050, 2700, 3600] as const;
function CardsScene() {
  const ref = useRef<HTMLDivElement>(null);
  const step = useScene(CARDS_AT, 5200, useInView(ref));
  const done = step >= 5;
  const { data: catalogue = [] } = useListCards({ limit: 250 });
  // The example's wallet is the cards she chose (those the catalogue holds); the engine says which of them pays each
  // row and what they return. When the catalogue
  // does not hold them, the engine picks the wallet itself, as before.
  const mine = useMemo(() => EXAMPLE_CARDS.map((slug, i) => (catalogue.find((c) => c.slug === slug) ?? catalogue.find((c) => EXAMPLE_NAMES[i]!.test(`${c.bank?.slug ?? ""} ${c.nameAr}`)))?.id).filter((id): id is number => id != null), [catalogue]);
  const ids = mine.length >= 2 ? mine : [];
  const chosen = useHoldings(ids, 8000, EXAMPLE_SPEND, "cash", false, ids.length > 0);
  // The engine's own pick for the same month: what the rows show when her cards give no answer for every row.
  const picked = useHoldings([], 8000, EXAMPLE_SPEND, "cash", false, true);
  const real = useMemo(() => {
    const read = (wallet: Holdings | null | undefined) => {
      if (!wallet) return null;
      const rows = BEST.map((r) => {
        // A kind the engine did not split out is paid with the card that takes the rest of his spend.
        const line = wallet.guide.find((g) => g.category === r.key) ?? wallet.guide.find((g) => g.category === "other");
        const card = line ? catalogue.find((c) => c.id === line.cardId) : undefined;
        return line && card && line.ratePct != null ? { card, rate: `${Number(line.ratePct.toFixed(2))}%` } : null;
      });
      if (rows.some((x) => !x)) return null;
      const cards = [...new Map(rows.map((x) => [x!.card.id, x!.card])).values()];
      return { rows: rows as { card: CreditCard; rate: string }[], cards, monthly: Math.floor(wallet.net / 12), yearly: Math.floor(wallet.net) };
    };
    return (chosen.state === "done" ? read(chosen.reply?.holdings) : null) ?? (picked.state === "done" && chosen.state !== "loading" ? read(picked.reply?.suggested?.holdings) : null);
  }, [chosen.state, chosen.reply, picked.state, picked.reply, catalogue]);
  const cash = useCount(done ? (real ? real.monthly : 224) : real ? 0 : 74, 700, real ? 0 : 74, step === 0);
  return (
    <div className="v4-scene" ref={ref}>
      <div className="v4-mod" data-testid="v4-cards-table" data-step={step} data-real={real ? "1" : "0"}>
        <div className="v4-wallet v4-wallet--home" aria-hidden>
          {real
            ? real.cards.slice(0, 3).map((c) => <span className="v4-realcard" key={c.id} data-in={step > real.rows.findIndex((x) => x.card.id === c.id) ? "1" : "0"}><CardPic card={c} /><small>{shortCardName(c.nameAr, c.bank.slug)}</small></span>)
            : (
              <>
                <div className="v4-bank" data-in={step >= 1 ? "1" : "0"} />
                <div className="v4-bank" data-in={step >= 2 ? "1" : "0"} style={css({ "--bank": "var(--v4-gain)" })} />
                <div className="v4-bank" data-in={step >= 3 ? "1" : "0"} style={css({ "--bank": "var(--v4-indigo)" })} />
              </>
            )}
        </div>
        <div className="v4-mod-head v4-mod-head--slim"><h3 className="v4-title">المحفظة المقترحة</h3><span className="v4-tags"><Example /></span></div>
        {BEST.map((r, i) => {
          const picked = step > i;
          const row = real?.rows[i];
          return (
            <div className={`v4-row v4-bestrow${step === i + 1 ? " is-lit" : ""}`} key={r.cat}>
              <span className="v4-icon" aria-hidden>{r.icon}</span>
              <span className="v4-row-main" style={{ flex: "0 0 170px" }}><b className="v4-strong">{r.cat}</b><span className="v4-small">{r.spend}</span></span>
              <span className="v4-spendbar" aria-hidden><i style={css({ "--w": r.w })} /></span>
              {row
                ? <span className="v4-cardname v4-cardname--real" data-picked={picked ? "1" : "0"}>{picked ? <CardPic card={row.card} small /> : <i className="v4-chip" style={css({ "--bank": "var(--v4-line-2)" })} aria-hidden />}{!picked && <span>بطاقتك الحالية</span>}</span>
                : <span className="v4-cardname" data-picked={picked ? "1" : "0"}><i className="v4-chip" style={css({ "--bank": picked ? r.bank : "var(--v4-line-2)" })} aria-hidden />{!picked && "بطاقتك الحالية"}</span>}
              <b className="v4-rate v4-num" data-in={picked ? "1" : "0"}>{row ? row.rate : r.rate}</b>
            </div>
          );
        })}
        <div className="v4-total">
          <b className="v4-strong">{real ? "يرجع لك في الشهر" : "كاش باك في الشهر"}</b>
          <span className="v4-total-nums">{real ? null : <><s className="v4-num" data-in={done ? "1" : "0"}>74</s><ArrowLeft aria-hidden data-in={done ? "1" : "0"} /></>}<span className="v4-amount"><b className={`v4-num v4-stat${done ? " v4-gain" : ""}`}>{fmt(cash)}</b><span className="v4-unit">ر.س</span></span></span>
          <span className="v4-tag v4-tag--gain" data-in={done ? "1" : "0"}>{real ? "بعد رسوم البطاقات" : <><span className="v4-num">+150</span>&nbsp;كل شهر</>}</span>
        </div>
      </div>
      <Toast className="v4-toast--top" show={step >= 6} title={<><span className="v4-num">+{real ? num(real.yearly) : "1,800"}</span> ر.س كاش باك بالسنة</>} message="نفس صرفك، بس بالبطاقة الصح لكل فئة بدل بطاقتك الحالية." />
    </div>
  );
}

/** The cheaper plan lights up, the phone's price runs down from 240 to 140, the notice. */
const SUBS_AT = [900, 1800, 3000] as const;
function SubsScene() {
  const ref = useRef<HTMLDivElement>(null);
  const step = useScene(SUBS_AT, 5200, useInView(ref));
  const switched = step >= 2;
  const phone = useCount(switched ? 140 : 240, 700, 240, step === 0);
  const total = useCount(switched ? 2723 : 2823, 700, 2823, step === 0);
  return (
    <div className="v4-scene" ref={ref}>
      <div className="v4-mod" data-testid="v4-subs-table" data-step={step}>
        <div className="v4-mod-head"><div><p className="v4-small">التزاماتك الشهرية</p><Amount value={fmt(total)} className="v4-stat" /></div><span className="v4-tags"><span className="v4-tag v4-only-desk">7 التزامات</span></span></div>
        <div className="v4-cal">
          <p className="v4-month">ديسمبر 2026</p>
          <ul className="v4-week">{WEEK.map(([day, short, d, due]) => <li key={day} className={due ? "is-due" : undefined}><span><b>{day}</b><i>{short}</i></span><span className="v4-num" style={{ color: "inherit", fontSize: "inherit" }}>{d}</span></li>)}</ul>
        </div>
        {DUES.map((r) => {
          const tag = r.tag ? (r.note && switched ? "نفس المزايا" : r.tag[1]) : null;
          return (
            <div key={r.name}>
              <div className={`v4-row${r.note && step >= 1 ? " is-lit" : ""}`}>
                <span className="v4-icon" aria-hidden>{r.icon}</span>
                <span className="v4-row-main"><b className="v4-strong">{r.name}</b>{r.tag && <span className={`v4-tag v4-tag--${r.tag[0]} v4-only-phone`}>{tag}</span>}<span className={r.tag ? "v4-small v4-only-desk" : "v4-small"}>{r.when}</span></span>
                {r.tag && <span className={`v4-tag v4-tag--${r.tag[0]} v4-only-desk`}>{tag}</span>}
                {r.note && <s className="v4-num v4-was" data-in={switched ? "1" : "0"}>240</s>}
                <Amount value={r.note ? fmt(phone) : r.amount} className={`v4-strong v4-amt${r.note && switched ? " v4-gain" : ""}`} />
              </div>
              {r.note && <p className="v4-note" data-in={step >= 1 ? "1" : "0"}><TrendingDown aria-hidden /><b className="v4-strong v4-gain">نفس الباقة بسعر أقل</b><span className="v4-small" style={{ color: "var(--v4-ink)" }}>توفّر 100 ر.س كل شهر</span></p>}
            </div>
          );
        })}
      </div>
      <Toast show={step >= 3} title={<>وفّرت <span className="v4-num">1,200</span> ر.س بالسنة</>} message="باقة الجوال من 240 إلى 140، بنفس المزايا." />
    </div>
  );
}

/** The month so far, last month's pace crossing the budget (a warning), the forecast bent back under it, the notice. */
const SPEND_AT = [300, 1500, 3400, 4400] as const;
function SpendScene() {
  const ref = useRef<HTMLDivElement>(null);
  const step = useScene(SPEND_AT, 5600, useInView(ref));
  const spent = useCount(step >= 1 ? 1300 : 0, 800, 0, step === 0);
  const layer = (shown: boolean, children: ReactNode, dim = false) => (
    <svg className="v4-plot-layer" data-in={shown ? "1" : "0"} data-dim={dim ? "1" : "0"} viewBox="0 0 792 300" preserveAspectRatio="none" aria-hidden>{children}</svg>
  );
  // The two notices sit in the chart's empty corner on a computer, and under the panel on a phone (the chart is small there).
  const notices = (where: string) => (
    <>
      <Toast className={where} tone="warning" show={step === 2} title="على معدل نوفمبر تتجاوز الميزانية" message="نهاية الشهر 8,300 من 8,100." />
      <Toast className={where} show={step >= 4} title="رجعت على الميزانية" message={<>المتوقع 8,100 بدل 8,300: أقل بـ <span className="v4-num">200</span> ر.س.</>} />
    </>
  );
  return (
    <div className="v4-scene" ref={ref}>
      <div className="v4-mod" data-testid="v4-spend-chart" data-step={step}>
        <div className="v4-window-head v4-board-head"><b className="v4-strong">لوحتي</b><span className="v4-pill">ديسمبر 2026<ChevronDown aria-hidden /></span></div>
        <div className="v4-mod-head"><div><p className="v4-small">صرف ديسمبر <span className="v4-only-phone"><Example /></span></p><span className="v4-amount"><b className="v4-num v4-stat">{fmt(spent)}</b><span className="v4-unit">من 8,100 ر.س</span></span></div><span className="v4-tags"><span className="v4-only-desk"><Example /></span><span className="v4-tag v4-tag--gain">اليوم 5 من 31</span></span></div>
        <div className="v4-spend-body">
          <div className="v4-chart">
            <div className="v4-plot">
              <svg viewBox="0 0 792 300" preserveAspectRatio="none" role="img" aria-label="الصرف الفعلي 1,300 حتى اليوم 5، والمتوقع 8,100 بنهاية الشهر، والميزانية 8,100، ونوفمبر انتهى على 8,300">
                {[75, 150, 225, 299.5].map((y) => <path key={y} d={`M0 ${y}H792`} stroke="rgb(255 255 255 / .16)" vectorEffect="non-scaling-stroke" />)}
                <path d="M686.4 0V300" stroke="rgb(255 255 255 / .16)" strokeDasharray="3 5" vectorEffect="non-scaling-stroke" />
                <path d="M0 17.4H792" stroke="#FDB022" strokeWidth="1.5" strokeDasharray="5 5" vectorEffect="non-scaling-stroke" />
              </svg>
              {layer(step >= 2, <path d="M792 300Q380 235 0 10.5" stroke="rgb(255 255 255 / .6)" strokeWidth="1.5" fill="none" vectorEffect="non-scaling-stroke" />, step >= 3)}
              {layer(step >= 3, <path d="M686.4 254.7L0 17.4" stroke="rgb(255 255 255 / .72)" strokeWidth="1.5" strokeDasharray="5 6" strokeLinecap="round" vectorEffect="non-scaling-stroke" />)}
              {layer(step >= 1, <><path d="M792 300L686.4 254.7V300Z" fill="rgb(255 255 255 / .12)" /><path d="M792 300L686.4 254.7" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" vectorEffect="non-scaling-stroke" /></>)}
              <i className="v4-plot-dot" data-in={step >= 1 ? "1" : "0"} style={{ left: "86.667%", top: "84.9%" }} aria-hidden />
              {notices("v4-toast--plot v4-only-desk")}
            </div>
            <div className="v4-axis v4-label v4-num" aria-hidden>{["31", "24", "16", "8", "1"].map((d) => <span key={d}>{d}</span>)}</div>
            <ul className="v4-keys v4-label">
              <li><i aria-hidden /><span><span className="v4-only-desk">الصرف </span>الفعلي</span></li>
              <li><i style={css({ "--s": "dashed", "--c": "rgb(255 255 255 / .72)" })} aria-hidden /><span>المتوقع<span className="v4-only-desk"> 8,100</span></span></li>
              <li><i style={css({ "--s": "dashed", "--c": "#FDB022" })} aria-hidden /><span>الميزانية<span className="v4-only-desk"> 8,100</span></span></li>
              <li><i style={css({ "--c": "rgb(255 255 255 / .6)" })} aria-hidden />نوفمبر<span className="v4-only-desk">&nbsp;8,300</span></li>
            </ul>
          </div>
          <ul className="v4-cats">
            <li><h3 className="v4-title">ميزانية الفئات</h3></li>
            {CATS.map(([n, v, w, hot]) => <li key={n}><span><b className="v4-strong">{n}</b><span className="v4-small">{v}</span></span><span className="v4-track" data-in={step >= 1 ? "1" : "0"} aria-hidden><i style={css({ "--w": w, ...(hot ? { "--c": "var(--v4-amber)" } : {}) })} /></span></li>)}
          </ul>
        </div>
        <p className="v4-insight"><Info aria-hidden /><b className="v4-strong">على هذا المعدل</b><span className="v4-small">تنتهي ميزانية المطاعم يوم 21، قبل نهاية الشهر بعشرة أيام.</span></p>
      </div>
      {notices("v4-only-phone")}
    </div>
  );
}


/**
 * 6 Dec 2026 (the owner: «the phone why it looks like that… product manager or marketing manager… how can we improve
 * it»): the first screen's phone shows the result first (what comes back, out of what is lost), then real things a
 * visitor knows at a glance: a real card's own picture (one of the home example's cards, from the catalogue), the logos
 * of services the site prices, a budget filling up. Figures are the home's own example (a month of 8,000), «مثال».
 */
const HERO_SERVICES = [{ logo: "/brands/netflix.png", name: "Netflix" }, { logo: "/brands/shahid.png", name: "شاهد" }, { logo: "/brands/osn.png", name: "OSN+" }];
function HeroPhone() {
  const { data: catalogue = [] } = useListCards({ limit: 250 });
  const card = useMemo(() => catalogue.find((c) => c.slug === EXAMPLE_CARDS[2]) ?? catalogue.find((c) => EXAMPLE_NAMES[2]!.test(`${c.bank?.slug ?? ""} ${c.nameAr}`)), [catalogue]);
  return (
    <div className="v4-hp-phone" data-testid="v4-hero-phone">
      <div className="v4-hp-frame" role="img" aria-label="مثال من لوحتي: ترجّع 450 ريال كل شهر من 611 تضيع، بالبطاقة الصح واشتراكات أرخص وميزانية تحت عينك">
        <span className="v4-hp-island" aria-hidden />
        <div className="v4-hp-screen" aria-hidden>
          <p className="v4-hp-top"><b>لوحتي</b><span>مثال</span></p>
          <div className="v4-hp-lost">
            <span>ترجّع لك كل شهر</span>
            <b><span className="v4-num">450</span> <small>ر.س</small></b>
            <span className="v4-hp-of">من <span className="v4-num">611</span> ر.س تضيع</span>
          </div>
          <div className="v4-hp-row">
            <span className="v4-hp-pic v4-hp-pic--card">{card ? <CardPic card={card} small /> : <i className="v4-hp-card" />}</span>
            <span className="v4-hp-kind">البطاقة الصح لصرفك</span>
            <b className="v4-hp-gain"><span className="v4-num">+150</span></b>
          </div>
          <div className="v4-hp-row">
            <span className="v4-hp-logos">{HERO_SERVICES.map((x) => <img key={x.name} src={x.logo} alt="" width={28} height={28} loading="lazy" decoding="async" />)}</span>
            <span className="v4-hp-kind">نفس الاشتراك، أرخص</span>
            <b className="v4-hp-gain"><span className="v4-num">+261</span></b>
          </div>
          <div className="v4-hp-row" style={css({ "--c": "var(--v4-violet)" })}>
            <span className="v4-hp-pic v4-hp-pic--food"><Utensils /></span>
            <span className="v4-hp-kind">المطاعم: <span className="v4-num">80%</span> من ميزانيتها</span>
            <span className="v4-hp-bar"><i /></span>
          </div>
        </div>
      </div>
      <span className="v4-hp-toast" aria-hidden><CheckCircle2 />بدّلت لباقة أرخص</span>
    </div>
  );
}

export default function V4Home() {
  // As the site's home it takes the site's own title and description, as the older home did. While it is only at /v4
  // for the owner to look at, search engines leave it.
  usePageMeta(V4_HOME ? {} : { title: "ريال+", noindex: true });
  // The funnel's first step, under the name the older home gave it: one per visit to the home page.
  useEffect(() => trackEvent("home_view", {}), []);
  return (
    <div className="v4 v4-site" dir="rtl" data-testid="v4-home">
      <V4Nav />

      <main>
        {/* 6 Dec 2026 (the owner: «the idea of the phone and dashboard i loved it… elaborate more on what we actually do»):
            the question, then the three things the site does, shown on «لوحتي» in a phone. On a phone the screen stands
            between the line and the button; on a computer it stands beside the words. Its figures are the home's own
            example (a month of 8,000) and say «مثال». */}
        <section className="v4-hero v4-hero--plain v4-hero--phone" aria-labelledby="v4-hero-title">
          <div className="v4-wrap v4-hp">
            <h1 id="v4-hero-title" className="v4-display v4-hp-head"><span className="v4-tone">وين يضيع</span><br className="v4-only-desk" /> ريالك؟</h1>
            <HeroPhone />
            <div className="v4-hero-acts v4-hp-acts">
              <Link href={START} className="v4-btn" onClick={startFromHome("hero")} data-testid="v4-button-hero-start"><Plus aria-hidden />احسب ريالك الضائع</Link>
              <a href="#v4-how" className="v4-btn v4-btn--second v4-only-desk">شوف كيف يعمل</a>
            </div>
            <ul className="v4-trust v4-hp-trust" data-testid="v4-trust">
              <li><LockKeyhole aria-hidden />الكشف ما يطلع من جهازك</li>
              <li><CardIcon aria-hidden />بدون أرقام بطاقات</li>
            </ul>
          </div>
        </section>

        <section className="v4-on-ink" aria-labelledby="v4-eq-title">
          <div className="v4-wrap">
            <h2 id="v4-eq-title" className="v4-section" style={{ marginBottom: 12 }}>ثلاث تسريبات. <span className="v4-break-phone"><span className="v4-brandword">ريال+</span> <span className="v4-tone">يسدّها.</span></span></h2>
            <p className="v4-label" style={{ marginBottom: "clamp(20px, 3vw, 40px)" }}>مثال: صرف 8,000 ر.س شهرياً</p>
            <div className="v4-mod v4-eq" data-testid="v4-equation">
              <div className="v4-fall">
                {LEAKS.map((l, i) => (
                  <div key={l.label} style={{ display: "contents" }}>
                    {i > 0 && <span className="v4-fall-op v4-num" aria-hidden>+</span>}
                    <div className="v4-fall-col">
                      <div className="v4-fall-plot"><b className="v4-fall-val v4-num v4-stat">{l.value}</b><i className="v4-fall-bar" style={css({ "--h": `${l.h}px`, "--c": l.c, "--wm": l.wm })} />{l.b > 0 && <i className="v4-fall-base" style={css({ "--b": `${l.b}px`, "--bm": l.bm })} />}</div>
                      <span className="v4-small"><i className="v4-dot" style={css({ "--c": l.c })} aria-hidden />{l.label}</span>
                      <b className="v4-fall-mval v4-num v4-stat">{l.value}</b>
                    </div>
                  </div>
                ))}
                <span className="v4-fall-op v4-num" aria-hidden>=</span>
                <div className="v4-fall-col">
                  <div className="v4-fall-plot"><span className="v4-fall-val"><b className="v4-num v4-stat">611</b><span className="v4-unit">ر.س</span></span><i className="v4-fall-bar" style={css({ "--h": "281px", "--c": "#fff", "--wm": "100%" })} /></div>
                  <span className="v4-small v4-strong" style={{ color: "#fff" }}><i className="v4-dot" style={css({ "--c": "#fff" })} aria-hidden />ضائع كل شهر</span>
                  <span className="v4-fall-mval v4-amount"><b className="v4-num v4-stat-l">611</b><span className="v4-unit">ر.س</span></span>
                </div>
              </div>
              <div className="v4-out">
                <p><b className="v4-num v4-stat">≈ 7,332</b><span className="v4-small">ر.س في السنة</span></p>
                <p className="v4-strong"><CheckCircle2 aria-hidden /><span>ترجّع منها <span className="v4-gain v4-num" style={{ unicodeBidi: "normal", direction: "rtl" }}>450 ر.س</span> كل شهر بخطة من 3 خطوات</span></p>
              </div>
              {/* 5 Dec 2026 (Renad): from the example to how it is done, the three sections under it. */}
              <a href="#v4-cards" className="v4-how-link" onClick={() => trackEvent("home_how_saved", {})} data-testid="v4-link-how-saved"><b>شوف الطريقة</b></a>
            </div>
          </div>
        </section>

        <section id="v4-cards" aria-labelledby="v4-cards-title">
          <div className="v4-wrap">
            <div className="v4-intro">
              <div><h2 id="v4-cards-title" className="v4-section"><Link href="/v4/cards" className="v4-head-link" data-testid="v4-link-cards">البطاقة الصح<br /><span className="v4-tone">حسب صرفك أنت.</span><ArrowLeft className="v4-head-go" aria-hidden /></Link></h2></div>
            </div>
            <CardsScene />
          </div>
        </section>

        <section className="v4-on-canvas" aria-labelledby="v4-subs-title">
          <div className="v4-wrap">
            <div className="v4-intro">
              <div><h2 id="v4-subs-title" className="v4-section"><Link href="/v4/subscriptions" className="v4-head-link" data-testid="v4-link-subs">كل التزاماتك<br /><span className="v4-tone">في صفحة واحدة.</span><ArrowLeft className="v4-head-go" aria-hidden /></Link></h2></div>
            </div>
            <SubsScene />
          </div>
        </section>

        <section className="v4-on-ink" aria-labelledby="v4-spend-title">
          <div className="v4-wrap">
            <div className="v4-intro">
              <div><h2 id="v4-spend-title" className="v4-section"><Link href="/v4/dashboard" className="v4-head-link" data-testid="v4-link-daily">تعرف وضعك المالي<br /><span className="v4-tone">أول بأول.</span><ArrowLeft className="v4-head-go" aria-hidden /></Link></h2></div>
            </div>
            <SpendScene />
          </div>
        </section>

        {/* 5 Dec 2026 (Renad): «كاش باك من فاتورتك» and the shops' offers are later features and left the page. */}
        <section id="v4-how" aria-labelledby="v4-how-title">
          <div className="v4-wrap">
            
            <h2 id="v4-how-title" className="v4-section" style={{ marginBottom: "clamp(24px, 5vw, 72px)" }}>كيف تبدأ؟</h2>
            <ol className="v4-steps2" data-testid="v4-steps">
              {STEPS.map(([n, , t]) => (
                <li key={n}>
                  <span className="v4-steps2-mark"><b className="v4-num">{n}</b></span>
                  <div className="v4-steps2-card"><b className="v4-title">{t}</b></div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* 5 Dec 2026 (Renad: «لا ننسى نحط الأسئلة في نهاية الصفحة»): the questions people ask, each answered in a line. */}
        <section className="v4-on-canvas" aria-labelledby="v4-faq-title">
          <div className="v4-wrap v4-faq-wrap">
            <div><h2 id="v4-faq-title" className="v4-section">الأسئلة المتكررة.</h2></div>
            <div className="v4-faq" data-testid="v4-faq">
              {FAQ.map(([q, a]) => <details key={q}><summary>{q}<Plus aria-hidden /></summary><p>{a}</p></details>)}
            </div>
          </div>
        </section>

        <section className="v4-on-ink v4-cta" aria-labelledby="v4-cta-title">
          <div className="v4-wrap">
            <h2 id="v4-cta-title" className="v4-display">كم ضاع عليك<br />هذا الشهر؟</h2>
            <div className="v4-cta-row">
              <p className="v4-title">يطلع منك ريال… يرجع لك ريال+</p>
              <div><span className="v4-small">مجاناً · بدون تسجيل</span><Link href={START} className="v4-btn v4-btn--accent" onClick={startFromHome("last")} data-testid="v4-button-cta-start"><Plus aria-hidden />احسب ريالك الضائع</Link></div>
            </div>
          </div>
        </section>
      </main>

      <V4Foot />
      <V4Tabs />
    </div>
  );
}
