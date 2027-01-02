import { test } from "node:test";
import assert from "node:assert/strict";
import { currentEmailSuggestions, detectSubscriptions, parseEmail, summarizeEmails, type EmailMessage } from "./email-subscriptions";

function mail(fields: Partial<EmailMessage> = {}): EmailMessage {
  return { id: "1", account: "home", from: "Netflix <billing@mailer.netflix.com>", subject: "Your subscription payment", text: "Netflix subscription renewed. SAR 49.00 monthly. Next payment January 31, 2027.", date: "2027-01-01", ...fields };
}
const read = (...rows: EmailMessage[]) => detectSubscriptions(rows, "2027-01-02");

test("streamed imports discard message content even on a miss, and match batch results", () => {
  const inbox = [mail(), mail(), mail({ account: "work" }), mail({ id: "2", subject: "Personal mail", text: "Hello!" })];
  const parsed = inbox.map(message => parseEmail(message, "2027-01-02"));
  assert.deepEqual(parsed[3], { account: "home", id: "2", row: null });
  assert.doesNotMatch(JSON.stringify(parsed), /Personal mail|Hello|billing@|renewed|Next payment/);
  assert.deepEqual(summarizeEmails(parsed, "2027-01-02"), read(...inbox));
});

test("same message is deduplicated within a mailbox and identical subscriptions are proposed once across mailboxes", () => {
  const items = read(mail(), mail(), mail({ account: "work" }), mail({ id: "before", date: "2026-12-01" }));
  assert.equal(items.length, 1);
  assert.deepEqual(items[0], { id: "email-0", name: "Netflix", serviceId: "netflix", amount: 49, currency: "SAR",
    cycle: "monthly", status: "active", basis: "renewal", paymentNoticeDate: null, accounts: ["home", "work"], count: 3, next: "2027-01-31", lastDate: "2027-01-01" });
  assert.equal(read(mail(), mail({ account: "work", text: "Netflix subscription renewed. SAR 71 monthly." })).length, 2);
});

test("Arabic receipt with total, tax, Arabic digits and date", () => {
  const [item] = read(mail({ from: "shahid@mbc.net", subject: "تم تجديد اشتراكك في شاهد VIP", text: "الاشتراك الشهري ٤٧٫٨٢ ر.س الضريبة ٧٫١٧ ر.س الإجمالي ٥٤٫٩٩ ريال سعودي. تاريخ التجديد ٤ فبراير ٢٠٢٧" }));
  assert.equal(item?.name, "شاهد");
  assert.equal(item?.cycle, "monthly");
  assert.equal(item?.amount, 54.99);
  assert.equal(item?.currency, "SAR");
  assert.equal(item?.next, "2027-02-04");
});

test("cancellation and reactivation are chronological and scoped to one account", () => {
  const cancel = mail({ id: "2", text: "Your Netflix membership has been cancelled.", subject: "Cancellation confirmed", date: "2027-01-02" });
  const items = read(mail(), cancel, mail({ account: "work" }));
  assert.equal(items[0]?.status, "active");
  assert.deepEqual(items[0]?.accounts, ["work"]);
  assert.equal(items[1]?.status, "cancelled");
  assert.equal(items[1]?.next, null);
  assert.equal(items[1]?.amount, 49);
  assert.equal(read(mail({ ...cancel, date: "2026-12-02" }), mail())[0]?.status, "active");
  assert.equal(read(mail({ text: "تم إلغاء اشتراكك", subject: "إلغاء الاشتراك" }))[0]?.status, "cancelled");
});

test("a store receipt uses the service, keeps foreign currency and leaves an ambiguous date blank", () => {
  const [item] = read(mail({ from: "Apple <no_reply@email.apple.com>", subject: "Your receipt from Apple",
    text: "ChatGPT Plus. Monthly subscription. Total $19.99. Next billing date 03/04/2027. Jane Example, 1234567890, jane@example.com" }));
  assert.equal(item?.name, "ChatGPT");
  assert.equal(item?.currency, "USD");
  assert.equal(item?.amount, 19.99);
  assert.equal(item?.next, null);
  assert.doesNotMatch(JSON.stringify(item), /receipt|no_reply|Jane|1234567890|example\.com/);
  assert.equal(read(mail({ text: "Disney+ subscription. Total 10 EUR billed yearly. Renewal date 2027-02-29." }))[0]?.next, null);
});

test("unknown service repeated payments need a regular interval", () => {
  const invoice = mail({ from: "Joe <billing@mail.myfitness.com.sa>", subject: "Your invoice", text: "Payment received, total AED 400", date: "2026-12-01" });
  assert.deepEqual(read(invoice), []);
  const [item] = read(invoice, { ...invoice, id: "2", date: "2027-01-01" });
  assert.equal(item?.name, "Myfitness");
  assert.equal(item?.amount, 400);
  assert.equal(item?.currency, "AED");
  assert.equal(item?.cycle, "monthly");
  assert.deepEqual(read(invoice, { ...invoice, id: "2", date: "2026-12-23" }), []);
});

test("trials, failed payments and stale receipts aren't called current paid subscriptions", () => {
  const [trial] = read(mail({ subject: "Your free trial", text: "Your trial ends January 15, 2027. Then SAR 35 per month." }));
  assert.equal(trial?.status, "trial");
  assert.equal(trial?.amount, 35);
  assert.equal(trial?.next, null);
  assert.equal(read(mail({ text: "Your subscription payment failed. 49 SAR monthly." }))[0]?.status, "uncertain");
  assert.equal(read(mail({ date: "2025-02-10", text: "Your subscription was renewed annually at 490 SAR." }))[0]?.status, "uncertain");
});

test("one-off purchases, offers, newsletters and instructions to unsubscribe are ignored", () => {
  for (const [subject, text] of [
    ["Netflix Newsletter", "Here's what to watch. Unsubscribe."],
    ["New movies", "Manage your subscription. Unsubscribe."],
    ["Start your free trial!", "Your subscription is just $19.99 monthly."],
    ["Netflix is back", "Start your free trial at just $10 monthly!"],
    ["Netflix payment receipt", "One-time purchase. Total SAR 42"],
    ["Netflix news", "You have unsubscribed from your monthly subscription."],
    ["عرض خاص", "اشترك الآن في Netflix مقابل ٣٥ ريال شهريًا"],
    ["Your order", "Thanks for shopping! Total SAR 200.00"],
    ["Your receipt from Apple", "One-time purchase. Total SAR 42"],
    ["Your receipt from Apple", "Apple Music and iCloud+ monthly subscriptions. Total SAR 42"],
  ]) assert.deepEqual(read(mail({ from: "store@apple.com", subject, text })), []);
});

test("Saudi, Western currencies and billing intervals are recognized without defaulting", () => {
  for (const [text, cycle, amount, currency] of [
    ["SAR 1,234.00 per year", "yearly", 1234, "SAR"],
    ["١٢٫٥٠ ر.س كل ٢٨ يوم", "four", 12.5, "SAR"],
    ["ر.س. ٥٠٫٠٠ كل ٣ أشهر", "quarterly", 50, "SAR"],
    ["٢٤٠ ريال نصف سنوي", "halfyearly", 240, "SAR"],
    ["€19.99 every week", "weekly", 19.99, "EUR"],
    ["Billed USD99.00/year", "yearly", 99, "USD"],
    ["٥٩ ⃁", null, 59, "SAR"],
    ["١٩ ﷼", null, 19, "SAR"],
    ["price changed from $20 to $30", null, null, null],
  ] as const) {
    const row = read(mail({ text: "Your Netflix subscription renewed: " + text }))[0];
    assert.deepEqual([row?.cycle, row?.amount, row?.currency], [cycle, amount, currency], text);
  }
});

test("annual charges are found across years without mixing in an unrelated payment", () => {
  const receipt = (id: string, date: string, amount: string) => mail({
    from: "orders@orbit.example", subject: "Your receipt", id, date, text: "Total paid " + amount,
  });
  const history = [
    receipt("first", "2023-11-22", "SAR 300"),
    receipt("second", "2024-11-22", "SAR 300"),
    receipt("single", "2026-12-31", "SAR 700"),
    receipt("other", "2027-01-01", "USD 300"),
  ];
  const [item] = read(...history);
  assert.equal(item?.cycle, "yearly");
  assert.equal(item?.amount, 300);
  assert.equal(item?.currency, "SAR");
  assert.equal(item?.count, 2);
  assert.equal(item?.lastDate, "2024-11-22");
  assert.equal(item?.status, "uncertain");
  assert.deepEqual(read(...history.slice(1)), []);
});

test("old free trials and ended trial notices do not imply a current trial", () => {
  const trial = mail({ subject: "Your free trial", text: "Then SAR 120 per year", date: "2026-06-04" });
  assert.equal(read(trial)[0]?.status, "uncertain");
  const end = mail({ id: "end", subject: "Your free trial has ended", text: "You will not be charged." });
  assert.equal(read(trial, end)[0]?.status, "cancelled");
  assert.equal(read(mail({ subject: "انتهت تجربتك المجانية", text: "" }))[0]?.status, "cancelled");
});

test("store receipts identify additional apps without allocating a combined total", () => {
  const store = (text: string) => mail({ from: "billing@play.google.com", subject: "Google Play receipt", text });
  assert.equal(read(store("Terms ".repeat(250) + "Super Duolingo monthly subscription. SAR 35"))[0]?.name, "Duolingo");
  assert.equal(read(store("تم تجديد اشتراكك في سناب شات بلس. ١٢ ريال شهريًا"))[0]?.name, "Snapchat+");
  assert.deepEqual(read(store("Dropbox and Apple Music monthly subscriptions. Total SAR 99")), []);
});

test("marketing text, mailing list subscriptions and discount offers do not start a subscription", () => {
  for (const text of [
    "Your monthly email subscription is active. Manage your newsletter here.",
    "Special offer on your membership. We offer subscriptions for just SAR 49 monthly.",
    "اشترك الآن في عضوية شهرية مقابل ٣٥ ريال. خصم ١٠% على اشتراكك.",
    "تم تفعيل اشتراكك في النشرة البريدية الشهرية.",
  ]) assert.deepEqual(read(mail({ subject: "Updates", text })), []);
  assert.equal(read(mail({ text: "Your subscription renewed. Paid SAR 42 monthly. Special offer inside." }))[0]?.amount, 42);
});

test("an older annual plan does not override recent monthly payments", () => {
  const merchant = mail({ from: "billing@service.example", subject: "Payment received", text: "Total SAR 49." });
  const [item] = read(merchant, { ...merchant, id: "2", date: "2026-12-01" },
    { ...merchant, id: "3", date: "2020-02-15", text: "Your annual subscription was renewed. SAR 490." });
  assert.equal(item?.cycle, "monthly");
  assert.equal(item?.amount, 49);
  assert.equal(item?.status, "active");
});

const visible = (messages: EmailMessage[], today = "2027-01-02") =>
  currentEmailSuggestions(messages.map(message => parseEmail(message, today)), today);

test("only current plans reach review, including on a scan of all years", () => {
  const receipt = (date: string, cycle: string) => mail({ date, text: "Your subscription renewed. SAR 49 " + cycle });
  assert.equal(visible([receipt("2026-12-02", "monthly")]).length, 1);
  assert.deepEqual(visible([receipt("2026-12-01", "monthly")]), []);
  assert.equal(visible([receipt("2026-02-01", "yearly")]).length, 1);
  assert.deepEqual(visible([receipt("2026-01-01", "yearly")]), []);
  assert.deepEqual(visible([receipt("2027-01-31", "monthly")], "2027-03-01"), []);
  assert.deepEqual(visible([receipt("2026-11-18", ""), { ...receipt("2020-12-01", "yearly"), id: "old" }]), []);
  const fresh = mail({ text: "Your monthly subscription renewed." });
  const stale = mail({ id: "historic", date: "2025-06-01", text: "Subscription renewed monthly at SAR 99." });
  assert.equal(visible([fresh, stale])[0]?.amount, null);
  assert.deepEqual(visible([mail({ date: undefined })]), []);
  assert.deepEqual(visible([mail({ date: "2027-01-03" })]), []);
  assert.deepEqual(visible([mail({ text: "Your subscription renewed. Next payment 2027-01-01. SAR 49 monthly." })]), []);
  const charge = mail({ subject: "Receipt", text: "Payment received SAR 80" });
  const [recurring] = visible([charge, { ...charge, id: "2", date: "2026-12-01" }]);
  assert.equal(recurring?.cycle, "monthly");
  assert.equal(recurring?.basis, "recurring");
  assert.equal(visible([mail({ text: "Your monthly subscription payment was received. SAR 49" })])[0]?.basis, "charge");
  assert.equal(visible([mail({ text: "Your monthly subscription. Next payment January 18, 2027" })])[0]?.basis, "scheduled");
});

test("cancellation persists through generic reminders, a win-back and a later failed collection", () => {
  const stop = mail({ id: "stop", date: "2026-12-25", subject: "Your subscription was cancelled", text: "If you change your mind, come back anytime." });
  const receipt = mail({ date: "2026-12-18" });
  const reminder = mail({ id: "reminder", text: "Your subscription renewal date is 2027-01-14. Monthly SAR 49." });
  const offer = mail({ id: "offer", subject: "Come back", text: "Restart your subscription. Monthly for SAR 20." });
  const failed = mail({ id: "fail", date: "2026-12-27", text: "Payment failed" });
  assert.deepEqual(visible([receipt, reminder, offer, stop]), []);
  assert.deepEqual(visible([receipt, stop, failed, mail({ id: "generic", text: "Payment received SAR 49." })]), []);
  const restarted = mail({ id: "return", subject: "Your subscription was reactivated", text: "SAR 30 monthly" });
  assert.equal(visible([receipt, stop, restarted])[0]?.amount, 30);
  assert.equal(visible([receipt, stop, mail({ id: "renewal" })])[0]?.status, "active");
});

test("a later stop only hides the affected mailbox, including when delivered on the same day", () => {
  const morning = mail({ receivedAt: 100 });
  const evening = mail({ id: "evening", receivedAt: 200, text: "تم إيقاف التجديد التلقائي لاشتراكك" });
  for (const inbox of [[morning, evening], [evening, morning], [morning, { ...evening, receivedAt: 100 }]]) {
    assert.deepEqual(visible(inbox), []);
    assert.deepEqual(visible([...inbox, mail({ account: "work" })]).map(item => item.accounts), [["work"]]);
    assert.equal(visible([...inbox, mail({ id: "resumed", receivedAt: 300, text: "تم تجديد اشتراكك الشهري" })]).length, 1);
  }
});

test("newer negative evidence overrides paid plans in English and Arabic", () => {
  for (const text of ["Your subscription will not renew", "Auto-renewal is off", "Your payment was refunded",
    "Your payment failed", "Your membership has expired", "تم إلغاء اشتراكك", "لن يتم تجديد اشتراكك", "تعذر تجديد الاشتراك"]) {
    const event = mail({ id: "event", subject: "Account update", date: "2027-01-02", text });
    assert.deepEqual(visible([event, mail()]), [], text);
  }
});

test("trials need current evidence and remain separate from paid subscriptions", () => {
  const trial = (text: string) => mail({ subject: "Your free trial", text });
  assert.deepEqual(visible([trial("Your trial ends January 1, 2027. Then SAR 40 monthly.")]), []);
  assert.deepEqual(visible([trial("Don't forget to start your free trial.")]), []);
  assert.deepEqual(visible([trial("Your trial starts soon.")]), []);
  assert.equal(visible([trial("Your trial ends January 14, 2027. Then SAR 40 monthly.")])[0]?.status, "trial");
});

test("an informational message does not erase a scheduled renewal or reverse a cancellation", () => {
  const notice = mail({ date: "2026-12-19", text: "Your subscription. Next billing date January 16, 2027." });
  const info = mail({ id: "2", text: "Manage your subscription. Your monthly plan details." });
  assert.equal(visible([info, notice])[0]?.next, "2027-01-16");
  const stop = mail({ id: "3", date: "2026-12-23", text: "Your subscription was cancelled." });
  assert.deepEqual(visible([info, stop, notice]), []);
});

const webPlan = (subject: string, text: string, overrides: Partial<EmailMessage> = {}) =>
  mail({ subject, text, from: "OpenAI <noreply@tm.openai.com>", ...overrides });

test("direct consumer receipts and a web activation are recognized without inferring a store price", () => {
  const activated = webPlan("Thank you for subscribing to ChatGPT Plus", "Your subscription will automatically renew. You can cancel anytime. Manage your payment method.");
  const paid = webPlan("Your receipt from Anthropic, PBC #5656-1234", "Claude Pro. Amount paid $20.00", { id: "two", from: "Anthropic <billing@anthropic.com>" });
  const items = visible([activated, paid]);
  assert.deepEqual(items.map(i => [i.name, i.status, i.basis, i.amount, i.currency]), [
    ["ChatGPT", "active", "activation", null, null], ["Claude", "active", "charge", 20, "USD"],
  ]);
  assert.doesNotMatch(JSON.stringify(items), /5656|1234|noreply|@|anytime/);
  assert.equal(visible([webPlan("Your ChatGPT Plus subscription", "Renews on January 21, 2027. You can cancel at any time.")])[0]?.basis, "scheduled");
  assert.deepEqual(visible([webPlan("Your ChatGPT Plus subscription", "Renews on December 31, 2026.")]), []);
});

test("generic provider receipts need explicit review even at recurring prices", () => {
  const paid = webPlan("Your receipt from OpenAI, LLC", "Amount paid $20.00");
  const items = visible([paid, { ...paid, id: "two", date: "2026-12-01" }]);
  assert.deepEqual(items.map(i => [i.name, i.status, i.basis]), [["ChatGPT", "review", "merchant"]]);
  assert.deepEqual(visible([{ ...paid, date: "2026-11-08" }]), []);
  const notice = webPlan("Your ChatGPT Plus subscription", "Manage your payment details before renewal. Cancel anytime.");
  assert.equal(visible([notice])[0]?.status, "review");
  assert.equal(visible([notice])[0]?.basis, "notice");
  assert.deepEqual(visible([webPlan("Your ChatGPT Plus invoice", "Unpaid amount due $20")]), []);
  assert.deepEqual(visible([webPlan("Your receipt from OpenAI", "API credit purchase. Total paid $20.")]), []);
  assert.deepEqual(visible([webPlan("Upgrade to ChatGPT Plus", "Just $20 monthly. Manage your payment.")]), []);
});

test("a new payment restores a plan after a stop, while reminders, credit purchases and declines cannot", () => {
  const stop = webPlan("Your ChatGPT Plus subscription was canceled", "Resubscribe now", {id:"stop",date:"2026-12-20"});
  const paid = webPlan("Your receipt from OpenAI", "ChatGPT Plus. Amount paid $20");
  const reminder = webPlan("Your ChatGPT Plus subscription", "Your next payment will be on January 10, 2027.");
  const ambiguous = webPlan("Your receipt from OpenAI", "Amount paid $20");
  const credits = webPlan("Your receipt from OpenAI", "API credits. Amount paid $20");
  for (const row of [reminder, ambiguous, credits]) assert.deepEqual(visible([row,stop]), []);
  assert.equal(visible([paid,stop])[0]?.status,"active");
  for (const event of ["Your payment failed", "We couldn't process your payment", "Your subscription is scheduled to end", "Your payment could not be processed"]) {
    assert.deepEqual(visible([paid, webPlan(event, "ChatGPT Plus", {id:"end",date:"2027-01-02"})]), [], event);
  }
});

test("reviews never count as active and never overwrite an unrelated account", () => {
  const receipt = webPlan("Your receipt from OpenAI", "Paid $20");
  const inactive = webPlan("Your subscription was canceled", "", {id:"inactive",date:"2027-01-02"});
  const paid = webPlan("Your receipt from OpenAI", "ChatGPT Plus. Paid $20", {account:"second"});
  const items = visible([receipt, inactive, paid]);
  assert.deepEqual(items.map(i=>[i.status,i.accounts]), [["active",["second"]]]);
  const missing = webPlan("Your Netflix subscription invoice", "Monthly membership. Total SAR 49", {from:"billing@netflix.com"});
  assert.equal(visible([missing])[0]?.status,"review");
});

test("web plan notices with no dated charge stay visible outside the paid count", () => {
  const chat = webPlan("Your ChatGPT Plus subscription", "Monthly plan. Next billing date in your payment settings. Cancel any time.");
  const claude = webPlan("Your receipt from Anthropic, PBC", "Claude Pro. Amount paid $20.", { from:"billing@anthropic.com", id:"second" });
  const items = visible([chat, claude]);
  assert.deepEqual(items.map(row=>[row.name, row.status, row.basis]), [
    ["Claude","active","charge"], ["ChatGPT","review","notice"],
  ]);
  assert.equal(items[1]?.next, null);
  assert.equal(items[1]?.amount, null);
  assert.equal(items[1]?.cycle, "monthly");
});

test("other subscriptions support short months, specific activation messages and separate store products", () => {
  const jan = mail({from:"billing@billingtest.example",subject:"Payment received",text:"Total SAR 20",date:"2027-01-31"});
  assert.equal(visible([jan,{...jan,id:"feb",date:"2027-02-28"}], "2027-03-01")[0]?.cycle, "monthly");
  const other = mail({from:"billing@github.com",subject:"Thanks for subscribing to GitHub Copilot",text:"Manage your monthly plan."});
  assert.equal(visible([other])[0]?.name,"GitHub Copilot");
  const store = webPlan("Your receipt from Apple", "ChatGPT Plus and Apple Music. Total SAR 130 monthly.", { from:"receipts@apple.com" });
  assert.deepEqual(visible([store]),[]);
});

test("an Arabic activation or a direct priced recurring commitment has a specific reason", () => {
  const started = webPlan("تم الاشتراك", "لقد اشتركت بنجاح في ChatGPT Plus. يمكنك إلغاء الاشتراك في أي وقت.");
  const automatic = webPlan("خطة ChatGPT Plus", "سيتجدد اشتراكك تلقائيًا بمبلغ ٨٠ ريال كل شهر. يمكنك الإلغاء في أي وقت.");
  assert.equal(visible([started])[0]?.basis, "activation");
  const [plan] = visible([automatic]);
  assert.deepEqual([plan?.status,plan?.basis,plan?.cycle,plan?.amount,plan?.next],["active","automatic","monthly",80,null]);
  const other = webPlan("ChatGPT Plus subscription", "Your plan renews automatically. USD 20 monthly.");
  assert.equal(visible([other])[0]?.basis, "automatic");
  const stop = webPlan("تم إلغاء اشتراكك", "", {id:"ended",date:"2026-12-31"});
  assert.deepEqual(visible([automatic, stop]), []);
  for (const body of [
    "إذا اشتركت في ChatGPT Plus سيتجدد اشتراكك تلقائيًا. ٨٠ ريال شهريًا.",
    "If you subscribe, your plan will renew automatically for $20 monthly.",
    "Your plan renews automatically. Start your free trial today for $20 monthly.",
  ]) {
    const items = visible([webPlan("ChatGPT Plus", body)]);
    assert.equal(items.some(row=>row.status==="active"), false, body);
  }
});

test("separate purchase item lines from footers, upsells and quoted warnings", () => {
  const store = (text:string) => webPlan("Your receipt from Apple",text,{from:"receipts@apple.com"});
  assert.equal(visible([store("ChatGPT Plus. Total paid USD 19.99. You might also like Apple Music.")])[0]?.name, "ChatGPT");
  assert.deepEqual(visible([store("ChatGPT Plus. Apple Music. Total paid USD 25.99.")]), []);
  assert.deepEqual(visible([webPlan("إيصال الطلب", "تم دفع ٤٠ ريال لطلبك. جرب جاهز برايم لمدة شهر.", {from:"receipt@jahez.example"})]), []);
  assert.deepEqual(visible([mail({subject:"Security awareness",text:"A fake invoice may say your subscription was renewed."})]), []);
});
