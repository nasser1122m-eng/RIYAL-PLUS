/**
 * ريال+: «ذكّرني قبل كل دفعة», a calendar file for his own phone (28 Dec 2026, a team member: a choice under the
 * commitments calendar that takes them to his calendar and reminds him as a date comes near).
 *
 * One event a commitment that has a day, repeating as it is paid, with two alerts: three days ahead, and the
 * morning of the day. The file is made in his browser and handed to his phone: nothing of it goes to our server.
 * Only what he named the commitment and what he pays are written in it.
 */
import { monthsOf } from "./cycle";
import { estimatedRenewal, nextPayDate, parts, renewalDay, type Paid } from "./pay-days";

export interface Reminded extends Paid {
  id?: string | number | null;
  name?: string | null;
  amount?: number | string | null;
  originalUsd?: number;
  amountEstimated?: boolean;
}

/** Days ahead of a payment that the first alert rings. */
export const REMIND_DAYS = 3;

const text = (t: string): string => t.replace(/\\/g, "\\\\").replace(/([,;])/g, "\\$1").replace(/\r?\n/g, " ");
const compact = (iso: string): string => iso.replace(/-/g, "");
const dayAfter = (iso: string): string => new Date(Date.parse(`${iso}T00:00:00Z`) + 86400000).toISOString().slice(0, 10);
const sum = (value: unknown): string => {
  const n = Number(value) || 0;
  return (Number.isInteger(n) ? String(n) : n.toFixed(2)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
};

/** How the event repeats. A day past the 28th falls on the month's last day where the month is shorter. */
function rule(sub: Reminded, day: number, month: number): string {
  if (sub.cycle === "weekly") return "FREQ=WEEKLY";
  if (sub.cycle === "four") return "FREQ=WEEKLY;INTERVAL=4";
  if (sub.cycle === "yearly") return month === 1 && day === 29
    ? "FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=28,29;BYSETPOS=-1"
    : "FREQ=YEARLY";
  const every = monthsOf(sub);
  const late = day > 28 ? `;BYMONTHDAY=${Array.from({ length: day - 27 }, (_, i) => 28 + i).join(",")};BYSETPOS=-1` : "";
  return `FREQ=MONTHLY${every ? `;INTERVAL=${every}` : ""}${late}`;
}

/** The calendar file for every commitment that has a day; null when none has one yet. */
export function paysIcs(subs: Reminded[], today: string): string | null {
  const stamp = `${compact(today)}T000000Z`;
  const events: string[] = [];
  subs.forEach((sub, index) => {
    const next = nextPayDate(sub, today);
    const anchor = parts(sub.next_renewal);
    if (!next || !anchor) return;
    const usd = sub.originalUsd ? `${sum(sub.originalUsd)} USD ≈ ` : "";
    const estimate = estimatedRenewal(sub, next) ? " · موعد تقديري" : "";
    const title = text(`${String(sub.name || "التزام").trim()}: ${usd}${sum(sub.amount)} ر.س${sub.amountEstimated ? " · مبلغ تقديري" : ""}${estimate} (ريال+)`);
    events.push(
      "BEGIN:VEVENT",
      `UID:rp-pay-${String(sub.id ?? index)}@riyalplus.org`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${compact(next)}`,
      `DTEND;VALUE=DATE:${compact(dayAfter(next))}`,
      `RRULE:${rule(sub, renewalDay(sub, anchor), anchor.month)}`,
      `SUMMARY:${title}`,
      "TRANSP:TRANSPARENT",
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      `DESCRIPTION:${text(`باقي ${REMIND_DAYS} أيام: `)}${title}`,
      `TRIGGER:-P${REMIND_DAYS}D`,
      "END:VALARM",
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      `DESCRIPTION:${text("اليوم: ")}${title}`,
      "TRIGGER:PT9H",
      "END:VALARM",
      "END:VEVENT",
    );
  });
  if (events.length === 0) return null;
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Riyal+//Pay days//AR", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", ...events, "END:VCALENDAR"].join("\r\n") + "\r\n";
}
