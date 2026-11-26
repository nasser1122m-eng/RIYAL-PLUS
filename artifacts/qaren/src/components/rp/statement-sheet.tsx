import { useMemo, useRef, useState } from "react";
import { Check, FileUp, ShieldCheck } from "lucide-react";

import { KButton, KSheet } from "@/components/kit";
import { categoryIcon } from "@/components/rp/category-icon";
import { trackEvent } from "@/lib/analytics";
import { DAILY_CATS, budgetOf, moneyAr, type DailyCat, type KnownStore } from "@/lib/daily";
import { readStatement, summarize, type Recurring, type StatementRead } from "@/lib/statement";

/**
 * «ارفع كشف حسابك» on «صرفي» (a trial, 26 Nov 2026): he picks his statement's file or pastes its rows, sees what we
 * read (a month's spending on each kind, and what repeats), and accepts either or both. The reading is
 * lib/statement.ts, in his browser; nothing is sent or kept.
 */
const MAX_BYTES = 3_000_000;

export function StatementSheet({
  open,
  onOpenChange,
  answered,
  stores,
  onBudget,
  onCommitments,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  answered: Record<string, DailyCat>;
  stores: KnownStore[];
  onBudget: (limits: Record<DailyCat, number>) => void;
  onCommitments: (list: Recurring[]) => void;
}) {
  const [read, setRead] = useState<StatementRead | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [done, setDone] = useState<{ budget: boolean; commits: number }>({ budget: false, commits: 0 });
  const file = useRef<HTMLInputElement | null>(null);
  const sum = useMemo(() => (read && read.txs.length > 0 ? summarize(read.txs, answered, stores) : null), [read, answered, stores]);

  const take = (raw: string, source: "file" | "paste") => {
    const result = readStatement(raw);
    setDone({ budget: false, commits: 0 });
    if (result.txs.length === 0) {
      setRead(null);
      setError("ما قدرنا نقرأ عمليات من هذا الملف. نقرأ الحين ملفات CSV (أو جدول تنسخه من الكشف): كل صف فيه تاريخ ووصف ومبلغ.");
      trackEvent("statement_read", { source, rows: 0 });
      return;
    }
    setError(null);
    setRead(result);
    setPicked(summarize(result.txs, answered, stores).recurring.map((r) => r.key));
    trackEvent("statement_read", { source, rows: result.txs.length });
  };
  const onFile = (f: File | undefined) => {
    if (!f) return;
    if (f.size > MAX_BYTES) return setError("الملف كبير. نزّل كشف ثلاثة أشهر أو أقل.");
    if (!/\.(csv|txt|tsv)$/i.test(f.name) && !/^text\//.test(f.type)) return setError("نقرأ الحين ملفات CSV فقط. من تطبيق بنكك اختر تنزيل الكشف بصيغة CSV، أو افتح ملف Excel واحفظه CSV.");
    f.text()
      .then((raw) => take(raw, "file"))
      .catch(() => setError("ما قدرنا نفتح الملف."));
  };
  const reset = () => {
    setRead(null);
    setError(null);
    setText("");
    setDone({ budget: false, commits: 0 });
  };

  return (
    <KSheet open={open} onOpenChange={(v) => (onOpenChange(v), !v && reset())} title="ارفع كشف حسابك" line="تجريبي: نقرأ الكشف ونعبّي عنك بنود صرفك والتزاماتك المتكررة.">
      <div className="st" data-testid="statement-sheet">
        <p className="st-private">
          <ShieldCheck aria-hidden />
          الملف يُقرأ على جهازك فقط. ما يُرفع لنا، وما نحفظه، وما نقرأ رصيدك.
        </p>

        {!sum ? (
          <>
            <input ref={file} type="file" accept=".csv,.txt,.tsv,text/csv,text/plain" hidden onChange={(e) => (onFile(e.target.files?.[0]), (e.target.value = ""))} data-testid="input-statement-file" />
            <KButton block onClick={() => file.current?.click()} testId="button-statement-pick">
              <FileUp aria-hidden />
              اختر ملف الكشف (CSV)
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
              <KButton
                block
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
              <p className="st-note">نفس الاسم كل شهر، بنفس المبلغ والموعد تقريباً. شيل العلامة عن اللي مو التزام.</p>
              {sum.recurring.length === 0 ? (
                <p className="st-note">ما لقينا دفعة تتكرر كل شهر في هالكشف. كشف شهرين أو أكثر يبيّنها.</p>
              ) : (
                <>
                  <ul className="st-rec">
                    {sum.recurring.map((r) => {
                      const on = picked.includes(r.key);
                      return (
                        <li key={r.key}>
                          <button type="button" className={on ? "is-on" : undefined} aria-pressed={on} onClick={() => setPicked((now) => (on ? now.filter((k) => k !== r.key) : [...now, r.key]))} data-testid={`button-statement-rec-${r.key.replace(/\s+/g, "-")}`}>
                            <span className="st-check" aria-hidden>
                              {on ? <Check /> : null}
                            </span>
                            <span className="st-rec-w">
                              <b>{r.name}</b>
                              <small>
                                تكرر {r.months === 2 ? "شهرين" : `${r.months} شهور`}، يوم {r.day}
                              </small>
                            </span>
                            <em>{moneyAr(r.amount)} ريال</em>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                  <KButton
                    block
                    variant="secondary"
                    disabled={done.commits > 0 || picked.length === 0}
                    onClick={() => {
                      const list = sum.recurring.filter((r) => picked.includes(r.key));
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
