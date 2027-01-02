// From the repository root: node scripts/evaluate-email-detection.mjs
// Frozen synthetic scenarios, version 1. No mailbox, network or clock input.
// The unit is a subscription in one independent scenario. Evaluate the parser
// and customer-visible filter only, after message retrieval and MIME decoding.
// Keep labels fixed when comparing changes. Once used for tuning, these cases
// are a regression set, not a fresh estimate of accuracy on real mailboxes.
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

const standardDate = "2027-01-15";
const mail = (domain, subject, text, date = "2027-01-10", account = "a") => ({
  from: "billing@" + domain, subject, text, date,
  receivedAt: Date.parse(date + "T12:00:00Z"), account: account + "@example.invalid",
});
const apple = "email.apple.com";
const play = "google.com";
const paid = (domain, product, amount, date, account) =>
  mail(domain, product + " receipt", "We received your payment of " + amount + " for your monthly subscription.", date, account);

// Each row specifies the human assessment, synthetic label, expected product
// (catalogue ID or name) and one or more messages. A hidden case expects zero
// suggestions, including suggestions marked for manual review.
const initialCases = [
  ["paid", "US desktop Plus", "chatgpt", mail("openai.com", "Your receipt from OpenAI", "Payment received. ChatGPT Plus — $20.00. Tax $0.00.")],
  ["paid", "UK direct Claude", "claude", mail("anthropic.com", "Claude Pro invoice", "Amount paid £18.00 for Claude Pro, monthly subscription. Manage billing.")],
  ["paid", "Saudi App Store Plus", "chatgpt", mail(apple, "إيصالك من Apple", "شات جي بي تي بلس، اشتراك شهري. تم خصم ٧٩٫٩٩ ر.س من وسيلة الدفع.")],
  ["paid", "Play Claude renewal", "claude", mail(play, "Google Play order receipt", "Your subscription to Claude Pro has been renewed. Total USD 21.50.")],
  ["paid", "Egypt streaming", "shahid", mail("shahid.example", "تم التجديد بنجاح", "تم تجديد اشتراكك في شاهد VIP الشهري. تم سداد ١٠٩ جنيه مصري.")],
  ["paid", "Dubai music", "anghami", mail("anghami.example", "إيصال أنغامي", "تم الدفع بنجاح. اشتراك أنغامي الشهري ١٩٫٩٩ درهم.")],
  ["paid", "German software", "adobe", mail("adobe.com", "Payment confirmation", "Your payment was successful. Adobe annual subscription €109.00.", "2026-06-03")],
  ["paid", "Kuwait annual storage", "icloud", mail(apple, "إيصال من Apple", "تم خصم ١١٫٩٠٠ KWD مقابل اشتراك iCloud السنوي.", "2026-07-31")],
  ["paid", "Brazil Play music", "spotify", mail(play, "Spotify Premium renewed", "We've renewed your subscription. Your card was charged R$ 26.90.")],
  ["paid", "Unknown merchant pair", "paperlamp", mail("paperlamp.example", "Your receipt", "Total paid: USD 7.50.", "2026-12-08"), mail("paperlamp.example", "Your receipt", "Total paid: USD 7.50.", "2027-01-08")],
  ["paid", "Indian editor", "canva", mail("canva.com", "Canva payment received", "Payment of INR 599 received for your Canva Pro monthly subscription.")],
  ["paid", "Australia office", "microsoft-365", mail("microsoft.com", "Microsoft 365 receipt", "We charged AUD 14.00 for your monthly subscription. You can cancel anytime.")],
  ["paid", "Qatar sport", "osn", mail("osn.example", "تم تجديد اشتراك OSN+", "نجح تجديد الباقة الشهرية. تم خصم QAR ٣٠.")],
  ["paid", "French cloud", "dropbox", mail("dropbox.com", "Invoice paid", "Dropbox Plus subscription. EUR 119.88 per year. Thank you for your payment.", "2026-02-18")],
  ["paid", "Japanese developer", "github copilot", mail("github.com", "Your GitHub receipt", "GitHub Copilot monthly subscription. JPY 1600 paid in full.")],
  ["paid", "Saudi podcast", "thmanyah", mail("thmanyah.example", "فاتورة ثمانية", "تم سداد اشتراك ثمانية السنوي بمبلغ ١٨٠ ريال.", "2026-08-15")],
  ["paid", "Store with unrelated footer", "chatgpt", mail(apple, "Your receipt from Apple", "ChatGPT Plus (Monthly) USD 19.99. Total paid USD 19.99. Learn about iCloud storage and Apple Music.")],
  ["paid", "US grocery membership", "uber one", mail("uber.com", "Uber One renewal", "Your membership has been renewed. Total paid: USD 9.99.")],
  ["scheduled", "Apple renewal without on", "claude", mail(apple, "Your subscription", "Claude Pro. Renews 25 Jan 2027 at USD 21.00.")],
  ["scheduled", "Play scheduled video", "youtube", mail(play, "Subscription update", "YouTube Premium. Your next billing date is January 19, 2027. Total SAR 28.99.")],
  ["scheduled", "Arabic renew tomorrow", "netflix", mail("netflix.com", "تذكير باشتراكك في نتفليكس", "تاريخ التجديد: ١٦ يناير ٢٠٢٧. سيتم خصم ٤٥ ريال.")],
  ["scheduled", "Bahrain annual reminder", "amazon-prime", mail("amazon.example", "Amazon Prime annual membership", "Your membership renews on 30 January 2027. We will debit BHD 15.00.")],
  ["scheduled", "Canadian card update", "spotify", mail("spotify.com", "Spotify Premium billing", "Your subscription renews automatically on 2027-02-01. To cancel, visit your account.")],
  ["scheduled", "Arabic cloud renewal", "google-one", mail(play, "اشتراك Google One", "الدفعة القادمة ٢٨/٠١/٢٠٢٧ بقيمة ٧٫٩٩ ريال شهرياً.")],
  ["scheduled", "Weekly journal", "fieldnotes", mail("fieldnotes.example", "Weekly membership", "Next charge: 17 Jan 2027. Weekly subscription USD 3.50.", "2027-01-13")],
  ["scheduled", "Arabic Play gaming", "xbox", mail(play, "تذكير بتجديد اشتراك Xbox", "سيتجدد اشتراكك في Xbox Game Pass بتاريخ ٢٠٢٧-٠١-٢٦ تلقائياً.")],

  // Merchant-only receipts and invoices without verified settlement are
  // potentially useful, but should never count as likely active by themselves.
  ["review", "Unspecified AI receipt", "chatgpt", mail("openai.com", "Your receipt from OpenAI", "Amount paid USD 20.00. Thank you.")],
  ["review", "Unspecified Anthropic", "claude", mail("anthropic.com", "Receipt from Anthropic", "Total paid $21.00. Download invoice.")],
  ["review", "Invoice awaiting payment", "dropbox", mail("dropbox.com", "Dropbox subscription invoice", "Monthly subscription. Amount due USD 11.99. Pay now.")],
  ["review", "Arabic invoice issued", "shahid", mail("shahid.example", "فاتورة اشتراك شاهد VIP", "صدرت فاتورة الاشتراك الشهري بقيمة ٣٤ ريال. يرجى السداد.")],
  ["review", "Undated renewal notice", "canva", mail("canva.com", "Canva Pro renewal reminder", "Your annual subscription will renew soon for USD 120.00.")],
  ["review", "Arabic imminent charge", "spotify", mail("spotify.com", "تجديد اشتراك سبوتيفاي", "قريباً سيتم خصم ٢٤ ريال لتجديد اشتراكك الشهري.")],
  ["review", "Upcoming Plus notice", "chatgpt", mail("openai.com", "Your ChatGPT Plus subscription", "Your subscription is due for renewal soon. Check your payment method.")],
  ["review", "French platform invoice", "notion", mail("notion.example", "Notion Plus invoice", "Your monthly subscription invoice for EUR 14.00 is ready. Please pay online.")],

  ["trial", "Current app trial", "apple tv+", mail(apple, "Your Apple TV+ free trial has started", "Your trial ends on January 25, 2027. Then USD 9.99 per month.")],
  ["trial", "Arabic free trial", "shahid", mail("shahid.example", "بدأت تجربتك المجانية في شاهد VIP", "تنتهي فترة تجربتك في ٢٠ يناير ٢٠٢٧. ثم يبدأ الاشتراك الشهري.")],
  ["trial", "Editor trial", "adobe", mail("adobe.com", "Adobe free trial activated", "Your trial ends 2027-01-18. Cancel before then to avoid a charge.")],
  ["trial", "App trial with future price", "duolingo", mail(play, "Super Duolingo trial started", "Your free trial ends January 19, 2027. Your next billing date is January 20, 2027. USD 29.99.")],

  ["paid", "Explicit return after stop", "netflix", mail("netflix.com", "Your membership has been cancelled", "Netflix membership cancelled.", "2026-12-24"), mail("netflix.com", "Your Netflix subscription has been renewed", "Payment successful. USD 12.00 per month.")],
  ["paid", "Arabic return after decline", "shahid", mail("shahid.example", "تعذر تجديد اشتراك شاهد VIP", "فشل الدفع.", "2027-01-05"), mail("shahid.example", "تم تجديد اشتراك شاهد VIP", "تم دفع ٣٥ ريال للاشتراك الشهري.")],
  ["paid", "Independent accounts", "spotify", paid("spotify.com", "Spotify", "EUR 10.00", "2027-01-03", "b"), mail("spotify.com", "Spotify membership cancelled", "Your subscription has been cancelled.", "2027-01-11", "a")],
  ["paid", "Trial converted", "youtube", mail(play, "YouTube Premium trial started", "Trial ends January 6, 2027.", "2026-12-30"), paid(play, "YouTube Premium", "USD 13.99", "2027-01-07")],

  ["cancelled", "Arabic stop after payment", null, paid("shahid.example", "Shahid VIP", "SAR 24.00", "2027-01-01"), mail("shahid.example", "تم إلغاء اشتراكك في شاهد VIP", "يمكنك مشاهدة المحتوى حتى نهاية الشهر.")],
  ["cancelled", "Apple stop arrives out of order", null, mail(apple, "Subscription cancelled", "Your ChatGPT Plus subscription will not renew."), paid(apple, "ChatGPT Plus", "USD 20.00", "2027-01-03")],
  ["cancelled", "Play stopped renewal", null, paid(play, "Claude Pro", "USD 20.00", "2027-01-05"), mail(play, "Auto-renewal turned off", "Claude Pro will expire on 5 February 2027.")],
  ["cancelled", "No renewal despite remaining access", null, paid("canva.com", "Canva", "EUR 9.00", "2027-01-04"), mail("canva.com", "Canva plan ending", "You have turned off automatic renewal. Access continues until February 4, 2027.")],
  ["cancelled", "Arabic no next charge", null, paid("netflix.com", "Netflix", "SAR 40", "2027-01-02"), mail("netflix.com", "تأكيد إيقاف العضوية", "لن يتجدد اشتراكك في نتفليكس بعد انتهاء الفترة الحالية.")],
  ["cancelled", "Scheduled then ended", null, mail("spotify.com", "Spotify subscription", "Next billing date: 22 January 2027.", "2027-01-02"), mail("spotify.com", "Cancellation confirmed", "Your Spotify subscription has been cancelled.")],
  ["cancelled", "Cancellation then winback", null, mail("adobe.com", "Adobe plan cancelled", "Your subscription has been cancelled.", "2027-01-03"), mail("adobe.com", "Renew your Adobe subscription", "Come back and save 35% on your annual subscription. Renew now.")],
  ["cancelled", "Cancelled trial", null, mail("dropbox.com", "Dropbox free trial started", "Your trial ends 2027-01-25.", "2027-01-03"), mail("dropbox.com", "Trial cancelled", "Your Dropbox trial has been cancelled. You will not be charged.")],
  ["cancelled", "Stopped then invoice copy", null, mail("anthropic.com", "Claude subscription cancelled", "Your subscription has been cancelled.", "2027-01-07"), mail("anthropic.com", "Copy of your Claude invoice", "Copy of December monthly subscription invoice for USD 20.00.")],
  ["cancelled", "Annual cancelled months later", null, mail("github.com", "GitHub Copilot receipt", "Annual subscription. Amount paid $110.", "2026-06-10"), mail("github.com", "Your GitHub Copilot subscription", "Your subscription is set to expire on June 10, 2027.")],
  ["cancelled", "Saudi automatic renewal disabled", null, paid("anghami.example", "Anghami", "SAR 19.99", "2027-01-03"), mail("anghami.example", "تم إيقاف التجديد التلقائي", "اشتراك أنغامي ينتهي بنهاية هذا الشهر.")],
  ["cancelled", "Downgraded to free", null, paid("dropbox.com", "Dropbox", "USD 12.99", "2027-01-03"), mail("dropbox.com", "Your Dropbox plan has changed", "Your paid subscription has ended. You are now on the free plan.")],

  ["old", "Lapsed monthly within search", null, paid("netflix.com", "Netflix", "SAR 45.00", "2026-12-01")],
  ["old", "Lapsed weekly", null, mail("daybook.example", "Daybook receipt", "Payment received: USD 2.00 for weekly subscription.", "2027-01-05")],
  ["old", "Lapsed quarter", null, mail("canva.com", "Canva receipt", "Quarterly subscription. Total paid AED 120.", "2026-10-01")],
  ["old", "Old annual still in long scan", null, mail("apple.com", "إيصال Apple", "تم خصم ١٢ ريال لاشتراك iCloud السنوي.", "2026-01-04")],
  ["old", "Historic full scan", null, paid("openai.com", "ChatGPT Plus", "USD 20.00", "2023-08-15")],
  ["old", "Arabic stale renewal", null, mail("shahid.example", "تم تجديد اشتراكك في شاهد VIP", "تم خصم ٣٩ ريال للاشتراك الشهري.", "2026-11-28")],
  ["old", "Expired notice from last week", null, mail("spotify.com", "Spotify subscription", "Your monthly subscription renews on January 10, 2027.", "2027-01-05")],
  ["old", "Trial ended yesterday", null, mail("adobe.com", "Adobe free trial started", "Trial ends 14 Jan 2027. Next billing date: January 15, 2027.", "2027-01-07")],
  ["old", "Arabic trial expired", null, mail("shahid.example", "بدأت تجربتك المجانية في شاهد VIP", "تنتهي تجربتك في ١١ يناير ٢٠٢٧.", "2027-01-04")],
  ["old", "Historical pair with fresh newsletter", null, paid("canva.com", "Canva", "USD 9.99", "2026-10-09"), paid("canva.com", "Canva", "USD 9.99", "2026-11-09"), mail("canva.com", "Canva newsletter", "Your monthly design inspiration. Manage email preferences.")],

  ["failed", "Card declined after receipt", null, paid("spotify.com", "Spotify", "USD 10.00", "2026-12-19"), mail("spotify.com", "Spotify payment failed", "We could not charge your card for your subscription.")],
  ["failed", "Arabic failed renewal", null, mail("shahid.example", "تعذر تجديد اشتراكك في شاهد VIP", "فشل الدفع. يرجى تحديث البطاقة لسداد الاشتراك الشهري بقيمة ٣٠ ريال.")],
  ["failed", "Refund after successful payment", null, paid("openai.com", "ChatGPT Plus", "USD 20.00", "2027-01-06"), mail("openai.com", "ChatGPT Plus refund", "Your payment has been refunded in full.")],
  ["failed", "Unpaid App Store bill", null, mail(apple, "There is a billing problem", "Payment was declined. Update your billing information to renew your Claude Pro monthly subscription.")],
  ["failed", "Reversed Play charge", null, paid(play, "YouTube Premium", "SAR 26", "2027-01-08"), mail(play, "YouTube Premium order", "Transaction reversed. Total SAR 26.")],
  ["failed", "Arabic refund", null, paid("netflix.com", "Netflix", "EGP 95", "2027-01-05"), mail("netflix.com", "استرداد المبلغ", "تم رد مبلغ اشتراك نتفليكس بالكامل إلى بطاقتك.")],

  ["irrelevant", "Developer credit refill", null, mail("openai.com", "Your OpenAI receipt", "Amount paid USD 20.00 for prepaid API credits. Automatic top-up enabled.")],
  ["irrelevant", "Metered API charge", null, mail("anthropic.com", "Anthropic invoice paid", "Claude API usage, monthly billing cycle. Total paid USD 31.10.")],
  ["irrelevant", "Arabic prepaid credits", null, mail("openai.com", "إيصال OpenAI", "تم خصم ٧٥ ريال مقابل شراء رصيد واجهة API مقدماً.")],
  ["irrelevant", "Plus promotion", null, mail("openai.com", "Upgrade to ChatGPT Plus", "Subscribe now for USD 20 per month. Cancel anytime.")],
  ["irrelevant", "Free trial promotion", null, mail(play, "Try YouTube Premium", "Start your free trial now. Monthly subscription renews at USD 12.99 after your trial.")],
  ["irrelevant", "Arabic discount ad", null, mail("shahid.example", "عرض خاص على باقة شاهد VIP", "اشترك الآن واحصل على خصم ٥٠٪ على الاشتراك السنوي.")],
  ["irrelevant", "Mailing list", null, mail("spotify.com", "Your email subscription", "Spotify newsletter. Your email subscription is active. Manage email preferences.")],
  ["irrelevant", "Phishing education", null, mail("security.example", "Example receipt scam", "Watch for messages saying your Netflix subscription has been renewed. Never follow unexpected links.")],
  ["irrelevant", "Gift plan purchase", null, mail("spotify.com", "Your Spotify receipt", "Total paid USD 30.00. One-time purchase of a gift subscription for your friend.")],
  ["irrelevant", "Marketplace hardware", null, mail("amazon.example", "Order receipt", "Total paid GBP 72.00 for headphones. Amazon Prime delivery included.")],
  ["irrelevant", "Apple movie", null, mail(apple, "Your receipt from Apple", "Apple TV+ movie rental. Total SAR 13.99.")],
  ["irrelevant", "Arabic food order", null, mail("jahez.example", "إيصال الطلب", "تم دفع ٤٢ ريال لطلب المطعم. جرّب جاهز برايم لمدة شهر.")],
  ["irrelevant", "Bank statement", null, mail("bank.example", "Your monthly statement", "Netflix SAR 39.00. Spotify SAR 23.99. Monthly credit card payment due.")],
  ["irrelevant", "Security code", null, mail("netflix.com", "Netflix verification code", "Enter this code to manage your subscription. It expires in 15 minutes.")],
  ["irrelevant", "Store mixed purchases", null, mail(play, "Google Play receipt", "ChatGPT Plus and Claude Pro gift codes. One-time purchase. Total USD 40.")],
  ["irrelevant", "Arabic offer expiry", null, mail("anghami.example", "ينتهي العرض الليلة", "جدّد اشتراك أنغامي الآن بسعر ١٥ ريال شهرياً. لفترة محدودة.")],
];

// A second bilingual set uses a separate reference date. Labels remain
// fixed after the initial blind evaluation and are now regression cases.
const msg = (date, from, subject, text) => ({
  date, from, subject, text, account: "fixture@example.invalid",
  receivedAt: Date.parse(date + "T08:00:00Z"),
});

// Human labels: paid and scheduled count as likely active. Unconfirmed plans
// and current trials should surface separately. All other cases stay hidden.
// Each scenario is its own inbox, with at most one expected subscription.
const additionalCases = [
  ["paid", "en", "Professional network renewal", "linkedin premium",
    msg("2027-02-27", "receipts@linkedin.com", "Your LinkedIn Premium receipt",
      "Premium Career | Annual subscription | 27 Feb 2027 – 26 Feb 2028. Total paid GBP 210.00. Your organisation can use this receipt for expenses.")],
  ["paid", "ar", "تجديد من رصيد المتجر", "icloud",
    msg("2027-02-14", "no_reply@email.apple.com", "إيصال الشراء من Apple",
      "iCloud+‏ بسعة ٢٠٠ غيغابايت. تم تجديد اشتراكك الشهري باستخدام رصيد حسابك. المبلغ الإجمالي ١٢٫٩٩ ر.س. لإدارة الاشتراكات افتح الإعدادات.")],
  ["paid", "en", "Tax-inclusive workspace plan", "zoom",
    msg("2026-09-05", "billing@zoom.us", "Payment received – Zoom Workplace Pro",
      "Annual subscription for one host. Your card was charged AUD 194.70, including GST. Service period 5 Sep 2026 to 4 Sep 2027. This is a tax invoice.")],
  ["paid", "ar", "تأكيد سداد بعد تبديل البطاقة", "netflix",
    msg("2027-02-20", "info@netflix.com", "حدّث طريقة الدفع", "تعذّر تحصيل رسوم اشتراك نتفليكس من بطاقتك المنتهية بالرقم ٠٠١١."),
    msg("2027-02-22", "info@netflix.com", "تأكيد الدفع لعضوية نتفليكس", "تم خصم ٤٩ درهم بنجاح من بطاقتك الجديدة. اشتراكك الشهري ساري المفعول. تفاصيل الفوترة في صفحة الحساب.")],
  ["paid", "en", "Order with cancellation instructions", "claude",
    msg("2027-03-01", "googleplay-noreply@google.com", "Google Play order receipt",
      "Claude Max — monthly subscription. Payment successful. USD 100.00. Order GPA.1010-2020. You can cancel your subscription in Google Play before the next billing period.")],
  ["paid", "ar", "دورة سنوية لمنصة تعليمية", "duolingo",
    msg("2026-08-10", "googleplay-noreply@google.com", "إيصال اشتراك Super Duolingo",
      "تم الدفع من خلال Google Play. نوع الخطة: اشتراك سنوي. المبلغ المدفوع ١٧٩٫٩٩ ريال سعودي. لعرض تفاصيل طلبك انتقل إلى سجلّ الطلبات.")],
  ["scheduled", "ar", "موعد الخصم بعد تغيير السعر", "spotify",
    msg("2027-03-02", "no-reply@spotify.com", "تغيير سعر اشتراكك في سبوتيفاي",
      "تستمر خطتك الحالية دون انقطاع. تاريخ التجديد القادم ١٢ مارس ٢٠٢٧. سيتم خصم ٢٢ ريال في ذلك اليوم، ويُطبّق السعر الجديد على الدفعة التالية.")],
  ["scheduled", "en", "Meeting plan at month end", "zoom",
    msg("2027-02-28", "billing@zoom.us", "Your Zoom Pro annual renewal",
      "This is a courtesy reminder. Your annual subscription renews on March 28, 2027 at CAD 170. No action is required if your card is up to date.")],
  ["scheduled", "ar", "بطاقة جديدة محفوظة مع موعد مؤكد", "shahid",
    msg("2027-03-01", "vip@shahid.example", "تحديث طريقة دفع اشتراك شاهد VIP",
      "حفظنا بطاقتك الجديدة. الدفعة القادمة: ٢٠٢٧-٠٣-١٠. قيمة اشتراكك الشهري ٣٫٥٠٠ دينار بحريني. لن نخصم شيئاً اليوم.")],
  ["review", "en", "Unsettled business renewal", "adobe",
    msg("2027-02-28", "accounts@adobe.com", "Invoice for your Adobe Creative Cloud subscription",
      "Annual plan. Outstanding balance EUR 299.00. Please send your payment by bank transfer. We will confirm renewal once the funds arrive.")],
  ["review", "ar", "إشعار غير مؤرّخ من المنصة", "youtube",
    msg("2027-03-02", "account@youtube.com", "اقترب موعد تجديد اشتراكك في YouTube Premium",
      "راجع وسيلة الدفع الخاصة باشتراكك العائلي قبل موعد التجديد. قيمة الاشتراك الشهري ٣٩٫٩٩ ريال. لمعرفة تاريخ الخصم، افتح صفحة العضوية.")],
  ["review", "en", "Vendor receipt without line items", "chatgpt",
    msg("2027-02-25", "receipts@openai.com", "OpenAI payment confirmation",
      "Thank you for your payment. Total paid: USD 23.00 including local tax. See your billing portal for the itemised receipt.")],
  ["trial", "ar", "تجربة قبل أول فاتورة", "canva",
    msg("2027-02-26", "accounts@canva.com", "بدأت تجربتك المجانية في Canva Pro",
      "تنتهي فترة تجربتك في ١٢ مارس ٢٠٢٧. لن تدفع أي رسوم اليوم. بعد ذلك تبلغ قيمة اشتراكك الشهري ٣٥ ريال.")],

  ["cancelled", "en", "Annual service ends at term", null,
    msg("2026-11-01", "orders@microsoft.com", "Microsoft 365 receipt", "Your annual subscription has been renewed. Total paid USD 99.00."),
    msg("2027-02-20", "account@microsoft.com", "Recurring billing is now off",
      "You turned off recurring billing for Microsoft 365. You can still use the apps until 1 November 2027. Your card will not be billed again.")],
  ["cancelled", "ar", "إلغاء من التطبيق بعد شراء من المتجر", null,
    msg("2027-02-18", "googleplay-noreply@google.com", "إيصال اشتراك أنغامي", "تم تجديد اشتراك أنغامي الشهري. تم خصم ١٨ ريال."),
    msg("2027-03-02", "account@anghami.example", "تم إلغاء اشتراك أنغامي", "ستظل مزايا الخطة متاحة إلى ١٨ مارس ٢٠٢٧، ثم يعود حسابك إلى الخطة المجانية.")],
  ["cancelled", "en", "Return offer after opt-out", null,
    msg("2027-02-21", "orders@openai.com", "Receipt from OpenAI", "ChatGPT Plus monthly subscription. Total paid USD 20."),
    msg("2027-02-23", "accounts@openai.com", "Cancellation confirmation", "Your ChatGPT Plus subscription has been cancelled."),
    msg("2027-03-02", "news@openai.com", "Ready to restart ChatGPT Plus?", "Restore your subscription for USD 20 a month. Choose a plan to start again.")],
  ["old", "ar", "فاتورة العام السابق", null,
    msg("2026-02-20", "billing@canva.com", "إيصال Canva Pro", "تم تجديد اشتراكك السنوي بقيمة ٣١٠ ريال. تم خصم المبلغ من بطاقتك.")],
  ["old", "en", "Expired short pass with login alert", null,
    msg("2027-02-15", "team@puzzleclub.example", "PuzzleClub membership receipt", "Your weekly subscription has been renewed. Payment received: USD 2."),
    msg("2027-03-02", "team@puzzleclub.example", "New login", "A new device opened your PuzzleClub membership settings. No changes were made.")],
  ["old", "ar", "تجربة منتهية بلا تحويل", null,
    msg("2027-02-21", "updates@adobe.com", "بدأت تجربتك المجانية في Adobe", "تنتهي تجربتك في ٢٨ فبراير ٢٠٢٧. يمكنك اختيار اشتراك شهري بعد ذلك.")],
  ["failed", "en", "Failed renewal with retry date", null,
    msg("2027-03-01", "billing@dropbox.com", "Dropbox Plus renewal failed",
      "We could not process your payment for your monthly subscription. We will retry on March 5, 2027. Please update your payment method.")],
  ["failed", "ar", "استرداد عملية الشراء من المتجر", null,
    msg("2027-02-28", "no_reply@email.apple.com", "إيصال Apple", "تم خصم ٢٩ ريال لاشتراك YouTube Premium الشهري."),
    msg("2027-03-02", "no_reply@email.apple.com", "تم إصدار استرداد", "تم استرداد قيمة اشتراك YouTube Premium بالكامل إلى طريقة الدفع الأصلية.")],
  ["irrelevant", "en", "One-off cloud export", null,
    msg("2027-03-01", "orders@printbox.example", "Receipt for your album", "Photo book printed from your iCloud photos. Total paid USD 39.00. This order does not include a subscription.")],
  ["irrelevant", "ar", "درس في إدارة الاشتراكات", null,
    msg("2027-02-27", "lessons@academy.example", "كيف تراجع رسومك المتكررة؟",
      "مثال توضيحي: إذا وصلك «تم تجديد اشتراك شاهد VIP الشهري وتم خصم ٣٩ ريال» فتأكد من صحة المرسل قبل فتح الروابط.")],
  ["irrelevant", "en", "Developer automatic deposit", null,
    msg("2027-03-02", "billing@anthropic.com", "Anthropic payment received",
      "Your Claude API credit balance fell below the selected threshold. Auto-reload complete. Amount paid: USD 25. This balance is for developer console use.")],
  ["irrelevant", "ar", "إيصال متجر مع إعلان توصيل", null,
    msg("2027-03-02", "orders@noon.example", "فاتورة طلبك من نون",
      "تم خصم ٦٢ ريال مقابل مستلزمات منزلية. وفّر في طلبك القادم مع اشتراك نون ون الشهري مقابل ١٥ ريال. اشترك الآن.")],
  ["irrelevant", "en", "Renewal settings help", null,
    msg("2027-02-28", "help@spotify.com", "How to check when Spotify Premium renews",
      "Open your account to check the next billing date for your subscription. If you are on the free plan you will not see a date. This is an automated support reply.")],
];


const cases = [
  ...initialCases.map(row => [standardDate, ...row]),
  ...additionalCases.map(([kind, , ...row]) => ["2027-03-03", kind, ...row]),
];

// Use the workspace's existing TypeScript bundler without writing build files.
const require = createRequire(new URL("../artifacts/api-server/package.json", import.meta.url));
const { build } = require("esbuild");
const entry = fileURLToPath(new URL("../artifacts/qaren/src/lib/email-subscriptions.ts", import.meta.url));
const bundle = await build({ entryPoints: [entry], bundle: true, platform: "node", format: "esm", write: false });
const { parseEmail, currentEmailSuggestions } = await import("data:text/javascript;base64," +
  Buffer.from(bundle.outputFiles[0].contents).toString("base64"));

const classes = { paid: "active", scheduled: "active", review: "review", trial: "trial",
  cancelled: null, old: null, failed: null, irrelevant: null };
const totals = Object.fromEntries(Object.keys(classes).map(k => [k, { count: 0, exact: 0, shown: 0, active: 0 }]));
const counts = Object.fromEntries(["active", "review", "trial", "surfaced"].map(k =>
  [k, { expected: 0, returned: 0, correct: 0 }]));
const failures = [];
const labels = new Set();
let activeFound = 0, hidden = 0, leaks = 0;
for (const [today, kind, label, expected, ...messages] of cases) {
  assert.ok(Object.hasOwn(classes, kind) && messages.length && !labels.has(label), label);
  labels.add(label);
  const status = classes[kind];
  assert.equal(Boolean(expected), Boolean(status), label);
  const rows = messages.map((m, i) => parseEmail({ ...m, id: String(i) }, today));
  const result = currentEmailSuggestions(rows, today);
  const matches = item => (item.serviceId ?? item.name).toLowerCase() === expected &&
    (label !== "Independent accounts" || item.accounts.join() === "b@example.invalid");
  const correct = status ? result.length === 1 && matches(result[0]) && result[0].status === status : !result.length;
  if (!correct) failures.push(label);
  const row = totals[kind];
  row.count++;
  row.exact += Number(correct);
  row.shown += Number(result.length > 0);
  row.active += Number(result.some(item => item.status === "active"));
  if (!status) { hidden++; leaks += Number(result.length > 0); }
  if (status === "active" && result.some(matches)) activeFound++;
  for (const [key, counter] of Object.entries(counts)) {
    const wanted = key === "surfaced" ? Boolean(status) : key === status;
    const found = key === "surfaced" ? result : result.filter(item => item.status === key);
    counter.expected += Number(wanted);
    counter.returned += found.length;
    counter.correct += Number(wanted && found.some(matches));
  }
}
const rate = (n, d) => (d ? (100 * n / d).toFixed(1) + "%" : "n/a") + " (" + n + "/" + d + ")";
console.log("Synthetic v1 | parser + current filter | " + cases.length + " scenarios");
for (const [key, count] of Object.entries(counts)) {
  const title = key === "active" ? "Likely active (paid or scheduled)" : key === "surfaced" ? "All visible statuses" : key;
  console.log(title + " | precision " + rate(count.correct, count.returned) + " | recall " + rate(count.correct, count.expected));
}
console.log("Paid or scheduled surfaced in any status | " + rate(activeFound, counts.active.expected));
console.log("Hidden cases shown by mistake | " + rate(leaks, hidden));
console.log("Exact scenario match | " + rate(cases.length - failures.length, cases.length));
console.table(totals);
if (failures.length) console.log("Mismatches (synthetic labels only)");
for (const label of failures) console.log("- " + label);
if (failures.length) process.exitCode = 1;
