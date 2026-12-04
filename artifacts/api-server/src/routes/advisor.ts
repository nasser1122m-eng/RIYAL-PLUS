import { Router, type IRouter, type Request } from "express";
import { z } from "zod";
import type { CreditCard } from "@workspace/api-zod";
import { isPersonalCreditCard, loadCatalog } from "../lib/catalog";
import { suggestionCards, type PoolOnly } from "../lib/advisor/pool";
import { DISCLAIMER_AR } from "../lib/scoring";
import { toScorable } from "./cards";
import { advise, ADVISOR_CATEGORIES, CATEGORY_AR, rewardKind, type AdvisorPreference, type AdvisorResult, type AdvisorSpend, type CardRewards } from "../lib/advisor/rewards";
import {
  advisorAiProvider,
  aiAnswer,
  aiKnow,
  aiOpinion,
  aiParse,
  aiPhrase,
  aiStatement,
  allowedNumbers,
  isQuestion,
  readAmount,
  readCategories,
  readCategoryAmounts,
  readConstraints,
  readPreference,
  type ParsedAnswer,
} from "../lib/advisor/ai";
import { ruleAnswer } from "../lib/advisor/answer";
import { STATEMENT_MAX_NAMES, STATEMENT_NAME_MAX } from "../lib/advisor/statement";
import { SUGGEST_MIN_GAIN, suggestWallet, valueHoldings, type Holdings } from "../lib/advisor/holdings";
import { allChecked } from "../lib/card-checks";
import { opinionKept, walletOpinion } from "../lib/advisor/holdings-opinion";
import { bestOfferCards, liveOffers, liveOffersSummary, offersForWallet, type OfferCard, type OfferCardFace } from "../lib/advisor/offers";
import { extractNumbers } from "../ai/llm";
import { guardWording, know, type KnowResult } from "../lib/advisor/knowledge";
import { norm } from "../lib/advisor/reader";
import { adviseWallet, walletSummary } from "../lib/advisor/wallet";

/**
 * «ريال+» — the conversational wallet designer.
 *   GET  /advisor/status  whether the language model is connected
 *   POST /advisor/parse   read a typed answer (model when connected, built-in reader otherwise)
 *   POST /advisor/plan    the engine's picks + a short summary
 *   POST /advisor/ask     a question after the result: about the cards on screen, or any card in the catalogue
 *   POST /advisor/know    a question about any card, bank or programme, before any spend is given
 *   POST /advisor/quick   the home page box: a spend («8000», «أصرف 8 آلاف أغلبها مطاعم») or a question
 *   POST /advisor/holdings «محفظتي»: what the cards the visitor already holds return together
 *   POST /advisor/holdings/opinion  Rayyan's opinion on that wallet, in his own words
 *   POST /advisor/holdings/best     the wallet Rayyan would build from nothing for a spend
 *   POST /advisor/holdings/offers   the offers the banks publish for the held cards
 *   POST /advisor/statement  a second opinion on the shops' names of a bank statement (names only; the file never
 *                            comes here)
 * Salary is never asked or stored. Nothing the visitor types is saved.
 */
const router: IRouter = Router();

// ------------------------------------------------------------------ load guards
// A chat makes one call per typed answer plus one per result, so 60 a minute per visitor is generous for a
// person and still stops a script from pinning the CPU on wallet searches.
const ADVISOR_PER_MINUTE = 60;
const advisorHits = new Map<string, number[]>();
router.use("/advisor", (req, res, next) => {
  const key = req.ip ?? "unknown";
  const now = Date.now();
  const hits = (advisorHits.get(key) ?? []).filter((t) => now - t < 60_000);
  if (hits.length >= ADVISOR_PER_MINUTE) {
    advisorHits.set(key, hits);
    res.status(429).json({ error: "too_many_requests", messageAr: "طلبات كثيرة بوقت قصير، انتظر دقيقة وجرّب." });
    return;
  }
  hits.push(now);
  advisorHits.set(key, hits);
  if (advisorHits.size > 5000) for (const [k, v] of advisorHits) if (v.every((t) => now - t >= 60_000)) advisorHits.delete(k);
  next();
});

// The catalogue changes a few times a day; one read a minute serves every chat.
const CATALOG_TTL_MS = 60_000;
let catalogCache: { at: number; value: Promise<Awaited<ReturnType<typeof loadCatalog>>> } | null = null;
function advisorCatalog() {
  const now = Date.now();
  if (!catalogCache || now - catalogCache.at > CATALOG_TTL_MS) {
    const value = loadCatalog();
    catalogCache = { at: now, value };
    value.catch(() => {
      if (catalogCache?.value === value) catalogCache = null;
    });
  }
  return catalogCache.value;
}

// Model calls cost money: 40 per visitor per 10 minutes, in memory (one instance).
const AI_WINDOW_MS = 10 * 60_000;
const AI_PER_WINDOW = 40;
const aiHits = new Map<string, number[]>();
function aiAllowed(req: Request): boolean {
  const key = req.ip ?? "unknown";
  const now = Date.now();
  const hits = (aiHits.get(key) ?? []).filter((t) => now - t < AI_WINDOW_MS);
  if (hits.length >= AI_PER_WINDOW) {
    aiHits.set(key, hits);
    return false;
  }
  hits.push(now);
  aiHits.set(key, hits);
  if (aiHits.size > 5000) for (const [k, v] of aiHits) if (v.every((t) => now - t >= AI_WINDOW_MS)) aiHits.delete(k);
  return true;
}

const Amount = z.number().finite().min(0).max(500_000);
const SpendBody = z.object({
  monthlyTotal: Amount,
  dining: Amount.default(0),
  groceries: Amount.default(0),
  fuel: Amount.default(0),
  online: Amount.default(0),
  shopping: Amount.default(0),
  travel: Amount.default(0),
  international: Amount.default(0),
});
const Preference = z.enum(["cash", "miles", "points", "best"]);

// ------------------------------------------------------------------ answers from the whole catalogue

const SCOPE_AR =
  "أنا ريال+، أجاوبك عن البطاقات الائتمانية في السعودية: الرسوم، رسوم العملة برا، الصالات، العروض الترحيبية، وكم تسوى نقاطك وأميالك. أو اكتب صرفك الشهري وأحسب لك أي بطاقة ترجع لك أكثر.";

async function knowDraft(question: string, spend: AdvisorSpend | null): Promise<KnowResult | null> {
  const catalog = await advisorCatalog();
  return know(question, { cards: catalog.cards, scorable: toScorable, isCredit: isPersonalCreditCard }, { spend });
}

/** What the page shows for a catalogue answer; the model rewords it only inside the guard. */
async function knowReply(req: Request, question: string, r: KnowResult) {
  let answerAr = r.answerAr;
  let source: "ai" | "reader" = "reader";
  if (r.phrase && advisorAiProvider && aiAllowed(req)) {
    const phrased = await aiKnow(question, r, (text) => guardWording(text, r));
    if (phrased) {
      answerAr = phrased;
      source = "ai";
    }
  }
  return { answerAr, criterionAr: r.criterionAr, cards: r.cards, sources: r.sources, suggestions: r.suggestions, askSpend: r.askSpend, topic: r.topic, source };
}

router.get("/advisor/status", (_req, res) => {
  res.json({ ai: advisorAiProvider != null });
});

// «ارفع كشف حسابك» on «محفظتي»: the names of the shops his statement holds, and nothing else (lib/advisor/
// statement.ts). The file is read in his browser; no amount, date or balance is in this request, and the names are
// neither kept nor logged. Without a model, or past the visitor's share of model calls, the answer is empty and the
// website keeps to its own rules.
const StatementBody = z.object({ names: z.array(z.string().max(STATEMENT_NAME_MAX * 2)).min(1).max(STATEMENT_MAX_NAMES) });
router.post("/advisor/statement", async (req, res, next) => {
  try {
    const body = StatementBody.parse(req.body);
    if (!advisorAiProvider || !aiAllowed(req)) {
      res.json({ ai: false, items: [] });
      return;
    }
    const items = await aiStatement(body.names);
    res.json({ ai: items != null, items: items ?? [] });
  } catch (err) {
    next(err);
  }
});

const ParseBody = z.object({
  step: z.enum(["total", "categories", "amount", "preference", "free"]),
  text: z.string().trim().min(1).max(500),
  context: z.record(z.unknown()).optional(),
});

router.post("/advisor/parse", async (req, res, next) => {
  try {
    const body = ParseBody.parse(req.body);
    // A question asked in the middle of the steps («كم رسوم العملة في الراجحي؟») is answered, then the step resumes.
    const amountSaid = readAmount(body.text);
    const answersStep =
      body.step === "total" || body.step === "amount"
        ? amountSaid != null
        : body.step === "categories"
          ? readCategories(body.text).length > 0
          : body.step === "preference"
            ? readPreference(body.text) != null
            : false;
    if (!answersStep || (isQuestion(body.text) && !/اصرف|صرفي|مصروفي|ميزانيتي/.test(norm(body.text)))) {
      const draft = await knowDraft(body.text, null);
      if (draft?.general) {
        res.json({ answer: {}, source: "reader", reply: await knowReply(req, body.text, draft) });
        return;
      }
    }
    if (advisorAiProvider && aiAllowed(req)) {
      const answer = await aiParse(body.step, body.text, body.context ?? {});
      if (answer) {
        res.json({ answer, source: "ai" });
        return;
      }
    }
    const amount = readAmount(body.text);
    const answer: ParsedAnswer = {
      ...readConstraints(body.text),
      monthlyTotal: body.step === "total" ? amount : null,
      categories: body.step === "categories" || body.step === "free" ? readCategories(body.text) : undefined,
      preference: body.step === "preference" || body.step === "free" ? readPreference(body.text) : null,
    };
    if (body.step === "categories" || body.step === "free") {
      // «مطاعم 2000 وبنزين 500» answers the categories and their amounts in one go.
      const each = readCategoryAmounts(body.text);
      if (Object.keys(each).length > 0) {
        answer.amounts = each;
        answer.categories = [...new Set([...(answer.categories ?? []), ...(Object.keys(each) as (typeof ADVISOR_CATEGORIES)[number][])])];
      }
    }
    if (body.step === "amount" && amount != null && typeof body.context?.category === "string") {
      const cat = body.context.category as (typeof ADVISOR_CATEGORIES)[number];
      if (ADVISOR_CATEGORIES.includes(cat)) answer.amounts = { [cat]: amount };
    }
    res.json({ answer, source: "reader" });
  } catch (err) {
    next(err);
  }
});

type CardFace = Pick<CreditCard, "id" | "slug" | "nameAr" | "imageUrl" | "imageAltAr" | "cardArtColor" | "isIslamic" | "applyUrl" | "sourceUrl"> & {
  bankNameAr: string | null;
  /** The bank, for the click count of «قدّم الآن» (18 Nov 2026). */
  bankSlug: string | null;
};

function face(card: CreditCard): CardFace {
  const bank = (card as CreditCard & { bank?: { nameAr?: string; slug?: string } | null }).bank;
  return {
    id: card.id,
    slug: card.slug,
    nameAr: card.nameAr,
    imageUrl: card.imageUrl,
    imageAltAr: card.imageAltAr,
    cardArtColor: card.cardArtColor,
    isIslamic: card.isIslamic,
    applyUrl: card.applyUrl,
    sourceUrl: card.sourceUrl,
    bankNameAr: bank?.nameAr ?? null,
    bankSlug: bank?.slug ?? null,
  };
}

const fmt = (n: number) => Math.round(n).toLocaleString("en-US");

/** The facts Rayyan may speak about, one line per card, every number already computed. */
function factsLine(name: string, r: CardRewards): string {
  const parts: string[] = [`«${name}»`];
  if (r.kind === "cash") {
    parts.push(`كاش باك ${fmt(r.yearlyUnits)} ريال بالسنة`);
    if (r.welcomeCashSar > 0) parts.push(`و${fmt(r.welcomeCashSar)} ريال كاش باك ترحيبي`);
  } else {
    parts.push(`${fmt(r.yearlyUnits)} ${r.unitAr} بالسنة`);
    if (r.welcomeUnits > 0) parts.push(`و${fmt(r.welcomeUnits)} ${r.unitAr} ترحيبية`);
    if (r.welcomeCashSar > 0) parts.push(`و${fmt(r.welcomeCashSar)} ريال كاش باك ترحيبي`);
    parts.push(`يعني ${fmt(r.firstYearUnits)} ${r.unitAr} أول سنة`);
    if (r.firstYearSar != null && r.firstYearSarHigh != null)
      parts.push(
        `تعادل من ${fmt(r.firstYearSar)} إلى ${fmt(r.firstYearSarHigh)} ريال (الأقل ${r.rangeLowAr ?? ""}، والأعلى ${r.rangeHighAr ?? ""})`,
      );
    else if (r.firstYearSar != null) parts.push(`تعادل تقريباً ${fmt(r.firstYearSar)} ريال`);
  }
  if (r.annualFee != null) parts.push(r.annualFee === 0 ? "بدون رسوم سنوية" : `رسومها ${fmt(r.annualFee)} ريال بالسنة${r.firstYearFee === 0 ? " والسنة الأولى مجانية" : ""}`);
  if (r.netFirstYear != null) parts.push(`الصافي أول سنة ${fmt(r.netFirstYear)} ريال`);
  if (r.topCategoryAr) parts.push(`وأكثر شي يكسبك من ${r.topCategoryAr}`);
  return parts.join("، ");
}

function templateSummary(result: AdvisorResult, top: { name: string; r: CardRewards } | null): string {
  if (!top) {
    return result.unvaluedCount > 0
      ? "البطاقات اللي تناسب طلبك ما ينشر بنكها قيمة النقطة بالريال، فما أقدر أرتّبها لك بالريال. جرّب الكاش باك أو الأميال."
      : "ما لقيت بطاقة نقدر نحسب قيمتها لهذا الطلب. جرّب نوع ثاني.";
  }
  const { name, r } = top;
  let line: string;
  if (r.kind === "cash") {
    line = `أنسب بطاقة لك «${name}»: ترجع لك حوالي ${fmt(r.yearlyUnits + r.welcomeCashSar)} ريال أول سنة`;
  } else {
    const welcome = r.welcomeUnits > 0 ? ` (منها ${fmt(r.welcomeUnits)} ترحيبية)` : "";
    line = `أنسب بطاقة لك «${name}»: تجمع لك ${fmt(r.firstYearUnits)} ${r.unitAr} أول سنة${welcome}`;
    if (r.kind === "miles" && r.firstYearSar != null && r.firstYearSarHigh != null)
      line += `، تعادل من ${fmt(r.firstYearSar)} إلى ${fmt(r.firstYearSarHigh)} ريال لو حجزت فيها تذاكر`;
    else if (r.firstYearSar != null && r.firstYearSarHigh != null)
      line += `، تعادل ${fmt(r.firstYearSar)} ريال لو حوّلتها ${r.rangeLowAr}، و${fmt(r.firstYearSarHigh)} ريال لو أخذتها ${r.rangeHighAr}`;
    else if (r.firstYearSar != null) line += `، قيمتها تقريباً ${fmt(r.firstYearSar)} ريال`;
  }
  line += r.topCategoryAr ? `، وأكثرها من ${r.topCategoryAr}.` : ".";
  const fee = r.annualFee == null ? "" : r.annualFee === 0 ? " وما عليها رسوم سنوية." : r.firstYearFee === 0 ? ` والسنة الأولى بدون رسوم، بعدها ${fmt(r.annualFee)} ريال.` : ` ورسومها ${fmt(r.annualFee)} ريال بالسنة.`;
  return line + fee;
}

const Filters = z
  .object({
    noFee: z.boolean().optional(),
    islamicOnly: z.boolean().optional(),
    /** One card or two, when the visitor asked; otherwise Rayyan decides. */
    walletSize: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
    /** Categories the visitor wants on the same card, one group per card. */
    groups: z.array(z.array(z.enum(["dining", "groceries", "fuel", "online", "shopping", "travel", "international", "other"])).min(1)).max(3).optional(),
  })
  .default({});
const PlanBody = z.object({ spend: SpendBody, preference: Preference, filters: Filters });

// Same spend, preference and filters give the same plan while the catalogue is unchanged, so «ليش؟» and
// the other questions after a result reuse it instead of searching every wallet again.
const PLAN_CACHE_SIZE = 300;
const planCache = new Map<string, { at: number; value: ReturnType<typeof buildPlan> }>();
function computePlan(spend: AdvisorSpend, preference: z.infer<typeof Preference>, filters: z.infer<typeof Filters> = {}) {
  const key = JSON.stringify([spend, preference, filters]);
  const now = Date.now();
  const hit = planCache.get(key);
  if (hit && now - hit.at < CATALOG_TTL_MS) {
    planCache.delete(key);
    planCache.set(key, hit);
    return hit.value;
  }
  const value = buildPlan(spend, preference, filters);
  planCache.set(key, { at: now, value });
  value.catch(() => planCache.delete(key));
  while (planCache.size > PLAN_CACHE_SIZE) planCache.delete(planCache.keys().next().value!);
  return value;
}

async function buildPlan(spend: AdvisorSpend, preference: z.infer<typeof Preference>, filters: z.infer<typeof Filters> = {}) {
  const catalog = await advisorCatalog();
  const pool = catalog.cards
    .filter(isPersonalCreditCard)
    .filter((c) => !filters.noFee || c.annualFee === 0)
    .filter((c) => !filters.islamicOnly || c.isIslamic === true);
  const scorable = pool.map(toScorable);
  const result = advise(scorable, spend, preference, 3);
  const picks = result.picks.map((r) => ({ card: face(catalog.cardById.get(r.cardId)!), rewards: r }));
  const advice = adviseWallet(scorable, spend, preference, { size: filters.walletSize, groups: filters.groups });
  const single = advice?.single;
  const wallet = advice?.recommended
    ? {
        size: advice.size,
        pinsDropped: advice.pinsDropped,
        sizeUnavailable: advice.sizeUnavailable,
        maxSize: advice.maxSize,
        verdict: advice.size === 1 ? "one" : advice.size === 2 ? "two" : "three",
        askedFor: advice.askedFor,
        gainTwoYears: advice.gainTwoYears,
        nextGainTwoYears: advice.nextGainTwoYears,
        netFirstYear: advice.recommended.netFirstYear,
        netYearly: advice.recommended.netYearly,
        twoYear: advice.recommended.twoYear,
        singleTwoYear: single?.twoYear ?? null,
        singleName: single ? catalog.cardById.get(single.cards[0].rewards.cardId)!.nameAr : null,
        cards: advice.recommended.cards.map((c) => ({
          card: face(catalog.cardById.get(c.rewards.cardId)!),
          rewards: c.rewards,
          categoriesAr: c.categoriesAr,
          monthlySpend: c.monthlySpend,
          lines: c.lines,
        })),
      }
    : null;
  const facts = picks.map((p) => factsLine(p.card.nameAr, p.rewards)).join("\n");
  return { result, picks, facts, wallet, advice };
}

router.post("/advisor/plan", async (req, res, next) => {
  try {
    const body = PlanBody.parse(req.body);
    const { result, picks, facts, wallet, advice } = await computePlan(body.spend, body.preference, body.filters);
    const top = picks[0] ? { name: picks[0].card.nameAr, r: picks[0].rewards } : null;
    const walletAr = wallet ? walletSummary(wallet) : null;
    let summaryAr = templateSummary(result, top);
    const f = body.filters;
    const filterAr = [f.noFee ? "بدون رسوم سنوية" : null, f.islamicOnly ? "متوافقة مع الشريعة" : null].filter(Boolean).join(" و");
    if (filterAr && !top) {
      summaryAr = `ما لقيت بطاقة ${filterAr} لهذا النوع من المكافأة. جرّب نوع ثاني، أو قل لي «عادي فيها رسوم».`;
    } else if (filterAr) {
      summaryAr = `من البطاقات اللي ${filterAr}: ${summaryAr}`;
    }
    let aiUsed = false;
    if (top && advisorAiProvider && aiAllowed(req)) {
      const kindAr = { cash: "كاش باك", miles: "أميال", points: "نقاط", best: "الأعلى قيمة" }[body.preference];
      const phrased = await aiPhrase(
        `الزائر يصرف ${fmt(body.spend.monthlyTotal)} ريال بالشهر ويبي ${kindAr}${filterAr ? ` وبطاقة ${filterAr}` : ""}. النتائج مرتبة من الأفضل:\n${facts}\nلخّص له أفضل بطاقة وليش، بسطرين.`,
        allowedNumbers([facts, body.spend.monthlyTotal]),
      );
      if (phrased) {
        summaryAr = phrased;
        aiUsed = true;
      }
    }
    res.json({ picks, wallet, walletAr, unvaluedCount: result.unvaluedCount, summaryAr, aiUsed, disclaimerAr: DISCLAIMER_AR });
  } catch (err) {
    next(err);
  }
});

const AskBody = z.object({ question: z.string().trim().min(2).max(400), spend: SpendBody, preference: Preference, filters: Filters });

router.post("/advisor/ask", async (req, res, next) => {
  try {
    const body = AskBody.parse(req.body);
    const { picks, facts, wallet } = await computePlan(body.spend, body.preference, body.filters);
    const cards = picks.map((p) => ({ nameAr: p.card.nameAr, bankNameAr: p.card.bankNameAr, isIslamic: p.card.isIslamic, rewards: p.rewards }));
    const rule = ruleAnswer(body.question, cards, body.spend.monthlyTotal, body.filters, wallet);
    // Actions (switch reward type, new monthly total) are carried out by the page, no model needed.
    if (rule.action) {
      res.json({ answerAr: rule.answerAr, action: rule.action, source: "reader" });
      return;
    }
    // Beyond the cards on screen: another bank or card, a trip, a balance of miles, «أفضل بطاقة لـ…».
    const draft = await knowDraft(body.question, body.spend);
    if (draft?.general) {
      res.json(await knowReply(req, body.question, draft));
      return;
    }
    if (advisorAiProvider && aiAllowed(req)) {
      const extra = picks
        .map((p) => `«${p.card.nameAr}»: ${p.rewards.welcomeAr ? `العرض الترحيبي: ${p.rewards.welcomeAr}. ` : ""}${p.rewards.bestUseAr ? `أفضل استخدام: ${p.rewards.bestUseAr}` : ""}`)
        .join("\n");
      const all = `${facts}\n${extra}`;
      const answerAr = await aiAnswer(body.question, all, allowedNumbers([all, body.spend.monthlyTotal]));
      if (answerAr) {
        res.json({ answerAr, source: "ai" });
        return;
      }
    }
    res.json({ answerAr: rule.answerAr, source: "reader" });
  } catch (err) {
    next(err);
  }
});


const KnowBody = z.object({ question: z.string().trim().min(2).max(400), spend: SpendBody.optional() });

router.post("/advisor/know", async (req, res, next) => {
  try {
    const body = KnowBody.parse(req.body);
    const draft = await knowDraft(body.question, body.spend ?? null);
    if (!draft) {
      res.json({ answerAr: SCOPE_AR, criterionAr: null, cards: [], sources: [], suggestions: ["وش أفضل بطاقة كاش باك؟", "أي بطاقة أقل رسوم عملة برا؟", "أي بطاقة فيها صالات مطارات؟"], askSpend: true, topic: "scope", source: "reader" });
      return;
    }
    res.json(await knowReply(req, body.question, draft));
  } catch (err) {
    next(err);
  }
});

// ------------------------------------------------------------------ the home page box

/** The usual mix inside Saudi Arabia for a monthly total, as the Rayyan page spreads «صرفي متوزّع». */
const MIX: [(typeof ADVISOR_CATEGORIES)[number], number][] = [
  ["dining", 0.15],
  ["groceries", 0.2],
  ["fuel", 0.08],
  ["online", 0.12],
  ["shopping", 0.12],
];
const MIX_SHARE = MIX.reduce((t, [, share]) => t + share, 0);
const round50 = (n: number) => Math.round(n / 50) * 50;

function spendFrom(total: number, amounts: Partial<Record<string, number>>): { spend: AdvisorSpend; mixed: boolean } {
  const spend: AdvisorSpend = { monthlyTotal: total, dining: 0, groceries: 0, fuel: 0, online: 0, shopping: 0, travel: 0, international: 0 };
  const named = ADVISOR_CATEGORIES.filter((c) => (amounts[c] ?? 0) > 0);
  if (named.length > 0) {
    for (const c of named) spend[c] = Math.round(amounts[c]!);
    const sum = named.reduce((t, c) => t + spend[c], 0);
    if (sum > total) spend.monthlyTotal = sum;
    return { spend, mixed: false };
  }
  for (const [c, share] of MIX) spend[c] = round50((total * share * 0.8) / MIX_SHARE);
  return { spend, mixed: true };
}

const QuickBody = z.object({ text: z.string().trim().min(1).max(300) });

router.post("/advisor/quick", async (req, res, next) => {
  try {
    const { text } = QuickBody.parse(req.body);
    const t = norm(text);
    const amount = readAmount(text);
    const bare = /^[\d\s.,٬]+(الف|الاف|k|ريال|ر\.?س)?$/.test(t);
    const spendSaid = /اصرف|صرفي|مصروفي|ميزانيتي|مصاريفي|بالشهر|شهريا|في الشهر/.test(t);
    const aboutUnits = /(^|\s)(ال)?(ميل|اميال|نقطه|نقاط)(\s|$)/.test(t) && !spendSaid;

    // A question about cards, a bank, a trip or a balance of miles.
    if (!bare && !(spendSaid && amount != null && !aboutUnits)) {
      const draft = await knowDraft(text, null);
      if (draft) {
        res.json({ kind: "answer", ...(await knowReply(req, text, draft)) });
        return;
      }
    }

    // A monthly spend, in a number or a sentence.
    let parsed: ParsedAnswer = {
      ...readConstraints(text),
      monthlyTotal: amount,
      categories: readCategories(text),
      amounts: readCategoryAmounts(text),
      preference: readPreference(text),
    };
    if (!bare && advisorAiProvider && aiAllowed(req)) parsed = (await aiParse("free", text, {})) ?? parsed;
    const raw = parsed.monthlyTotal ?? amount;
    // «8» typed as a total almost always means thousands.
    const total = raw != null && raw > 0 && raw < 100 ? raw * 1000 : raw;
    if (total == null || total < 500 || total > 500_000) {
      res.json({ kind: "answer", answerAr: SCOPE_AR, criterionAr: null, cards: [], sources: [], suggestions: ["وش أفضل بطاقة كاش باك؟", "أي بطاقة أقل رسوم عملة برا؟", "عندي 50 ألف ميل الفرسان وين أروح؟"], askSpend: true, topic: "scope", source: "reader" });
      return;
    }
    // «أغلبها مطاعم وبقالة»: categories named without amounts get most of the spend, and the answer says so.
    const namedCats = (parsed.categories ?? []).filter((c) => (ADVISOR_CATEGORIES as string[]).includes(c));
    const amountsSaid = Object.fromEntries(Object.entries(parsed.amounts ?? {}).filter(([, v]) => (v ?? 0) > 0 && (v ?? 0) < total)) as Partial<Record<string, number>>;
    let lean: string | null = null;
    if (Object.keys(amountsSaid).length === 0 && namedCats.length > 0 && namedCats.length <= 3) {
      const each = round50((total * 0.6) / namedCats.length);
      for (const c of namedCats) amountsSaid[c] = each;
      lean = `حسبت 60% من صرفك على ${namedCats.map((c) => CATEGORY_AR[c]).join(" و")}${namedCats.length > 1 ? " بالتساوي" : ""} والباقي مصاريف عامة، لأنك ما حددت المبالغ. حدّدها مع ريال+ وتصير الأرقام أدق.`;
    }
    const { spend, mixed } = spendFrom(Math.round(total), amountsSaid);
    const preference = parsed.preference ?? "best";
    const filters = { noFee: parsed.noFee === true ? true : undefined, islamicOnly: parsed.islamicOnly === true ? true : undefined };
    const { result, picks, wallet } = await computePlan(spend, preference, filters);
    const top = picks[0] ? { name: picks[0].card.nameAr, r: picks[0].rewards } : null;
    const filterAr = [filters.noFee ? "بدون رسوم سنوية" : null, filters.islamicOnly ? "متوافقة مع الشريعة" : null].filter(Boolean).join(" و");
    const summaryAr = !top && filterAr ? `ما لقيت بطاقة ${filterAr} لهذا النوع من المكافأة.` : `${filterAr && top ? `من البطاقات اللي ${filterAr}: ` : ""}${templateSummary(result, top)}`;
    res.json({
      kind: "plan",
      spend,
      preference,
      filters,
      // Named so the visitor knows the split was ours, not theirs.
      mixAr: lean ?? (mixed ? "حسبتها على توزيع المصاريف المعتاد داخل السعودية. حدّد صرفك على كل نوع مع ريال+ وتصير الأرقام أدق." : null),
      picks,
      // More than one card only when splitting really leaves more; the split itself is shown on the Rayyan page.
      wallet: wallet && wallet.size >= 2 && (wallet.gainTwoYears ?? 0) > 0 ? { size: wallet.size, gainTwoYears: wallet.gainTwoYears } : null,
      summaryAr,
      unvaluedCount: result.unvaluedCount,
      disclaimerAr: DISCLAIMER_AR,
    });
  } catch (err) {
    next(err);
  }
});

// ------------------------------------------------------------------ «محفظتي»

const HOLDINGS_MAX_CARDS = 12;
const CardIds = z.array(z.number().int().positive()).min(1).max(HOLDINGS_MAX_CARDS);
const WalletSpend = {
  monthlyTotal: z.number().finite().min(500).max(500_000),
  /** Per kind of spending, when the visitor gave it; otherwise the usual mix is used and the answer says so. */
  amounts: z.object({ dining: Amount, groceries: Amount, fuel: Amount, online: Amount, shopping: Amount, travel: Amount, international: Amount }).partial().optional(),
  /** What the visitor wants back. It steers the wallet Rayyan builds and the card he suggests; the held cards are valued as they are. */
  preference: Preference.default("best"),
};
/** The held cards; none is allowed (18 Nov 2026): the reply then carries only the wallet suggested from nothing. */
const HeldIds = z.array(z.number().int().positive()).max(HOLDINGS_MAX_CARDS).default([]);
// islamicOnly (20 Nov 2026, Nasser's builder prompt): the visitor's answer to the first question, «وش نقارن بطاقتك
// فيه؟». With it the suggested wallet draws only from the cards the database lists as Sharia-compliant, the same rule
// as the demo's (Nasser, 20 Nov: «the database's flag»). Without it nothing changes.
// ownMoneyOnly (1 Dec 2026, the owner: «let them be able to choose only mada cards or it doesnt matter»): the cards
// suggested are debit and prepaid cards, in place of credit cards (lib/advisor/pool.ts). His own cards are valued as
// they are either way, and the two answers can be given together.
const HoldingsBody = z.object({ cardIds: HeldIds, ...WalletSpend, islamicOnly: z.boolean().optional(), ownMoneyOnly: z.boolean().optional() });

/** A card's name with its bank when the name alone does not say which bank («بطاقة بلاتينيوم الائتمانية»). */
function fullName(card: CreditCard): string {
  const bank = (card as CreditCard & { bank?: { nameAr?: string; shortNameAr?: string | null } | null }).bank;
  const short = bank?.shortNameAr || bank?.nameAr;
  return !short || card.nameAr.includes(short) ? card.nameAr : `${card.nameAr} (${short})`;
}

/**
 * The cards Rayyan may put in a wallet or suggest: personal credit cards, of the wanted kind when one is asked for.
 * `only` holds them to a visitor's answers (Sharia-compliant cards; debit and prepaid cards in place of credit ones).
 */
function poolFor(cards: CreditCard[], preference: AdvisorPreference, only: PoolOnly = {}) {
  const pool = suggestionCards(cards, only).map(toScorable);
  return preference === "best" ? pool : pool.filter((c) => rewardKind(c) === preference);
}

/**
 * The wallet Rayyan would build from nothing for a spend (a visitor with no cards): the suggested wallet with nothing
 * held, so the result, the member home and the store page show the same one. Same for every visitor with that spend
 * and that preference.
 */
async function buildBest(spend: AdvisorSpend, preference: AdvisorPreference) {
  const catalog = await advisorCatalog();
  const picked = suggestWallet([], poolFor(catalog.cards, preference), spend).cards;
  const value = valueHoldings(picked, spend);
  if (!value) return null;
  return { cardIds: picked.map((c) => c.id), net: value.net, kind: preference === "best" ? null : (value.byKind.find((k) => k.kind === preference) ?? null) };
}
const bestCache = new Map<string, { at: number; value: ReturnType<typeof buildBest> }>();
function computeBest(spend: AdvisorSpend, preference: AdvisorPreference) {
  const key = JSON.stringify([spend, preference]);
  const now = Date.now();
  const hit = bestCache.get(key);
  if (hit && now - hit.at < CATALOG_TTL_MS) return hit.value;
  const value = buildBest(spend, preference);
  bestCache.delete(key);
  bestCache.set(key, { at: now, value });
  value.catch(() => bestCache.delete(key));
  while (bestCache.size > PLAN_CACHE_SIZE) bestCache.delete(bestCache.keys().next().value!);
  return value;
}

/**
 * «المحفظة اللي نقترحها» (18 Nov 2026, Architect's update §1), as the page reads it: the suggested wallet built from
 * the held cards (lib/advisor/holdings.ts suggestWallet) and valued on the same spend; the held cards it leaves out
 * and what each costs a year; the gap (suggested minus held, after fees); and whether every card in both wallets is
 * checked by the Data Analyst («مدقّقة»), without which the page leads with the total and marks the gap «تقدير».
 */
export interface SuggestedReply {
  cardIds: number[];
  /** The new cards, in the order added, each with what it adds a year after its fee. */
  added: { cardId: number; gain: number; categoriesAr: string[] }[];
  costly: { cardId: number; costs: number }[];
  holdings: Holdings | null;
  net: number;
  /** The held wallet's net on the same spend; null with no cards held. */
  heldNet: number | null;
  /** net − heldNet; null with no cards held. */
  gap: number | null;
  checked: boolean;
}

async function suggestedFor(held: CreditCard[], pool: ReturnType<typeof poolFor>, spend: AdvisorSpend, heldValue: Holdings | null): Promise<SuggestedReply | null> {
  const s = suggestWallet(held.map(toScorable), pool, spend);
  // The cards it adds are cards he would newly apply for: their welcome offers are worked out beside the yearly figures.
  const value = s.cards.length > 0 ? valueHoldings(s.cards, spend, new Set(s.added.map((a) => a.cardId))) : null;
  if (!value && held.length === 0) return null;
  const net = value?.net ?? 0;
  const heldNet = held.length > 0 ? (heldValue?.net ?? null) : null;
  const ids = [...new Set([...held.map((c) => c.id), ...s.cards.map((c) => c.id)])];
  return {
    cardIds: s.cards.map((c) => c.id),
    added: s.added,
    costly: s.costly,
    holdings: value,
    net,
    heldNet,
    gap: heldNet == null ? null : net - heldNet,
    checked: await allChecked(ids),
  };
}

async function buildHoldings(ids: number[], spend: AdvisorSpend, preference: AdvisorPreference) {
  const catalog = await advisorCatalog();
  const held = ids.map((id) => catalog.cardById.get(id)).filter((c): c is CreditCard => c != null);
  const missingIds = ids.filter((id) => !catalog.cardById.has(id));
  const value = held.length > 0 ? valueHoldings(held.map(toScorable), spend) : null;
  const pool = poolFor(catalog.cards, preference);
  const suggested = await suggestedFor(held, pool, spend, value);
  // One wallet everywhere (18 Nov 2026): the card Rayyan names and the better wallet he speaks of are the suggested
  // wallet's, and only when it adds 200 riyals a year or more; under that no card is pushed.
  const worth = suggested != null && suggested.gap != null && suggested.gap >= SUGGEST_MIN_GAIN;
  const addition = value && worth ? (suggested.added[0] ?? null) : null;
  const best =
    value && worth && suggested.holdings
      ? { cardIds: suggested.cardIds, net: suggested.net, kind: preference === "best" ? null : (suggested.holdings.byKind.find((k) => k.kind === preference) ?? null) }
      : null;
  const opinion = value ? walletOpinion({ holdings: value, nameOf: (id) => fullName(catalog.cardById.get(id)!), addition, best, preference }) : null;
  return { value, addition, missingIds, best, opinion, suggested };
}

const holdingsCache = new Map<string, { at: number; value: ReturnType<typeof buildHoldings> }>();
function computeHoldings(ids: number[], spend: AdvisorSpend, preference: AdvisorPreference) {
  const key = JSON.stringify([ids, spend, preference]);
  const now = Date.now();
  const hit = holdingsCache.get(key);
  if (hit && now - hit.at < CATALOG_TTL_MS) return hit.value;
  const value = buildHoldings(ids, spend, preference);
  holdingsCache.delete(key);
  holdingsCache.set(key, { at: now, value });
  value.catch(() => holdingsCache.delete(key));
  while (holdingsCache.size > PLAN_CACHE_SIZE) holdingsCache.delete(holdingsCache.keys().next().value!);
  return value;
}

/** Same wallet in any order is the same wallet (and one cache entry). */
const sortedIds = (ids: number[]) => [...new Set(ids)].sort((a, b) => a - b);

router.post("/advisor/holdings", async (req, res, next) => {
  try {
    const body = HoldingsBody.parse(req.body);
    const { spend, mixed } = spendFrom(Math.round(body.monthlyTotal), body.amounts ?? {});
    const { value, addition, missingIds, best, opinion, suggested: fromAll } = await computeHoldings(sortedIds(body.cardIds), spend, body.preference);
    // His own cards are valued as they are; only what we suggest is held to his answer. The single-card addition, the
    // best wallet and the opinion's words are worked out on every card, so they are left out with this answer.
    let suggested = fromAll;
    const only: PoolOnly = { islamic: body.islamicOnly === true, ownMoney: body.ownMoneyOnly === true };
    const narrowed = only.islamic === true || only.ownMoney === true;
    if (narrowed) {
      const catalog = await advisorCatalog();
      const held = sortedIds(body.cardIds).map((id) => catalog.cardById.get(id)).filter((c): c is CreditCard => c != null);
      suggested = await suggestedFor(held, poolFor(catalog.cards, body.preference, only), spend, value);
    }
    res.json({
      spend,
      // Named so the visitor knows the split was ours, not theirs.
      mixed,
      preference: body.preference,
      islamicOnly: body.islamicOnly === true,
      ownMoneyOnly: body.ownMoneyOnly === true,
      holdings: value,
      addition: narrowed ? null : addition,
      best: narrowed ? null : best,
      suggested,
      opinionAr: narrowed ? null : (opinion?.textAr ?? null),
      missingIds,
      disclaimerAr: DISCLAIMER_AR,
    });
  } catch (err) {
    next(err);
  }
});

// Rayyan's opinion in his own words: the worked-out paragraph, reworded by the model inside the guard.
const opinionCache = new Map<string, { at: number; text: string }>();
router.post("/advisor/holdings/opinion", async (req, res, next) => {
  try {
    const body = HoldingsBody.parse(req.body);
    const ids = sortedIds(body.cardIds);
    const { spend } = spendFrom(Math.round(body.monthlyTotal), body.amounts ?? {});
    const { opinion } = await computeHoldings(ids, spend, body.preference);
    if (!opinion) {
      res.json({ opinionAr: null, source: "reader" });
      return;
    }
    const key = JSON.stringify([ids, spend, body.preference, opinion.textAr]);
    // The model's wording of the opinion is off unless ADVISOR_OPINION_WORDING=on. On the live site (14 Nov 2026) it
    // kept every number and card name and still changed what was said: «أقوى بطاقة فيها» (in the visitor's wallet)
    // became «أقوى بطاقة عندنا للي يبي استرداد نقدي» (on the whole site), and it added remarks of its own. A guard
    // can count numbers and names; it cannot check meaning. Until it can, the visitor reads the engine's own words.
    const wording = process.env.ADVISOR_OPINION_WORDING?.trim() === "on";
    const hit = wording ? opinionCache.get(key) : undefined;
    if (hit && Date.now() - hit.at < 30 * 60_000) {
      res.json({ opinionAr: hit.text, source: "ai" });
      return;
    }
    if (wording && advisorAiProvider && aiAllowed(req)) {
      const said = allowedNumbers([opinion.textAr]);
      const mine = [...extractNumbers(opinion.textAr)];
      const phrased = await aiOpinion(opinion.textAr, (text) => {
        const theirs = extractNumbers(text);
        // Nothing invented, nothing dropped, no card but the ones named.
        const invented = [...theirs].filter((n) => !said.has(n));
        const dropped = mine.filter((n) => !theirs.has(n));
        const names = opinionKept(text, opinion.names);
        // Which rule failed, so a prompt that keeps failing can be fixed (numbers only; nothing the visitor typed).
        if (invented.length > 0 || dropped.length > 0 || !names) req.log.info({ invented, dropped, names }, "advisor ai: wallet opinion guard");
        return invented.length === 0 && dropped.length === 0 && names;
      });
      if (phrased) {
        opinionCache.set(key, { at: Date.now(), text: phrased });
        while (opinionCache.size > PLAN_CACHE_SIZE) opinionCache.delete(opinionCache.keys().next().value!);
        res.json({ opinionAr: phrased, source: "ai" });
        return;
      }
    }
    res.json({ opinionAr: opinion.textAr, source: "reader" });
  } catch (err) {
    next(err);
  }
});

// «خلّ ريال+ يهندس محفظتك»: the wallet built from nothing for a spend.
router.post("/advisor/holdings/best", async (req, res, next) => {
  try {
    const body = z.object(WalletSpend).parse(req.body);
    const { spend, mixed } = spendFrom(Math.round(body.monthlyTotal), body.amounts ?? {});
    const best = await computeBest(spend, body.preference);
    res.json({ spend, mixed, preference: body.preference, cardIds: best?.cardIds ?? [], net: best?.net ?? null, kind: best?.kind ?? null });
  } catch (err) {
    next(err);
  }
});

// «النقش» (the redesign, 19 Nov 2026): the home's seal shows what a wallet built from nothing returns a year for the
// monthly spend the visitor slides to. One answer per stop of the slider, from the same engine as «صمّم محفظتي»
// (the usual mix of spending, the «best» preference), so the home never shows a figure the wallet would not.
const CURVE = { min: 1000, max: 30000, step: 500 } as const;
const CURVE_TTL_MS = 10 * 60_000;
type CurvePoints = { monthly: number; net: number | null }[];
let curveGood: { at: number; points: CurvePoints } | null = null;
let curveRun: Promise<CurvePoints> | null = null;
function runCurve(): Promise<CurvePoints> {
  if (!curveRun) {
    curveRun = (async () => {
      const points: CurvePoints = [];
      for (let monthly = CURVE.min; monthly <= CURVE.max; monthly += CURVE.step) {
        const best = await buildBest(spendFrom(monthly, {}).spend, "best");
        points.push({ monthly, net: best?.net == null ? null : Math.round(best.net) });
      }
      curveGood = { at: Date.now(), points };
      return points;
    })().finally(() => {
      curveRun = null;
    });
  }
  return curveRun;
}
/** The last good answer at once; when it is older than ten minutes a fresh one is worked out behind it. */
function estimateCurve(): Promise<CurvePoints> {
  if (!curveGood) return runCurve();
  if (Date.now() - curveGood.at > CURVE_TTL_MS) void runCurve().catch(() => {});
  return Promise.resolve(curveGood.points);
}
/** Called once after the server opens its door, so the first visitor's seal has its figure. */
export function warmEstimateCurve(): Promise<number> {
  return runCurve().then((points) => points.length);
}
router.get("/advisor/estimate-curve", async (_req, res, next) => {
  try {
    const points = await estimateCurve();
    res.setHeader("Cache-Control", "public, max-age=600");
    res.json({ ...CURVE, points });
  } catch (err) {
    next(err);
  }
});

// «عروض على بطاقاتك»: what the banks publish for the held cards (see lib/advisor/offers.ts).
// ------------------------------------------------------------------ the investor demo (/demo), 20 Nov 2026
/**
 * The demo's one engine call (Nasser's brief, rule 6: «one engine for every card number»). It is the wallet engine
 * above, unchanged: the held cards valued on the spend, and the wallet suggested from them. The one thing it adds
 * is the visitor's answer to «وش نقارن بطاقتك فيه؟»: with islamicOnly the pool the suggestion draws from holds only
 * cards the bank lists as Sharia-compliant (rule 8). Nothing is stored; no existing route changed.
 */
/** islamicBy: «card» keeps the cards the database lists as Sharia-compliant (what /cards shows today); «bank» is
 * stricter and keeps only such cards from banks listed as Islamic. The sample file chooses; «card» is the default. */
const DemoHoldingsBody = z.object({ cardIds: HeldIds, ...WalletSpend, islamicOnly: z.boolean().default(false), islamicBy: z.enum(["card", "bank"]).default("card") });
router.post("/advisor/demo/holdings", async (req, res, next) => {
  try {
    const body = DemoHoldingsBody.parse(req.body);
    const { spend } = spendFrom(Math.round(body.monthlyTotal), body.amounts ?? {});
    const catalog = await advisorCatalog();
    const ids = sortedIds(body.cardIds);
    const held = ids.map((id) => catalog.cardById.get(id)).filter((c): c is CreditCard => c != null);
    const value = held.length > 0 ? valueHoldings(held.map(toScorable), spend) : null;
    const bankIslamic = (c: CreditCard) => (c as CreditCard & { bank?: { isIslamic?: boolean | null } | null }).bank?.isIslamic === true;
    const from = body.islamicOnly ? catalog.cards.filter((c) => c.isIslamic === true && (body.islamicBy === "card" || bankIslamic(c))) : catalog.cards;
    const suggested = await suggestedFor(held, poolFor(from, body.preference), spend, value);
    res.json({ spend, islamicOnly: body.islamicOnly, islamicBy: body.islamicBy, holdings: value, suggested, disclaimerAr: DISCLAIMER_AR });
  } catch (err) {
    next(err);
  }
});

router.post("/advisor/holdings/offers", async (req, res, next) => {
  try {
    const { cardIds } = z.object({ cardIds: CardIds }).parse(req.body);
    const catalog = await advisorCatalog();
    const held = sortedIds(cardIds)
      .map((id) => catalog.cardById.get(id))
      .filter((c): c is CreditCard => c != null);
    res.json(offersForWallet(held.map(offerCard), new Date()));
  } catch (err) {
    next(err);
  }
});

// The home offers box (copy release, 19 Nov 2026): how many live offers, from how many banks.
router.get("/advisor/offers/summary", (_req, res) => {
  res.setHeader("Cache-Control", "public, max-age=600");
  res.json(liveOffersSummary(new Date()));
});

// The public offers page: every live offer the banks publish, with each bank's name as the site writes it.
router.get("/advisor/offers", async (_req, res, next) => {
  try {
    const catalog = await advisorCatalog();
    const names = new Map<string, string>();
    for (const card of catalog.cardById.values()) {
      const bank = (card as CreditCard & { bank?: { slug?: string; nameAr?: string; shortNameAr?: string | null } | null }).bank;
      if (bank?.slug && !names.has(bank.slug)) names.set(bank.slug, bank.shortNameAr || bank.nameAr || bank.slug);
    }
    res.setHeader("Cache-Control", "public, max-age=600");
    const reply = liveOffers(names, new Date());
    // «أفضل البطاقات للخصومات» at the top of the page (18 Nov 2026): the catalogue's cards against the same live offers.
    const faces = [...catalog.cardById.values()].map(offerCardFace);
    res.json({ ...reply, bestCards: bestOfferCards(faces, reply.offers) });
  } catch (err) {
    next(err);
  }
});

function offerCard(card: CreditCard): OfferCard {
  const bank = (card as CreditCard & { bank?: { slug?: string; nameAr?: string } | null }).bank;
  return { id: card.id, bankSlug: bank?.slug ?? "", bankNameAr: bank?.nameAr ?? "", network: card.network ?? null, credit: isPersonalCreditCard(card) };
}

function offerCardFace(card: CreditCard): OfferCardFace {
  const bank = (card as CreditCard & { bank?: { shortNameAr?: string | null; logoUrl?: string | null; brandColor?: string | null } | null }).bank;
  return {
    ...offerCard(card),
    slug: card.slug,
    nameAr: card.nameAr,
    imageUrl: card.imageUrl ?? null,
    cardArtColor: card.cardArtColor ?? null,
    tier: (card as CreditCard & { tier?: string | null }).tier ?? null,
    annualFee: card.annualFee ?? null,
    bank: { shortNameAr: bank?.shortNameAr ?? null, logoUrl: bank?.logoUrl ?? null, brandColor: bank?.brandColor ?? null },
  };
}

export default router;
