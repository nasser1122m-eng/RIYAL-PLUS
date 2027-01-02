// Final blind set. Each scenario is an independent synthetic inbox on 2027-04-15.
// Only fields supported by the messages are scored. A future debit is not a payment.
export default [
  {
    label: "Discount applied to desktop plan",
    messages: [{
      date: "2027-04-08", from: "receipts@openai.com", subject: "Thanks for your payment to OpenAI",
      text: "ChatGPT Plus • Monthly subscription • 8 Apr to 8 May. List price USD 20.00. Account credit USD 5.00. Amount paid USD 15.00. Your receipt is available in Settings.",
    }],
    expected: { name: "ChatGPT", status: "active", cycle: "monthly", amount: 15, currency: "USD", paid: true },
  },
  {
    label: "طلب تأكيد لإكمال الشراء",
    messages: [{
      date: "2027-04-14", from: "alerts@cardissuer.example", subject: "رمز التحقق لإتمام عملية الدفع",
      text: "رمزك ٩٠٧١٣٢ لإتمام عملية شراء اشتراك Claude Pro بمبلغ ٨٢٫٥٠ ريال. لا تشارك الرمز مع أحد. لا يتم الخصم إلا بعد إدخال الرمز.",
    }],
    expected: null,
  },
  {
    label: "Digital subscription purchased with a store balance",
    messages: [{
      date: "2027-04-03", from: "no_reply@email.apple.com", subject: "Your receipt from Apple",
      text: "Claude Pro (Monthly)\nSubscription\nTotal paid AED 74.99\nPayment method: Apple Account balance\nFor questions about this purchase, visit Purchase History.",
    }],
    expected: { name: "Claude", status: "active", cycle: "monthly", amount: 74.99, currency: "AED", paid: true },
  },
  {
    label: "إشعار مسبق للخصم السنوي",
    messages: [{
      date: "2027-04-13", from: "billing@thmanyah.example", subject: "اشتراكك السنوي في ثمانية",
      text: "نذكّرك أن تاريخ التجديد هو ٢٢ أبريل ٢٠٢٧. سيتم خصم ١٩٩ ريال من وسيلة الدفع المسجلة في ذلك اليوم. هذا إشعار مسبق فقط.",
    }],
    expected: { name: "ثمانية", status: "active", cycle: "yearly", next: "2027-04-22", paid: false },
  },
  {
    label: "Failed capture then payment settled",
    messages: [
      {
        date: "2027-04-10", from: "billing@anthropic.com", subject: "Claude Pro payment unsuccessful",
        text: "We could not charge your card for your monthly subscription. Please add a new payment method.",
      },
      {
        date: "2027-04-12", from: "billing@anthropic.com", subject: "Your Claude Pro receipt",
        text: "Payment received for your monthly Claude Pro subscription. Amount paid EUR 22.50. Your next billing date is 12 May 2027.",
      },
    ],
    expected: { name: "Claude", status: "active", amount: 22.5, currency: "EUR", next: "2027-05-12", paid: true },
  },
  {
    label: "شراء مساحة إضافية لمرة واحدة",
    messages: [{
      date: "2027-04-13", from: "receipts@dropbox.com", subject: "إيصال خدمة نقل ملفات Dropbox",
      text: "تم دفع ٢٥ ريال لإرسال ملف كبير. هذه عملية شراء لمرة واحدة ولا تتجدد. اطّلع على خطط الاشتراك الشهري من صفحة الأسعار.",
    }],
    expected: null,
  },
  {
    label: "Renewal estimate without charge date",
    messages: [{
      date: "2027-04-09", from: "orders@adobe.com", subject: "Your Adobe subscription renewal estimate",
      text: "Your annual subscription is coming up for renewal. Estimated cost GBP 120.00 before tax. The billing date has not been confirmed. We will email your final invoice separately.",
    }],
    expected: { name: "Adobe", status: "review", paid: false },
  },
  {
    label: "شراء بطاقتي هدية لخدمتين",
    messages: [{
      date: "2027-04-07", from: "no_reply@email.apple.com", subject: "إيصال من متجر التطبيقات",
      text: "تم إرسال هديتك إلى المستلم. بطاقة اشتراك Apple Music لشهر واحد وبطاقة اشتراك Apple TV+ لشهر واحد. تم خصم مبلغ إجمالي قدره ٤٦٫٩٨ ريال للعنصرين. لا تتجدد بطاقات الهدايا.",
    }],
    expected: null,
  },
  {
    label: "Opt-out confirmation received before old receipt in scan order",
    messages: [
      {
        date: "2027-04-11", from: "subscriptions@notion.example", subject: "Your Notion Plus cancellation is confirmed",
        text: "Your subscription has been cancelled. You can export your workspace until your current term ends.",
      },
      {
        date: "2027-03-29", from: "receipts@notion.example", subject: "Notion Plus receipt",
        text: "Payment received USD 12.00 for your monthly subscription.",
      },
    ],
    expected: null,
  },
  {
    label: "فاتورة مدفوعة عبر شركة الاتصالات",
    messages: [{
      date: "2027-03-23", from: "googleplay-noreply@google.com", subject: "إيصال طلب Google Play",
      text: "تم تجديد اشتراكك الشهري في YouTube Premium بنجاح. تم خصم ٢٦٫٩٩ ر.س من رصيد الجوال. لإدارة الاشتراك افتح تطبيق المتجر.",
    }],
    expected: { name: "YouTube Premium", status: "active", cycle: "monthly", amount: 26.99, currency: "SAR", paid: true },
  },
  {
    label: "Trial running before first debit",
    messages: [{
      date: "2027-04-12", from: "team@github.com", subject: "Your GitHub Copilot free trial has started",
      text: "Your trial ends on April 26, 2027. The first monthly payment of USD 10.00 is due after the free trial. Cancel from Billing settings at any time.",
    }],
    expected: { name: "GitHub Copilot", status: "trial", paid: false },
  },
  {
    label: "ربط بطاقة جديدة بعد الإلغاء",
    messages: [
      {
        date: "2027-04-01", from: "subscription@shahid.example", subject: "تجديد اشتراك شاهد VIP",
        text: "تم تجديد الاشتراك الشهري. تم دفع ٣٦ ريال بنجاح.",
      },
      {
        date: "2027-04-06", from: "subscription@shahid.example", subject: "تم إلغاء اشتراكك في شاهد VIP",
        text: "لن يُخصم أي مبلغ آخر وسيستمر وصولك للمحتوى حتى نهاية المدة.",
      },
      {
        date: "2027-04-09", from: "account@shahid.example", subject: "تم تحديث طريقة الدفع لحساب شاهد VIP",
        text: "حُفظت البطاقة. يمكنك استخدامها إذا قررت الاشتراك مرة أخرى.",
      },
    ],
    expected: null,
  },
  {
    label: "Developer organisation with variable usage",
    messages: [{
      date: "2027-04-02", from: "billing@openai.com", subject: "March usage invoice paid",
      text: "OpenAI Platform API usage for March. Tokens and tool calls billed in arrears. Amount paid USD 20.00. Your ChatGPT subscription, if any, is billed separately.",
    }],
    expected: null,
  },
  {
    label: "اشتراك مدفوع بعملة خليجية",
    messages: [{
      date: "2027-04-04", from: "payments@spotify.com", subject: "إيصال سبوتيفاي بريميوم",
      text: "تم سداد قيمة اشتراك سبوتيفاي الشهري بنجاح. المبلغ المدفوع KWD ١٫٩٥٠ شاملاً الرسوم. يمكنك الاطلاع على الفواتير السابقة في حسابك.",
    }],
    expected: { name: "Spotify", status: "active", cycle: "monthly", amount: 1.95, currency: "KWD", paid: true },
  },
  {
    label: "Upcoming billing following a billing-day change",
    messages: [{
      date: "2027-04-14", from: "info@netflix.com", subject: "Your Netflix billing day has changed",
      text: "Your monthly membership will now renew on the 20th. Next billing date: April 20, 2027. The monthly price is CAD 18.99. No payment was taken today.",
    }],
    expected: { name: "Netflix", status: "active", cycle: "monthly", next: "2027-04-20", paid: false },
  },
  {
    label: "تجربة أُلغيت قبل الفوترة",
    messages: [
      {
        date: "2027-04-11", from: "trial@linkedin.com", subject: "بدأت تجربتك المجانية في LinkedIn Premium",
        text: "تنتهي تجربتك في ٢٥ أبريل ٢٠٢٧ ثم يبدأ الاشتراك الشهري.",
      },
      {
        date: "2027-04-14", from: "trial@linkedin.com", subject: "تأكيد إلغاء LinkedIn Premium",
        text: "تم إلغاء الفترة التجريبية بنجاح. لن يتم تجديد اشتراكك أو تحصيل أي رسوم.",
      },
    ],
    expected: null,
  },
  {
    label: "Annual editing licence paid before year-end",
    messages: [{
      date: "2026-12-23", from: "accounts@canva.com", subject: "Your annual Canva Pro receipt",
      text: "We've received your payment. Canva Pro annual subscription for one creator. Amount paid AUD 164.99 including GST. The invoice is also available in your account.",
    }],
    expected: { name: "Canva", status: "active", cycle: "yearly", amount: 164.99, currency: "AUD", paid: true },
  },
  {
    label: "عرض مجاني للعملاء الجدد فقط",
    messages: [{
      date: "2027-04-14", from: "offers@amazon.example", subject: "جرّب أمازون برايم على حسابنا",
      text: "اشترك الآن واحصل على أول شهر مجاناً. يتجدد الاشتراك تلقائياً مقابل ١٦ ريال شهرياً بعد انتهاء التجربة. العرض للمشتركين الجدد فقط.",
    }],
    expected: null,
  },
  {
    label: "Scheduled bank debit rejected and retried tomorrow",
    messages: [
      {
        date: "2027-04-05", from: "accounts@zoom.us", subject: "Zoom Pro membership",
        text: "Your monthly subscription renews on 14 April 2027. We will collect USD 15.00 by direct debit.",
      },
      {
        date: "2027-04-14", from: "accounts@zoom.us", subject: "Zoom Pro payment declined",
        text: "Your bank rejected our collection request. We will retry on April 16, 2027. Access is paused until payment succeeds.",
      },
    ],
    expected: null,
  },
  {
    label: "إصدار فاتورة بانتظار التحويل",
    messages: [{
      date: "2027-04-10", from: "finance@microsoft.com", subject: "فاتورة اشتراك Microsoft 365",
      text: "صدرت فاتورة اشتراكك السنوي بمبلغ ٣٦٠ ريال. يرجى تحويل المبلغ إلى الحساب الموضح لإتمام التجديد. سنرسل إيصال السداد بعد وصول الحوالة.",
    }],
    expected: { name: "Microsoft 365", status: "review", paid: false },
  },
  {
    label: "Last annual receipt just past term",
    messages: [{
      date: "2026-04-09", from: "payments@dropbox.com", subject: "Your Dropbox Plus receipt",
      text: "Total paid USD 119.88 for your yearly subscription. Service period April 9, 2026 to April 8, 2027.",
    }],
    expected: null,
  },
  {
    label: "اشتراك تجريبي قيد الاستخدام",
    messages: [{
      date: "2027-04-13", from: "welcome@disney.example", subject: "بدأت تجربتك المجانية في Disney+",
      text: "أصبحت تجربتك متاحة الآن. تنتهي تجربتك في ٢٠ أبريل ٢٠٢٧. بعد ذلك يبدأ الاشتراك الشهري بسعر ٣٩ ريال إن لم تلغِ التجربة.",
    }],
    expected: { name: "Disney+", status: "trial", paid: false },
  },
  {
    label: "Food delivery loyalty upsell on a settled order",
    messages: [{
      date: "2027-04-12", from: "orders@uber.com", subject: "Your lunch delivery receipt",
      text: "Amount paid USD 32.50 for your takeaway order. With an Uber One membership you could have saved USD 4.70 on this order. Start your free trial to save next time.",
    }],
    expected: null,
  },
  {
    label: "تجديد حقيقي بعد استعادة الحساب",
    messages: [
      {
        date: "2027-02-19", from: "billing@shahid.example", subject: "تأكيد إلغاء اشتراك شاهد VIP",
        text: "تم إلغاء اشتراكك في شاهد VIP ولن يتجدد تلقائياً.",
      },
      {
        date: "2027-04-02", from: "billing@shahid.example", subject: "عودة موفقة إلى شاهد VIP",
        text: "تم تجديد اشتراكك الشهري في شاهد VIP بنجاح. تم خصم ٤٤٫٩٩ درهم من بطاقتك.",
      },
    ],
    expected: { name: "شاهد", status: "active", cycle: "monthly", amount: 44.99, currency: "AED", paid: true },
  },
  {
    label: "Annual plan purchased through Google Play",
    messages: [{
      date: "2026-10-02", from: "googleplay-noreply@google.com", subject: "Google Play order receipt",
      text: "Super Duolingo • Annual subscription. Payment successful. Total paid INR 1499.00. Keep this email for your records. Manage subscriptions in your Google Play account.",
    }],
    expected: { name: "Duolingo", status: "active", cycle: "yearly", amount: 1499, currency: "INR", paid: true },
  },
  {
    label: "انتهاء صلاحية بطاقة لا يعني تجديد الخطة",
    messages: [{
      date: "2027-04-14", from: "alerts@bank.example", subject: "تذكير باستبدال بطاقة الدفع",
      text: "ستنتهي صلاحية بطاقتك قريباً. إذا كنت تستخدمها لدفع اشتراك Netflix أو Spotify الشهري، حدّث بيانات البطاقة لدى مزود الخدمة.",
    }],
    expected: null,
  },
  {
    label: "Cancelled sibling account does not own the active plan",
    messages: [
      {
        account: "personal@example.invalid", date: "2027-04-01", from: "receipts@openai.com", subject: "ChatGPT Plus receipt",
        text: "We received your payment of USD 20.00 for your ChatGPT Plus monthly subscription.",
      },
      {
        account: "work@example.invalid", date: "2027-04-10", from: "updates@openai.com", subject: "ChatGPT Plus cancellation",
        text: "Your monthly ChatGPT Plus subscription has been cancelled. This account will revert to Free.",
      },
    ],
    expected: { name: "ChatGPT", status: "active", cycle: "monthly", amount: 20, currency: "USD", paid: true },
  },
  {
    label: "تحويل من الخطة الشهرية إلى السنوية في الموعد القادم",
    messages: [{
      date: "2027-04-09", from: "plans@google.com", subject: "تأكيد تغيير اشتراك Google One",
      text: "ستبدأ الخطة السنوية عند موعد التجديد. تاريخ التجديد: ٢٠٢٧-٠٤-٢٨. سيتم خصم ٩٩ ريال سنوياً للمساحة الجديدة. لن يتم تحصيل أي رسوم اليوم.",
    }],
    expected: { name: "Google One", status: "active", next: "2027-04-28", paid: false },
  },
  {
    label: "Statement dated this week for a historical charge",
    messages: [{
      date: "2027-04-11", from: "archives@spotify.com", subject: "Copy of your January Spotify receipt",
      text: "You requested an archived receipt. Your monthly subscription payment of GBP 11.99 was collected on January 1, 2027. Service ended on January 31, 2027. This is a duplicate, not a new charge.",
    }],
    expected: null,
  },
  {
    label: "إلغاء عملية الدفع وإعادة المبلغ",
    messages: [
      {
        date: "2027-04-12", from: "billing@anthropic.com", subject: "إيصال اشتراك Claude Pro",
        text: "تم خصم ٧٥ ريال مقابل اشتراك Claude Pro الشهري.",
      },
      {
        date: "2027-04-13", from: "billing@anthropic.com", subject: "تأكيد إلغاء اشتراك Claude Pro واسترداد الرسوم",
        text: "تم إلغاء اشتراك Claude Pro ورد مبلغ ٧٥ ريال بالكامل إلى وسيلة الدفع الأصلية.",
      },
    ],
    expected: null,
  },
];
