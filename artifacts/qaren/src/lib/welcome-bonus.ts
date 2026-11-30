import type { CreditCard, SpendingProfile } from "@workspace/api-client-react";

/**
 * The welcome miles a bank publishes as one Arabic line («25,000 ميل ترحيبي عند إنفاق 10,000 ر.س في أول 90 يوماً»),
 * read into numbers so the wallet calculator can show the first year with and without the bonus. Nothing is
 * guessed: a line without a miles figure gives null, a condition without a window keeps `windowDays` null.
 */
export interface WelcomeMiles {
  miles: number;
  /** The spend the bonus is conditional on, in SAR; null when the bank states no condition. */
  spendTarget: number | null;
  /** The days the spend must happen in; null when the bank states a target without a window. */
  windowDays: number | null;
}

const DIGITS: Record<string, string> = { "٠": "0", "١": "1", "٢": "2", "٣": "3", "٤": "4", "٥": "5", "٦": "6", "٧": "7", "٨": "8", "٩": "9", "۰": "0", "۱": "1", "۲": "2", "۳": "3", "۴": "4", "۵": "5", "۶": "6", "۷": "7", "۸": "8", "۹": "9" };

function normalize(text: string): string {
  return text.replace(/[٠-٩۰-۹]/g, (d) => DIGITS[d] ?? d).replace(/[,٬]/g, "");
}

export function parseWelcomeMiles(text: string | null | undefined): WelcomeMiles | null {
  if (!text) return null;
  const t = normalize(text);
  const miles = /(\d+)\s*(?:ميل|أميال)/.exec(t);
  if (!miles) return null;
  const target = /إنفاق\s*(\d+)\s*(?:ر\.?\s?س|ريال)/.exec(t);
  const days = /(?:أول|خلال)\s*(\d+)\s*(?:يوم|أيام)/.exec(t);
  const months = /(?:أول|خلال)\s*(\d+)\s*(?:شهر|أشهر|شهور)/.exec(t);
  return {
    miles: Number(miles[1]),
    spendTarget: target ? Number(target[1]) : null,
    windowDays: days ? Number(days[1]) : months ? Number(months[1]) * 30 : null,
  };
}

export interface WelcomeMilesOutlook {
  welcome: WelcomeMiles;
  /** The card's yearly miles for the profile plus the welcome miles. */
  firstYearMiles: number;
  /** Whether the profile's total spend reaches the target inside the window; null when the bank states no window. */
  reached: boolean | null;
  /** What the profile spends inside the window, for the sentence; null without a window. */
  windowSpend: number | null;
}

function monthlyTotal(profile: SpendingProfile): number {
  return profile.monthlySpend ?? profile.dining + profile.travel + profile.groceries + profile.fuel + profile.online + profile.shopping + profile.international;
}

/** The welcome-miles outlook for a miles card and a profile; null when the card publishes none. */
export function welcomeMilesOutlook(card: Pick<CreditCard, "milesProgram" | "welcomeBonusAr">, profile: SpendingProfile, yearlyMiles: number): WelcomeMilesOutlook | null {
  if (!card.milesProgram) return null;
  const welcome = parseWelcomeMiles(card.welcomeBonusAr);
  if (!welcome) return null;
  if (welcome.spendTarget == null) return { welcome, firstYearMiles: yearlyMiles + welcome.miles, reached: true, windowSpend: null };
  if (welcome.windowDays == null) return { welcome, firstYearMiles: yearlyMiles + welcome.miles, reached: null, windowSpend: null };
  const windowSpend = Math.round((monthlyTotal(profile) * welcome.windowDays) / 30);
  return { welcome, firstYearMiles: yearlyMiles + welcome.miles, reached: windowSpend >= welcome.spendTarget, windowSpend };
}

// ------------------------------------------------------------------ a welcome line while it runs (29 Nov 2026)

const AR_MONTHS: Record<string, number> = { يناير: 1, فبراير: 2, مارس: 3, أبريل: 4, ابريل: 4, مايو: 5, يونيو: 6, يوليو: 7, أغسطس: 8, اغسطس: 8, سبتمبر: 9, أكتوبر: 10, اكتوبر: 10, نوفمبر: 11, ديسمبر: 12 };

/** The last day a bank's welcome line runs to («… – 30 نوفمبر 2026», «حتى 31 ديسمبر 2026»), as «2026-11-30»; null when it names none. */
export function welcomeEndsOn(text: string): string | null {
  const t = text.replace(/[٠-٩۰-۹]/g, (d) => DIGITS[d] ?? d);
  let last: string | null = null;
  for (const m of t.matchAll(/(\d{1,2})\s+(يناير|فبراير|مارس|أبريل|ابريل|مايو|يونيو|يوليو|أغسطس|اغسطس|سبتمبر|أكتوبر|اكتوبر|نوفمبر|ديسمبر)\s+(\d{4})/g)) {
    const iso = `${m[3]}-${String(AR_MONTHS[m[2]!]).padStart(2, "0")}-${String(Number(m[1])).padStart(2, "0")}`;
    if (!last || iso > last) last = iso;
  }
  return last;
}

/** Today in Riyadh, «2026-11-29». */
const riyadhToday = (): string => new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10);

/**
 * The bank's welcome line while it runs; null once the last day it names has passed. The engine stops counting a
 * welcome offer the day after its last day (api-server lib/advisor/rewards.ts, welcomeEndsAt); the pages showed the
 * line all the same, so an offer that ended on 30 November would still have read as the card's welcome offer in
 * December. A line that names no day is shown as it is.
 */
export function liveWelcome(text: string | null | undefined, today: string = riyadhToday()): string | null {
  const t = text?.trim();
  if (!t) return null;
  const ends = welcomeEndsOn(t);
  return ends != null && ends < today ? null : t;
}
