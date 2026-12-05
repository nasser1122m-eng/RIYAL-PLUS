import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { Link } from "wouter";
import { ArrowUpDown, Check, Info, Pencil, Plus } from "lucide-react";
import { useListCards, useRecommendCards, type CardRecommendation, type CreditCard, type SpendingProfile } from "@workspace/api-client-react";
import { formatPercent } from "@/lib/format";
import { SALARY_NOT_ASKED } from "@/lib/spending";
import { usePageMeta } from "@/lib/page-meta";
import { countHeldCards, trackEvent } from "@/lib/analytics";
import { heldMada, isMadaId, madaCards, toggleMada } from "@/lib/mada";
import { CardsPicker, HeldLine } from "@/components/rp/wallet-quick";
import { KButton, KSheet } from "@/components/kit";
import { SAMPLE_EVENT, clearSampleFill, sampleFilled } from "@/lib/guest";
import { WALLET_CATS, WALLET_GUESS, WALLET_MAX_CARDS, cardsAr, effectiveTotal, listAr, loadAsked, loadChoice, num, saveChoice, spendFrom, type HoldingsReply, type WalletChoice } from "@/lib/my-wallet";
import { V4App, V4_START } from "./chrome";
import "./v4.css";

/**
 * V4 «البطاقات» (5 Dec 2026): the cards screen the owner picked in Figma (V4 page, «05 Final», frame 67:3190, and
 * 67:5448 for the phone), block for block: the spend, the three figures, the tabs, the ranked table with its «قارن»
 * boxes, «أفضل محفظة لصرفك» on ink and «مقارنة البطاقات المحددة».
 *
 * Nothing on it is typed in. His spend is what he answered (lib/my-wallet.ts). The three figures and the wallet are
 * the engine's answer to the question the older page asks (POST /api/advisor/holdings). The ranked table is the
 * site's own ranking for that same spend (useRecommendCards: the ten cards that return the most after fees), and a
 * card's rates are the ones that ranking used. A fee the bank does not publish reads «غير معلن».
 */

const css = (vars: Record<string, string | number>) => vars as CSSProperties;
/** The split bar's colours, largest part first. No green: green is for riyals that come back. */
const SPLIT = ["var(--v4-ink)", "var(--v4-line-2)", "var(--v4-violet)", "var(--v4-amber)", "var(--v4-sky)", "var(--v4-ink-2)", "var(--v4-indigo)", "#98A1AE"];
const SHOWN = 5;
const PICK_MAX = 3;

type State = { at: "loading" } | { at: "failed" } | { at: "done"; reply: HoldingsReply };
type Tab = "all" | "cash" | "travel" | "free";
type Order = "net" | "fee";
const TABS: { key: Tab; label: string }[] = [
  { key: "all", label: "الكل" },
  { key: "cash", label: "كاش باك" },
  { key: "travel", label: "سفر وأميال" },
  { key: "free", label: "بدون رسوم" },
];
const ORDER_AR: Record<Order, string> = { net: "الأعلى عائداً", fee: "الأقل رسوماً" };
/** The compare table's rows, as drawn. */
const COMPARE_ROWS: { key: string; label: string }[] = [
  { key: "dining", label: "المطاعم" },
  { key: "groceries", label: "البقالة" },
  { key: "online", label: "التسوق أونلاين" },
  { key: "fuel", label: "الوقود" },
];

const tags = (c: CreditCard): string[] => (c.categories ?? []) as string[];
function inTab(r: CardRecommendation, tab: Tab): boolean {
  if (tab === "cash") return tags(r.card).includes("cashback");
  if (tab === "travel") return tags(r.card).includes("travel") || tags(r.card).includes("miles") || r.card.milesProgram != null;
  if (tab === "free") return r.annualFee === 0;
  return true;
}
/** The line under a card's name: what it pays in. */
function kindAr(c: CreditCard): string | null {
  if (tags(c).includes("cashback")) return "كاش باك";
  if (c.milesProgram != null || tags(c).includes("miles")) return "أميال وسفر";
  if (c.pointsProgram != null) return "نقاط";
  return tags(c).includes("travel") ? "سفر" : null;
}
const feeAr = (fee: number | null | undefined, none = "بدون رسوم"): string => (fee == null ? "غير معلن" : fee > 0 ? `${num(fee)} ر.س` : none);
/**
 * «10% مطاعم · 5% بقالة · 0.5% على الباقي»: the rates the ranking used on his own spend, highest first. Categories at
 * the same rate share a part; a rate of zero is left out.
 */
/** «5%» inside an Arabic sentence, kept in its own left-to-right run so the sign stays after the number. */
const pctAr = (rate: number): string => `\u2066${formatPercent(rate)}\u2069`;
function ratesAr(r: CardRecommendation): string {
  const groups = new Map<number, { labels: string[]; rest: boolean }>();
  for (const b of r.breakdown) {
    if (!(b.ratePercent > 0)) continue;
    const rate = Math.round(b.ratePercent * 100) / 100;
    const g = groups.get(rate) ?? { labels: [], rest: false };
    if (b.category === "other") g.rest = true; else g.labels.push(b.labelAr);
    groups.set(rate, g);
  }
  const parts = [...groups.entries()].sort((a, b) => b[0] - a[0]);
  if (parts.length === 0) return "غير معلن";
  if (parts.length === 1 && r.breakdown.every((b) => b.ratePercent > 0)) return `${pctAr(parts[0][0])} على كل المشتريات`;
  return parts.map(([rate, g], i) => `${pctAr(rate)} ${g.rest && i > 0 ? "على الباقي" : listAr(g.rest ? [...g.labels, "الباقي"] : g.labels)}`).join(" · ");
}
function rateOf(r: CardRecommendation, cat: string): string {
  const used = r.breakdown.find((b) => b.category === cat)?.ratePercent;
  const rate = used ?? (r.card.earnRates as Record<string, number | null | undefined> | null)?.[cat] ?? r.card.cashbackRate;
  return rate == null ? "غير معلن" : formatPercent(rate);
}

/**
 * The card's own picture: the bank's, kept with the site's files and named by the catalogue (imageUrl). The card's
 * name stands beside it, so the picture says nothing more to a screen reader. The colour block stands in for a card
 * the catalogue has no picture of, or when the picture does not load.
 */
function CardPic({ card, small = false }: { card: Pick<CreditCard, "imageUrl" | "cardArtColor"> | undefined; small?: boolean }) {
  const [failed, setFailed] = useState(false);
  const cls = `v4-art${small ? " v4-art--s" : ""}`;
  if (!card?.imageUrl || failed) return <i className={cls} style={css({ "--bank": card?.cardArtColor || "var(--v4-ink)" })} aria-hidden />;
  return <img className={`${cls} v4-art--pic`} src={card.imageUrl} alt="" width={small ? 52 : 72} height={small ? 33 : 45} loading="lazy" decoding="async" onError={() => setFailed(true)} data-testid="v4-card-pic" />;
}

type WalletUse = { category: string; categoryAr: string; monthly: number; ratePct: number | null };
type WalletRow = { key: string; card: CreditCard | undefined; name: string; tag?: { text: string; warn?: boolean }; uses: WalletUse[]; idle: string; line: string; net: number | null };

/**
 * One card of a wallet, drawn the same in «محفظتك الآن» and in the wallet we suggest so the two can be read side by
 * side: its picture and name, where he pays with it (the kinds of his spend the engine gives to this card, each with
 * the month's spend on it and the card's rate), and what it returns in a year after its own fee. Every figure is
 * the engine's; nothing is worked out here.
 */
/** «10% المطاعم · 5% البقالة»: the kinds a card is paid with, the ones with the same rate together, the highest rate first. */
function usesAr(uses: WalletUse[]): string {
  const groups = new Map<number | null, string[]>();
  for (const g of uses) groups.set(g.ratePct, [...(groups.get(g.ratePct) ?? []), g.categoryAr]);
  return [...groups].sort((x, y) => (y[0] ?? -1) - (x[0] ?? -1)).map(([rate, names]) => `${rate != null ? `${pctAr(rate)} ` : ""}${listAr(names)}`).join(" · ");
}

function WalletCard({ row, testId }: { row: WalletRow; testId: string }) {
  return (
    <li data-testid={testId}>
      <div className="v4-wcard-top">
        <CardPic card={row.card} />
        <span className="v4-row-main"><b>{row.name}</b>{row.tag && <span className={`v4-tag${row.tag.warn ? " v4-tag--warn" : ""}`}>{row.tag.text}</span>}</span>
      </div>
      {row.uses.length
        ? <p className="v4-wcard-where" data-testid={`${testId}-where`}><span className="v4-small">ادفع بها في</span><b>{usesAr(row.uses)}</b></p>
        : <p className="v4-small">{row.idle}</p>}
      <p className="v4-wcard-sum">
        <span className="v4-small">{row.line}</span>
        <span className="v4-wcard-net"><b className={`v4-num ${row.net != null && row.net > 0 ? "v4-gain" : ""}`}>{row.net == null ? "غير محسوبة" : row.net < 0 ? `−${num(-row.net)}` : row.net > 0 ? `+${num(row.net)}` : "0"}</b>{row.net != null && <span className="v4-small">ر.س بالسنة</span>}</span>
      </p>
    </li>
  );
}

function Amount({ value, unit = "ر.س", className = "v4-figure" }: { value: string; unit?: string; className?: string }) {
  return (
    <span className="v4-amount">
      <b className={`v4-num ${className}`}>{value}</b>
      <span className="v4-unit">{unit}</span>
    </span>
  );
}

/**
 * While the statement for trying fills his wallet, the page says so at its top, in the words the older pages use
 * (components/rp/sample-bar.tsx), with the same way to his own figures.
 */
function SampleNote() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const read = () => setOn(sampleFilled());
    read();
    window.addEventListener(SAMPLE_EVENT, read);
    return () => window.removeEventListener(SAMPLE_EVENT, read);
  }, []);
  if (!on) return null;
  return (
    <aside className="v4-mod v4-samplenote" role="note" data-testid="v4-sample-note">
      <p><b className="v4-strong">تجربة:</b> هذي أرقام الكشف التجريبي، مو أرقامك.</p>
      <button type="button" className="v4-btn v4-btn--second" onClick={() => { trackEvent("statement_sample_own", { from: "bar" }); clearSampleFill(); window.location.assign(WALLET); }} data-testid="v4-button-sample-own">ابدأ بكشفي أنا</button>
    </aside>
  );
}

/**
 * «أضف بطاقاتك» by hand, on this page: the site's own picker in its own sheet (as «عروضي» and the shops open it), his
 * banks' mada cards included. Nothing is kept until he presses «تم».
 */
function HeldSheet({ open, onOpenChange, cards, choice, onDone }: { open: boolean; onOpenChange: (v: boolean) => void; cards: CreditCard[]; choice: WalletChoice; onDone: (held: { ids: number[]; mada: string[] }) => void }) {
  const [ids, setIds] = useState<number[]>(choice.ids);
  const [mada, setMada] = useState<string[]>(choice.mada ?? []);
  // Each time it opens it starts from what is kept.
  useEffect(() => { if (open) { setIds(choice.ids); setMada(choice.mada ?? []); } }, [open, choice]);
  const madaAll = useMemo(() => madaCards(cards), [cards]);
  const all = useMemo(() => [...madaAll, ...cards], [madaAll, cards]);
  const picked = useMemo(() => [...heldMada(mada, madaAll).map((c) => c.id), ...ids], [mada, madaAll, ids]);
  const toggle = (id: number) => {
    if (isMadaId(id)) {
      const slug = madaAll.find((c) => c.id === id)?.bank.slug;
      if (slug) setMada((now) => toggleMada(now, slug));
      return;
    }
    setIds((now) => (now.includes(id) ? now.filter((x) => x !== id) : now.length >= WALLET_MAX_CARDS ? now : [...now, id]));
  };
  return (
    <KSheet
      open={open}
      onOpenChange={onOpenChange}
      title="وش البطاقات اللي معك؟"
      line="اضغط بنكك واختر بطاقاتك: مدى والائتمانية. البنوك الرقمية موجودة."
      foot={
        <>
          <HeldLine cards={all} ids={picked} />
          <KButton block onClick={() => { onOpenChange(false); onDone({ ids, mada }); }} testId="v4-held-done">تم</KButton>
        </>
      }
    >
      <CardsPicker cards={all} ids={picked} onToggle={toggle} />
    </KSheet>
  );
}

export default function V4Cards() {
  // Out of search results while it is at /v4/cards: it moves to its own address when the other new pages are built.
  usePageMeta({ title: "قارن البطاقات على صرفك", description: "البطاقات مرتّبة حسب اللي يرجع لك بالسنة بعد الرسوم، على صرفك أنت.", noindex: true });
  const asked = useMemo(() => loadAsked(), []);
  const [saved, setSaved] = useState<WalletChoice>(() => loadChoice());
  // 5 Dec 2026 (the owner: «make the actual images of the cards show in the cards page and the actual data»): the page
  // shows the cards and their figures as soon as it opens. A visitor who has not answered sees them worked out on the
  // site's own typical month (lib/my-wallet.ts WALLET_GUESS: 8,000 riyals, the month every card's value is worked
  // out on), said so on the page («مثال»). Nothing of that month is kept.
  const choice = useMemo<WalletChoice>(() => (asked ? saved : { ...saved, plan: [], ...spendFrom(WALLET_GUESS) }), [asked, saved]);
  // 5 Dec 2026 (the owner, 16:13: «the uploading of kashf should be only the start that reads your spending, used
  // cards and iltizamatak; in the cards page only cards: the cards you use, how much it gives you in return, and our
  // engine gives the best for his spending and how much, that's it»): the statement stays at the site's one start
  // (V4_START). This page is cards only: his cards and what each returns, then the best for his spend. His cards can
  // be changed here by hand (`picking`), as he asked at 15:56.
  const [picking, setPicking] = useState(false);
  const yours = asked ? "لصرفك" : "لهذا الصرف";
  const { data: catalogue = [] } = useListCards({ limit: 250 });
  const byId = useMemo(() => new Map<number, CreditCard>(catalogue.map((c) => [c.id, c])), [catalogue]);
  // The cards a person can hold (the business ones are left out, as «بطاقاتي» does).
  const personal = useMemo(() => catalogue.filter((c) => !c.slug.endsWith("-business")), [catalogue]);
  const keepHeld = (held: { ids: number[]; mada: string[] }) => {
    const next: WalletChoice = { ...saved, ids: held.ids, mada: held.mada };
    saveChoice(next);
    countHeldCards(held.ids);
    setSaved(next);
  };
  const [state, setState] = useState<State>({ at: "loading" });
  const turn = useRef(0);

  const ask = useCallback(() => {
    const mine = ++turn.current;
    setState({ at: "loading" });
    fetch("/api/advisor/holdings", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ cardIds: choice.ids, monthlyTotal: effectiveTotal(choice), amounts: choice.amounts, preference: choice.pref, ...(choice.compare === "islamic" ? { islamicOnly: true } : {}), ...(choice.cards === "own" ? { ownMoneyOnly: true } : {}) }),
    })
      .then((r) => (r.ok ? (r.json() as Promise<HoldingsReply>) : Promise.reject(new Error(String(r.status)))))
      .then((reply) => { if (mine === turn.current) setState({ at: "done", reply }); })
      .catch(() => { if (mine === turn.current) setState({ at: "failed" }); });
  }, [choice]);
  useEffect(() => { ask(); }, [ask]);

  const reply = state.at === "done" ? state.reply : null;
  const spend = reply?.spend ?? null;
  // The ranking is asked on the spend the engine itself counted, the rest of it included (the total).
  const profile = useMemo<SpendingProfile | null>(() => {
    if (!spend) return null;
    const named = WALLET_CATS.reduce((t, c) => t + (spend[c.key] ?? 0), 0);
    return { monthlySalary: SALARY_NOT_ASKED, monthlySpend: spend.monthlyTotal, dining: spend.dining, travel: spend.travel, groceries: spend.groceries, fuel: spend.fuel, online: spend.online, shopping: spend.shopping, international: spend.international, other: Math.max(0, spend.monthlyTotal - named) };
  }, [spend]);
  const { mutate: rank, data: ranking, isError: rankFailed } = useRecommendCards();
  useEffect(() => { if (profile) rank({ data: profile }); }, [profile, rank]);
  const results = useMemo(() => ranking?.results ?? [], [ranking]);

  const [tab, setTab] = useState<Tab>("all");
  const [order, setOrder] = useState<Order>("net");
  const [all, setAll] = useState(false);
  const [picked, setPicked] = useState<number[] | null>(null);
  const first = useMemo(() => results.slice(0, PICK_MAX).map((r) => r.card.id), [results]);
  const chosen = picked ?? first;
  // A fourth tick takes the place of the oldest one: three cards fit the table.
  const toggle = (id: number) => setPicked((now) => { const cur = now ?? first; return cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id].slice(-PICK_MAX); });

  const heldIds = useMemo(() => new Set(choice.ids), [choice]);
  const listed = useMemo(() => {
    const rows = results.filter((r) => inTab(r, tab));
    return order === "net" ? rows : [...rows].sort((a, b) => (a.annualFee ?? Infinity) - (b.annualFee ?? Infinity) || a.rank - b.rank);
  }, [results, tab, order]);
  // The first five, and his own cards wherever they stand, so he sees them without opening the rest.
  const rows = all ? listed : listed.filter((r, i) => i < SHOWN || heldIds.has(r.card.id));
  const compared = results.filter((r) => chosen.includes(r.card.id));

  const name = (id: number) => byId.get(id)?.nameAr ?? "بطاقة";
  const suggested = reply?.suggested ?? null;
  const wallet = suggested?.holdings ?? null;
  // Both wallets as rows of the same shape. A card's line is what it earns and its fee; its figure is the two
  // together (the engine's `net`), so each column adds up to the total over it. A mada card is listed with 0: it is in
  // no figure (the older page: «بمدى: 0»). A held card the suggested wallet leaves out is marked in his own column.
  const feeAr2 = (c: { fee: number; feeKnown: boolean }) => (!c.feeKnown ? "رسومها غير معلنة" : c.fee > 0 ? `رسومها ${num(c.fee)}` : "بدون رسوم");
  const rowOf = (c: NonNullable<HoldingsReply["holdings"]>["cards"][number], guide: NonNullable<HoldingsReply["holdings"]>["guide"], tag?: WalletRow["tag"]): WalletRow => ({
    key: String(c.cardId), card: byId.get(c.cardId), name: byId.get(c.cardId)?.nameAr ?? "بطاقة", tag,
    uses: guide.filter((g) => g.cardId === c.cardId && g.monthly > 0), idle: "بدون دور على صرفك",
    line: c.priced ? `ترجع ${num(c.rewardsSar)} · ${feeAr2(c)}` : "غير محسوبة", net: c.priced ? c.net : null,
  });
  const leftOut = useMemo(() => new Set((suggested?.costly ?? []).map((c) => c.cardId)), [suggested]);
  const heldRows: WalletRow[] = (() => {
    const h = reply?.holdings;
    const credit = (h?.cards ?? []).filter((c) => choice.ids.includes(c.cardId)).map((c) => rowOf(c, h?.guide ?? [], leftOut.has(c.cardId) ? { text: c.net < 0 ? "نقترح تشيلها" : "ما تحتاجها مع المقترحة", warn: true } : undefined));
    const mada = heldMada(choice.mada, madaCards(personal)).map((c): WalletRow => ({ key: `mada-${c.bank.slug}`, card: c, name: c.nameAr, uses: [], idle: "مدى: بدون مكافآت", line: "ترجع 0 · بدون رسوم", net: 0 }));
    return [...credit, ...mada];
  })();
  // The wallet we suggest: the cards with a part in it, the one that returns most first. A held card that stays with
  // no part costs nothing (the engine leaves out the ones that cost): it is named under the cards, not among them.
  const added = useMemo(() => new Set((suggested?.added ?? []).map((a) => a.cardId)), [suggested]);
  const planRows: WalletRow[] = (wallet?.cards ?? []).filter((c) => wallet!.guide.some((g) => g.cardId === c.cardId && g.monthly > 0)).sort((x, y) => y.net - x.net).map((c) => rowOf(c, wallet!.guide, heldIds.has(c.cardId) ? { text: "بطاقتك الحالية" } : added.has(c.cardId) ? { text: "نقترح تضيفها" } : undefined));
  const planIdle = (wallet?.cards ?? []).filter((c) => !wallet!.guide.some((g) => g.cardId === c.cardId && g.monthly > 0));
  const heldNetNow = new Map((reply?.holdings?.cards ?? []).map((c) => [c.cardId, c.net]));
  const parts = spend
    ? [...WALLET_CATS.map((c) => ({ label: c.label, value: spend[c.key] ?? 0 })), { label: "باقي مصاريفك", value: Math.max(0, spend.monthlyTotal - WALLET_CATS.reduce((t, c) => t + (spend[c.key] ?? 0), 0)) }].filter((p) => p.value > 0).sort((a, b) => b.value - a.value)
    : [];

  return (
    <V4App current="cards" title="البطاقات" testId="v4-cards">
      <header className="v4-page-head">
        <div>
          <h1 className="v4-h1">قارن البطاقات على صرفك</h1>
          <p className="v4-dek">مرتّبة حسب اللي يرجع لك بالسنة بعد الرسوم، مو حسب مين يدفع لنا.</p>
        </div>
        <Link href="/how-we-compare" className="v4-btn v4-btn--second" data-testid="v4-cards-link-method"><Info aria-hidden />كيف نحسب؟</Link>
      </header>
      <SampleNote />
      <HeldSheet open={picking} onOpenChange={setPicking} cards={personal} choice={saved} onDone={keepHeld} />

      {state.at === "failed" ? (
        <div className="v4-mod v4-empty" data-testid="v4-cards-failed">
          <h2 className="v4-title">ما قدرنا نحسب الحين</h2>
          <button type="button" className="v4-btn" onClick={ask} data-testid="v4-cards-button-retry">جرّب مرة ثانية</button>
        </div>
      ) : !reply || !spend ? (
        <div className="v4-mod v4-wait" aria-busy="true" data-testid="v4-cards-wait"><i /><i /><i /></div>
      ) : (
        <>
          <section className="v4-mod v4-spend" data-testid="v4-cards-spend" aria-label={asked ? "صرفك الشهري بالبطاقة" : "صرف نموذجي بالشهر"}>
            <div className="v4-spend-top">
              <div>
                <p className="v4-label">{asked ? "صرفك الشهري بالبطاقة" : <>صرف نموذجي بالشهر، مو صرفك <span className="v4-tag" data-testid="v4-cards-example">مثال</span></>}</p>
                <Amount value={num(spend.monthlyTotal)} />
              </div>
              {asked
                ? <Link href={V4_START} className="v4-btn v4-btn--second" data-testid="v4-cards-link-edit"><Pencil aria-hidden />عدّل صرفك</Link>
                : <Link href={V4_START} className="v4-btn" data-testid="v4-cards-button-start"><Plus aria-hidden />جاوب عن صرفك</Link>}
            </div>
            <div className="v4-split" aria-hidden>{parts.map((p, i) => <i key={p.label} style={css({ "--c": SPLIT[i % SPLIT.length], "--f": p.value })} />)}</div>
            <ul className="v4-spend-keys">{parts.map((p, i) => <li key={p.label}><i className="v4-sq" style={css({ "--c": SPLIT[i % SPLIT.length] })} aria-hidden /><span>{p.label}</span><b className="v4-num">{num(p.value)}</b></li>)}</ul>
          </section>

          {suggested && (
            <ul className="v4-tiles" data-testid="v4-cards-stats">
              <li className="v4-mod">
                <p className="v4-label">محفظتك الحالية ترجع</p>
                {suggested.heldNet != null
                  ? <><Amount value={num(suggested.heldNet)} /><p className="v4-small">بالسنة · <span className="v4-num">{num(suggested.heldNet / 12)}</span> ر.س بالشهر</p></>
                  : <p className="v4-small">ما أضفت بطاقة بعد</p>}
              </li>
              <li className="v4-mod">
                <p className="v4-label">أفضل محفظة {yours} ترجع</p>
                <Amount value={num(suggested.net)} className="v4-figure v4-gain" />
                <p className="v4-small">بالسنة بعد الرسوم · {cardsAr(suggested.cardIds.length)}</p>
              </li>
              {suggested.gap != null && suggested.gap > 0 && (
                <li className="v4-mod v4-on-ink v4-plus">
                  <p className="v4-label">يضيع عليك كل سنة</p>
                  <Amount value={num(suggested.gap)} />
                  <p className="v4-small">الفرق بين محفظتك والأفضل</p>
                </li>
              )}
            </ul>
          )}

          {/* 5 Dec 2026 (the owner, 16:31: «ما فيه مكان يعلّمه وش البطاقات اللي عنده وعائدها عليه عشان يقدر يقارن بين
              محفظتنا المقترحة ومحفظته»): the two wallets side by side, card for card, in the same shape. */}
          <div className="v4-versus" data-testid="v4-cards-versus">
            <section className="v4-mod v4-wallet" data-testid="v4-cards-held" aria-labelledby="v4-held-title">
              <div className="v4-wallet-top">
                <div>
                  <h2 id="v4-held-title" className="v4-h3">محفظتك الآن</h2>
                  {suggested?.heldNet != null
                    ? <p className="v4-wallet-line">ترجع <b className="v4-num">{num(suggested.heldNet)}</b> ر.س بالسنة {yours}، بعد الرسوم.</p>
                    : <p className="v4-wallet-line">أضف بطاقاتك ونحسب كم ترجع لك كل وحدة.</p>}
                </div>
                <button type="button" className="v4-btn v4-btn--second" onClick={() => setPicking(true)} data-testid={heldRows.length ? "v4-cards-link-held" : "v4-cards-link-add"}>{heldRows.length ? <><Pencil aria-hidden />غيّر بطاقاتك</> : <><Plus aria-hidden />أضف بطاقاتك</>}</button>
              </div>
              {heldRows.length === 0
                ? <p className="v4-wallet-none" data-testid="v4-cards-held-none">ما أضفت بطاقة بعد.</p>
                : <ul className="v4-wcards">{heldRows.map((h) => <WalletCard key={h.key} row={h} testId={`v4-held-row-${h.key}`} />)}</ul>}
            </section>

            {suggested && wallet && (
              <section className="v4-wallet v4-best v4-on-ink v4-plus" data-testid="v4-cards-wallet" aria-labelledby="v4-best-title">
                <div className="v4-wallet-top">
                  <div>
                    <h2 id="v4-best-title" className="v4-h3">المحفظة المقترحة {yours}</h2>
                    <p className="v4-wallet-line">ترجع ≈ <b className="v4-num v4-gain">{num(suggested.net)}</b> ر.س بالسنة بعد الرسوم{suggested.gap != null && suggested.gap > 0 && <>، يعني <span className="v4-num">+{num(suggested.gap)}</span> عن محفظتك</>}.</p>
                  </div>
                  <Link href={V4_START} className="v4-btn v4-btn--inverse" data-testid="v4-cards-link-design">صمّم محفظتي</Link>
                </div>
                <ul className="v4-wcards">{planRows.map((r) => <WalletCard key={r.key} row={r} testId={`v4-wallet-row-${r.key}`} />)}</ul>
                {planIdle.map((c) => (
                  <p className="v4-small" key={c.cardId} data-testid={`v4-wallet-idle-${c.cardId}`}>{name(c.cardId)}: ما لها دور في هذي المحفظة، وما تكلّفك شي.</p>
                ))}
                {suggested.costly.map((c) => (
                  <p className="v4-small v4-best-costly" key={c.cardId} data-testid={`v4-wallet-costly-${c.cardId}`}>
                    {(heldNetNow.get(c.cardId) ?? -1) < 0
                      ? <>{name(c.cardId)} تكلّفك <span className="v4-num">{num(c.costs)}</span> ر.س بالسنة أكثر مما ترجع على صرفك: نقترح تشيلها.</>
                      : <>{name(c.cardId)} ما يبقى لها دور مع هذي المحفظة، وتكلّفك <span className="v4-num">{num(c.costs)}</span> ر.س بالسنة: نقترح تشيلها.</>}
                  </p>
                ))}
              </section>
            )}
          </div>

          <div className="v4-toolbar">
            <div className="v4-seg" role="group" aria-label="نوع البطاقة">
              {TABS.map((t) => <button key={t.key} type="button" aria-pressed={tab === t.key} onClick={() => setTab(t.key)} data-testid={`v4-cards-tab-${t.key}`}>{t.label}</button>)}
            </div>
            <div className="v4-toolbar-acts">
              <button type="button" className="v4-btn v4-btn--second" onClick={() => setOrder(order === "net" ? "fee" : "net")} data-testid="v4-cards-button-order"><ArrowUpDown aria-hidden /><span><span className="v4-only-desk">الترتيب: </span>{ORDER_AR[order]}</span></button>
              <a href="#v4-compare" className="v4-btn" data-testid="v4-cards-link-compare"><span>قارن المحدد (<span className="v4-num">{compared.length}</span>)</span></a>
            </div>
          </div>

          <section className="v4-mod v4-ranked" data-testid="v4-cards-ranked" aria-label={asked ? "البطاقات مرتّبة على صرفك" : "البطاقات مرتّبة على صرف نموذجي"}>
            <div className="v4-rank v4-rank-head v4-label" aria-hidden><span>#</span><span>البطاقة</span><span>أفضل الفئات</span><span>الرسوم السنوية</span><span>العائد السنوي</span><span>قارن</span></div>
            {rankFailed ? (
              <p className="v4-rank-note" data-testid="v4-cards-ranked-failed">ما قدرنا نرتّب البطاقات الحين.</p>
            ) : !ranking ? (
              <div className="v4-wait" aria-busy="true"><i /><i /><i /></div>
            ) : rows.length === 0 ? (
              <p className="v4-rank-note" data-testid="v4-cards-ranked-none">ما فيه بطاقة من هذا النوع بين أعلى عشر بطاقات عائداً على صرفك.</p>
            ) : (
              <ul>
                {rows.map((r) => {
                  const kind = kindAr(r.card);
                  const bank = r.card.bank?.shortNameAr || r.card.bank?.nameAr;
                  return (
                    <li className="v4-rank" key={r.card.id} data-testid={`v4-rank-row-${r.card.id}`}>
                      <span className="v4-rank-n v4-num">{r.rank}</span>
                      <span className="v4-rank-card">
                        <CardPic card={r.card} />
                        <span className="v4-rank-name">
                          <span><b>{r.card.nameAr}</b>{r.rank === 1 && <span className="v4-tag v4-tag--gain">الأنسب {yours}</span>}{heldIds.has(r.card.id) && <span className="v4-tag">بطاقتك الحالية</span>}</span>
                          <span className="v4-small">{[bank, kind].filter(Boolean).join(" · ")}</span>
                        </span>
                      </span>
                      <span className="v4-rank-cats">{ratesAr(r)}</span>
                      <span className="v4-rank-fee"><span className="v4-only-phone">الرسوم: </span>{feeAr(r.annualFee)}</span>
                      <span className="v4-rank-net">
                        <span className="v4-small v4-only-phone">العائد السنوي بعد الرسوم</span>
                        {r.netValue == null
                          ? <b>غير معلن</b>
                          : <b className={r.netValue > 0 ? "v4-gain" : undefined}><span className="v4-num">≈ {r.netValue < 0 ? `−${num(-r.netValue)}` : num(r.netValue)}</span><span className="v4-only-phone"> ر.س</span></b>}
                        <span className="v4-small v4-only-desk">ر.س بعد الرسوم</span>
                      </span>
                      <label className="v4-check">
                        <input type="checkbox" checked={chosen.includes(r.card.id)} onChange={() => toggle(r.card.id)} aria-label={`قارن ${r.card.nameAr}`} data-testid={`v4-rank-check-${r.card.id}`} />
                        <i aria-hidden><Check /></i>
                        <span className="v4-only-phone">قارن</span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            )}
            {!all && listed.length > rows.length && <button type="button" className="v4-rank-more" onClick={() => setAll(true)} data-testid="v4-cards-button-all">عرض الكل (<span className="v4-num">{listed.length}</span>)</button>}
          </section>

          <div className="v4-pair">
            <section className="v4-mod v4-compare" id="v4-compare" data-testid="v4-cards-compare" aria-labelledby="v4-compare-title">
              <h2 id="v4-compare-title" className="v4-h3">مقارنة البطاقات المحددة</h2>
              {compared.length === 0 ? (
                <p className="v4-small" data-testid="v4-cards-compare-none">علّم «قارن» على بطاقة من الجدول.</p>
              ) : (
                <table style={css({ "--n": compared.length })}>
                  <thead><tr><td />{compared.map((r) => <th key={r.card.id} scope="col">{r.card.nameAr}</th>)}</tr></thead>
                  <tbody>
                    <tr><th scope="row">الرسوم السنوية</th>{compared.map((r) => <td key={r.card.id}>{feeAr(r.annualFee, "بدون").replace(" ر.س", "")}</td>)}</tr>
                    {COMPARE_ROWS.map((row) => <tr key={row.key}><th scope="row">{row.label}</th>{compared.map((r) => <td key={r.card.id}>{rateOf(r, row.key)}</td>)}</tr>)}
                    <tr className="v4-compare-sum"><th scope="row">العائد السنوي</th>{compared.map((r) => <td key={r.card.id} className={r.netValue != null && r.netValue > 0 ? "v4-gain" : undefined}>{r.netValue == null ? "غير معلن" : num(r.netValue)}</td>)}</tr>
                  </tbody>
                </table>
              )}
            </section>
          </div>

          <p className="v4-small v4-disclaimer" data-testid="v4-cards-disclaimer">إذا قدّمت من عندنا قد نأخذ عمولة من البنك، وما تغيّر الترتيب ولا الرقم. {reply.disclaimerAr} تحقق من أحدث التفاصيل لدى الجهة المصدرة.</p>
        </>
      )}
    </V4App>
  );
}
