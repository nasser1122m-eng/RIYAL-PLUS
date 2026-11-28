/**
 * «ريال+» — the language layer. The model never picks a card and never states a number of its own:
 *   parse()  turns what the visitor typed into structured answers (spend amounts, categories, preference);
 *   phrase() writes two short Saudi-dialect lines about results the engine already computed, and is
 *            rejected (template used instead) if it mentions any number the engine did not give it;
 *   answer() answers a follow-up question using only the facts of the cards on screen, same number check.
 *
 *   statement() gives a second opinion on shops' names from a bank statement: a kind of spending for each, and
 *            whether the company sells a subscription or sends a bill. Names in, labels out; never a number.
 *
 * Provider: ANTHROPIC_API_KEY (Claude) first, else OPENAI_API_KEY. With neither, every call returns null
 * and the page runs on buttons and the built-in number reader.
 */
import { openai, isOpenAiConfigured } from "@workspace/integrations-openai-ai-server";
import { z } from "zod";
import { logger } from "../logger";
import { extractNumbers, normalizeDigits } from "../../ai/llm";
import { DEFAULT_MODEL } from "../../ai/registry";
import { STATEMENT_SYSTEM, readVerdicts, statementPrompt, type StatementVerdict } from "./statement";

const anthropicKey = process.env.ANTHROPIC_API_KEY?.trim() || null;
const ANTHROPIC_MODEL = process.env.ADVISOR_ANTHROPIC_MODEL?.trim() || "claude-haiku-5-5";
const OPENAI_MODEL = process.env.ADVISOR_OPENAI_MODEL?.trim() || DEFAULT_MODEL;

export const advisorAiProvider: "anthropic" | "openai" | null = anthropicKey ? "anthropic" : isOpenAiConfigured ? "openai" : null;

const PERSONA = [
  "أنت «ريال+»، مساعد الموقع السعودي لمقارنة البطاقات الائتمانية.",
  "تتكلم بلهجة سعودية بيضاء، ودود ومختصر جداً: جملة أو جملتين بالكثير، بدون إيموجي وبدون مقدمات.",
  "ما تسأل عن الراتب أبداً، ولا تعطي نصيحة ائتمانية أو قانونية، ولا تخترع أي رقم أو بطاقة أو بنك.",
].join("\n");

async function complete(system: string, user: string, maxTokens: number, json: boolean): Promise<string | null> {
  if (!advisorAiProvider) return null;
  const started = Date.now();
  try {
    if (advisorAiProvider === "anthropic") {
      // These are short rewording and reading jobs. The model thinks by default and its thinking counts against
      // max_tokens, so with a small limit an answer could end inside the thinking with no text at all (seen on the
      // live site, 14 Nov 2026: stop_reason max_tokens, blocks ["thinking"]). Thinking is turned off; if a model
      // refuses that field, the same request goes once more without it and with room to think.
      const ask = (thinkingOff: boolean) =>
        fetch("https://api.anthropic.com/v1/messages", {
          method: "POST",
          headers: { "content-type": "application/json", "x-api-key": anthropicKey!, "anthropic-version": "2023-06-01" },
          body: JSON.stringify({
            model: ANTHROPIC_MODEL,
            max_tokens: thinkingOff ? maxTokens : maxTokens + 2000,
            ...(thinkingOff ? { thinking: { type: "disabled" } } : {}),
            system: json ? `${system}\n\nأجب بكائن JSON واحد فقط دون أي نص خارجه.` : system,
            messages: [{ role: "user", content: user }],
          }),
          signal: AbortSignal.timeout(15_000),
        });
      let res = await ask(true);
      if (res.status === 400) {
        logger.warn({ ms: Date.now() - started }, "advisor ai: thinking could not be turned off, asking again with it on");
        res = await ask(false);
      }
      if (!res.ok) {
        // The error body names the cause (bad key, no credit, unknown model) and never holds the key.
        const body = (await res.json().catch(() => null)) as { error?: { type?: string; message?: string } } | null;
        logger.warn({ status: res.status, type: body?.error?.type, message: body?.error?.message?.slice(0, 200), ms: Date.now() - started }, "advisor ai: anthropic error");
        return null;
      }
      const body = (await res.json()) as { content?: { type: string; text?: string }[]; stop_reason?: string };
      // Why an answer ended anywhere but its own end (length limit, a refusal) is worth a line in the log.
      if (body.stop_reason && body.stop_reason !== "end_turn") logger.info({ stop: body.stop_reason, blocks: body.content?.map((c) => c.type) }, "advisor ai: stopped early");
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

// ---------------------------------------------- built-in reader (no AI): see reader.ts

export { readAmount, readCategories, readCategoryAmounts, readConstraints, readGroups, readPreference, isQuestion } from "./reader";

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

/**
 * Rephrase an answer Rayyan already worked out from the catalogue. `keep` is the guard (numbers, card
 * names, a card's own figures): wording that fails it is dropped and the worked-out answer is used as is.
 */
export async function aiKnow(question: string, draft: { factsAr: string; fullAr: string; criterionAr: string | null }, keep: (text: string) => boolean): Promise<string | null> {
  const text = await complete(
    [
      PERSONA,
      "جاوب سؤال الزائر من «الحقائق» و«الجواب المحسوب» فقط:",
      "- ابدأ بالجواب المباشر على سؤاله (نعم أو لا، أو اسم البطاقة)، ثم السبب باختصار.",
      "- اكتب اسم كل بطاقة بين «» كما هو في الحقائق تماماً، ومعه اسم البنك.",
      "- انسخ كل رقم كما هو مع بطاقته. لا تنقل رقم بطاقة لبطاقة ثانية، ولا تحسب رقم جديد.",
      "- لو قلت «أفضل» أو «أقل» اذكر على أي أساس، من سطر «المعيار».",
      "- لو المعلومة مو في الحقائق قل إنها مو عندنا وانصحه يتأكد من البنك.",
      "- البطاقات نفسها معروضة للزائر تحت جوابك مع أرقامها، فلا تسردها كلها. لو فيه ترتيب (سطر «المعيار») سمِّ الأولى وقل ليش؛ ولو ما فيه ترتيب لا تختر بطاقة «أولى» ولا تنصح بوحدة.",
      "- سطرين إلى ثلاثة أسطر قصيرة، ستين كلمة بالكثير، بدون ترقيم وبدون رموز.",
    ].join("\n"),
    `المعيار: ${draft.criterionAr ?? "لا يوجد ترتيب"}\nالحقائق:\n${draft.factsAr}\n\nالجواب المحسوب:\n${draft.fullAr}\n\nسؤال الزائر: «${question.slice(0, 400)}»`,
    420,
    false,
  );
  if (!text) return null;
  const clean = text.replace(/[*_#`]/g, "").replace(/\n{2,}/g, "\n").trim();
  if (clean.length === 0 || clean.length > 700) {
    logger.info({ chars: clean.length }, "advisor ai: wording dropped, empty or too long");
    return null;
  }
  if (!keep(clean)) {
    logger.info({ chars: clean.length }, "advisor ai: wording dropped by the guard");
    return null;
  }
  return clean;
}

/**
 * Reword Rayyan's opinion on a wallet («محفظتي»). The opinion is already worked out, figure by figure;
 * the model only says it the way a friend would. `keep` is the guard: wording that drops or changes a
 * number, or names a card the opinion did not, is thrown away and the worked-out text is shown.
 *
 * This call has its own instructions instead of PERSONA: PERSONA asks for one or two very short lines,
 * and a model that obeys it drops figures the visitor needs (seen on the live site, 14 Nov 2026).
 */
const OPINION_SYSTEM = [
  "أنت «ريال+»، مساعد الموقع السعودي لمقارنة البطاقات الائتمانية. تتكلم بلهجة سعودية بيضاء، ودود، بدون إيموجي وبدون مقدمات.",
  "ما تذكر الراتب أبداً، ولا تخترع أي رقم أو بطاقة أو بنك.",
  "المطلوب: أعد كتابة الفقرة اللي يرسلها لك المستخدم بأسلوبك كأنك تكلّم صاحبك، جملة مقابل جملة وبنفس الترتيب.",
  "- كل رقم في الفقرة لازم يظهر في كتابتك كما هو بالضبط، بنفس الخانات والفواصل، ولا تكتب أي رقم غير أرقامها ولا تكتب رقم بالحروف.",
  "- كل اسم بطاقة بين «» انسخه كما هو بين «»، ولا تضع بين «» أي شي غير أسماء البطاقات.",
  "- لا تحذف جملة ولا معلومة، ولا تضيف جملة ولا نصيحة من عندك.",
  "- «فيها» و«محفظتك» تعني بطاقات المستخدم هو. لا تبدّلها بـ«عندنا»: «عندنا» تعني كل بطاقات الموقع، وتُكتب فقط في الجملة اللي وردت فيها.",
  "- اكتب الفقرة فقط، بدون عنوان وبدون ترقيم وبدون رموز.",
].join("\n");

export async function aiOpinion(opinionAr: string, keep: (text: string) => boolean): Promise<string | null> {
  const text = await complete(OPINION_SYSTEM, opinionAr, 600, false);
  if (!text) return null;
  const clean = text.replace(/[*_#`]/g, "").replace(/\s*\n+\s*/g, " ").trim();
  // «عندنا» means every card on the site, «فيها» the visitor's own cards. Wording that says «عندنا» more often than
  // the opinion did has moved a claim from his wallet to the whole site (seen live: «أقوى بطاقة عندنا»).
  const ours = (t: string) => (t.match(/عندنا/g) ?? []).length;
  if (clean.length === 0 || clean.length > 900 || ours(clean) > ours(opinionAr) || !keep(clean)) {
    // The start of what was dropped: the model's wording of figures and card names, nothing a visitor typed.
    logger.info({ chars: clean.length, of: opinionAr.length, said: clean.slice(0, 160) }, "advisor ai: wallet opinion wording dropped");
    return null;
  }
  return clean;
}

// ------------------------------------------------------------------ statement

/**
 * A second opinion on the shops' names of a statement (./statement.ts has the rules and the instructions). Null when
 * no model is connected or it did not answer: the website then keeps to its own rules.
 */
export async function aiStatement(names: string[]): Promise<StatementVerdict[] | null> {
  const list = statementPrompt(names);
  if (!list) return [];
  const raw = await complete(STATEMENT_SYSTEM, list, 2200, true);
  return raw ? readVerdicts(jsonFrom(raw), names.length) : null;
}
