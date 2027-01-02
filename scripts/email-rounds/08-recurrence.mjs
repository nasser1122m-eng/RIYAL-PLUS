// Synthetic as of 2027-04-15. The sender alone gives no billing frequency.
const mail = (date, amount = 140, extra = {}) => ({
  from: "Myfitness <billing@mail.myfitness.example>", date,
  subject: "Your receipt", text: `Payment received. Total paid SAR ${amount}.00.`, ...extra,
});
const pair = [mail("2027-04-09"), mail("2027-03-09")];
const monthly = {name: "Myfitness", status: "active", cycle: "monthly", amount: 140, currency: "SAR", paid: true};
const row = (label, messages, expected) => ({label, messages, expected});
export default [
  row("Two matching payments on the same calendar day in consecutive months", pair,
    {...monthly, paymentNoticeDate: "2027-04-09", next: null}),
  row("Calendar month end moves back after February",
    [mail("2027-02-28"), mail("2027-03-31"), mail("2027-01-31")],
    {...monthly, paymentNoticeDate: "2027-03-31"}),
  row("A newer different-price purchase leaves the recurring amount intact",
    [mail("2027-04-12", 65), ...pair], {...monthly, lastDate: "2027-04-09"}),
  row("A billed price change explicitly identifies the new monthly fee",
    [mail("2027-04-09", 155, {text: "Monthly membership renewed at the new rate. Total paid SAR 155."}),
      mail("2027-03-09"), mail("2027-02-09")],
    {...monthly, amount: 155, paymentNoticeDate: "2027-04-09"}),
  row("Different prices without explicit renewal evidence are inconclusive",
    [mail("2027-04-09", 155), mail("2027-03-09")], null),
  row("Equal numbers in different currencies cannot establish a cycle",
    [mail("2027-04-09", 140, {text: "Payment received. Total paid AED 140."}), mail("2027-03-09")], null),
  row("Receipts from separate mailboxes cannot form a monthly pair",
    [{...pair[0], account: "personal"}, {...pair[1], account: "work"}], null),
  row("A copied billing history does not double the recurring expense",
    [...pair.map(m => ({...m, account: "personal"})), ...pair.map(m => ({...m, account: "family"}))],
    {...monthly, accounts: ["personal", "family"]}),
  row("Duplicate delivery of one receipt cannot prove recurrence",
    [mail("2027-04-09", 140, {id: "copy"}), mail("2027-04-09", 140, {id: "copy"}), mail("2027-04-09")], null),
  row("Two matching receipts around a cancellation do not establish a new plan",
    [...pair, mail("2027-03-22", 0, {subject: "Your membership was cancelled", text: "Automatic renewal has stopped."})], null),
  row("No monthly payment since mid March and the next cycle is already past",
    [mail("2027-03-14"), mail("2027-02-14")], null),
  row("Repeated payments every four weeks drift across calendar dates",
    [mail("2027-04-10"), mail("2027-03-13"), mail("2027-02-13")],
    {...monthly, cycle: "four", paymentNoticeDate: "2027-04-10"}),
  row("Three weekly payments establish a weekly plan",
    [mail("2027-04-11"), mail("2027-03-28"), mail("2027-04-04")],
    {...monthly, cycle: "weekly", paymentNoticeDate: "2027-04-11"}),
  row("Two same-price one-off classes booked a month apart are not a membership",
    pair.map(m => ({...m, text: "Payment received. Total paid SAR 140. One-off purchase of a single yoga class."})), null),
];
