// ريال+: the month's calendar of commitments, and what is coming (24 Dec 2026).
//
// The owner's word, with a picture of the idea: a month's calendar on the commitments page with each commitment
// on the day it is paid, and under it what is coming, by date. Built in ريال+'s own look: our colours, the Saudi
// week from Sunday, right to left. Each commitment shows its company's logo where the project holds the file
// (the owner, the same day: «شعارات الشركات مو بس شعارات شكلية»), and our line icon for its kind where it does not.
//
// A commitment is on the calendar once it has a date. Any day can be tapped: it shows what is paid that day and
// lets him put a commitment that has no day yet on it, so the calendar fills from the calendar itself.
import { useMemo, useState } from "react";
import { BellRing, CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { REMIND_DAYS, paysIcs } from "@/lib/pay-ics";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/app/components/ui/dialog";
import { DATE_LOCALE, money } from "@/app/lib/format";
import Mark, { hasLogo } from "@/app/components/subscriptions/Mark";
import { cn } from "@/app/lib/utils";
import { daysBetween, estimatedRenewal, monthGrid, nextPayDate, parts, payDatesIn, shiftMonth } from "@/lib/pay-days";

export function renewalLabel(sub, date) {
  if (typeof sub.renewalEstimated !== "boolean") return "";
  return estimatedRenewal(sub, date) ? "موعد تقديري" : "الموعد حسب البريد";
}

export function PaymentAmount({ sub, inline = false }) {
  const sar = money(sub.amount, { decimals: 2 });
  const usd = sub.originalUsd;
  return (
    <span className={inline ? "font-bold text-ink-soft" : "shrink-0 text-end text-[15px] font-black text-ink"}>
      {sub.amountEstimated && <span className="text-[13px] font-semibold text-brand-deep">مبلغ تقديري </span>}
      {usd > 0 && <bdi dir="ltr" className="num" data-testid="original-usd">{usd.toFixed(2)} USD</bdi>}
      <span className={cn("num", usd > 0 && !inline && "mt-0.5 block text-[13px] font-semibold text-ink-soft")}>{usd > 0 ? " ≈ " : ""}{sar}</span>
    </span>
  );
}

const WEEK = ["أحد", "اثنين", "ثلاثاء", "أربعاء", "خميس", "جمعة", "سبت"];
const asDate = (iso) => new Date(`${iso}T00:00:00Z`);
const monthName = (year, month) => new Date(Date.UTC(year, month, 1)).toLocaleDateString(DATE_LOCALE, { month: "long", timeZone: "UTC" });
const dayMonth = (iso) => asDate(iso).toLocaleDateString(DATE_LOCALE, { day: "numeric", month: "long", timeZone: "UTC" });
const weekdayName = (iso) => asDate(iso).toLocaleDateString(DATE_LOCALE, { weekday: "long", timeZone: "UTC" });

/** «اليوم، 24 ديسمبر» · «بكرة، 25 ديسمبر» · «الإثنين، 28 ديسمبر». */
export const dayWord = (iso, today) => {
  const away = daysBetween(today, iso);
  if (away === 0) return `اليوم، ${dayMonth(iso)}`;
  if (away === 1) return `بكرة، ${dayMonth(iso)}`;
  return `${weekdayName(iso)}، ${dayMonth(iso)}`;
};

/**
 * `subs` are the commitments he still pays. `today` is "YYYY-MM-DD" on his own clock.
 * `onOpen(sub)` takes him to that commitment in the list under; `onSetDay(sub, iso)` puts one on a day;
 * `onEdit(sub)` opens its sheet.
 */
/** `between` is drawn under the month and above «الجاي»: the page puts its two buttons for adding there (29 Dec 2026). */
export default function PayCalendar({ subs, today, onOpen, onSetDay, onEdit, action = null, between = null }) {
  const now = parts(today);
  const [view, setView] = useState({ year: now.year, month: now.month });
  const [sort, setSort] = useState("date");
  const [picked, setPicked] = useState(null);

  const thisMonth = view.year === now.year && view.month === now.month;
  const cells = useMemo(() => monthGrid(view.year, view.month), [view.year, view.month]);
  const undated = subs.filter((sub) => !parts(sub.next_renewal));
  const dated = subs.filter((sub) => parts(sub.next_renewal));

  /** Hands his phone a calendar file of the commitments that have a day. */
  const remind = () => {
    const ics = paysIcs(dated, today);
    if (!ics) return;
    try {
      const url = URL.createObjectURL(new Blob([ics], { type: "text/calendar;charset=utf-8" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = "riyalplus.ics";
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      toast.success("افتح الملف وأضفه لتقويمك");
    } catch {
      toast.error("ما قدرنا نجهّز ملف التقويم. جرّب مرة ثانية.");
    }
  };

  /** What is paid on each day of the month in view. */
  const byDay = useMemo(() => {
    const map = new Map();
    for (const sub of subs) for (const date of payDatesIn(sub, view.year, view.month)) map.set(date, [...(map.get(date) ?? []), sub]);
    // on a day shared by several, the one whose company has a logo goes on top, then the bigger amount
    for (const list of map.values()) list.sort((a, b) => Number(hasLogo(b)) - Number(hasLogo(a)) || Number(b.amount) - Number(a.amount));
    return map;
  }, [subs, view.year, view.month]);

  /** This month: each commitment's next payment within a month from today. Another month: all of its payments. */
  const coming = useMemo(() => {
    const rows = thisMonth
      ? subs.map((sub) => ({ sub, date: nextPayDate(sub, today) })).filter((row) => row.date && daysBetween(today, row.date) <= 31)
      : [...byDay.entries()].flatMap(([date, list]) => list.map((sub) => ({ sub, date })));
    return rows.sort((a, b) => (sort === "amount" ? Number(b.sub.amount) - Number(a.sub.amount) || a.date.localeCompare(b.date) : a.date.localeCompare(b.date) || Number(b.sub.amount) - Number(a.sub.amount)));
  }, [subs, byDay, thisMonth, today, sort]);

  /** What is still to be paid before this month ends. */
  const left = useMemo(() => {
    let sum = 0;
    let count = 0;
    for (const sub of subs)
      for (const date of payDatesIn(sub, now.year, now.month))
        if (date >= today) {
          sum += Number(sub.amount) || 0;
          count += 1;
        }
    return { sum, count };
  }, [subs, now.year, now.month, today]);

  const move = (by) => setView((at) => shiftMonth(at.year, at.month, by));
  const pickedItems = picked ? byDay.get(picked) ?? [] : [];
  const title = `${monthName(view.year, view.month)} ${view.year}`;

  return (
    <>
      <section className="panel p-4 sm:p-5" data-testid="pay-calendar" aria-label={`تقويم ${title}`}>
        {action && (
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 border-b border-ink/[0.07] pb-3">
            <h2 className="flex items-center gap-2 text-[17px] font-extrabold text-ink">
              <CalendarDays className="h-5 w-5 text-brand-deep" aria-hidden="true" />
              تقويم الدفعات
            </h2>
            {action}
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <h2 className="text-[20px] font-extrabold text-ink" data-testid="cal-title">
            {monthName(view.year, view.month)} <span className="num font-semibold text-ink-faint">{view.year}</span>
          </h2>
          <div className="flex items-center">
            {!thisMonth && (
              <button type="button" onClick={() => setView({ year: now.year, month: now.month })} className="focus-ring min-h-[44px] rounded-full px-3 text-[13px] font-bold text-brand-deep" data-testid="cal-today">
                اليوم
              </button>
            )}
            {/* Right to left: the month before is to the right, the month after to the left. */}
            <button type="button" onClick={() => move(-1)} aria-label="الشهر اللي قبل" className="focus-ring grid h-11 w-11 place-items-center rounded-full text-ink-soft" data-testid="cal-prev">
              <ChevronRight className="h-5 w-5" />
            </button>
            <button type="button" onClick={() => move(1)} aria-label="الشهر اللي بعد" className="focus-ring grid h-11 w-11 place-items-center rounded-full text-ink-soft" data-testid="cal-next">
              <ChevronLeft className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="mt-2 grid grid-cols-7 text-center" aria-hidden="true">
          {WEEK.map((name) => (
            <span key={name} className="py-1.5 text-[13px] font-semibold text-ink-faint">
              {name}
            </span>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-y-1" data-testid="cal-grid">
          {cells.map((cell, index) => {
            if (!cell) return <span key={`gap-${index}`} aria-hidden="true" />;
            const items = byDay.get(cell.iso) ?? [];
            const isToday = cell.iso === today;
            const passed = cell.iso < today;
            const says = items.length
              ? `${dayMonth(cell.iso)}: ${items.map((sub) => `${sub.name} ${sub.amountEstimated ? "مبلغ تقديري " : ""}${sub.originalUsd ? sub.originalUsd + " USD ≈ " : ""}${money(sub.amount, { decimals: 2 })} ${renewalLabel(sub, cell.iso)}`).join("، ")}${passed ? "، مرّ موعدها" : ""}`
              : `${dayMonth(cell.iso)}${isToday ? "، اليوم" : ""}: ما عليه دفعة`;
            return (
              <button
                key={cell.iso}
                type="button"
                onClick={() => setPicked(cell.iso)}
                aria-label={says}
                className="focus-ring relative grid min-h-[50px] place-items-center rounded-[14px]"
                data-testid="cal-day"
                data-iso={cell.iso}
                data-count={items.length}
                data-today={isToday ? "1" : undefined}
              >
                {items.length === 0 ? (
                  <span className={cn("num grid h-9 w-9 place-items-center rounded-full text-[15px]", isToday ? "bg-ink font-bold text-white" : "font-medium text-ink")}>{cell.day}</span>
                ) : (
                  <span className="relative">
                    <Mark sub={items[0]} quiet={passed} className={cn("h-10 w-10", isToday && "ring-2 ring-ink ring-offset-2 ring-offset-white")} />
                    {/* the day's number rides on the mark's corner, with a tick once the day has passed */}
                    <span className="num absolute -bottom-1.5 -start-1.5 flex h-[19px] min-w-[19px] items-center justify-center gap-0.5 rounded-full bg-white px-1 text-[13px] font-bold leading-none text-ink shadow-[0_1px_4px_rgba(56,45,54,0.22)]">
                      {passed && !items.some((sub) => estimatedRenewal(sub, cell.iso)) && <Check className="h-2.5 w-2.5 text-[#1F8A5B]" strokeWidth={3.5} aria-hidden="true" data-testid="cal-tick" />}
                      {cell.day}
                    </span>
                    {items.length > 1 && (
                      <span dir="ltr" className="num absolute -end-1.5 -top-1.5 grid h-[19px] min-w-[19px] place-items-center rounded-full bg-ink px-1 text-[13px] font-bold leading-none text-white" data-testid="cal-more">
                        +{items.length - 1}
                      </span>
                    )}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {undated.length > 0 && (
          <div className="mt-3 rounded-[20px] bg-[#FFF4EC] px-4 py-3.5" data-testid="undated">
            <p className="flex items-center gap-1.5 text-[15px] font-extrabold text-ink">
              <CalendarDays className="h-4 w-4 text-brand-deep" aria-hidden="true" />
              <span>
                <span className="num">{undated.length}</span> {undated.length === 1 ? "التزام بدون يوم دفع" : "التزامات بدون يوم دفع"}
              </span>
            </p>
            <p className="mt-1 text-[13px] leading-[1.8] text-ink-soft">اضغط اليوم اللي ينسحب فيه من التقويم، وحطّه عليه.</p>
          </div>
        )}

        {/* 28 Dec 2026, a team member: a way from this calendar to his own, which reminds him as a day comes near.
            The file is made here in his browser (lib/pay-ics.ts) and handed to his phone's calendar. */}
        {dated.length > 0 && (
          <div className="mt-3 border-t border-ink/[0.07] pt-3.5" data-testid="remind">
            <button type="button" onClick={remind} className="btn-soft focus-ring min-h-[48px] w-full gap-2" data-testid="remind-add">
              <BellRing className="h-4 w-4" aria-hidden="true" /> ذكّرني قبل كل دفعة
            </button>
            <p className="mt-2 text-center text-[13px] leading-[1.8] text-ink-faint">
              {dated.length === 1 ? "يضيف التزامك" : dated.length === 2 ? "يضيف التزامين" : dated.length <= 10 ? `يضيف ${dated.length} التزامات` : `يضيف ${dated.length} التزام`} لتقويم جوالك، وينبّهك قبل الموعد بـ{REMIND_DAYS} أيام وفي يومه.
            </p>
          </div>
        )}
      </section>

      {between}

      {subs.length > 0 && <section className="space-y-2" data-testid="upcoming">
        <div className="flex items-center justify-between gap-3 px-1">
          <h2 className="text-[20px] font-extrabold text-ink">{thisMonth ? "الجاي" : `دفعات ${monthName(view.year, view.month)}`}</h2>
          {coming.length > 1 && (
            <button
              type="button"
              onClick={() => setSort((value) => (value === "date" ? "amount" : "date"))}
              className="focus-ring inline-flex min-h-[44px] items-center gap-1 rounded-full bg-white px-3.5 text-[13px] font-bold text-ink-soft shadow-[0_4px_14px_rgba(56,45,54,0.06)]"
              data-testid="upcoming-sort"
              aria-label={`الترتيب: ${sort === "date" ? "حسب التاريخ" : "حسب المبلغ"}. اضغط للتغيير`}
            >
              {sort === "date" ? "حسب التاريخ" : "حسب المبلغ"}
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        {thisMonth && left.count > 0 && (
          <p className="px-1 text-[13px] text-ink-soft" data-testid="left-this-month" data-value={Math.round(left.sum * 100) / 100}>
            باقي عليك هذا الشهر <span className="num font-bold text-ink">{money(left.sum, { decimals: 2 })}</span> على <span className="num">{left.count}</span> {left.count === 1 ? "دفعة" : "دفعات"}.
          </p>
        )}

        {coming.map(({ sub, date }) => (
          <button
            key={`${sub.id}-${date}`}
            type="button"
            onClick={() => onOpen(sub)}
            className="focus-ring flex min-h-[64px] w-full items-center gap-3 rounded-[20px] bg-white px-4 py-3 text-start shadow-[0_6px_18px_rgba(56,45,54,0.05)]"
            data-testid="upcoming-row"
            data-date={date}
            data-amount={Number(sub.amount) || 0}
          >
            <Mark sub={sub} className="h-10 w-10" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px] font-bold text-ink">{sub.name}</span>
              <span className="mt-0.5 block text-[13px] text-ink-soft">
                {dayWord(date, today)}
                {renewalLabel(sub, date) && <span className="block" data-testid="renewal-source">{renewalLabel(sub, date)}</span>}
              </span>
            </span>
            <PaymentAmount sub={sub} />
          </button>
        ))}

        {coming.length === 0 && (
          <p className="rounded-[20px] bg-white px-4 py-4 text-[13px] leading-[1.8] text-ink-soft shadow-[0_6px_18px_rgba(56,45,54,0.05)]" data-testid="upcoming-empty">
            {subs.length > undated.length ? (thisMonth ? "ما عليك دفعة خلال الشهر الجاي." : "ما عليك دفعة في هذا الشهر.") : "حط التزاماتك على أيامها في التقويم، وتطلع لك هنا بالترتيب."}
          </p>
        )}
      </section>}

      <Dialog open={Boolean(picked)} onOpenChange={(value) => !value && setPicked(null)}>
        <DialogContent className="max-h-[88vh] overflow-y-auto rounded-[26px] sm:max-w-[420px]" data-testid="day-dialog">
          <DialogHeader>
            <DialogTitle className="text-[20px] font-extrabold tracking-tight">{picked ? `${weekdayName(picked)}، ${dayMonth(picked)}` : ""}</DialogTitle>
            <DialogDescription className="text-[13px] leading-relaxed">
              {pickedItems.length > 0 ? "اللي ينسحب عليك هذا اليوم." : "ما عليك دفعة هذا اليوم."}
            </DialogDescription>
          </DialogHeader>

          {pickedItems.length > 0 && (
            <div className="space-y-1.5" data-testid="day-items">
              {pickedItems.map((sub) => (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => {
                    setPicked(null);
                    onOpen(sub);
                  }}
                  className="focus-ring flex min-h-[56px] w-full items-center gap-3 rounded-2xl bg-[#FFF4EC] px-3.5 py-2.5 text-start"
                >
                  <Mark sub={sub} className="h-9 w-9 bg-white" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-bold text-ink">{sub.name}</span>
                    <span className="block text-[13px] text-ink-soft">{renewalLabel(sub, picked)}</span>
                  </span>
                  <PaymentAmount sub={sub} />
                </button>
              ))}
              <p className="text-[13px] leading-[1.8] text-ink-soft">اضغط الالتزام عشان تشوف بديله الأرخص، أو تغيّر يومه من «عدّل».</p>
            </div>
          )}

          {undated.length > 0 && (
            <div data-testid="day-undated">
              <p className="eyebrow">حط التزام على هذا اليوم</p>
              <div className="mt-2 space-y-1.5">
                {undated.map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => {
                      const date = picked;
                      setPicked(null);
                      onSetDay(sub, date);
                    }}
                    className="focus-ring flex min-h-[52px] w-full items-center gap-3 rounded-2xl border border-ink/[0.08] bg-white px-3.5 py-2.5 text-start"
                    data-testid="day-put"
                  >
                    <Mark sub={sub} className="h-9 w-9" />
                    <span className="min-w-0 flex-1 truncate text-[15px] font-bold text-ink">{sub.name}</span>
                    <span className="shrink-0 text-[13px] font-bold text-brand-deep">حطّه هنا</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {pickedItems.length === 0 && undated.length === 0 && (
            <p className="text-[13px] leading-[1.9] text-ink-soft">
              {subs.length > 0 ? "كل التزاماتك لها يوم. تبي تغيّر يوم التزام؟ افتحه من القائمة تحت واضغط «عدّل»." : "أضف التزاماتك أول، وبعدها حطّها على أيامها."}
            </p>
          )}

          {pickedItems.length > 0 && onEdit && pickedItems.length === 1 && (
            <button
              type="button"
              onClick={() => {
                const sub = pickedItems[0];
                setPicked(null);
                onEdit(sub);
              }}
              className="focus-ring min-h-[44px] self-start rounded-full text-[13px] font-bold text-brand-deep underline underline-offset-4"
              data-testid="day-edit"
            >
              عدّل {pickedItems[0].name} أو غيّر يومه
            </button>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
