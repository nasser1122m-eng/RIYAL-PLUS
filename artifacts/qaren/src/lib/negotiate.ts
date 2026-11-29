import { alternativesOf, amountOf, monthlyOf, yearlyOf, type Commitment, type Every } from "./commitments";
import { BILL_TYPES, MOBILE_BRANDS, MOBILE_PLANS, READ_ON, READ_ON_3, altRows, money, type MobilePlan } from "./subs-catalog";

/**
 * «فاوض» (29 Nov 2026, the owner: «develop a way to negotiate for the customer if negotiation is available»).
 *
 * Where a price can be talked down, the page prepares the talk for him: what he can lean on (a published price,
 * with its link and the day it was read), the messages to send in order, and a place to write down what came of it.
 * He sends them himself, from the company's own app or its customer care. The rules of «التزاماتي» hold here too:
 *  - we speak to no company in his place, and ask for no password, account number or ID to do so. (Speaking for him
 *    would need his written authorisation and his identity with the company: a decision of the owner's, and one to
 *    put before a specialist first.)
 *  - no figure is ours: a lever is a price the company published, or what he told us he pays;
 *  - insurance and instalments are followed and nothing is suggested for them, so they are never offered here;
 *  - a subscription with one public price for everyone (Netflix, iCloud…) has nothing to negotiate, and is not
 *    offered either: its cheaper plans are under «شوف الأرخص».
 *
 * Pure: no page, no storage. The sheet (components/rp/commit-talk.tsx) shows what this returns.
 */
export type TalkKind = "mobile" | "card" | "gym" | "rent" | "internet";

export interface TalkLever {
  textAr: string;
  /** The page the figure was read from, and the day it was read. */
  source?: string;
  readOn?: string;
}

export interface TalkMessage {
  id: "open" | "push" | "close";
  /** When to send it, in a few words. */
  whenAr: string;
  textAr: string;
}

export interface TalkPlan {
  kind: TalkKind;
  /** Who he speaks to, as the messages' way in is worded: «stc», «بنك البطاقة», «المؤجر». */
  whoAr: string;
  /** Where to send it. */
  whereAr: string;
  levers: TalkLever[];
  /** The amount to ask for each time he pays, when a published price gives one; null when he asks without a figure. */
  target: number | null;
  /** What he would keep in a year at the target; null without one. */
  yearly: number | null;
  messages: TalkMessage[];
  /** The phone's own question: how much internet he needs, when his plan is not one we know. */
  askNeed: boolean;
}

/** Never offered: the brief's rule for insurance and instalments, by the words such a commitment is named with. */
const NEVER = /تأمين|تامين|insurance|قسط|اقساط|أقساط|تقسيط|installment|instalment|تمويل|قرض|loan|tabby|tamara|تابي|تمارا/i;
const INTERNET = /[اإ]نترنت|internet|fib(?:er|re)|فايبر|[اأ]لياف|broadband|\b5g\b|بيتي/i;
/** A phone company by its name on a commitment he typed or his statement found; a wallet or a bank of the same name is not one. */
const NOT_A_LINE = /\b(?:pay|bank|tv|play)\b|(?:^|\s)باي(?:\s|$)|بنك/i;
/**
 * A phone company by its name on a commitment he typed or his statement found. The name has to BE the company
 * («STC», «زين», «Virgin Mobile», «فاتورة موبايلي»), not merely hold its letters: «زين» and «سلام» are everyday
 * words, and a shop or a person named with one of them is no phone line.
 */
const OPERATORS: Record<string, string[]> = {
  stc: ["stc", "اس تي سي", "الاتصالات"],
  mobily: ["mobily", "موبايلي"],
  zain: ["zain", "زين"],
  virgin: ["virgin", "فيرجن"],
  salam: ["salam", "سلام"],
};
/** Words around the company's name that say nothing against it being the company. */
const FILLER = new Set(["bill", "bills", "payment", "sadad", "postpaid", "prepaid", "mobile", "telecom", "ksa", "sa", "saudi", "arabia", "company", "co", "فاتورة", "فاتوره", "باقة", "باقه", "مفوتر", "جوال", "الجوال", "جوالي", "موبايل", "شريحة", "شريحه", "سداد", "السعودية", "السعوديه", "شركة", "شركه"]);
const PHONE_WORDS = /جوال|موبايل|mobile|شريح[هة]|مفوتر|postpaid/i;
const namedOperator = (name: string): string | null => {
  const bare = name
    .toLowerCase()
    .split(/[\s\-–_/|:،,.()+#*]+/)
    .filter((w) => w && !/^\d+$/.test(w) && !FILLER.has(w))
    .join(" ");
  return Object.keys(OPERATORS).find((id) => OPERATORS[id]!.includes(bare)) ?? null;
};

/** The phone company a commitment belongs to: by its plan when it is one we know, else by its name; null when it is no phone line. */
export function operatorOf(c: Pick<Commitment, "ref" | "name">): string | null {
  if (c.ref?.type === "mobile") return MOBILE_PLANS.find((p) => p.id === (c.ref as { plan: string }).plan)?.brand ?? null;
  if (c.ref) return null;
  if (NOT_A_LINE.test(c.name) || INTERNET.test(c.name)) return null;
  return namedOperator(c.name);
}

/** What kind of talk a commitment allows, or null when there is nothing to negotiate (or we never suggest for it). */
export function talkKind(c: Pick<Commitment, "ref" | "name" | "status">): TalkKind | null {
  if (c.status !== "active" || NEVER.test(c.name)) return null;
  if (c.ref?.type === "card") return "card";
  if (c.ref?.type === "mobile") return "mobile";
  if (c.ref?.type === "bill") return c.ref.bill === "gym" ? "gym" : c.ref.bill === "rent" ? "rent" : null;
  if (c.ref) return null;
  if (INTERNET.test(c.name)) return "internet";
  if (operatorOf(c) || (PHONE_WORDS.test(c.name) && !NOT_A_LINE.test(c.name))) return "mobile";
  return null;
}

/** How often he pays, as a message says it: «225 ريال بالشهر». */
const PER_AR: Record<Every, string> = { week: "بالأسبوع", four: "كل 28 يوم", month: "بالشهر", quarter: "كل 3 أشهر", half: "كل 6 أشهر", year: "بالسنة" };
const brandAr = (id: string | null): string | null => (id ? (MOBILE_BRANDS.find((b) => b.id === id)?.nameAr ?? null) : null);
const brandRead = (id: string): string => MOBILE_BRANDS.find((b) => b.id === id)?.readOn ?? READ_ON;
const planLine = (p: MobilePlan): string => `${p.dataGb == null ? "إنترنت بلا حدود" : `${p.dataGb} جيجا`}، ${p.minutesAr}`;

/** The cheapest published plan of another company that covers a need for less than he pays a month; null when none does. */
export function cheapestElsewhere(needGb: number | null, under: number, notBrand: string | null): MobilePlan | null {
  const covers = (p: MobilePlan) => (needGb == null ? p.dataGb == null : p.dataGb == null || p.dataGb >= needGb);
  return MOBILE_PLANS.filter((p) => p.brand !== notBrand && covers(p) && p.price < under - 0.5).sort((a, b) => a.price - b.price)[0] ?? null;
}

const HELLO = "السلام عليكم،";
const CLOSE_AR = (what: string) => `تمام، موافق. أرجو تأكيد ${what} برسالة أو كتابياً، ومتى يبدأ ولأي مدة.`;

/**
 * The talk for one commitment: its levers, the amount to ask for, and the messages in order. Null when there is
 * nothing to negotiate. `all` and `today` are for the published alternatives; `cardName` is his card's name as the
 * page shows it.
 */
export function talkOf(c: Commitment, all: Commitment[], today: string): TalkPlan | null {
  const kind = talkKind(c);
  if (!kind) return null;
  const pays = amountOf(c);
  const paysAr = `${money(pays)} ريال ${PER_AR[c.every]}`;
  const levers: TalkLever[] = [];
  let target: number | null = null;

  if (kind === "mobile") {
    const brandId = operatorOf(c);
    const who = brandAr(brandId) ?? "شركة جوالك";
    const own = c.ref?.type === "mobile" ? (MOBILE_PLANS.find((p) => p.id === (c.ref as { plan: string }).plan) ?? null) : null;
    const monthly = monthlyOf(c);
    // 1. His own plan, published for less than he pays.
    const sameForLess = !!own && c.every === "month" && pays > own.price + 0.5;
    if (own && sameForLess) {
      levers.push({ textAr: `باقتك نفسها (${own.name}) منشورة الحين بـ${money(own.price)} ريال بالشهر، وأنت تدفع ${money(pays)}.`, source: own.source ?? MOBILE_BRANDS.find((b) => b.id === own.brand)?.source, readOn: brandRead(own.brand) });
      target = own.price;
    }
    // 2. Another company's published plan that covers what he needs for less.
    const need = c.needGb === undefined ? (own ? own.dataGb : undefined) : c.needGb;
    const other = need === undefined ? null : cheapestElsewhere(need, monthly, brandId);
    if (other) {
      levers.push({ textAr: `${brandAr(other.brand)} ${other.name}: ${money(other.price)} ريال بالشهر (${planLine(other)}).`, source: other.source ?? MOBILE_BRANDS.find((b) => b.id === other.brand)?.source, readOn: brandRead(other.brand) });
      if (target == null) target = other.price;
    }
    const otherAr = other ? `${brandAr(other.brand)} تعرض ${other.name} بـ${money(other.price)} ريال بالشهر` : null;
    const ownAr = own && sameForLess ? `الباقة نفسها منشورة عندكم الحين بـ${money(own.price)} ريال` : null;
    const fact = [ownAr, otherAr].filter(Boolean).join("، و");
    const ask = target != null ? `هل تقدرون تعطوني ${money(target)} ريال أو عرض قريب منه؟` : "هل عندكم عرض أو خصم لعميل قديم يبغى يبقى معكم؟";
    return {
      kind,
      whoAr: who,
      whereAr: `من محادثة تطبيق ${who}، أو باتصال على خدمة العملاء.`,
      levers,
      target,
      // The published prices are by the month; what he pays is put on the same footing, however often he pays it.
      yearly: target != null ? Math.max(0, yearlyOf(c) - target * 12) : null,
      askNeed: !own,
      messages: [
        { id: "open", whenAr: "ابدأ بها", textAr: `${HELLO} أنا عميل عندكم${own ? ` على باقة ${own.name}` : ""} وأدفع ${paysAr}.${fact ? ` ${fact}.` : ""} أبغى أبقى معكم. ${ask}` },
        { id: "push", whenAr: "لو ما عطوك عرض", textAr: `شكراً لكم. قبل ما أقرر أنقل رقمي لشركة ثانية، أطلب تحويلي للقسم المختص بعروض بقاء العملاء، أو مراجعة السعر مرة ثانية.${otherAr ? ` ${otherAr}.` : ""}` },
        { id: "close", whenAr: "لو وافقوا", textAr: CLOSE_AR("السعر الجديد") },
      ],
    };
  }

  if (kind === "card") {
    const named = c.name.replace(/^رسوم\s+/, "");
    const card = named.startsWith("بطاقة") ? named : `بطاقة ${named}`;
    return {
      kind,
      whoAr: "بنك البطاقة",
      whereAr: "من محادثة تطبيق البنك، أو باتصال على هاتف البطاقات.",
      levers: [{ textAr: `رسوم البطاقة ${paysAr}. اسأل البنك عن الإعفاء منها، أو عن بطاقة عنده بدون رسوم سنوية.` }],
      target: null,
      yearly: null,
      askNeed: false,
      messages: [
        { id: "open", whenAr: "ابدأ بها", textAr: `${HELLO} عندي ${card} ورسومها ${paysAr}. أستخدمها وأبغى أكمل معكم. هل تقدرون تعفوني من الرسوم هالسنة، أو تحولوني لبطاقة بدون رسوم سنوية؟` },
        { id: "push", whenAr: "لو ما عطوك عرض", textAr: "شكراً لكم. لو ما فيه إعفاء، أفكر ألغي البطاقة قبل ما تتجدد رسومها. هل فيه تخفيض للرسوم أو عرض لبقاء العميل؟" },
        { id: "close", whenAr: "لو وافقوا", textAr: CLOSE_AR("الإعفاء أو التخفيض") },
      ],
    };
  }

  if (kind === "gym") {
    // The cheapest published gym by its regular price. A seasonal offer's price is left out of what he quotes to
    // his own gym: it may have ended by the day he sends the message.
    const row =
      altRows("gym", 0, today)
        .map((r) => ({ ...r, regular: r.plan.per === "month" ? r.plan.price * 12 : r.plan.price }))
        .filter((r) => r.plan.per !== "visit" && r.regular < yearlyOf(c) - 1)
        .sort((a, b) => a.regular - b.regular)[0] ?? null;
    const rowAr = row ? `${row.plan.from ? "من " : ""}${money(row.plan.price)} ريال ${row.plan.per === "month" ? "بالشهر" : "بالسنة"}` : "";
    if (row) levers.push({ textAr: `${row.alt.nameAr} (${row.plan.nameAr}): ${rowAr}.`, source: row.alt.source, readOn: row.alt.readOn ?? READ_ON_3 });
    const fact = row ? ` شفت ${row.alt.nameAr} بـ${rowAr.replace(/^من /, "")}.` : "";
    return {
      kind,
      whoAr: "النادي",
      whereAr: "عند استقبال النادي أو من تطبيقه، وأفضل وقت قبل التجديد بأيام.",
      levers,
      target: null,
      yearly: null,
      askNeed: false,
      messages: [
        { id: "open", whenAr: "ابدأ بها", textAr: `${HELLO} أنا مشترك عندكم وأدفع ${paysAr}، واشتراكي قرّب يتجدد.${fact} أبغى أكمل معكم. هل فيه سعر تجديد أفضل، أو عرض على الاشتراك السنوي؟` },
        { id: "push", whenAr: "لو ما عطوك عرض", textAr: "شكراً لكم. لو السعر ما يتغير بوقف التجديد وأقارن مع نادٍ ثاني. هل تقدرون تراجعون السعر مع المدير، أو تضيفون أشهر مجانية على الاشتراك؟" },
        { id: "close", whenAr: "لو وافقوا", textAr: CLOSE_AR("السعر الجديد") },
      ],
    };
  }

  if (kind === "rent") {
    const fixes = BILL_TYPES.find((b) => b.id === "rent")?.fixes ?? [];
    for (const f of fixes) levers.push({ textAr: `${f.titleAr}: ${f.lineAr}`, source: f.link?.url ?? f.source.url, readOn: READ_ON_3 });
    const open = fixes.find((f) => f.copyAr)?.copyAr ?? `${HELLO} عقد الإيجار قرّب ينتهي وأبغى أجدّد. أطلب تثبيت القيمة الحالية أو مراجعتها. وش رأيكم؟`;
    return {
      kind,
      whoAr: "المؤجر",
      whereAr: "برسالة للمؤجر أو مكتب العقار، قبل نهاية العقد بوقت كافٍ.",
      levers,
      target: null,
      yearly: null,
      askNeed: false,
      messages: [
        { id: "open", whenAr: "ابدأ بها", textAr: open },
        { id: "push", whenAr: "لو طلب زيادة", textAr: `شكراً لك. أدفع الحين ${paysAr} وملتزم بالسداد في وقته. حسب مؤشرات الإيجار المنشورة لمنطقتنا، أطلب نبقى على القيمة الحالية، أو نتفق على مدة أطول بنفس السعر.` },
        { id: "close", whenAr: "لو وافق", textAr: "تمام، موافق. نوثّق القيمة والمدة في عقد إيجار الإلكتروني." },
      ],
    };
  }

  // Home internet: no company's price is read for it yet, so he asks without a figure.
  const who = "شركة الإنترنت";
  return {
    kind,
    whoAr: who,
    whereAr: `من محادثة تطبيق ${who}، أو باتصال على خدمة العملاء.`,
    levers,
    target: null,
    yearly: null,
    askNeed: false,
    messages: [
      { id: "open", whenAr: "ابدأ بها", textAr: `${HELLO} أنا عميل عندكم في إنترنت البيت وأدفع ${paysAr}. أبغى أبقى معكم. هل عندكم سعر أقل لنفس السرعة، أو عرض تجديد لعميل قديم؟` },
      { id: "push", whenAr: "لو ما عطوك عرض", textAr: "شكراً لكم. قبل ما أقارن مع شركة ثانية، أطلب تحويلي للقسم المختص بعروض بقاء العملاء، أو مراجعة السعر مرة ثانية." },
      { id: "close", whenAr: "لو وافقوا", textAr: CLOSE_AR("السعر الجديد") },
    ],
  };
}

/** Whether a commitment has a cheaper published alternative, for the row that offers both «شوف الأرخص» and «فاوض». */
export const hasCheaper = (c: Commitment, all: Commitment[], today: string): boolean => alternativesOf(c, all, today).some((a) => a.yearly != null && a.yearly >= 1);

/**
 * What the commitment becomes when the talk worked: the new amount he typed, and what that keeps a year added to what
 * he saved here. A new amount that is not lower changes nothing.
 */
export function agreed(c: Commitment, newAmount: number): Commitment {
  const before = amountOf(c);
  if (!(newAmount > 0) || newAmount >= before) return c;
  const kept = yearlyOf(c) - yearlyOf({ ...c, amount: newAmount, variable: false, history: [] });
  return { ...c, amount: Math.round(newAmount * 100) / 100, variable: false, history: [], switched: Math.round((c.switched + Math.max(0, kept)) * 100) / 100 };
}
