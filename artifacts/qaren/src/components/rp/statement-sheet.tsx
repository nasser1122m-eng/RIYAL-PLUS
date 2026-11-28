import { useMemo, useRef, useState } from "react";
import { CalendarClock, Check, CreditCard, FileUp, ReceiptText, ShieldCheck } from "lucide-react";

import { KButton, KSheet } from "@/components/kit";
import { categoryIcon } from "@/components/rp/category-icon";
import { trackEvent } from "@/lib/analytics";
import { DAILY_CATS, budgetOf, moneyAr, type DailyCat, type KnownStore } from "@/lib/daily";
import { StatementFileError, statementTable } from "@/lib/statement-file";
import { readStatement, summarize, type RecurEvery, type RecurKind, type Recurring, type StatementRead } from "@/lib/statement";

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
 * lib/statement.ts, in his browser; nothing is sent or kept.
 */

export function StatementSheet({
  open,
  onOpenChange,
  answered,
  stores,
  onBudget,
  onCommitments,
  onWallet,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  answered: Record<string, DailyCat>;
  stores: KnownStore[];
  onBudget: (limits: Record<DailyCat, number>) => void;
  onCommitments: (list: Recurring[]) => void;
  /** His spending by kind, for the wallet's answers (28 Nov 2026: one statement fills the three services). */
  onWallet?: (monthly: Record<DailyCat, number>) => void;
}) {
  const [read, setRead] = useState<StatementRead | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  // What he changed on a row before adding it: what it is, and how often it comes.
  const [edits, setEdits] = useState<Record<string, { kind?: RecurKind; every?: RecurEvery }>>({});
  const rowOf = (r: Recurring): Recurring => ({ ...r, ...edits[r.key] });
  const [done, setDone] = useState<{ budget: boolean; commits: number; wallet?: boolean }>({ budget: false, commits: 0 });
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement | null>(null);
  const sum = useMemo(() => (read && read.txs.length > 0 ? summarize(read.txs, answered, stores) : null), [read, answered, stores]);

  const take = (raw: string, source: "file" | "paste") => {
    const result = readStatement(raw);
    setDone({ budget: false, commits: 0 });
    if (result.txs.length === 0) {
      setRead(null);
      setError("ما قدرنا نقرأ عمليات من هذا الملف. نقرأ كشوف PDF و Excel و CSV اللي فيها جدول عمليات: كل صف فيه تاريخ ووصف ومبلغ. إذا كشفك غير كذا، انسخ صفوفه والصقها تحت.");
      trackEvent("statement_read", { source, rows: 0 });
      return;
    }
    setError(null);
    setRead(result);
    // Ticked from the start: the names we know sell a subscription or send a bill. Rent, instalments and the names we
    // do not know wait for his word.
    setPicked(summarize(result.txs, answered, stores).recurring.filter((r) => r.sure && (r.kind === "sub" || r.kind === "bill")).map((r) => r.key));
    setEdits({});
    trackEvent("statement_read", { source, rows: result.txs.length });
  };
  const onFile = (f: File | undefined) => {
    if (!f) return;
    setError(null);
    setBusy(true);
    statementTable(f)
      .then((raw) => take(raw, "file"))
      .catch((err) => setError(err instanceof StatementFileError ? err.message : "ما قدرنا نفتح الملف."))
      .finally(() => setBusy(false));
  };
  const reset = () => {
    setRead(null);
    setError(null);
    setText("");
    setDone({ budget: false, commits: 0 });
  };

  return (
    <KSheet open={open} onOpenChange={(v) => (onOpenChange(v), !v && reset())} title="ارفع كشف حسابك" line="تجريبي: كشف واحد يعبّي عنك بطاقاتك والتزاماتك وصرفك.">
      <div className="st" data-testid="statement-sheet">
        <p className="st-private">
          <ShieldCheck aria-hidden />
          الملف يُقرأ على جهازك فقط. ما يُرفع لنا، وما نحفظه، وما نقرأ رصيدك.
        </p>

        {!sum ? (
          <>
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
                    <small>نلقى الدفعات المتكررة ونحطها في «التزاماتي»، ونشوف وين أرخص.</small>
                  </span>
                </li>
                <li>
                  <ReceiptText aria-hidden />
                  <span>
                    <b>ميزانية جاهزة في «صرفي»</b>
                    <small>متوسط صرفك بالشهر على كل بند يصير حدودك، وتتابع كم باقي لك.</small>
                  </span>
                </li>
              </ul>
            </section>
            <input ref={file} type="file" accept=".pdf,.xlsx,.xls,.csv,.txt,.tsv,application/pdf,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv,text/plain" hidden onChange={(e) => (onFile(e.target.files?.[0]), (e.target.value = ""))} data-testid="input-statement-file" />
            <KButton block disabled={busy} onClick={() => file.current?.click()} testId="button-statement-pick">
              <FileUp aria-hidden />
              {busy ? "نقرأ الملف…" : "اختر ملف الكشف (PDF أو Excel أو CSV)"}
            </KButton>
            <p className="st-or">أو انسخ صفوف الكشف والصقها هنا</p>
            <textarea className="dy-paste" rows={5} dir="auto" value={text} onChange={(e) => setText(e.target.value)} placeholder="التاريخ، الوصف، المبلغ" data-testid="input-statement-paste" />
            <KButton variant="secondary" block disabled={text.trim().length < 10} onClick={() => take(text, "paste")} testId="button-statement-read">
              اقرأ اللي لصقته
            </KButton>
            {error ? (
              <p className="st-error" role="alert" data-testid="statement-error">
                {error}
              </p>
            ) : null}
          </>
        ) : (
          <>
            <p className="st-found" data-testid="statement-found">
              قرينا <b>{read!.txs.length}</b> عملية من <b>{sum.months.length === 1 ? "شهر واحد" : sum.months.length === 2 ? "شهرين" : `${sum.months.length} شهور`}</b>
              {read!.ignored > 0 ? `، وتركنا ${read!.ignored} (إيداعات وتحويلات)` : ""}
              {read!.unread > 0 ? `، و${read!.unread} صف ما انقرأ` : ""}.
            </p>

            <section className="st-part" aria-labelledby="st-b">
              <h3 id="st-b">صرفك بالشهر على كل بند</h3>
              <p className="st-note">متوسط الشهر، بدون الدفعات المتكررة اللي تحت.</p>
              <ul className="st-cats">
                {DAILY_CATS.filter(({ key }) => sum.monthly[key] > 0).map(({ key, label }) => {
                  const Icon = categoryIcon(key);
                  return (
                    <li key={key}>
                      <span>
                        {Icon ? <Icon aria-hidden /> : null} {label}
                      </span>
                      <b>{moneyAr(sum.monthly[key])} ريال</b>
                    </li>
                  );
                })}
              </ul>
              {sum.unknown > 0 ? <p className="st-note">{sum.unknown} عملية ما عرفنا بندها، حسبناها تحت «أخرى».</p> : null}
              {onWallet ? (
                <KButton
                  block
                  disabled={!!done.wallet || budgetOf(sum.monthly) <= 0}
                  onClick={() => {
                    onWallet(sum.monthly);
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
              <KButton
                block
                variant={onWallet ? "secondary" : "primary"}
                disabled={done.budget || budgetOf(sum.monthly) <= 0}
                onClick={() => {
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
                  `اعتمدها ميزانيتي: ${moneyAr(budgetOf(sum.monthly))} ريال بالشهر`
                )}
              </KButton>
            </section>

            <section className="st-part" aria-labelledby="st-c">
              <h3 id="st-c">يتكرر عليك دفعه</h3>
              <p className="st-note">نفس الاسم بنفس المبلغ والموعد تقريباً. علّمنا على الشركات اللي نعرف إن لها اشتراك أو فاتورة، والباقي نسألك عنه. عدّل النوع والتكرار قبل الإضافة.</p>
              {sum.recurring.length === 0 ? (
                <p className="st-note">ما لقينا دفعة تتكرر في هالكشف. كشف ثلاثة أشهر أو أكثر يبيّنها.</p>
              ) : (
                <>
                  <ul className="st-rec">
                    {sum.recurring.map((raw) => {
                      const r = rowOf(raw);
                      const on = picked.includes(r.key);
                      const ask = !raw.sure ? "ما نعرف هالاسم. هل هو اشتراك أو التزام عليك؟" : raw.kind === "rent" ? "يبدو إنه إيجار. نعتمده تحت «الإيجار»؟" : raw.kind === "loan" ? "يبدو إنه قسط. نعتمده تحت «قسط»؟" : null;
                      return (
                        <li key={r.key} className={on ? "is-on" : undefined} data-testid={`statement-rec-${r.key.replace(/\s+/g, "-")}`}>
                          <button type="button" className="st-rec-main" aria-pressed={on} onClick={() => setPicked((now) => (on ? now.filter((k) => k !== r.key) : [...now, r.key]))} data-testid={`button-statement-rec-${r.key.replace(/\s+/g, "-")}`}>
                            <span className="st-check" aria-hidden>
                              {on ? <Check /> : null}
                            </span>
                            <span className="st-rec-w">
                              <b>{r.name}</b>
                              <small>
                                شفناه {r.times === 2 ? "مرتين" : `${r.times} مرات`}، يوم {r.day}
                              </small>
                            </span>
                            <em>{moneyAr(r.amount)} ريال</em>
                          </button>
                          {ask ? <p className="st-ask">{ask}</p> : null}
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
                        </li>
                      );
                    })}
                  </ul>
                  <KButton
                    block
                    variant="secondary"
                    disabled={done.commits > 0 || picked.length === 0}
                    onClick={() => {
                      const list = sum.recurring.filter((r) => picked.includes(r.key)).map(rowOf);
                      onCommitments(list);
                      setDone((d) => ({ ...d, commits: list.length }));
                      trackEvent("statement_commitments", { count: list.length });
                    }}
                    testId="button-statement-commitments"
                  >
                    {done.commits > 0 ? (
                      <>
                        <Check aria-hidden /> انضافت لالتزاماتك
                      </>
                    ) : (
                      `أضف ${picked.length === 1 ? "واحد" : picked.length} لالتزاماتي`
                    )}
                  </KButton>
                </>
              )}
            </section>
            <button type="button" className="k k-link" onClick={reset} data-testid="button-statement-again">
              اقرأ كشف ثاني
            </button>
          </>
        )}
      </div>
    </KSheet>
  );
}
