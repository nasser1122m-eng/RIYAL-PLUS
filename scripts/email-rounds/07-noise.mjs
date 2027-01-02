// Synthetic controls for transaction, promotion and account mail.
export default [
  {
    label: "A streaming newsletter uses the word subscription",
    messages: [{ from: "Netflix <news@netflix.com>", date: "2027-04-11", subject: "April releases in your inbox",
      text: "Thanks for subscribing to our monthly newsletter. Manage your email subscription or unsubscribe here." }],
    expected: null,
  },
  {
    label: "تفعيل الاشتراك في نشرة بريدية فقط",
    messages: [{ from: "ثمانية <news@thmanyah.com>", date: "2027-04-04", subject: "أهلاً بك في النشرة",
      text: "تم تفعيل اشتراكك في النشرة البريدية الأسبوعية. تصلك مختارات ثمانية كل خميس. لإلغاء الاشتراك اضغط هنا." }],
    expected: null,
  },
  {
    label: "A quoted monthly price is conditional on joining",
    messages: [{ from: "Spotify <updates@spotify.com>", date: "2027-04-13", subject: "See what Premium includes",
      text: "If you subscribe today, your membership will renew automatically at SAR 23.99 per month. Choose a plan." }],
    expected: null,
  },
  {
    label: "عرض تجربة لم تبدأ بعد",
    messages: [{ from: "شاهد <offers@shahid.net>", date: "2027-04-09", subject: "عرض خاص لمتابعي شاهد VIP",
      text: "ابدأ تجربتك المجانية الآن. بعد أسبوع يبدأ الاشتراك الشهري بسعر ٤٤٫٩٩ ريال. العرض لفترة محدودة." }],
    expected: null,
  },
  {
    label: "An abandoned checkout quotes a future recurring fee",
    messages: [{ from: "Dropbox <updates@dropbox.com>", date: "2027-04-12", subject: "Finish setting up your account",
      text: "Your checkout is incomplete. When you sign up, your subscription will renew at USD 11.99 monthly. No payment has been taken." }],
    expected: null,
  },
  {
    label: "A security code mentions a planned transaction",
    messages: [{ from: "OpenAI <noreply@openai.com>", date: "2027-04-14", subject: "Your verification code",
      text: "Use this code to finish setting up your ChatGPT Plus monthly subscription. This code expires in 10 minutes." }],
    expected: null,
  },
  {
    label: "رصيد واجهة البرمجة ليس اشتراكًا في تطبيق المحادثة",
    messages: [{ from: "Anthropic <billing@anthropic.com>", date: "2027-04-05", subject: "إيصال شراء الرصيد",
      text: "تم خصم ٢٠ دولار مقابل شحن الرصيد لاستخدام واجهة برمجة Claude. يمكنك متابعة الاستهلاك في لوحة المطورين." }],
    expected: null,
  },
  {
    label: "A payment processor confirms a single merchandise purchase",
    messages: [{ from: "PayPal <service@paypal.com>", date: "2027-04-10", subject: "Receipt for your payment",
      text: "You paid SAR 95.00 for a phone case. Order number 8042. Manage automatic payments in your account settings." }],
    expected: null,
  },
  {
    label: "دفعة متجر إلكتروني لاشتراك مقترح في تذييل الإيصال",
    messages: [{ from: "noon <orders@noon.com>", date: "2027-04-07", subject: "إيصال طلبك",
      text: "تم خصم ١٢٥ ريال لشراء سماعات. اشترك الآن في نون ون مقابل ١٥ ريال شهريًا للحصول على شحن مجاني." }],
    expected: null,
  },
  {
    label: "A card statement names a merchant without a renewal or a receipt",
    messages: [{ from: "Card alerts <alerts@bank.example>", date: "2027-04-06", subject: "Monthly statement available",
      text: "Your April statement is ready. Recent card activity includes Netflix and a supermarket. Minimum amount due SAR 240." }],
    expected: null,
  },
  {
    label: "رسالة مساعدة تشرح طريقة إيقاف التجديد",
    messages: [{ from: "الدعم <support@shahid.net>", date: "2027-04-08", subject: "إدارة اشتراك شاهد VIP",
      text: "إذا أردت إيقاف التجديد التلقائي، افتح إعدادات الحساب ثم اختر إلغاء الاشتراك. هذه رسالة إرشادية." }],
    expected: null,
  },
  {
    label: "Cancellation instructions below a real payment do not negate it",
    messages: [{ from: "Spotify <billing@spotify.com>", date: "2027-04-02", subject: "Spotify Premium payment receipt",
      text: "Monthly subscription. Payment received SAR 23.99. For instructions on how to cancel your subscription, visit the help center." }],
    expected: { name: "Spotify", status: "active", amount: 23.99, currency: "SAR", cycle: "monthly", paid: true },
  },
  {
    label: "إيصال سداد حقيقي يتضمن رابطًا لإلغاء الرسائل التسويقية",
    messages: [{ from: "شاهد <billing@shahid.net>", date: "2027-04-09", subject: "إيصال سداد اشتراك شاهد VIP",
      text: "تم خصم ٤٤٫٩٩ ريال مقابل اشتراكك الشهري. يمكنك إلغاء الاشتراك في الرسائل التسويقية من إعدادات البريد." }],
    expected: { name: "شاهد", status: "active", amount: 44.99, currency: "SAR", cycle: "monthly", paid: true },
  },
  {
    label: "A real annual invoice with no settlement or due date needs review",
    messages: [{ from: "Dropbox <billing@dropbox.com>", date: "2027-04-03", subject: "Your Dropbox invoice",
      text: "Annual subscription. Invoice total EUR 119.88. Download a copy for your records." }],
    expected: { name: "Dropbox", status: "review", cycle: "yearly", amount: 119.88, currency: "EUR", paid: false },
  },
];
