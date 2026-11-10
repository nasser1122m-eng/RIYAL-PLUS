import { Router, type IRouter, type Request } from "express";
import { z } from "zod";
import type { CreditCard } from "@workspace/api-zod";
import { isPersonalCreditCard, loadCatalog } from "../lib/catalog";
import { DISCLAIMER_AR } from "../lib/scoring";
import { toScorable } from "./cards";
import { advise, ADVISOR_CATEGORIES, type AdvisorResult, type AdvisorSpend, type CardRewards } from "../lib/advisor/rewards";
import {
  advisorAiProvider,
  aiAnswer,
  aiParse,
  aiPhrase,
  allowedNumbers,
  readAmount,
  readCategories,
  readCategoryAmounts,
  readConstraints,
  readPreference,
  type ParsedAnswer,
} from "../lib/advisor/ai";
import { ruleAnswer } from "../lib/advisor/answer";
import { adviseWallet, walletSummary } from "../lib/advisor/wallet";

/**
 * «ريّان» — the conversational wallet designer.
 *   GET  /advisor/status  whether the language model is connected
 *   POST /advisor/parse   read a typed answer (model when connected, built-in reader otherwise)
 *   POST /advisor/plan    the engine's picks + a short summary
 *   POST /advisor/ask     a follow-up question about the cards on screen (model only)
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

router.get("/advisor/status", (_req, res) => {
  res.json({ ai: advisorAiProvider != null });
});

const ParseBody = z.object({
  step: z.enum(["total", "categories", "amount", "preference", "free"]),
  text: z.string().trim().min(1).max(500),
  context: z.record(z.unknown()).optional(),
});

router.post("/advisor/parse", async (req, res, next) => {
  try {
    const body = ParseBody.parse(req.body);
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
};

function face(card: CreditCard): CardFace {
  const bank = (card as CreditCard & { bank?: { nameAr?: string } | null }).bank;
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

export default router;
