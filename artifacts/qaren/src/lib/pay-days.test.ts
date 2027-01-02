import { test } from "node:test";
import assert from "node:assert/strict";
import { daysBetween, daysIn, monthGrid, nextPayDate, parts, payDatesIn, shiftMonth, todayIso } from "./pay-days";

test("a monthly commitment falls on the same day of every month", () => {
  const sub = { cycle: "monthly", next_renewal: "2026-12-28" };
  assert.deepEqual(payDatesIn(sub, 2026, 11), ["2026-12-28"]);
  assert.deepEqual(payDatesIn(sub, 2027, 0), ["2027-01-28"]);
  assert.deepEqual(payDatesIn(sub, 2026, 5), ["2026-06-28"]); // a month before the date he gave, too
});

test("the 31st falls on a short month's last day", () => {
  const sub = { cycle: "monthly", next_renewal: "2026-12-31" };
  assert.deepEqual(payDatesIn(sub, 2027, 1), ["2027-02-28"]);
  assert.deepEqual(payDatesIn(sub, 2028, 1), ["2028-02-29"]); // a leap year
  assert.deepEqual(payDatesIn(sub, 2027, 3), ["2027-04-30"]);
});

test("a commitment with no cycle is counted as monthly", () => {
  assert.deepEqual(payDatesIn({ next_renewal: "2026-12-05" }, 2027, 2), ["2027-03-05"]);
});

test("a yearly commitment falls in its own month only", () => {
  const sub = { cycle: "yearly", next_renewal: "2027-03-14" };
  assert.deepEqual(payDatesIn(sub, 2027, 2), ["2027-03-14"]);
  assert.deepEqual(payDatesIn(sub, 2028, 2), ["2028-03-14"]);
  assert.deepEqual(payDatesIn(sub, 2027, 3), []);
});

test("a weekly commitment falls on its weekday, every week", () => {
  // 24 Dec 2026 is a Thursday
  const dates = payDatesIn({ cycle: "weekly", next_renewal: "2026-12-24" }, 2026, 11);
  assert.deepEqual(dates, ["2026-12-03", "2026-12-10", "2026-12-17", "2026-12-24", "2026-12-31"]);
});

test("four-week renewals stay 28 days apart across months and years, including before the anchor", () => {
  const sub = { cycle: "four", next_renewal: "2027-01-02" };
  assert.deepEqual(payDatesIn(sub, 2026, 11), ["2026-12-05"]);
  assert.deepEqual(payDatesIn(sub, 2027, 0), ["2027-01-02", "2027-01-30"]);
  assert.equal(nextPayDate(sub, "2026-12-06"), "2027-01-02");
  assert.equal(nextPayDate(sub, "2027-01-02"), "2027-01-02");
  assert.equal(nextPayDate(sub, "2027-01-31"), "2027-02-27");
  assert.equal(nextPayDate({ cycle: "four", next_renewal: "2028-02-01" }, "2028-02-02"), "2028-02-29");
});

test("a commitment with no date, or a date that is not one, is on no day", () => {
  assert.deepEqual(payDatesIn({ cycle: "monthly" }, 2026, 11), []);
  assert.deepEqual(payDatesIn({ cycle: "monthly", next_renewal: "" }, 2026, 11), []);
  assert.deepEqual(payDatesIn({ cycle: "monthly", next_renewal: "2026-02-31" }, 2026, 11), []);
  assert.deepEqual(payDatesIn({ cycle: "monthly", next_renewal: "soon" }, 2026, 11), []);
  assert.equal(parts("2026-13-01"), null);
});

test("the next payment is today's when it is due today, else the next one coming", () => {
  const sub = { cycle: "monthly", next_renewal: "2026-12-24" };
  assert.equal(nextPayDate(sub, "2026-12-24"), "2026-12-24");
  assert.equal(nextPayDate(sub, "2026-12-25"), "2027-01-24");
  assert.equal(nextPayDate(sub, "2026-12-01"), "2026-12-24");
  // the date he gave has long passed: the next one is still worked out
  assert.equal(nextPayDate({ cycle: "monthly", next_renewal: "2025-03-10" }, "2026-12-24"), "2027-01-10");
});

test("the next yearly payment is found whichever month it is in", () => {
  assert.equal(nextPayDate({ cycle: "yearly", next_renewal: "2026-11-30" }, "2026-12-24"), "2027-11-30");
  assert.equal(nextPayDate({ cycle: "yearly", next_renewal: "2026-12-24" }, "2026-12-24"), "2026-12-24");
  assert.equal(nextPayDate({ cycle: "yearly", next_renewal: "2026-12-23" }, "2026-12-24"), "2027-12-23");
});

test("the next weekly payment is within seven days", () => {
  const next = nextPayDate({ cycle: "weekly", next_renewal: "2026-12-03" }, "2026-12-25");
  assert.equal(next, "2026-12-31");
  assert.ok(daysBetween("2026-12-25", next!) < 7);
});

test("no date, no next payment", () => {
  assert.equal(nextPayDate({ cycle: "monthly" }, "2026-12-24"), null);
});

test("days between two dates, across a year's end", () => {
  assert.equal(daysBetween("2026-12-24", "2026-12-25"), 1);
  assert.equal(daysBetween("2026-12-24", "2027-01-24"), 31);
  assert.equal(daysBetween("2026-12-24", "2026-12-20"), -4);
});

test("the month's grid starts its week on Sunday and has whole weeks", () => {
  // 1 Dec 2026 is a Tuesday: two empty cells before it
  const grid = monthGrid(2026, 11);
  assert.equal(grid.length % 7, 0);
  assert.equal(grid[0], null);
  assert.equal(grid[1], null);
  assert.deepEqual(grid[2], { iso: "2026-12-01", day: 1 });
  assert.equal(grid.filter(Boolean).length, 31);
  // a month that starts on a Sunday has no empty cell before it (Feb 2026)
  assert.deepEqual(monthGrid(2026, 1)[0], { iso: "2026-02-01", day: 1 });
  assert.equal(monthGrid(2026, 1).length, 28);
});

test("every month of three years has its own days and whole weeks", () => {
  for (let year = 2026; year <= 2028; year++)
    for (let month = 0; month < 12; month++) {
      const grid = monthGrid(year, month);
      assert.equal(grid.length % 7, 0);
      assert.equal(grid.filter(Boolean).length, daysIn(year, month));
    }
});

test("the month before January is December of the year before", () => {
  assert.deepEqual(shiftMonth(2027, 0, -1), { year: 2026, month: 11 });
  assert.deepEqual(shiftMonth(2026, 11, 1), { year: 2027, month: 0 });
  assert.deepEqual(shiftMonth(2026, 5, 0), { year: 2026, month: 5 });
});

test("today is read from the visitor's own clock", () => {
  assert.equal(todayIso(new Date(2026, 11, 24, 23, 30)), "2026-12-24");
  assert.equal(todayIso(new Date(2027, 0, 1, 0, 5)), "2027-01-01");
});

test("a commitment paid every three months falls on its day in every third month, before and after the day he gave", () => {
  const gym = { cycle: "months", every_months: 3, next_renewal: "2027-01-15" };
  assert.deepEqual(payDatesIn(gym, 2027, 0), ["2027-01-15"]);
  assert.deepEqual(payDatesIn(gym, 2027, 1), []);
  assert.deepEqual(payDatesIn(gym, 2027, 3), ["2027-04-15"]);
  assert.deepEqual(payDatesIn(gym, 2026, 9), ["2026-10-15"]);
  assert.equal(nextPayDate(gym, "2027-01-16"), "2027-04-15");
});

test("every eighteen months is still found, past the thirteen months a yearly one needs", () => {
  assert.equal(nextPayDate({ cycle: "months", every_months: 18, next_renewal: "2026-12-01" }, "2026-12-02"), "2028-06-01");
});

test("an imported February renewal retains the longer month billing day", () => {
  const sub = { cycle: "monthly", next_renewal: "2027-02-28", renewalAnchorDay: 31, renewalEstimated: true };
  assert.deepEqual(payDatesIn(sub, 2027, 1), ["2027-02-28"]);
  assert.equal(nextPayDate(sub, "2027-03-01"), "2027-03-31");
  assert.equal(nextPayDate(sub, "2027-04-01"), "2027-04-30");
  assert.deepEqual(payDatesIn(sub, 2028, 1), ["2028-02-29"]);
  assert.equal(nextPayDate({...sub, next_renewal:"2027-02-25"}, "2027-03-01"), "2027-03-25");
  assert.equal(nextPayDate({...sub, renewalAnchorDay:91}, "2027-03-01"), "2027-03-28");
});

test("an explicit next renewal is the first expected charge, including weekly and four-week cycles", () => {
  const sub = { cycle: "monthly", next_renewal: "2027-02-28", renewalEstimated: false };
  assert.equal(nextPayDate(sub, "2027-01-27"), "2027-02-28");
  assert.deepEqual(payDatesIn(sub, 2027, 0), []);
  assert.deepEqual(payDatesIn({...sub, cycle:"weekly"}, 2027, 1), ["2027-02-28"]);
  assert.deepEqual(payDatesIn({...sub, cycle:"four", next_renewal:"2027-01-29"}, 2027, 0), ["2027-01-29"]);
  assert.equal(nextPayDate({...sub, cycle:"yearly", renewalAnchorDay:29}, "2027-03-01"), "2028-02-29");
  assert.equal(nextPayDate({...sub, cycle:"months", every_months:3, renewalAnchorDay:30}, "2027-03-01"), "2027-05-30");
});
