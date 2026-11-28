import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "wouter";
import { Check, FileUp, ShieldCheck, Wallet, X } from "lucide-react";

import { KBar, KButton, KChip } from "@/components/kit";
import { categoryIcon } from "@/components/rp/category-icon";
import { KIND_MAIN, SpendDonut, kindTone, type DonutPart } from "@/components/rp/spend-donut";
import { trackEvent } from "@/lib/analytics";
import { dateAr, everyLabel, loadCommit, saveCommit } from "@/lib/commitments";
import { DAILY_CATS, catLabel, loadDaily, moneyAr, riyadhNow, type DailyCat, type KnownStore } from "@/lib/daily";
import { WALLET_CATS, WALLET_MAX_TOTAL, WALLET_MIN_TOTAL, type WalletChoice } from "@/lib/my-wallet";
import { SUBS } from "@/lib/site-tabs";
import { lastMonths, namesToAsk, readRows, summarize, type StatementTx, type Verdict } from "@/lib/statement";
import { aiOn, secondOpinion } from "@/lib/statement-ai";
import { RECUR_AR, commitName, commitmentsFrom } from "@/lib/statement-commitments";
import { FileError, fileGrid, type FileProblem } from "@/lib/statement-file";
import "./daily.css";
import "./wallet-statement.css";

/**
 * «ارفع كشف حسابك» in the wallet's questions (28 Nov 2026, the owner: «في خيار ثاني نبغاه يرفع كشف حساب، لآخر شهر
 * أو شهرين أو 3 شهور… ونبغى ندرب AI إنه يحلل البيانات هذه: يختار البطاقات، ويحلل صرفه، ويكتشف التزاماته ويحطها
 * على طول عنده في التزاماتي»).
 *
 * One file gives the three: his month's spending on each kind (which is what the cards are chosen on, by the same
 * engine as the answers he would have tapped), and the payments that repeat, which go into «التزاماتي» when he
 * presses the last button. He sees all of it first, and may untick a commitment.
 *
 * It is marked «تجريبي», as the same reading is on «صرفي»: no real statement was at hand when it was built, so
 * what it reads is shown back to him before any of it is used.
 *
 * The site's promises hold (lib/statement.ts, lib/statement-ai.ts): the file is read on his device and is not
 * uploaded or kept; no balance is read; no password is asked for, a bank's or a file's. Only the names of shops we
 * do not know go to the language model, and the card says so before he picks a file.
 */
export type Months = 1 | 2 | 3;
const MONTHS: { key: Months; label: string }[] = [
  { key: 1, label: "شهر" },
  { key: 2, label: "شهرين" },
  { key: 3, label: "3 شهور" },
];

export interface StatementResult {
  /** Every payment read, as far back as three months: the months he picks are cut from these. */
  txs: StatementTx[];
  unread: number;
  verdicts: Record<string, Verdict>;
  /** The language model answered for at least one name. */
  ai: boolean;
  stores: KnownStore[];
  answered: Record<string, DailyCat>;
}

const PROBLEMS: Record<FileProblem | "empty", string> = {
  "too-large": "الملف كبير. نزّل كشف ثلاثة أشهر أو أقل.",
  "old-excel": "هذا ملف Excel قديم (xls). افتحه واحفظه بصيغة xlsx أو CSV، أو نزّل الكشف PDF.",
  locked: "هذا الملف مقفول بكلمة سر، وما نطلب كلمة سر أبداً. نزّل من بنكك نسخة بدون كلمة سر.",
  "no-text": "هذا الملف صورة ما فيها نص نقرأه. نزّل الكشف من تطبيق بنكك PDF أو Excel.",
  "old-browser": "متصفحك ما يفتح هذا الملف. حدّث المتصفح، أو نزّل الكشف بصيغة CSV.",
  failed: "ما قدرنا نفتح هذا الملف. جرّب تنزّل الكشف من بنكك مرة ثانية.",
  empty: "ما لقينا عمليات في هذا الملف. نقرأ كشف البنك PDF أو Excel أو CSV: كل صف فيه تاريخ ووصف ومبلغ.",
};

/** The library's stores, for a shop's kind by its name: asked for once, and an empty list when it does not come. */
let storesAsked: Promise<KnownStore[]> | null = null;
const storesOnce = (): Promise<KnownStore[]> =>
  (storesAsked ??= Promise.race([
    fetch("/api/stores")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: { stores?: KnownStore[] }) => (Array.isArray(d.stores) ? d.stores : [])),
    new Promise<KnownStore[]>((done) => setTimeout(() => done([]), 5000)),
  ]).catch(() => []));

/** The second way to answer «كم تصرف؟»: his statement's file, and how many months of it to read. */
export function StatementPick({ months, onMonths, onResult }: { months: Months; onMonths: (m: Months) => void; onResult: (r: StatementResult) => void }) {
  const [busy, setBusy] = useState<null | "read" | "sort">(null);
  const [error, setError] = useState<string | null>(null);
  const [ai, setAi] = useState(false);
  const input = useRef<HTMLInputElement | null>(null);
  // He may leave the step while a file is being read (a total tapped, «رجوع»): what was read is then let go.
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    void aiOn().then((on) => here.current && setAi(on));
    void storesOnce();
    return () => {
      here.current = false;
    };
  }, []);

  const take = async (file: File | undefined) => {
    if (!file || busy) return;
    setError(null);
    setBusy("read");
    try {
      const [{ grid, kind }, stores] = await Promise.all([fileGrid(file), storesOnce()]);
      if (!here.current) return;
      const read = readRows(grid);
      const txs = lastMonths(read.txs, 3).txs;
      if (txs.length === 0) {
        setError(PROBLEMS.empty);
        trackEvent("wallet_statement_read", { ok: false, why: "empty", kind });
        return;
      }
      const answered = loadDaily().merchantCats;
      let verdicts: Record<string, Verdict> = {};
      if (ai) {
        setBusy("sort");
        verdicts = await secondOpinion(namesToAsk(txs, answered, stores));
        if (!here.current) return;
      }
      // What the counter is told: that a file was read, and of which kind. Nothing of what the file holds.
      trackEvent("wallet_statement_read", { ok: true, kind, ai: Object.keys(verdicts).length > 0 });
      onResult({ txs, unread: read.unread, verdicts, ai: Object.keys(verdicts).length > 0, stores, answered });
    } catch (err) {
      if (!here.current) return;
      const why = err instanceof FileError ? err.problem : "failed";
      setError(PROBLEMS[why]);
      trackEvent("wallet_statement_read", { ok: false, why });
    } finally {
      if (here.current) setBusy(null);
    }
  };

  return (
    <div className="ws-card" data-testid="statement-pick" aria-busy={busy != null}>
      <div className="ws-card-head">
        <span className="ws-card-icon" aria-hidden>
          <FileUp />
        </span>
        <div>
          <h3>
            ارفع كشف حسابك <span className="dy-trial-tag">تجريبي</span>
          </h3>
          <p>نحسب صرفك، نقترح لك البطاقات، ونطلّع التزاماتك المتكررة.</p>
        </div>
      </div>
      <div className="ws-months">
        <span id="ws-months">كشف آخر</span>
        <div role="radiogroup" aria-labelledby="ws-months">
          {MONTHS.map((m) => (
            <KChip key={m.key} as="radio" chosen={months === m.key} onClick={() => onMonths(m.key)} testId={`chip-statement-months-${m.key}`}>
              {m.label}
            </KChip>
          ))}
        </div>
      </div>
      <input ref={input} type="file" accept=".pdf,.xlsx,.xls,.csv,.txt,.tsv,application/pdf,text/csv,text/plain,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel" hidden onChange={(e) => (void take(e.target.files?.[0]), (e.target.value = ""))} data-testid="input-statement-file" />
      {busy ? (
        <p className="ws-busy" role="status" data-testid="statement-busy">
          <i aria-hidden />
          {busy === "read" ? "نقرأ كشفك على جهازك…" : "الذكاء الاصطناعي يصنّف المحلات…"}
        </p>
      ) : (
        <KButton block onClick={() => input.current?.click()} testId="button-statement-pick">
          <FileUp aria-hidden />
          اختر ملف الكشف
        </KButton>
      )}
      <p className="ws-types">PDF أو Excel أو CSV</p>
      {error ? (
        <p className="st-error" role="alert" data-testid="statement-error">
          {error}
        </p>
      ) : null}
      <p className="st-private" data-testid="statement-private">
        <ShieldCheck aria-hidden />
        <span>
          الملف يُقرأ على جهازك. ما يُرفع لنا، وما نحفظه، وما نقرأ رصيدك.
          {ai ? " أسماء المحلات اللي ما نعرفها بس تروح للذكاء الاصطناعي عشان يصنّفها: بدون مبالغ، بدون تواريخ، بدون رقم حساب." : ""}
        </span>
      </p>
    </div>
  );
}

/** What the last button leaves for «محفظتي» to say once: how many commitments went into «التزاماتي». */
const ADDED_KEY = "rp-statement-added";

const MAIN_CATS: DailyCat[] = [...KIND_MAIN];

/** What we read, before anything is used: the month's spending by kind, and the payments that repeat. */
export function StatementReview({
  result,
  months,
  onMonths,
  doneLabel,
  guest,
  onDone,
  onAgain,
}: {
  result: StatementResult;
  months: Months;
  onMonths: (m: Months) => void;
  doneLabel: string;
  /** A visitor without an account keeps nothing, so his commitments are shown and not saved. */
  guest: boolean;
  onDone: (spend: { total: number; amounts: WalletChoice["amounts"] }) => void;
  onAgain: () => void;
}) {
  const win = useMemo(() => lastMonths(result.txs, months), [result.txs, months]);
  const sum = useMemo(() => summarize(win.txs, result.answered, result.stores, { months: win.months, verdicts: result.verdicts, once: true }), [win, result]);
  const total = DAILY_CATS.reduce((t, { key }) => t + sum.monthly[key], 0);
  // Ticked from the start: the ones we are sure of. The rest wait for his word.
  const sure = useMemo(() => sum.recurring.filter((r) => r.sure).map((r) => r.key), [sum]);
  const [picked, setPicked] = useState<string[]>(sure);
  useEffect(() => setPicked(sure), [sure]);

  // The five kinds with a colour of their own, and the rest in one part. A kind under a hundredth of the month is
  // too thin to draw or to tap, so it goes with the rest: the sum the ring shows stays the month's.
  const drawn = MAIN_CATS.filter((key) => sum.monthly[key] >= total / 100);
  const parts: DonutPart[] = [
    ...drawn.map((key) => ({ key, label: catLabel(key), value: sum.monthly[key], color: kindTone(key), Icon: categoryIcon(key) })),
    { key: "rest", label: "سفر وأخرى", value: total - drawn.reduce((t, key) => t + sum.monthly[key], 0), color: kindTone("other"), Icon: Wallet },
  ].filter((p) => p.value > 0);

  const finish = () => {
    // Inside what «محفظتي» takes: a statement of a business, say, can run past it.
    const amounts: WalletChoice["amounts"] = {};
    for (const { key } of WALLET_CATS) if (sum.monthly[key] > 0) amounts[key] = Math.min(sum.monthly[key], WALLET_MAX_TOTAL);
    let added = 0;
    if (!guest) {
      const state = loadCommit();
      const fresh = commitmentsFrom(sum.recurring.filter((r) => picked.includes(r.key)), state.items, riyadhNow().slice(0, 10));
      if (fresh.length > 0 && saveCommit({ ...state, items: [...state.items, ...fresh] })) added = fresh.length;
      try {
        if (added > 0) window.sessionStorage.setItem(ADDED_KEY, String(added));
      } catch {
        // No storage: the commitments are in, the page just does not say so.
      }
    }
    trackEvent("wallet_statement_done", { months, commits: added > 0, ai: result.ai });
    onDone({ total: Math.min(total, WALLET_MAX_TOTAL), amounts });
  };

  return (
    <section className="k-stack ws" aria-labelledby="wq-kinds" data-testid="statement-review">
      <h2 id="wq-kinds" className="k-question" tabIndex={-1}>
        هذا اللي قريناه من كشفك
      </h2>
      <div className="dy-plate ws-plate" data-testid="statement-spend">
        <p className="dy-plate-label">صرفك بالشهر</p>
        <p className="dy-plate-figure">
          <span data-testid="statement-month-total">{moneyAr(total)}</span>
          <small>ريال</small>
        </p>
        <p className="dy-plate-sub" data-testid="statement-found">
          من <b>{win.txs.length}</b> عملية، بين <b>{dateAr(win.from)}</b> و<b>{dateAr(win.to)}</b>
          {result.unread > 0 ? `، و${result.unread} صف ما انقرأ` : ""}.
        </p>
        <div className="ws-months">
          <span id="ws-months-2">احسب على آخر</span>
          <div role="radiogroup" aria-labelledby="ws-months-2">
            {MONTHS.map((m) => (
              <KChip key={m.key} as="radio" chosen={months === m.key} onClick={() => onMonths(m.key)} testId={`chip-review-months-${m.key}`}>
                {m.label}
              </KChip>
            ))}
          </div>
        </div>
        {sum.unknown > 0 ? (
          <p className="dy-plate-sub" data-testid="statement-unknown">
            {sum.unknown === 1 ? "عملية واحدة" : sum.unknown === 2 ? "عمليتين" : sum.unknown <= 10 ? `${sum.unknown} عمليات` : `${sum.unknown} عملية`} ما عرفنا نوعها، حسبناها «أخرى».
          </p>
        ) : null}
        {parts.length > 0 ? (
          <div className="dy-disc">
            <SpendDonut parts={parts} totalLabel="بالشهر" />
          </div>
        ) : null}
      </div>

      <section className="ws-box" aria-labelledby="ws-rec" data-testid="statement-commitments">
        <h3 id="ws-rec">التزاماتك المتكررة</h3>
        {sum.recurring.length === 0 ? (
          <p className="ws-line">ما لقينا دفعة تتكرر في هالكشف. كشف 3 شهور يبيّنها.</p>
        ) : (
          <>
            <p className="ws-line">{guest ? "هذي اللي لقيناها. سجّل دخولك عشان تنحفظ في «التزاماتي»." : "المعلَّم ينضاف إلى «التزاماتي». شيل العلامة عن اللي ما تبيه."}</p>
            <ul className="ws-rec">
              {sum.recurring.map((r) => {
                const on = picked.includes(r.key);
                const id = r.key.replace(/\s+/g, "-");
                return (
                  <li key={r.key}>
                    <button type="button" className={on ? "is-on" : undefined} aria-pressed={on} onClick={() => setPicked((now) => (on ? now.filter((k) => k !== r.key) : [...now, r.key]))} data-testid={`button-statement-rec-${id}`}>
                      <span className="st-check" aria-hidden>
                        {on ? <Check /> : null}
                      </span>
                      <span className="ws-rec-w">
                        <b>{commitName(r)}</b>
                        <span>
                          {r.kind === "rent" ? "" : `${RECUR_AR[r.kind]} · `}
                          {everyLabel(r.every)} · {r.times === 1 ? "مرة واحدة في الكشف" : r.times === 2 ? "شفناه مرتين" : `شفناه ${r.times} مرات`}
                        </span>
                      </span>
                      <em>{moneyAr(r.amount)} ريال</em>
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </section>

      {total < WALLET_MIN_TOTAL ? (
        <p className="st-error" role="alert" data-testid="statement-low">
          الصرف في هالكشف أقل من {moneyAr(WALLET_MIN_TOTAL)} ريال بالشهر، وما يكفي نحسب عليه بطاقاتك. ارجع واختر تقديرك.
        </p>
      ) : null}
      <KBar>
        <KButton block onClick={finish} disabled={total < WALLET_MIN_TOTAL} testId="button-wallet-quick-done">
          {doneLabel}
        </KButton>
        <KButton variant="link" onClick={onAgain} testId="button-statement-again">
          اقرأ كشف ثاني
        </KButton>
      </KBar>
    </section>
  );
}

/** On «محفظتي», once, after a statement: how many commitments went into «التزاماتي», and the way there. */
export function StatementAdded() {
  const [count, setCount] = useState(() => {
    try {
      const n = Number(window.sessionStorage.getItem(ADDED_KEY));
      return Number.isInteger(n) && n > 0 ? n : 0;
    } catch {
      return 0;
    }
  });
  // Said once: the note is taken down as soon as it has been read into the page.
  useEffect(() => {
    try {
      window.sessionStorage.removeItem(ADDED_KEY);
    } catch {
      // No storage: nothing was kept.
    }
  }, []);
  if (count === 0) return null;
  return (
    <div className="ws-added" role="status" data-testid="statement-added">
      <Check aria-hidden />
      <p>
        أضفنا <b>{count === 1 ? "التزام واحد" : count === 2 ? "التزامين" : count <= 10 ? `${count} التزامات` : `${count} التزام`}</b> من كشفك إلى «التزاماتي».
      </p>
      <Link href={SUBS} className="ws-added-go" data-testid="link-statement-added">
        افتح التزاماتي
      </Link>
      <button type="button" onClick={() => setCount(0)} aria-label="إغلاق" data-testid="button-statement-added-close">
        <X aria-hidden />
      </button>
    </div>
  );
}
