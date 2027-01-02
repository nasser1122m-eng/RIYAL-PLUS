// ريال+'s own engine, in the shapes the pages expect.
//
// A statement is opened and read in the visitor's browser (lib/statement-file.ts, lib/statement.ts): the file
// is never uploaded. What repeats is found by the same reading (subscriptions, bills, instalments), and a
// cheaper plan comes only from the catalogue of prices we read ourselves from each company's page
// (lib/subs-catalog.ts) — never a guessed price.
import { merchantKey } from "@/lib/daily";
import { netLabelOf } from "@/lib/brand-mark";
import { alternativesOf, blank, optionMonthly } from "@/lib/commitments";
import { cheapestAtHis, cheapestElsewhere, netBrandOf, operatorOf, talkKind } from "@/lib/negotiate";
import { catOf, namesToAsk, readRows, summarize } from "@/lib/statement";
import { aiOn, secondOpinion } from "@/lib/statement-ai";
import { SERVICE_WORDS, commitmentsFrom } from "@/lib/statement-commitments";
import { FileError, fileGrid } from "@/lib/statement-file";
import { sampleGrid } from "@/lib/statement-sample";
import {
  ALTS,
  BILL_TYPES,
  BUNDLE,
  LIKE_MIN_YEARLY,
  MOBILE_BRANDS,
  MOBILE_PLANS,
  NEEDS,
  NET_BRANDS,
  NET_PLANS,
  NET_READ_ON,
  NET_SPEEDS,
  TIER_AR,
  bigSaving,
  POWER,
  READ_ON,
  SERVICES,
  SUB_KINDS,
  TYPICAL_NEED,
  everyOfPlan,
  joinNoteOf,
  monthOfPlan,
  money,
  netMatches,
  readOnOfNet,
  planLineOf,
  readOnOfPlan,
  yearOfPlan,
} from "@/lib/subs-catalog";

const round2 = (n) => Math.round(Number(n) * 100) / 100;
const todayISO = () => new Date().toISOString().slice(0, 10);

/** What a file could not give us, in the visitor's words. */
const FILE_PROBLEMS = {
  "too-large": "الملف أكبر من 15 ميجا. نزّل كشف شهر أو شهرين وجرّب مرة ثانية.",
  "old-excel": "هذا ملف Excel قديم (.xls). افتحه واحفظه بصيغة xlsx أو نزّل الكشف PDF.",
  locked: "الملف مقفول بكلمة مرور. نزّل نسخة بدون كلمة مرور من تطبيق البنك.",
  "no-text": "هذا الملف صورة ممسوحة وما فيه نص نقراه. نزّل الكشف نفسه من تطبيق البنك (PDF أو Excel).",
  "old-browser": "متصفحك ما يفتح هذا الملف. جرّب من متصفح أحدث، أو نزّل الكشف بصيغة Excel.",
  failed: "ما قدرنا نفتح الملف. تأكد إنه كشف الحساب نفسه من تطبيق البنك.",
};

/** What kind of spending a row is, and whether it is one of the payments that repeat. */
function categorise(txs, verdicts) {
  const summary = summarize(txs, {}, [], { verdicts });
  const repeating = new Map();
  for (const row of summary.recurring) {
    if (!row.sure) continue;
    repeating.set(String(row.key).replace(/ #\d+$/, ""), row.kind === "sub" ? "subscriptions" : "bills");
  }
  const rows = txs.map((tx) => {
    const kind = tx.move || tx.person ? null : repeating.get(merchantKey(tx.merchant));
    const category = kind ?? catOf(tx, {}, [], verdicts) ?? (tx.move ? "bills" : "uncategorized");
    return {
      date: tx.date,
      merchant: String(tx.merchant || "عملية").slice(0, 120),
      description: String(tx.merchant || "").slice(0, 200),
      // The bank's fee on a purchase made abroad is money paid for that purchase.
      amount: round2(tx.amount + (tx.fee ?? 0)),
      type: "expense",
      category,
      ...(tx.card ? { card: String(tx.card).slice(0, 40) } : {}),
      // A transfer or a repayment: money that moved, not a purchase (the start journey leaves it out of spending).
      ...(tx.move || tx.person ? { move: true } : {}),
    };
  });
  return { rows, summary };
}

async function understood(read) {
  // A second opinion on the names our own rules do not know: the names of shops only, never an amount or a date.
  let verdicts = {};
  try {
    if (read.txs.length && (await aiOn())) verdicts = await secondOpinion(namesToAsk(read.txs, {}, []));
  } catch {
    verdicts = {};
  }
  const { rows, summary } = categorise(read.txs, verdicts);
  return {
    rows,
    recurring: summary.recurring.filter((row) => row.sure),
    ignored: read.ignored,
    unread: read.unread,
    proof: read.proof ?? null,
  };
}

/** Reads a statement's file (PDF, Excel or CSV) on the device. Throws an Error whose message can be shown as it is. */
export async function readStatementFile(file) {
  let grid;
  try {
    ({ grid } = await fileGrid(file));
  } catch (error) {
    throw new Error(FILE_PROBLEMS[error instanceof FileError ? error.problem : "failed"]);
  }
  return understood(readRows(grid));
}

/** The statement for trying: no one's statement, the same rows for everyone (lib/statement-sample.ts). */
export const readSampleStatement = () => understood(readRows(sampleGrid(todayISO())));

const CYCLE = { week: "weekly", four: "monthly", month: "monthly", quarter: "monthly", half: "yearly", year: "yearly" };
const PER_YEAR = { week: 52, four: 13, month: 12, quarter: 4, half: 2, year: 1 };

/** The payments that repeat, as rows of «الاشتراكات»; `have` are the rows already there. */
export function subscriptionsFrom(recurring, have = []) {
  const today = todayISO();
  const kept = have.map((sub) => sub.commit).filter(Boolean);
  const out = [];
  for (const row of recurring) {
    // One row at a time, so each new commitment keeps the kind of the payment it came from.
    const [commit] = commitmentsFrom([row], kept, today);
    if (!commit) continue;
    kept.push(commit);
    // A payment every three or six months is shown by what it comes to in the cycle the page knows.
    const cycle = CYCLE[commit.every] ?? "monthly";
    const perCycle = commit.every === "four" ? 13 / 12 : cycle === "yearly" ? PER_YEAR[commit.every] : cycle === "weekly" ? 1 : PER_YEAR[commit.every] / 12;
    out.push({
      name: commit.name,
      merchant: row.name,
      amount: round2(commit.amount * perCycle),
      cycle,
      next_renewal: commit.next,
      category: row.kind === "sub" ? "subscriptions" : "bills",
      kind: row.kind,
      status: "active",
      confirmed: true,
      price_increase_pct: 0,
      last_used_date: null,
      commit,
    });
  }
  return out;
}

/**
 * Another company is offered only when the move keeps him this much a year: changing company is work. A phone plan
 * weighed against his own plan has its own floors, by how near it is (lib/subs-catalog.ts, cheaperMatches).
 */
export const SWITCH_MIN_YEARLY = 300;
/** The nearest plan first: the one that is his own or more, then the one that is nearly it, then the one that is close. */
const TIER_ORDER = { same: 0, near: 1, close: 2, less: 3 };

const brandAr = (id) => MOBILE_BRANDS.find((brand) => brand.id === id)?.nameAr ?? id;
const planLine = (plan) => planLineOf(plan);

/**
 * The least a suggestion must save a year to be shown, by how near it is to his plan and whose it is: the same
 * floors the catalogue uses (lib/subs-catalog.ts), for a saving weighed again on what he really pays.
 */
const savingFloor = (alt, hisYear) => (alt.tier === "close" || alt.tier === "less" ? bigSaving(hisYear) : !alt.tier ? 1 : alt.same ? 12 : LIKE_MIN_YEARLY);

/**
 * What he pays a year for the plan he picked, against what its company publishes for it. The two differ when he
 * picked a plan and typed another amount: an old price, or a discount of his own.
 */
function paidAgainstPublished(commit) {
  const ref = commit.ref;
  const amount = Number(commit.amount || 0);
  const typed = amount * (PER_YEAR[commit.every] ?? 12);
  if (ref?.type === "mobile") {
    const plan = MOBILE_PLANS.find((one) => one.id === ref.plan);
    if (!plan || !(plan.price > 0)) return null;
    // A plan sold by 30 days or by 4 weeks is typed as one payment: his year holds as many payments as the plan's.
    return { paid: commit.every === "month" ? (yearOfPlan(plan) * amount) / plan.price : typed, published: yearOfPlan(plan), was: plan.price, now: commit.every === "month" ? amount : typed / 12 };
  }
  if (ref?.type === "service") {
    const plan = SERVICES.find((service) => service.id === ref.service)?.plans.find((one) => one.id === ref.plan);
    if (!plan) return null;
    return { paid: typed, published: plan.price * 12, was: plan.price, now: typed / 12 };
  }
  return null;
}

/**
 * A phone line or home internet whose plan the statement does not say: what the catalogue has for less.
 * The phone line is weighed on the typical use the regulator publishes until he says his own; home internet
 * on the speed under the one his price is published for (the regular prices are the same at every company).
 */
function lineAlternatives(commit, monthly) {
  const kind = talkKind(commit);
  const out = [];
  if (kind === "mobile" && commit.ref?.type !== "mobile") {
    const brand = operatorOf(commit);
    const need = commit.needGb === undefined ? TYPICAL_NEED : commit.needGb;
    const basis = commit.needGb === undefined ? ` محسوبة على ${TYPICAL_NEED} جيجا بالشهر، متوسط الاستخدام حسب هيئة الاتصالات.` : "";
    const row = (plan, same) => ({
      titleAr: `${brandAr(plan.brand)} ${plan.name}`,
      lineAr: `${same ? "نفس شركتك، باقة أقل" : "شركة ثانية، ورقمك يبقى معك"}: ${planLine(plan)}.${!same && joinNoteOf(plan) ? ` ${joinNoteOf(plan)}.` : ""}${basis}`,
      yearly: Math.round(monthly * 12 - yearOfPlan(plan)),
      monthly: monthOfPlan(plan),
      same,
      source: plan.source ?? MOBILE_BRANDS.find((b) => b.id === plan.brand)?.source ?? "",
      readOn: readOnOfPlan(plan),
      apply: { name: `${brandAr(plan.brand)} ${plan.name}`, amount: plan.price, every: everyOfPlan(plan), ref: { type: "mobile", plan: plan.id } },
    });
    const same = brand ? cheapestAtHis(brand, need, monthly, null) : null;
    const other = cheapestElsewhere(need, monthly, brand);
    if (same) out.push(row(same, true));
    if (other) out.push(row(other, false));
  }
  if (kind === "internet") {
    // 23 Dec 2026: his plan is weighed against every published one, in the same three levels as a phone plan
    // (lib/subs-catalog.ts, netMatches). His plan is the one he picked by name; failing that, the one his company
    // publishes at his price.
    const brand = netBrandOf(commit.name);
    const named = NET_PLANS.filter((plan) => commit.name.includes(plan.name) && (!brand || plan.brand === brand)).sort((a, b) => b.name.length - a.name.length)[0];
    const his =
      named ??
      NET_PLANS.filter((plan) => !plan.upfront && Math.abs(plan.price - monthly) < 1 && (!brand || plan.brand === brand)).sort((a, b) => b.mbps - a.mbps)[0];
    if (his) {
      // What he pays against what his plan is published at: they differ when he typed another amount.
      const delta = Math.abs(monthly - his.price) < 1 ? 0 : (monthly - his.price) * 12;
      for (const match of netMatches(his, commit.needMbps)) {
        const plan = match.plan;
        const same = plan.brand === his.brand;
        const yearly = Math.round(match.yearly + delta);
        if (delta && yearly < savingFloor({ tier: match.tier, same }, monthly * 12)) continue;
        const terms = [plan.tech === "5g" ? "5G" : "ألياف", plan.perkAr ? `معها ${plan.perkAr}` : "", plan.forNew ? "للمشترك الجديد" : "", plan.tie ? `التزام ${plan.tie} شهر` : "", plan.noteAr ?? ""].filter(Boolean).join("، ");
        out.push({
          titleAr: `${NET_BRANDS[plan.brand]} ${plan.name}`,
          lineAr: `${money(plan.price)} ر.س بالشهر بدل ${money(delta ? monthly : his.price)} ر.س. ${plan.mbps} ميجا، ${terms}.${same ? "" : " التوفر حسب تغطية الشبكة في عنوانك."}`,
          tier: match.tier,
          tierAr: TIER_AR[match.tier],
          differsAr: match.differsAr,
          keeps: match.tier === "same" || match.tier === "near",
          yearly,
          monthly: plan.price,
          same,
          source: plan.source,
          readOn: readOnOfNet(plan),
          apply: { name: `إنترنت ${NET_BRANDS[plan.brand]} ${plan.name}`, ...(plan.upfront ? { amount: plan.upfront.total, every: "year" } : { amount: plan.price, every: "month" }) },
        });
      }
    }
  }
  return out;
}

/**
 * Cheaper ways to pay for one row of «الاشتراكات», from the prices we read ourselves. Empty when we know none.
 * The same company comes first; another company only when the move is worth the work.
 */
export function alternativesFor(subscription, all = []) {
  const commit = subscription?.commit;
  if (!commit) return [];
  const others = all.map((sub) => sub.commit).filter(Boolean);
  const monthly = (Number(commit.amount || 0) * (PER_YEAR[commit.every] ?? 12)) / 12;
  const brandOfPlan = (id) => MOBILE_PLANS.find((plan) => plan.id === id)?.brand;
  const hisBrand = commit.ref?.type === "mobile" ? brandOfPlan(commit.ref.plan) : null;
  // 23 Dec 2026, the review of the engines: a plan picked from the list keeps the amount he types, and he may type
  // another than its published price. The catalogue weighs published prices, so a visitor paying half the published
  // price of Netflix Premium was told that Standard, which costs more than he pays, would save him 264 a year.
  // Every saving is now weighed again on what he really pays, and one that is no longer a saving is left out.
  const paid = paidAgainstPublished(commit);
  const delta = paid && Math.abs(paid.paid - paid.published) >= 1 ? paid.paid - paid.published : 0;
  const hisYear = paid ? paid.paid : monthly * 12;
  // A phone plan is weighed on what he pays before any is left out, so its saving needs no correction afterwards.
  const weighed = commit.ref?.type === "mobile" && delta !== 0;
  const known = alternativesOf(commit, others, todayISO(), weighed ? paid.paid : undefined)
    .map((alt) => ({
      ...alt,
      // A phone plan of another company is a change of company; everything else in the catalogue is not.
      same: !(commit.ref?.type === "mobile" && alt.apply?.ref?.type === "mobile" && brandOfPlan(alt.apply.ref.plan) !== hisBrand),
    }))
    .map((alt) => {
      if (!delta || alt.yearly == null) return alt;
      const yearly = Math.round(alt.yearly + (weighed ? 0 : delta));
      if (yearly < savingFloor(alt, paid.paid)) return null;
      // The text quotes what he pays now, by the month or over the year: both say his own figure.
      const lineAr = String(alt.lineAr || "")
        .replace(`بدل ${money(paid.published)} ر.س على الشهري`, `بدل ${money(paid.paid)} ر.س على الشهري`)
        .replace(`بدل ${money(paid.was)} ر.س`, `بدل ${money(paid.now)} ر.س`);
      return { ...alt, yearly, lineAr };
    })
    .filter(Boolean);
  // A music app is offered «يغنيك عنه YouTube Music» on the strength of his YouTube Premium: that Premium is
  // then not offered its plan without the music app, or the two suggestions would undo each other.
  const musicLeansOnIt =
    commit.ref?.type === "service" &&
    commit.ref.service === "youtube" &&
    others.some((other) => other.ref?.type === "service" && SERVICES.find((service) => service.id === other.ref.service)?.kind === "music");
  return [...known, ...lineAlternatives(commit, monthly)]
    .filter((alt) => !(musicLeansOnIt && alt.apply?.ref?.plan === "lite"))
    // A phone plan weighed against his own (alt.tier) has passed its own floors (lib/subs-catalog.ts, cheaperMatches).
    .filter((alt) => alt.yearly != null && alt.yearly > 0 && (alt.tier || alt.same || alt.yearly >= SWITCH_MIN_YEARLY))
    .sort((a, b) => (TIER_ORDER[a.tier] ?? 0) - (TIER_ORDER[b.tier] ?? 0) || Number(b.same) - Number(a.same) || b.yearly - a.yearly)
    .slice(0, 3)
    .map((alt) => ({
      // The two sides of the saving, a year, as it was worked out (a plan sold by thirty days or by four weeks is
      // counted as it is sold): the page shows them under «الشرح», so the saving can be checked by hand.
      pays_year: Math.round(hisYear),
      costs_year: Math.round(hisYear - alt.yearly),
      ...(alt.tier ? { tier: alt.tier, tier_label: alt.tierAr, differs: (alt.differsAr ?? []).join("، ") } : {}),
      ...(alt.mapsUrl ? { maps_url: alt.mapsUrl } : {}),
      // A price its company words as «from»: the page says «من», and the saving «لغاية».
      ...(alt.from ? { from_price: true } : {}),
      name: String(alt.titleAr).slice(0, 80),
      // What the option costs by the calendar month (lib/commitments.ts, optionMonthly): his year less the saving.
      price: optionMonthly(hisYear, alt.yearly, alt.monthly),
      cycle: "monthly",
      savings_per_year: Math.round(alt.yearly),
      reason: String(alt.lineAr || "").slice(0, 300),
      source: alt.source || "",
      read_on: alt.readOn || READ_ON,
      same_company: alt.same,
      // 29 Dec 2026, the owner: a suggestion that costs him something of what he has is shown apart and is not
      // counted in the one big figure. `keeps` says which kind this one is (lib/commitments.ts, Alternative).
      keeps: Boolean(alt.keeps),
      ...(alt.apply ? { apply: alt.apply } : {}),
    }));
}

/** What he can pick when he adds a commitment by hand: the services and plans whose prices we read. */
export function commitmentChoices() {
  const out = [];
  for (const plan of MOBILE_PLANS) out.push({ key: `m:${plan.id}`, kind: "mobile", words: `${plan.brand} ${brandAr(plan.brand)} جوال ${plan.prepaid ? "مسبقة الدفع شريحة" : "مفوتر"}`, group: "جوال", label: `${brandAr(plan.brand)} ${plan.name}`, amount: plan.price, category: "bills", ref: { type: "mobile", plan: plan.id } });
  for (const plan of NET_PLANS) out.push({ key: `n:${plan.id}`, kind: "internet", words: `${plan.brand} ${NET_BRANDS[plan.brand]} ${plan.tech === "5g" ? "5g جي" : "fiber فايبر ألياف"} نت ${plan.mbps}`, group: "إنترنت البيت", label: netLabelOf(plan), amount: plan.price, category: "bills" });
  for (const service of SERVICES) {
    const group = SUB_KINDS.find((kind) => kind.id === service.kind)?.nameAr ?? "اشتراك";
    for (const plan of service.plans) out.push({ key: `s:${service.id}:${plan.id}`, kind: service.kind, words: `${service.id} ${(SERVICE_WORDS[service.id] ?? []).join(" ")}`, group, label: `${service.nameAr} ${plan.name}`, amount: plan.price, category: "subscriptions", ref: { type: "service", service: service.id, plan: plan.id } });
  }
  for (const bill of BILL_TYPES.filter((type) => type.alts)) out.push({ key: `b:${bill.id}`, kind: bill.id, words: bill.id === "gym" ? "gym جيم نادي fitness" : "خدامه شغاله عامله", group: "البيت", label: bill.nameAr, amount: null, category: "bills", ref: { type: "bill", bill: bill.id } });
  return out;
}

/**
 * The kinds of commitment he picks from on «الاشتراكات». `priced` says we hold published prices for the kind;
 * the others are followed with him and offered nothing, and the page says so.
 */
export const COMMITMENT_KINDS = [
  { id: "mobile", label: "فاتورة الجوال", priced: true },
  { id: "internet", label: "إنترنت البيت", priced: true },
  { id: "gym", label: "النادي", priced: true },
  { id: "video", label: "المشاهدة", priced: true },
  { id: "music", label: "الموسيقى", priced: true },
  { id: "meals", label: "أكل صحي", priced: false },
  { id: "help", label: "العمالة المنزلية", priced: true },
  // 23 Dec 2026, the owner: «من قائمة الاشتراكات شيل الالعاب و البرامج و التخزين السحابي», and the same evening
  // «التوصيل و العضويات احذفها». The four kinds are off the list he picks from (ids "cloud", "games", "apps",
  // "delivery"). Their plans stay in the catalogue and in commitmentChoices(), and a commitment of one of them
  // that a visitor added before stays in his list.
  { id: "other", label: "غير ذلك", priced: false },
];

const EVERY_OF = { monthly: "month", yearly: "year", weekly: "week", four: "four" };

/** A commitment he typed himself, as a row of «الاشتراكات». `choice` is one of commitmentChoices(), or null for a name of his own. */
export function manualSubscription({
  name, amount, cycle = "monthly", everyMonths = null, next = null, choice = null, kind = null,
  originalUsd, amountEstimated, renewalEstimated, renewalAnchorDay,
}) {
  const clean = String(name || "").trim().slice(0, 60);
  // «كل N شهور»: three, six and twelve are cycles the comparison knows; any other number is weighed by what it
  // comes to in a month. The row itself keeps the price and the number he typed.
  const months = cycle === "months" ? everyMonths : null;
  const every = months ? ({ 3: "quarter", 6: "half", 12: "year" }[months] ?? "month") : (EVERY_OF[cycle] ?? "month");
  const weighed = months && every === "month" ? round2(amount / months) : round2(amount);
  const commit = blank({ name: clean, amount: weighed, every, next: next || null, ...(choice?.ref ? { ref: choice.ref } : {}) });
  return {
    name: clean,
    merchant: clean,
    amount: round2(amount),
    cycle,
    ...(months ? { every_months: months } : {}),
    next_renewal: next || undefined,
    // All totals stay in SAR. Retain only the reviewed price and schedule metadata.
    ...(Number.isFinite(originalUsd) && originalUsd > 0 ? { originalUsd } : {}),
    ...(amountEstimated === true ? { amountEstimated: true } : {}),
    ...(next && typeof renewalEstimated === "boolean" ? { renewalEstimated } : {}),
    ...(next && Number.isInteger(renewalAnchorDay) && renewalAnchorDay >= 1 && renewalAnchorDay <= 31 ? { renewalAnchorDay } : {}),
    category: choice?.category ?? "bills",
    kind: choice?.category === "subscriptions" ? "sub" : "bill",
    status: "active",
    confirmed: true,
    manual: true,
    picked_kind: kind || choice?.kind || null,
    price_increase_pct: 0,
    last_used_date: null,
    commit,
  };
}

/** The catalogue of published prices, for the page that lists it. */
export const alternativesCatalog = () => ({
  readOn: { subs: READ_ON, net: NET_READ_ON },
  mobile: { brands: MOBILE_BRANDS, plans: MOBILE_PLANS, needs: NEEDS },
  internet: { plans: NET_PLANS, speeds: NET_SPEEDS },
  subscriptions: { kinds: SUB_KINDS, services: SERVICES, bundle: BUNDLE },
  bills: { types: BILL_TYPES, power: POWER },
  alternatives: { gymAndHelp: ALTS },
});
