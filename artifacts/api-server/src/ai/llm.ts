/**
 * Thin wrapper around the OpenAI client (Replit AI Integrations proxy) that
 * always asks for a JSON object and validates it with a Zod schema.
 *
 * Every agent call goes through here so retries, model selection, token
 * limits and logging live in one place. No API keys touch agent code.
 */
import { openai } from "@workspace/integrations-openai-ai-server";
import pRetry from "p-retry";
import type { z } from "zod";
import { logger } from "../lib/logger";
import { DEFAULT_MODEL } from "./registry";

export class LlmOutputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LlmOutputError";
  }
}

export interface StructuredCompletionOptions<T> {
  /** Zod schema describing the JSON object the model must return. */
  schema: z.ZodType<T>;
  system: string;
  user: string;
  model?: string;
  maxOutputTokens?: number;
  /** Purpose tag for logs / cost tracking, e.g. "extract:card". */
  purpose: string;
}

export interface StructuredCompletionResult<T> {
  data: T;
  model: string;
  inputTokens: number;
  outputTokens: number;
}

function parseJsonObject(text: string): unknown {
  const trimmed = text.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    // Some models wrap JSON in a code fence despite json_object mode.
    const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenced?.[1]) return JSON.parse(fenced[1]);
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start >= 0 && end > start) return JSON.parse(trimmed.slice(start, end + 1));
    throw new LlmOutputError("Model did not return JSON");
  }
}

/**
 * Ask the model for a JSON object and validate it. Retries transient API
 * errors and one round of schema violations (the second attempt includes the
 * validation error so the model can correct itself).
 */
export async function structuredCompletion<T>(
  opts: StructuredCompletionOptions<T>,
): Promise<StructuredCompletionResult<T>> {
  const model = opts.model ?? DEFAULT_MODEL;
  let repairHint = "";

  return pRetry(
    async () => {
      const started = Date.now();
      const completion = await openai.chat.completions.create({
        model,
        max_completion_tokens: opts.maxOutputTokens ?? 8192,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: `${opts.system}\n\nأجب بكائن JSON واحد فقط دون أي نص خارجه.` },
          { role: "user", content: repairHint ? `${opts.user}\n\n${repairHint}` : opts.user },
        ],
      });
      const text = completion.choices[0]?.message?.content ?? "";
      const raw = parseJsonObject(text);
      const parsed = opts.schema.safeParse(raw);
      if (!parsed.success) {
        repairHint = `الرد السابق لم يطابق المخطط المطلوب. الأخطاء: ${parsed.error.issues
          .map((i) => `${i.path.join(".")}: ${i.message}`)
          .join("; ")}. أعد الإجابة بكائن JSON صحيح.`;
        throw new LlmOutputError(`Schema mismatch: ${parsed.error.issues[0]?.message ?? "unknown"}`);
      }
      logger.info(
        {
          purpose: opts.purpose,
          model,
          ms: Date.now() - started,
          inputTokens: completion.usage?.prompt_tokens,
          outputTokens: completion.usage?.completion_tokens,
        },
        "llm call",
      );
      return {
        data: parsed.data,
        model,
        inputTokens: completion.usage?.prompt_tokens ?? 0,
        outputTokens: completion.usage?.completion_tokens ?? 0,
      };
    },
    {
      retries: 2,
      minTimeout: 1500,
      factor: 2,
      onFailedAttempt: ({ error, attemptNumber }) => {
        logger.warn({ purpose: opts.purpose, attempt: attemptNumber, err: error.message }, "llm attempt failed");
      },
    },
  );
}

// ------------------------------------------------------------------ digit guard

const ARABIC_INDIC = /[\u0660-\u0669\u06F0-\u06F9]/g;

/** Normalise Arabic-Indic digits, thousands separators and Arabic decimal marks. */
export function normalizeDigits(text: string): string {
  return text
    .replace(ARABIC_INDIC, (d) => {
      const c = d.charCodeAt(0);
      return String(c >= 0x06f0 ? c - 0x06f0 : c - 0x0660);
    })
    .replace(/[\u066B]/g, ".")
    .replace(/[\u066C,]/g, "")
    .replace(/[\u200f\u200e]/g, "");
}

/** All numbers (as canonical strings) appearing in a piece of text. */
export function extractNumbers(text: string): Set<string> {
  const out = new Set<string>();
  for (const m of normalizeDigits(text).matchAll(/\d+(?:\.\d+)?/g)) {
    out.add(canonicalNumber(m[0]));
  }
  return out;
}

export const canonicalNumber = (n: string | number): string => String(Number(n));

/**
 * Numbers in `output` that do not appear anywhere in `allowed`. The content
 * and SEO agents use this to guarantee that no figure is invented: a
 * non-empty result means the text must be regenerated or flagged.
 */
export function unsupportedNumbers(output: string, allowed: Iterable<string>): string[] {
  const allowedSet = new Set<string>();
  for (const a of allowed) for (const n of extractNumbers(String(a))) allowedSet.add(n);
  const bad: string[] = [];
  for (const n of extractNumbers(output)) {
    // Small ordinals / list numbering (1-10) are not financial claims.
    if (Number(n) <= 10 && Number.isInteger(Number(n))) continue;
    if (!allowedSet.has(n)) bad.push(n);
  }
  return bad;
}

/** Every number that appears in a record's values (recursively). */
export function numbersInRecord(record: unknown): Set<string> {
  const out = new Set<string>();
  const walk = (v: unknown): void => {
    if (v == null) return;
    if (typeof v === "number") out.add(canonicalNumber(v));
    else if (typeof v === "string") for (const n of extractNumbers(v)) out.add(n);
    else if (Array.isArray(v)) v.forEach(walk);
    else if (typeof v === "object") Object.values(v as Record<string, unknown>).forEach(walk);
  };
  walk(record);
  return out;
}
