// All trial status decisions use 2027-04-15. A quoted future price is never a payment.
const canva = (date, subject, text) => ({ from: "Canva <billing@canva.com>", date, subject, text });
const youtube = (date, subject, text) => ({ from: "YouTube <noreply@youtube.com>", date, subject, text });
const ended = () => canva("2027-04-01", "Your Canva Pro free trial has started",
  "Your trial ends on April 8, 2027. After that the monthly subscription will cost SAR 42.");
const live = () => canva("2027-04-12", "Your Canva Pro free trial has started",
  "Your free trial ends on April 26, 2027. Then SAR 42 monthly. You can cancel at any time.");
const arabic = () => youtube("2027-04-12", "بدأت التجربة المجانية في YouTube Premium",
  "تنتهي تجربتك المجانية في ٢٦ أبريل ٢٠٢٧. بعد ذلك سيتم خصم ٢٩ ريال شهرياً.");

export default [
  {
    label: "A pending first charge after a confirmed trial start is not paid yet",
    messages: [live()],
    expected: { name: "Canva", status: "trial", paid: false },
  },
  {
    label: "Arabic trial is current with its first charge in the future",
    messages: [arabic()],
    expected: { name: "YouTube Premium", status: "trial", paid: false },
  },
  {
    label: "Trial deadline passed without a conversion receipt",
    messages: [ended()],
    expected: null,
  },
  {
    label: "Arabic trial end is already in the past despite a recent start email",
    messages: [youtube("2027-04-02", "بدأت التجربة المجانية في YouTube Premium",
      "تنتهي تجربتك المجانية في ٩ أبريل ٢٠٢٧. ثم ٢٩ ريال شهرياً.")],
    expected: null,
  },
  {
    label: "Explicit early trial cancellation supersedes the original end date",
    messages: [live(), canva("2027-04-14", "Your Canva Pro free trial was canceled",
      "Your trial was canceled. You will not be billed.")],
    expected: null,
  },
  {
    label: "Arabic cancellation prevents an upcoming advertised first payment",
    messages: [arabic(), youtube("2027-04-14", "تم إلغاء التجربة المجانية في YouTube Premium",
      "تم إلغاء اشتراكك ولن يتم خصم رسوم الخدمة.")],
    expected: null,
  },
  {
    label: "First paid invoice after trial expiry replaces the introductory price",
    messages: [ended(), canva("2027-04-08", "Your Canva Pro subscription receipt",
      "Payment received for your monthly subscription. Amount paid SAR 46. Next billing date May 8, 2027.")],
    expected: { name: "Canva", status: "active", amount: 46, currency: "SAR", cycle: "monthly", next: "2027-05-08", paid: true },
  },
  {
    label: "Conversion receipt explicitly mentions the trial that just ended",
    messages: [ended(), canva("2027-04-08", "Your Canva Pro subscription payment was successful",
      "Your trial has ended. We charged SAR 42 for your monthly subscription. Next payment May 8, 2027.")],
    expected: { name: "Canva", status: "active", amount: 42, currency: "SAR", cycle: "monthly", next: "2027-05-08", paid: true },
  },
  {
    label: "Arabic completed conversion after the free period",
    messages: [youtube("2027-04-02", "بدأت التجربة المجانية في YouTube Premium",
      "تنتهي تجربتك المجانية في ٩ أبريل ٢٠٢٧."), youtube("2027-04-09", "إيصال اشتراك YouTube Premium",
      "تم تحصيل ٢٩ ريال سعودي مقابل اشتراكك الشهري. تاريخ التجديد ٩ مايو ٢٠٢٧.")],
    expected: { name: "YouTube Premium", status: "active", amount: 29, currency: "SAR", cycle: "monthly", next: "2027-05-09", paid: true },
  },
  {
    label: "Declined first charge after a trial is not a conversion",
    messages: [ended(), canva("2027-04-08", "Your Canva Pro payment failed",
      "Your monthly subscription payment was declined. Please update your payment method to continue.")],
    expected: null,
  },
  {
    label: "A trial invitation with a price and offer expiry is not a trial start",
    messages: [canva("2027-04-12", "Start your free trial of Canva Pro",
      "Offer ends April 26, 2027. Try it free for 14 days, then SAR 42 monthly.")],
    expected: null,
  },
  {
    label: "Arabic promotional trial invitation does not create an account",
    messages: [youtube("2027-04-13", "جرّب YouTube Premium مجاناً",
      "ابدأ تجربتك المجانية اليوم. اشترك الآن مقابل ٢٩ ريال شهرياً بعد انتهاء العرض في ٣٠ أبريل ٢٠٢٧.")],
    expected: null,
  },
  {
    label: "A later trial advertisement does not replace an established paid plan",
    messages: [canva("2027-04-01", "Your Canva Pro receipt",
      "Annual subscription. Total paid SAR 420. Next billing date April 1, 2028."),
      canva("2027-04-13", "Start your free trial of Canva Teams", "Try a new team account. Then SAR 80 monthly.")],
    expected: { name: "Canva", status: "active", amount: 420, currency: "SAR", cycle: "yearly", next: "2028-04-01", paid: true },
  },
];
