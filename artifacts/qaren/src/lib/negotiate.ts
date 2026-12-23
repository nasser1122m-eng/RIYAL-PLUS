import { activeFirst, alternativesOf, amountOf, monthlyOf, yearlyOf, type Commitment, type Every, type Ref } from "./commitments";
import { formatDate } from "./format";
import { MOBILE_BRANDS, MOBILE_PLANS, NET_READ_ON, READ_ON, READ_ON_3, altRows, money, monthOfPlan, netIntroFor, netPlansFor, readOnOfPlan, wholeRiyals, type MobilePlan } from "./subs-catalog";

/**
 * «فاوض» (29 Nov 2026, the owner: «develop a way to negotiate for the customer if negotiation is available»).
 *
 * The same night he set what it is for: «شوف الأشياء اللي من جد نقدر نفاوض عليها… أبغى طريقة مضمونة أو على الأقل نسبة
 * نجاحها عالية», and then which ones: what can be brought down stays (the phone line, home internet, the gym, a
 * card's fee); what cannot (electricity, water, the rent) is followed and nothing is offered for it.
 *
 * So the way is built on what is sure, and says which part is not:
 *  - what he leans on is a published price, with its page and the day it was read. Asking is never sure: a company may
 *    say no. What is sure is the published price itself: when they refuse he can move to it (`move` on a lever), and
 *    `sure` is what that keeps him a year. The sheet words it «يا يخفّضون لك، يا تبدّل».
 *  - with no published price under what he pays, the talk is still his to open from the row's menu, and the sheet says
 *    there is nothing to lean on and that asking is not sure. Such a row is not listed under «تقدر توفّر فيها»
 *    (`backed`).
 *  - what came of it is written down (lowered, waived, refused, moved). The trial's own rate of success comes from
 *    there; none is claimed before it.
 *
 * This is not Rocket Money's way and does not pretend to be. There (its help pages, read 29 Nov 2026) a member of its
 * staff phones the company in the customer's name with his account details, for internet, TV, phone and home security
 * only, and it takes 35% to 60% of the first year's saving. Here the page prepares and he sends. Speaking for him would
 * need his written authorisation and his identity with the company: a decision of the owner's, and one to put before
 * a specialist first.
 *
 * The rules of «التزاماتي» hold here too:
 *  - we speak to no company in his place, and ask for no password, account number or ID to do so;
 *  - no figure is ours: a lever is a price the company published, or what he told us he pays;
 *  - insurance and instalments are followed and nothing is suggested for them, so they are never offered here; the
 *    same for electricity, water and the rent;
 *  - a subscription with one public price for everyone (Netflix, iCloud…) has nothing to negotiate, and is not
 *    offered either: its cheaper plans are under «شوف الأرخص».
 *
 * Pure: no page, no storage. The sheet (components/rp/commit-talk.tsx) shows what this returns.
 */
export type TalkKind = "mobile" | "internet" | "gym" | "card";

/** What the commitment becomes when he moves to a published price, and what that keeps him a year. */
export interface TalkMove {
  name: string;
  amount: number;
  every: Every;
  ref?: Ref;
  yearly: number;
}

export interface TalkLever {
  textAr: string;
  /** The page the figure was read from, and the day it was read. */
  source?: string;
  readOn?: string;
  /** A price he can move to when they refuse; absent on a lever that is only a fact to quote. */
  move?: TalkMove;
}

export interface TalkMessage {
  id: "open" | "push" | "close";
  /** When to send it, in a few words. */
  whenAr: string;
  textAr: string;
}

export interface TalkPlan {
  kind: TalkKind;
  /** Who he speaks to, as the messages' way in is worded: «stc», «بنك البطاقة», «النادي». */
  whoAr: string;
  /** Where to send it. */
  whereAr: string;
  levers: TalkLever[];
  /** The amount to ask for each time he pays, when a published price gives one; null when he asks without a figure. */
  target: number | null;
  /** What he would keep in a year at the target; null without one. */
  yearly: number | null;
  /** The most he keeps a year by moving to a published price when they refuse; null with none to move to. */
  sure: number | null;
  messages: TalkMessage[];
  /** What the sheet asks him, for a price to be found: the internet his line needs, or the speed that is enough at home. */
  ask: "gb" | "mbps" | null;
  /** He has not answered it yet: no price can be found until he does. */
  waiting: boolean;
  /** What to know before he moves, in a line; and the official page it is from, when it is a rule. */
  moveNoteAr?: string;
  moveSource?: { labelAr: string; url: string; readOn: string };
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
  lebara: ["lebara", "ليبارا"],
  yaqoot: ["yaqoot", "ياقوت"],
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

/**
 * The company a home internet line is with, when its name says so and its fibre prices are among the ones read. Here
 * a company's letters inside the name are enough («إنترنت stc», «Mobily Fiber»): the name already says it is internet.
 */
export const netBrandOf = (name: string): "stc" | "mobily" | "go" | "zain" | null =>
  /\bstc\b|اس تي سي|بيتي/i.test(name) ? "stc" : /mobily|موبايلي/i.test(name) ? "mobily" : /\bgo\b|(?:^|\s)جو(?:\s|$)/i.test(name) ? "go" : /zain|زين/i.test(name) ? "zain" : null;

/** What kind of talk a commitment allows, or null when there is nothing to negotiate (or we never suggest for it). */
export function talkKind(c: Pick<Commitment, "ref" | "name" | "status">): TalkKind | null {
  if (c.status !== "active" || NEVER.test(c.name)) return null;
  if (c.ref?.type === "card") return "card";
  if (c.ref?.type === "mobile") return "mobile";
  // A home bill: the gym alone. Electricity, water and the rent are followed, and nothing is offered for them.
  if (c.ref?.type === "bill") return c.ref.bill === "gym" ? "gym" : null;
  if (c.ref) return null;
  if (INTERNET.test(c.name)) return "internet";
  if (operatorOf(c) || (PHONE_WORDS.test(c.name) && !NOT_A_LINE.test(c.name))) return "mobile";
  return null;
}

/** How often he pays, as a message says it: «225 ريال بالشهر». */
const PER_AR: Record<Every, string> = { week: "بالأسبوع", four: "كل 28 يوم", month: "بالشهر", quarter: "كل 3 أشهر", half: "كل 6 أشهر", year: "بالسنة" };
const brandAr = (id: string | null): string | null => (id ? (MOBILE_BRANDS.find((b) => b.id === id)?.nameAr ?? null) : null);
const planLine = (p: MobilePlan): string => `${p.dataGb == null ? "إنترنت بلا حدود" : `${p.dataGb} جيجا`}، ${p.minutesAr}`;
const covers = (p: MobilePlan, needGb: number | null): boolean => (needGb == null ? p.dataGb == null : p.dataGb == null || p.dataGb >= needGb);

/**
 * The cheapest published plan of another company that covers a need for less than he pays a month; null when none
 * does. «Cheapest» and «less» are by the calendar month (monthOfPlan): a plan priced by thirty days is paid a little
 * more than twelve times a year, and a riyal under his bill on its page may be no saving in a year.
 */
export function cheapestElsewhere(needGb: number | null, under: number, notBrand: string | null): MobilePlan | null {
  return MOBILE_PLANS.filter((p) => p.brand !== notBrand && covers(p, needGb) && monthOfPlan(p) < under - 0.5).sort((a, b) => monthOfPlan(a) - monthOfPlan(b))[0] ?? null;
}
/** The cheapest published plan of his own company that covers a need for less than he pays a month: a change of plan, with nobody to convince. */
export function cheapestAtHis(brand: string, needGb: number | null, under: number, notPlan: string | null): MobilePlan | null {
  return MOBILE_PLANS.filter((p) => p.brand === brand && p.id !== notPlan && covers(p, needGb) && monthOfPlan(p) < under - 0.5).sort((a, b) => monthOfPlan(a) - monthOfPlan(b))[0] ?? null;
}

const HELLO = "السلام عليكم،";
const CLOSE_AR = (what: string) => `تمام، موافق. أرجو تأكيد ${what} برسالة أو كتابياً، ومتى يبدأ ولأي مدة.`;
const round2 = (n: number): number => Math.round(n * 100) / 100;
/** The most a move among the levers keeps a year; null with none to move to. */
const sureOf = (levers: TalkLever[]): number | null => {
  const best = Math.max(0, ...levers.map((l) => l.move?.yearly ?? 0));
  return best >= 1 ? round2(best) : null;
};

/**
 * Moving a number, as CST's own rules word it («Regulations for Number Portability between Fixed and Mobile Services»,
 * decision 1-195-2025; its page read 29 Nov 2026): he applies to the company he moves to (5-1); the company he leaves
 * answers within thirty minutes and may refuse only when the ID number does not match (5-3); what he owes on the
 * number is paid after the move (4-4-2). The last clause is ours, and is advice, not a rule: a contract he is tied to,
 * or a phone he pays in instalments, is between him and his company. A matter of regulation: to be put before a
 * specialist before the trial opens to the public.
 */
export const PORTING = { labelAr: "هيئة الاتصالات والفضاء والتقنية: تنظيمات نقل الأرقام", url: "https://www.cst.gov.sa/en/regulations-and-licenses/regulations/Document-1609", readOn: "2026-11-29" };
export const PORTING_NOTE_AR = "رقمك يبقى معك: تطلب النقل من الشركة الجديدة، وشركتك الحالية ما ترفضه إلا لو رقم الهوية ما طابق. اللي عليك من فواتير تسدده لها بعد النقل، ولو عليك التزام مدة أو أقساط جهاز اسأل عنها أول.";

/**
 * The talk for one commitment: what he leans on, the amount to ask for, the messages in order, and what he can move to
 * when they refuse. Null when there is nothing to negotiate. `all` and `today` are for the published alternatives.
 */
export function talkOf(c: Commitment, all: Commitment[], today: string): TalkPlan | null {
  const kind = talkKind(c);
  if (!kind) return null;
  const pays = amountOf(c);
  const paysAr = `${money(pays)} ريال ${PER_AR[c.every]}`;
  const levers: TalkLever[] = [];
  let target: number | null = null;
  const yearlyAt = (monthlyPrice: number): number => round2(Math.max(0, yearlyOf(c) - monthlyPrice * 12));

  if (kind === "mobile") {
    const brandId = operatorOf(c);
    const who = brandAr(brandId) ?? "شركة جوالك";
    const own = c.ref?.type === "mobile" ? (MOBILE_PLANS.find((p) => p.id === (c.ref as { plan: string }).plan) ?? null) : null;
    const monthly = monthlyOf(c);
    // What the move keeps him is by the year the plan truly costs (a plan priced by thirty days: 365 days of it).
    const moveTo = (p: MobilePlan): TalkMove => ({ name: `${brandAr(p.brand) ?? p.brand} ${p.name}`, amount: p.price, every: "month", ref: { type: "mobile", plan: p.id }, yearly: yearlyAt(monthOfPlan(p)) });
    const pageOf = (p: MobilePlan) => ({ source: p.source ?? MOBILE_BRANDS.find((b) => b.id === p.brand)?.source, readOn: readOnOfPlan(p) });
    // 1. His own plan, published for less than he pays.
    const sameForLess = !!own && c.every === "month" && pays > own.price + 0.5;
    if (own && sameForLess) {
      levers.push({ textAr: `باقتك نفسها (${own.name}) منشورة الحين بـ${money(own.price)} ريال بالشهر، وأنت تدفع ${money(pays)}.`, ...pageOf(own) });
      target = own.price;
    }
    const need = c.needGb === undefined ? (own ? own.dataGb : undefined) : c.needGb;
    // 2. A cheaper plan of his own company that covers what he needs: he can change to it with nobody to convince.
    const same = need === undefined || !brandId ? null : cheapestAtHis(brandId, need, monthly, own?.id ?? null);
    if (same) levers.push({ textAr: `عند ${who} نفسها: ${same.name} بـ${money(same.price)} ريال بالشهر (${planLine(same)}).`, ...pageOf(same), move: moveTo(same) });
    // 3. Another company's published plan that covers what he needs for less: he can move his number to it.
    const other = need === undefined ? null : cheapestElsewhere(need, monthly, brandId);
    if (other) levers.push({ textAr: `${brandAr(other.brand)} ${other.name}: ${money(other.price)} ريال بالشهر (${planLine(other)}).`, ...pageOf(other), move: moveTo(other) });
    if (target == null) target = [same, other].filter((p): p is MobilePlan => !!p).sort((a, b) => a.price - b.price)[0]?.price ?? null;
    const ownAr = own && sameForLess ? `الباقة نفسها منشورة عندكم الحين بـ${money(own.price)} ريال` : null;
    const sameAr = same ? `عندكم باقة ${same.name} بـ${money(same.price)} ريال بالشهر` : null;
    const otherAr = other ? `${brandAr(other.brand)} تعرض ${other.name} بـ${money(other.price)} ريال بالشهر` : null;
    // Two facts at most, so the message stays one he would send: his own company's price first, then the other's.
    const fact = [ownAr ?? sameAr, otherAr].filter(Boolean).join("، و");
    const ask = !ownAr && same ? `هل تعطوني سعر أقل على باقتي، أو تحولوني لباقة ${same.name}؟` : target != null ? `هل تقدرون تعطوني ${money(target)} ريال أو عرض قريب منه؟` : "هل عندكم عرض أو خصم لعميل قديم يبغى يبقى معكم؟";
    return {
      kind,
      whoAr: who,
      whereAr: `من محادثة تطبيق ${who}، أو باتصال على خدمة العملاء.`,
      levers,
      target,
      // The published prices are by the month; what he pays is put on the same footing, however often he pays it.
      yearly: target != null ? yearlyAt(target) : null,
      sure: sureOf(levers),
      ask: own ? null : "gb",
      waiting: need === undefined,
      // What CST's rules say of moving a number, for the lever that is another company's.
      ...(other ? { moveNoteAr: PORTING_NOTE_AR, moveSource: PORTING } : {}),
      messages: [
        { id: "open", whenAr: "ابدأ بها", textAr: `${HELLO} أنا عميل عندكم${own ? ` على باقة ${own.name}` : ""} وأدفع ${paysAr}.${fact ? ` ${fact}.` : ""} أبغى أبقى معكم. ${ask}` },
        { id: "push", whenAr: "لو ما عطوك عرض", textAr: `شكراً لكم. قبل ما أقرر أنقل رقمي لشركة ثانية، أطلب تحويلي للقسم المختص بعروض بقاء العملاء، أو مراجعة السعر مرة ثانية.${otherAr ? ` ${otherAr}.` : ""}` },
        { id: "close", whenAr: "لو وافقوا", textAr: CLOSE_AR("السعر الجديد") },
      ],
    };
  }

  if (kind === "internet") {
    // Fibre at home (NET_PLANS). The regular prices are the same from one company to the other, so what he leans on
    // is a cheaper plan for the speed that is enough for him, and the price a new subscriber is given.
    const brandId = netBrandOf(c.name);
    const who = brandAr(brandId) ?? "شركة الإنترنت";
    const monthly = monthlyOf(c);
    const need = c.needMbps;
    const plans = need == null ? [] : netPlansFor(need, monthly, brandId);
    for (const p of plans) {
      const terms = [`${p.mbps} ميجا`, p.forNew ? "للمشترك الجديد" : "", p.tie ? `التزام ${p.tie} شهر` : ""].filter(Boolean).join("، ");
      levers.push({ textAr: `${brandAr(p.brand)} ${p.name}: ${money(p.price)} ريال بالشهر (${terms}).`, source: p.source, readOn: NET_READ_ON, move: { name: `${brandAr(p.brand)} ${p.name}`, amount: p.price, every: "month", yearly: yearlyAt(p.price) } });
    }
    const intro = need == null ? null : netIntroFor(need, today);
    const introOn = intro?.intro && intro.intro.price < monthly - 0.5 ? intro : null;
    if (introOn?.intro) levers.push({ textAr: `${brandAr(introOn.brand)} تعطي المشترك الجديد ${money(introOn.intro.price)} ريال بالشهر أول ${introOn.intro.months} أشهر على ${introOn.mbps} ميجا، بدل ${money(introOn.price)}. العرض لغاية ${formatDate(introOn.intro.until)}.`, source: introOn.source, readOn: NET_READ_ON });
    const first = plans[0] ?? null;
    target = first?.price ?? null;
    const atHis = !!first && first.brand === brandId;
    const planAr = first ? (atHis ? `عندكم باقة ${first.name} (${first.mbps} ميجا) بـ${money(first.price)} ريال بالشهر` : `باقة ${first.mbps} ميجا منشورة عند ${brandAr(first.brand)} بـ${money(first.price)} ريال بالشهر`) : null;
    const introAr = introOn?.intro ? `${brandAr(introOn.brand)} تعطي المشترك الجديد ${money(introOn.intro.price)} ريال أول ${introOn.intro.months} أشهر` : null;
    const fact = [planAr, introAr].filter(Boolean).join("، و");
    const ask = first && atHis ? "هل تعطوني سعر أقل على باقتي، أو تحولوني لها؟" : target != null ? `هل تقدرون تعطوني ${money(target)} ريال أو عرض قريب منه؟` : introAr ? "هل عندكم عرض مثله لعميل قديم يبغى يبقى معكم؟" : "هل عندكم سعر أقل لنفس السرعة، أو عرض تجديد لعميل قديم؟";
    return {
      kind,
      whoAr: who,
      whereAr: `من محادثة تطبيق ${who}، أو باتصال على خدمة العملاء.`,
      levers,
      target,
      yearly: target != null ? yearlyAt(target) : null,
      sure: sureOf(levers),
      ask: "mbps",
      waiting: need == null,
      ...(plans.length > 0 ? { moveNoteAr: "التوفر حسب تغطية الألياف في عنوانك. ولو عليك التزام مدة مع شركتك، اسأل عن رسوم الخروج قبل تبدّل." } : {}),
      messages: [
        { id: "open", whenAr: "ابدأ بها", textAr: `${HELLO} أنا عميل عندكم في إنترنت البيت وأدفع ${paysAr}.${fact ? ` ${fact}.` : ""} أبغى أبقى معكم. ${ask}` },
        { id: "push", whenAr: "لو ما عطوك عرض", textAr: "شكراً لكم. قبل ما أبدّل لشركة ثانية، أطلب تحويلي للقسم المختص بعروض بقاء العملاء، أو مراجعة السعر مرة ثانية." },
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
      sure: null,
      ask: null,
      waiting: false,
      messages: [
        { id: "open", whenAr: "ابدأ بها", textAr: `${HELLO} عندي ${card} ورسومها ${paysAr}. أستخدمها وأبغى أكمل معكم. هل تقدرون تعفوني من الرسوم هالسنة، أو تحولوني لبطاقة بدون رسوم سنوية؟` },
        { id: "push", whenAr: "لو ما عطوك عرض", textAr: "شكراً لكم. لو ما فيه إعفاء، أفكر ألغي البطاقة قبل ما تتجدد رسومها. هل فيه تخفيض للرسوم أو عرض لبقاء العميل؟" },
        { id: "close", whenAr: "لو وافقوا", textAr: CLOSE_AR("الإعفاء أو التخفيض") },
      ],
    };
  }

  // The gym. The cheapest published one by its regular price: a seasonal offer's price is left out of what he quotes
  // to his own gym, since it may have ended by the day he sends the message.
  const row =
    altRows("gym", 0, today)
      .map((r) => ({ ...r, regular: r.plan.per === "month" ? r.plan.price * 12 : r.plan.price }))
      .filter((r) => r.plan.per !== "visit" && r.regular < yearlyOf(c) - 1)
      .sort((a, b) => a.regular - b.regular)[0] ?? null;
  const rowAr = row ? `${row.plan.from ? "من " : ""}${money(row.plan.price)} ريال ${row.plan.per === "month" ? "بالشهر" : "بالسنة"}` : "";
  if (row) levers.push({ textAr: `${row.alt.nameAr} (${row.plan.nameAr}): ${rowAr}.`, source: row.alt.source, readOn: row.alt.readOn ?? READ_ON_3, move: { name: `${row.alt.nameAr}: ${row.plan.nameAr}`, amount: row.plan.price, every: row.plan.per === "month" ? "month" : "year", yearly: round2(Math.max(0, yearlyOf(c) - row.regular)) } });
  const fact = row ? ` شفت ${row.alt.nameAr} بـ${rowAr.replace(/^من /, "")}.` : "";
  return {
    kind,
    whoAr: "النادي",
    whereAr: "عند استقبال النادي أو من تطبيقه، وأفضل وقت قبل التجديد بأيام.",
    levers,
    target: null,
    yearly: null,
    sure: sureOf(levers),
    ask: null,
    waiting: false,
    ...(row ? { moveNoteAr: "أسعار الأندية لفروع الرياض المذكورة، وتختلف من فرع لفرع. تأكد من سعر فرعك قبل تبدّل." } : {}),
    messages: [
      { id: "open", whenAr: "ابدأ بها", textAr: `${HELLO} أنا مشترك عندكم وأدفع ${paysAr}، واشتراكي قرّب يتجدد.${fact} أبغى أكمل معكم. هل فيه سعر تجديد أفضل، أو عرض على الاشتراك السنوي؟` },
      { id: "push", whenAr: "لو ما عطوك عرض", textAr: "شكراً لكم. لو السعر ما يتغير بوقف التجديد وأقارن مع نادٍ ثاني. هل تقدرون تراجعون السعر مع المدير، أو تضيفون أشهر مجانية على الاشتراك؟" },
      { id: "close", whenAr: "لو وافقوا", textAr: CLOSE_AR("السعر الجديد") },
    ],
  };
}

/**
 * Whether a talk has something to stand on, for a place under «تقدر توفّر فيها»: a published price to lean on, a
 * question still to answer before one can be found, or a card's fee (whose lever is the card itself: he can cancel it).
 * A talk with none of these is still his to open from the row's menu, where the sheet says so.
 */
export const backed = (t: TalkPlan): boolean => t.kind === "card" || t.waiting || t.levers.length > 0;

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

/** What the commitment becomes when they refused and he moved to the published price: its name, its amount and its plan, and what that keeps a year added to what he saved here. */
export function moved(c: Commitment, m: TalkMove): Commitment {
  return { ...c, name: m.name.slice(0, 60), amount: round2(m.amount), every: m.every, ...(m.ref ? { ref: m.ref } : {}), variable: false, history: [], switched: round2(c.switched + Math.max(0, m.yearly)) };
}

/**
 * What the published prices would keep him a year across the commitments he still pays: for each, its cheaper
 * alternative's saving, or, with none, the price a talk stands on (`sure`). One place for it: it is the figure
 * «التزاماتي» opens on («تقدر توفّر لغاية»), and the commitments' part of the total «بطاقاتي» shows beside his cards'.
 */
export function canSaveOf(items: Commitment[], today: string): number {
  return activeFirst(items).reduce((t, c) => {
    const best = alternativesOf(c, items, today).find((a) => a.yearly != null && a.yearly >= 1);
    // Each one in whole riyals, as its own row prints it: the figure on top is the sum of the rows under it.
    return t + wholeRiyals(best?.yearly ?? talkOf(c, items, today)?.sure ?? 0);
  }, 0);
}
