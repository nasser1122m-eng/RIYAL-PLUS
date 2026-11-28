import { useMemo, useState } from "react";
import { CalendarCheck, ChevronDown, ChevronRight } from "lucide-react";

import { KButton, KSheet } from "@/components/kit";
import { trackEvent } from "@/lib/analytics";
import { EVERY, nextFromDate, nextFromLast, paymentAfter, type Commitment, type Every } from "@/lib/commitments";
import { formatDate } from "@/lib/format";
import { money } from "@/lib/subs-catalog";

import "./commit-dates.css";

/**
 * «حدّد المواعيد» (28 Nov 2026, the owner's pick: a quick question for each commitment). His commitments that have no
 * day come one at a time: how often it is taken, the day of the month, and, for one that is not monthly, the month
 * it began, from a list of all the months, so the next one can be worked out («كل 3 أشهر»). One that renews by days
 * («كل 28 يوم») is asked the last day it was taken. He sees the next two days before he moves on, each answer is saved
 * as he moves on, and «رجوع» takes him to the one before to correct it.
 */
const REPEATS: Every[] = ["month", "four", "quarter", "half", "year"];
const MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
const addDaysIso = (iso: string, n: number): string => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
/** Renews by days, not by the month: weekly, or every four weeks (a prepaid line). */
const byDays = (e: Every): boolean => e === "week" || e === "four";

/** Every month he could mean, this one first and two years back, named with its year. */
function monthsBack(today: string): { iso: string; label: string }[] {
  const y = Number(today.slice(0, 4));
  const m = Number(today.slice(5, 7)) - 1;
  return Array.from({ length: 24 }, (_, i) => {
    const d = new Date(Date.UTC(y, m - i, 1));
    return { iso: d.toISOString().slice(0, 7), label: `${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}` };
  });
}

interface Answer {
  every: Every;
  day: number | null;
  /** The month it began: a month, null for «ما أذكر», undefined while not answered. */
  month: string | null | undefined;
  /** The last day it was taken, for one that renews by days. */
  last: string;
}

export function CommitDatesSheet({ open, items, today, onSave, onClose }: { open: boolean; items: Commitment[]; today: string; onSave: (id: string, patch: Pick<Commitment, "every" | "next">) => void; onClose: () => void }) {
  // The list is fixed when the sheet opens, so a saved one does not shift the others under his finger. Each answer
  // is saved the moment he moves on; leaving in the middle keeps what he has done.
  const queue = useMemo(() => (open ? items : []), [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const [at, setAt] = useState(0);
  const [answers, setAnswers] = useState<Record<string, Answer>>({});
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const months = useMemo(() => monthsBack(today), [today]);

  const close = () => {
    onClose();
    setAt(0);
    setAnswers({});
    setSavedIds([]);
  };
  if (!open) return null;

  const item = queue[at];
  const a: Answer = (item && answers[item.id]) ?? { every: item?.every ?? "month", day: null, month: undefined, last: "" };
  const set = (patch: Partial<Answer>) => item && setAnswers((now) => ({ ...now, [item.id]: { ...a, ...patch } }));
  const done = at >= queue.length;
  const rep = a.every;
  const days = byDays(rep);
  const needsMonth = !days && rep !== "month";
  const next = days ? (a.last ? nextFromDate(a.last, rep, today) : null) : a.day != null && (!needsMonth || a.month !== undefined) ? nextFromLast(a.day, needsMonth ? (a.month ?? null) : null, rep, today) : null;
  const after = next ? paymentAfter(next, rep) : null;
  const saved = savedIds.length;

  return (
    <KSheet open onOpenChange={(v) => !v && close()} title="حدّد مواعيد دفعاتك" line="سؤال سريع لكل التزام. كل موعد ينحفظ أول ما تنتقل للي بعده.">
      <div className="cd" data-testid="commit-dates">
        {done ? (
          <div className="cd-done" data-testid="commit-dates-done">
            <CalendarCheck aria-hidden />
            <b>{saved > 0 ? `حدّدت ${saved === 1 ? "موعد واحد" : saved === 2 ? "موعدين" : `${saved} مواعيد`}` : "ما حدّدت موعد"}</b>
            <span>{saved > 0 ? "تلقاها في «مواعيد دفعاتك»، ونذكّرك قبل كل دفعة." : "تقدر ترجع لها أي وقت من نفس الزر."}</span>
            <div className="cd-foot">
              {queue.length > 0 ? (
                <KButton variant="secondary" onClick={() => setAt(queue.length - 1)} testId="button-dates-back">
                  <ChevronRight aria-hidden /> رجوع
                </KButton>
              ) : (
                <span />
              )}
              <KButton onClick={close} testId="button-dates-finish">
                تمام
              </KButton>
            </div>
          </div>
        ) : item ? (
          <>
            <div className="cd-prog" aria-hidden>
              <span style={{ width: `${((at + 1) / queue.length) * 100}%` }} />
            </div>
            <p className="cd-count" data-testid="commit-dates-count">
              {at + 1} من {queue.length}
              {savedIds.includes(item.id) ? " · محفوظ" : ""}
            </p>
            <div className="cd-item">
              <b>{item.name}</b>
              <span>{money(item.amount)} ريال</span>
            </div>

            <fieldset className="cd-q">
              <legend>كل كم ينخصم؟</legend>
              <div className="cd-seg cd-seg--rep">
                {(item.every === "week" ? (["week", ...REPEATS] as Every[]) : REPEATS).map((e) => (
                  <button key={e} type="button" aria-pressed={rep === e} className={rep === e ? "is-on" : undefined} onClick={() => set({ every: e })} data-testid={`dates-every-${e}`}>
                    {EVERY.find((x) => x.key === e)?.label}
                  </button>
                ))}
              </div>
              {rep === "four" ? <p className="cd-hint">مثل الباقات المسبقة الدفع والاشتراكات اللي تتجدد كل 4 أسابيع، فموعدها يتقدّم كل شهر.</p> : null}
            </fieldset>

            {days ? (
              <label className="cd-q">
                <span className="cd-legend">متى انخصم آخر مرة؟</span>
                <input type="date" className="cd-date" value={a.last} min={addDaysIso(today, rep === "four" ? -27 : -6)} max={today} onChange={(e) => set({ last: /^\d{4}-\d{2}-\d{2}$/.test(e.target.value) ? e.target.value : "" })} data-testid="dates-last" />
              </label>
            ) : (
              <fieldset className="cd-q">
                <legend>أي يوم من الشهر ينخصم؟</legend>
                <div className="cd-days">
                  {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                    <button key={d} type="button" aria-pressed={a.day === d} className={a.day === d ? "is-on" : undefined} onClick={() => set({ day: d })} data-testid={`dates-day-${d}`}>
                      {d}
                    </button>
                  ))}
                </div>
              </fieldset>
            )}

            {needsMonth ? (
              <label className="cd-q">
                <span className="cd-legend">بدأ هالالتزام في أي شهر؟</span>
                <span className="cd-select">
                  <select value={a.month === undefined ? "" : a.month === null ? "?" : a.month} onChange={(e) => set({ month: e.target.value === "" ? undefined : e.target.value === "?" ? null : e.target.value })} data-testid="dates-month">
                    <option value="">اختر الشهر</option>
                    {months.map((m) => (
                      <option key={m.iso} value={m.iso}>
                        {m.label}
                      </option>
                    ))}
                    <option value="?">ما أذكر</option>
                  </select>
                  <ChevronDown aria-hidden />
                </span>
              </label>
            ) : null}

            {next ? (
              <p className="cd-next" role="status" data-testid="commit-dates-next">
                الدفعة الجاية: <b>{formatDate(next)}</b>
                {after ? <>، ثم {formatDate(after)}</> : null}.{needsMonth && a.month === null ? " حسبناها على أقرب مرة يجي فيها هاليوم، وتقدر تعدّلها من الالتزام نفسه." : ""}
              </p>
            ) : null}

            <div className="cd-foot">
              <span className="cd-foot-side">
                {at > 0 ? (
                  <KButton variant="secondary" onClick={() => setAt(at - 1)} testId="button-dates-back">
                    <ChevronRight aria-hidden /> رجوع
                  </KButton>
                ) : null}
                <KButton variant="link" onClick={() => setAt(at + 1)} testId="button-dates-skip">
                  تخطّي
                </KButton>
              </span>
              <KButton
                disabled={!next}
                onClick={() => {
                  if (!next) return;
                  onSave(item.id, { every: rep, next });
                  setSavedIds((now) => (now.includes(item.id) ? now : [...now, item.id]));
                  trackEvent("commit_date_set", { every: rep });
                  setAt(at + 1);
                }}
                testId="button-dates-next"
              >
                {at === queue.length - 1 ? "احفظ" : "احفظ والتالي"}
              </KButton>
            </div>
          </>
        ) : null}
      </div>
    </KSheet>
  );
}
