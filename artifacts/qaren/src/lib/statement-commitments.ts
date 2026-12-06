import { LEFT_MAX, blank, nextAfterLast, type Commitment, type Ref } from "./commitments";
import { merchantKey } from "./daily";
import { operatorOf } from "./negotiate";
import type { RecurEvery, RecurKind, Recurring } from "./statement";
import { MOBILE_PLANS, SERVICES, nextDue } from "./subs-catalog";

/**
 * From a statement's repeating payments to «التزاماتي» (28 Nov 2026, the owner: «يكتشف التزاماته… ويحطها على طول
 * عنده في التزاماتي»). What is kept is what «التزاماتي» keeps of anything he types: a name, an amount, how often,
 * and the next date. Never a row's own text when it is a transfer (it may name a person), and never an account.
 */
export const RECUR_AR: Record<RecurKind, string> = { sub: "اشتراك", bill: "فاتورة", rent: "إيجار", loan: "قسط" };

/** A commitment's name: the company as people know it; for a rent, an instalment or a transfer, what it is. */
export function commitName(r: Recurring): string {
  if (r.kind === "rent") return "الإيجار";
  if (r.person) return RECUR_AR[r.kind];
  const name = (r.label ?? r.name).trim();
  if (r.kind !== "loan") return name;
  // «INSTALLMENT TABBY» → «قسط: TABBY»: the row's own word for an instalment is not part of the company's name.
  const company = name
    .replace(/\b(?:installments?|instalments?)\b|أقساط|اقساط|قسط|تقسيط/gi, " ")
    .replace(/\s+/g, " ")
    .replace(/^[\s:،-]+|[\s:،-]+$/g, "");
  return company.length >= 2 ? `قسط: ${company}` : "قسط";
}

/**
 * A subscription his statement found, as the plan it is in the catalogue (29 Nov 2026). Until now such a row was
 * kept by its name alone («NETFLIX.COM», 71 riyals), so «التزاماتي» had no cheaper plan to show for it, and one he
 * had added by hand («Netflix Premium») was added a second time under the statement's name.
 *
 * It is tied to a plan only when nothing is guessed: the row's name carries the company's own name, and its amount
 * is to the halala the price that company publishes for exactly one of its plans (by the month, or for a year paid
 * at once). A phone company's bill is never tied to a plan this way: the same company sells home internet and
 * devices for the same amounts, and the name on a statement does not say which.
 */
export const SERVICE_WORDS: Record<string, string[]> = {
  netflix: ["netflix", "نتفلكس", "نتفليكس"],
  shahid: ["shahid", "شاهد"],
  osn: ["osn", "osnplus"],
  disney: ["disney", "disneyplus", "ديزني"],
  youtube: ["youtube", "youtubepremium", "يوتيوب"],
  thmanyah: ["thmanyah", "ثمانيه"],
  crunchyroll: ["crunchyroll"],
  spotify: ["spotify", "سبوتيفاي"],
  "apple-music": ["apple music"],
  anghami: ["anghami", "انغامي"],
  icloud: ["icloud"],
  "google-one": ["google one", "google storage"],
  "ps-plus": ["playstation", "ps plus"],
  xbox: ["xbox"],
  "amazon-prime": ["amazon prime", "prime video", "amzn prime"],
  "noon-one": ["noon one"],
  "microsoft-365": ["microsoft", "office"],
  adobe: ["adobe"],
  canva: ["canva"],
  chatgpt: ["chatgpt", "openai"],
};
const cents = (n: number): number => Math.round(n * 100);

export function serviceRefOf(name: string, amount: number, every: RecurEvery): Extract<Ref, { type: "service" }> | null {
  const key = ` ${merchantKey(name)} `;
  const found: Extract<Ref, { type: "service" }>[] = [];
  for (const s of SERVICES) {
    if (!(SERVICE_WORDS[s.id] ?? []).some((w) => key.includes(` ${w} `))) continue;
    for (const p of s.plans) {
      // «from 29»: a price the company gives as where it starts is not a plan's price.
      if (p.from) continue;
      if ((every === "month" && cents(p.price) === cents(amount)) || (every === "year" && p.yearly != null && cents(p.yearly) === cents(amount))) found.push({ type: "service", service: s.id, plan: p.id });
    }
  }
  return found.length === 1 ? found[0]! : null;
}

/**
 * A subscription seen once on the statement, for exactly what its company publishes for a year paid at once (and no
 * plan of it costs that by the month): it is paid by the year. One statement cannot show how often a payment seen
 * once comes, so the reader takes it for a monthly one; here the catalogue's own price settles it, with nothing
 * guessed. (5 Dec 2026, a made-up statement of three months tried on the site: a year of a subscription, 449.90 once,
 * was followed as 449.90 a month, and counted twelve times over in «التزاماتك الشهرية» and in what a card is asked about.)
 */
export function yearPaidOnce(r: Recurring): Recurring {
  if (r.times !== 1 || r.every !== "month" || r.kind !== "sub" || r.person || r.move || r.usage || r.what) return r;
  const name = commitName(r);
  return serviceRefOf(name, r.amount, "month") == null && serviceRefOf(name, r.amount, "year") != null ? { ...r, every: "year" } : r;
}

/**
 * The day a row's next payment falls on: counted from the day it was last taken, by how often it comes. A row that
 * does not say when it was last taken (one made before the reader kept it) is taken for a monthly one on its day.
 */
export const nextOf = (r: Pick<Recurring, "day" | "every" | "last">, today: string): string =>
  r.last && /^\d{4}-\d{2}-\d{2}$/.test(r.last) ? nextAfterLast(r.last, r.every, today) : nextDue(Math.min(28, Math.max(1, r.day)), today);

/**
 * The ticked rows as commitments. One he already follows (the same name for about the same amount) is not added
 * again; two different ones that would carry one name are told apart by a number.
 */
export function commitmentsFrom(rows: Recurring[], have: Commitment[], today: string): Commitment[] {
  const names = new Set(have.map((c) => c.name));
  const out: Commitment[] = [];
  for (const r of rows) {
    // A payment through a store, which he named himself (lib/statement-via.ts): his word is the commitment's name,
    // and the plan he confirmed is the plan. The statement's own name («APPLE.COM/BILL») says nothing of it.
    const said = r.person || !r.what ? null : r.what;
    const saidService = said && "service" in said ? SERVICES.find((s) => s.id === said.service) : undefined;
    const saidPlan = said && "service" in said && said.plan ? saidService?.plans.find((p) => p.id === said.plan) : undefined;
    const saidName = said && "name" in said ? said.name.replace(/\s+/g, " ").trim().slice(0, 40) : saidService && !saidPlan ? saidService.nameAr : "";
    // A store's charge he did not name says only whose store it went through (6 Dec 2026, the owner: «اشياء مجهوله»):
    // «APPLE.COM/BILL» reads as «اشتراك عبر آبل».
    // Two unnamed charges through one store: «اشتراك ثاني عبر آبل», never «… 2».
    const via = (store: string) => { const first = `اشتراك عبر ${store}`; return !names.has(first) ? first : !names.has(`اشتراك ثاني عبر ${store}`) ? `اشتراك ثاني عبر ${store}` : `اشتراك ثالث عبر ${store}`; };
    const storeName = (n: string): string => (/apple\.com|itunes/i.test(n) ? via("آبل") : /google\s*\*?\s*(?:play|storage)|play\.google/i.test(n) ? via("قوقل") : /national\s*water/i.test(n) ? "المياه الوطنية" : /saudi\s*electric/i.test(n) ? "السعودية للكهرباء" : n);
    const found = saidName.length >= 2 ? saidName : storeName(commitName(r));
    // The plan it is in the catalogue, when its name and its amount say so with nothing guessed; then it carries the
    // catalogue's own name, as one added from the ready list does.
    const service: Extract<Ref, { type: "service" }> | null = saidService && saidPlan ? { type: "service", service: saidService.id, plan: saidPlan.id } : r.kind === "sub" && !r.person && !said ? serviceRefOf(found, r.amount, r.every) : null;
    const plan = service ? SERVICES.find((s) => s.id === service.service)?.plans.find((p) => p.id === service.plan) : undefined;
    const base = service && plan ? `${SERVICES.find((s) => s.id === service.service)!.nameAr} ${plan.name}` : found;
    const about = (c: Commitment) => Math.abs(c.amount - r.amount) <= r.amount * 0.05;
    // One he follows already: by its name, by the same plan of the catalogue, or (a phone company's bill) by a plan
    // of that company he added himself for about the same amount.
    const company = r.person ? null : operatorOf({ name: found });
    const same = (c: Commitment) =>
      ((c.name === base || c.name.startsWith(`${base} `) || c.name === found || c.name.startsWith(`${found} `)) && about(c)) ||
      (service != null && c.ref?.type === "service" && c.ref.service === service.service && (c.ref.plan === service.plan || about(c))) ||
      (company != null && c.ref?.type === "mobile" && MOBILE_PLANS.find((p) => p.id === (c.ref as { plan: string }).plan)?.brand === company && about(c));
    if (have.some(same) || out.some(same)) continue;
    let name = base;
    for (let n = 2; names.has(name) && n < 20; n++) name = `${base} ${n}`;
    names.add(name);
    const ref: Ref | undefined = r.kind === "rent" ? { type: "bill", bill: "rent" } : (service ?? undefined);
    // A phone company's bill keeps the internet his line needs, when the sheet set it (30 Nov 2026): «التزاماتي» then
    // shows for it the very saving the figure after his statement counted, with no question left to answer first.
    const line = company != null && !ref && (r.kind === "bill" || r.kind === "sub") && (r.needGb === null || (typeof r.needGb === "number" && r.needGb > 0));
    // An instalment plan keeps how many payments he said are left: «التزاماتي» counts them down and ends it.
    const left = r.kind === "loan" && typeof r.left === "number" && r.left >= 1 ? Math.min(LEFT_MAX, Math.round(r.left)) : null;
    out.push(blank({ name: name.slice(0, 60), amount: r.amount, every: r.every, next: nextOf(r, today), ...(ref ? { ref } : {}), ...(line ? { needGb: r.needGb } : {}), ...(left != null ? { left } : {}), ...(r.varies ? { variable: true } : {}) }));
  }
  return out;
}
