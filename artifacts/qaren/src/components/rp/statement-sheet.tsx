import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "wouter";
import { CalendarClock, Check, CreditCard, FileUp, ReceiptText, ShieldCheck, TriangleAlert } from "lucide-react";
import { getListCardsQueryKey, useListCards } from "@workspace/api-client-react";

import { Tour, startTour, type TourStep } from "@/components/home/tour";
import { KButton, KChip, KSheet } from "@/components/kit";
import { categoryIcon } from "@/components/rp/category-icon";
import { StatementPitch } from "@/components/rp/statement-pitch";
import { countViaName, trackEvent } from "@/lib/analytics";
import { LEFT_MAX, dateAr, lastFrom } from "@/lib/commitments";
import { DAILY_CATS, budgetOf, loadDaily, moneyAr, riyadhNow, type DailyCat, type DailyTx, type KnownStore } from "@/lib/daily";
import { SAMPLE_FIRST, SAMPLE_OFFERED, V4_HOME } from "@/lib/features";
import { askSampleStart, clearSampleFill, noteGuestStatement, noteSampleFill, sampleFilled, wasSignedIn } from "@/lib/guest";
import { loadAsked, loadChoice } from "@/lib/my-wallet";
import { shortCardName } from "@/lib/offer-words";
import { lastMonths, namesToAsk, readRows, readStatement, splitPayOf, summarize, type RecurEvery, type RecurKind, type Recurring, type StatementRead, type Verdict, type What } from "@/lib/statement";
import { aiOn, secondOpinion } from "@/lib/statement-ai";
import { applyBudget, applyCommitments, applyOps, applyWallet } from "@/lib/statement-apply";
import { hasContent, readLocalSaved } from "@/lib/saved-sync";
import { sampleGrid, sampleNowGrid } from "@/lib/statement-sample";
import { opsFrom, type PaidWith } from "@/lib/statement-ops";
import { paidMap } from "@/lib/statement-cards";
import { cardsMonthly, lineBrand, linesBack, needAr, startNeed } from "@/lib/statement-pitch";
import { BILLER_AR, COMMON_VIA, EXTRA_PICKS, billerOf, extraRows, extrasSum, guessesFor, knownVia, loadVia, newExtra, repick, saveVia, servicesVia, shown, splits, whatAr, whatOf, type Biller, type Extra } from "@/lib/statement-via";
import { nextOf, yearPaidOnce } from "@/lib/statement-commitments";
import { NEEDS, TYPICAL_NEED, TYPICAL_USE } from "@/lib/subs-catalog";
import { DAILY, WALLET } from "@/lib/site-tabs";
import { FileError, fileGrid, type FileProblem } from "@/lib/statement-file";

const KINDS: { key: RecurKind; label: string }[] = [
  { key: "sub", label: "اشتراك" },
  { key: "bill", label: "فاتورة" },
  { key: "rent", label: "إيجار" },
  { key: "loan", label: "قسط" },
];
const EVERY: { key: RecurEvery; label: string }[] = [
  { key: "month", label: "كل شهر" },
  { key: "quarter", label: "كل 3 شهور" },
  { key: "half", label: "كل 6 شهور" },
  { key: "year", label: "كل سنة" },
];

/**
 * «ارفع كشف حسابك» on «صرفي» (a trial, 26 Nov 2026): he picks his statement's file or pastes its rows, sees what we
 * read (a month's spending on each kind, and what repeats), and accepts either or both. The reading is
 * lib/statement.ts, in his browser; the file is never sent or kept.
 *
 * 28 Nov 2026 (the owner: «يرفع كشف حساب لآخر شهر أو شهرين أو 3 شهور… وندرب AI إنه يحلل البيانات هذه», then «make
 * sure the reading is smart and very good with no mistake»): the file may be the bank's own PDF or Excel
 * (lib/statement-file.ts), he chooses how many months back count, the reading is checked against the statement's
 * own running balance and the result of that check is shown, and the names of shops our rules do not know get a
 * second opinion from the language model (names only: lib/statement-ai.ts).
 *
 * 30 Nov 2026 (the owner, after reading his own statement: «خله أبسط… عقب ما يرفع كشف الحساب خلاص، بس طلع له كم
 * صرف، وتحت طبعا. بس اللي يظهر بالشاشة: تقدر توفّر كذا بالسنة، وتحتها كذا بالشهر…»): after the reading the sheet
 * opens on two things only, what he spends a month and what he could keep (components/rp/statement-pitch.tsx). All
 * the rest is under them, as it was: his spending by kind, what repeats, and at the foot the reading's own lines
 * (how many rows, the check against the balance, the promise about the file). A reading the balance does not bear
 * out is still said at the top. Before the file, the sheet asks for the file only: the months are chosen after the
 * reading, and pasting rows is one tap away.
 *
 * 30 Nov 2026 (the owner, the same day: «كشف الحساب… ما يطلع الالتزامات… ما يطلع العمليات والخسارة لكل عملية»): a
 * statement of one month shows its commitments too (a company that only sends bills or sells a subscription, seen
 * once; a service charged by use: lib/statement.ts), and the statement's purchases go into «صرفي» one by one
 * (lib/statement-ops.ts), where each is valued against his cards. He says once which card the statement is.
 *
 * 30 Nov 2026 (the other owner, of her own statement: four rows called «آبل», and «أنا مشتركة في ثلاث أشياء مختلفة
 * بآبل… نعرف وش هي الالتزامات هذه»; and of a phone bill that carries OSN: «بيطلع إن القيمة كلها كأنها دفع قيمة نت»):
 *  - a bank's fee on a purchase made abroad is no row of its own: it is shown under its payment's amount
 *    (lib/statement.ts, foldFees);
 *  - a payment through a store (Apple, Google Play) asks what it is for, with the plans of that very price offered
 *    for one tap; his answer names the commitment, and is remembered for the next statement (lib/statement-via.ts);
 *  - a phone company's bill can be told apart: what it carries besides the line (a subscription, a device's
 *    instalment) becomes a commitment of its own, and the line's saving is worked out on the line alone.
 * Each of the three shows on a ticked row only, and the last two are one line until he opens them.
 *
 * The same day (the owner: «دفعات تابي وتمارا اللي تنتهي بعد كم شهر، وخلّه يحط كم باقي له دفعة، وخلّ البوب اب يشرح
 * الأشياء هذه للعميل عشان يعرف وش يعبي وليش»): an instalment's row asks how many payments are left, and says the day
 * of the last; and each of these questions carries one line under it that says why it is asked (`st-hint`).
 */
/**
 * The walk through a statement's reading (30 Nov 2026, the owner: «ما طلع البوب اب اللي يشرح بعد ما يتحلل الكشف»):
 * once the statement is read, Ryal+ points at each thing he is asked to do and says why, as it does on the pages.
 * A part this statement does not have is skipped, so a statement with no payment through a store hears nothing of
 * one. It opens by itself the first time, and «اشرح لي وش أعبّي» opens it again.
 */
const STATEMENT_TOUR: TourStep[] = [
  { target: '[data-testid="statement-pitch-yearly"]', title: "كم تقدر توفّر", text: "تقدير من كشفك: اللي يرجع لك من البطاقات، واللي ينقص من التزاماتك. يتحدّث كل ما جاوبت سؤال تحت." },
  { target: '[data-testid="statement-rec"] ul.st-rec > li:first-child .st-rec-main', title: "علّم على التزاماتك", text: "هذي الدفعات اللي لقيناها تتكرر في كشفك. خلّ العلامة على اللي عليك، وشيلها عن اللي مو التزام." },
  { target: '[data-testid^="statement-via-"]', title: "وش الاشتراك؟", text: "الكشف يكتب اسم المتجر بس (مثل آبل). اختر الاشتراك أو اكتب اسمه، عشان نتابعه باسمه ونشوف لك باقة أرخص." },
  { target: '[data-testid^="statement-extra-"]', title: "فاتورة الجوال", text: "لو الفاتورة فيها اشتراك مثل OSN أو قسط جهاز، افصله من هنا. كذا نحسب توفير الباقة لحالها، وكل واحد ينضاف كالتزام باسمه." },
  { target: '[data-testid="statement-rec"] li[data-kind="loan"] .st-rec-main', title: "الأقساط (تابي، تمارا)", text: "علّم على القسط واكتب كم دفعة باقية. نعرف متى يخلص، وما نحسبه عليك بعد آخر دفعة." },
  { target: '[data-testid="statement-fee-note"]', title: "رسوم البنك", text: "بنكك أخذ رسوم على الدفعات الدولية. حسبناها مع الاشتراك نفسه، وما طلّعناها كالتزام لحالها." },
  { target: '[data-testid="button-statement-commitments"], [data-testid="button-statement-next"]', title: "أضفها", text: "اللي علّمت عليه ينضاف لالتزاماتك بأسمائه ومواعيده، وتقدر تعدّل أي شي بعدين." },
];

const WHY: Record<FileProblem, string> = {
  "too-large": "الملف أكبر من 15 ميجا. نزّل كشف مدة أقصر (ثلاثة أشهر تكفي).",
  "old-excel": "هذا ملف Excel بالصيغة القديمة (xls). افتحه واحفظه بصيغة xlsx أو CSV، ثم ارفعه.",
  locked: "هذا الملف محمي بكلمة مرور. افتحه عندك، واحفظ نسخة منه بدون كلمة مرور (طباعة ← حفظ كـ PDF)، ثم ارفعها.",
  "no-text": "هذا الملف صورة للكشف (مسح ضوئي)، وما فيه نص نقرأه. نزّل الكشف من تطبيق بنكك أو موقعه مباشرة، أو ارفعه بصيغة Excel.",
  "old-browser": "متصفحك ما يقدر يفتح هذا الملف. جرّب متصفحاً أحدث، أو نزّل الكشف بصيغة CSV.",
  failed: "ما قدرنا نفتح الملف. جرّب تنزّل الكشف من تطبيق بنكك مرة ثانية.",
};
const MONTHS: { n: 1 | 2 | 3; label: string }[] = [
  { n: 1, label: "شهر" },
  { n: 2, label: "شهرين" },
  { n: 3, label: "3 شهور" },
];
/** A count with its noun as Arabic says it: «عملية واحدة», «عمليتين», «5 عمليات», «102 عملية». */
const countAr = (n: number, one: string, two: string, few: string, many: string): string => (n === 1 ? one : n === 2 ? two : n >= 3 && n <= 10 ? `${n} ${few}` : `${n} ${many}`);
/** «2026-11-28» as «28/11». */
const dayOf = (iso: string): string => `${Number(iso.slice(8, 10))}/${Number(iso.slice(5, 7))}`;

/**
 * Whether the statement for trying may go on and fill «بطاقاتي», «التزاماتي» and «صرفي» here (5 Dec 2026): nobody is
 * signed in, and this browser kept nothing of his before it: no answers in «بطاقاتي», nothing in «التزاماتي» or
 * «صرفي» (or it holds that same try already). Otherwise it stays a look, as it was on 4 Dec: made-up rows never
 * stand beside his own, and never reach an account. There he is offered to clear what is kept and start on it.
 */
const sampleMayFill = (): boolean => !wasSignedIn() && (sampleFilled() || (!loadAsked() && !(["commitments", "daily"] as const).some((kind) => hasContent(kind, readLocalSaved(kind)?.data))));

export function StatementSheet({
  open,
  onOpenChange,
  answered,
  stores,
  onBudget,
  onCommitments,
  onWallet,
  onOps,
  lead,
  next,
  startSample = false,
  startFile = null,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  answered: Record<string, DailyCat>;
  stores: KnownStore[];
  onBudget: (limits: Record<DailyCat, number>) => void;
  onCommitments: (list: Recurring[]) => void;
  /** His spending by kind, for the wallet's answers (28 Nov 2026: one statement fills the three services). */
  onWallet?: (monthly: Record<DailyCat, number>) => void;
  /**
   * The statement's purchases as operations of «صرفي» (30 Nov 2026). A page that keeps «صرفي» itself takes them here;
   * on the others they are put where «صرفي» keeps its own (lib/statement-apply.ts).
   */
  onOps?: (ops: DailyTx[]) => void;
  /**
   * What the page that opened the sheet is for, shown first under the figure (30 Nov 2026, the owner: on «التزاماتي»
   * the statement «ما يطلع الالتزامات (بس يستخدم للبطاقات)», on «صرفي» it «ما يطلع العمليات»): the repeating payments on
   * «التزاماتي», the purchases on «صرفي». Nothing is left out either way: the rest follows.
   */
  lead?: "commitments" | "ops";
  /**
   * The statement as the first step of «بطاقاتي» (29 Nov 2026, the owner: «it's supposed to show them to upload kashf
   * hisab and then start from there»): one button at the foot takes everything the statement read, at once: his
   * spending by kind, and the repeating payments he left ticked. The three separate buttons are not drawn then.
   */
  next?: {
    label: string;
    /**
     * `monthly` is his month of purchases (the budget of «صرفي»). `forCards` is what his cards are worked out on: the
     * same with the repeating payments a card pays for, the spending the figure on the sheet counted.
     */
    onNext: (monthly: Record<DailyCat, number>, ticked: Recurring[], ops: DailyTx[], forCards: Record<DailyCat, number>, cards?: { ids: number[]; mada: string[] }) => void;
    /** A file we could not read must not be the end of the way: the questions, in place of the statement. */
    onSkip?: () => void;
  };
  /** Opened on the statement for trying (5 Dec 2026, the start of «بطاقاتي»): its reading is on the sheet at once. */
  startSample?: boolean;
  /** A file he picked on the page itself (7 Dec 2026: one press to the picker): read as the sheet opens. */
  startFile?: File | null;
}) {
  const [read, setRead] = useState<StatementRead | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  // What he changed on a row before adding it: what it is, how often it comes, and (a phone line) the internet it needs.
  // And what he said of it: what a payment through a store is for (null: he took his answer back), and what a
  // phone company's bill carries besides the line.
  const [edits, setEdits] = useState<Record<string, { kind?: RecurKind; every?: RecurEvery; needGb?: number | null; what?: What | null; extras?: Extra[]; left?: number }>>({});
  const rowOf = (r: Recurring): Recurring => {
    const { what, extras: _extras, ...rest } = edits[r.key] ?? {};
    return { ...r, ...rest, ...(what ? { what } : {}) };
  };
  // The row as it goes on: a phone bill without what he said it carries besides the line.
  const mainOf = (r: Recurring): Recurring => {
    const row = rowOf(r);
    const extras = edits[r.key]?.extras ?? [];
    return splits(row, extras) ? { ...row, amount: Math.round((row.amount - extrasSum(extras)) * 100) / 100 } : row;
  };
  const partsOf = (r: Recurring): Recurring[] => {
    const row = rowOf(r);
    const extras = edits[r.key]?.extras ?? [];
    return splits(row, extras) ? extraRows(row, extras) : [];
  };
  // Which rows have their list of names open (a payment through a store, «غيره»).
  const [viaOpen, setViaOpen] = useState<Record<string, boolean>>({});
  const [done, setDone] = useState<{ budget: boolean; commits: number; wallet?: boolean; ops?: number }>({ budget: false, commits: 0 });
  const [busy, setBusy] = useState(false);
  // 4 Dec 2026 (the owner: «كشف وهمي للتجربة… عشان يفهم الهدف من تحميل كشف الحساب»): the reading on the sheet is of
  // the statement for trying (lib/statement-sample.ts). It shows what a statement does and is nobody's: nothing of it
  // is kept or handed on, and the one way on is his own statement.
  // 5 Dec 2026 (the owner: it «ما يعبي كل الفيتشرز»): where it may (`sampleMayFill`), it goes on as his own would and
  // fills the three sections, marked as the try it is (lib/guest.ts). `look`: where it may not, it is the look of 4 Dec.
  const [sample, setSample] = useState(false);
  const [fills, setFills] = useState(false);
  const look = sample && !fills;
  // Said under the button before he presses it: read when the sheet opens.
  const mayFill = useMemo(() => (open ? sampleMayFill() : false), [open]);
  // Clearing what this browser keeps takes two presses: the first asks, the second does it.
  const [sure, setSure] = useState(false);
  // Pasting rows in place of a file: one tap away, so the sheet asks for one thing.
  const [pasting, setPasting] = useState(false);
  const file = useRef<HTMLInputElement | null>(null);
  // How far back the statement counts: his choice, before the file and after it.
  const [months, setMonths] = useState<1 | 2 | 3>(3);
  // The language model's second opinion on the names our rules do not know: off, asked for, or in.
  const [model, setModel] = useState(false);
  const [asking, setAsking] = useState(false);
  const [verdicts, setVerdicts] = useState<Record<string, Verdict>>({});
  // Each reading has a number: an answer that arrives for an earlier one is dropped.
  const turn = useRef(0);
  // The library's stores, for a shop's kind from its name. A page that has them hands them over; the others get them here.
  const [library, setLibrary] = useState<KnownStore[]>([]);
  const known = stores.length > 0 ? stores : library;
  useEffect(() => {
    if (!open) return;
    let alive = true;
    void aiOn().then((on) => alive && setModel(on));
    if (stores.length === 0)
      fetch("/api/stores")
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
        .then((d: { stores?: KnownStore[] }) => alive && setLibrary(Array.isArray(d.stores) ? d.stores : []))
        .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [open, stores.length]);

  const span = useMemo(() => (read && read.txs.length > 0 ? lastMonths(read.txs, months) : null), [read, months]);
  // A new reading opens at its head: the button he pressed may have been far down the sheet, and the sheet keeps its
  // place when its content changes.
  const body = useRef<HTMLDivElement | null>(null);
  // The sheet itself, for the walk through the reading (components/home/tour.tsx, `within`).
  const sheetEl = useCallback(() => body.current?.closest<HTMLElement>(".k-sheet") ?? null, []);
  useEffect(() => {
    if (read) body.current?.closest(".k-sheet-body")?.scrollTo({ top: 0 });
  }, [read]);
  // A subscription seen once for its company's published price of a year is a yearly one (lib/statement-commitments.ts).
  const sum = useMemo(() => {
    if (!span || span.txs.length === 0) return null;
    const got = summarize(span.txs, answered, known, { months: span.months, verdicts });
    return { ...got, recurring: got.recurring.map(yearPaidOnce) };
  }, [span, answered, known, verdicts]);
  // Ticked from the start: the names known to sell a subscription or send a bill. Rent, instalments and the names
  // we do not know wait for his word. Once he ticks or unticks one himself, the list is his.
  const touched = useRef(false);
  useEffect(() => {
    if (sum && !touched.current) setPicked(sum.recurring.filter((r) => r.sure && (r.kind === "sub" || r.kind === "bill")).map((r) => r.key));
  }, [sum]);
  // 30 Nov 2026 (the owner: the figure is to carry «القدرة على التوفير بالالتزامات»): the phone lines among the rows he
  // left ticked, each with the internet its saving is worked out on (lib/statement-pitch.ts). A row he unticks, or
  // says is an instalment, is no line of his and counts for nothing.
  const lines = useMemo(
    () => (sum ? linesBack(sum.recurring.filter((r) => picked.includes(r.key)).map(mainOf), riyadhNow().slice(0, 10)) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sum, picked, edits],
  );
  // What he answered before for a payment of the same amount through the same store, in this browser: the row opens
  // with it, and he can still change it.
  const via = useMemo(() => (open ? loadVia() : {}), [open]);
  useEffect(() => {
    if (!sum) return;
    setEdits((now) => {
      let next = now;
      for (const r of sum.recurring) {
        const biller = billerOf(r);
        const known = biller && now[r.key]?.what === undefined ? knownVia(via, biller, r.amount) : undefined;
        if (known) next = { ...next, [r.key]: { ...next[r.key], what: known } };
      }
      return next;
    });
  }, [sum, via]);
  const sayWhat = (r: Recurring, biller: Biller, what: What | null, every?: RecurEvery) => {
    setEdits((now) => ({ ...now, [r.key]: { ...now[r.key], what, ...(what && every ? { every } : {}) } }));
    saveVia(biller, r.amount, what);
    // The counter is told that a payment through a store was named and how: never the name, never the amount.
    trackEvent("statement_via", { store: biller, how: !what ? "clear" : "name" in what ? "name" : every ? "guess" : "list" });
  };
  const setExtras = (key: string, fn: (list: Extra[]) => Extra[]) => setEdits((now) => ({ ...now, [key]: { ...now[key], extras: fn(now[key]?.extras ?? []) } }));
  // What goes on to «التزاماتي»: a line carries the internet its saving was worked out on, so the page shows the same
  // saving for it. A line with no saving at the internet it started from, and no word of his, carries none:
  // «التزاماتي» then still asks him («سؤال واحد ونشوف لك الأرخص»), as it does for any line it knows nothing of.
  const keptOf = (r: Recurring): Recurring => {
    const line = lines.find((l) => l.key === r.key);
    // 6 Dec 2026 (the owner, on «ممكن توفّر 3,071»: «خطا … ما صلحتها»): a need we guessed is not his. Of 3,071 a
    // year, 2,520 was a phone line moved to a cheaper plan at the internet we supposed he uses. Only a need he chose
    // goes on; without it «التزاماتي» asks him first, and counts no saving for the line until he answers.
    return line && line.his ? { ...mainOf(r), needGb: line.needGb } : mainOf(r);
  };
  // The ticked rows as they go on to «التزاماتي»: each, and after it what he said its bill carries besides the line.
  const tickedOf = (rows: Recurring[]): Recurring[] => rows.filter((r) => picked.includes(r.key)).flatMap((r) => [keptOf(r), ...partsOf(r)]);
  // The rows the figure is worked out on: every one the reader found, with what he said of each.
  const pitchRows = useMemo(
    () => (sum ? sum.recurring.flatMap((r) => (picked.includes(r.key) ? [mainOf(r), ...partsOf(r)] : [r])) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sum, picked, edits],
  );

  // The rows that go on with him, for the figure's commitments part: counted as «الاشتراكات» will count them.
  // The whole reading under the figure, opened by his press (on the way from the start it is closed at first).
  const [more, setMore] = useState(false);
  const keptRows = useMemo(
    () => (sum ? tickedOf(sum.recurring) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sum, picked, edits, lines],
  );

  const take = (result: StatementRead, source: "file" | "paste" | "sample", kind: string) => {
    const mine = ++turn.current;
    setSample(source === "sample");
    setFills(source === "sample" && sampleMayFill());
    setDone({ budget: false, commits: 0 });
    setVerdicts({});
    setAsking(false);
    touched.current = false;
    // The counter is told that a statement was read and what kind of file it was: nothing of what is in it.
    // The statement for trying is counted by itself, so the counts of statements read stay those of real ones.
    if (source === "sample") trackEvent("statement_sample", {});
    else {
      trackEvent("statement_read", { source, kind, ok: result.txs.length > 0 });
      // The site's own log (lib/analytics.ts): read or not, the kind of file, and the reason when not. Nothing else.
      if (result.txs.length > 0) trackEvent("statement_ok", { source, kind });
      else trackEvent("statement_failed", { source, kind, why: "empty" });
    }
    if (result.txs.length === 0) {
      setRead(null);
      setError("ما قدرنا نقرأ عمليات من هذا الملف. نقرأ كشوف PDF و Excel و CSV اللي فيها جدول عمليات: كل صف فيه تاريخ ووصف ومبلغ. إذا كشفك غير كذا، انسخ صفوفه والصقها تحت.");
      return;
    }
    setError(null);
    setRead(result);
    setEdits({});
    setViaOpen({});
    if (!model) return;
    // Names only, and only the ones our own rules could not place (lib/statement.ts chooses them).
    const names = namesToAsk(result.txs, answered, known);
    if (names.length === 0) return;
    setAsking(true);
    void secondOpinion(names).then((got) => {
      if (turn.current !== mine) return;
      setVerdicts(got);
      setAsking(false);
    });
  };
  const onFile = (f: File | undefined) => {
    if (!f) return;
    setBusy(true);
    setError(null);
    fileGrid(f)
      .then(({ grid, kind }) => take(readRows(grid), "file", kind))
      .catch((err: unknown) => {
        const why = err instanceof FileError ? err.problem : "failed";
        // The reason is one of ours (locked, a scan, too large…); the file's name is never sent, only its ending.
        trackEvent("statement_failed", { source: "file", kind: (/\.([a-z0-9]{2,5})$/i.exec(f.name)?.[1] ?? "").toLowerCase(), why });
        setRead(null);
        setError(WHY[why]);
      })
      .finally(() => setBusy(false));
  };
  const reset = () => {
    turn.current++;
    setSample(false);
    setFills(false);
    setRead(null);
    setError(null);
    setText("");
    setVerdicts({});
    setAsking(false);
    setDone({ budget: false, commits: 0 });
    setPaidPick(null);
    setSure(false);
    setMore(false);
  };
  // Closed by the page itself (its purchases were taken into «صرفي», say): the next opening starts from the file.
  useEffect(() => {
    if (!open) reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const [, go] = useLocation();
  // From the statement for trying to his own: back to the sheet's first page, with the file picker open.
  // While the statement for trying fills this browser, that leaves first and the way starts again clean at
  // «بطاقاتي» (a full load, so no page holds the made-up rows any more): his own figures never mix with it.
  const own = () => {
    trackEvent("statement_sample_own", {});
    if (sampleFilled()) {
      clearSampleFill();
      window.location.assign(WALLET);
      return;
    }
    reset();
    window.setTimeout(() => file.current?.click(), 0);
  };
  // The look, because this browser kept something of his before (see `sampleMayFill`): on his word that leaves, and
  // the way starts again at «بطاقاتي», where the statement for trying fills a clean browser. Never a member's.
  const startOver = () => {
    trackEvent("statement_sample_over", {});
    noteSampleFill();
    clearSampleFill();
    askSampleStart();
    window.location.assign(WALLET);
  };
  // His own file, from the sheet's first page.
  const pick = () => (sampleFilled() ? own() : file.current?.click());
  const trySample = () => take(readRows(sampleGrid(riyadhNow().slice(0, 10))), "sample", "sample");
  // Opened on the statement for trying: its reading is on the sheet at once.
  useEffect(() => {
    if (open && startSample && sampleMayFill()) trySample();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, startSample]);
  useEffect(() => {
    if (open && startFile) onFile(startFile);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, startFile]);
  // From the offer to his cards: his spending by kind becomes the answers of «بطاقاتي» (the page's own way of
  // taking them when it has one), and «بطاقاتي» opens on them. On «بطاقاتي» itself that is the next step in place.
  // As a step of «بطاقاتي»: everything the statement read goes on with him, and the sheet closes.
  // The way goes on with two things, and they are not the same. His month of purchases is the budget of «صرفي». What
  // his cards are worked out on is his purchases and the repeating payments a card pays for: the spending the figure
  // above counted (lib/statement-pitch.ts, `cardsMonthly`). 30 Nov 2026: both ways out of the sheet hand on both, so
  // «بطاقاتي» opens on the figure's own cards part whichever button he pressed. Until then «كمّل» handed on the
  // purchases alone, and the page after the sheet showed a smaller figure for the cards than the total had counted.
  // «أعبّي بنفسي»: the sheet closes on the page's own questions (as a step of «بطاقاتي», the questions in its place).
  const manual = () => {
    trackEvent("statement_sample_manual", {});
    onOpenChange(false);
    reset();
    next?.onSkip?.();
  };
  // 5 Dec 2026 (the owner, of the statement for trying: «فيه كلام كثير، مو يطلع بالداشبورد»): one button, on every
  // page, puts everything it read where each section keeps its own (lib/statement-apply.ts): his month as the budget
  // of «صرفي», its purchases among its operations, the repeating payments ticked from the start in «التزاماتي», and
  // his spending as the answers of «بطاقاتي», which then opens on its result. A full load, so every page reads what
  // was filled and none goes on holding what it had before. Marked first as the try it is (lib/guest.ts).
  const fillAll = () => {
    if (!sum) return;
    trackEvent("statement_sample_next", {});
    noteSampleFill();
    noteGuestStatement();
    applyBudget(sum.monthly);
    const ticked = tickedOf(sum.recurring);
    if (ticked.length > 0) applyCommitments(ticked);
    applyOps(plan?.add ?? []);
    // And this month so far, as purchases he recorded himself: they are what the month's plan counts (the running
    // sum, the budget by kind), which a statement's own rows never fill (lib/statement-sample.ts sampleNowGrid).
    const now = opsFrom(readRows(sampleNowGrid(riyadhNow().slice(0, 10))).txs, { answered: {}, stores: [], verdicts: {}, paid: null, leave: new Set(), have: [] }).add;
    applyOps(now.map(({ key: _key, ...t }) => ({ ...t, src: "manual" as const })));
    applyWallet(cardsMonthly(sum.monthly, pitchRows));
    window.location.assign(WALLET);
  };
  const goNext = () => {
    if (look) return own();
    if (sample) return fillAll();
    if (!next || !sum) return;
    trackEvent("statement_next", {});
    const ticked = tickedOf(sum.recurring);
    // `pitchRows`: the rows the figure above is worked out on, with what he said of each.
    next.onNext(sum.monthly, ticked, plan?.add ?? [], cardsMonthly(sum.monthly, pitchRows), named ? namedCards : undefined);
    onOpenChange(false);
    reset();
  };
  const toCards = (monthly: Record<DailyCat, number>) => {
    if (look) return own();
    if (sample) return fillAll();
    if (next) return goNext();
    trackEvent(sample ? "statement_sample_wallet" : "statement_wallet", {});
    if (sample) noteSampleFill();
    if (onWallet) onWallet(monthly);
    else applyWallet(monthly);
    onOpenChange(false);
    reset();
    go("/my-wallet");
  };
  const proof = read?.proof ?? null;
  const proven = proof != null && proof.ok === proof.checked;
  // The reading and the statement's own balance disagree: the figures are shown, and nothing can be done with them.
  const doubtful = proof != null && proof.ok < proof.checked * 0.6;

  // His statement's purchases as operations of «صرفي». A statement is one card's or one account's, and he says which
  // once: one of the cards of «بطاقاتي», the account's own card (mada, which returns nothing), or a card that is not
  // among his. A statement that prints a balance after each row is an account's; one card in his wallet is the likely
  // one for a card's statement.
  const heldIds = useMemo(() => (open ? loadChoice().ids : []), [open]);
  const { data: catalog = [] } = useListCards({ limit: 250 }, { query: { enabled: open, queryKey: getListCardsQueryKey({ limit: 250 }) } });
  // 6 Dec 2026 (the owner: «كل عملية تبيّن بأي بطاقة»): a statement that names the card on each row says which card
  // paid each purchase, and the cards he pays with are his cards: nothing is asked of him about either.
  const byCard = useMemo(() => paidMap(span?.txs.map((t) => t.card) ?? [], catalog), [span, catalog]);
  const named = !!span && byCard.size > 0 && span.txs.filter((t) => t.card && byCard.has(t.card)).length >= span.txs.length * 0.5;
  const namedCards = useMemo(() => {
    const ids = new Set<number>(); const mada = new Set<string>();
    for (const p of byCard.values()) { if ("cardId" in p) ids.add(p.cardId); else if (p.mada) mada.add(p.mada); }
    return { ids: [...ids], mada: [...mada] };
  }, [byCard]);
  const myCards = useMemo(() => heldIds.flatMap((id) => catalog.filter((c) => c.id === id).map((c) => ({ id, name: shortCardName(c.nameAr, c.bank?.slug) }))), [heldIds, catalog]);
  const [paidPick, setPaidPick] = useState<string | null>(null);
  // With several cards of his and no balance in the statement, it cannot be known: he is asked, once, before the
  // purchases are added (a wrong card would make every lost riyal wrong, and no card would show none). As a step of
  // «بطاقاتي» nothing waits on it: «صرفي» asks there, when his cards are known.
  const paidGuess = named ? "other" : proof ? "debit" : myCards.length === 1 ? String(myCards[0]!.id) : myCards.length === 0 || next ? "other" : "";
  const paidKey = paidPick != null && (paidPick === "debit" || paidPick === "other" || myCards.some((c) => String(c.id) === paidPick)) ? paidPick : paidGuess;
  const leave = useMemo(() => new Set((sum?.recurring ?? []).filter((r) => picked.includes(r.key)).map((r) => r.key.replace(/ #\d+$/, ""))), [sum, picked]);
  const plan = useMemo(() => {
    if (!span || !sum) return null;
    const paid: PaidWith = paidKey === "debit" ? "debit" : paidKey === "other" || paidKey === "" ? null : { cardId: Number(paidKey) };
    return opsFrom(span.txs, { answered, stores: known, verdicts, paid, leave, have: loadDaily().txs, byCard: named ? byCard : undefined });
    // `done.ops`: once they are added, «صرفي» holds them, and the count to add is read again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [span, sum, answered, known, verdicts, paidKey, leave, done.ops, named, byCard]);
  const privacy = (
    <p className="st-private">
      <ShieldCheck aria-hidden />
      الملف يُقرأ على جهازك فقط: ما يُرفع لنا وما نحفظه، ورصيدك ما يطلع من جهازك.
      {model ? " أسماء المتاجر اللي ما نعرفها واللي تتكرر فقط تروح لنموذج لغة يصنّفها، بدون مبالغ ولا تواريخ." : ""}
    </p>
  );
  // The reading against the statement's own balance: a row is right when the balance moved by its amount.
  const proofLine = proof ? (
    <p className={doubtful ? "st-proof is-doubt" : proven ? "st-proof is-ok" : "st-proof"} role={doubtful ? "alert" : undefined} data-testid="statement-proof">
      {proven ? <Check aria-hidden /> : <TriangleAlert aria-hidden />}
      {proven
        ? `طابقنا ${countAr(proof.checked, "عملية واحدة", "عمليتين", "عمليات", "عملية")} مع رصيد الكشف نفسه: كلها مطابقة.`
        : doubtful
          ? "قراءتنا ما تطابق رصيد هذا الكشف، فلا تعتمد هذه الأرقام. جرّب تنزيل الكشف من بنكك بصيغة Excel أو CSV."
          : `طابقنا ${proof.ok} من ${countAr(proof.checked, "عملية", "عمليتين", "عمليات", "عملية")} مع رصيد الكشف. ${proof.off === 1 ? "واحدة" : proof.off} ما تطابقت: راجع الأرقام قبل ما تعتمدها.`}
    </p>
  ) : null;
  // How much was read. With every row read it is one of the reading's own lines, at the foot; with rows left unread
  // the figures above may be short, and it is said at the head.
  const foundLine =
    read && span ? (
      <p className="st-found" data-testid="statement-found">
        قرينا <b>{countAr(span.txs.length, "عملية واحدة", "عمليتين", "عمليات", "عملية")}</b>، من <b>{dayOf(span.from)}</b> إلى <b>{dayOf(span.to)}</b>
        {read.ignored > 0 ? `. تركنا ${read.ignored} (إيداعات وتحويلات)` : ""}
        {read.unread > 0 ? `، و${countAr(read.unread, "صف واحد", "صفين", "صفوف", "صف")} ما انقرأ` : ""}.
        {(read.fees ?? 0) > 0 ? ` ${countAr(read.fees ?? 0, "رسم بنكي واحد انحسب مع عمليته", "رسمين بنكيين انحسبوا مع عملياتهم", "رسوم بنكية انحسبت مع عملياتها", "رسم بنكي انحسبت مع عملياتها")}.` : ""}
      </p>
    ) : null;
  const short = (read?.unread ?? 0) > 0;
  const monthsPick = (
    <div className="st-months" role="radiogroup" aria-label="كم شهر نحسب" data-testid="statement-months">
      <span>نحسب آخر</span>
      {MONTHS.map((m) => (
        <KChip key={m.n} as="radio" chosen={months === m.n} onClick={() => setMonths(m.n)} testId={`chip-statement-months-${m.n}`}>
          {m.label}
        </KChip>
      ))}
    </div>
  );

  // The three parts under the figure. Each page shows first the one it is for (`lead`).
  const kindsPart = !sum ? null : (
    <section key="kinds" className="st-part" aria-labelledby="st-b" data-testid="statement-kinds">
      <h3 id="st-b">صرفك بالشهر على كل بند</h3>
      {monthsPick}
      <p className="st-note">متوسط الشهر، بدون الدفعات المتكررة اللي تحت.</p>
      <ul className="st-cats">
        {DAILY_CATS.filter(({ key }) => sum.monthly[key] > 0).map(({ key, label }) => {
          const Icon = categoryIcon(key);
          return (
            <li key={key}>
              <span>
                {Icon ? <Icon aria-hidden /> : null} {label}
              </span>
              <b>{moneyAr(sum.monthly[key])} ر.س</b>
            </li>
          );
        })}
      </ul>
      {sum.unknown > 0 ? <p className="st-note">{sum.unknown} عملية ما عرفنا بندها، حسبناها تحت «أخرى».</p> : null}
      {onWallet && !next && !look ? (
        <KButton
          block
          variant={lead ? "secondary" : "primary"}
          disabled={doubtful || !!done.wallet || budgetOf(sum.monthly) <= 0}
          onClick={() => {
            // The same spending the figure above counted for his cards (see goNext): whichever way he takes to
            // «بطاقاتي», it opens on the figure's own cards part.
            if (sample) noteSampleFill();
            onWallet(cardsMonthly(sum.monthly, pitchRows));
            setDone((d) => ({ ...d, wallet: true }));
            trackEvent("statement_wallet", {});
          }}
          testId="button-statement-wallet"
        >
          {done.wallet ? (
            <>
              <Check aria-hidden /> صارت فئات صرفك في بطاقاتي
            </>
          ) : (
            "استخدمها لاختيار بطاقاتي"
          )}
        </KButton>
      ) : null}
      {next || look ? null : (
      <KButton
        block
        variant={onWallet ? "secondary" : "primary"}
        disabled={doubtful || done.budget || budgetOf(sum.monthly) <= 0}
        onClick={() => {
          if (sample) noteSampleFill();
          onBudget(sum.monthly);
          setDone((d) => ({ ...d, budget: true }));
          trackEvent("statement_budget", {});
        }}
        testId="button-statement-budget"
      >
        {done.budget ? (
          <>
            <Check aria-hidden /> صارت ميزانيتك
          </>
        ) : (
          `اعتمدها ميزانيتي: ${moneyAr(budgetOf(sum.monthly))} ر.س بالشهر`
        )}
      </KButton>
      )}
    </section>
  );
  const opsPart = !sum ? null : plan && plan.add.length + plan.held > 0 ? (
    <section key="ops" className="st-part" aria-labelledby="st-o" data-testid="statement-ops">
      <h3 id="st-o">عملياتك في «المصروفات»</h3>
      <p className="st-note">نضيف مشترياتك لشهورك في «المصروفات»: كل شهر بتحليله، وكل عملية ومعها كم ضاع عليك فيها.</p>
      {named ? (
        <p className="st-note" data-testid="statement-paid-named">كل عملية انحسبت على البطاقة المكتوبة جنبها في الكشف.</p>
      ) : plan.add.length > 0 || done.ops != null ? (
        <label className="st-paid">
          <span>دفعتها بـ</span>
          <select value={paidKey} onChange={(e) => setPaidPick(e.target.value)} disabled={done.ops != null} data-testid="select-statement-paid">
            {paidKey === "" ? (
              <option value="" disabled>
                اختر البطاقة
              </option>
            ) : null}
            <option value="debit">مدى أو من الحساب</option>
            {myCards.map((c) => (
              <option key={c.id} value={String(c.id)}>
                {c.name}
              </option>
            ))}
            <option value="other">{myCards.length > 0 ? "بطاقة ثانية مو في محفظتي" : "بطاقة ائتمانية"}</option>
          </select>
        </label>
      ) : null}
      {done.ops != null ? (
        <p className="st-done" role="status" data-testid="statement-ops-done">
          <Check aria-hidden /> انضافت {countAr(done.ops, "عملية واحدة", "عمليتين", "عمليات", "عملية")} لصرفي.{" "}
          <KButton variant="link" href={DAILY} testId="link-statement-daily">
            افتح صرفي
          </KButton>
        </p>
      ) : plan.add.length === 0 ? (
        <p className="st-note" data-testid="statement-ops-held">
          مشتريات هالكشف كلها عندك في صرفي من قبل.
        </p>
      ) : next ? (
        <p className="st-note" data-testid="statement-ops-note">
          {countAr(plan.add.length, "عملية واحدة", "عمليتين", "عمليات", "عملية")} تنضاف لصرفي لما تكمّل.
        </p>
      ) : (
        <KButton
          block
          variant={lead === "ops" ? "primary" : "secondary"}
          // While the names our rules do not know are being placed, a purchase's kind is not settled yet.
          disabled={look || doubtful || paidKey === "" || asking}
          onClick={() => {
            if (sample) noteSampleFill();
            const ops = plan.add;
            if (onOps) onOps(ops);
            else {
              applyOps(ops);
              // «صرفي» opens on a month's budget: with none set yet, this statement's own month is it (his to change there).
              const first = !loadDaily().set && budgetOf(sum.monthly) > 0;
              if (first) onBudget(sum.monthly);
              setDone((d) => ({ ...d, budget: d.budget || first }));
              trackEvent("statement_ops", {});
            }
            setDone((d) => ({ ...d, ops: ops.length }));
          }}
          testId="button-statement-ops"
        >
          {asking ? "نصنّف المتاجر…" : `أضف ${countAr(plan.add.length, "عملية واحدة", "عمليتين", "عمليات", "عملية")} لصرفي`}
        </KButton>
      )}
      {plan.held > 0 && plan.add.length > 0 && done.ops == null ? (
        <p className="st-note" data-testid="statement-ops-twice">
          {countAr(plan.held, "عملية واحدة", "عمليتين", "عمليات", "عملية")} منها عندك في صرفي من قبل، وما تنضاف مرة ثانية.
        </p>
      ) : null}
      <p className="st-note" data-testid="statement-ops-kept">
        ينحفظ من كل عملية: المتجر والمبلغ واليوم والبند. الملف نفسه ما ينحفظ، ولا التحويلات.
      </p>
    </section>
  ) : null;
  const recPart = !sum ? null : (
    <section key="rec" className="st-part" aria-labelledby="st-c" data-testid="statement-rec">
      <h3 id="st-c">يتكرر عليك دفعه</h3>
      <p className="st-note">التزامات لقيناها في كشفك. علّم على اللي عليك، وعدّل نوعه لو لزم.</p>
      {sum.recurring.length > 0 ? (
        <button type="button" className="k k-link st-explain" onClick={() => startTour("statement")} data-testid="button-statement-explain">
          اشرح لي وش أعبّي وليش
        </button>
      ) : null}
      {sum.recurring.length === 0 ? (
        <p className="st-note">ما لقينا دفعة تتكرر في هالكشف. كشف ثلاثة أشهر أو أكثر يبيّنها.</p>
      ) : (
        <>
          <ul className="st-rec">
            {sum.recurring.map((raw) => {
              const r = rowOf(raw);
              const on = picked.includes(r.key);
              const line = on ? lines.find((l) => l.key === r.key) : undefined;
              const slug = r.key.replace(/\s+/g, "-");
              // A payment through a store: what it is for, as he said it, and the plans of that very price to offer.
              const biller = on ? billerOf(raw) : null;
              const said = whatAr(r.what);
              const guesses = biller ? guessesFor(raw.amount, biller) : [];
              const guessed = (g: { service: string; plan: string }) => !!r.what && "service" in r.what && r.what.service === g.service && r.what.plan === g.plan;
              const otherOn = biller != null && (viaOpen[r.key] === true || (r.what != null && !guesses.some(guessed)));
              const typed = r.what && "name" in r.what ? r.what.name : null;
              // A phone company's bill: what it carries besides the line.
              const phone = on && lineBrand(r) != null;
              const extras = phone ? (edits[r.key]?.extras ?? []) : [];
              const rest = Math.round((r.amount - extrasSum(extras)) * 100) / 100;
              // An instalment: how many payments are left, and the day of the last of them.
              const loan = on && r.kind === "loan" && !r.person;
              const lastDay = loan && r.left ? lastFrom(nextOf(r, riyadhNow().slice(0, 10)), r.every, r.left) : null;
              // What one statement cannot show is asked for what it is: the same amount many times, or one payment.
              const ask = raw.usage
                ? "نفس المبلغ انخصم أكثر من مرة. هل هي خدمة تدفعها كل شهر؟"
                : !raw.sure && raw.times === 1
                  ? "شفناه مرة وحدة. هل تدفعه كل شهر؟"
                  : !raw.sure
                    ? "ما نعرف هالاسم. هل هو اشتراك أو التزام عليك؟"
                    : raw.kind === "rent"
                      ? "يبدو إنه إيجار. نعتمده تحت «الإيجار»؟"
                      : raw.kind === "loan"
                        ? splitPayOf(raw.name)
                          ? `دفعة تقسيط عبر ${splitPayOf(raw.name)}. لو باقي عليك منها دفعات، علّم عليها واكتب كم باقي.`
                          : "يبدو إنه قسط. نعتمده تحت «قسط»؟"
                        : null;
              return (
                <li key={r.key} className={on ? "is-on" : undefined} data-kind={r.kind} data-testid={`statement-rec-${r.key.replace(/\s+/g, "-")}`}>
                  <button type="button" className="st-rec-main" aria-pressed={on} onClick={() => ((touched.current = true), setPicked((now) => (on ? now.filter((k) => k !== r.key) : [...now, r.key])))} data-testid={`button-statement-rec-${r.key.replace(/\s+/g, "-")}`}>
                    <span className="st-check" aria-hidden>
                      {on ? <Check /> : null}
                    </span>
                    <span className="st-rec-w">
                      <b>{said ? shown(said) : (r.label ?? r.name)}</b>
                      <small>{said && biller ? `عبر ${BILLER_AR[biller]} · ` : ""}{r.usage ? `${countAr(r.times, "مرة", "مرتين", "مرات", "مرة")} في هالكشف` : r.times === 1 ? `مرة واحدة في هالكشف، يوم ${r.day}` : `شفناه ${r.times === 2 ? "مرتين" : `${r.times} مرات`}، يوم ${r.day}`}</small>
                    </span>
                    <em>
                      {r.varies ? "حوالي " : ""}
                      {moneyAr(r.amount)} ر.س{r.usage ? <small> بالشهر</small> : null}
                      {r.fee ? <small data-testid={`statement-fee-${slug}`}>+ {moneyAr(r.fee)} رسوم البنك</small> : null}
                    </em>
                  </button>
                  {/* The invitation to tick an instalment is for a row not yet ticked; ticked, its own question follows. */}
                  {ask && !(on && raw.kind === "loan" && splitPayOf(raw.name)) ? <p className="st-ask">{ask}</p> : null}
                  {biller ? (
                    // The statement names the store, never the subscription: he says which, in one tap where a
                    // plan of that very price is known. Asked on a ticked row only.
                    <div className="st-via" data-testid={`statement-via-${slug}`} data-what={said ?? ""}>
                      <span className="st-via-q" id={`st-via-${slug}`}>
                        {said ? `الدفع عبر ${BILLER_AR[biller]}:` : `الدفع عبر ${BILLER_AR[biller]}. وش الاشتراك؟`}
                      </span>
                      <div className="st-via-chips" role="radiogroup" aria-labelledby={`st-via-${slug}`}>
                        {guesses.map((g) => (
                          <KChip key={`${g.service}-${g.plan}-${g.every}`} as="radio" chosen={guessed(g)} onClick={() => (sayWhat(raw, biller, guessed(g) ? null : { service: g.service, plan: g.plan }, g.every), setViaOpen((now) => ({ ...now, [r.key]: false })))} testId={`chip-statement-via-${slug}-${g.service}`}>
                            {shown(g.titleAr)}
                          </KChip>
                        ))}
                        <KChip as="radio" chosen={otherOn} onClick={() => setViaOpen((now) => ({ ...now, [r.key]: !otherOn }))} testId={`chip-statement-via-${slug}-other`}>
                          {guesses.length > 0 ? "غيره" : "اختر الاشتراك"}
                        </KChip>
                      </div>
                      {said ? null : <p className="st-hint">الكشف يكتب اسم المتجر فقط. إذا عرفنا الاشتراك نتابعه باسمه ونشوف لك باقة أرخص منه.</p>}
                      {otherOn ? (
                        <div className="st-via-other">
                          <select
                            aria-label="اختر الاشتراك"
                            value={typed != null ? (COMMON_VIA.includes(typed) ? `name:${typed}` : "name:") : r.what && "service" in r.what ? r.what.service : ""}
                            onChange={(e) => {
                              const v = e.target.value;
                              if (v === "") sayWhat(raw, biller, null);
                              else if (v === "name:") setEdits((now) => ({ ...now, [r.key]: { ...now[r.key], what: { name: "" } } }));
                              else if (v.startsWith("name:")) (sayWhat(raw, biller, { name: v.slice(5) }), countViaName(biller, v.slice(5)));
                              else sayWhat(raw, biller, whatOf(v, raw.amount));
                            }}
                            data-testid={`select-statement-via-${slug}`}
                          >
                            <option value="">اختر من القائمة</option>
                            {servicesVia(biller).map((x) => (
                              <option key={x.id} value={x.id}>
                                {shown(x.nameAr)}
                              </option>
                            ))}
                            {COMMON_VIA.map((n) => (
                              <option key={n} value={`name:${n}`}>
                                {shown(n)}
                              </option>
                            ))}
                            <option value="name:">اسم ثاني (اكتبه)</option>
                          </select>
                          {typed != null && !COMMON_VIA.includes(typed) ? (
                            <input
                              className="st-via-name"
                              dir="auto"
                              maxLength={40}
                              value={typed}
                              placeholder="اكتب اسم الاشتراك"
                              aria-label="اسم الاشتراك"
                              onChange={(e) => setEdits((now) => ({ ...now, [r.key]: { ...now[r.key], what: { name: e.target.value } } }))}
                              onBlur={(e) => {
                                const name = e.target.value.trim();
                                saveVia(biller, raw.amount, name.length >= 2 ? { name } : null);
                                // The name alone is counted, so we learn which subscriptions to add a price for.
                                if (name.length >= 2) countViaName(biller, name);
                              }}
                              data-testid={`input-statement-via-${slug}`}
                            />
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                  <div className="st-rec-set">
                    <label>
                      <span>النوع</span>
                      <select value={r.kind} onChange={(e) => setEdits((now) => ({ ...now, [r.key]: { ...now[r.key], kind: e.target.value as RecurKind } }))} data-testid={`select-statement-kind-${r.key.replace(/\s+/g, "-")}`}>
                        {KINDS.map((k) => (
                          <option key={k.key} value={k.key}>
                            {k.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      <span>يتكرر</span>
                      <select value={r.every} onChange={(e) => setEdits((now) => ({ ...now, [r.key]: { ...now[r.key], every: e.target.value as RecurEvery } }))} data-testid={`select-statement-every-${r.key.replace(/\s+/g, "-")}`}>
                        {EVERY.map((k) => (
                          <option key={k.key} value={k.key}>
                            {k.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                  {loan ? (
                    // An instalment ends: he says how many payments are left, and «التزاماتي» counts them down and
                    // takes the plan out after the last. Left empty, it is followed like any other payment.
                    <div className="st-left" data-testid={`statement-left-${slug}`} data-left={r.left ?? ""}>
                      <label>
                        <span>كم دفعة باقية عليك؟</span>
                        <input
                          inputMode="numeric"
                          dir="ltr"
                          placeholder="مثلاً 3"
                          value={r.left != null ? String(r.left) : ""}
                          onChange={(e) => {
                            const digits = e.target.value.replace(/[^0-9]/g, "");
                            const n = digits === "" ? 0 : Math.min(LEFT_MAX, Number(digits));
                            setEdits((now) => ({ ...now, [r.key]: { ...now[r.key], left: n >= 1 ? n : undefined } }));
                          }}
                          data-testid={`input-statement-left-${slug}`}
                        />
                      </label>
                      <p className="st-hint" data-testid={`statement-left-note-${slug}`}>
                        {lastDay
                          ? `آخر دفعة ${dateAr(lastDay)}/${lastDay.slice(0, 4)} وبعدها يطلع القسط من التزاماتك لحاله.`
                          : "نعرف منها متى يخلص القسط، وما نحسبه عليك بعد آخر دفعة. ما تدري؟ اتركه فاضي."}
                      </p>
                    </div>
                  ) : null}
                  {line ? (
                    // A phone company's bill: the internet his line needs decides which published plan covers it for
                    // less. It opens on a typical use (or his own plan's, when the bill is one), and he sets his own.
                    <div className="st-line" data-testid={`statement-line-${slug}`} data-need={line.needGb ?? "all"} data-his={line.his ? "1" : "0"} data-value={line.to?.yearly ?? 0}>
                      <label>
                        <span>كم جيجا تحتاج بالشهر؟</span>
                        <select
                          value={String(line.needGb ?? "all")}
                          onChange={(e) => setEdits((now) => ({ ...now, [r.key]: { ...now[r.key], needGb: e.target.value === "all" ? null : Number(e.target.value) } }))}
                          data-testid={`select-statement-need-${slug}`}
                        >
                          {NEEDS.map((n) => (
                            <option key={n.label} value={String(n.gb ?? "all")}>
                              {n.label}
                              {n.gb === TYPICAL_NEED && startNeed(r) === TYPICAL_NEED ? ` (متوسط المملكة ${TYPICAL_USE.gb})` : ""}
                            </option>
                          ))}
                        </select>
                      </label>
                      {line.to ? (
                        <p className="st-line-back" data-testid={`statement-line-back-${slug}`}>
                          وفّر لغاية <b>{moneyAr(line.to.yearly)}</b> ر.س بالسنة: {line.to.name}
                        </p>
                      ) : (
                        <p className="st-line-flat" data-testid={`statement-line-flat-${slug}`}>
                          ما لقينا باقة منشورة تغطي {needAr(line.needGb)} بأقل من فاتورتك.
                        </p>
                      )}
                    </div>
                  ) : null}
                  {phone ? (
                    // One bill may carry more than the line: a subscription paid through the company, a device's
                    // instalment. Each he names is a commitment of its own, and the line's saving is on the line alone.
                    <div className="st-extra" data-testid={`statement-extra-${slug}`}>
                      {extras.map((x, i) => (
                        <div key={x.id} className="st-extra-row">
                          <select
                            aria-label="وش هو"
                            value={x.pick}
                            onChange={(e) => setExtras(r.key, (list) => list.map((y) => (y.id === x.id ? repick(y, e.target.value) : y)))}
                            data-testid={`select-statement-extra-${slug}-${i}`}
                          >
                            {EXTRA_PICKS.map((k) => (
                              <option key={k.pick} value={k.pick}>
                                {k.label}
                              </option>
                            ))}
                          </select>
                          <input
                            inputMode="decimal"
                            dir="ltr"
                            aria-label="كم ريال بالشهر"
                            placeholder="ريال"
                            value={x.amount > 0 ? String(x.amount) : ""}
                            onChange={(e) => {
                              const n = Number(e.target.value.replace(/[^0-9.]/g, ""));
                              setExtras(r.key, (list) => list.map((y) => (y.id === x.id ? { ...y, amount: Number.isFinite(n) && n > 0 ? Math.min(Math.round(n * 100) / 100, 99_999) : 0 } : y)));
                            }}
                            data-testid={`input-statement-extra-${slug}-${i}`}
                          />
                          <button type="button" className="st-extra-x" aria-label="شيله" onClick={() => setExtras(r.key, (list) => list.filter((y) => y.id !== x.id))} data-testid={`button-statement-extra-x-${slug}-${i}`}>
                            ×
                          </button>
                        </div>
                      ))}
                      {extras.length < 4 ? (
                        <button type="button" className="k k-link st-extra-add" onClick={() => setExtras(r.key, (list) => [...list, newExtra(`x${Date.now().toString(36)}${list.length}`)])} data-testid={`button-statement-extra-${slug}`}>
                          {extras.length === 0 ? "الفاتورة فيها شي غير الباقة؟ (اشتراك أو قسط جهاز)" : "+ أضف شي ثاني"}
                        </button>
                      ) : null}
                      {extrasSum(extras) > 0 ? null : <p className="st-hint">لو الفاتورة فيها اشتراك (مثل OSN) أو قسط جهاز، افصله: نحسب توفير الباقة لحالها، وكل واحد ينضاف كالتزام باسمه.</p>}
                      {extrasSum(extras) > 0 ? (
                        rest > 0 ? (
                          <p className="st-extra-rest" data-testid={`statement-extra-rest-${slug}`} data-value={rest}>
                            الباقة لحالها: <b>{moneyAr(rest)}</b> ريال. والباقي ينضاف كالتزام لحاله.
                          </p>
                        ) : (
                          <p className="st-extra-rest is-over" role="alert" data-testid={`statement-extra-over-${slug}`}>
                            المجموع أكبر من الفاتورة نفسها ({moneyAr(r.amount)} ريال). راجع المبالغ.
                          </p>
                        )
                      ) : null}
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
          {(() => {
            // The bank's own fee on payments made abroad: said once, under the list, for the ticked ones.
            const withFee = sum.recurring.filter((x) => picked.includes(x.key) && (x.fee ?? 0) > 0);
            const total = withFee.reduce((t, x) => t + (x.fee ?? 0), 0);
            return withFee.length > 0 ? (
              <p className="st-note" data-testid="statement-fee-note" data-value={Math.round(total * 100) / 100}>
                بنكك أخذ رسوم عملية دولية على {countAr(withFee.length, "دفعة وحدة", "دفعتين", "دفعات", "دفعة")} من هذي ({moneyAr(total)} ريال). الرسوم تختلف من بطاقة لبطاقة، و«بطاقاتي» تحسبها لك.
              </p>
            ) : null;
          })()}
          {next ? (
            <p className="st-note" data-testid="statement-next-note">
              {picked.length === 0 ? "ما علّمت شي، فما ينضاف شي لالتزاماتك." : `المعلَّم (${tickedOf(sum.recurring).length}) ينضاف لالتزاماتك لما تكمّل.`}
            </p>
          ) : (
          <KButton
            block
            variant={lead === "commitments" ? "primary" : "secondary"}
            disabled={look || doubtful || done.commits > 0 || picked.length === 0}
            onClick={() => {
              if (sample) noteSampleFill();
              const list = tickedOf(sum.recurring);
              if (sum.recurring.some((r) => picked.includes(r.key) && partsOf(r).length > 0)) trackEvent("statement_split", {});
              onCommitments(list);
              setDone((d) => ({ ...d, commits: list.length }));
              trackEvent("statement_commitments", {});
            }}
            testId="button-statement-commitments"
          >
            {done.commits > 0 ? (
              <>
                <Check aria-hidden /> انضافت لالتزاماتك
              </>
            ) : (
              // What a bill carries besides its line is a commitment of its own, and is counted.
              `أضف ${tickedOf(sum.recurring).length === 1 ? "واحد" : tickedOf(sum.recurring).length} لالتزاماتي`
            )}
          </KButton>
          )}
        </>
      )}
    </section>
  );

  return (
    <KSheet
      open={open}
      onOpenChange={(v) => (onOpenChange(v), !v && reset())}
      title={sum ? (sample ? "كشف تجريبي" : "كشف حسابك") : SAMPLE_FIRST ? "كشف الحساب" : "ارفع كشف حسابك"}
      line={sum ? undefined : "كشف واحد يعبّي عنك بطاقاتك والتزاماتك وصرفك."}
      foot={
        look && sum ? (
          // After the try, his choice (4 Dec 2026, the owner: «يجيب خيار: تحب تجرب بكشف حسابك ولا تعبي بنفسك صرفك»،
          // «وملاحظة إن كشف شهرين أو ثلاثة أفضل»).
          <div className="st-choice" data-testid="statement-choice">
            <p className="st-choice-q">تحب تجرّب بكشف حسابك، ولا تعبّي صرفك بنفسك؟</p>
            <div className="st-choice-btns">
              <KButton block onClick={own} testId="button-statement-own">
                <FileUp aria-hidden /> بكشف حسابي
              </KButton>
              <KButton variant="secondary" block onClick={manual} testId="button-statement-manual">
                أعبّي بنفسي
              </KButton>
            </div>
            <p className="st-choice-note" data-testid="statement-choice-note">كشف شهرين أو ثلاثة أفضل: كل ما طال الكشف كان الحساب أدق.</p>
            {SAMPLE_FIRST && !wasSignedIn() ? (
              <button type="button" className="k k-link st-own" onClick={startOver} data-testid="button-statement-over">
                أو امسح المحفوظ في هالمتصفح وابدأ بالكشف التجريبي
              </button>
            ) : null}
          </div>
        ) : sample && sum ? (
          // 5 Dec 2026: one button fills the three sections with the statement for trying and opens «بطاقاتي» on its
          // result (`fillAll`), on whichever page the sheet was opened. His own statement is the small choice under it.
          <div className="st-choice" data-testid="statement-sample-on">
            <KButton block disabled={doubtful || asking || budgetOf(sum.monthly) <= 0} onClick={fillAll} testId="button-statement-next">
              عبّي الموقع بالتجريبي
            </KButton>
            <button type="button" className="k k-link st-own" onClick={own} data-testid="button-statement-own">
              أو جرّب بكشف حسابك أنت
            </button>
          </div>
        ) : next && sum ? (
          <KButton block disabled={doubtful || asking || budgetOf(sum.monthly) <= 0} onClick={goNext} testId="button-statement-next">
            {asking ? "نصنّف المتاجر…" : next.label}
          </KButton>
        ) : undefined
      }
    >
      <div ref={body} className={look ? "st is-sample" : "st"} data-testid="statement-sheet" data-sample={sample ? (fills ? "fills" : "1") : undefined}>
        {/* The walk through the reading: drawn inside the sheet, once the reading (and the shops' second opinion) is in. */}
        <Tour id="statement" steps={STATEMENT_TOUR} when={open && !!sum && !asking && !doubtful && !sample && !V4_HOME} within={sheetEl} />
        {!sum ? (
          <>
            {privacy}
            {/* 28 Nov 2026 (the owner: «خلي البوب اب يشرح له وش الفايدة منه»): what the statement does for him, before
                he picks a file. */}
            <section className="st-why" aria-labelledby="st-why-t" data-testid="statement-why">
              <h3 id="st-why-t">وش الفايدة؟</h3>
              <ul>
                <li>
                  <CreditCard aria-hidden />
                  <span>
                    <b>بطاقات تناسب صرفك الفعلي</b>
                    <small>نحسب فئات صرفك من عملياتك، بدل ما تقدّرها أنت.</small>
                  </span>
                </li>
                <li>
                  <CalendarClock aria-hidden />
                  <span>
                    <b>اشتراكاتك تنضاف لحالها</b>
                    <small>نلقى الدفعات المتكررة ونحطها في «الاشتراكات»، ونشوف وين أرخص.</small>
                  </span>
                </li>
                <li>
                  <ReceiptText aria-hidden />
                  <span>
                    <b>ميزانية جاهزة في «المصروفات»</b>
                    <small>متوسط صرفك بالشهر على كل بند يصير حدودك، وتتابع كم باقي لك.</small>
                  </span>
                </li>
              </ul>
            </section>
            <input
              ref={file}
              type="file"
              accept=".pdf,.xlsx,.xls,.csv,.txt,.tsv,.htm,.html,application/pdf,text/csv,text/plain,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
              hidden
              onChange={(e) => (onFile(e.target.files?.[0]), (e.target.value = ""))}
              data-testid="input-statement-file"
            />
            {SAMPLE_FIRST && !mayFill && !wasSignedIn() ? (
              // 5 Dec 2026 (the owner, in his own browser: «ما يشتغل عندي»): this browser keeps something of his, so
              // the statement for trying would be a look only. Said first, with the way to clear it and start on it
              // (two presses); the look and his own statement are the small choices under it.
              <>
                <p className="st-sample" role="note" data-testid="statement-kept-note">
                  <b>في هالمتصفح بيانات محفوظة من قبل.</b> الكشف التجريبي ما يكتب فوقها.
                </p>
                <KButton block disabled={busy} onClick={() => (sure ? startOver() : setSure(true))} testId="button-statement-clear">
                  {sure ? "متأكد؟ ينمسح كل المحفوظ في هالمتصفح" : "امسح المحفوظ وابدأ بالتجريبي"}
                </KButton>
                <button type="button" className="k k-link st-own" disabled={busy} onClick={trySample} data-testid="button-statement-sample">
                  بس ورّني الكشف التجريبي
                </button>
                <button type="button" className="k k-link st-own" disabled={busy} onClick={pick} data-testid="button-statement-pick">
                  <FileUp aria-hidden />
                  {busy ? "نقرأ الملف…" : "أو ارفع كشف حسابك أنت (PDF أو Excel أو CSV)"}
                </button>
              </>
            ) : SAMPLE_FIRST ? (
              // 5 Dec 2026 (the owner: «الكشف التجريبي هو بس الموجود اليوم، مع خيار اضافي صغير تحته اذا يبي يجرب حقه»).
              <>
                <KButton block disabled={busy} onClick={trySample} testId="button-statement-sample">
                  جرّب بكشف تجريبي
                </KButton>
                <p className="st-or st-sample-line">{mayFill ? "كشف بأرقام وهمية: نعبّي به الموقع عشان تشوفه كامل." : "شوف وش يطلع على كشف بأرقام وهمية."}</p>
                <button type="button" className="k k-link st-own" disabled={busy} onClick={pick} data-testid="button-statement-pick">
                  <FileUp aria-hidden />
                  {busy ? "نقرأ الملف…" : "أو ارفع كشف حسابك أنت (PDF أو Excel أو CSV)"}
                </button>
              </>
            ) : (
              <>
                <KButton block disabled={busy} onClick={pick} testId="button-statement-pick">
                  <FileUp aria-hidden />
                  {busy ? "نقرأ الملف…" : "اختر ملف الكشف (PDF أو Excel أو CSV)"}
                </KButton>
                {SAMPLE_OFFERED && (
                  <>
                    <KButton variant="secondary" block disabled={busy} onClick={trySample} testId="button-statement-sample">
                      جرّب بكشف تجريبي
                    </KButton>
                    <p className="st-or st-sample-line">ما تبي ترفع كشفك الحين؟ شوف وش يطلع على كشف بأرقام وهمية.</p>
                  </>
                )}
              </>
            )}
            {pasting ? (
              <>
                <p className="st-or">انسخ صفوف الكشف والصقها هنا</p>
                <textarea className="dy-paste" rows={5} dir="auto" value={text} onChange={(e) => setText(e.target.value)} placeholder="التاريخ، الوصف، المبلغ" data-testid="input-statement-paste" />
                <KButton variant="secondary" block disabled={text.trim().length < 10} onClick={() => (sampleFilled() ? own() : take(readStatement(text), "paste", "text"))} testId="button-statement-read">
                  اقرأ اللي لصقته
                </KButton>
              </>
            ) : (
              <button type="button" className="k k-link st-paste-open" onClick={() => setPasting(true)} data-testid="button-statement-paste-open">
                ما عندك ملف؟ الصق صفوف الكشف
              </button>
            )}
            {error ? (
              <p className="st-error" role="alert" data-testid="statement-error">
                {error}
              </p>
            ) : null}
            {error && next?.onSkip ? (
              <KButton
                variant="secondary"
                block
                onClick={() => {
                  trackEvent("statement_skip", {});
                  onOpenChange(false);
                  reset();
                  next.onSkip?.();
                }}
                testId="button-statement-skip"
              >
                أجاوب بنفسي بدل الكشف
              </KButton>
            ) : null}
          </>
        ) : (
          <>
            {sample ? (
              <p className="st-sample" role="note" data-testid="statement-sample-note">
                <b>هذا كشف تجريبي بأرقام وهمية.</b>
                {look ? " كذا يطلع كشفك أنت: صرفك بالشهر، اشتراكاتك اللي تتكرر، وكم تقدر توفّر. ما ينحفظ منه شيء." : null}
              </p>
            ) : null}
            {/* What he spends a month: the sum of the kinds listed under, to the riyal. A statement of payments that
                repeat and nothing else has no such sum, and then only the check is said. */}
            {budgetOf(sum.monthly) > 0 || proven ? (
            <section className="st-head" aria-label="صرفك بالشهر" data-testid="statement-head">
              {budgetOf(sum.monthly) > 0 ? (
                <>
                  <p className="st-head-l">صرفك بالشهر</p>
                  <p className="st-head-n" data-testid="statement-spend" data-value={budgetOf(sum.monthly)}>
                    <b>{moneyAr(budgetOf(sum.monthly))}</b> ر.س
                  </p>
                </>
              ) : null}
              {proven ? (
                <p className="st-head-ok" data-testid="statement-proof-ok">
                  <Check aria-hidden /> مطابق لرصيد الكشف
                </p>
              ) : null}
            </section>
            ) : null}
            {/* A reading the balance does not bear out, in whole or in part, is said here; one it does, at the foot. */}
            {proven ? null : proofLine}
            {short ? foundLine : null}
            {asking ? (
              <p className="st-note" role="status" data-testid="statement-ai">
                نصنّف أسماء المتاجر اللي ما عرفناها…
              </p>
            ) : null}
            {/* What the same spending would have brought back, and the subscription beside it. Not for a reading the balance does not bear out. */}
            {!doubtful ? <StatementPitch monthly={sum.monthly} recurring={pitchRows} lines={lines} kept={keptRows} onCards={toCards} onAgain={reset} /> : null}

            {/* 5 Dec 2026 (the owner: «فيه كلام كثير، مو يطلع بالداشبورد»): the statement for trying that fills shows the
                figure and its one button, and nothing of the long reading: what it read is seen in the three sections
                themselves. His own statement, and the look, keep the whole reading. */}
            {sample && fills ? null : V4_HOME && next && !more ? (
              // 7 Dec 2026 (a team member: «رحلة العميل سهله وبسيطه واحترافية»): on the way from the start the
              // reading was some seven phone screens between the figure and the next step. The figure and the
              // button stand alone; the whole reading is one press away, and what was ticked goes on as it was.
              <button type="button" className="k k-link st-more" onClick={() => setMore(true)} data-testid="button-statement-more">
                {sum.recurring.length > 0 ? `راجع وش لقينا في كشفك: ${countAr(sum.recurring.length, "التزام واحد", "التزامين", "التزامات", "التزام")} وعملياتك` : "راجع وش لقينا في كشفك"}
              </button>
            ) : (
              <>
                {(lead === "commitments" || (next && !lead) ? ["rec", "ops", "kinds"] : lead === "ops" ? ["ops", "kinds", "rec"] : ["kinds", "ops", "rec"]).map((part) => (part === "kinds" ? kindsPart : part === "ops" ? opsPart : recPart))}
                <section className="st-part" aria-labelledby="st-r">
                  <h3 id="st-r">قراءة الكشف</h3>
                  {short ? null : foundLine}
                  {proven ? proofLine : null}
                  {privacy}
                </section>
                <button type="button" className="k k-link" onClick={reset} data-testid="button-statement-again">
                  اقرأ كشف ثاني
                </button>
              </>
            )}
          </>
        )}
      </div>
    </KSheet>
  );
}
