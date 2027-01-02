// Today is 2027-04-15. A previous payment alone cannot undo a later stop.
const netflix = (date, subject, text, extra = {}) =>
  ({ from: "Netflix <membership@netflix.com>", subject, text, date, ...extra });
const shahid = (date, subject, text) =>
  ({ from: "Shahid <billing@shahid.mbc.net>", subject, text, date });
const receipt = (extra = {}) => netflix("2027-04-08", "Your Netflix payment receipt",
  "We've received your payment. Netflix monthly subscription. Total paid SAR 45. Next billing date May 8, 2027.", extra);
const arabicReceipt = () => shahid("2027-04-08", "إيصال الاشتراك في شاهد VIP",
  "تم خصم ٣٩ ريال سعودي مقابل اشتراكك الشهري في شاهد VIP. تاريخ التجديد القادم ٨ مايو ٢٠٢٧.");

export default [
  {
    label: "End of term cancellation wins despite remaining streaming access",
    messages: [receipt(), netflix("2027-04-10", "Your membership has been canceled",
      "You can still watch Netflix through May 8, 2027. You won't be charged again.")],
    expected: null,
  },
  {
    label: "Arabic auto-renewal disabled even though a paid period remains",
    messages: [shahid("2027-04-12", "تم إيقاف التجديد التلقائي لاشتراكك في شاهد VIP",
      "ستستمر في المشاهدة حتى نهاية الفترة المدفوعة في ٨ مايو ٢٠٢٧."), arabicReceipt()],
    expected: null,
  },
  {
    label: "Pause already effective and no automatic resume date",
    messages: [receipt(), netflix("2027-04-11", "Your Netflix membership is paused",
      "Billing has stopped. Resume your membership whenever you're ready.")],
    expected: null,
  },
  {
    label: "Arabic account suspension until the subscriber restarts it",
    messages: [arabicReceipt(), shahid("2027-04-12", "تم تعليق اشتراكك في شاهد VIP",
      "لن يتم خصم أي مبالغ جديدة إلى أن تستأنف اشتراكك.")],
    expected: null,
  },
  {
    label: "A future scheduled end is a stop even when a previous receipt shows renewal",
    messages: [receipt(), netflix("2027-04-12", "Netflix cancellation scheduled",
      "Your subscription is scheduled to end on May 8, 2027. Watch until then.")],
    expected: null,
  },
  {
    label: "A discount to return cannot reactivate an ended plan",
    messages: [receipt(), netflix("2027-04-09", "Netflix membership ended", "Your membership has ended."),
      netflix("2027-04-13", "Restart your Netflix membership", "Resubscribe now for SAR 30 monthly. Come back for new releases.")],
    expected: null,
  },
  {
    label: "Actual restart after an earlier cancellation with no new charge stated",
    messages: [netflix("2027-04-14", "Welcome back to Netflix",
      "Your membership has been reactivated. Next payment date May 14, 2027."),
      netflix("2027-04-04", "Your Netflix membership was canceled", "Cancellation confirmed.")],
    expected: { name: "Netflix", status: "active", next: "2027-05-14", paid: false },
  },
  {
    label: "Arabic restart includes a new charge and new plan price",
    messages: [arabicReceipt(), shahid("2027-04-10", "تم إلغاء اشتراكك في شاهد VIP", "يمكنك الاشتراك لاحقاً."),
      shahid("2027-04-14", "تمت إعادة تفعيل اشتراكك في شاهد VIP",
        "تم خصم ٤٩ ريال سعودي للاشتراك الشهري. تاريخ التجديد ١٤ مايو ٢٠٢٧.")],
    expected: { name: "شاهد", status: "active", cycle: "monthly", amount: 49, currency: "SAR", next: "2027-05-14", paid: true },
  },
  {
    label: "Later same-day cancellation wins even when returned first by Gmail",
    messages: [netflix("2027-04-08", "Netflix membership cancelled", "We cancelled your membership.", { receivedAt: Date.parse("2027-04-08T17:00:00Z") }),
      receipt({ receivedAt: Date.parse("2027-04-08T06:00:00Z") })],
    expected: null,
  },
  {
    label: "Later same-day resumption wins regardless of text order",
    messages: [netflix("2027-04-11", "Membership paused", "Your Netflix membership is paused.", { receivedAt: Date.parse("2027-04-11T05:00:00Z") }),
      netflix("2027-04-11", "Membership resumed", "Your Netflix membership has resumed. Next billing date May 11, 2027.",
        { receivedAt: Date.parse("2027-04-11T13:00:00Z") })],
    expected: { name: "Netflix", status: "active", next: "2027-05-11", paid: false },
  },
  {
    label: "No timestamp available to put a receipt after a same-day cancellation",
    messages: [receipt(), netflix("2027-04-08", "Netflix cancellation confirmed", "Your membership was cancelled today.")],
    expected: null,
  },
  {
    label: "A stop on a different mailbox does not erase the active account",
    messages: [receipt({ account: "personal" }), netflix("2027-04-14", "Your Netflix membership ended",
      "Your subscription has been canceled.", { account: "family" })],
    expected: { name: "Netflix", status: "active", amount: 45, currency: "SAR", next: "2027-05-08", paid: true },
  },
  {
    label: "A help article about pausing is not a pause",
    messages: [receipt(), netflix("2027-04-10", "How to pause your Netflix membership",
      "If your membership is paused, you can resume it in your account settings.")],
    expected: { name: "Netflix", status: "active", amount: 45, paid: true },
  },
];
