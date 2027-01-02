// A retry promise, changed card or refund policy is distinct from a completed transaction.
const spotify = (date, subject, text) => ({ from: "Spotify <payments@spotify.com>", date, subject, text });
const shahid = (date, subject, text) => ({ from: "Shahid <receipts@shahid.mbc.net>", date, subject, text });
const lastReceipt = () => spotify("2027-03-28", "Spotify Premium subscription receipt",
  "Payment received. Monthly subscription. Amount paid SAR 24.99.");
const decline = () => spotify("2027-04-11", "Your Spotify payment was declined",
  "Your card was declined. We will retry your subscription payment on April 16, 2027.");
const arabicReceipt = () => shahid("2027-04-02", "إيصال شاهد VIP",
  "تم دفع ٥٩ ريال مقابل اشتراكك الشهري في شاهد VIP.");

export default [
  {
    label: "A failed charge and a promise to retry are not a successful renewal",
    messages: [lastReceipt(), decline()],
    expected: null,
  },
  {
    label: "Updating the payment method after a decline does not prove collection",
    messages: [lastReceipt(), decline(), spotify("2027-04-13", "Your Spotify payment method has been updated",
      "Your new card is on file. We'll retry your payment shortly.")],
    expected: null,
  },
  {
    label: "A retry that actually collected the monthly fee restores a subscription",
    messages: [spotify("2027-04-14", "Your Spotify Premium subscription payment was successful",
      "Payment received for your monthly Spotify Premium subscription. Total paid SAR 24.99. Next billing date May 14, 2027."),
      decline(), lastReceipt()],
    expected: { name: "Spotify", status: "active", cycle: "monthly", amount: 24.99, currency: "SAR", next: "2027-05-14", paid: true },
  },
  {
    label: "Arabic renewal failed and retry date is still in the future",
    messages: [arabicReceipt(), shahid("2027-04-13", "تعذر تجديد اشتراكك في شاهد VIP",
      "تم رفض الدفع. سنعيد محاولة خصم ٥٩ ريال في ١٨ أبريل ٢٠٢٧.")],
    expected: null,
  },
  {
    label: "Arabic confirmation of payment after an earlier unsuccessful attempt",
    messages: [shahid("2027-04-09", "فشل الدفع لاشتراك شاهد VIP", "تعذر خصم المبلغ."),
      shahid("2027-04-10", "تم تجديد اشتراكك في شاهد VIP",
        "تم خصم ٥٩ ريال سعودي بنجاح مقابل اشتراكك الشهري. تاريخ التجديد ١٠ مايو ٢٠٢٧.")],
    expected: { name: "شاهد", status: "active", cycle: "monthly", amount: 59, currency: "SAR", next: "2027-05-10", paid: true },
  },
  {
    label: "Processing problem invalidates the current billing claim",
    messages: [lastReceipt(), spotify("2027-04-14", "Spotify Premium billing issue",
      "Your subscription payment could not be processed. Please check your card.")],
    expected: null,
  },
  {
    label: "A confirmed full refund reverses the only current purchase",
    messages: [lastReceipt(), spotify("2027-04-02", "Spotify Premium refund issued",
      "We have refunded your subscription payment of SAR 24.99 in full.")],
    expected: null,
  },
  {
    label: "Arabic full refund of the current plan",
    messages: [arabicReceipt(), shahid("2027-04-03", "استرداد قيمة اشتراكك في شاهد VIP",
      "تم رد المبلغ بالكامل إلى بطاقتك. قيمة الاشتراك ٥٩ ريال.")],
    expected: null,
  },
  {
    label: "A settled chargeback returned the subscription payment to the bank",
    messages: [lastReceipt(), spotify("2027-04-05", "Chargeback confirmed for Spotify Premium",
      "The bank reversed your subscription payment in full following your dispute. Premium access has been removed.")],
    expected: null,
  },
  {
    label: "A billing dispute with an explicit reversal cannot leave a paid subscription",
    messages: [arabicReceipt(), shahid("2027-04-05", "الاعتراض على عملية دفع شاهد VIP",
      "تم عكس عملية الدفع وإرجاع كامل رسوم الاشتراك إلى بطاقتك.")],
    expected: null,
  },
  {
    label: "An English receipt with conditional payment failure and dispute guidance",
    messages: [spotify("2027-04-12", "Your Spotify Premium subscription receipt",
      "Monthly subscription. Amount paid SAR 24.99. If your payment failed, check your bank. To dispute a charge, visit support.")],
    expected: { name: "Spotify", status: "active", amount: 24.99, currency: "SAR", cycle: "monthly", paid: true },
  },
  {
    label: "Arabic failed-payment instructions in a successful receipt",
    messages: [shahid("2027-04-12", "إيصال اشتراك شاهد VIP",
      "تم خصم ٥٩ ريال مقابل الاشتراك الشهري. إذا تعذر الدفع في الشهر القادم، حدث بيانات بطاقتك.")],
    expected: { name: "شاهد", status: "active", amount: 59, currency: "SAR", cycle: "monthly", paid: true },
  },
  {
    label: "An explanation of refund eligibility is not a refund",
    messages: [spotify("2027-04-12", "Spotify Premium receipt",
      "Your monthly subscription payment was received. Amount paid SAR 24.99. Read our refund policy to check whether a refund can be issued.")],
    expected: { name: "Spotify", status: "active", amount: 24.99, paid: true },
  },
  {
    label: "An unpaid recovery invoice alone is not proof of collection",
    messages: [decline(), spotify("2027-04-12", "Your unpaid Spotify Premium invoice",
      "Monthly subscription. Amount due SAR 24.99. Next payment attempt April 17, 2027. Please settle your balance.")],
    expected: null,
  },
];
