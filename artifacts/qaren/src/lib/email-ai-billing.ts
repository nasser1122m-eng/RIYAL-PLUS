import { activationConfirmed, automaticRenewalConfirmed, billingEvents } from "./email-events";

type Evidence = {
  id: "chatgpt" | "claude";
  proof: "receipt" | "subscription" | "scheduled" | "automatic" | "notice" | "status" | "ambiguous" | "unrelated";
};

const gpt = /\bchat ?gpt\b|شات ?جي ?بي ?تي/;
const claude = /\bclaude\b|كلود/;
const gptPlan = /(?:\bchat ?gpt|شات ?جي ?بي ?تي)[ :–-]+(?:(?:plus|pro|go)\b|بلس|برو|جو)/;
const claudePlan = /(?:\bclaude|كلود)[ :–-]+(?:(?:pro|max)\b|برو|ماكس)/;
const nonConsumer = /\b(?:api|prepaid|top[ -]?up|auto[ -]?recharge|credits? (?:purchase|balance|added|pack)|(?:buy|purchase of|purchased|openai|anthropic|usage|extra) credits|developer console|anthropic console|token usage|usage[ -]based|enterprise|business plan|team plan|(?:chat ?gpt|claude) (?:team|business|edu))\b|شحن (?:ال)?رصيد|شراء (?:ال)?ارصده|واجهه برمجه/;
const marketing = /\b(?:upgrade (?:to|now|today)|try (?:it |out )?(?:chat ?gpt|claude)|resubscribe now|subscribe now|limited time|special offer|sign[ -]?in code|login code|verification code|one[ -]time (?:password|code)|password reset|shared (?:a |this )?(?:chat|conversation)|compare plans)\b|رمز (?:التحقق|الدخول)|اشترك الان|عرض خاص|قم بالترقيه/;
const subscription = /\b(?:subscription|subscribed|subscribing|plan|monthly|annual|yearly|per month|per year)\b|اشتراك|شهري|سنوي/;
const receipt = /\breceipt\b|\border confirmation\b|ايصال|تاكيد (?:طلب|الطلب|عمليه الشراء)/;
const invoice = /\binvoice\b|فاتوره/;
const total = /\btotal(?: paid)?\s*[:.-]?\s*(?:[a-z]{3}|[$€£⃁])?\s*\d|الاجمالي\s*[:.-]?\s*\d/;
const pending = /\b(?:payment due|amount due|invoice due|upcoming|unpaid|payment required|will be charged|free trial|trial period)\b|سيتم خصم|تجربه مجانيه|مبلغ مستحق/;
const scheduled = /\b(?:next (?:billing|payment|charge|renewal)(?: date)?|(?:auto[ -]?)?renews (?:on|(?=\d))|renewal date|will (?:automatically )?renew (?:automatically )?on)\b|تاريخ (?:التجديد|الدفع|الفوتره|الخصم)|موعد (?:تجديد|التجديد|الخصم)|الدفعه القادمه|يتجدد (?:اشتراكك )?في|سيتم تجديد اشتراكك في/;
const recurringNotice = /\b(?:your (?:[\w+.-]+ ){0,4}(?:subscription|membership|plan) (?:will |is set to )?(?:automatically |auto[ -]?)?renew(?:s|ing)?(?: automatically)?|(?:subscription|membership|plan) (?:will )?(?:automatically |auto[ -]?)?renew(?:s|ing)? (?:automatically|each|every|monthly|annually))\b|سيتجدد اشتراكك|يتم تجديد اشتراكك تلقائيا/;
const trial = /\b(?:trial(?: period)? (?:has |has been |is |will )?(?:started|activated|active|begun|ends?|expires?)(?: on)?|(?:activated|started) (?:a |your )?(?:free )?trial)\b|(?:بدات|تنتهي|تم تفعيل) (?:فتره )?(?:ال)?تجرب/;

// The merchant on a Stripe receipt can also sell API credits. Keep a bare
// merchant receipt for review, never infer a consumer plan from its price.
export function aiBilling(from: string, subject: string, body: string): Evidence | null {
  const header = from.trim().toLowerCase();
  const domain = header.match(/@([a-z0-9.-]+\.[a-z]{2,})>?$/)?.[1] ?? "";
  const directGpt = /(?:^|\.)(?:openai\.com|chatgpt\.com)$/.test(domain);
  const directClaude = /(?:^|\.)(?:anthropic\.com|claude\.ai|claude\.com)$/.test(domain);
  const stripe = /(?:^|\.)stripe\.(?:com|email)$/.test(domain);
  const store = /(?:^|\.)(?:apple|itunes|google)\.com$/.test(domain);
  const text = subject + ". " + body;
  const merchant = header + " " + text;
  const isGpt = directGpt || gpt.test(merchant) || /\bopen ?ai\b|اوبن اي اي/.test(merchant);
  const isClaude = directClaude || claude.test(merchant) || /\banthropic\b|انثروبيك/.test(merchant);
  if (!isGpt && !isClaude) return null;
  const id = isGpt ? "chatgpt" : "claude";
  const unrelated: Evidence = { id, proof: "unrelated" };
  if ((isGpt && isClaude) || (header && !directGpt && !directClaude && !stripe && !store)) return unrelated;

  const named = (isGpt ? gpt : claude).test(text);
  const tier = (isGpt ? gptPlan : claudePlan).test(text);
  if ((!header && !tier) || nonConsumer.test(text) || (!tier && /\bclaude code\b/.test(text))) return unrelated;
  const event = billingEvents(text);
  const recurring = subscription.test(text);
  const product = tier || (named && (recurring || scheduled.test(text)));
  if (event.cancelled || event.failed) {
    return product || directClaude || directGpt || stripe ? { id, proof: "status" } : unrelated;
  }
  if (marketing.test(subject) || /\b(?:restart|reactivate|resume|renew) your (?:[\w+.-]+ ){0,3}(?:subscription|plan)|\b(?:come back|win you back|resubscribe|we miss you)\b/.test(subject)) return unrelated;
  const direct = directGpt || directClaude;
  const automatic = recurringNotice.test(text) && /\b(?:automatically|auto[ -]?renew|monthly|annually|each month|every month|each year|every year)\b|تلقائيا/.test(text);
  // A direct confirmation may contain cancellation instructions, a future
  // charge or a link to upgrade. A sales invitation still isn't a purchase.
  if (direct && product && !trial.test(text) && !/\b(?:free trial|trial period|unpaid|payment due)\b/.test(text) &&
      (activationConfirmed(text) || event.renewed || event.reactivated)) return { id, proof: "subscription" };
  if (marketing.test(text)) return unrelated;
  const paid = event.paid || receipt.test(subject) || receipt.test(body.slice(0, 400)) || (store && total.test(text));
  // Stripe may show a zero outstanding balance on a settled receipt.
  const awaitingPayment = pending.test(text.replace(/\bamount due\s*:?\s*(?:[a-z]{3}|[$€£⃁])?\s*0(?:[.,]0+)?(?![\d.,]\d|\d)/g, ""));
  if (product && !awaitingPayment && paid) return { id, proof: "receipt" };
  if (trial.test(text) && (named || directClaude || directGpt || stripe)) return { id, proof: "ambiguous" };
  if (product && !awaitingPayment && (event.renewed || event.reactivated || activationConfirmed(text))) {
    return { id, proof: "subscription" };
  }
  if (direct && tier && !awaitingPayment && automaticRenewalConfirmed(text)) {
    return { id, proof: "automatic" };
  }
  // The caller checks the associated date and whether it is still current.
  if (product && scheduled.test(text)) return { id, proof: "scheduled" };
  if (direct && product && automatic && !awaitingPayment) return { id, proof: "scheduled" };
  if (direct && tier && recurring && /\b(?:billing|payment|paid|charged)\b|الدفع|خصم/.test(text) &&
      !/\b(?:unpaid|past due|declined|failed|refund|cancell?ed|expired|payment required|payment issue|reactivate|resubscribe|pricing|offer)\b/.test(text)) return { id, proof: "notice" };
  if ((directGpt || directClaude || stripe || (store && product)) &&
      (paid || invoice.test(subject) || (product && recurring && awaitingPayment))) {
    return { id, proof: "ambiguous" };
  }
  return unrelated;
}
