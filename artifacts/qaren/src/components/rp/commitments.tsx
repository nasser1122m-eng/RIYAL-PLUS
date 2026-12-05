import { useEffect, useMemo, useState } from "react";
import { CalendarClock, CalendarPlus, Check, ChevronDown, ChevronLeft, ChevronRight, CircleCheck, CirclePause, CircleX, CreditCard, Droplets, Dumbbell, ExternalLink, Home, ListChecks, MessageSquareText, MoreVertical, Pencil, Plus, RotateCcw, SlidersHorizontal, Smartphone, Tag, TrendingDown, Tv, Unlock, Users, Wallet, Zap, type LucideIcon } from "lucide-react";
import { KButton, KChip, KLabel, KPageHeader, KSearch, KSheet } from "@/components/kit";
import { SpendDonut, type DonutPart } from "@/components/rp/spend-donut";
import { BrandLogo } from "@/components/rp/wallet-parts";
import { GymCardOffers } from "@/components/rp/wallet-subs";
import { trackEvent } from "@/lib/analytics";
import { plainText } from "@/lib/bank-sms";
import {
  AMOUNT_MAX,
  EVERY,
  PAY_WAYS,
  QUICK_NAMES,
  activeFirst,
  advance,
  alternativesOf,
  orderAlternatives,
  type AltWant,
  amountOf,
  blank,
  calendar,
  commitIcs,
  dateAr,
  daysAr,
  daysBetween,
  everyLabel,
  fromOldPicks,
  fromReady,
  hintOf,
  inactive,
  isOver,
  lastFrom,
  leftAr,
  LEFT_MAX,
  loadCommit,
  markPaid,
  monthlyOf,
  payCardId,
  oldestRead,
  readyList,
  saveCommit,
  savedOf,
  totals,
  upcoming,
  withCardFees,
  yearlyOf,
  type Alternative,
  type CommitState,
  type Commitment,
  type Every,
  type FeeCard,
  type PayBy,
  type PayCard,
  type Ready,
} from "@/lib/commitments";
import { riyadhNow } from "@/lib/daily";
import { StatementSheet } from "@/components/rp/statement-sheet";
import { CommitDatesSheet } from "@/components/rp/commit-dates";
import { TalkSheet } from "@/components/rp/commit-talk";
import { PORTING, PORTING_NOTE_AR, backed, canSaveOf, operatorOf, talkKind, talkOf } from "@/lib/negotiate";
import { StatementTrial } from "@/components/rp/statement-trial";
import { applyBudget, applyWallet, recurringToItems } from "@/lib/statement-apply";
import { BILL_TYPES, MOBILE_BRANDS, MOBILE_PLANS, SERVICES, money, storePriced, wholeRiyals } from "@/lib/subs-catalog";
import { formatDate } from "@/lib/format";
import "@/components/rp/daily.css";
import "@/components/rp/commitments.css";
import "@/components/rp/wallet-dash.css";
import { useAuth } from "@/lib/auth";
import { keptInAccount } from "@/lib/guest";

/**
 * «التزاماتي» (26 Nov 2026, the owner's brief; lib/commitments.ts has its rules). It takes the place of «خفّض فواتيرك»
 * on the same address and keeps what that page knew: the published plans are the ready list, the cheaper ones are
 * the hint under a row, and the ways to bring a home bill down open from the row's menu.
 *
 * 28 Nov 2026 (the owner's three rounds of polish, with Rocket Money's recurring page as his example of how to show
 * it): one page, no tabs. A dark plate: what it all comes to a month and a year, a ring by kind, what could be kept.
 * Then the fourteen days and what falls due in them. Then the list: a sign, a name and an amount a row, and under it
 * the one thing that would make it cost less (a cheaper published price, or a way to negotiate). The sheets (add,
 * edit, alternatives, ways, how to cancel) are as they were.
 */

const OLD_KEY = "rp-my-subs";
/**
 * One month of the calendar: its weeks from Saturday, each day with what falls on it. A commitment's payments are laid
 * out as they repeat from its next day, so a later month shows them too. Days of the months beside it are dimmed;
 * days before today carry nothing (a payment whose day has passed sits on today).
 */
function monthView(items: Commitment[], today: string, at: number): { year: number; month: number; top: number; total: number; cells: { date: string; day: number; out: boolean; sum: number; count: number }[] } {
  const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
  const ty = Number(today.slice(0, 4));
  const tm = Number(today.slice(5, 7)) - 1;
  const td = Number(today.slice(8, 10));
  const left = new Date(Date.UTC(ty, tm + 1, 0)).getUTCDate() - td;
  const first = new Date(Date.UTC(ty, tm + (left >= 7 ? 0 : 1) + at, 1));
  const year = first.getUTCFullYear();
  const month = first.getUTCMonth();
  const saturday = (ms: number) => ms - ((new Date(ms).getUTCDay() + 1) % 7) * 86_400_000;
  // The month's first week; on the first page it starts no later than today's own week, so today is in sight.
  let start = saturday(first.getTime());
  const todayMs = Date.parse(`${today}T00:00:00Z`);
  if (at === 0 && todayMs < start) start = saturday(todayMs);
  const last = Date.UTC(year, month + 1, 0);
  const end = saturday(last) + 6 * 86_400_000;
  const sums: Record<string, { sum: number; count: number }> = {};
  for (const c of items) {
    if (c.status !== "active" || !c.next || isOver(c)) continue;
    let d = c.next < today ? today : c.next;
    let from = c.next;
    // An instalment plan is laid out only as far as it has payments left.
    for (let i = 0; i < 500 && d <= iso(end) && (c.left == null || i < c.left); i += 1) {
      if (d >= iso(start)) sums[d] = { sum: (sums[d]?.sum ?? 0) + amountOf(c), count: (sums[d]?.count ?? 0) + 1 };
      from = advance(from, c.every);
      d = from < today ? today : from;
      if (from < today && i > 400) break;
    }
  }
  const cells = [];
  for (let ms = start; ms <= end; ms += 86_400_000) {
    const date = iso(ms);
    const out = new Date(ms).getUTCMonth() !== month;
    cells.push({ date, day: new Date(ms).getUTCDate(), out, sum: sums[date]?.sum ?? 0, count: sums[date]?.count ?? 0 });
  }
  const inMonth = cells.filter((x) => !x.out);
  return { year, month, cells, top: Math.max(0, ...cells.map((x) => x.sum)), total: inMonth.reduce((t, x) => t + x.sum, 0) };
}

/**
 * The mark beside «تقدر توفّر»: the riyal that comes back to him, a coin carrying the logo's own plus (28 Nov 2026, the
 * owner: «شيل الخنزير وحط شي له علاقة بثيم المنصة»).
 */
function BackCoin() {
  return (
    <svg className="cm2-coin" viewBox="0 0 28 28" aria-hidden>
      <circle cx="14" cy="14" r="12.5" fill="currentColor" />
      <circle cx="14" cy="14" r="9.4" fill="none" stroke="#0b3d2e" strokeOpacity=".28" strokeWidth="1" />
      <path d="M14 8.6v10.8M8.6 14h10.8" fill="none" stroke="#0b3d2e" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}

const MONTH_SHORT = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
const WEEK_LETTER: Record<string, string> = { الأحد: "ح", الاثنين: "ن", الثلاثاء: "ث", الأربعاء: "ر", الخميس: "خ", الجمعة: "ج", السبت: "س" };

const toAmount = (text: string): number | null => {
  const n = Number(plainText(text).replace(/,/g, "").trim());
  return Number.isFinite(n) && n > 0 && n <= AMOUNT_MAX ? Math.round(n * 100) / 100 : null;
};

const brandOfCommit = (c: Commitment): { nameAr: string; source: string } | null => {
  if (c.ref?.type === "service") {
    const ref = c.ref;
    const s = SERVICES.find((x) => x.id === ref.service);
    return s ? { nameAr: s.nameAr, source: s.source } : null;
  }
  if (c.ref?.type === "mobile") {
    const ref = c.ref;
    const b = MOBILE_BRANDS.find((x) => x.id === MOBILE_PLANS.find((p) => p.id === ref.plan)?.brand);
    return b ? { nameAr: b.nameAr, source: b.source } : null;
  }
  return null;
};

const billOf = (c: Commitment) => (c.ref?.type === "bill" ? (BILL_TYPES.find((b) => b.id === (c.ref as { bill: string }).bill) ?? null) : null);

/**
 * What a commitment is, for the ring and for its sign (28 Nov 2026, the owner's polish: «أطلق شكل وأفضل
 * فانكشناليتي»): the phone, a subscription, a home bill, a card's fee, or something he typed. The colours are the
 * board's own («صرفي», components/rp/spend-donut.tsx), and the name is always beside the colour.
 */
type Kind = "mobile" | "subs" | "home" | "card" | "other";
const KINDS: Record<Kind, { label: string; color: string; Icon: LucideIcon }> = {
  home: { label: "فواتير البيت", color: "#e9a514", Icon: Home },
  mobile: { label: "الجوال", color: "#2b7fd1", Icon: Smartphone },
  subs: { label: "الاشتراكات", color: "#8a63d2", Icon: Tv },
  card: { label: "رسوم البطاقات", color: "#0e8f62", Icon: CreditCard },
  other: { label: "أخرى", color: "#19b5a5", Icon: Wallet },
};
const kindOf = (c: Pick<Commitment, "ref">): Kind => (c.ref?.type === "mobile" ? "mobile" : c.ref?.type === "service" ? "subs" : c.ref?.type === "bill" ? "home" : c.ref?.type === "card" ? "card" : "other");
const BILL_SIGN: Record<string, LucideIcon> = { rent: Home, power: Zap, water: Droplets, gym: Dumbbell, help: Users };

/** A commitment's sign: the company's own logo for a published plan, a drawing for a home bill, its first letter otherwise. */
function CommitSign({ c, size = 44 }: { c: Pick<Commitment, "ref" | "name">; size?: number }) {
  const ref = c.ref;
  const brand = ref?.type === "mobile" ? MOBILE_BRANDS.find((b) => b.id === MOBILE_PLANS.find((p) => p.id === ref.plan)?.brand) : ref?.type === "service" ? SERVICES.find((x) => x.id === ref.service) : undefined;
  if (brand?.logo) return <BrandLogo brand={brand} size={size} />;
  const Icon = ref?.type === "bill" ? (BILL_SIGN[ref.bill] ?? Home) : ref?.type === "card" ? CreditCard : null;
  return (
    <span className="cm2-sign" style={{ ["--tone" as string]: KINDS[kindOf(c)].color, width: size, height: size }} aria-hidden>
      {Icon ? <Icon /> : c.name.trim().slice(0, 1)}
    </span>
  );
}

function download(name: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: "text/calendar;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/**
 * 6 Dec 2026 (Renad: «انقل الوظائف للصفحات الجديدة»): what a new page asks of this one. The new page draws the list
 * itself; adding, editing, the cheaper alternative, the talk and the statement open over it from here, and it hears of
 * every change.
 */
export interface CommitHost {
  onChange: (state: CommitState) => void;
  api: { current: CommitActions | null };
}
export interface CommitActions {
  add: () => void;
  edit: (c: Commitment) => void;
  menu: (c: Commitment) => void;
  alt: (c: Commitment) => void;
  talk: (c: Commitment) => void;
  statement: () => void;
}

export function Commitments({ pay, cards, host }: { pay: PayCard | null; cards: FeeCard[]; host?: CommitHost }) {
  const [state, setState] = useState<CommitState>(loadCommit);
  const [kept, setKept] = useState(true);
  // Said as it is: in his account only when he is signed in to one (lib/guest.ts).
  const inAccount = keptInAccount(useAuth().isSignedIn);
  // 26 Nov 2026 (the owner: «خلّ التجربة سهلة لعميل أول مرة»): the page opens on his list. The dates are a second
  // view he opens when he wants it, and he sets them from «صرفي».
  // 28 Nov 2026 (the polish): one page. The two tabs are gone: what falls due sits over the list, where he sees it
  // without asking for it. The list can be put in another order, and the ring picks one kind out of it.
  const [kindPick, setKindPick] = useState<Kind | null>(null);
  const [adding, setAdding] = useState(false);
  const [statement, setStatement] = useState(false);
  const [dating, setDating] = useState(false);
  const [nextOpenBy, setNextOpen] = useState<boolean | null>(null);
  const [addStart, setAddStart] = useState<{ mode: "list" | "manual"; group?: string }>({ mode: "list" });
  const [editing, setEditing] = useState<Commitment | null>(null);
  const [menu, setMenu] = useState<Commitment | null>(null);
  const [cancelling, setCancelling] = useState<Commitment | null>(null);
  const [alts, setAlts] = useState<Commitment | null>(null);
  const [ways, setWays] = useState<Commitment | null>(null);
  // 29 Nov 2026 («فاوض»): the commitment whose talk is open, by its id, so the sheet follows what he changes in it.
  const [talkingId, setTalkingId] = useState<string | null>(null);
  const [paying, setPaying] = useState<Commitment | null>(null);
  const today = riyadhNow().slice(0, 10);

  const update = (next: CommitState) => {
    setState(next);
    setKept(saveCommit(next));
    host?.onChange(next);
  };
  const change = (id: string, fn: (c: Commitment) => Commitment) => update({ ...state, items: state.items.map((c) => (c.id === id ? fn(c) : c)) });

  // Once: what «خفّض فواتيرك» kept on this device comes over. Its own key is left as it is.
  useEffect(() => {
    if (state.migrated) return;
    let old: unknown = null;
    try {
      const text = window.localStorage.getItem(OLD_KEY);
      old = text ? JSON.parse(text) : null;
    } catch {
      old = null;
    }
    update({ ...state, migrated: true, items: [...state.items, ...fromOldPicks(old as Parameters<typeof fromOldPicks>[0], today)] });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A card he holds that has a yearly fee is a yearly commitment by its name.
  const cardsKey = cards.map((c) => `${c.id}:${c.annualFee ?? ""}`).join(",");
  useEffect(() => {
    if (!state.migrated) return;
    const next = withCardFees(state, cards);
    if (next !== state) update(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cardsKey, state.migrated]);

  const sums = totals(state.items);
  const saved = savedOf(state.items);
  const active = useMemo(() => activeFirst(state.items), [state.items]);
  // 26 Nov 2026 (the owner: «الهدف الأساسي وين أرخص، وإذا فيه مجال تفاوض»): each commitment leads with what it could
  // cost less, the biggest saving first; dates and reminders are second and live on «صرفي».
  const cheaper = useMemo(() => {
    const rows = active.map((c) => {
      const best = alternativesOf(c, state.items, today).find((a) => a.yearly != null && a.yearly >= 1) ?? null;
      // 29 Nov 2026 (the owner: «شل الأشياء اللي ما تتنقص مثل فاتورة الكهرب والموية والإيجار»): a bill that cannot be
      // brought down is followed and nothing is offered for it, so it has no ways here.
      const bill = billOf(c);
      const ways = bill && !bill.followOnly ? bill.fixes.length : 0;
      // «فاوض» where a price can come down (lib/negotiate.ts). A row is listed for it only when the talk has something
      // to stand on; `sure` is what he keeps a year by moving to the published price if they refuse.
      const plan = talkOf(c, state.items, today);
      const talk = !!plan && backed(plan);
      return { c, best, ways, talk, sure: best ? null : (plan?.sure ?? null), waiting: !best && !!plan?.waiting };
    });
    const weight = (r: (typeof rows)[number]) => r.best?.yearly ?? r.sure ?? (r.ways || r.talk ? 0.5 : 0);
    return rows.sort((a, b) => weight(b) - weight(a));
  }, [active, state.items, today]);
  // What a published price would keep him a year: the cheaper alternative's, or the one a talk stands on. The same
  // figure «بطاقاتي» adds to his cards' for the total (lib/negotiate.ts).
  const canSave = useMemo(() => canSaveOf(state.items, today), [state.items, today]);
  const withAlt = cheaper.filter((r) => r.best).length;
  const withTalk = cheaper.filter((r) => !r.best && r.sure == null && (r.ways > 0 || r.talk)).length;
  const off = useMemo(() => inactive(state.items), [state.items]);
  const rows = useMemo(() => upcoming(state.items, today), [state.items, today]);
  // 28 Nov 2026: the ones with no day, for «حدّد المواعيد».
  const undated = useMemo(() => active.filter((c) => !c.next), [active]);
  // 28 Nov 2026 (the owner: «خليه ينزل 30 يوم»): the lowered calendar and its list look thirty days ahead; the line on
  // the closed box still speaks of the fourteen.
  const monthRows = useMemo(() => upcoming(state.items, today, 30), [state.items, today]);
  // The month on screen: this month while a week of it is left, the next one after that; the arrows move from there.
  const [monthAt, setMonthAt] = useState(0);
  const view = useMemo(() => monthView(state.items, today, monthAt), [state.items, today, monthAt]);
  // The payments among them: the end of a trial or a contract is on the list too, and is not a payment.
  const due = rows.filter((r) => r.kind !== "ends").length;
  // Closed until he opens it; a late payment opens it by itself.
  const late = rows.some((r) => r.daysLeft < 0);
  const nextOpen = nextOpenBy ?? late;
  const soonest = rows[0];
  const nextLine =
    rows.length === 0
      ? "ما عليك دفعات في الـ14 يوم الجاية."
      : `${due === 1 ? "دفعة وحدة" : due === 2 ? "دفعتين" : due > 2 ? `${due} دفعات` : "موعد واحد"} في 14 يوم. الأقرب: ${soonest!.item.name}، ${daysAr(soonest!.daysLeft)}.`;
  // The ring: the month's sum by kind, the largest first.
  const parts: DonutPart[] = useMemo(() => {
    const sum = new Map<Kind, number>();
    for (const c of active) sum.set(kindOf(c), (sum.get(kindOf(c)) ?? 0) + monthlyOf(c));
    return [...sum.entries()].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ key: k, label: KINDS[k].label, value: v, color: KINDS[k].color, Icon: KINDS[k].Icon }));
  }, [active]);
  const pick = kindPick && parts.some((x) => x.key === kindPick) ? kindPick : null;
  const listed = useMemo(() => {
    const rowsOf = pick ? cheaper.filter((r) => kindOf(r.c) === pick) : cheaper;
    // The rest is listed dearest first; the order's own control left the page (28 Nov 2026, the owner).
    return [...rowsOf].sort((a, b) => monthlyOf(b.c) - monthlyOf(a.c));
  }, [cheaper, pick]);
  // 28 Nov 2026 (the owner's pick of the page's second look): the list in two. First the ones he can pay less for,
  // each a card with what he keeps and one button, the biggest saving first; then the rest as plain rows.
  const saveable = useMemo(() => (pick ? cheaper.filter((r) => kindOf(r.c) === pick) : cheaper).filter((r) => r.best || r.ways > 0 || r.talk), [cheaper, pick]);
  const rest = useMemo(() => listed.filter((r) => !r.best && !(r.ways > 0) && !r.talk), [listed]);
  const talking = talkingId ? (state.items.find((c) => c.id === talkingId) ?? null) : null;
  const openAdd = (start: { mode: "list" | "manual"; group?: string } = { mode: "list" }) => {
    setAddStart(start);
    setAdding(true);
  };
  const toList = () => {
    setKindPick(null);
    document.getElementById("cm-list")?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
  };

  const paid = (c: Commitment, amount?: number) => {
    change(c.id, (x) => markPaid(x, today, amount));
    trackEvent("commit_paid");
  };
  const askPaid = (c: Commitment) => (c.variable ? setPaying(c) : paid(c));
  const toCalendar = (c: Commitment) => {
    const ics = commitIcs(c, today);
    if (!ics) return setEditing(c);
    download(`riyalplus-${c.id}.ics`, ics);
    trackEvent("commit_calendar");
  };

  const sheets = (
    <>
      <CommitDatesSheet open={dating} items={undated} today={today} onClose={() => setDating(false)} onSave={(id, patch) => update({ ...loadCommit(), items: loadCommit().items.map((c) => (c.id === id ? { ...c, ...patch } : c)) })} />
      <StatementSheet
        open={statement}
        onOpenChange={setStatement}
        answered={{}}
        stores={[]}
        onCommitments={(list) => update({ ...state, items: [...state.items, ...recurringToItems(list, state.items, today)] })}
        onBudget={applyBudget}
        onWallet={applyWallet}
        lead="commitments"
      />
      <AddSheet
        open={adding}
        onOpenChange={setAdding}
        start={addStart}
        cards={cards}
        have={state.items}
        onAdd={(list, source) => {
          update({ ...state, items: [...state.items, ...list] });
          trackEvent("commit_add", { source, count: list.length });
        }}
      />

      <KSheet open={menu != null} onOpenChange={(v) => !v && setMenu(null)} title={menu?.name ?? ""}>
        {menu ? (
          <ul className="cm-menu" data-testid="commit-menu">
            <MenuItem icon={<Pencil aria-hidden />} label="تعديل" testId="menu-edit" onClick={() => (setEditing(menu), setMenu(null))} />
            {menu.status === "active" ? (
              <>
                <MenuItem icon={<CircleCheck aria-hidden />} label="علّمه مدفوع" testId="menu-paid" onClick={() => (askPaid(menu), setMenu(null))} />
                <MenuItem
                  icon={<CirclePause aria-hidden />}
                  label="إيقاف مؤقت"
                  testId="menu-pause"
                  onClick={() => {
                    change(menu.id, (c) => ({ ...c, status: "paused" }));
                    trackEvent("commit_pause");
                    setMenu(null);
                  }}
                />
                <MenuItem icon={<CircleX aria-hidden />} label="كيف ألغيه" testId="menu-cancel" onClick={() => (setCancelling(menu), setMenu(null))} />
                <MenuItem icon={<CalendarPlus aria-hidden />} label={menu.next ? "أضف للتقويم" : "أضف للتقويم (حدّد موعد الدفع أول)"} testId="menu-calendar" onClick={() => (toCalendar(menu), setMenu(null))} />
                {billOf(menu) && !billOf(menu)!.followOnly && (billOf(menu)!.fixes.length > 0 || billOf(menu)!.id === "gym") ? <MenuItem icon={<TrendingDown aria-hidden />} label="طرق تدفع أقل" testId="menu-ways" onClick={() => (setWays(menu), setMenu(null))} /> : null}
                {talkKind(menu) ? <MenuItem icon={<MessageSquareText aria-hidden />} label="فاوض على السعر" testId="menu-talk" onClick={() => (setTalkingId(menu.id), trackEvent("talk_open", { kind: talkKind(menu) ?? "", from: "menu" }), setMenu(null))} /> : null}
              </>
            ) : (
              <MenuItem
                icon={<RotateCcw aria-hidden />}
                label="رجّعه نشط"
                testId="menu-restore"
                onClick={() => {
                  change(menu.id, (c) => ({ ...c, status: "active" }));
                  setMenu(null);
                }}
              />
            )}
          </ul>
        ) : null}
      </KSheet>

      <EditSheet
        item={editing}
        cards={cards}
        onClose={() => setEditing(null)}
        onSave={(c) => change(c.id, () => c)}
        onDelete={(c) => update({ ...state, items: state.items.filter((x) => x.id !== c.id), noFee: c.ref?.type === "card" ? [...state.noFee, c.ref.cardId] : state.noFee })}
      />

      <CancelSheet
        item={cancelling}
        onClose={() => setCancelling(null)}
        onCancelled={(c) => {
          change(c.id, (x) => ({ ...x, status: "cancelled" }));
          trackEvent("commit_cancel");
        }}
      />

      <AltSheet
        item={alts}
        all={state.items}
        today={today}
        onClose={() => setAlts(null)}
        onTalk={(c) => (setAlts(null), setTalkingId(c.id), trackEvent("talk_open", { kind: talkKind(c) ?? "", from: "cheaper" }))}
        onMove={(c, a) => {
          if (!a.apply) return;
          change(c.id, (x) => ({ ...x, ...a.apply, switched: x.switched + Math.max(0, a.yearly ?? 0) }));
          trackEvent("commit_switch");
        }}
      />

      <WaysSheet item={ways} today={today} onClose={() => setWays(null)} />

      <TalkSheet
        item={talking}
        all={state.items}
        today={today}
        cheaper={talking ? cheaper.some((r) => r.c.id === talking.id && r.best != null) : false}
        onClose={() => setTalkingId(null)}
        onNeed={(c, needGb) => change(c.id, (x) => ({ ...x, needGb }))}
        onSpeed={(c, needMbps) => change(c.id, (x) => ({ ...x, needMbps }))}
        onChange={(c, next) => change(c.id, () => next)}
        onWaived={(c) => change(c.id, (x) => ({ ...x, status: "cancelled" }))}
        onCheaper={(c) => (setTalkingId(null), setAlts(c))}
      />

      <PaidSheet item={paying} onClose={() => setPaying(null)} onPaid={(c, amount) => paid(c, amount)} />
    </>
  );
  if (host) {
    host.api.current = {
      add: () => openAdd(),
      edit: setEditing,
      menu: setMenu,
      alt: setAlts,
      talk: (c) => setTalkingId(c.id),
      statement: () => setStatement(true),
    };
    return <div className="k dy cm cm2" dir="rtl" data-testid="commitments-host">{sheets}</div>;
  }

  return (
    <div className="k k-page dy cm cm2" dir="rtl" data-testid="commitments">
      {/* 4 Dec 2026 (the owner: «وضح اننا بنقولك ايش الاشتراكات اللي عندك بحيث الاشتراك اللي ناسيه تقدر تكنسله»): the
          line opens with that, and the rest of what the section does follows it. */}
      {/* 29 Nov 2026 (the owner: «فوق ما إنها مفاوضة وبدائل أرخص تكون تتبع اشتراكات برضو»): the three things it does, in its own line. */}
      <KPageHeader title="التزاماتي" line="نوريك كل اشتراكاتك، حتى اللي ناسيه عشان تلغيه. ونتابع فواتيرك، ونوريك وين أرخص ووين تفاوض." />

      {state.items.length === 0 ? (
        // The first visit: three ways in, each a picture, and the one button.
        <section className="dy-plate cm2-plate cm2-plate--first" data-testid="commit-first">
          <p className="cm2-first-title">أضف اللي تدفعه، ونشوف لك وين أرخص</p>
          <ul className="cm2-starts">
            {(
              [
                ["mobile", "باقة جوالك", Smartphone, { mode: "list", group: "mobile" }],
                ["subs", "اشتراكاتك", Tv, { mode: "list", group: "video" }],
                ["home", "فواتير البيت", Home, { mode: "manual" }],
              ] as const
            ).map(([key, label, Icon, start]) => (
              <li key={key}>
                <button type="button" onClick={() => openAdd(start)} data-testid={`button-commit-start-${key}`}>
                  <span style={{ ["--tone" as string]: KINDS[key].color }} aria-hidden>
                    <Icon />
                  </span>
                  {label}
                </button>
              </li>
            ))}
          </ul>
          <button type="button" className="dy-add" onClick={() => openAdd()} data-testid="button-commit-add">
            <Plus aria-hidden />
            أضف التزام
          </button>
          {/* 28 Nov 2026: the statement (a trial) finds his repeating payments for him, here as on «صرفي». */}
          <StatementTrial line="نلقى اشتراكاتك وفواتيرك المتكررة منه، حتى الاشتراك اللي ناسيه وتبي تلغيه." onOpen={() => setStatement(true)} testId="button-commit-statement" />
        </section>
      ) : (
        // 1. The answer: what it all comes to a month, by kind, and what could be kept.
        <section className="dy-plate cm2-plate" aria-live="polite" data-testid="commit-plate">
          <p className="dy-plate-label">تدفع بالشهر</p>
          <p className="dy-plate-figure">
            <span data-testid="sum-month">{money(Math.round(sums.month))}</span>
            <small>ريال</small>
          </p>
          <p className="dy-plate-sub">
            <span data-testid="sum-year">{money(Math.round(sums.year))}</span> ريال بالسنة
          </p>
          {parts.length > 1 ? (
            <div className="dy-disc" data-testid="commit-ring">
              <SpendDonut parts={parts} totalLabel="بالشهر" onPick={(key) => setKindPick(key as Kind | null)} />
            </div>
          ) : null}
          {canSave > 0 ? (
            <button type="button" className="cm2-can" onClick={toList} data-testid="commit-can-save">
              <BackCoin />
              <span>
                تقدر توفّر لغاية <b>{money(canSave)}</b> ريال بالسنة
              </span>
              <ChevronLeft aria-hidden />
            </button>
          ) : withTalk > 0 ? (
            <button type="button" className="cm2-can is-talk" onClick={toList} data-testid="commit-can-save">
              <MessageSquareText aria-hidden />
              <span>{withTalk === 1 ? "التزام واحد فيه مجال تخفّضه" : withTalk === 2 ? "التزامين فيهم مجال تخفّضهم" : `${withTalk} التزامات فيها مجال تخفّضها`}</span>
              <ChevronLeft aria-hidden />
            </button>
          ) : null}
          {saved > 0 ? (
            <p className="cm2-saved" data-testid="commit-saved">
              <TrendingDown aria-hidden />
              <span>
                وفّرت مع ريال+ <b>{money(Math.round(saved))}</b> ريال بالسنة
              </span>
            </p>
          ) : null}
          <button type="button" className="dy-add" onClick={() => openAdd()} data-testid="button-commit-add">
            <Plus aria-hidden />
            أضف التزام
          </button>
          {/* 28 Nov 2026: the statement (a trial) finds his repeating payments for him, here as on «صرفي». */}
          <StatementTrial line="نلقى اشتراكاتك وفواتيرك المتكررة منه، حتى الاشتراك اللي ناسيه وتبي تلغيه." onOpen={() => setStatement(true)} testId="button-commit-statement" />
        </section>
      )}

      {/* 2. What falls due: the fourteen days, and each payment in them. A late one asks whether he paid. */}
      {active.some((c) => c.next || c.endsOn) || undated.length > 0 ? (
        <section className="dy-card cm2-box" aria-labelledby="cm-next-t" data-testid="commit-next">
          {/* 28 Nov 2026 (the owner: «ما يكون مفتوح على الأيام على طول… إذا ضغطت عليه ينزل»): closed, the box is one
              line that says what is coming; the arrow on the left lowers the days and the payments. A late payment
              opens it by itself, since it asks him something. */}
          <div className="dy-card-head">
            <span className="dy-card-icon" aria-hidden>
              <CalendarClock />
            </span>
            <div>
              <h2 id="cm-next-t">مواعيد دفعاتك</h2>
              <p data-testid="commit-next-line">{nextLine}</p>
            </div>
            <button type="button" className={`dy-info${nextOpen ? " is-open" : ""}`} onClick={() => setNextOpen(!nextOpen)} aria-expanded={nextOpen} aria-controls="cm-next-body" aria-label={nextOpen ? "اطوِ المواعيد" : "شوف المواعيد"} data-testid="button-commit-next-toggle">
              <ChevronDown aria-hidden />
            </button>
          </div>
          {undated.length > 0 ? (
            <button type="button" className="cd-ask" onClick={() => setDating(true)} data-testid="button-commit-dates">
              <span data-testid="commit-undated">
                {undated.length === 1 ? "التزام واحد" : undated.length === 2 ? "التزامين" : `${undated.length} التزامات`} بدون موعد
              </span>
              <b>
                حدّد المواعيد <ChevronLeft aria-hidden />
              </b>
            </button>
          ) : null}
          <div id="cm-next-body" hidden={!nextOpen} className="cm2-next-body">
          {/* 28 Nov 2026 (the owner's pick, «شهر فاتح بالمبالغ»): a light month under its own name, the weekdays over it,
              each payment's amount under its day, the biggest day filled dark, and the month's total under it. The
              arrows move a month at a time; a later month shows the payments as they will repeat. */}
          <div className="mc" data-testid="commit-month">
            <div className="mc-head">
              <b data-testid="commit-month-name">
                {MONTH_SHORT[view.month]} {view.year}
              </b>
              <span>
                <button type="button" onClick={() => setMonthAt((n) => Math.max(0, n - 1))} disabled={monthAt === 0} aria-label="الشهر اللي قبل" data-testid="button-month-prev">
                  <ChevronRight aria-hidden />
                </button>
                <button type="button" onClick={() => setMonthAt((n) => Math.min(11, n + 1))} disabled={monthAt === 11} aria-label="الشهر اللي بعد" data-testid="button-month-next">
                  <ChevronLeft aria-hidden />
                </button>
              </span>
            </div>
            <ol className="mc-week" aria-hidden>
              {["س", "ح", "ن", "ث", "ر", "خ", "ج"].map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ol>
            <ol className="mc-grid" aria-label={`أيام ${MONTH_SHORT[view.month]}`}>
              {view.cells.map((d) => (
                <li key={d.date} className={`${d.date === today ? "is-today " : ""}${d.sum > 0 || d.count > 0 ? "has-pay " : ""}${d.sum > 0 && d.sum === view.top ? "is-top " : ""}${d.out ? "is-out" : ""}`} data-testid={`cal-${d.date}`} aria-label={`${dateAr(d.date)}${d.count > 0 ? `، ${d.count === 1 ? "دفعة" : `${d.count} دفعات`}${d.sum > 0 ? `، ${money(d.sum)} ريال` : ""}` : ""}`}>
                  <b aria-hidden>{d.day}</b>
                  {d.sum > 0 ? <small aria-hidden>{money(Math.round(d.sum))}</small> : null}
                </li>
              ))}
            </ol>
            <p className="mc-total" data-testid="commit-month-total">
              <span>مجموع {MONTH_SHORT[view.month]}</span>
              <b>{money(Math.round(view.total))} ريال</b>
            </p>
          </div>
          {monthRows.length === 0 ? (
            <p className="cm2-note">ما عليك دفعات في الـ30 يوم الجاية.</p>
          ) : (
            <ul className="cm2-list">
              {monthRows.map((r) => (
                <li key={r.key} className={`cm2-up${r.daysLeft < 0 ? " is-late" : ""}`} data-testid={`up-${r.key}`}>
                  <CommitSign c={r.item} />
                  <div className="cm2-main">
                    <b>{r.item.name}</b>
                    <span className="cm2-when">{r.kind === "ends" ? `نهاية التجربة أو العقد · ${daysAr(r.daysLeft)}` : `${daysAr(r.daysLeft)} · ${dateAr(r.date)}`}</span>
                  </div>
                  <p className="cm2-amt">
                    <b>{money(amountOf(r.item))}</b>
                    <small>ريال</small>
                  </p>
                  {r.kind === "ends" ? (
                    <div className="cm2-act">
                      <KButton size="row" variant="secondary" onClick={() => setCancelling(r.item)}>
                        كيف ألغيه
                      </KButton>
                    </div>
                  ) : r.daysLeft < 0 ? (
                    <div className="cm2-act">
                      <span>هل دفعته؟</span>
                      <KButton size="row" variant="secondary" onClick={() => askPaid(r.item)} testId={`button-paid-${r.item.id}`}>
                        <Check aria-hidden />
                        دفعته
                      </KButton>
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
          </div>
        </section>
      ) : null}

      {/* 3. The list: a sign, a name, an amount, and under it the one thing that would make it cost less. */}
      {state.items.length > 0 ? (
        <section className="dy-card cm2-box" id="cm-list" aria-labelledby="cm-all-t" data-testid="commit-all">
          {saveable.length > 0 ? (
            <>
              <div className="dy-card-head">
                <span className="dy-card-icon" aria-hidden>
                  <TrendingDown />
                </span>
                <h2 id="cm-save-t">
                  تقدر توفّر فيها <small className="cm2-count">{saveable.length}</small>
                </h2>
                <span />
              </div>
              <ul className="cmsv-list" aria-labelledby="cm-save-t" data-testid="commit-saveable">
                {saveable.map(({ c, best, talk, sure, waiting }) => (
                  <li key={c.id} className={`cmsv${best || sure != null ? "" : " is-talk"}`} data-testid={`row-${c.id}`}>
                    <CommitSign c={c} />
                    <div className="cmsv-main">
                      <b>{c.name}</b>
                      <span>
                        {money(amountOf(c))} ريال · {everyLabel(c.every)}
                        {c.left != null ? ` · ${leftAr(c.left)}` : ""}
                      </span>
                      <strong>{best ? `وفّر ${money(wholeRiyals(best.yearly as number))} ريال بالسنة` : sure != null ? `وفّر لغاية ${money(wholeRiyals(sure))} ريال بالسنة` : waiting ? "سؤال واحد ونشوف لك الأرخص" : talk ? "رسالة تفاوض جاهزة" : "طرق تدفع أقل"}</strong>
                    </div>
                    <button type="button" className="cm-more" onClick={() => setMenu(c)} aria-label={`خيارات ${c.name}`} data-testid={`more-${c.id}`}>
                      <MoreVertical aria-hidden />
                    </button>
                    {best ? (
                      <button type="button" className="cmsv-go" onClick={() => setAlts(c)} data-testid={`hint-${c.id}`}>
                        شوف الأرخص <ChevronLeft aria-hidden />
                      </button>
                    ) : talk ? (
                      <button type="button" className="cmsv-go" onClick={() => (setTalkingId(c.id), trackEvent("talk_open", { kind: talkKind(c) ?? "", from: "row" }))} data-testid={`talk-${c.id}`}>
                        فاوض <ChevronLeft aria-hidden />
                      </button>
                    ) : (
                      <button type="button" className="cmsv-go" onClick={() => setWays(c)} data-testid={`ways-${c.id}`}>
                        خفّضه <ChevronLeft aria-hidden />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </>
          ) : null}
          {rest.length > 0 || saveable.length === 0 ? (
          <div className="dy-card-head">
            <span className="dy-card-icon" aria-hidden>
              <ListChecks />
            </span>
            <h2 id="cm-all-t">
              {saveable.length > 0 ? "الباقي" : pick ? KINDS[pick].label : "التزاماتك"} <small className="cm2-count">{rest.length}</small>
            </h2>
            <span />
          </div>
          ) : null}
          {active.length === 0 ? (
            <p className="cm2-note">ما عندك التزام نشط.</p>
          ) : (
            <ul className="cm2-list" data-testid="commit-rest">
              {rest.map(({ c }) => {
                const left = c.next ? daysBetween(today, c.next) : null;
                // 28 Nov 2026 (the owner: «اقتراح البطاقة خليه يظهر… أهم شي مرتب ومريح للعين»): the card to pay it with,
                // as one quiet line under the row, with no box around it.
                const hint = hintOf(c, state.items, pay, today);
                // «سعرك الأقل» for a plan we know and found nothing cheaper for; a small card hint is not shown here.
                // Not for a company whose price here is a store's own: what its own site asks was not read.
                const lowest = !!c.ref && c.ref.type !== "card" && c.ref.type !== "bill" && !(c.ref.type === "service" && storePriced(c.ref.service));
                return (
                  <li key={c.id} className="cm2-row" data-testid={`row-${c.id}`}>
                    <CommitSign c={c} />
                    <div className="cm2-main">
                      <b>{c.name}</b>
                      <span>
                        {everyLabel(c.every)}
                        {c.left != null ? (
                          <>
                            {" · "}
                            <span data-testid={`left-${c.id}`}>{leftAr(c.left)}</span>
                          </>
                        ) : null}
                        {c.next && left != null ? (
                          <>
                            {" · "}
                            <span className={`cm2-when${left < 0 ? " is-late" : ""}`} title={dateAr(c.next)} data-testid={`next-${c.id}`}>
                              {daysAr(left)}
                            </span>
                          </>
                        ) : null}
                        {lowest ? (
                          <>
                            {" · "}
                            <span className="cm2-low" data-testid={`none-${c.id}`}>
                              سعرك الأقل <Check aria-hidden />
                            </span>
                          </>
                        ) : null}
                      </span>
                      {c.variable ? <span>متوسط آخر 3 أشهر</span> : null}
                      {hint?.kind === "card" ? (
                        <span className="cm2-paywith" data-testid={`hint-${c.id}`}>
                          <CreditCard aria-hidden />
                          {hint.textAr}
                        </span>
                      ) : null}
                    </div>
                    <p className="cm2-amt">
                      <b>{money(amountOf(c))}</b>
                      <small>ريال</small>
                    </p>
                    <button type="button" className="cm-more" onClick={() => setMenu(c)} aria-label={`خيارات ${c.name}`} data-testid={`more-${c.id}`}>
                      <MoreVertical aria-hidden />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {off.length > 0 && !pick ? (
            <>
              <h3 className="cm2-off-title">غير نشط</h3>
              <ul className="cm2-list" data-testid="commit-off">
                {off.map((c) => (
                  <li key={c.id} className="cm2-row is-off" data-testid={`row-${c.id}`}>
                    <CommitSign c={c} />
                    <div className="cm2-main">
                      <b>{c.name}</b>
                      <span>
                        {isOver(c) && c.status === "active" ? "خلصت دفعاته" : c.status === "paused" ? "موقوف مؤقتاً" : "ملغي"}، {everyLabel(c.every)}
                      </span>
                    </div>
                    <p className="cm2-amt">
                      <b>{money(amountOf(c))}</b>
                      <small>ريال</small>
                    </p>
                    <button type="button" className="cm-more" onClick={() => setMenu(c)} aria-label={`خيارات ${c.name}`} data-testid={`more-${c.id}`}>
                      <MoreVertical aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </section>
      ) : null}

      <p className="dy-device" data-testid="commit-device" data-where={!kept ? "nowhere" : inAccount ? "account" : "device"}>
        {!kept
          ? "متصفحك ما سمح لنا نحفظ. التزاماتك بتروح لما تقفل الصفحة."
          : inAccount
            ? "التزاماتك محفوظة في حسابك: تلقاها لو غيّرت جهازك. ما يشوفها غيرك، وما نشاركها مع أحد."
            : "التزاماتك محفوظة في هالجهاز بس، وتروح لو مسحت بيانات المتصفح. ما يشوفها غيرك، وما نشاركها مع أحد."}
      </p>

      {sheets}
    </div>
  );
}

function MenuItem({ icon, label, onClick, testId }: { icon: React.ReactNode; label: string; onClick: () => void; testId: string }) {
  return (
    <li>
      <button type="button" className="cm-menu-item" onClick={onClick} data-testid={testId}>
        {icon}
        <span>{label}</span>
      </button>
    </li>
  );
}

// ------------------------------------------------------------------ adding

function AddSheet({ open, onOpenChange, start, cards, have, onAdd }: { open: boolean; onOpenChange: (v: boolean) => void; start: { mode: "list" | "manual"; group?: string }; cards: FeeCard[]; have: Commitment[]; onAdd: (list: Commitment[], source: "list" | "manual") => void }) {
  const [mode, setMode] = useState<"list" | "manual">("list");
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState("mobile");
  const [added, setAdded] = useState<string[]>([]);
  const [draft, setDraft] = useState<Commitment>(() => blank({ name: "", amount: 0 }));
  const [amountText, setAmountText] = useState("");
  const [missing, setMissing] = useState(false);
  const list = useMemo(readyList, []);
  const groups = useMemo(() => [...new Map(list.map((r) => [r.group, r.groupAr])).entries()], [list]);

  useEffect(() => {
    if (!open) return;
    setMode(start.mode);
    setQuery("");
    setGroup(start.group ?? "mobile");
    setAdded([]);
    setDraft(blank({ name: "", amount: 0 }));
    setAmountText("");
    setMissing(false);
  }, [open]);

  const q = query.trim().toLowerCase();
  const shown = q.length >= 2 ? list.filter((r) => r.name.toLowerCase().includes(q) || r.brand.toLowerCase().includes(q)) : list.filter((r) => r.group === group);
  const isThere = (r: Ready) => added.includes(r.key) || have.some((c) => c.status === "active" && JSON.stringify(c.ref) === JSON.stringify(r.ref));

  const saveManual = () => {
    const amount = toAmount(amountText);
    if (!draft.name.trim() || amount == null) return setMissing(true);
    onAdd([{ ...draft, name: draft.name.trim(), amount, history: draft.variable ? [{ month: riyadhNow().slice(0, 7), amount }] : [] }], "manual");
    onOpenChange(false);
  };

  return (
    <KSheet
      open={open}
      onOpenChange={onOpenChange}
      title="أضف التزام"
      foot={
        mode === "manual" ? (
          <KButton block onClick={saveManual} testId="button-commit-save">
            أضف الالتزام
          </KButton>
        ) : (
          <KButton block variant={added.length > 0 ? "primary" : "secondary"} onClick={() => onOpenChange(false)} testId="button-commit-done">
            {added.length > 0 ? `تم (${added.length})` : "إغلاق"}
          </KButton>
        )
      }
    >
      <div className="k-chips k-chips--row dy-modes" role="radiogroup" aria-label="طريقة الإضافة">
        <KChip as="radio" chosen={mode === "list"} onClick={() => setMode("list")} testId="chip-add-list">
          من القائمة
        </KChip>
        <KChip as="radio" chosen={mode === "manual"} onClick={() => setMode("manual")} testId="chip-add-manual">
          يدوي
        </KChip>
      </div>
      {mode === "list" ? (
        <>
          <KSearch value={query} onChange={setQuery} placeholder="stc، Netflix، شاهد…" label="ابحث في القائمة" testId="input-ready-search" />
          {q.length < 2 ? (
            <div className="k-chips" role="radiogroup" aria-label="النوع">
              {groups.map(([key, label]) => (
                <KChip key={key} as="radio" chosen={group === key} onClick={() => setGroup(key)} testId={`chip-group-${key}`}>
                  {label}
                </KChip>
              ))}
            </div>
          ) : null}
          {shown.length === 0 ? <p className="k-text-2">ما لقيناه في القائمة. أضفه يدوي.</p> : null}
          <ul className="cm-list">
            {shown.map((r) => {
              const there = isThere(r);
              return (
                <li key={r.key}>
                  <button
                    type="button"
                    className={`cm-ready${there ? " is-added" : ""}`}
                    disabled={there}
                    onClick={() => {
                      onAdd([fromReady(r)], "list");
                      setAdded((a) => [...a, r.key]);
                    }}
                    data-testid={`ready-${r.key}`}
                  >
                    <CommitSign c={{ ref: r.ref, name: r.brand }} size={36} />
                    <span className="cm-ready-name">
                      {r.name}
                      {/* A price that is a store's own, not the company's own site's, says so. */}
                      {r.ref.type === "service" && storePriced(r.ref.service) ? " · سعر متجر آبل" : ""}
                    </span>
                    <span className="cm-amount">
                      {r.from ? "من " : ""}
                      {money(r.price)} ريال بالشهر
                    </span>
                    {there ? <Check aria-hidden /> : <Plus aria-hidden />}
                    <span className="sr-only">{there ? "انضاف" : "أضفه"}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          <p className="dy-form-lead">الأسعار من صفحات الشركات نفسها. لو سعرك غير، عدّله بعد الإضافة.</p>
        </>
      ) : (
        <CommitFields draft={draft} amountText={amountText} onAmount={setAmountText} onChange={setDraft} cards={cards} missing={missing} quick />
      )}
    </KSheet>
  );
}

/** A commitment's fields: its name, amount, repeat, next payment, how it is paid, and when a trial or contract ends. */
function CommitFields({ draft, amountText, onAmount, onChange, cards, missing, quick = false }: { draft: Commitment; amountText: string; onAmount: (v: string) => void; onChange: (c: Commitment) => void; cards: FeeCard[]; missing: boolean; quick?: boolean }) {
  const nameBad = missing && !draft.name.trim();
  const amountBad = missing && toAmount(amountText) == null;
  const helper = /عامل|شغال|شغّال|سائق|سواق|خادم|مربي/.test(draft.name) || (draft.ref?.type === "bill" && draft.ref.bill === "help");
  return (
    <div className="dy-form">
      {quick ? (
        <div className="k-chips" role="group" aria-label="أسماء جاهزة">
          {QUICK_NAMES.map((n) => (
            <KChip key={n.name} chosen={draft.name === n.name} onClick={() => onChange({ ...draft, name: n.name, every: n.every ?? "month", variable: n.variable === true, ...(n.bill ? { ref: { type: "bill" as const, bill: n.bill } } : { ref: undefined }) })} testId={`chip-name-${n.name}`}>
              {n.name}
            </KChip>
          ))}
        </div>
      ) : null}
      <label className={`dy-field${nameBad ? " is-bad" : ""}`}>
        <span>الاسم</span>
        <span className="dy-input">
          <input value={draft.name} onChange={(e) => onChange({ ...draft, name: e.target.value })} placeholder="النادي، الإيجار، اشتراك…" maxLength={60} data-testid="input-commit-name" aria-invalid={nameBad} />
        </span>
        {nameBad ? <span className="dy-bad">اكتب الاسم</span> : null}
        {helper ? <span className="cm-note">المبلغ والموعد يكفون. لا تكتب اسم العاملة أو العامل ولا رقم الإقامة.</span> : null}
      </label>
      <label className={`dy-field${amountBad ? " is-bad" : ""}`}>
        <span>{draft.variable ? "مبلغ هذا الشهر" : "المبلغ"}</span>
        <span className="dy-input">
          <input inputMode="decimal" value={amountText} onChange={(e) => onAmount(e.target.value)} placeholder="0" data-testid="input-commit-amount" aria-invalid={amountBad} />
          <small>ريال</small>
        </span>
        {amountBad ? <span className="dy-bad">اكتب المبلغ</span> : null}
      </label>
      <div className="k-chips">
        <KChip chosen={draft.variable} onClick={() => onChange({ ...draft, variable: !draft.variable })} testId="chip-commit-variable">
          المبلغ يتغير كل شهر
        </KChip>
      </div>
      <div className="dy-field" role="group" aria-label="التكرار">
        <span>التكرار</span>
        <div className="k-chips">
          {EVERY.map((e) => (
            <KChip key={e.key} as="radio" chosen={draft.every === e.key} onClick={() => onChange({ ...draft, every: e.key as Every })} testId={`chip-every-${e.key}`}>
              {e.label}
            </KChip>
          ))}
        </div>
      </div>
      <label className="dy-field">
        <span>موعد الدفع الجاي (اختياري)</span>
        <span className="dy-input">
          <input type="date" value={draft.next ?? ""} onChange={(e) => onChange({ ...draft, next: /^\d{4}-\d{2}-\d{2}$/.test(e.target.value) ? e.target.value : null })} data-testid="input-commit-next" />
        </span>
      </label>
      {/* 30 Nov 2026 (the owner: «دفعات تابي وتمارا اللي تنتهي بعد كم شهر، وخلّه يحط كم باقي له دفعة»): an instalment
          plan says how many payments it has left, and why it is asked. */}
      <label className="dy-field">
        <span>كم دفعة باقية؟ (للأقساط فقط، اختياري)</span>
        <span className="dy-input">
          <input
            inputMode="numeric"
            value={draft.left != null ? String(draft.left) : ""}
            onChange={(e) => {
              const digits = e.target.value.replace(/[^0-9]/g, "");
              onChange({ ...draft, left: digits === "" ? undefined : Math.min(LEFT_MAX, Number(digits)) });
            }}
            placeholder="مثلاً 3"
            data-testid="input-commit-left"
          />
          <small>دفعة</small>
        </span>
        <span className="cm-note" data-testid="commit-left-note">
          {draft.left != null && draft.left > 0 && draft.next
            ? `آخر دفعة ${dateAr(lastFrom(draft.next, draft.every, draft.left))}/${lastFrom(draft.next, draft.every, draft.left).slice(0, 4)} وبعدها يطلع من التزاماتك لحاله.`
            : "لأقساط تابي وتمارا والأجهزة: نعرف متى تخلص، وما نحسبها عليك بعد آخر دفعة."}
        </span>
      </label>
      <div className="dy-field" role="group" aria-label="طريقة الدفع">
        <span>طريقة الدفع</span>
        <div className="k-chips">
          {cards.map((c) => (
            <KChip key={c.id} as="radio" chosen={payCardId(draft.pay) === c.id} onClick={() => onChange({ ...draft, pay: `card:${c.id}` as PayBy })} testId={`chip-pay-card-${c.id}`}>
              {c.name}
            </KChip>
          ))}
          {PAY_WAYS.map((p) => (
            <KChip key={p.key} as="radio" chosen={draft.pay === p.key} onClick={() => onChange({ ...draft, pay: p.key })} testId={`chip-pay-${p.key}`}>
              {p.label}
            </KChip>
          ))}
        </div>
      </div>
      <label className="dy-field">
        <span>نهاية التجربة المجانية أو العقد (اختياري)</span>
        <span className="dy-input">
          <input type="date" value={draft.endsOn ?? ""} onChange={(e) => onChange({ ...draft, endsOn: /^\d{4}-\d{2}-\d{2}$/.test(e.target.value) ? e.target.value : null })} data-testid="input-commit-ends" />
        </span>
      </label>
    </div>
  );
}

function EditSheet({ item, cards, onClose, onSave, onDelete }: { item: Commitment | null; cards: FeeCard[]; onClose: () => void; onSave: (c: Commitment) => void; onDelete: (c: Commitment) => void }) {
  const [draft, setDraft] = useState<Commitment | null>(null);
  const [amountText, setAmountText] = useState("");
  const [missing, setMissing] = useState(false);
  const [sure, setSure] = useState(false);
  useEffect(() => {
    setDraft(item);
    setAmountText(item ? String(item.variable && item.history.length > 0 ? item.history[item.history.length - 1]!.amount : item.amount) : "");
    setMissing(false);
    setSure(false);
  }, [item]);
  if (!item || !draft) return null;
  const save = () => {
    const amount = toAmount(amountText);
    if (!draft.name.trim() || amount == null) return setMissing(true);
    const month = riyadhNow().slice(0, 7);
    onSave({ ...draft, name: draft.name.trim(), amount, history: draft.variable ? [...draft.history.filter((h) => h.month !== month), { month, amount }] : draft.history });
    onClose();
  };
  return (
    <KSheet
      open
      onOpenChange={(v) => !v && onClose()}
      title="عدّل الالتزام"
      foot={
        <>
          <KButton block onClick={save} testId="button-commit-save">
            احفظ التعديل
          </KButton>
          {sure ? (
            <KButton block variant="secondary" onClick={() => (onDelete(item), onClose())} testId="button-commit-delete-sure">
              متأكد؟ احذفه نهائياً
            </KButton>
          ) : (
            <KButton variant="link" onClick={() => setSure(true)} testId="button-commit-delete">
              احذف الالتزام
            </KButton>
          )}
        </>
      }
    >
      {draft.variable && draft.history.length > 0 ? (
        <p className="dy-form-lead">
          المتوسط المحسوب: <b>{money(amountOf(draft))} ريال</b> من آخر {Math.min(3, draft.history.length) === 1 ? "شهر" : Math.min(3, draft.history.length) === 2 ? "شهرين" : "3 أشهر"} أدخلتها.
        </p>
      ) : null}
      <CommitFields draft={draft} amountText={amountText} onAmount={setAmountText} onChange={setDraft} cards={cards} missing={missing} />
    </KSheet>
  );
}

/** A changing amount: what he paid this time, before the day moves on. */
function PaidSheet({ item, onClose, onPaid }: { item: Commitment | null; onClose: () => void; onPaid: (c: Commitment, amount: number) => void }) {
  const [text, setText] = useState("");
  const [bad, setBad] = useState(false);
  useEffect(() => {
    setText("");
    setBad(false);
  }, [item]);
  if (!item) return null;
  return (
    <KSheet
      open
      onOpenChange={(v) => !v && onClose()}
      title={`كم دفعت على ${item.name}؟`}
      foot={
        <KButton
          block
          onClick={() => {
            const amount = toAmount(text);
            if (amount == null) return setBad(true);
            onPaid(item, amount);
            onClose();
          }}
          testId="button-paid-save"
        >
          علّمه مدفوع
        </KButton>
      }
    >
      <label className={`dy-field${bad ? " is-bad" : ""}`}>
        <span>مبلغ هذي الدفعة</span>
        <span className="dy-input">
          <input inputMode="decimal" value={text} onChange={(e) => setText(e.target.value)} placeholder={String(amountOf(item))} data-testid="input-paid-amount" />
          <small>ريال</small>
        </span>
        {bad ? <span className="dy-bad">اكتب المبلغ</span> : null}
      </label>
    </KSheet>
  );
}

// ------------------------------------------------------------------ how to cancel

/**
 * The steps, never the act: we cancel nothing for him. A subscription bought through the phone's store is cancelled
 * in the phone, not at the service; those steps are Apple's and Google's own, read from their help pages on
 * 26 Nov 2026 and linked beside them. For a company whose own steps have not been read, the page says where the
 * cancelling is done and links the company, and gives no steps of its own making.
 */
const APPLE_HELP = "https://support.apple.com/en-us/118428";
const GOOGLE_HELP = "https://support.google.com/googleplay/answer/7018481";

function CancelSheet({ item, onClose, onCancelled }: { item: Commitment | null; onClose: () => void; onCancelled: (c: Commitment) => void }) {
  if (!item) return null;
  const brand = brandOfCommit(item);
  return (
    <KSheet
      open
      onOpenChange={(v) => !v && onClose()}
      title={`كيف ألغي ${item.name}`}
      foot={
        <div className="cm-did" data-testid="cancel-ask">
          <b>هل ألغيته؟</b>
          <KButton block onClick={() => (onCancelled(item), onClose())} testId="button-cancelled-yes">
            نعم، ألغيته
          </KButton>
          <KButton block variant="secondary" onClick={onClose} testId="button-cancelled-no">
            لسا
          </KButton>
        </div>
      }
    >
      {item.pay === "apple" ? (
        <>
          <p className="dy-form-lead">تدفعه عبر متجر أبل، فإلغاؤه من إعدادات الآيفون، مو من الخدمة نفسها:</p>
          <ol className="cm-steps" data-testid="cancel-steps">
            <li>افتح «الإعدادات» واضغط على اسمك.</li>
            <li>اضغط «الاشتراكات».</li>
            <li>اختر الاشتراك.</li>
            <li>اضغط «إلغاء الاشتراك». ممكن تحتاج تنزل تحت عشان تلقاه.</li>
          </ol>
          <p className="dy-form-lead">لو ما لقيت زر الإلغاء، فالاشتراك ملغي من قبل.</p>
          <Source href={APPLE_HELP} label="الخطوات من صفحة دعم أبل" />
        </>
      ) : item.pay === "google" ? (
        <>
          <p className="dy-form-lead">تدفعه عبر قوقل بلاي، فإلغاؤه من قوقل بلاي، مو من الخدمة نفسها:</p>
          <ol className="cm-steps" data-testid="cancel-steps">
            <li>افتح صفحة «الاشتراكات» في قوقل بلاي.</li>
            <li>اختر الاشتراك.</li>
            <li>اضغط «إلغاء الاشتراك».</li>
            <li>كمّل اللي يطلع لك على الشاشة.</li>
          </ol>
          <p className="dy-form-lead">حذف التطبيق من الجوال ما يلغي الاشتراك.</p>
          <Source href={GOOGLE_HELP} label="الخطوات من صفحة مساعدة قوقل بلاي" />
        </>
      ) : item.ref?.type === "card" ? (
        <p className="dy-form-lead" data-testid="cancel-steps">
          رسوم البطاقة تتوقف لما تلغي البطاقة نفسها من بنكها.
        </p>
      ) : brand ? (
        <>
          <p className="dy-form-lead" data-testid="cancel-steps">
            الإلغاء من حسابك عند {brand.nameAr}، من موقعهم أو تطبيقهم. خطواتهم ما قرأناها من صفحتهم بعد، فما نكتب لك خطوات من عندنا.
          </p>
          <Source href={brand.source} label={`صفحة ${brand.nameAr}`} />
          <p className="dy-form-lead">لو اشتركت من داخل التطبيق على الجوال، غيّر «طريقة الدفع» في التعديل إلى متجر أبل أو قوقل بلاي، ونوريك خطواته.</p>
        </>
      ) : (
        <p className="dy-form-lead" data-testid="cancel-steps">
          الإلغاء يكون مع الجهة نفسها. لو اشتركت من داخل تطبيق على الجوال، غيّر «طريقة الدفع» في التعديل إلى متجر أبل أو قوقل بلاي، ونوريك خطواته.
        </p>
      )}
    </KSheet>
  );
}

function Source({ href, label }: { href: string; label: string }) {
  if (!href) return null;
  return (
    <a className="k k-link" href={href} target="_blank" rel="noopener noreferrer">
      {label}
      <ExternalLink aria-hidden />
    </a>
  );
}

// ------------------------------------------------------------------ cheaper alternatives, and the ways down

function AltSheet({ item, all, today, onClose, onMove, onTalk }: { item: Commitment | null; all: Commitment[]; today: string; onClose: () => void; onMove: (c: Commitment, a: Alternative) => void; onTalk: (c: Commitment) => void }) {
  const list = useMemo(() => (item ? alternativesOf(item, all, today) : []), [item, all, today]);
  // 28 Nov 2026 (the owner's pick): «وش يهمك؟» first, then the alternatives in his order, with the way back to the
  // question on the left. Asked only when there is something to choose between: both kinds of term in the list.
  const mixed = list.length > 1 && list.some((a) => a.term === "long") && list.some((a) => a.term !== "long");
  const [wants, setWants] = useState<AltWant[]>(["cheap"]);
  const [asking, setAsking] = useState(true);
  useEffect(() => {
    setWants(["cheap"]);
    setAsking(true);
  }, [item?.id]);
  if (!item) return null;
  const rows = orderAlternatives(list, mixed ? wants : []);
  // The oldest reading among the alternatives on the sheet: the line never claims a newer day than its oldest price.
  const readOn = oldestRead(list);
  // 29 Nov 2026: a phone plan at another company means moving his number; what CST's rules say of it is under the list.
  const his = operatorOf(item);
  const porting = item.ref?.type === "mobile" && list.some((a) => a.apply?.ref?.type === "mobile" && MOBILE_PLANS.find((p) => p.id === (a.apply?.ref as { plan: string }).plan)?.brand !== his);
  const toggle = (w: AltWant) => setWants((now) => (now.includes(w) ? now.filter((x) => x !== w) : [...now, w]));
  const WANTS: { key: AltWant; title: string; line: string; Icon: typeof Tag }[] = [
    { key: "cheap", title: "أقل سعر", line: "الأكثر توفير بالسنة أول", Icon: Tag },
    { key: "free", title: "بدون التزام طويل", line: "دفع شهري، بدون عقد سنة", Icon: Unlock },
  ];
  return (
    <KSheet open onOpenChange={(v) => !v && onClose()} title={`بدائل أرخص: ${item.name}`} line={`تدفع الحين ${money(Math.round(yearlyOf(item)))} ريال بالسنة.`}>
      {mixed && asking ? (
        <div className="aw" data-testid="alt-wants">
          <p className="aw-lead">
            <b>وش يهمك؟</b> اختر واحد أو أكثر، ونرتّب لك البدائل عليها.
          </p>
          {WANTS.map(({ key, title, line, Icon }) => (
            <button key={key} type="button" role="checkbox" aria-checked={wants.includes(key)} className={`aw-opt${wants.includes(key) ? " is-on" : ""}`} onClick={() => toggle(key)} data-testid={`alt-want-${key}`}>
              <span className="aw-tick" aria-hidden>
                {wants.includes(key) ? <Check /> : null}
              </span>
              <span>
                <b>{title}</b>
                <small>{line}</small>
              </span>
              <Icon aria-hidden />
            </button>
          ))}
          {/* Named, not offered: we do not hold the branches' places or a grade for each plan yet. */}
          {[
            ["قريب مني", "نحتاج مواقع الفروع أول"],
            ["نفس مستوى اشتراكي", "نحتاج تصنيف كل باقة أول"],
          ].map(([title, line]) => (
            <button key={title} type="button" className="aw-opt" disabled>
              <span className="aw-tick" aria-hidden />
              <span>
                <b>{title}</b>
                <small>{line}</small>
              </span>
              <span className="aw-soon">قريباً</span>
            </button>
          ))}
          <KButton block disabled={wants.length === 0} onClick={() => (setAsking(false), trackEvent("alt_wants", { wants: wants.join("+") }))} testId="button-alt-show">
            ورّني البدائل
          </KButton>
        </div>
      ) : (
        <>
          {mixed ? (
            <div className="aw-bar">
              <p>مرتّبة على: {WANTS.filter((w) => wants.includes(w.key)).map((w) => w.title).join("، ")}</p>
              <button type="button" className="aw-change" onClick={() => setAsking(true)} data-testid="button-alt-filter">
                <SlidersHorizontal aria-hidden /> غيّر
              </button>
            </div>
          ) : null}
          <ul className="cm-list" data-testid="alt-list">
            {rows.map(({ alt: a, match }) => (
              <li key={a.key} className={`cm-alt${mixed && match ? " is-match" : ""}`} data-testid={`alt-${a.key}`}>
                <b>
                  {a.titleAr}
                  {mixed && match ? <span className="aw-badge">يطابق اختيارك</span> : null}
                </b>
                <p>{a.lineAr}</p>
                {a.yearly != null && a.yearly >= 1 ? <p className="cm-alt-save">وفّر {money(wholeRiyals(a.yearly))} ريال بالسنة</p> : null}
                <Source href={a.source} label="السعر من صفحة الشركة" />
                {a.apply ? (
                  <KButton size="row" variant="secondary" onClick={() => (onMove(item, a), onClose())} testId={`button-move-${a.key}`}>
                    بدّلت لها
                  </KButton>
                ) : null}
              </li>
            ))}
          </ul>
          {readOn ? <p className="dy-form-lead">الأسعار مقروءة من صفحات الشركات يوم {formatDate(readOn)}، وتتغير. تأكد من السعر قبل تبدّل.</p> : null}
          {porting ? (
            <p className="dy-form-lead" data-testid="alt-porting">
              {PORTING_NOTE_AR} <Source href={PORTING.url} label={`${PORTING.labelAr}، قرأناها يوم ${formatDate(PORTING.readOn)}`} />
            </p>
          ) : null}
          {/* 29 Nov 2026: he may rather stay where he is and ask for the price he sees here. */}
          {talkKind(item) ? (
            <div className="cmtk-stay" data-testid="alt-talk">
              <p>
                <b>تبي تبقى مع شركتك؟</b> اطلب منهم السعر اللي تشوفه هنا.
              </p>
              <KButton size="row" variant="secondary" onClick={() => onTalk(item)} testId="button-alt-talk">
                فاوضهم
              </KButton>
            </div>
          ) : null}
        </>
      )}
    </KSheet>
  );
}

/**
 * The ways to pay less for a home bill that has some. 29 Nov 2026 (the owner): electricity, water and the rent cannot
 * be brought down, so they are followed and have no sheet here (BILL_TYPES `followOnly`); what is left is the gym, whose
 * way is the offers his own cards carry at gyms.
 */
function WaysSheet({ item, today, onClose }: { item: Commitment | null; today: string; onClose: () => void }) {
  if (!item) return null;
  const bill = billOf(item);
  if (!bill || bill.followOnly) return null;
  return (
    <KSheet open onOpenChange={(v) => !v && onClose()} title={`طرق تدفع أقل: ${item.name}`}>
      {bill.fixes.length > 0 ? (
        <ul className="cm-list" data-testid="ways-list">
          {bill.fixes.map((f) => (
            <li key={f.id} className="cm-alt">
              <b>{f.titleAr}</b>
              <p>{f.lineAr}</p>
              {f.link ? <Source href={f.link.url} label={f.link.labelAr} /> : null}
              <Source href={f.source.url} label={f.source.nameAr} />
            </li>
          ))}
        </ul>
      ) : null}
      {bill.id === "gym" ? <GymCardOffers today={today} /> : null}
    </KSheet>
  );
}
