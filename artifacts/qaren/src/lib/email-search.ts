// Quick discovery is for likely current subscriptions. Broad searches use
// two months. Only slower billing cycles and status changes need older mail.
// Avoid matching the "unsubscribe" footer shared by marketing messages.
const received = "-in:sent -in:drafts -in:spam -in:trash";
const recent = "newer_than:2m " + received;
const extended = "newer_than:13m " + received;
const status = '{"subscription cancelled" "subscription canceled" "membership cancelled" "membership canceled" "cancellation confirmed" "will not renew" "recurring billing is now off" "turned off recurring billing" "will not be billed again" "تم إصدار استرداد" "تم إيقاف الدفع التلقائي" "auto renewal turned off" "auto renewal disabled" "membership ended" "subscription expired" "trial ended" "payment failed" "payment declined" "payment refunded" "refund issued" subject:"إلغاء الاشتراك" "تم إلغاء" "إلغاء اشتراكك" "لن يتجدد" "انتهى اشتراكك" "إيقاف التجديد" "تعذر التجديد" "فشل الدفع" "تم استرداد" paused suspended "تم تعليق اشتراكك" "chargeback confirmed" "payment reversed" "تم عكس عملية الدفع"}';
const longCycles = '{annual annually yearly quarterly "semi annual" "every 3 months" "every 6 months" "12 months" "per year" سنوي سنويا سنوية "نصف سنوي" "ربع سنوي" "كل سنة" "كل ٣ أشهر" "كل ٦ أشهر"}';
const billing = '{subscription membership renewal renewed trial receipt invoice charged billing payment paid recurring اشتراك اشتراكك الاشتراك تجديد دفع فاتورة إيصال عضوية}';
// Unknown merchants often confirm a debit in the body of a message
// with an unrelated subject. Keep payment and recurrence searches separate
// so their overlap can guide ranking even without a useful preview.
const renewals = recent + ' {"your subscription" "membership renewal" "subscription renewed" "subscription has been renewed" "plan renewed" "renewal successful" "subscription activated" "membership confirmed" "thanks for subscribing" "next billing" "auto renew" "recurring payment" "renews on" "billing cycle"}';
const arabicRenewals = recent + ' {"تجديد اشتراكك" "تم التجديد" "اشتراكك" "تاريخ التجديد" "الدفع المتكرر" "خصم دوري" "تجديد الباقة" "تجديد عضويتك" "التجديد التلقائي" "تم تفعيل الاشتراك" "تم تجديد الباقة" "جددنا اشتراكك" "تم التجديد بنجاح" subject:اشتراك subject:عضوية}';
const receipts = recent + ' {subject:invoice subject:receipt subject:"payment received" subject:"payment successful" subject:فاتورة subject:إيصال subject:فاتورتك subject:ايصال "amount paid" "total paid" "invoice paid" "payment received" "payment confirmed" "payment successful" "successfully charged" "we received your payment" "تم خصم" "تم السداد" "تم دفع" "استلمنا دفعتك" "تمت عملية الدفع بنجاح"}';
const signals = [
  renewals,
  arabicRenewals,
  recent + " " + status,
  recent + ' {"your trial" "trial ends" "trial started" "trial expires" "تجربتك المجانية" "فترة التجربة" "الفترة التجريبية" "انتهت التجربة" subject:subscription subject:renewal subject:membership subject:تجديد}',
  receipts,
  extended + " " + longCycles + " " + billing,
  extended + " " + status,
];
// A web receipt may only say "Your receipt from OpenAI, LLC" or
// "Invoice from Anthropic, PBC". Search each company independently so
// general receipts, chat updates, and one company's mail can't crowd it out.
const planEvidence = '{receipt invoice charged renewed subject:subscription subject:renewal subject:اشتراك subject:تجديد "amount paid" "payment received" "payment successful" "your subscription" "subscription confirmed" "next billing" "renews on" "your trial" "trial started" "trial ends" "trial expires" canceled cancelled cancellation "will not renew" "recurring billing is now off" "turned off recurring billing" "will not be billed again" "تم إصدار استرداد" "تم إيقاف الدفع التلقائي" "renewal disabled" expired refunded "payment failed" "payment declined" إيصال ايصال فاتورة فاتورتك "تم خصم" "تم تجديد" اشتراكك "تاريخ التجديد" "تجربتك المجانية" "فترة التجربة" "تم إلغاء" "لن يتجدد" "إيقاف التجديد" "فشل الدفع" "تم استرداد" paused suspended "تم تعليق اشتراكك" "chargeback confirmed" "payment reversed" "تم عكس عملية الدفع"}';
const vendors = [
  { direct: '{from:openai.com from:chatgpt.com from:"OpenAI" subject:OpenAI subject:ChatGPT}', product: '{OpenAI ChatGPT "Chat GPT" "شات جي بي تي" "أوبن أي آي"}' },
  { direct: '{from:anthropic.com from:claude.ai from:claude.com from:"Anthropic" subject:Anthropic subject:Claude}', product: '{Anthropic Claude كلود أنثروبيك}' },
];
const processors = '{from:stripe.com from:apple.com from:itunes.com from:googleplay-noreply from:"Google Play"}';
const planSearches = [
  ...vendors.map(({ direct }) => direct),
  ...vendors.map(({ product }) => processors + " " + product),
].map(source => recent + " " + source + " " + planEvidence + ' -subject:"API credits" -subject:"login code"');
const services = [
  '{from:apple.com from:itunes.com "App Store"}',
  '{from:googleplay-noreply "Google Play" "جوجل بلاي"}',
  '{Netflix نتفليكس نتفلكس}',
  '{Shahid "شاهد VIP" "اشتراك شاهد"}',
  '{Spotify سبوتيفاي}',
  '{YouTube يوتيوب}',
  '{"Google One" "Google AI" "جوجل ون"}',
  '{iCloud "آي كلاود" "Apple Music" "Apple One" "Apple TV" "آبل ميوزك"}',
  '{"Microsoft 365" "Office 365" OneDrive}',
  '{Adobe Canva Dropbox}',
  '{"Amazon Prime" "Prime Video" "أمازون برايم"}',
  '{Disney DisneyPlus ديزني OSN OSNplus STARZPLAY Crunchyroll}',
  '{Anghami أنغامي ثمانية Thmanyah}',
  '{PlayStation Xbox "Game Pass" بلايستيشن}',
  '{Snapchat "X Premium" "LinkedIn Premium" Duolingo "سناب شات بلس"}',
  '{"noon one" "نون ون" "Uber One" "Jahez Prime" "جاهز برايم" "HungerStation Plus"}',
  '{from:stc.com.sa from:mobily.com.sa from:sa.zain.com موبايلي "زين السعودية"}',
  '{from:stripe.com from:paddle.com from:paypal.com from:fastspring.com}',
  '{from:github.com from:figma.com from:notion.so from:zoom.us from:replit.com from:cursor.com}',
];

const periodic = recent + ' {monthly weekly "per month" "every month" "every 4 weeks" "28 days" "premium plan" "pro plan" "monthly plan" "annual plan" "اشتراك شهري" "اشتراك سنوي" شهري أسبوعي "كل شهر" "كل ٢٨ يوم"} ' + billing;
const scheduled = recent + ' {"next billing date" "renewal date" "renews on" "will be charged" "automatic payment" "next charge" "next payment" "next renewal" "payment failed" "الدفعة القادمة" "تاريخ التجديد" "التجديد القادم" "موعد التجديد" "تعذر تجديد"}';

export const gmailSearches: readonly { query: string; snippets: boolean }[] = [
  // Start direct billing searches in the second batch of six requests.
  ...signals.slice(0, 3).map(query => ({ query, snippets: true })),
  ...planSearches.map(query => ({ query, snippets: false })),
  ...signals.slice(3).map(query => ({ query, snippets: true })),
  { query: scheduled, snippets: false },
  { query: periodic, snippets: false },
  ...services.map(service => ({ query: recent + " " + service + " " + billing, snippets: false })),
];

// Snippets are hints for choosing which messages to read, never evidence of
// a subscription. Ignore variable receipt numbers, prices, and calendar dates
// when comparing templates. Keep product names, cancellation and trial wording.
function hint(raw: string) {
  const text = raw.slice(0, 360).normalize("NFKC").toLowerCase()
    .replace(/[أإآ]/g, "ا").replace(/[\u0640\u064b-\u065f\u200b-\u200f]/g, "");
  const template = text.replace(/https?:\/\/\S+|\S+@\S+|&(?:#?\w+);/g, " ")
    .replace(/\b(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun[e]?|jul[y]?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b/g, " ")
    .replace(/يناير|فبراير|مارس|ابريل|مايو|يونيو|يوليو|اغسطس|سبتمبر|اكتوبر|نوفمبر|ديسمبر/g, " ")
    .replace(/[a-z\d_-]*\d[a-z\d_-]*|[^\p{L}]+/gu, " ").trim().slice(0, 100);
  let score = 0;
  const ended = /cancelled|canceled|cancellation confirmed|chargeback|payment reversed|تم عكس|paused|suspended|تم تعليق|will not renew|expired|refund|payment (?:failed|declined)|renewal (?:off|turned off|disabled)|الغاء|لن يتجدد|انتهى اشتراك|ايقاف التجديد|فشل الدفع|تعذر التجديد|استرداد/.test(text);
  if (ended) score += 5;
  if (/next (?:billing|charge|payment)|renewal date|renews on|will be charged|تاريخ التجديد|الدفعة القادمة|التجديد القادم/.test(text)) score += 4;
  if (/subscription|membership|renew|recurring|trial|اشتراك|تجديد|عضوي|تجرب/.test(text)) score += 3;
  const receipt = /receipt|invoice|charged|\bpaid\b|payment (?:received|successful|confirmed)|renewed|ايصال|فاتور|تم خصم|تم تجديد|تم السداد|تم دفع|استلمنا دفعتك|تمت عملية الدفع بنجاح/.test(text);
  const trial = /your trial|trial (?:started|ends|expires)|تجربتك المجانية|فترة التجربة/.test(text);
  if (receipt || /next billing|payment|الدفع/.test(text)) score += 2;
  if (/\b(?:sar|usd|aed)\b|[$€£⃁]|ريال|ر\.س/.test(text)) score++;
  const noise = !ended && /special offer|subscribe now|promo code|newsletter|limited time|start your (?:free )?trial|api credits?|api usage|token usage|credit top[ -]?up|one[ -]time purchase|order shipped|out for delivery|login code|verification code|عرض خاص|اشترك الان|كود خصم|رمز التحقق|شحن الرصيد|شراء لمرة واحدة/.test(text);
  return { template, score, pairable: !ended && score >= 2, ended, receipt, trial, noise };
}

/** Prefer fresh status notices and distinct merchants, then give a second
 * recent receipt a place near the first so the parser can check recurrence.
 * Only IDs leave this function. A matching template is not proof of payment. */
export function rankGmailCandidates(pools: string[][], snippets: Map<string, string>): string[] {
  const recurringIds = new Set<string>();
  for (const [index, ids] of pools.entries()) {
    const query = gmailSearches[index]?.query;
    if (query === renewals || query === arabicRenewals || query === scheduled || query === periodic) {
      for (const id of ids) recurringIds.add(id);
    }
  }
  const hints = new Map<string, ReturnType<typeof hint>>();
  const queues = pools.map((ids, pool) => {
    const query = gmailSearches[pool]?.query ?? "";
    const recentPool = query.startsWith(recent);
    const statusPool = query.endsWith(status);
    const planPool = planSearches.includes(query);
    // Reserve the newest status, two payments (even identical templates)
    // and a trial. The main searches may supply snippets for these IDs.
    const slots = { ended: 1, receipt: 2, trial: 1 };
    const copies = new Map<string, number>();
    const ranked = [...new Set(ids)].map((id, index) => {
      let info = hints.get(id);
      if (!info) {
        info = hint(snippets.get(id) ?? "");
        hints.set(id, info);
      }
      const { template, score, pairable } = info;
      const repeat = template ? copies.get(template) ?? 0 : 0;
      if (template) copies.set(template, repeat + 1);
      // Keep the newest event ahead of a stale or more verbose notice.
      const kind = info.ended ? "ended" : info.receipt ? "receipt" : info.trial ? "trial" : null;
      const reserved = planPool && !info.noise && kind !== null && slots[kind] > 0;
      if (reserved && kind) slots[kind]--;
      const priority = statusPool ? -index : score - Math.log2(index + 1) - Math.min(3, repeat) * 4;
      // Match message IDs, not thread IDs. A receipt and a renewal must be
      // in the same message for this bonus. The parser still checks each one.
      const billingMatch = query === receipts && recurringIds.has(id) && !info.noise && !info.trial;
      return { id, template, pairable, priority, reserved, billingMatch, noise: info.noise };
    });
    ranked.sort((a, b) => Number(b.reserved) - Number(a.reserved) ||
      Number(b.billingMatch) - Number(a.billingMatch) || b.priority - a.priority);
    const weight = planPool ? 4 : statusPool && recentPool ? 5 : query === scheduled ? 4 :
      gmailSearches[pool]?.snippets && snippets.size ? 2 : 1;
    return { ranked, cursor: 0, weight, recentPool };
  });
  // A 13-month status search also returns recent events. Never let those
  // duplicates crowd out unrelated merchants from the two-month queues.
  queues.sort((a, b) => Number(b.recentPool) - Number(a.recentPool));
  const selected = new Set<string>();
  const represented = new Set<string>();
  const repeats = new Set<string>();
  const noiseIds = new Set<string>();
  const pairs = new Map<string, string>();
  let remaining = true;
  while (remaining) {
    remaining = false;
    for (const queue of queues) {
      let taken = 0;
      while (queue.cursor < queue.ranked.length) {
        // Let up to eight distinct payments with recurrence clues through
        // each round. Unmatched receipts can't use the extra slots.
        const { id, template, pairable, reserved, billingMatch, noise } = queue.ranked[queue.cursor]!;
        if (taken >= (billingMatch ? 8 : queue.weight)) break;
        queue.cursor++;
        if (selected.has(id)) continue;
        if (noise) {
          noiseIds.add(id);
          continue;
        }
        if (!reserved && template && represented.has(template)) {
          if (queue.recentPool && pairable && !pairs.has(template)) pairs.set(template, id);
          repeats.add(id);
          continue;
        }
        if (template) represented.add(template);
        selected.add(id);
        taken++;
      }
      if (queue.cursor < queue.ranked.length) remaining = true;
    }
  }
  const ordered = new Set<string>();
  // Spread second receipts among distinct services, reserving the first
  // few reads for the freshest events even on a slow connection.
  let singles = 0;
  const partners: string[] = [];
  for (const id of selected) {
    ordered.add(id);
    const partner = pairs.get(hints.get(id)!.template);
    if (partner) partners.push(partner);
    if (++singles >= 8 && singles % 2 === 0 && partners.length) ordered.add(partners.shift()!);
  }
  for (const id of partners) ordered.add(id);
  for (const id of repeats) ordered.add(id);
  for (const id of noiseIds) ordered.add(id);
  return [...ordered];
}
