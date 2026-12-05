import { lostOf, useValues, type PurchaseValue } from "@/components/rp/purchase-values";
import { SHOPS_LATER } from "@/lib/features";
import { StatementTrial } from "@/components/rp/statement-trial";
import { useEffect, useMemo, useState } from "react";
import { BellRing, FileUp, CalendarClock, Check, ChevronLeft, ReceiptText, CirclePause, CirclePlay, Plus, Sparkles, Target, CalendarPlus, ChevronDown, Info, Lightbulb, TrendingDown, TrendingUp, Wallet } from "lucide-react";
import { useListCards } from "@workspace/api-client-react";
import { KButton, KChip, KPageHeader, KSheet } from "@/components/kit";
import { categoryIcon } from "@/components/rp/category-icon";
import { trackEvent } from "@/lib/analytics";
import { plainText, readBankSms, type SmsRead } from "@/lib/bank-sms";
import {
  DAILY_CATS,
  DAILY_MAX_AMOUNT,
  analyse,
  budgetOf,
  catLabel,
  filedMonths,
  pastMonths,
  planTxs,
  progressOf,
  categoryOf,
  cycleOf,
  inCycle,
  limitsFromWallet,
  loadDaily,
  merchantKey,
  moneyAr,
  opsAr,
  monthPlan,
  newId,
  paceAr,
  riyadhNow,
  saveDaily,
  spentByCat,
  spentIn,
  type DailyCat,
  type DailyState,
  type DailyTx,
  type FiledMonth,
  type KnownStore,
  type MonthAnalysis,
  type MonthSummary,
} from "@/lib/daily";
import { InvoiceSheet } from "@/components/rp/invoice-sheet";
import { MoneyManager } from "@/components/rp/money-manager";
import { useAuth } from "@/lib/auth";
import { keptInAccount } from "@/lib/guest";
import { boardOf } from "@/lib/money-manager";
import { canSaveOf } from "@/lib/negotiate";
import { StatementSheet } from "@/components/rp/statement-sheet";
import { applyWallet, clearAdded, loadAdded, recurringToItems } from "@/lib/statement-apply";
import { KIND_MAIN, SpendDonut, kindTone, type DonutPart } from "@/components/rp/spend-donut";
import { activeFirst, amountOf, commitIcs, dateAr, daysAr, daysBetween, everyLabel, inactive, loadCommit, matchCommitment, paidByMessage, saveCommit, totals, type CommitState, type Commitment } from "@/lib/commitments";
import { proveBankMessage } from "@/lib/deals-flow";
import { loadAsked, loadChoice } from "@/lib/my-wallet";
import { Tour, TourButton, type TourStep } from "@/components/home/tour";
import { shortCardName } from "@/lib/offer-words";
import { usePageMeta } from "@/lib/page-meta";
import { SUBS, WALLET } from "@/lib/site-tabs";
import "@/components/rp/daily.css";

/**
 * «صرفي اليومي» (26 Nov 2026, the owner's brief; lib/daily.ts has its rules). From the top: what is left this month
 * and a day; how the spending runs against the plan; «أضف عملية»; the latest purchases; each kind against its limit;
 * the month's «الريال الضائع». Everything he enters stays in this browser, and the page says so.
 */

interface CardOption {
  id: number;
  name: string;
}

/** A purchase while he is still entering or confirming it. */
interface Draft {
  id: string;
  amount: string;
  refund: boolean;
  merchant: string;
  cat: DailyCat | null;
  /** He picked the kind himself, so the store's name no longer changes it. */
  catPicked: boolean;
  /** One of his cards, 0 for «غيرها», null while he has not said. */
  cardId: number | null;
  at: string;
  src: DailyTx["src"];
  key?: string;
  /** Paid from his account (a statement's purchase): kept while no card of his is chosen for it. */
  debit?: boolean;
  last4?: string | null;
  foreign?: SmsRead["foreign"];
  /**
   * The message is a payment of one of his commitments («التزاماتي»: the same store, and an amount within a tenth):
   * it is marked paid there and is not a purchase here, unless he says it is an ordinary purchase.
   */
  commit?: { id: string; name: string } | null;
}

const toAmount = (text: string): number | null => {
  const n = Number(plainText(text).replace(/,/g, "").trim());
  return Number.isFinite(n) && n > 0 && n <= DAILY_MAX_AMOUNT ? Math.round(n * 100) / 100 : null;
};

const dayAr = (at: string, today: string): string => {
  const day = at.slice(0, 10);
  if (day === today) return `اليوم ${at.slice(11)}`;
  const [, m, d] = day.split("-");
  return `${Number(d)}/${Number(m)}`;
};

/** «شهرين», «3 شهور». */
const lastMonthsAr = (n: number): string => (n === 2 ? "شهرين" : `${n} شهور`);

const byLatest = (a: DailyTx, b: DailyTx): number => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0);

/**
 * Paid from his account in another country's money: his bank takes a fee for it that is not in our data, so the
 * engine gives no lost riyal for it (api-server/src/lib/purchase-value.ts), and the page says why in one line.
 */
const abroadByAccount = (t: DailyTx): boolean => t.debit === true && t.cat === "international" && t.amount > 0;
const ABROAD_LINE = "اللي دفعته بمدى برا السعودية ما له رقم: رسوم بنكك على تحويل العملة ما نعرفها.";

/** A statement's purchase whose card he has not said: nothing can be said of a lost riyal on it yet. */
const unsaid = (t: DailyTx): boolean => t.src === "statement" && t.amount > 0 && t.cardId == null && !t.debit;

/**
 * Which card a statement's purchases were paid with, asked once for all of them (30 Nov 2026). A statement read as the
 * first step of «بطاقاتي» comes before his cards are known, and one read with several cards in his wallet may have
 * been left unsaid: without the card there is no lost riyal to show on any of them. His account's own card (mada)
 * returns nothing, and is one of the answers.
 */
function UnsaidBar({ count, cards, onAssign, testId }: { count: number; cards: CardOption[]; onAssign: (pick: "debit" | number) => void; testId: string }) {
  const [pick, setPick] = useState("");
  if (count === 0 || cards.length === 0) return null;
  return (
    <div className="dy-unsaid" data-testid={testId}>
      <p>{opsAr(count)} من كشفك ما نعرف بأي بطاقة دفعتها.</p>
      <label>
        <span>دفعتها بـ</span>
        <select value={pick} onChange={(e) => setPick(e.target.value)} data-testid={`select-${testId}`}>
          <option value="" disabled>
            اختر البطاقة
          </option>
          <option value="debit">مدى أو من الحساب</option>
          {cards.map((c) => (
            <option key={c.id} value={String(c.id)}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      <KButton block variant="secondary" disabled={pick === ""} onClick={() => onAssign(pick === "debit" ? "debit" : Number(pick))} testId={`button-${testId}`}>
        احسب الضائع فيها
      </KButton>
    </div>
  );
}

/** One purchase in a list: the store, its kind, card and day, the amount, and the lost riyal or the tick. */
function TxRow({ t, v, cardName, today, onOpen }: { t: DailyTx; v: PurchaseValue | undefined; cardName: (id: number | null) => string | null; today: string; onOpen: (t: DailyTx) => void }) {
  const Icon = categoryIcon(t.cat);
  const better = v && v.lostSar != null && v.lostSar > 0 && v.best ? cardName(v.best.cardId) : null;
  return (
    <li>
      <button type="button" className="dy-tx" onClick={() => onOpen(t)} data-testid={`daily-tx-${t.id}`} aria-label={`عدّل عملية ${t.merchant || catLabel(t.cat)}`}>
        <span className="dy-tx-icon">{Icon ? <Icon aria-hidden /> : null}</span>
        <span className="dy-tx-words">
          <b>{t.merchant || catLabel(t.cat)}</b>
          <span>{[catLabel(t.cat), t.debit ? "مدى" : cardName(t.cardId), dayAr(t.at, today)].filter(Boolean).join("، ")}</span>
        </span>
        <span className="dy-tx-end">
          <b className={t.amount < 0 ? "is-back" : undefined}>
            {t.amount < 0 ? "مرتجع " : ""}
            {moneyAr(t.amount)} ريال
          </b>
          {v && v.lostSar === 0 ? (
            <span className="dy-tick" data-testid="daily-tx-best">
              <Check aria-hidden />
              <span className="sr-only">{t.debit ? "ولا بطاقة عندك كانت ترجّع عليها" : "دفعت بأفضل بطاقة عندك"}</span>
            </span>
          ) : null}
        </span>
        {better && v?.lostSar != null ? (
          <span className="dy-tx-lost" data-testid="daily-tx-lost">
            لو دفعت بـ{better} كان رجع لك {v.best?.approx ? "≈ " : ""}
            {moneyAr(v.lostSar)} ريال زيادة
          </span>
        ) : null}
      </button>
    </li>
  );
}

/**
 * A kind's colour, the same on the ring and in the list. Six colours for eight kinds: the three small ones share the
 * sixth. The set passed the palette check on white (lib note in components/rp/spend-donut.tsx).
 */
const MAIN_CATS: DailyCat[] = [...KIND_MAIN];
const toneOf = (key: DailyCat): string => kindTone(key);

/** The walk through the board on «صرفي» (components/home/tour.tsx). */
const DAILY_TOUR: TourStep[] = [
  // 2 Dec 2026: the page is three boxes. The walk says so first, then stops at what the open box holds (a stop
  // whose part is not on the page is skipped, components/home/tour.tsx).
  { target: '[data-testid="daily-tabs"]', title: "صرفي في ثلاث مربعات", text: "مديري المالي يرتّب لك صرفك من كشفك. ميزانيتي تتابع فيها شهرك. ودفعاتي فيها مواعيد اللي يتكرر عليك." },
  { target: '[data-testid="manager-empty"]', title: "ابدأ بكشف حسابك", text: "ارفعه مرة وحدة، ويترتّب لك كل شي هنا. ما نسألك عن شي." },
  { target: '[data-testid="manager-spent"]', title: "كم صرفت", text: "مجموع صرفك في الشهر، وهل هو أكثر أو أقل من الشهر اللي قبله." },
  { target: '[data-testid="manager-notes"]', title: "ملاحظات مديرك", text: "اللي يستاهل تنتبه له: مبلغ انخصم مرتين، مبلغ زاد عليك، أو شهر صرفت فيه أكثر من اللي قبله." },
  { target: '[data-testid="daily-left"]', title: "كم باقي لك", text: "الرقم الكبير هو اللي باقي لك تصرفه هالشهر، وتحته كم تقدر تصرف باليوم." },
  { target: '[data-testid="spend-donut"]', title: "وين راح صرفك", text: "كل لون بند من بنود صرفك. اضغط اللون أو اسمه وشوف كم صرفت فيه." },
  { target: '[data-testid="button-daily-add"]', title: "أضف عملية", text: "سجّل أي شي دفعته: المبلغ والمتجر، ونحط له البند لحاله." },
  { target: '[data-testid="button-daily-statement"]', title: "ارفع كشف حسابك (تجريبي)", text: "بدل ما تسجّل كل عملية بيدك: نقرأ الكشف على جهازك، ونعبّي عنك بنود صرفك والتزاماتك المتكررة." },
  { target: '[data-testid="daily-tiles"]', title: "ملخصك بنظرة", text: "كم تقدر تصرف اليوم، وأقرب دفعة جاية، ومقارنتك بالشهر اللي فات." },
  { target: '[data-testid="daily-cats"]', title: "بنودك وحدودها", text: "لكل بند حد حطّيته. الشريط يمتلي كل ما صرفت، ولو تجاوزت نقول لك بكم." },
  { target: '[data-testid="daily-commitments"]', title: "مواعيد الاشتراكات", text: "الدفعات الجاية عليك. افتح الشهر كامل، وأضف أي موعد لتقويم جوالك." },
];

/**
 * The three boxes of «صرفي» (2 Dec 2026, the owner: «نخلي فوق زي 3 مربعات بحيث إنها مقسمة كفكرة صرفي، مثلا صرفي،
 * ميزانية»). One is open at a time, so the page is one screen of one idea instead of a long roll:
 *  - «مديري المالي»: the board that reads what he holds and asks him nothing (components/rp/money-manager.tsx);
 *  - «ميزانيتي»: the month's plan as it was, from «باقي لك» to «شهورك». A budget is asked for here only;
 *  - «دفعاتي»: what he pays again and again, with its dates.
 */
type DailyTab = "manager" | "plan" | "bills";
const TABS: { key: DailyTab; label: string; Icon: typeof Wallet }[] = [
  { key: "manager", label: "مديري المالي", Icon: Sparkles },
  { key: "plan", label: "ميزانيتي", Icon: Wallet },
  { key: "bills", label: "دفعاتي", Icon: CalendarClock },
];
const TAB_KEY = "rp-daily-tab";
const isTab = (v: unknown): v is DailyTab => v === "manager" || v === "plan" || v === "bills";
/**
 * The box the page opens on: the one he opened last. On a first visit, his board when «صرفي» holds a purchase; his
 * budget when he has one and no purchase yet; and with neither, the board, which asks for nothing.
 */
function firstTab(): DailyTab {
  try {
    const kept = window.localStorage.getItem(TAB_KEY);
    if (isTab(kept)) return kept;
  } catch {
    // The default below.
  }
  const daily = loadDaily();
  if (daily.txs.length > 0) return "manager";
  const wallet = loadChoice();
  return daily.set || (loadAsked() && (wallet.ids.length > 0 || Object.keys(wallet.amounts).length > 0)) ? "plan" : "manager";
}
const keepTab = (tab: DailyTab): void => {
  try {
    window.localStorage.setItem(TAB_KEY, tab);
  } catch {
    // It opens on the default next time.
  }
};

/**
 * 6 Dec 2026 (Renad: «انقل الوظائف للصفحات الجديدة»): what a new page asks of this one. The new page draws the board
 * itself; adding a purchase, the budget, a purchase's own sheet, the invoice and the statement open over it from here,
 * and it hears of every change.
 */
export interface DailyHost {
  onChange: () => void;
  api: { current: DailyActions | null };
}
export interface DailyActions {
  add: () => void;
  budget: () => void;
  edit: (t: DailyTx) => void;
  invoice: () => void;
  statement: () => void;
}

export default function DailyPage({ host }: { host?: DailyHost }) {
  usePageMeta({ title: "صرفي اليومي", description: "كم باقي لك تصرف هذا الشهر، وهل دفعت بأفضل بطاقة عندك." });
  const [state, setState] = useState<DailyState>(loadDaily);
  const [kept, setKept] = useState(true);
  const { isSignedIn: signedIn } = useAuth();
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<DailyTx | null>(null);
  const [budgeting, setBudgeting] = useState(false);
  const [all, setAll] = useState(false);
  const [stores, setStores] = useState<KnownStore[]>([]);
  const [reviewing, setReviewing] = useState<MonthSummary | null>(null);
  const [analysing, setAnalysing] = useState<FiledMonth | null>(null);
  const [invoicing, setInvoicing] = useState(false);
  const [statement, setStatement] = useState(false);
  // The purchases his statement just added: shown at once, each with its lost riyal, whatever months they fall in.
  const [added, setAdded] = useState<DailyTx[] | null>(null);
  // And the ones a statement added while he was on another page («بطاقاتي», «التزاماتي»): said once, at the top.
  const [fresh, setFresh] = useState<string[]>(loadAdded);
  const [allMonths, setAllMonths] = useState(false);
  const [tab, setTab] = useState<DailyTab>(firstTab);
  // The month on the board, by its first day; null: the latest that holds purchases.
  const [boardStart, setBoardStart] = useState<string | null>(null);
  const pickTab = (next: DailyTab) => {
    setTab(next);
    keepTab(next);
    trackEvent("daily_tab", { tab: next });
  };
  const wallet = useMemo(loadChoice, []);
  const { data: catalog = [] } = useListCards({ limit: 250 });

  const cards: CardOption[] = useMemo(
    () => wallet.ids.map((id) => catalog.find((c) => c.id === id)).flatMap((c) => (c ? [{ id: c.id, name: shortCardName(c.nameAr, c.bank?.slug) }] : [])),
    [wallet.ids, catalog],
  );
  const cardName = (id: number | null): string | null => (id ? (cards.find((c) => c.id === id)?.name ?? null) : null);

  // Every save also notes this month's budget, so the month can be read against it once it has ended.
  const update = (raw: DailyState) => {
    const next = raw.set ? { ...raw, budgets: { ...raw.budgets, [cycleOf(riyadhNow().slice(0, 10), raw.startDay).start]: budgetOf(raw.limits) } } : raw;
    setState(next);
    setKept(saveDaily(next));
    host?.onChange();
  };

  // The library's stores, for reading a store's kind from its name. Without them the names we know still answer.
  useEffect(() => {
    let alive = true;
    fetch("/api/stores")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: { stores?: KnownStore[] }) => alive && setStores(Array.isArray(d.stores) ? d.stores : []))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  const today = riyadhNow().slice(0, 10);
  const cycle = useMemo(() => cycleOf(today, state.startDay), [today, state.startDay]);
  // 30 Nov 2026 (the owner: the month a statement adds is filed under «شهورك» with its analysis, «مفصول عن الخطة حقت
  // الشهر حقه»): the plan counts what he recorded himself, and that only (lib/daily.ts, planTxs).
  const mine = useMemo(() => planTxs(state.txs), [state.txs]);
  const month = useMemo(() => mine.filter((t) => inCycle(t, cycle)).sort(byLatest), [mine, cycle]);
  const budget = budgetOf(state.limits);
  const plan = monthPlan(budget, spentIn(mine, cycle), cycle.days, cycle.dayNo);
  const byCat = spentByCat(mine, cycle);

  const values = useValues(month, wallet.ids, state.startDay);
  const { total: lostTotal, valued } = lostOf(month, values);
  const freshOps = useMemo(() => (fresh.length === 0 ? [] : state.txs.filter((t) => fresh.includes(t.id))), [fresh, state.txs]);
  const unsaidAll = useMemo(() => state.txs.filter(unsaid), [state.txs]);
  // One answer for the purchases given: that card, or his account's own.
  const assign = (ids: Set<string>, pick: "debit" | number) => {
    update({ ...state, txs: state.txs.map((t) => (ids.has(t.id) && unsaid(t) ? (pick === "debit" ? { ...t, debit: true } : { ...t, cardId: pick }) : t)) });
    trackEvent("statement_card", {});
  };

  // A month he opens the page in has its budget noted, even when he saves nothing in it.
  useEffect(() => {
    if (state.set && budget > 0 && state.budgets[cycle.start] !== budget) update(state);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.set, cycle.start, budget]);

  // 26 Nov 2026 (the owner: one path): he answered «محفظتي»'s questions, so «صرفي» opens on those numbers as his
  // budget instead of asking again. «عدّل الميزانية» still changes them here.
  const answered = useMemo(() => loadAsked() && (wallet.ids.length > 0 || Object.keys(wallet.amounts).length > 0), [wallet]);
  useEffect(() => {
    if (state.set || !answered) return;
    const limits = limitsFromWallet(wallet, true);
    if (budgetOf(limits) > 0) {
      update({ ...state, set: true, limits });
      trackEvent("daily_setup", { from: "wallet" });
    }
    // Once, when the page opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // His commitments, kept by «التزاماتي» and followed here: what they take a month, each one's date (he sets it
  // here, it is optional there), a reminder in his own calendar, and pausing or resuming one.
  const [commits, setCommits] = useState<CommitState>(loadCommit);
  const changeCommit = (id: string, fn: (c: Commitment) => Commitment) => {
    const next = { ...commits, items: commits.items.map((c) => (c.id === id ? fn(c) : c)) };
    setCommits(next);
    saveCommit(next);
  };
  const dueRows = useMemo(() => [...activeFirst(commits.items)].sort((a, b) => (a.next ?? "9999").localeCompare(b.next ?? "9999")), [commits.items]);
  const pausedRows = useMemo(() => inactive(commits.items).filter((c) => c.status === "paused"), [commits.items]);
  const commitMonth = totals(commits.items).month;
  const remind = (c: Commitment) => {
    const ics = commitIcs(c, today);
    if (!ics) return;
    const url = URL.createObjectURL(new Blob([ics], { type: "text/calendar;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `riyalplus-${c.id}.ics`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 2000);
    trackEvent("commit_calendar", { from: "daily" });
  };

  // The ring: what he spent this month by kind, or his budget by kind until he has entered a purchase. Six parts at
  // most: the three small kinds (travel, abroad, other) are one part, and share its colour in the list below.
  const donut = useMemo(() => {
    const spent = plan.spent > 0;
    const of = (key: DailyCat) => Math.max(0, spent ? byCat[key] : state.limits[key]);
    const parts: DonutPart[] = [
      ...MAIN_CATS.map((key) => ({ key, label: catLabel(key), value: of(key), color: toneOf(key), Icon: categoryIcon(key) })),
      { key: "rest", label: "سفر وأخرى", value: of("travel") + of("international") + of("other"), color: toneOf("other"), Icon: Wallet },
    ].filter((p) => p.value > 0);
    return { spent, parts };
    // `byCat` is a new object each render; the purchases and the limits are what matter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan.spent, state.txs, state.limits, cycle.start]);
  // The kind furthest past its limit, for the one sentence of advice.
  const worst = DAILY_CATS.map(({ key }) => ({ key, by: byCat[key] - state.limits[key] }))
    .filter((x) => state.limits[x.key] > 0 && x.by > 0)
    .sort((a, b) => b.by - a.by)[0];
  const nearest = dueRows.filter((c) => c.next).map((c) => ({ c, left: daysBetween(today, c.next as string) }))[0] ?? null;
  const [limitHelp, setLimitHelp] = useState(false);
  const [dueOpen, setDueOpen] = useState(false);
  // Every dated commitment in one calendar file.
  const remindAll = () => {
    const events = dueRows.flatMap((c) => {
      const ics = commitIcs(c, today);
      const m = ics ? /BEGIN:VEVENT[\s\S]*END:VEVENT/.exec(ics) : null;
      return m ? [m[0]] : [];
    });
    if (events.length === 0) return;
    const text = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Riyal+//Commitments//AR", "CALSCALE:GREGORIAN", ...events, "END:VCALENDAR"].join("\r\n");
    const url = URL.createObjectURL(new Blob([text], { type: "text/calendar;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "riyalplus-commitments.ics";
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 2000);
    trackEvent("commit_calendar", { from: "daily", all: events.length });
  };

  const months = useMemo(() => pastMonths({ ...state, txs: mine }, today), [state, mine, today]);
  const progress = useMemo(() => progressOf({ ...state, txs: mine }, today), [state, mine, today]);
  // The months a statement filed (today's among them when it holds some), and with them the months of the plan that
  // ended: one list, the latest first. A month a statement filed is shown as its analysis.
  const filed = useMemo(() => filedMonths(state, today), [state, today]);
  const monthRows = useMemo(() => {
    const by = new Map<string, { start: string; plan?: MonthSummary; filed?: FiledMonth }>();
    for (const m of months) by.set(m.cycle.start, { start: m.cycle.start, plan: m });
    for (const f of filed) by.set(f.cycle.start, { ...(by.get(f.cycle.start) ?? { start: f.cycle.start }), filed: f });
    return [...by.values()].sort((a, b) => (a.start < b.start ? 1 : -1));
  }, [months, filed]);

  // «مديري المالي»: everything «صرفي» holds, whoever recorded it, and what «التزاماتي» follows. Nothing is asked for it.
  const board = useMemo(() => boardOf({ txs: state.txs, startDay: state.startDay, today, commitments: commits.items }, boardStart), [state.txs, state.startDay, today, commits.items, boardStart]);
  const canSave = useMemo(() => canSaveOf(commits.items, today), [commits.items, today]);
  const detailStarts = useMemo(() => new Set(monthRows.map((r) => r.start)), [monthRows]);
  const openDetails = (start: string) => {
    const row = monthRows.find((r) => r.start === start);
    if (row?.filed) setAnalysing(row.filed);
    else if (row?.plan) setReviewing(row.plan);
  };

  const saveDrafts = (drafts: Draft[]) => {
    const next: DailyState = { ...state, txs: [...state.txs], merchantCats: { ...state.merchantCats }, last4: { ...state.last4 } };
    for (const d of drafts) {
      const amount = toAmount(d.amount);
      if (amount == null || d.cat == null) continue;
      const tx: DailyTx = { id: d.id, amount: d.refund ? -amount : amount, merchant: d.merchant.trim().slice(0, 60), at: d.at, cat: d.cat, cardId: d.cardId ? d.cardId : null, ...(d.debit && !d.cardId ? { debit: true } : {}), src: d.src, ...(d.key ? { key: d.key } : {}) };
      const at = next.txs.findIndex((t) => t.id === tx.id);
      if (at >= 0) next.txs[at] = tx;
      else next.txs.push(tx);
      // What he said once is remembered: this store's kind, and which card these four digits are.
      const key = merchantKey(tx.merchant);
      if (key && categoryOf(tx.merchant, {}, stores) !== tx.cat) next.merchantCats[key] = tx.cat;
      else if (key) delete next.merchantCats[key];
      if (d.last4 && d.cardId != null) next.last4[d.last4] = d.cardId;
      // «عروضي» (a trial): a bank message from one of its partner shops is proof of the purchase too, counted once.
      if (d.src === "paste" && !d.refund && at < 0) proveBankMessage(tx.merchant, amount, tx.at);
    }
    update(next);
    trackEvent("daily_saved", { count: drafts.length, source: drafts[0]?.src ?? "manual" });
  };

  const over = plan.left < 0;
  // What each box says under its name: its own answer, in a few words.
  const tabLine: Record<DailyTab, string> = {
    // The month the board opens on, by its name: on the 2nd of a month «صرفت» alone would read as this month.
    manager: board.opening ? `${board.opening.calendar ? board.opening.short : "صرفت"} ${moneyAr(Math.round(board.opening.total))}` : "ارفع كشفك",
    plan: !state.set ? "حط ميزانيتك" : over ? `زايد ${moneyAr(Math.floor(Math.abs(plan.left)))}` : `باقي ${moneyAr(Math.floor(plan.left))}`,
    bills: dueRows.length > 0 ? `${moneyAr(Math.round(commitMonth))} بالشهر` : "أضف دفعاتك",
  };
  // The arrows move between the boxes (the page reads from the right, so the right arrow goes back), Home and End to the ends.
  const tabKey = (e: React.KeyboardEvent, key: DailyTab) => {
    const at = TABS.findIndex((t) => t.key === key);
    const to = e.key === "ArrowLeft" ? at + 1 : e.key === "ArrowRight" ? at - 1 : e.key === "Home" ? 0 : e.key === "End" ? TABS.length - 1 : -1;
    const next = TABS[to];
    if (!next || next.key === key) return;
    e.preventDefault();
    pickTab(next.key);
    window.requestAnimationFrame(() => document.getElementById(`dy-tab-${next.key}`)?.focus());
  };
  const spentPct = budget > 0 ? Math.min(100, Math.max(0, (plan.spent / budget) * 100)) : 0;
  const dayPct = Math.min(100, (cycle.dayNo / cycle.days) * 100);

  const sheets = (
    <>
      <FiledSheet
        month={analysing}
        txs={state.txs}
        ids={wallet.ids}
        cards={cards}
        onAssign={assign}
        startDay={state.startDay}
        budget={analysing ? (state.budgets[analysing.cycle.start] ?? budget) : budget}
        cardName={cardName}
        today={today}
        onClose={() => setAnalysing(null)}
        onOpen={(t) => {
          setAnalysing(null);
          setEditing(t);
        }}
      />
      <MonthSheet
        month={reviewing}
        txs={mine}
        ids={wallet.ids}
        startDay={state.startDay}
        cardName={cardName}
        today={today}
        onClose={() => setReviewing(null)}
        onOpen={(t) => {
          setReviewing(null);
          setEditing(t);
        }}
      />
      <AddedSheet
        ops={added}
        txs={state.txs}
        ids={wallet.ids}
        cards={cards}
        onAssign={assign}
        startDay={state.startDay}
        cardName={cardName}
        today={today}
        onClose={() => {
          // He has read what was added: the board that lays it out is what he sees next, on its latest month.
          setAdded(null);
          setBoardStart(null);
          if (tab !== "manager") {
            pickTab("manager");
            window.scrollTo({ top: 0 });
            // After the sheet has handed focus back to a button that is no longer on the page.
            window.setTimeout(() => document.getElementById("dy-tab-manager")?.focus({ preventScroll: true }), 80);
          }
        }}
        onOpen={(t) => {
          setAdded(null);
          setEditing(t);
        }}
      />
      <AddSheet open={adding} onOpenChange={setAdding} state={state} stores={stores} cards={cards} onSave={saveDrafts} onInvoice={() => (setAdding(false), setInvoicing(true))} />
      {/* An invoice proved here is written by lib/deals-flow.ts: the list is read again from what is kept. */}
      <StatementSheet
        open={statement}
        onOpenChange={setStatement}
        answered={state.merchantCats}
        stores={stores}
        onBudget={(limits) => update({ ...state, set: true, limits })}
        onWallet={applyWallet}
        lead="ops"
        onOps={(ops) => {
          // Kept as any purchase of his is: amount, shop, day, kind and card (lib/statement-ops.ts). Then shown at once.
          update({ ...loadDaily(), txs: [...loadDaily().txs, ...ops] });
          setStatement(false);
          setAdded(ops);
          trackEvent("statement_ops", {});
        }}
        onCommitments={(list) => {
          // The name kept is the company's as people know it; a transfer's own text is never kept (lib/statement-commitments.ts).
          const next = { ...commits, items: [...commits.items, ...recurringToItems(list, commits.items, today)] };
          setCommits(next);
          saveCommit(next);
          host?.onChange();
        }}
      />
      <InvoiceSheet open={invoicing} onOpenChange={setInvoicing} cards={cards} hasWallet={wallet.ids.length > 0} onDone={() => (setState(loadDaily()), host?.onChange())} />
      <EditSheet
        tx={editing}
        onClose={() => setEditing(null)}
        stores={stores}
        state={state}
        cards={cards}
        onSave={(d) => saveDrafts([d])}
        onDelete={(id) => {
          update({ ...state, txs: state.txs.filter((t) => t.id !== id) });
          trackEvent("daily_deleted");
        }}
      />
      <KSheet open={budgeting} onOpenChange={setBudgeting} title="ميزانية الشهر">
        <BudgetForm
          limits={state.limits}
          fromWallet={false}
          startDay={state.startDay}
          action="احفظ"
          onSave={(limits, startDay) => {
            update({ ...state, set: state.set || !!host, limits, startDay });
            setBudgeting(false);
          }}
        />
      </KSheet>
    </>
  );
  if (host) {
    host.api.current = { add: () => setAdding(true), budget: () => setBudgeting(true), edit: setEditing, invoice: () => setInvoicing(true), statement: () => setStatement(true) };
    return <div className="k dy" dir="rtl" data-testid="daily-host">{sheets}</div>;
  }

  return (
    <div className="k k-page dy" dir="rtl" data-testid={state.set ? "daily-page" : "daily-setup"}>
      <KPageHeader title="صرفي اليومي" />

      {/* 30 Nov 2026: what his statement added from another page, said first: it is what he came to see. */}
      {freshOps.length > 0 ? (
        <button
          type="button"
          className="dy-fresh"
          onClick={() => {
            setAdded(freshOps);
            setFresh([]);
            clearAdded();
          }}
          data-testid="button-daily-fresh"
        >
          <ReceiptText aria-hidden />
          <span>
            <b>كشفك أضاف {opsAr(freshOps.length)}</b>
            <small>شوف كل عملية، وكم ضاع عليك فيها.</small>
          </span>
          <ChevronLeft aria-hidden />
        </button>
      ) : null}

      {/* 2 Dec 2026 (the owner): three boxes, one open at a time. Each says its own answer in a few words. */}
      <div className="dy-tabs" role="tablist" aria-label="أقسام صرفي" data-testid="daily-tabs">
        {TABS.map(({ key, label, Icon }) => (
          <button key={key} type="button" role="tab" id={`dy-tab-${key}`} aria-selected={tab === key} aria-controls="dy-panel" tabIndex={tab === key ? 0 : -1} className="dy-tab" onClick={() => pickTab(key)} onKeyDown={(e) => tabKey(e, key)} data-testid={`tab-daily-${key}`}>
            <span className="dy-tab-icon" aria-hidden>
              <Icon />
            </span>
            <b>{label}</b>
            <small>{tabLine[key]}</small>
          </button>
        ))}
      </div>

      <div className="dy-panel" role="tabpanel" id="dy-panel" aria-labelledby={`dy-tab-${tab}`} data-testid={`daily-panel-${tab}`}>
        {tab === "manager" ? (
          <MoneyManager
            board={board}
            startDay={state.startDay}
            walletIds={wallet.ids}
            cardName={cardName}
            canSave={canSave}
            details={detailStarts}
            onMonth={(start) => {
              setBoardStart(start);
              trackEvent("daily_manager_month", {});
            }}
            onStatement={() => setStatement(true)}
            onPlan={() => pickTab("plan")}
            onBills={() => pickTab("bills")}
            onDetails={openDetails}
          />
        ) : tab === "bills" ? (
          <>
            {canSave >= 1 ? (
              <a className="dy-fresh" href={SUBS} data-testid="link-bills-save">
                <Sparkles aria-hidden />
                <span>
                  <b>تقدر توفّر لغاية {moneyAr(canSave)} ريال بالسنة</b>
                  <small>من التزاماتك نفسها. شوف كيف في «التزاماتي».</small>
                </span>
                <ChevronLeft aria-hidden />
              </a>
            ) : null}
      {/* 27 Nov 2026 (the owner): «مواعيد الاشتراكات». The nearest three; the arrow opens the month, where each goes into
          his phone's calendar, alone or all at once. A date is set here (it is optional in «التزاماتي»). */}
      <section className="dy-card" aria-labelledby="dy-due" data-testid="daily-commitments">
        <div className="dy-card-head">
          <span className="dy-card-icon" aria-hidden>
            <CalendarClock />
          </span>
          <div>
            <h2 id="dy-due">مواعيد الاشتراكات</h2>
            <p>{dueRows.length === 0 ? "اللي يتكرر عليك دفعه، بمواعيده." : `تطلع منك ${moneyAr(Math.round(commitMonth))} ريال بالشهر.`}</p>
          </div>
          {dueRows.length > 0 ? (
            <button type="button" className={`dy-info${dueOpen ? " is-open" : ""}`} onClick={() => setDueOpen((v) => !v)} aria-expanded={dueOpen} aria-label={dueOpen ? "اطوِ" : "شوف الشهر كامل"} data-testid="button-daily-due-more">
              <ChevronDown aria-hidden />
            </button>
          ) : null}
        </div>
        {dueRows.length === 0 && pausedRows.length === 0 ? (
          <a className="dy-commit" href={SUBS} data-testid="link-daily-add-commitments">
            <span className="dy-commit-words">
              <b>أضف اشتراكاتك وفواتيرك</b>
              <span>تضيفها مرة وحدة في «التزاماتي»، وتطلع لك هنا بمواعيدها.</span>
            </span>
            <ChevronLeft aria-hidden />
          </a>
        ) : (
          <>
            <p className="dy-due-sum" data-testid="daily-commit-month" hidden>
              {moneyAr(Math.round(commitMonth))}
            </p>
            <ul className="dy-due">
              {(dueOpen ? dueRows : dueRows.slice(0, 3)).map((c) => {
                const left = c.next ? daysBetween(today, c.next) : null;
                return (
                  <li key={c.id} className={left != null && left <= 3 ? "is-soon" : undefined} data-testid={`daily-due-${c.id}`}>
                    <span className="dy-due-main">
                      <b>{c.name}</b>
                      <span>
                        {moneyAr(amountOf(c))} ريال، {everyLabel(c.every)}
                      </span>
                    </span>
                    {c.next ? (
                      <span className="dy-due-when">
                        <b>{daysAr(left!)}</b>
                        <span>{dateAr(c.next)}</span>
                      </span>
                    ) : (
                      <label className="dy-due-set">
                        <span>حدّد موعده</span>
                        <input type="date" min={today} onChange={(e) => /^\d{4}-\d{2}-\d{2}$/.test(e.target.value) && changeCommit(c.id, (x) => ({ ...x, next: e.target.value }))} data-testid={`input-daily-due-${c.id}`} />
                      </label>
                    )}
                    {dueOpen ? (
                      <span className="dy-due-acts">
                        {c.next ? (
                          <button type="button" onClick={() => remind(c)} data-testid={`button-daily-remind-${c.id}`}>
                            <CalendarPlus aria-hidden /> أضف للتقويم
                          </button>
                        ) : null}
                        <button type="button" onClick={() => changeCommit(c.id, (x) => ({ ...x, status: "paused" }))} data-testid={`button-daily-pause-${c.id}`}>
                          <CirclePause aria-hidden /> وقّفه
                        </button>
                      </span>
                    ) : null}
                  </li>
                );
              })}
              {dueOpen
                ? pausedRows.map((c) => (
                    <li key={c.id} className="is-paused" data-testid={`daily-due-${c.id}`}>
                      <span className="dy-due-main">
                        <b>{c.name}</b>
                        <span>موقوف مؤقتاً، {moneyAr(amountOf(c))} ريال</span>
                      </span>
                      <span className="dy-due-acts">
                        <button type="button" onClick={() => changeCommit(c.id, (x) => ({ ...x, status: "active" }))} data-testid={`button-daily-resume-${c.id}`}>
                          <CirclePlay aria-hidden /> كمّله
                        </button>
                      </span>
                    </li>
                  ))
                : null}
            </ul>
            {dueOpen ? (
              <div className="dy-due-foot">
                {dueRows.some((c) => c.next) ? (
                  <button type="button" className="dy-cal-all" onClick={remindAll} data-testid="button-daily-remind-all">
                    <CalendarPlus aria-hidden /> أضف الكل لتقويم جوالك
                  </button>
                ) : null}
                <a className="k k-link" href={SUBS} data-testid="link-daily-commitments">
                  أضف أو عدّل في «التزاماتي»
                </a>
              </div>
            ) : dueRows.length > 3 || pausedRows.length > 0 ? (
              <button type="button" className="k k-link" onClick={() => setDueOpen(true)} data-testid="button-daily-due-all">
                شوف الشهر كامل ({dueRows.length})
              </button>
            ) : null}
          </>
        )}
      </section>
          </>
        ) : !state.set ? (
          <>
            <p className="dy-setup-line">حدّد ميزانية صرفك للشهر، ونقول لك كل يوم كم باقي لك.</p>
            <BudgetForm
              limits={wallet.ids.length > 0 || Object.keys(wallet.amounts).length > 0 ? limitsFromWallet(wallet, true) : state.limits}
              fromWallet={wallet.ids.length > 0 || Object.keys(wallet.amounts).length > 0}
              startDay={state.startDay}
              action="اعتمد الميزانية"
              onSave={(limits, startDay) => {
                update({ ...state, set: true, limits, startDay });
                trackEvent("daily_setup");
              }}
            />
          </>
        ) : (
          <>
      {/* 27 Nov 2026 (the owner's pick of the boards): one dark plate holds the answer and the ring; then the statement
          under «أضف عملية», three small answers, one sentence of advice, and each kind against its limit. */}
      <section className={`dy-plate${over ? " is-over" : ""}`} aria-live="polite" data-testid="daily-left">
        <p className="dy-plate-label">{over ? "تجاوزت ميزانيتك بـ" : "باقي لك هالشهر"}</p>
        <p className="dy-plate-figure">
          <span data-testid="daily-left-figure">{moneyAr(Math.floor(Math.abs(plan.left)))}</span>
          <small>ريال</small>
        </p>
        <p className="dy-plate-sub" data-testid="daily-per-day">
          {over ? `صرفت ${moneyAr(plan.spent)} ريال من ${moneyAr(budget)} ريال.` : `${moneyAr(plan.perDay)} ريال باليوم · باقي ${plan.daysLeft === 1 ? "يوم واحد" : plan.daysLeft === 2 ? "يومين" : `${plan.daysLeft} يوم`}`}
        </p>
        <div className="dy-disc">
          <SpendDonut parts={donut.parts} totalLabel={donut.spent ? "صرفت" : "ميزانيتك"} />
        </div>
        <p className="dy-plate-hint">{donut.spent ? "اضغط أي لون وشوف بنده." : "ما سجّلت صرف هالشهر، فهذي ميزانيتك حسب البند. اضغط أي لون."}</p>
        <button type="button" className="dy-add" onClick={() => setAdding(true)} data-testid="button-daily-add">
          <Plus aria-hidden />
          أضف عملية
        </button>
        {/* A trial: his bank's statement fills the board for him, read in his browser. Right under «أضف عملية». */}
        <StatementTrial line="نقرأه ونعبّي عنك بنودك والتزاماتك." onOpen={() => setStatement(true)} testId="button-daily-statement" />
      </section>

      <ul className="dy-tiles" data-testid="daily-tiles">
        <li>
          <span className="dy-tile-icon" aria-hidden>
            <Wallet />
          </span>
          <small>تقدر تصرف باليوم</small>
          <b>{over ? "0" : moneyAr(plan.perDay)}</b>
          <small>ريال</small>
        </li>
        <li className={nearest && nearest.left <= 3 ? "is-soon" : undefined}>
          <span className="dy-tile-icon" aria-hidden>
            <CalendarClock />
          </span>
          <small>أقرب دفعة</small>
          <b className="dy-tile-name">{nearest ? nearest.c.name : "ما فيه موعد"}</b>
          <small>{nearest ? `${daysAr(nearest.left)} · ${moneyAr(amountOf(nearest.c))} ريال` : "حدّد مواعيدك تحت"}</small>
        </li>
        <li>
          <span className="dy-tile-icon" aria-hidden>
            {progress.sameDay && progress.sameDay.now > progress.sameDay.before ? <TrendingUp /> : <TrendingDown />}
          </span>
          <small>عن الشهر اللي فات</small>
          <b className="dy-tile-name">
            {progress.sameDay ? (progress.sameDay.now <= progress.sameDay.before ? `أقل بـ${moneyAr(Math.round(progress.sameDay.before - progress.sameDay.now))}` : `أكثر بـ${moneyAr(Math.round(progress.sameDay.now - progress.sameDay.before))}`) : "أول شهر لك"}
          </b>
          <small>{progress.sameDay ? "لنفس اليوم من الشهر" : "نقارن لك الشهر الجاي"}</small>
        </li>
      </ul>

      <p className={`dy-tip is-${worst ? "warn" : plan.pace === "ok" ? "ok" : "warn"}`} data-testid="daily-pace">
        <Lightbulb aria-hidden />
        <span>{worst ? `${catLabel(worst.key)} زادت عن حدّها بـ${moneyAr(Math.round(worst.by))} ريال. خفّف فيها باقي الشهر وترجع لخطتك.` : paceAr(plan)}</span>
      </p>

      <section className="dy-card" aria-labelledby="dy-cats" data-testid="daily-cats">
        <div className="dy-card-head">
          <span className="dy-card-icon" aria-hidden>
            <Wallet />
          </span>
          <div>
            <h2 id="dy-cats">بنودي وحدودها</h2>
            <p>الشريط يمتلي كل ما صرفت من البند.</p>
          </div>
          <button type="button" className="dy-info" onClick={() => setLimitHelp((v) => !v)} aria-expanded={limitHelp} aria-label="وش يعني الحد؟" data-testid="button-daily-limit-help">
            <Info aria-hidden />
          </button>
        </div>
        {limitHelp ? <p className="dy-explain" data-testid="daily-limit-help">«الحد» هو المبلغ اللي حطّيته لهالبند بالشهر. إذا امتلى الشريط فمعناه إنك صرفت كل اللي خصّصته له، واللي يزيد ينكتب بالأحمر.</p> : null}
        <ul className="dy-meters">
          {DAILY_CATS.filter(({ key }) => state.limits[key] > 0 || byCat[key] !== 0).map(({ key, label }) => {
            const limit = state.limits[key];
            const spent = byCat[key];
            const past = spent > limit;
            const Icon = categoryIcon(key) ?? Wallet;
            return (
              <li key={key} className={past ? "is-past" : undefined} data-testid={`daily-cat-${key}`}>
                <span className="dy-meter-icon" style={{ background: toneOf(key) }} aria-hidden>
                  <Icon />
                </span>
                <span className="dy-meter-name">{label}</span>
                <span className="dy-meter-amount">
                  <b>{moneyAr(spent)}</b> {past ? <em>زاد {moneyAr(spent - limit)}</em> : <small>من {moneyAr(limit)}</small>}
                </span>
                <div className="dy-meter-bar" aria-hidden>
                  <span style={{ width: `${limit > 0 ? Math.min(100, Math.max(0, (spent / limit) * 100)) : spent > 0 ? 100 : 0}%`, background: toneOf(key) }} />
                </div>
              </li>
            );
          })}
        </ul>
        <div className="dy-card-links">
          <KButton variant="link" onClick={() => setBudgeting(true)} testId="button-daily-budget">
            عدّل الميزانية
          </KButton>
          {month.length > 0 ? (
            <KButton variant="link" onClick={() => setAll((v) => !v)} testId="button-daily-all">
              {all ? "اطوِ عملياتي" : `عملياتي هالشهر (${month.length})`}
            </KButton>
          ) : null}
        </div>
        {/* 27 Nov 2026 (the owner: «آخر العمليات زيادة على الفاضي»): the list is off the board. It opens here, on his
            word, because this is where a purchase is corrected or deleted. */}
        {all && month.length > 0 ? (
          <ul className="dy-list" data-testid="daily-list">
            {month.map((t) => (
              <TxRow key={t.id} t={t} v={values[t.id]} cardName={cardName} today={today} onOpen={setEditing} />
            ))}
          </ul>
        ) : null}
      </section>

      <section className="dy-lost" data-testid="daily-lost">
        <h2 className="dy-lost-title">الريال الضائع هذا الشهر</h2>
        {valued === 0 && wallet.ids.length < 2 ? (
          <p className="k-text-2">
            نحسبه لما يكون عندك بطاقتين أو أكثر في محفظتك.{" "}
            <KButton variant="link" href={WALLET}>
              أضف بطاقاتك
            </KButton>
          </p>
        ) : valued === 0 ? (
          <p className="k-text-2">سجّل عملية واختر البطاقة اللي دفعت فيها، ونقول لك لو فيه بطاقة عندك كانت ترجع أكثر.</p>
        ) : (
          <>
            <p className="dy-lost-figure">
              <b data-testid="daily-lost-figure">{moneyAr(lostTotal)}</b> ريال
            </p>
            <p className="k-text-2">{lostTotal > 0 ? "الفرق بين اللي رجع لك واللي كان يرجع لو دفعت كل عملية بأفضل بطاقة عندك. بدون عروض البنوك." : "كل عملياتك دفعتها بأفضل بطاقة عندك."}</p>
          </>
        )}
      </section>

      {/* 2 Dec 2026: «مديرك المالي» is the first box now, so this says the one thing that is still to come. */}
      <section className="dy-soon" aria-labelledby="dy-soon-t" data-testid="daily-soon">
        <p className="dy-soon-tag">قريباً</p>
        <h2 id="dy-soon-t">هدفك</h2>
        <ul>
          <li>
            <Target aria-hidden />
            <span>
              <b>حط هدف</b> مثل «أوفّر 500 ريال بالشهر»، ونرتّب لك أذكى طريق له من صرفك والتزاماتك.
            </span>
          </li>
        </ul>
      </section>

      <section aria-labelledby="dy-months" data-testid="daily-months">
        <h2 id="dy-months" className="k-section-title">
          شهورك
        </h2>
        {progress.sameDay ? (
          <div className={`dy-progress ${progress.sameDay.now < progress.sameDay.before ? "is-ok" : progress.sameDay.now > progress.sameDay.before ? "is-over" : ""}`} data-testid="daily-progress">
            <p className="dy-progress-verdict">
              <span className="dy-dot" aria-hidden />
              {progress.sameDay.now < progress.sameDay.before
                ? `أقل من الشهر الماضي بـ${moneyAr(progress.sameDay.before - progress.sameDay.now)} ريال`
                : progress.sameDay.now > progress.sameDay.before
                  ? `أكثر من الشهر الماضي بـ${moneyAr(progress.sameDay.now - progress.sameDay.before)} ريال`
                  : "نفس صرف الشهر الماضي"}
            </p>
            <div className="dy-versus" role="img" aria-label={`حتى اليوم ${progress.sameDay.dayNo}: هذا الشهر ${moneyAr(progress.sameDay.now)} ريال، و${progress.sameDay.label} ${moneyAr(progress.sameDay.before)} ريال`}>
              {(
                [
                  ["هذا الشهر", progress.sameDay.now, true],
                  [progress.sameDay.label, progress.sameDay.before, false],
                ] as const
              ).map(([name, amount, mine]) => (
                <p key={name} className={mine ? "is-now" : undefined}>
                  <span>{name}</span>
                  <span className="dy-bar dy-bar--thin">
                    <span className="dy-bar-fill" style={{ width: `${Math.max(progress.sameDay!.now, progress.sameDay!.before) > 0 ? Math.max(0, (amount / Math.max(progress.sameDay!.now, progress.sameDay!.before)) * 100) : 0}%` }} />
                  </span>
                  <b>{moneyAr(amount)} ريال</b>
                </p>
              ))}
            </div>
            <p className="dy-progress-line">المقارنة حتى اليوم {progress.sameDay.dayNo} من كل شهر.</p>
            {progress.ended > 1 ? (
              <p className="dy-progress-line" data-testid="daily-progress-within">
                {progress.within === 0 ? `تجاوزت ميزانيتك في آخر ${lastMonthsAr(progress.ended)}.` : progress.within === progress.ended ? `آخر ${lastMonthsAr(progress.ended)} كلها داخل ميزانيتك.` : `داخل ميزانيتك في ${progress.within} من آخر ${lastMonthsAr(progress.ended)}.`}
              </p>
            ) : null}
          </div>
        ) : null}
        <UnsaidBar count={unsaidAll.length} cards={cards} onAssign={(pick) => assign(new Set(unsaidAll.map((t) => t.id)), pick)} testId="daily-unsaid" />
        {monthRows.length === 0 ? (
          <p className="k-text-2">هذا أول شهر لك. لما يخلص تلقاه هنا، وتقارن شهورك ببعض.</p>
        ) : (
          <ul className="dy-list" data-testid="daily-month-list">
            {(allMonths ? monthRows : monthRows.slice(0, 6)).map((row) =>
              row.filed ? (
                // A month his statement filed: what it came to and how many purchases. Its analysis is one tap away.
                <li key={row.start}>
                  <button type="button" className="dy-month is-filed" onClick={() => setAnalysing(row.filed!)} data-testid={`daily-filed-${row.start}`}>
                    <span className="dy-month-row">
                      <b>{row.filed.label}</b>
                      <span className="dy-month-tag">من كشفك</span>
                      <ChevronLeft aria-hidden />
                    </span>
                    <span className="dy-month-sub">
                      إجمالي الإنفاق{" "}
                      <b data-testid={`daily-filed-total-${row.start}`} data-value={row.filed.total}>
                        {moneyAr(Math.round(row.filed.total))}
                      </b>{" "}
                      ريال · {opsAr(row.filed.count)}
                    </span>
                  </button>
                </li>
              ) : (
                <li key={row.start}>
                  <button type="button" className={`dy-month${row.plan!.left < 0 ? " is-over" : ""}`} onClick={() => setReviewing(row.plan!)} data-testid={`daily-month-${row.start}`}>
                    <span className="dy-month-row">
                      <b>{row.plan!.label}</b>
                      <span className="dy-month-verdict">{row.plan!.left < 0 ? `تجاوزت بـ${moneyAr(-row.plan!.left)} ريال` : `باقي ${moneyAr(row.plan!.left)} ريال`}</span>
                      <ChevronLeft aria-hidden />
                    </span>
                    <span className="dy-bar dy-bar--thin" aria-hidden>
                      <span className="dy-bar-fill" style={{ width: `${row.plan!.budget > 0 ? Math.min(100, Math.max(0, (row.plan!.spent / row.plan!.budget) * 100)) : 100}%` }} />
                    </span>
                    <span className="dy-month-sub">
                      صرفت {moneyAr(row.plan!.spent)} من {moneyAr(row.plan!.budget)} ريال
                    </span>
                  </button>
                </li>
              ),
            )}
          </ul>
        )}
        {monthRows.length > 6 ? (
          <KButton variant="link" onClick={() => setAllMonths((v) => !v)} testId="button-daily-months">
            {allMonths ? "أقل" : `كل الشهور (${monthRows.length})`}
          </KButton>
        ) : null}
      </section>
          </>
        )}
      </div>

      <TourButton id="daily" />
      <Tour id="daily" when steps={DAILY_TOUR} />

      <DeviceNote kept={kept} account={keptInAccount(signedIn)} />

      {sheets}
    </div>
  );
}

/** One past month, reviewed: what it ended at, where the money went, its lost riyals, and its purchases. */
function MonthSheet({ month, txs, ids, startDay, cardName, today, onClose, onOpen }: { month: MonthSummary | null; txs: DailyTx[]; ids: number[]; startDay: number; cardName: (id: number | null) => string | null; today: string; onClose: () => void; onOpen: (t: DailyTx) => void }) {
  const list = useMemo(() => (month ? txs.filter((t) => inCycle(t, month.cycle)).sort(byLatest) : []), [txs, month]);
  const values = useValues(list, ids, startDay);
  if (!month) return null;
  const byCat = spentByCat(txs, month.cycle);
  const top = Math.max(1, ...DAILY_CATS.map(({ key }) => byCat[key]));
  const lost = lostOf(list, values);
  return (
    <KSheet open onOpenChange={(v) => !v && onClose()} title={month.label}>
      <div className={`dy-review${month.left < 0 ? " is-over" : ""}`} data-testid="daily-review">
        <p className="dy-review-verdict">{month.left < 0 ? `تجاوزت ميزانيتك بـ${moneyAr(-month.left)} ريال` : `خلّصت الشهر وباقي لك ${moneyAr(month.left)} ريال`}</p>
        <p className="dy-review-line">
          صرفت <b>{moneyAr(month.spent)}</b> من {moneyAr(month.budget)} ريال
        </p>
        {lost.valued > 0 ? (
          <p className="dy-review-line" data-testid="daily-review-lost">
            الريال الضائع: <b>{moneyAr(lost.total)}</b> ريال، حسب بطاقاتك اليوم
          </p>
        ) : null}
      </div>
      <h3 className="dy-sub">وين راح صرفك</h3>
      <ul className="dy-cats">
        {DAILY_CATS.filter(({ key }) => byCat[key] !== 0)
          .sort((a, b) => byCat[b.key] - byCat[a.key])
          .map(({ key, label }) => {
            const Icon = categoryIcon(key);
            return (
              <li key={key}>
                <p className="dy-cat-row">
                  <span className="dy-cat-name">
                    {Icon ? <Icon aria-hidden /> : null}
                    {label}
                  </span>
                  <span>
                    <b>{moneyAr(byCat[key])}</b> ريال
                  </span>
                </p>
                <div className="dy-bar dy-bar--thin" aria-hidden>
                  <span className="dy-bar-fill" style={{ width: `${Math.max(0, (byCat[key] / top) * 100)}%` }} />
                </div>
              </li>
            );
          })}
      </ul>
      <h3 className="dy-sub">عمليات الشهر ({list.length})</h3>
      <ul className="dy-list">
        {list.map((t) => (
          <TxRow key={t.id} t={t} v={values[t.id]} cardName={cardName} today={today} onOpen={onOpen} />
        ))}
      </ul>
    </KSheet>
  );
}

/**
 * A list of purchases read as a whole (lib/daily.ts, analyse): where the money went, kind by kind with each kind's
 * share; the shops he spent most at; and the largest purchase. What is listed adds up to the total shown above it.
 */
function Analysis({ a, today }: { a: MonthAnalysis; today: string }) {
  const top = Math.max(1, ...a.kinds.map((k) => k.sum));
  return (
    <>
      <h3 className="dy-sub">وين راح صرفك</h3>
      <ul className="dy-cats" data-testid="daily-analysis-kinds">
        {a.kinds.map(({ key, sum, share, whole }) => {
          const Icon = categoryIcon(key);
          return (
            <li key={key} data-value={sum} data-whole={whole} data-share={share}>
              <p className="dy-cat-row">
                <span className="dy-cat-name">
                  {Icon ? <Icon aria-hidden /> : null}
                  {catLabel(key)}
                </span>
                <span>
                  <b>{moneyAr(whole)}</b> ريال · <bdi>{share}%</bdi>
                </span>
              </p>
              <div className="dy-bar dy-bar--thin" aria-hidden>
                <span className="dy-bar-fill" style={{ width: `${Math.max(0, (sum / top) * 100)}%` }} />
              </div>
            </li>
          );
        })}
      </ul>
      {a.shops.length > 0 ? (
          <>
          <h3 className="dy-sub">أكثر المتاجر</h3>
          <ul className="dy-shops" data-testid="daily-analysis-shops">
            {a.shops.map((shop) => (
              <li key={shop.name}>
                <span>
                  <b>{shop.name}</b>
                  <small>{timesAr(shop.count)}</small>
                </span>
                <em>{moneyAr(Math.round(shop.sum))} ريال</em>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {a.biggest ? (
          <>
          <h3 className="dy-sub">أكبر عملية</h3>
          <ul className="dy-shops" data-testid="daily-analysis-biggest">
            <li>
              <span>
                <b>{a.biggest.merchant || catLabel(a.biggest.cat)}</b>
                <small>{dayAr(a.biggest.at, today)}</small>
              </span>
              <em>{moneyAr(a.biggest.amount)} ريال</em>
            </li>
          </ul>
        </>
      ) : null}
    </>
  );
}

/** «مرة واحدة», «مرتين», «5 مرات», «12 مرة». */
const timesAr = (n: number): string => (n === 1 ? "مرة واحدة" : n === 2 ? "مرتين" : n <= 10 ? `${n} مرات` : `${n} مرة`);

/**
 * A month his statement filed under «شهورك» (30 Nov 2026, the owner: «الشهر اللي يضيفه العميل يدخل في شهوري، مع تحليل
 * لكل العمليات وكم إجمالي الإنفاق، ويكون مفصول عن الخطة حقت الشهر حقه»). From the top: what all its purchases came
 * to; where the money went, kind by kind with each kind's share; the shops he spent most at; the largest purchase; the
 * lost riyal; and every purchase. Every figure is a sum or a count of the purchases he holds (lib/daily.ts, analyse).
 *
 * The month's plan is another matter and is not mixed in. Where he also recorded purchases himself in that month (a
 * month that has ended: today's is on the board), the plan is said in a block of its own, of those purchases only.
 */
function FiledSheet({
  month,
  txs,
  ids,
  cards,
  onAssign,
  startDay,
  budget,
  cardName,
  today,
  onClose,
  onOpen,
}: {
  month: FiledMonth | null;
  txs: DailyTx[];
  ids: number[];
  cards: CardOption[];
  onAssign: (ids: Set<string>, pick: "debit" | number) => void;
  startDay: number;
  budget: number;
  cardName: (id: number | null) => string | null;
  today: string;
  onClose: () => void;
  onOpen: (t: DailyTx) => void;
}) {
  const list = useMemo(() => (month ? txs.filter((t) => inCycle(t, month.cycle)).sort(byLatest) : []), [txs, month]);
  const values = useValues(list, ids, startDay);
  if (!month) return null;
  const a = analyse(list);
  const lost = lostOf(list, values);
  const waiting = list.filter(unsaid);
  const own = planTxs(list);
  const ownSpent = Math.round(own.reduce((sum, t) => sum + t.amount, 0) * 100) / 100;
  return (
    <KSheet open onOpenChange={(v) => !v && onClose()} title={month.label}>
      <div className="dy-review" data-testid="daily-filed">
        <p className="dy-review-line">إجمالي الإنفاق</p>
        <p className="dy-filed-figure">
          <b data-testid="daily-filed-total" data-value={a.total}>
            {moneyAr(Math.round(a.total))}
          </b>{" "}
          ريال
        </p>
        <p className="dy-review-line" data-testid="daily-filed-count">
          {opsAr(a.count)}، متوسط العملية {moneyAr(a.average)} ريال
        </p>
        {lost.valued > 0 ? (
          <p className="dy-review-line" data-testid="daily-filed-lost">
            الريال الضائع: <b>{moneyAr(lost.total)}</b> ريال، حسب بطاقاتك اليوم
          </p>
        ) : null}
        <p className="dy-review-line" data-testid="daily-filed-scope">
          مشترياتك فقط: بدون التحويلات والالتزامات.
        </p>
        {ids.length > 0 && list.some(abroadByAccount) ? (
          <p className="dy-review-line" data-testid="daily-filed-abroad">
            {ABROAD_LINE}
          </p>
        ) : null}
        <UnsaidBar count={waiting.length} cards={cards} onAssign={(pick) => onAssign(new Set(waiting.map((t) => t.id)), pick)} testId="daily-filed-unsaid" />
      </div>
      <Analysis a={a} today={today} />
      {own.length > 0 && !month.current ? (
        <>
          <h3 className="dy-sub">خطة الشهر</h3>
          <p className="dy-biggest" data-testid="daily-filed-plan">
            سجّلت بنفسك {moneyAr(ownSpent)} من {moneyAr(budget)} ريال: {budget - ownSpent < 0 ? `تجاوزت بـ${moneyAr(ownSpent - budget)} ريال` : `باقي ${moneyAr(budget - ownSpent)} ريال`}.
          </p>
        </>
      ) : null}
      <h3 className="dy-sub">كل العمليات ({list.length})</h3>
      <ul className="dy-list" data-testid="daily-filed-list">
        {list.map((t) => (
          <TxRow key={t.id} t={t} v={values[t.id]} cardName={cardName} today={today} onOpen={onOpen} />
        ))}
      </ul>
    </KSheet>
  );
}

/**
 * What his statement just added to «صرفي» (30 Nov 2026, the owner: «كشف الحساب في صرفي ما يطلع العمليات والخسارة
 * لكل عملية»): every purchase, the latest first, each with its lost riyal, and what they come to. A statement
 * runs over more than one of his months, and the board shows one: so they are shown here at once, and each stays in
 * its own month under «شهورك».
 */
function AddedSheet({
  ops,
  txs,
  ids,
  cards,
  onAssign,
  startDay,
  cardName,
  today,
  onClose,
  onOpen,
}: {
  ops: DailyTx[] | null;
  txs: DailyTx[];
  ids: number[];
  cards: CardOption[];
  onAssign: (ids: Set<string>, pick: "debit" | number) => void;
  startDay: number;
  cardName: (id: number | null) => string | null;
  today: string;
  onClose: () => void;
  onOpen: (t: DailyTx) => void;
}) {
  // As they are kept now: one he corrects or deletes from here is read again.
  const list = useMemo(() => {
    const mine = new Set((ops ?? []).map((t) => t.id));
    return txs.filter((t) => mine.has(t.id)).sort(byLatest);
  }, [ops, txs]);
  // Valued among everything else of the same months: a card's monthly cap is counted once in a month, so a purchase
  // has the same figure here as in its own month's list.
  const scope = useMemo(() => {
    const starts = new Set(list.map((t) => cycleOf(t.at.slice(0, 10), startDay).start));
    return txs.filter((t) => starts.has(cycleOf(t.at.slice(0, 10), startDay).start));
  }, [list, txs, startDay]);
  const values = useValues(scope, ids, startDay);
  if (!ops) return null;
  const lost = lostOf(list, values);
  const waiting = list.filter(unsaid);
  const a = analyse(list);
  return (
    <KSheet open onOpenChange={(v) => !v && onClose()} title="عمليات كشفك">
      <div className="dy-review" data-testid="daily-added">
        <p className="dy-review-verdict" data-testid="daily-added-count">
          انضافت {opsAr(list.length)} لصرفي
        </p>
        <p className="dy-review-line" data-testid="daily-added-total">
          إجمالي الإنفاق:{" "}
          <b data-value={a.total}>{moneyAr(Math.round(a.total))}</b> ريال
        </p>
        {lost.valued > 0 ? (
          <p className="dy-review-line" data-testid="daily-added-lost">
            الريال الضائع فيها: <b>{moneyAr(lost.total)}</b> ريال، حسب بطاقاتك اليوم
          </p>
        ) : ids.length === 0 ? (
          <p className="dy-review-line" data-testid="daily-added-nocards">
            أضف بطاقاتك في «بطاقاتي»، ونقول لك كم ضاع عليك في كل عملية.{" "}
            <KButton variant="link" href={WALLET}>
              أضف بطاقاتك
            </KButton>
          </p>
        ) : waiting.length === 0 && ids.length < 2 && list.some((t) => !t.debit && t.cardId != null) ? (
          <p className="dy-review-line" data-testid="daily-added-onecard">
            نحسب الضائع لما يكون عندك بطاقتين أو أكثر في محفظتك.{" "}
            <KButton variant="link" href={WALLET}>
              أضف بطاقاتك
            </KButton>
          </p>
        ) : null}
        {ids.length > 0 && list.some(abroadByAccount) ? (
          <p className="dy-review-line" data-testid="daily-added-abroad">
            {ABROAD_LINE}
          </p>
        ) : null}
        <UnsaidBar count={waiting.length} cards={cards} onAssign={(pick) => onAssign(new Set(waiting.map((t) => t.id)), pick)} testId="daily-added-unsaid" />
        <p className="dy-review-line" data-testid="daily-added-where">
          تلقاها مرتّبة في «مديري المالي»، كل شهر لحاله. خطة شهرك ما تتأثر بها.
        </p>
      </div>
      <Analysis a={a} today={today} />
      <h3 className="dy-sub">كل العمليات ({list.length})</h3>
      <ul className="dy-list" data-testid="daily-added-list">
        {list.map((t) => (
          <TxRow key={t.id} t={t} v={values[t.id]} cardName={cardName} today={today} onOpen={onOpen} />
        ))}
      </ul>
    </KSheet>
  );
}

/** Where his entries live, said plainly; and when this browser would not keep them, that too. */
function DeviceNote({ kept, account }: { kept: boolean; account: boolean }) {
  return (
    <p className="dy-device" data-testid="daily-device" data-where={!kept ? "nowhere" : account ? "account" : "device"}>
      {!kept
        ? "متصفحك ما سمح لنا نحفظ. عملياتك بتروح لما تقفل الصفحة."
        : account
          ? "بياناتك محفوظة في حسابك: تلقاها لو غيّرت جهازك. ما نحفظ رصيدك ولا نص رسائل البنك، وما نشاركها مع أحد."
          : "بياناتك محفوظة في هالجهاز بس، وتروح لو مسحت بيانات المتصفح. ما نحفظ رصيدك ولا نص رسائل البنك، وما نشاركها مع أحد."}
    </p>
  );
}

function BudgetForm({ limits, fromWallet, startDay, action, onSave }: { limits: Record<DailyCat, number>; fromWallet: boolean; startDay: number; action: string; onSave: (limits: Record<DailyCat, number>, startDay: number) => void }) {
  const [text, setText] = useState<Record<DailyCat, string>>(() => Object.fromEntries(DAILY_CATS.map(({ key }) => [key, limits[key] > 0 ? String(limits[key]) : ""])) as Record<DailyCat, string>);
  const [day, setDay] = useState(startDay);
  const parsed = Object.fromEntries(DAILY_CATS.map(({ key }) => [key, Math.round(toAmount(text[key]) ?? 0)])) as Record<DailyCat, number>;
  const total = budgetOf(parsed);
  return (
    <form
      className="dy-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (total > 0) onSave(parsed, day);
      }}
      data-testid="daily-budget-form"
    >
      {fromWallet ? <p className="dy-form-lead">هذي أرقامك في «بطاقاتي». نعتمدها ميزانيتك؟ عدّل أي رقم.</p> : <p className="dy-form-lead">كم تصرف بالشهر على كل فئة؟ اترك اللي ما يخصّك فاضي.</p>}
      <div className="dy-limits">
        {DAILY_CATS.map(({ key, label }) => (
          <label key={key} className="dy-field dy-field--row">
            <span>{label}</span>
            <span className="dy-input">
              <input inputMode="numeric" value={text[key]} onChange={(e) => setText({ ...text, [key]: e.target.value })} placeholder="0" aria-label={`${label}، ريال بالشهر`} data-testid={`input-limit-${key}`} />
              <small>ريال</small>
            </span>
          </label>
        ))}
      </div>
      <p className="dy-total" data-testid="daily-budget-total">
        ميزانية الشهر: <b>{moneyAr(total)} ريال</b>
      </p>
      <label className="dy-field">
        <span>شهرك يبدأ يوم كم؟</span>
        <span className="dy-input">
          <select value={day} onChange={(e) => setDay(Number(e.target.value))} data-testid="select-start-day">
            {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </span>
      </label>
      <KButton type="submit" block disabled={total <= 0} testId="button-budget-save">
        {action}
      </KButton>
    </form>
  );
}

/** One purchase's fields: the amount, the store or the kind, the card, and when. */
function TxFields({ draft, onChange, stores, state, cards, showDate, missing }: { draft: Draft; onChange: (d: Draft) => void; stores: KnownStore[]; state: DailyState; cards: CardOption[]; showDate: boolean; missing: boolean }) {
  const [dateOpen, setDateOpen] = useState(showDate);
  const setMerchant = (merchant: string) => {
    const guess = draft.catPicked ? draft.cat : categoryOf(merchant, state.merchantCats, stores);
    onChange({ ...draft, merchant, cat: draft.catPicked ? draft.cat : guess });
  };
  const amountBad = missing && toAmount(draft.amount) == null;
  return (
    <div className="dy-form">
      {draft.foreign ? (
        <p className="dy-form-lead">
          العملية بعملة ثانية ({moneyAr(draft.foreign.amount)} {draft.foreign.currency}). اكتب كم انخصم عليك بالريال.
        </p>
      ) : null}
      <label className={`dy-field${amountBad ? " is-bad" : ""}`}>
        <span>{draft.refund ? "المبلغ المرتجع" : "المبلغ"}</span>
        <span className="dy-input">
          <input inputMode="decimal" value={draft.amount} onChange={(e) => onChange({ ...draft, amount: e.target.value })} placeholder="0" data-testid="input-tx-amount" aria-invalid={amountBad} />
          <small>ريال</small>
        </span>
        {amountBad ? <span className="dy-bad">اكتب المبلغ</span> : null}
      </label>
      <div className="k-chips">
        <KChip chosen={draft.refund} onClick={() => onChange({ ...draft, refund: !draft.refund })} testId="chip-tx-refund">
          هذا مبلغ رجع لي
        </KChip>
      </div>
      <label className="dy-field">
        <span>المتجر</span>
        <span className="dy-input">
          <input value={draft.merchant} onChange={(e) => setMerchant(e.target.value)} placeholder="بنده، نون، مطعم…" maxLength={60} data-testid="input-tx-merchant" />
        </span>
      </label>
      <div className={`dy-field${missing && draft.cat == null ? " is-bad" : ""}`} role="group" aria-label="الفئة">
        <span>{draft.cat == null && draft.merchant.trim() ? "وش فئة هالمتجر؟ نحفظها للمرات الجاية." : "الفئة"}</span>
        <div className="k-chips">
          {DAILY_CATS.map(({ key, label }) => (
            <KChip key={key} as="radio" chosen={draft.cat === key} onClick={() => onChange({ ...draft, cat: key, catPicked: true })} testId={`chip-cat-${key}`}>
              {label}
            </KChip>
          ))}
        </div>
        {missing && draft.cat == null ? <span className="dy-bad">اختر الفئة</span> : null}
      </div>
      {cards.length > 0 ? (
        <div className={`dy-field${missing && draft.cardId == null ? " is-bad" : ""}`} role="group" aria-label="البطاقة">
          <span>{draft.last4 && draft.cardId == null ? `البطاقة اللي تنتهي بـ${draft.last4}، أي وحدة هي؟ نسألك مرة وحدة.` : "دفعت بأي بطاقة؟"}</span>
          <div className="k-chips">
            {cards.map((c) => (
              <KChip key={c.id} as="radio" chosen={draft.cardId === c.id} onClick={() => onChange({ ...draft, cardId: c.id })} testId={`chip-card-${c.id}`}>
                {c.name}
              </KChip>
            ))}
            <KChip as="radio" chosen={draft.cardId === 0} onClick={() => onChange({ ...draft, cardId: 0 })} testId="chip-card-none">
              غيرها
            </KChip>
          </div>
          {missing && draft.cardId == null ? <span className="dy-bad">اختر البطاقة</span> : null}
        </div>
      ) : null}
      {dateOpen ? (
        <label className="dy-field">
          <span>التاريخ والوقت</span>
          <span className="dy-input">
            <input type="datetime-local" value={draft.at} max={riyadhNow()} onChange={(e) => /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(e.target.value) && onChange({ ...draft, at: e.target.value.slice(0, 16) })} data-testid="input-tx-at" />
          </span>
        </label>
      ) : (
        <KButton variant="link" onClick={() => setDateOpen(true)} testId="button-tx-date">
          العملية ما كانت اليوم؟ غيّر التاريخ
        </KButton>
      )}
    </div>
  );
}

const complete = (d: Draft, needCard: boolean): boolean => toAmount(d.amount) != null && d.cat != null && (!needCard || d.cardId != null);

const emptyDraft = (cards: CardOption[]): Draft => ({ id: newId(), amount: "", refund: false, merchant: "", cat: null, catPicked: false, cardId: cards.length === 1 ? cards[0]!.id : null, at: riyadhNow(), src: "manual" });

function AddSheet({ open, onOpenChange, state, stores, cards, onSave, onInvoice }: { open: boolean; onOpenChange: (v: boolean) => void; state: DailyState; stores: KnownStore[]; cards: CardOption[]; onSave: (drafts: Draft[]) => void; onInvoice: () => void }) {
  const [mode, setMode] = useState<"paste" | "manual">("paste");
  const [text, setText] = useState("");
  const [drafts, setDrafts] = useState<Draft[] | null>(null);
  const [note, setNote] = useState<string[]>([]);
  const [manual, setManual] = useState<Draft>(() => emptyDraft(cards));
  const [missing, setMissing] = useState(false);
  const needCard = cards.length > 0;

  // A fresh sheet each time it opens.
  useEffect(() => {
    if (!open) return;
    setMode("paste");
    setText("");
    setDrafts(null);
    setNote([]);
    setManual(emptyDraft(cards));
    setMissing(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const read = () => {
    const now = riyadhNow();
    const result = readBankSms(text, now);
    const commitments = loadCommit();
    const have = new Set([...state.txs.map((t) => t.key).filter(Boolean), ...commitments.paidKeys]);
    // A purchase already here from its invoice («عروضي») is the same purchase: the same day and the same total.
    const invoiced = (m: SmsRead) => m.amount != null && state.txs.some((t) => t.key?.startsWith("inv|") && t.at.slice(0, 10) === m.at.slice(0, 10) && Math.abs(t.amount - (m.amount as number)) < 0.005);
    const fresh = result.reads.filter((m) => !have.has(m.key) && !invoiced(m));
    const again = result.reads.length - fresh.length;
    const lines: string[] = [];
    if (result.ignored > 0) lines.push(result.ignored === 1 ? "تجاهلنا رسالة ما هي عملية شراء (رمز تحقق، راتب، تحويل أو رصيد)." : `تجاهلنا ${result.ignored} رسائل ما هي عمليات شراء (رمز تحقق، راتب، تحويل أو رصيد).`);
    if (again > 0) lines.push(again === 1 ? "رسالة مسجّلة عندك من قبل، ما كرّرناها." : `${again} رسائل مسجّلة عندك من قبل، ما كرّرناها.`);
    let next: Draft[] = fresh.map((m) => {
      const cat = categoryOf(m.merchant, state.merchantCats, stores);
      const known = m.last4 != null ? state.last4[m.last4] : undefined;
      return {
        id: newId(),
        amount: m.amount != null ? String(m.amount) : "",
        refund: m.refund,
        merchant: m.merchant,
        cat,
        catPicked: false,
        cardId: known != null ? known : cards.length === 0 ? 0 : null,
        at: m.at,
        src: "paste",
        key: m.key,
        last4: m.last4,
        foreign: m.foreign,
        commit: (() => {
          const c = !m.refund && m.amount != null ? matchCommitment(commitments.items, m.merchant, m.amount) : null;
          return c ? { id: c.id, name: c.name } : null;
        })(),
      };
    });
    // Text we could not read is never refused: he fills the fields himself.
    if (next.length === 0 && result.ignored === 0 && again === 0) {
      lines.push("ما قدرنا نقرأ الرسالة. عبّي الخانات بيدك.");
      next = [{ ...emptyDraft(cards), src: "paste" }];
    }
    setNote(lines);
    setDrafts(next);
    setMissing(false);
    trackEvent("daily_paste", { read: fresh.length, ignored: result.ignored });
  };

  const save = (list: Draft[]) => {
    const linked = list.filter((d) => d.commit);
    const plain = list.filter((d) => !d.commit);
    if (!plain.every((d) => complete(d, needCard))) {
      setMissing(true);
      return;
    }
    // The brief's one link: a commitment's payment is marked paid in «التزاماتي» and is not counted here.
    if (linked.length > 0) {
      const store = loadCommit();
      for (const d of linked) {
        store.items = store.items.map((c) => (c.id === d.commit?.id ? paidByMessage(c, d.at.slice(0, 10), toAmount(d.amount) ?? undefined) : c));
        if (d.key) store.paidKeys = [...store.paidKeys, d.key];
      }
      saveCommit(store);
      trackEvent("daily_commit_paid", { count: linked.length });
    }
    if (plain.length > 0) onSave(plain);
    onOpenChange(false);
  };

  const confirming = mode === "paste" && drafts != null;
  return (
    <KSheet
      open={open}
      onOpenChange={onOpenChange}
      title="أضف عملية"
      foot={
        mode === "manual" ? (
          <KButton block onClick={() => save([manual])} testId="button-tx-save">
            احفظ العملية
          </KButton>
        ) : confirming && drafts.length > 0 ? (
          <KButton block onClick={() => save(drafts)} testId="button-tx-save">
            {drafts.every((d) => d.commit) ? "علّمها مدفوعة" : drafts.length === 1 ? "احفظ العملية" : `احفظ العمليات (${drafts.length})`}
          </KButton>
        ) : confirming ? (
          <KButton block variant="secondary" onClick={() => onOpenChange(false)} testId="button-tx-close">
            تمام
          </KButton>
        ) : (
          <KButton block disabled={text.trim().length < 4} onClick={read} testId="button-tx-read">
            اقرأ الرسالة
          </KButton>
        )
      }
    >
      <div className="k-chips k-chips--row dy-modes" role="radiogroup" aria-label="طريقة الإضافة">
        <KChip as="radio" chosen={mode === "paste"} onClick={() => setMode("paste")} testId="chip-mode-paste">
          الصق رسالة البنك
        </KChip>
        <KChip as="radio" chosen={mode === "manual"} onClick={() => setMode("manual")} testId="chip-mode-manual">
          إدخال يدوي
        </KChip>
        {!SHOPS_LATER && <KChip as="radio" chosen={false} onClick={onInvoice} testId="chip-mode-invoice">
          صوّر فاتورة
        </KChip>}
      </div>
      {mode === "manual" ? (
        <TxFields draft={manual} onChange={setManual} stores={stores} state={state} cards={cards} showDate={false} missing={missing} />
      ) : !confirming ? (
        <label className="dy-field">
          <span>الصق رسالة الشراء من البنك، وحدة أو أكثر. نقرأها على جهازك وما نحفظ نصها.</span>
          <textarea className="dy-paste" value={text} onChange={(e) => setText(e.target.value)} rows={6} dir="auto" placeholder="شراء عبر نقاط البيع، مبلغ: …" data-testid="input-tx-paste" />
        </label>
      ) : (
        <>
          {note.map((line) => (
            <p key={line} className="dy-note" data-testid="daily-paste-note">
              {line}
            </p>
          ))}
          {drafts.length === 0 ? <p className="k-text-2">ما فيه عملية شراء جديدة في اللي لصقته.</p> : null}
          {drafts.map((d, i) => (
            <div key={d.id} className="dy-draft" data-testid={`daily-draft-${i}`}>
              {drafts.length > 1 ? (
                <p className="dy-draft-head">
                  <b>
                    عملية {i + 1} من {drafts.length}
                  </b>
                  <KButton variant="link" onClick={() => setDrafts(drafts.filter((x) => x.id !== d.id))}>
                    شيلها
                  </KButton>
                </p>
              ) : null}
              {d.commit ? (
                <div className="dy-form" data-testid="daily-draft-commit">
                  <p className="dy-note">
                    هذي دفعة التزامك «{d.commit.name}»: {d.amount} ريال لدى {d.merchant}. نعلّمها مدفوعة في «التزاماتي» وما نحسبها في صرفك اليومي.
                  </p>
                  <KButton variant="link" onClick={() => setDrafts(drafts.map((x) => (x.id === d.id ? { ...x, commit: null } : x)))} testId="button-not-commit">
                    لا، احسبها عملية عادية
                  </KButton>
                </div>
              ) : (
                <TxFields draft={d} onChange={(nd) => setDrafts(drafts.map((x) => (x.id === d.id ? nd : x)))} stores={stores} state={state} cards={cards} showDate missing={missing} />
              )}
            </div>
          ))}
          <KButton variant="link" onClick={() => setDrafts(null)} testId="button-tx-again">
            الصق رسالة ثانية
          </KButton>
        </>
      )}
    </KSheet>
  );
}

function EditSheet({ tx, onClose, stores, state, cards, onSave, onDelete }: { tx: DailyTx | null; onClose: () => void; stores: KnownStore[]; state: DailyState; cards: CardOption[]; onSave: (d: Draft) => void; onDelete: (id: string) => void }) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [sure, setSure] = useState(false);
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    setSure(false);
    setMissing(false);
    setDraft(tx ? { id: tx.id, amount: String(Math.abs(tx.amount)), refund: tx.amount < 0, merchant: tx.merchant, cat: tx.cat, catPicked: true, cardId: tx.cardId ?? 0, at: tx.at, src: tx.src, key: tx.key, ...(tx.debit ? { debit: true } : {}) } : null);
  }, [tx]);
  if (!tx || !draft) return null;
  return (
    <KSheet
      open
      onOpenChange={(v) => !v && onClose()}
      title="عدّل العملية"
      foot={
        <>
          <KButton
            block
            onClick={() => {
              if (!complete(draft, cards.length > 0)) return setMissing(true);
              onSave(draft);
              onClose();
            }}
            testId="button-tx-save"
          >
            احفظ التعديل
          </KButton>
          {sure ? (
            <KButton
              block
              variant="secondary"
              onClick={() => {
                onDelete(tx.id);
                onClose();
              }}
              testId="button-tx-delete-sure"
            >
              متأكد؟ احذفها نهائياً
            </KButton>
          ) : (
            <KButton variant="link" onClick={() => setSure(true)} testId="button-tx-delete">
              احذف العملية
            </KButton>
          )}
        </>
      }
    >
      <TxFields draft={draft} onChange={setDraft} stores={stores} state={state} cards={cards} showDate missing={missing} />
    </KSheet>
  );
}
