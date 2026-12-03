import { COUNT, countAr } from "./names";
import { cleanMada } from "./mada";
/**
 * «محفظتي» (14 Nov 2026) — the cards a visitor already holds, kept in this browser only, and the words the
 * page puts around the figures the server computes (/api/advisor/holdings). No figure is worked out here:
 * this file stores the choice, shapes the request, and turns the server's result into sentences.
 */

export type CatKey = "dining" | "groceries" | "fuel" | "online" | "shopping" | "travel" | "international";

export const WALLET_CATS: { key: CatKey; label: string }[] = [
  { key: "dining", label: "مطاعم وكافيهات" },
  { key: "groceries", label: "بقالة وسوبرماركت" },
  { key: "fuel", label: "بنزين" },
  { key: "online", label: "أونلاين وتوصيل" },
  { key: "shopping", label: "ملابس ومولات" },
  { key: "travel", label: "طيران وفنادق" },
  { key: "international", label: "صرف برا السعودية" },
];

export const WALLET_MAX_CARDS = 12;
export const WALLET_MIN_TOTAL = 500;
export const WALLET_MAX_TOTAL = 500_000;
export const WALLET_DEFAULT_TOTAL = 5000;

/** What the visitor wants back from his cards. It steers the wallet Rayyan builds; held cards are valued as they are. */
export type WalletPref = "best" | "cash" | "miles" | "points";

export const WALLET_PREFS: { key: WalletPref; label: string }[] = [
  { key: "best", label: "الأعلى قيمة" },
  { key: "cash", label: "كاش باك" },
  { key: "miles", label: "أميال" },
  { key: "points", label: "نقاط" },
];

export const KIND_AR: Record<Exclude<WalletPref, "best">, string> = { cash: "كاش باك", miles: "أميال", points: "نقاط" };

/**
 * Which cards he wants suggested (1 Dec 2026, the owner: «let them be able to choose only mada cards or it doesnt
 * matter»). «own»: debit and prepaid cards, the ones that spend his own money, in place of credit cards. The
 * catalogue lists no card by the mada network itself, so the answer is named by what it holds.
 */
export type WalletCards = "all" | "own";

export const WALLET_CARD_KINDS: { key: WalletCards; label: string }[] = [
  { key: "all", label: "ما يفرق" },
  { key: "own", label: "مدى ومسبقة الدفع" },
];

export interface WalletChoice {
  /** The cards he holds: only he says so («معك هذي البطاقة؟», the cards question, «أضف بطاقة»). */
  ids: number[];
  /**
   * 18 Nov 2026 (Architect's update §3): the suggested wallet he kept with «احفظها». Saving keeps the plan and never
   * marks a card as his, so its new cards keep «نقترح» and «قدّم الآن».
   */
  plan: number[];
  total: number;
  amounts: Partial<Record<CatKey, number>>;
  pref: WalletPref;
  /**
   * 20 Nov 2026 (Nasser's builder prompt): his answer to «وش نقارن بطاقتك فيه؟», the first question. «islamic»: only
   * the cards the database lists as Sharia-compliant are ever suggested to him. Unset on a wallet saved before the
   * question existed, which means every card.
   *
   * 28 Nov 2026 (the owner): the question is no longer asked, so a new answer is always «all». A wallet that
   * answered «islamic» while it was asked keeps that answer until its questions are answered again.
   */
  compare?: "all" | "islamic";
  /** 1 Dec 2026: «own» holds what we suggest to debit and prepaid cards. Unset means every card, as before it was asked. */
  cards?: WalletCards;
  /**
   * 1 Dec 2026 (the owner: «نضيف بطاقات مدى ضمن اختيار العميل لبطاقاته»): the banks whose mada card he says he pays
   * with, by the bank's slug (lib/mada.ts). Apart from `ids` on purpose: a mada card is not a catalogue card, returns
   * nothing in our sums, and is never asked about on the server. Unset when he picked none.
   */
  mada?: string[];
}

const KEY = "rp-my-wallet";
const EMPTY: WalletChoice = { ids: [], plan: [], total: WALLET_DEFAULT_TOTAL, amounts: {}, pref: "best" };

const wholeBetween = (v: unknown, min: number, max: number): number | null =>
  typeof v === "number" && Number.isFinite(v) && v >= min && v <= max ? Math.round(v) : null;

/** Whatever was stored, made safe: whole positive ids without repeats, a total inside the limits, known categories. */
export function cleanChoice(raw: unknown): WalletChoice {
  if (typeof raw !== "object" || raw === null) return { ...EMPTY };
  const r = raw as Partial<Record<keyof WalletChoice, unknown>>;
  const idList = (v: unknown): number[] => (Array.isArray(v) ? [...new Set(v.filter((x): x is number => Number.isSafeInteger(x) && (x as number) > 0))].slice(0, WALLET_MAX_CARDS) : []);
  const ids = idList(r.ids);
  const plan = idList(r.plan);
  const amounts: WalletChoice["amounts"] = {};
  if (typeof r.amounts === "object" && r.amounts !== null) {
    for (const { key } of WALLET_CATS) {
      const v = wholeBetween((r.amounts as Record<string, unknown>)[key], 1, WALLET_MAX_TOTAL);
      if (v != null) amounts[key] = v;
    }
  }
  const pref = WALLET_PREFS.some((x) => x.key === r.pref) ? (r.pref as WalletPref) : "best";
  const compare = r.compare === "islamic" || r.compare === "all" ? (r.compare as "all" | "islamic") : undefined;
  const mada = cleanMada(r.mada);
  // Kept only when he asked for it: a wallet saved before the question reads as every card.
  const cards = r.cards === "own" ? ("own" as const) : undefined;
  return { ids, plan, total: wholeBetween(r.total, WALLET_MIN_TOTAL, WALLET_MAX_TOTAL) ?? WALLET_DEFAULT_TOTAL, amounts, pref, ...(compare ? { compare } : {}), ...(cards ? { cards } : {}), ...(mada.length > 0 ? { mada } : {}) };
}

export function loadChoice(): WalletChoice {
  try {
    const text = window.localStorage.getItem(KEY);
    return text ? cleanChoice(JSON.parse(text)) : { ...EMPTY };
  } catch {
    return { ...EMPTY };
  }
}

/** The same wallet whatever the key order: what «changed» means for the saved time below. */
export function sameChoice(a: WalletChoice, b: WalletChoice): boolean {
  const flat = (c: WalletChoice) => JSON.stringify([c.ids, c.plan ?? [], c.total, WALLET_CATS.map(({ key }) => c.amounts[key] ?? 0), c.pref, c.compare ?? "all", c.cards ?? "all", c.mada ?? []]);
  return flat(a) === flat(b);
}

export function saveChoice(choice: WalletChoice): void {
  try {
    const text = window.localStorage.getItem(KEY);
    if (sameChoice(text ? cleanChoice(JSON.parse(text)) : EMPTY, cleanChoice(choice))) {
      // Nothing changed (or the empty default on a first visit): store it, but it is not «newer».
      if (!text) window.localStorage.setItem(KEY, JSON.stringify(choice));
      return;
    }
    window.localStorage.setItem(KEY, JSON.stringify(choice));
    walletChanged();
  } catch {
    // Private windows and blocked storage: the page still works, it just starts empty next time.
  }
}

/**
 * 17 Nov 2026 (loop 1, step 6): when this browser last changed the wallet, and an event for the account copy
 * (components/rp/wallet-sync.tsx). Only a real change counts, so opening a page never makes an old wallet «newer».
 */
const SAVED_AT = "rp-my-wallet-saved-at";
export const WALLET_SAVED_EVENT = "rp-wallet-saved";

function walletChanged(): void {
  try {
    window.localStorage.setItem(SAVED_AT, String(Date.now()));
  } catch {
    // Blocked storage: nothing to copy anyway.
  }
  try {
    window.dispatchEvent(new Event(WALLET_SAVED_EVENT));
  } catch {
    // No window (tests): nothing listens.
  }
}

// ------------------------------------------------------------------ the questions, one at a time

/**
 * The questions «محفظتي» asks first, one per screen (owner, 14 Nov 2026: «أول ما يدخل يجيه سؤال… سؤال بعد سؤال…
 * ثم في آخر شيء هندس محفظتي»). Each kind of spending, then everything else paid by card; the monthly total is
 * their sum, so nothing is asked twice.
 */
export type AnswerKey = CatKey | "other";

export const WALLET_QUESTIONS: { key: AnswerKey; q: string; hint?: string }[] = [
  { key: "dining", q: "كم تصرف بالشهر على المطاعم والكافيهات؟" },
  { key: "groceries", q: "وعلى البقالة والسوبرماركت؟" },
  { key: "fuel", q: "وعلى البنزين؟" },
  { key: "online", q: "وعلى الطلبات أونلاين والتوصيل؟" },
  { key: "shopping", q: "وعلى الملابس والمولات؟" },
  { key: "travel", q: "وعلى حجوزات الطيران والفنادق؟", hint: "بالمتوسط: لو تصرف 12,000 ريال بالسنة، اكتب 1,000." },
  { key: "international", q: "وكم تصرف برا السعودية؟", hint: "وأنت مسافر، بالمتوسط على الشهر." },
  { key: "other", q: "وباقي اللي تدفعه بالبطاقة؟", hint: "فواتير، صيدليات، وأي شي ثاني." },
];

export type Answers = Partial<Record<AnswerKey, number>>;

/**
 * «ما أدري» (15 Nov 2026): the amount used when the visitor does not know his spend on a kind. It is the site's own
 * typical month, the one every card's net value is worked out on (8,000 riyals: api-server CATALOG_REFERENCE_PROFILE),
 * so it is never a number made up for him. The summary marks it «تقدير» and he can change it.
 */
export const WALLET_GUESS: Record<AnswerKey, number> = {
  dining: 1000,
  groceries: 1500,
  fuel: 750,
  online: 1000,
  shopping: 1000,
  travel: 1000,
  international: 750,
  other: 1000,
};

/** A stored choice as answers: the kinds he named, and the rest of his total as «other». */
export function answersFrom(choice: Pick<WalletChoice, "total" | "amounts">): Answers {
  const out: Answers = { ...choice.amounts };
  const named = Object.values(choice.amounts).reduce((t, v) => t + (v ?? 0), 0);
  const rest = choice.total - named;
  if (rest > 0) out.other = rest;
  return out;
}

/** The answers as the spend the server reads: the kinds of spending, and their sum (with «other») as the total. */
export function spendFrom(answers: Answers): { total: number; amounts: WalletChoice["amounts"] } {
  const amounts: WalletChoice["amounts"] = {};
  for (const { key } of WALLET_CATS) {
    const v = answers[key];
    if (v != null && v > 0) amounts[key] = Math.min(Math.round(v), WALLET_MAX_TOTAL);
  }
  const total = Object.values(answers).reduce<number>((t, v) => t + (v != null && v > 0 ? Math.round(v) : 0), 0);
  return { total: Math.min(total, WALLET_MAX_TOTAL), amounts };
}

/**
 * 17 Nov 2026 (loop 1, the 30-second entry): four chips for the monthly card spend, then up to three kinds where most
 * of it goes. The total is spread over the kinds from the site's typical month (WALLET_GUESS, the 8,000-riyal profile
 * every card's value is worked out on): its shares, with each picked kind weighing double, rescaled to the chosen
 * total. The result says it is an estimate and links to the detailed questions.
 */
export const QUICK_TOTALS: { total: number; label: string }[] = [
  { total: 3000, label: "3,000" },
  { total: 5000, label: "5,000" },
  { total: 8000, label: "8,000" },
  { total: 12000, label: "12,000 أو أكثر" },
];

export const QUICK_KINDS: { key: CatKey; label: string }[] = [
  { key: "groceries", label: "البقالة" },
  { key: "dining", label: "المطاعم والكافيهات" },
  { key: "online", label: "التسوّق أونلاين" },
  { key: "fuel", label: "البنزين" },
  { key: "travel", label: "الطيران والفنادق" },
  { key: "international", label: "الصرف برا السعودية" },
];

export const QUICK_MAX_KINDS = 3;

export function quickSplit(total: number, picked: CatKey[]): { total: number; amounts: WalletChoice["amounts"] } {
  const chosen = new Set(picked.slice(0, QUICK_MAX_KINDS));
  const weights = (Object.keys(WALLET_GUESS) as AnswerKey[]).map((k) => [k, WALLET_GUESS[k] * (k !== "other" && chosen.has(k) ? 2 : 1)] as const);
  const sum = weights.reduce((t, [, w]) => t + w, 0);
  const amounts: WalletChoice["amounts"] = {};
  for (const [k, w] of weights) {
    if (k === "other") continue;
    // Rounded to tens: an estimate should not look more exact than it is. «other» takes what is left.
    const v = Math.round((total * w) / sum / 10) * 10;
    if (v > 0) amounts[k] = v;
  }
  return { total, amounts };
}

const ESTIMATE = "rp-my-wallet-estimate";

/** Whether the stored spend came from the quick chips (an estimate), so the result offers the detailed questions. */
export function loadEstimate(): boolean {
  try {
    return window.localStorage.getItem(ESTIMATE) === "1";
  } catch {
    return false;
  }
}

export function saveEstimate(on: boolean): void {
  try {
    if (loadEstimate() === on) return;
    if (on) window.localStorage.setItem(ESTIMATE, "1");
    else window.localStorage.removeItem(ESTIMATE);
    walletChanged();
  } catch {
    // Blocked storage: the line just does not show.
  }
}

/**
 * 17 Nov 2026 (loop 1, rule 4): a card is suggested as an upgrade only when it adds at least this much a year to the
 * whole wallet, after fees, on the visitor's own spend. Never on one purchase.
 */
export const UPGRADE_MIN_GAIN = 200;

/**
 * 18 Nov 2026 (Architect's update §1): «يفوتك» on the member home and the upgrade line on a store page, from the same
 * suggested wallet and the same gap as the result. Only when the gap is 200 riyals a year or more and the suggested
 * wallet has a card to apply for; `estimate` while any card in the two wallets is not checked («تقدير»).
 */
export function walletUpgrade(s: SuggestedWallet | null | undefined): { cardIds: number[]; gap: number; estimate: boolean } | null {
  if (!s || s.gap == null || !Number.isFinite(s.gap) || s.gap < UPGRADE_MIN_GAIN || s.added.length === 0) return null;
  return { cardIds: s.added.map((a) => a.cardId), gap: s.gap, estimate: !s.checked };
}

/** The same cards in any order. */
export const sameIds = (a: number[], b: number[]): boolean => a.length === b.length && [...a].sort((x, y) => x - y).join(",") === [...b].sort((x, y) => x - y).join(",");

/**
 * The result's three states (Architect's update §1; Head of Design's addendum §1): «gap» when the suggested wallet
 * returns 200 riyals a year or more than his own, «fine» under that, «none» with no cards held. The panel leads with
 * the gap («يفوتك») or with «بطاقاتك ممتازة لصرفك» only on checked numbers (`gapFirst`); otherwise it leads with the
 * total and the gap comes lower, marked «تقدير».
 */
export type ResultState = "gap" | "fine" | "none";

export function resultState(s: SuggestedWallet | null | undefined, heldCount: number): { state: ResultState; gapFirst: boolean } {
  if (heldCount === 0 || !s || s.gap == null) return { state: "none", gapFirst: false };
  const state: ResultState = s.gap >= UPGRADE_MIN_GAIN ? "gap" : "fine";
  return { state, gapFirst: s.checked };
}

const ASKED = "rp-my-wallet-asked";

/** Whether this browser already went through the questions once; the page then opens on its wallet. */
export function loadAsked(): boolean {
  try {
    return window.localStorage.getItem(ASKED) === "1";
  } catch {
    return false;
  }
}

export function saveAsked(): void {
  try {
    if (loadAsked()) return;
    window.localStorage.setItem(ASKED, "1");
    walletChanged();
  } catch {
    // Blocked storage: the questions come again next time, nothing else changes.
  }
}

/** The wallet's keys in this browser, for the account copy (lib/wallet-sync.ts). */
export const WALLET_KEYS = { choice: KEY, asked: ASKED, estimate: ESTIMATE, savedAt: SAVED_AT } as const;

/**
 * The header's door to the wallet (loop 1.1, 18 Nov 2026): «صمّم محفظتي» until this browser has a wallet, then
 * «محفظتي», the page with his cards, his points and the shops.
 */
export function walletDoorAr(): string {
  return loadAsked() || loadChoice().ids.length > 0 ? "بطاقاتي" : "رتّب بطاقاتي";
}

/** The monthly total the server will use: never less than the amounts typed per kind of spending. */
export function effectiveTotal(choice: Pick<WalletChoice, "total" | "amounts">): number {
  const named = Object.values(choice.amounts).reduce((t, v) => t + (v ?? 0), 0);
  return Math.min(WALLET_MAX_TOTAL, Math.max(choice.total, named));
}

// ------------------------------------------------------------------ the server's answer

export interface HeldLine {
  category: string;
  categoryAr: string;
  monthly: number;
  cardId: number;
  ratePct: number | null;
}

export interface HeldResult {
  cardId: number;
  categories: string[];
  categoriesAr: string[];
  monthlySpend: number;
  kind: "cash" | "miles" | "points" | null;
  cardKind: "cash" | "miles" | "points" | null;
  unitAr: string | null;
  yearlyUnits: number;
  rewardsSar: number;
  /** The same rewards at the top of their value (miles: business class); null when there is no range. */
  rewardsSarHigh: number | null;
  lowAr: string | null;
  highAr: string | null;
  fee: number;
  feeKnown: boolean;
  fxCost: number;
  fxKnown: boolean;
  net: number;
  adds: number;
  priced: boolean;
  canPrice: boolean;
  /** A card he would newly apply for, when his spend on it reaches its welcome offer: what the offer brings once. */
  welcome?: HeldWelcome | null;
  /** The month's spend on the card from which the bank's cashback starts, when the bank sets such a floor (29 Nov 2026). */
  floorSar?: number | null;
}

/** A welcome offer as the engine counted it (artifacts/api-server/src/lib/advisor/holdings.ts). */
export interface HeldWelcome {
  /** The bank's line, verbatim. */
  textAr: string;
  units: number;
  unitAr: string | null;
  cashSar: number;
  /** All of it in riyals, miles and points at the low end of their value. */
  sar: number;
}

export interface KindTotal {
  kind: "cash" | "miles" | "points";
  unitAr: string;
  units: number;
  sar: number;
  sarHigh: number | null;
  lowAr: string | null;
  highAr: string | null;
  cards: number;
}

export interface Holdings {
  net: number;
  rewards: number;
  fees: number;
  fxCost: number;
  idleFees: number;
  cards: HeldResult[];
  guide: HeldLine[];
  /** What the wallet earns of each kind, and what each is worth in riyals. */
  byKind: KindTotal[];
  lowEstimate: boolean;
  /** What the welcome offers of its new cards bring once, in riyals, on top of `net`; 0 for his own cards. */
  welcomeSar?: number;
}

/**
 * «المحفظة اللي نقترحها» (18 Nov 2026, Architect's update §1), worked out on the server from the held cards: it keeps
 * the held cards that pay for themselves, leaves out the ones that cost more than they add (`costly`), and adds a card
 * only when it adds 200 riyals a year or more, up to 3 cards. The gap is suggested minus held, after fees, on the same
 * spend. `checked`: every card in both wallets is checked by the Data Analyst.
 */
export interface SuggestedWallet {
  cardIds: number[];
  added: { cardId: number; gain: number; categoriesAr: string[] }[];
  costly: { cardId: number; costs: number }[];
  holdings: Holdings | null;
  net: number;
  heldNet: number | null;
  gap: number | null;
  checked: boolean;
}

export interface HoldingsReply {
  spend: Record<CatKey | "monthlyTotal", number>;
  mixed: boolean;
  holdings: Holdings | null;
  addition: { cardId: number; gain: number; categoriesAr: string[] } | null;
  /** The suggested wallet when it returns 200 riyals a year or more than this one (for Rayyan's words). */
  best: { cardIds: number[]; net: number; kind: KindTotal | null } | null;
  suggested: SuggestedWallet | null;
  /** Rayyan's opinion, worked out on the server; the model's rewording replaces it when it passes the guard. */
  opinionAr: string | null;
  missingIds: number[];
  disclaimerAr: string;
}

// ------------------------------------------------------------------ words

export const num = (n: number): string => Math.round(n).toLocaleString("en-US");
export const sar = (n: number): string => `${num(n)} ريال`;

/** «بطاقة واحدة», «بطاقتين», «3 بطاقات», «11 بطاقة». */
/**
 * 17 Nov 2026 (owner's brief): every card in a wallet has a role. A card's role is the group where it returns the
 * most (spend × its rate). When two cards land on the same role, the one that returns more in that group keeps it
 * and the other is named by its own top category («بطاقة المطاعم»).
 */
/**
 * Head of Product's card labels (loop-1 words §3, 18 Nov 2026): a card is named by its top two categories in the
 * wallet, «لل<A> و<B>» («للمطاعم والبقالة», «للبنزين والصرف برا»). [alone, as the second].
 */
export const CATEGORY_JOB_AR: Record<string, readonly [string, string]> = {
  groceries: ["للبقالة", "والبقالة"],
  fuel: ["للبنزين", "والبنزين"],
  dining: ["للمطاعم", "والمطاعم"],
  online: ["للأونلاين", "والأونلاين"],
  shopping: ["للمولات", "والمولات"],
  travel: ["للسفر", "والسفر"],
  international: ["للصرف برا", "والصرف برا"],
  other: ["لباقي مصاريفك", "وباقي مصاريفك"],
};

/** «للمطاعم والبقالة» from a card's categories, most rewarding first; null when none is known. */
export function cardJobAr(categories: string[]): string | null {
  const [a, b] = categories.filter((c) => CATEGORY_JOB_AR[c] != null);
  if (!a) return null;
  return b ? `${CATEGORY_JOB_AR[a][0]} ${CATEGORY_JOB_AR[b][1]}` : CATEGORY_JOB_AR[a][0];
}

export interface CardRole {
  /** The card's top category, for its icon (one icon per category on every screen, Design addendum §3). */
  key: string;
  /** Its job: its top two categories, «للمطاعم والبقالة». */
  labelAr: string;
  /** The categories to pay with it, most rewarding first: «البقالة والمطاعم». */
  useAr: string;
}

const andAr = (items: string[]): string => items.join(" و");

/**
 * Each card's job in a wallet: the categories the wallet pays with it, ranked by what they return (spend × rate). The
 * engine gives each category to one card, so two cards never share a label.
 */
export function walletRoles(guide: HeldLine[]): Map<number, CardRole> {
  const worth = (g: HeldLine) => g.monthly * (g.ratePct ?? 1);
  const byCard = new Map<number, HeldLine[]>();
  for (const g of guide) if (g.monthly > 0) byCard.set(g.cardId, [...(byCard.get(g.cardId) ?? []), g]);
  const out = new Map<number, CardRole>();
  for (const [cardId, lines] of byCard) {
    const ranked = [...lines].sort((a, b) => worth(b) - worth(a));
    const names = ranked.map((g) => g.categoryAr);
    const useAr = andAr(names.slice(0, 2)) + (names.length > 2 ? " وغيرها" : "");
    out.set(cardId, { key: ranked[0].category, labelAr: cardJobAr(ranked.map((g) => g.category)) ?? `ل${names[0]}`, useAr });
  }
  return out;
}

export function cardsAr(n: number): string {
  if (n === 1) return "بطاقة واحدة";
  if (n === 2) return "بطاقتين";
  return countAr(n, COUNT.card);
}

/** The card's name with its bank when the name alone does not say which bank («بطاقة بلاتينيوم الائتمانية»). */
export function nameWithBank(c: { nameAr: string; bank: { nameAr: string; shortNameAr?: string | null } }): string {
  const bank = c.bank.shortNameAr || c.bank.nameAr;
  return c.nameAr.includes(bank) ? c.nameAr : `${c.nameAr} (${bank})`;
}

/** «المطاعم», «المطاعم والبقالة», «المطاعم والبقالة والبنزين». */
export const listAr = (items: string[]): string => items.join(" و");

/** The short figure under a card inside the phone. */
export function tileAr(r: HeldResult): string {
  if (r.monthlySpend === 0) return "ما تحتاجها";
  if (!r.priced) return "غير محسوبة";
  // Miles and points in their own unit: that is what the visitor collects.
  if (r.kind === "miles" || r.kind === "points") return `${num(r.yearlyUnits)} ${r.unitAr ?? ""} بالسنة`;
  return `${num(r.rewardsSar)} ريال بالسنة`;
}

/** What the card earns in a year on the spend it carries, in its own unit and in riyals. */
export function rewardAr(r: HeldResult): string | null {
  if (r.monthlySpend === 0 || !r.canPrice) return null;
  if (!r.priced || r.kind == null) return "ما قدرنا نحسب عائدها بالريال";
  if (r.kind === "cash") return `${sar(r.rewardsSar)} كاش باك بالسنة`;
  return `${num(r.yearlyUnits)} ${r.unitAr ?? ""} بالسنة، تعادل ${worthAr(r.rewardsSar, r.rewardsSarHigh, r.lowAr, r.highAr)}`;
}

/** «1,280 ريال (سياحي) و3,200 ريال (درجة أعمال)» when the unit has a range of value, «2,210 ريال» when it has one. */
export function worthAr(low: number, high: number | null, lowAr: string | null, highAr: string | null): string {
  return high != null && high > low && lowAr && highAr ? `${sar(low)} (${lowAr}) و${sar(high)} (${highAr})` : sar(low);
}

/**
 * 29 Nov 2026 (the owner: «the Cards engine is not calculating the welcoming points»). A welcome offer under this many
 * riyals is not said on the page («500 نقطة = 5 ريال» is noise next to a card); the card's own sheet still has the
 * bank's line.
 */
export const WELCOME_SHOWN_FROM = 50;

/** The offer worth saying, or null. */
export const welcomeOf = (r: Pick<HeldResult, "welcome"> | null | undefined): HeldWelcome | null => (r?.welcome && r.welcome.sar >= WELCOME_SHOWN_FROM ? r.welcome : null);

/** What the offer gives, in its own unit: «45,000 ميل ترحيبي», «15,000 نقطة و150 ريال ترحيبية», «200 ريال ترحيبية». */
export function welcomeGiftAr(w: HeldWelcome): string {
  if (w.units > 0 && w.unitAr) {
    if (w.cashSar > 0) return `${num(w.units)} ${w.unitAr} و${sar(w.cashSar)} ترحيبية`;
    return `${num(w.units)} ${w.unitAr} ${w.unitAr === "ميل" ? "ترحيبي" : "ترحيبية"}`;
  }
  return `${sar(w.cashSar)} ترحيبية`;
}

/** What a wallet earns of one kind, in its own unit and in riyals: «32,000 ميل، تعادل 1,280 ريال (سياحي) و3,200 ريال (درجة أعمال)». */
export function kindLineAr(k: KindTotal): string {
  if (k.kind === "cash") return `${sar(k.sar)} تنزل على بطاقتك`;
  return `${num(k.units)} ${k.unitAr}، تعادل ${worthAr(k.sar, k.sarHigh, k.lowAr, k.highAr)}`;
}

export function feeAr(r: HeldResult): string {
  if (!r.feeKnown) return "رسومها السنوية غير منشورة";
  return r.fee === 0 ? "بدون رسوم سنوية" : `رسومها ${sar(r.fee)} بالسنة`;
}

export interface Verdict {
  tone: "plain" | "warn";
  text: string;
}

/**
 * One sentence on a card's place in the wallet. A warning only when the figures say so: the card's fee is
 * more than what it adds to the wallet's rewards. Lounges and insurance are not riyals, and the sentence says it.
 */
export function verdictAr(r: HeldResult, alone: boolean, hasPerks: boolean): Verdict {
  const notes: string[] = [];
  if (!r.feeKnown) notes.push("رسومها السنوية غير منشورة فما خصمناها.");
  if (!r.fxKnown) notes.push("رسوم عملتها برا غير منشورة فما خصمناها.");
  const tail = notes.length > 0 ? ` ${notes.join(" ")}` : "";
  const perks = hasPerks ? " هذا على المكافآت فقط: مزاياها مثل الصالات والتأمين ما تنحسب بالريال." : "";

  if (!r.canPrice) return { tone: "plain", text: `ما عندنا لها مكافأة منشورة نقدر نحوّلها لريال، فحسبنا ${r.fee > 0 ? "رسومها فقط" : "لها صفر"}.${tail}` };
  if (r.monthlySpend === 0) {
    // Miles and points lose here on their low value; a visitor who redeems them well should know that.
    const low =
      r.cardKind === "miles"
        ? " حسبنا الميل بأقل قيمة له (تذاكر سياحي)؛ إذا تستبدل أميالك بدرجة الأعمال قيمتها أعلى."
        : r.cardKind === "points"
          ? " حسبنا النقطة بأقل قيمة منشورة لها."
          : "";
    if (r.fee > 0) return { tone: "warn", text: `رسومها ${sar(r.fee)} بالسنة محسوبة عليك وأنت ما تدفع فيها.${low}${tail}` };
    return { tone: "plain", text: `${r.feeKnown ? "وجودها ما يكلّفك شي." : ""}${low}${tail}`.trim() };
  }
  if (r.adds < 0) {
    return {
      tone: "warn",
      text: alone
        ? `رسومها أعلى من اللي ترجعه على صرفك بـ${sar(-r.adds)} بالسنة.${perks}${tail}`
        : `رسومها أعلى من اللي تضيفه: محفظتك بدونها أحسن بـ${sar(-r.adds)} بالسنة.${perks}${tail}`,
    };
  }
  if (alone) return { tone: "plain", text: `تترك لك ${sar(r.net)} بالسنة بعد رسومها.${tail}` };
  return { tone: "plain", text: `وجودها يزيد محفظتك ${sar(r.adds)} بالسنة مقارنة ببطاقاتك الثانية لحالها.${tail}` };
}

/** The sentence that says what the total was measured on. Shown next to every total. */
export function basisAr(reply: Pick<HoldingsReply, "spend" | "mixed">, h: Pick<Holdings, "lowEstimate" | "fxCost"> & { cards?: Pick<HeldResult, "feeKnown">[] }): string {
  const parts = [
    `محسوبة على صرف ${sar(reply.spend.monthlyTotal)} بالشهر${reply.mixed ? " بالتوزيع المعتاد داخل السعودية" : " بالتوزيع اللي كتبته"}: مكافآت سنة عادية، ناقص الرسوم السنوية لكل بطاقاتك${h.fxCost > 0 ? " ورسوم العملة على صرفك برا" : ""}.`,
    "كل نوع صرف محسوب على البطاقة اللي ترجع عليه أكثر.",
  ];
  if (h.lowEstimate) parts.push("الأميال والنقاط محسوبة بأقل قيمة لها.");
  const noFee = (h.cards ?? []).filter((c) => !c.feeKnown).length;
  if (noFee > 0) parts.push(`${noFee === 1 ? "بطاقة واحدة من بطاقاتك رسومها السنوية غير منشورة" : `${cardsAr(noFee)} من بطاقاتك رسومها السنوية غير منشورة`}، فما دخلت رسومها في الحساب.`);
  parts.push("العروض الترحيبية ما تدخل لأن البطاقات معك.");
  return parts.join(" ");
}

// ------------------------------------------------------------------ benefits (facts from the catalogue, no arithmetic)

export interface PerkCard {
  id: number;
  nameAr: string;
  loungeAccess: boolean;
  foreignTxFee: number | null;
  benefitsAr: string[];
  travelBenefitsAr: string[];
  insuranceBenefitsAr: string[];
}

export const hasPerks = (c: PerkCard): boolean => c.loungeAccess || c.travelBenefitsAr.length > 0 || c.insuranceBenefitsAr.length > 0;

/** «زيارتين بالسنة», «6 زيارات بالسنة», «دخول غير محدود», or that the bank gives no number. */
export function loungeAr(c: PerkCard & { loungeVisitsPerYear: number | null }): string {
  const n = c.loungeVisitsPerYear;
  if (n == null) return [...c.benefitsAr, ...c.travelBenefitsAr].some((t) => /غير محدود/.test(t)) ? "دخول غير محدود" : "الدخول متاح، والبنك ما ينشر عدد الزيارات";
  if (n === 1) return "زيارة واحدة بالسنة";
  if (n === 2) return "زيارتين بالسنة";
  return `${countAr(n, COUNT.visit)} بالسنة`;
}

export interface AbroadFact {
  /** Lowest published foreign-currency fee among the held cards, in percent. */
  lowest: number;
  /** The cards that carry it. */
  cardIds: number[];
  /** True when every held card with a published fee charges the same. */
  allSame: boolean;
  /** Held cards whose fee the bank does not publish. */
  unknownIds: number[];
}

/** Which held card to use abroad, by the published foreign-currency fee alone. Null when none is published. */
export function abroadFact(cards: PerkCard[]): AbroadFact | null {
  const known = cards.filter((c) => c.foreignTxFee != null);
  if (known.length === 0) return null;
  const lowest = Math.min(...known.map((c) => c.foreignTxFee!));
  return {
    lowest,
    cardIds: known.filter((c) => c.foreignTxFee === lowest).map((c) => c.id),
    allSame: known.every((c) => c.foreignTxFee === lowest),
    unknownIds: cards.filter((c) => c.foreignTxFee == null).map((c) => c.id),
  };
}

// ------------------------------------------------------------------ offers the banks publish for the held cards

export type OfferCategory = "travel" | "dine" | "shop" | "health" | "fun" | "life";

export const OFFER_CATEGORY_AR: Record<OfferCategory, string> = {
  travel: "سفر وفنادق",
  dine: "مطاعم وكافيهات",
  shop: "تسوّق",
  health: "صحة وعناية",
  fun: "ترفيه",
  life: "خدمات",
};

export interface WalletOffer {
  id: string;
  bankSlug: string;
  merchantAr: string;
  titleAr: string;
  pct: number | null;
  category: OfferCategory;
  countryAr: string | null;
  endsAt: string;
  url: string;
  cardsAr: string;
  network: string | null;
  codeAr: string | null;
  needsCode: boolean;
  cardOnly: boolean;
  /** The shop's picture: our own copy of the one the bank shows (a path on our site), or null for the letter tile. */
  imageUrl?: string | null;
  cardIds: number[];
}

/** An offer as the bank publishes it, before it is matched to anyone's cards. */
export type BankOffer = Omit<WalletOffer, "cardIds">;

/** GET /api/advisor/offers: every live offer, soonest last day first, and one line per bank read. */
export interface PublicOffersReply {
  offers: BankOffer[];
  sources: { bankSlug: string; bankNameAr: string; titleAr: string; url: string; checkedAt: string; count: number }[];
  /** «أفضل البطاقات للخصومات اليوم» (18 Nov 2026): the cards with the most live offers, one per bank. */
  bestCards?: import("@/components/rp/best-offer-cards").BestOfferCard[];
}

export interface WalletOffersReply {
  offers: WalletOffer[];
  sources: { bankSlug: string; titleAr: string; url: string; checkedAt: string; count: number }[];
  uncoveredBanksAr: string[];
}

/** «عرض واحد», «عرضين», «7 عروض», «286 عرض». */
export function offersAr(n: number): string {
  if (n === 1) return "عرض واحد";
  if (n === 2) return "عرضين";
  return countAr(n, COUNT.offer);
}

/** Whole days from `today` (YYYY-MM-DD) to the offer's last day; 0 on the last day itself. */
export function daysLeft(endsAt: string, today: string): number {
  return Math.round((Date.parse(`${endsAt}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
}

/** An offer is abroad when the bank names a country other than Saudi Arabia; «دولي» (online, worldwide) is not. */
export const isAbroad = (o: Pick<WalletOffer, "countryAr">): boolean => o.countryAr != null && o.countryAr !== "السعودية" && o.countryAr !== "دولي";

/** A name folded for search: no diacritics, one form of alef, ta marbuta and ya. */
export const foldName = (t: string) =>
  t
    .toLowerCase()
    .replace(/[\u064B-\u0652\u0640]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .trim();

/** The offers a visitor asked to see: one kind or all, inside Saudi Arabia or abroad, and a merchant's name. */
export function filterOffers(offers: WalletOffer[], f: { category: OfferCategory | null; abroad: boolean; query: string }): WalletOffer[] {
  const q = foldName(f.query);
  return offers.filter((o) => (f.category == null || o.category === f.category) && isAbroad(o) === f.abroad && (!q || foldName(o.merchantAr).includes(q)));
}
