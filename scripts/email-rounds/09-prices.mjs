// Price extraction is independent of whether a payment was confirmed.
const row = (label, text, amount, currency, paid = true, subject = "Your monthly Netflix subscription receipt") => ({
  label, messages: [{date:"2027-04-07", subject, from:"billing@netflix.com", text}],
  expected: {name:"Netflix", status:"active", cycle:"monthly", amount, currency, paid},
});
export default [
  row("Arabic inclusive total", "قيمة الاشتراك ٤٣٫٤٨ ريال. الضريبة ٦٫٥٢ ريال. الإجمالي المدفوع ٥٠ ريال.", 50, "SAR"),
  row("English subtotal tax total", "Subtotal SAR 49.00 VAT SAR 7.35 Total paid SAR 56.35", 56.35, "SAR"),
  row("Date versus price", "Billed on 2027-04-07. Next payment 2027-05-07. Payment received USD 12.00.", 12, "USD"),
  row("Two currencies but a clear charged amount", "Total USD 20.00. Amount paid SAR 75.50.", 75.50, "SAR"),
  row("Arabic net total", "تم خصم ٧٩ ر.س بعد خصم ١٠ ر.س من سعر ٨٩ ر.س.", 79, "SAR"),
  row("Foreign taxes", "Monthly subscription renewed. Total paid €14.99. VAT €2.99.", 14.99, "EUR"),
  row("Bahraini decimals", "Total paid BHD 2.750", 2.75, "BHD"),
  row("Value of card digits", "Charged SAR 59.00 to your card ending 1234.", 59, "SAR"),
  row("Unresolved price conflict", "Payment received. Monthly charge USD 15. Another plan USD 20.", null, null),
  row("Quote with no settlement", "Your monthly subscription will renew on May 5, 2027. Next payment is SAR 55.", 55, "SAR", false, "Your Netflix renewal date"),
  row("Zero-cost renewal isn't a payment", "Your monthly subscription renewed. Amount paid SAR 0.00. Free this month.", null, null, false, "Your subscription renewed"),
  row("Paid amount versus next price", "Your monthly subscription was renewed. Amount paid $19.99. Next payment $24.99.", 19.99, "USD"),
  row("Future charge versus settled payment", "Amount paid $20.00. You will be charged $24.99 on May 1.", 20, "USD"),
  row("Zero paid after credit beats plan price", "Your monthly subscription renewed. Total USD 20.00. Amount paid USD 0.00.", null, null, false, "Netflix monthly plan renewed"),
  row("Arabic net versus advertised price", "خصم ١٠ ر.س. تم خصم مبلغ ٨٠ ر.س. قيمة الاشتراك ٩٠ ر.س", 80, "SAR"),
  row("Two incompatible settlement amounts", "Amount paid USD 20.00. Amount paid SAR 75.00.", null, null),
  row("Paid amount with thousands separator", "Payment received: SAR 2,249.99", 2249.99, "SAR"),
  row("Arabic checkout currency conversion", "سعر الاشتراك ٢٠ دولار. تم دفع ٧٥ ريال.", 75, "SAR"),
  row("Reprinted price", "Total paid AED 49.99. Payment received AED 49.99.", 49.99, "AED"),
  row("Arabic decimal with new riyal sign", "المبلغ المدفوع ٧٧٫٩٥ ⃁. رسوم الاشتراك ٦٧٫٧٨ ريال.", 77.95, "SAR"),
];
