import OpenAI from "openai";

/**
 * One OpenAI client for the whole server.
 *
 * Configuration (first match wins):
 *   - `OPENAI_API_KEY`  (+ optional `OPENAI_BASE_URL`)            — plain OpenAI account
 *   - `AI_INTEGRATIONS_OPENAI_API_KEY` + `AI_INTEGRATIONS_OPENAI_BASE_URL` — Replit AI Integrations
 *
 * When neither key is set the server still starts; the AI team simply reports
 * that no provider is configured the first time it tries to call the model.
 */
const apiKey =
  process.env.OPENAI_API_KEY?.trim() || process.env.AI_INTEGRATIONS_OPENAI_API_KEY?.trim();
const baseURL =
  process.env.OPENAI_BASE_URL?.trim() ||
  process.env.AI_INTEGRATIONS_OPENAI_BASE_URL?.trim() ||
  "https://api.openai.com/v1";

export const isOpenAiConfigured = !!apiKey;

let client: OpenAI | null = null;

function getClient(): OpenAI {
  if (!client) {
    if (!apiKey) {
      throw new Error(
        "لم يُضبط مفتاح OpenAI. أضف OPENAI_API_KEY إلى متغيرات البيئة لتشغيل فريق الذكاء الاصطناعي.",
      );
    }
    client = new OpenAI({ apiKey, baseURL });
  }
  return client;
}

/** Lazily-constructed client: importing this module never throws. */
export const openai: OpenAI = new Proxy({} as OpenAI, {
  get(_target, prop, receiver) {
    const real = getClient();
    const value = Reflect.get(real, prop, receiver) as unknown;
    return typeof value === "function" ? (value as (...args: unknown[]) => unknown).bind(real) : value;
  },
});
