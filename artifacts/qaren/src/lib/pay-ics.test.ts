import { test } from "node:test";
import assert from "node:assert/strict";
import { paysIcs } from "./pay-ics";

const today = "2026-12-28";

test("no commitment has a day: there is no file to hand over", () => {
  assert.equal(paysIcs([], today), null);
  assert.equal(paysIcs([{ id: 1, name: "نادي", amount: 300, cycle: "monthly", next_renewal: null }], today), null);
});

test("a monthly commitment: one event on its next day, repeating monthly, alerting three days ahead and on the day", () => {
  const ics = paysIcs([{ id: 7, name: "stc مفوتر 3+", amount: 225, cycle: "monthly", next_renewal: "2026-12-05" }], today)!;
  assert.match(ics, /^BEGIN:VCALENDAR\r\n/);
  assert.match(ics, /END:VCALENDAR\r\n$/);
  assert.match(ics, /DTSTART;VALUE=DATE:20270105\r\n/);
  assert.match(ics, /DTEND;VALUE=DATE:20270106\r\n/);
  assert.match(ics, /RRULE:FREQ=MONTHLY\r\n/);
  assert.match(ics, /SUMMARY:stc مفوتر 3\+: 225 ر\.س \(ريال\+\)\r\n/);
  assert.match(ics, /TRIGGER:-P3D\r\n/);
  assert.match(ics, /TRIGGER:PT9H\r\n/);
  assert.equal(ics.split("BEGIN:VEVENT").length - 1, 1);
});

test("yearly, weekly and every three months repeat as they are paid", () => {
  const ics = paysIcs(
    [
      { id: 1, name: "تأمين", amount: 1200, cycle: "yearly", next_renewal: "2026-03-10" },
      { id: 2, name: "عاملة", amount: 150, cycle: "weekly", next_renewal: "2026-12-27" },
      { id: 3, name: "نادي", amount: 900, cycle: "months", every_months: 3, next_renewal: "2026-11-15" },
    ],
    today,
  )!;
  assert.match(ics, /DTSTART;VALUE=DATE:20270310\r\n[^]*?RRULE:FREQ=YEARLY\r\n/);
  assert.match(ics, /DTSTART;VALUE=DATE:20270103\r\n[^]*?RRULE:FREQ=WEEKLY\r\n/);
  assert.match(ics, /DTSTART;VALUE=DATE:20270215\r\n[^]*?RRULE:FREQ=MONTHLY;INTERVAL=3\r\n/);
  assert.equal(ics.split("BEGIN:VEVENT").length - 1, 3);
});

test("a day past the 28th falls on the month's last day where the month is shorter", () => {
  const ics = paysIcs([{ id: 4, name: "إيجار", amount: 2500.5, cycle: "monthly", next_renewal: "2026-12-31" }], today)!;
  assert.match(ics, /RRULE:FREQ=MONTHLY;BYMONTHDAY=28,29,30,31;BYSETPOS=-1\r\n/);
  assert.match(ics, /SUMMARY:إيجار: 2\\,500\.50 ر\.س/);
});

test("a commitment with no day is left out, the rest are kept", () => {
  const ics = paysIcs([{ id: 1, name: "أ", amount: 10, cycle: "monthly", next_renewal: null }, { id: 2, name: "ب", amount: 20, cycle: "monthly", next_renewal: "2026-12-29" }], today)!;
  assert.equal(ics.split("BEGIN:VEVENT").length - 1, 1);
  assert.match(ics, /DTSTART;VALUE=DATE:20261229/);
});

test("calendar exports retain the USD price and indicate estimated renewals, including February clamps", () => {
  const file = paysIcs([{name:"Plan", amount:75, originalUsd:20, cycle:"monthly",
    next_renewal:"2027-02-28", renewalAnchorDay:31, renewalEstimated:true}], "2027-01-31")!;
  assert.match(file, /DTSTART;VALUE=DATE:20270228/);
  assert.match(file, /RRULE:FREQ=MONTHLY;BYMONTHDAY=28,29,30,31;BYSETPOS=-1/);
  assert.match(file, /SUMMARY:Plan: 20 USD ≈ 75 ر\.س · موعد تقديري/);
});

test("four-week reminders and leap year subscriptions keep the same rhythm as the calendar", () => {
  const file = paysIcs([
    {name:"28 days",cycle:"four",next_renewal:"2027-02-15"},
    {name:"Leap day",cycle:"yearly",next_renewal:"2027-02-28",renewalAnchorDay:29},
  ], "2027-02-01")!;
  assert.match(file, /RRULE:FREQ=WEEKLY;INTERVAL=4\r\n/);
  assert.match(file, /RRULE:FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=28,29;BYSETPOS=-1\r\n/);
});
