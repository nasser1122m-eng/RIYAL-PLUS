import { useMemo, useState } from "react";
import { CalendarCheck } from "lucide-react";

import { KButton, KSheet } from "@/components/kit";
import { trackEvent } from "@/lib/analytics";
import { EVERY, nextFromLast, paymentAfter, type Commitment, type Every } from "@/lib/commitments";
import { formatDate } from "@/lib/format";
import { money } from "@/lib/subs-catalog";

import "./commit-dates.css";

/**
 * «حدّد المواعيد» (28 Nov 2026, the owner's pick: a quick question for each commitment). His commitments that have no
 * day come one at a time: how often it is taken, the day of the month, and, for one that is not monthly, the month
 * it was last taken, so the next one can be worked out («كل 3 أشهر»). He sees the next two days before he moves on.
 */
const REPEATS: Every[] = ["month", "quarter", "half", "year"];
const MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
const WEEKDAYS = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
const addDaysIso = (iso: string, n: number): string => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** The months it could last have been taken in: this month and back, as many as the repeat is long. */
function lastMonths(every: Every, today: string): { iso: string; label: string }[] {
  const n = EVERY.find((e) => e.key === every)?.months ?? 1;
  const y = Number(today.slice(0, 4));
  const m = Number(today.slice(5, 7)) - 1;
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(Date.UTC(y, m - i, 1));
    return { iso: d.toISOString().slice(0, 7), label: MONTHS[d.getUTCMonth()]! };
  });
}

export function CommitDatesSheet({ open, items, today, onSave, onClose }: { open: boolean; items: Commitment[]; today: string; onSave: (id: string, patch: Pick<Commitment, "every" | "next">) => void; onClose: () => void }) {
  // The list is fixed when the sheet opens, so a saved one does not shift the others under his finger.
  const queue = useMemo(() => (open ? items : []), [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const [at, setAt] = useState(0);
  const [every, setEvery] = useState<Every | null>(null);
  const [day, setDay] = useState<number | null>(null);
  const [month, setMonth] = useState<string | null | undefined>(undefined);
  const [weekDay, setWeekDay] = useState<string | null>(null);
  const [saved, setSaved] = useState(0);

  const item = queue[at];
  const rep: Every = every ?? item?.every ?? "month";
  const reset = () => {
    setEvery(null);
    setDay(null);
    setMonth(undefined);
    setWeekDay(null);
  };
  const close = () => {
    onClose();
    setAt(0);
    setSaved(0);
    reset();
  };
  const move = () => {
    reset();
    setAt((i) => i + 1);
  };
  if (!open) return null;

  const done = at >= queue.length;
  const weekly = rep === "week";
  const needsMonth = !weekly && rep !== "month";
  const next = weekly ? weekDay : day != null && (!needsMonth || month !== undefined) ? nextFromLast(day, needsMonth ? (month ?? null) : null, rep, today) : null;
  const after = next ? paymentAfter(next, rep) : null;

  return (
    <KSheet open onOpenChange={(v) => !v && close()} title="حدّد مواعيد دفعاتك" line="سؤال سريع لكل التزام، ونذكّرك قبل كل دفعة.">
      <div className="cd" data-testid="commit-dates">
        {done ? (
          <div className="cd-done" data-testid="commit-dates-done">
            <CalendarCheck aria-hidden />
            <b>{saved > 0 ? `حدّدت ${saved === 1 ? "موعد واحد" : saved === 2 ? "موعدين" : `${saved} مواعيد`}` : "ما حدّدت موعد"}</b>
            <span>{saved > 0 ? "تلقاها في «الجاي» فوق، ونذكّرك قبل كل دفعة." : "تقدر ترجع لها أي وقت من نفس الزر."}</span>
            <KButton block onClick={close} testId="button-dates-finish">
              تمام
            </KButton>
          </div>
        ) : item ? (
          <>
            <div className="cd-prog" aria-hidden>
              <span style={{ width: `${((at + 1) / queue.length) * 100}%` }} />
            </div>
            <p className="cd-count" data-testid="commit-dates-count">
              {at + 1} من {queue.length}
            </p>
            <div className="cd-item">
              <b>{item.name}</b>
              <span>{money(item.amount)} ريال</span>
            </div>

            <fieldset className="cd-q">
              <legend>كل كم ينخصم؟</legend>
              <div className="cd-seg">
                {(item.every === "week" ? (["week", ...REPEATS] as Every[]) : REPEATS).map((e) => (
                  <button key={e} type="button" aria-pressed={rep === e} className={rep === e ? "is-on" : undefined} onClick={() => (setEvery(e), setMonth(undefined), setWeekDay(null))} data-testid={`dates-every-${e}`}>
                    {EVERY.find((x) => x.key === e)?.label}
                  </button>
                ))}
              </div>
            </fieldset>

            {weekly ? (
              <fieldset className="cd-q">
                <legend>أي يوم ينخصم الأسبوع الجاي؟</legend>
                <div className="cd-seg cd-seg--week">
                  {Array.from({ length: 7 }, (_, i) => addDaysIso(today, i + 1)).map((iso) => (
                    <button key={iso} type="button" aria-pressed={weekDay === iso} className={weekDay === iso ? "is-on" : undefined} onClick={() => setWeekDay(iso)} data-testid={`dates-week-${iso}`}>
                      {WEEKDAYS[new Date(`${iso}T00:00:00Z`).getUTCDay()]}
                    </button>
                  ))}
                </div>
              </fieldset>
            ) : (
              <fieldset className="cd-q">
                <legend>{needsMonth ? "أي يوم انخصم آخر مرة؟" : "أي يوم من الشهر ينخصم؟"}</legend>
                <div className="cd-days">
                  {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                    <button key={d} type="button" aria-pressed={day === d} className={day === d ? "is-on" : undefined} onClick={() => setDay(d)} data-testid={`dates-day-${d}`}>
                      {d}
                    </button>
                  ))}
                </div>
              </fieldset>
            )}

            {needsMonth ? (
              <fieldset className="cd-q">
                <legend>في أي شهر؟</legend>
                <div className="cd-seg cd-seg--months">
                  {lastMonths(rep, today).map((m) => (
                    <button key={m.iso} type="button" aria-pressed={month === m.iso} className={month === m.iso ? "is-on" : undefined} onClick={() => setMonth(m.iso)} data-testid={`dates-month-${m.iso}`}>
                      {m.label}
                    </button>
                  ))}
                  <button type="button" aria-pressed={month === null} className={month === null ? "is-on" : undefined} onClick={() => setMonth(null)} data-testid="dates-month-unknown">
                    ما أذكر
                  </button>
                </div>
              </fieldset>
            ) : null}

            {next ? (
              <p className="cd-next" role="status" data-testid="commit-dates-next">
                الدفعة الجاية: <b>{formatDate(next)}</b>
                {after ? <>، ثم {formatDate(after)}</> : null}.{needsMonth && month === null ? " حسبناها على أقرب مرة يجي فيها هاليوم، وتقدر تعدّلها من الالتزام نفسه." : ""}
              </p>
            ) : null}

            <div className="cd-foot">
              <KButton variant="link" onClick={move} testId="button-dates-skip">
                تخطّي
              </KButton>
              <KButton
                disabled={!next}
                onClick={() => {
                  if (!next) return;
                  onSave(item.id, { every: rep, next });
                  setSaved((n) => n + 1);
                  trackEvent("commit_date_set", { every: rep });
                  move();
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
