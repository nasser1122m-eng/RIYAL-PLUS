/**
 * «ريّان» — the language layer. The model never picks a card and never states a number of its own:
 *   parse()  turns what the visitor typed into structured answers (spend amounts, categories, preference);
 *   phrase() writes two short Saudi-dialect lines about results the engine already computed, and is
 *            rejected (template used instead) if it mentions any number the engine did not give it;
 *   answer() answers a follow-up question using only the facts of the cards on screen, same number check.
 *
 * Provider: ANTHROPIC_API_KEY (Claude) first, else OPENAI_API_KEY. With neither, every call returns null
 * and the page runs on buttons and the built-in number reader.
 */
import { openai, isOpenAiConfigured } from "@workspace/integrations-openai-ai-server";
import { z } from "zod";
import { logger } from "../logger";
import { extractNumbers, normalizeDigits } from "../../ai/llm";
import { DEFAULT_MODEL } from "../../ai/registry";

const anthropicKey = process.env.ANTHROPIC_API_KEY?.trim() || null;
const ANTHROPIC_MODEL = process.env.ADVISOR_ANTHROPIC_MODEL?.trim() || "claude-haiku-5-5";
const OPENAI_MODEL = process.env.ADVISOR_OPENAI_MODEL?.trim() || DEFAULT_MODEL;

export const advisorAiProvider: "anthropic" | "openai" | null = anthropicKey ? "anthropic" : isOpenAiConfigured ? "openai" : null;

const PERSONA = [
  "أنت «ريّان»، مساعد موقع ريال+ السعودي لمقارنة البطاقات الائتمانية.",
  "تتكلم بلهجة سعودية بيضاء، ودود ومختصر جداً: جملة أو جملتين بالكثير، بدون إيموجي وبدون مقدمات.",
  "ما تسأل عن الراتب أبداً، ولا تعطي نصيحة ائتمانية أو قانونية، ولا تخترع أي رقم أو بطاقة أو بنك.",
].join("\n");

async function complete(system: string, user: string, maxTokens: number, json: boolean): Promise<string | null> {
  if (!advisorAiProvider) return null;
  const started = Date.now();
  try {
    if (advisorAiProvider === "anthropic") {
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: { "content-type": "application/json", "x-api-key": anthropicKey!, "anthropic-version": "2023-06-01" },
        body: JSON.stringify({
          model: ANTHROPIC_MODEL,
          max_tokens: maxTokens,
          system: json ? `${system}\n\nأجب بكائن JSON واحد فقط دون أي نص خارجه.` : system,
          messages: [{ role: "user", content: user }],
        }),
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok) {
        logger.warn({ status: res.status, ms: Date.now() - started }, "advisor ai: anthropic error");
        return null;
      }
      const body = (await res.json()) as { content?: { type: string; text?: string }[] };
      return body.content?.filter((c) => c.type === "text").map((c) => c.text ?? "").join("").trim() || null;
    }
    const completion = await openai.chat.completions.create(
      {
        model: OPENAI_MODEL,
        max_completion_tokens: maxTokens,
        ...(json ? { response_format: { type: "json_object" as const } } : {}),
        messages: [
          { role: "system", content: json ? `${system}\n\nأجب بكائن JSON واحد فقط دون أي نص خارجه.` : system },
          { role: "user", content: user },
        ],
      },
      { timeout: 15_000 },
    );
    return completion.choices[0]?.message?.content?.trim() || null;
  } catch (err) {
    logger.warn({ err: (err as Error).message, ms: Date.now() - started }, "advisor ai: call failed");
    return null;
  } finally {
    logger.info({ provider: advisorAiProvider, ms: Date.now() - started }, "advisor ai call");
  }
}

function jsonFrom(text: string | null): unknown {
  if (!text) return null;
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(text.slice(start, end + 1));
  } catch {
    return null;
  }
}

// ------------------------------------------------------------------ parse

export type AdvisorStep = "total" | "categories" | "amount" | "preference" | "free";

const CATEGORY_KEYS = ["dining", "groceries", "fuel", "online", "shopping", "travel", "international"] as const;

export const ParsedAnswer = z.object({
  monthlyTotal: z.number().nonnegative().max(1_000_000).nullable().optional(),
  categories: z.array(z.enum(CATEGORY_KEYS)).optional(),
  amounts: z.record(z.enum(CATEGORY_KEYS), z.number().nonnegative().max(1_000_000)).optional(),
  preference: z.enum(["cash", "miles", "points", "best"]).nullable().optional(),
  /** Conditions the visitor puts on the card: no annual fee, Sharia-compliant only. */
  noFee: z.boolean().optional(),
  islamicOnly: z.boolean().optional(),
  walletSize: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
  groups: z.array(z.array(z.enum([...CATEGORY_KEYS, "other"]))).optional(),
  /** One short line when the answer was unclear. */
  clarifyAr: z.string().max(200).nullable().optional(),
});
export type ParsedAnswer = z.infer<typeof ParsedAnswer>;

const PARSE_GUIDE = [
  "حوّل رد الزائر إلى JSON بهذه المفاتيح (اترك أي مفتاح ما ذكره):",
  "monthlyTotal: مجموع صرفه الشهري بالريال (رقم).",
  `categories: مصاريفه الرئيسية من: ${CATEGORY_KEYS.join(", ")} (مطاعم وكافيهات=dining، بقالة/سوبرماركت=groceries، بنزين=fuel، أونلاين/تطبيقات توصيل/أمازون=online، ملابس/مولات=shopping، طيران/فنادق/حجوزات=travel، صرف برا السعودية/سفر بالخارج=international).`,
  "amounts: مبلغ شهري بالريال لكل فئة ذكر رقمها.",
  "preference: cash للكاش باك، miles للأميال والسفر، points للنقاط، best لو قال الأفضل أو ما يفرق.",
  "noFee: true لو طلب بطاقة بدون رسوم سنوية (مجانية).",
  "islamicOnly: true لو طلب بطاقة إسلامية أو متوافقة مع الشريعة.",
  "walletSize: 1 لو قال يبي بطاقة وحدة بس، 2 لو طلب بطاقتين، 3 لو طلب ثلاث بطاقات.",
  "groups: لو حدد وش يدفع في كل بطاقة (مثل «وحدة للمطاعم ووحدة للسفر») مصفوفة مجموعات فئات، مجموعة لكل بطاقة.",
  "clarifyAr: سطر قصير يطلب توضيح لو ما فهمت الرقم.",
  "الأرقام بالكلام السعودي: ألف=1000، ألفين=2000، ثلاث آلاف=3000، عشرة آلاف=10000، خمسمية=500، ألف ونص=1500. لو قال «بالسنة» اقسم على 12.",
].join("\n");

export async function aiParse(step: AdvisorStep, text: string, context: Record<string, unknown>): Promise<ParsedAnswer | null> {
  const raw = await complete(
    `${PERSONA}\n\n${PARSE_GUIDE}`,
    `السؤال الحالي: ${step}\nسياق: ${JSON.stringify(context)}\nرد الزائر: «${text.slice(0, 400)}»`,
    300,
    true,
  );
  const parsed = ParsedAnswer.safeParse(jsonFrom(raw));
  return parsed.success ? parsed.data : null;
}

// ---------------------------------------------- built-in reader (no AI)

const WORD_NUMBERS: [RegExp, number][] = [
  [/عشرين\s*ألف|عشرين\s*الف/, 20000],
  [/خمسطعش\s*ألف|خمسة\s*عشر\s*ألف/, 15000],
  [/عشر(?:ة)?\s*(?:آلاف|الاف)/, 10000],
  [/ثمان(?:ية)?\s*(?:آلاف|الاف)/, 8000],
  [/سبع(?:ة)?\s*(?:آلاف|الاف)/, 7000],
  [/ست(?:ة)?\s*(?:آلاف|الاف)/, 6000],
  [/خمس(?:ة)?\s*(?:آلاف|الاف)/, 5000],
  [/أربع(?:ة)?\s*(?:آلاف|الاف)|اربع(?:ة)?\s*(?:آلاف|الاف)/, 4000],
  [/ثلاث(?:ة)?\s*(?:آلاف|الاف)|ثلاثة\s*الاف/, 3000],
  [/ألفين|الفين/, 2000],
  [/ألف\s*و\s*نص|الف\s*و\s*نص/, 1500],
  [/ألف|الف/, 1000],
  [/خمسمية|خمسمائة/, 500],
];

/** The first amount in a short answer: digits («2,000», «٢٠٠٠», «2k», «2 ألف») or common Saudi number words. */
export function readAmount(text: string): number | null {
  const t = normalizeDigits(text).toLowerCase();
  const thousand = /(\d+(?:\.\d+)?)\s*(?:k|ألف|الف|آلاف|الاف)/.exec(t);
  if (thousand) return Math.round(Number(thousand[1]) * 1000);
  const digits = /(\d+(?:\.\d+)?)/.exec(t);
  if (digits) {
    const n = Number(digits[1]);
    return /بالسنة|سنوي/.test(t) ? Math.round(n / 12) : n;
  }
  for (const [re, n] of WORD_NUMBERS) if (re.test(t)) return n;
  return null;
}

const CATEGORY_WORDS: [RegExp, (typeof CATEGORY_KEYS)[number]][] = [
  [/مطعم|مطاعم|كافيه|قهوة|كوفي/, "dining"],
  [/بقال|سوبر|ماركت|تموينات|هايبر/, "groceries"],
  [/بنزين|وقود|محط/, "fuel"],
  [/اونلاين|أونلاين|انترنت|إنترنت|توصيل|امازون|أمازون|نون/, "online"],
  [/ملابس|مول|تسوق|تسوّق|شوبنق/, "shopping"],
  [/طيران|فندق|فنادق|حجز|حجوزات/, "travel"],
  [/برا|بره|خارج|الخارج|دولي|سفر/, "international"],
];

export function readCategories(text: string): (typeof CATEGORY_KEYS)[number][] {
  const out = new Set<(typeof CATEGORY_KEYS)[number]>();
  for (const [re, key] of CATEGORY_WORDS) if (re.test(text)) out.add(key);
  return [...out];
}

/** Conditions on the card itself, read from a free sentence. */
/**
 * «وحدة للمطاعم والبقالة ووحدة للسفر» → [[dining, groceries], [travel, international]]: the categories the
 * visitor wants on each card. Only returned when at least two cards get their own categories.
 */
export function readGroups(text: string): ((typeof CATEGORY_KEYS)[number] | "other")[][] | undefined {
  const t = text.replace(/[إأآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي");
  const parts = t.split(/واحده|وحده|بطاقه(?!تين)|الثانيه|ثانيه|الثالثه|ثالثه|الاولى|الاولي|الاول/).slice(1);
  const groups = parts
    .map((part) => {
      const cats = new Set<(typeof CATEGORY_KEYS)[number] | "other">(readCategories(part));
      // «ووحدة للباقي»: everything not named for another card.
      if (/الباقي|باقي|كل شي ثاني|الثاني كله|البقيه/.test(part)) cats.add("other");
      // «التسوق اونلاين» is online shopping, not malls.
      if (/تسوق ?(اون ?لاين|الكتروني)/.test(part) && !/ملابس|مول/.test(part)) cats.delete("shopping");
      if (/سفر|سفريات|طيران/.test(part)) {
        cats.add("travel");
        cats.add("international");
      }
      return [...cats];
    })
    .filter((g) => g.length > 0);
  // A category named twice stays with the first card that named it.
  const seen = new Set<string>();
  const clean = groups.map((g) => g.filter((c) => !seen.has(c) && (seen.add(c), true))).filter((g) => g.length > 0);
  return clean.length >= 2 ? clean.slice(0, 3) : undefined;
}

export function readConstraints(text: string): { noFee?: true; islamicOnly?: true; walletSize?: 1 | 2 | 3; groups?: ((typeof CATEGORY_KEYS)[number] | "other")[][] } {
  const t = text.replace(/[إأآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي");
  const out: { noFee?: true; islamicOnly?: true; walletSize?: 1 | 2 | 3; groups?: ((typeof CATEGORY_KEYS)[number] | "other")[][] } = {};
  if (/بطاقه وحده بس|وحده بس|بس وحده|ما (ابي|ابغي|ابغى) اكثر من بطاقه/.test(t)) out.walletSize = 1;
  else if (/(ثلاث|ثلاثه|3|٣) ?بطاقات|ثلاث بطايق/.test(t)) out.walletSize = 3;
  else if (/بطاقتين|ثنتين|اكثر من بطاقه/.test(t)) out.walletSize = 2;
  const groups = readGroups(text);
  if (groups) {
    out.groups = groups;
    out.walletSize = groups.length as 2 | 3;
  }
  if (/مجاني|ببلاش|بلاش رسوم|بدون رسوم|بلا رسوم|ما فيها رسوم|مافيها رسوم|ما عليها رسوم|ماعليها رسوم|رسومها صفر|رسوم صفر|بدون اشتراك/.test(t)) out.noFee = true;
  if (/اسلاميه|اسلامي|شرعيه|شرعي|متوافقه مع الشريعه|حلال/.test(t)) out.islamicOnly = true;
  return out;
}

export function readPreference(text: string): "cash" | "miles" | "points" | "best" | null {
  if (/كاش|نقدي|فلوس/.test(text)) return "cash";
  if (/ميل|أميال|اميال|سفر|طيران/.test(text)) return "miles";
  if (/نقاط|نقطة/.test(text)) return "points";
  if (/أفضل|افضل|ما يفرق|مايفرق|أي شي|اي شي/.test(text)) return "best";
  return null;
}

// ------------------------------------------------------------------ phrase / answer

/** Reject a model line that states any number not in `allowed`. */
function numbersAllowed(text: string, allowed: Set<string>): boolean {
  for (const n of extractNumbers(text)) if (!allowed.has(n)) return false;
  return true;
}

export function allowedNumbers(values: (number | string | null | undefined)[]): Set<string> {
  const out = new Set<string>();
  for (const v of values) {
    if (v == null) continue;
    for (const n of extractNumbers(typeof v === "number" ? String(v) : v)) out.add(n);
  }
  // Ordinals and counts Rayyan may say on his own.
  for (const n of ["1", "2", "3", "12"]) out.add(n);
  return out;
}

export async function aiPhrase(factsAr: string, allowed: Set<string>): Promise<string | null> {
  const text = await complete(
    `${PERSONA}\nاكتب سطرين بالكثير يلخصون النتيجة للزائر. استخدم الأرقام كما هي فقط، ولا تضيف رقم من عندك.`,
    factsAr,
    220,
    false,
  );
  if (!text) return null;
  const clean = text.replace(/[*_#`]/g, "").trim();
  return clean.length > 0 && clean.length <= 400 && numbersAllowed(clean, allowed) ? clean : null;
}

export async function aiAnswer(question: string, factsAr: string, allowed: Set<string>): Promise<string | null> {
  const text = await complete(
    `${PERSONA}\nجاوب سؤال الزائر عن البطاقات المعروضة فقط، من الحقائق المعطاة. لو الجواب مو موجود في الحقائق قل إنك ما تعرف وانصحه يتأكد من البنك. سطرين بالكثير.`,
    `الحقائق:\n${factsAr}\n\nسؤال الزائر: «${question.slice(0, 400)}»`,
    260,
    false,
  );
  if (!text) return null;
  const clean = text.replace(/[*_#`]/g, "").trim();
  return clean.length > 0 && clean.length <= 500 && numbersAllowed(clean, allowed) ? clean : null;
}
