// Synthetic Apple and Google Play messages. Evaluation date is 2027-04-15.
const apple = "Apple <no_reply@email.apple.com>";
const play = "Google Play <googleplay-noreply@google.com>";

export default [
  {
    label: "Apple bills a single iCloud storage plan",
    messages: [{ from: apple, date: "2027-04-09", subject: "Your receipt from Apple",
      text: "iCloud+ 200 GB. Monthly subscription. Total paid SAR 12.99. Renews on May 9, 2027." }],
    expected: { name: "iCloud+", status: "active", cycle: "monthly", amount: 12.99, currency: "SAR", next: "2027-05-09", paid: true },
  },
  {
    label: "إيصال آبل لاشتراك شاهد الشهري",
    messages: [{ from: apple, date: "2027-04-06", subject: "إيصالك من Apple",
      text: "شاهد VIP. تم تجديد اشتراكك الشهري. تم خصم ٤٤٫٩٩ ريال سعودي. تاريخ التجديد ٦ مايو ٢٠٢٧." }],
    expected: { name: "شاهد", status: "active", cycle: "monthly", amount: 44.99, currency: "SAR", next: "2027-05-06", paid: true },
  },
  {
    label: "Google Play confirms one annual storage charge",
    messages: [{ from: play, date: "2026-09-20", subject: "Your Google Play order receipt",
      text: "Google One 100 GB. Annual subscription. Payment received. Total SAR 69.99. Next billing date September 20, 2027." }],
    expected: { name: "Google One", status: "active", cycle: "yearly", amount: 69.99, currency: "SAR", next: "2027-09-20", paid: true },
  },
  {
    label: "تأكيد دفع سناب شات بلس عبر متجر جوجل",
    messages: [{ from: play, date: "2027-04-04", subject: "إيصال طلبك من Google Play",
      text: "تم الدفع بنجاح لاشتراك سناب شات بلس الشهري. الإجمالي ١٢٫٩٩ ريال." }],
    expected: { name: "Snapchat+", status: "active", cycle: "monthly", amount: 12.99, currency: "SAR", paid: true },
  },
  {
    label: "Apple receipt identifies ChatGPT Plus in USD",
    messages: [{ from: apple, date: "2027-03-28", subject: "Your receipt from Apple",
      text: "ChatGPT Plus (monthly subscription). Amount paid $19.99. Renews on April 28, 2027. Manage subscriptions in Settings." }],
    expected: { name: "ChatGPT", status: "active", cycle: "monthly", amount: 19.99, currency: "USD", next: "2027-04-28", paid: true },
  },
  {
    label: "A Google Play receipt distinguishes Claude Pro from the store",
    messages: [{ from: play, date: "2027-04-11", subject: "Google Play order receipt",
      text: "Claude Pro. Monthly subscription. Total paid USD 20.00. You can manage your subscription in Google Play." }],
    expected: { name: "Claude", status: "active", cycle: "monthly", amount: 20, currency: "USD", paid: true },
  },
  {
    label: "تجربة مجانية بدأت ولم يحن موعد الدفع",
    messages: [{ from: play, date: "2027-04-12", subject: "بدأت تجربتك المجانية في YouTube Premium",
      text: "تنتهي تجربتك المجانية في ٢٦ أبريل ٢٠٢٧. بعد ذلك تبلغ تكلفة الاشتراك الشهري ٢٩٫٩٩ ريال." }],
    expected: { name: "YouTube Premium", status: "trial", paid: false },
  },
  {
    label: "A receipt for two Apple services has only a combined total",
    messages: [{ from: apple, date: "2027-04-08", subject: "Your receipt from Apple",
      text: "Apple Music Individual and iCloud+ 200 GB. Two monthly subscriptions. Total paid SAR 36.98." }],
    expected: null,
  },
  {
    label: "فاتورة مجمعة لتطبيقين على جوجل بلاي",
    messages: [{ from: play, date: "2027-04-14", subject: "إيصال Google Play",
      text: "تم تجديد اشتراك شاهد VIP واشتراك سناب شات بلس الشهريين. تم خصم ٥٧٫٩٨ ريال للطلب بالكامل." }],
    expected: null,
  },
  {
    label: "ChatGPT and another app share an unallocated Apple charge",
    messages: [{ from: apple, date: "2027-04-13", subject: "Your receipt from Apple",
      text: "ChatGPT Plus and Duolingo Max. Monthly subscriptions. Total paid $39.98." }],
    expected: null,
  },
  {
    label: "A one-time YouTube movie rental has no recurring fee",
    messages: [{ from: play, date: "2027-04-10", subject: "Google Play receipt for your rental",
      text: "YouTube movie rental. One-time purchase. Total paid SAR 14.99. You have 48 hours to watch." }],
    expected: null,
  },
  {
    label: "شحن رصيد المتجر لا يثبت وجود اشتراك",
    messages: [{ from: apple, date: "2027-04-05", subject: "إيصال إضافة رصيد إلى حساب Apple",
      text: "تم خصم ١٠٠ ريال وإضافتها إلى رصيد المتجر. يمكنك استخدام الرصيد لشراء التطبيقات أو سداد اشتراكاتك." }],
    expected: null,
  },
  {
    label: "An app-store cancellation overrides this month's receipt",
    messages: [
      { from: apple, date: "2027-04-02", subject: "Your receipt from Apple", text: "Apple Music, monthly subscription. Total paid SAR 23.99." },
      { from: apple, date: "2027-04-13", subject: "Subscription cancellation confirmed", text: "Your Apple Music subscription will not renew. Access continues until May 2, 2027." },
    ],
    expected: null,
  },
  {
    label: "استرداد قيمة الاشتراك بعد دفعها عبر جوجل",
    messages: [
      { from: play, date: "2027-04-11", subject: "إيصال اشتراكك", text: "تم خصم ٢٩٫٩٩ ريال مقابل اشتراك YouTube Premium الشهري." },
      { from: play, date: "2027-04-14", subject: "تأكيد الاسترداد", text: "تم استرداد مبلغ ٢٩٫٩٩ ريال لاشتراك YouTube Premium إلى وسيلة الدفع الأصلية." },
    ],
    expected: null,
  },
];
