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
