import type { DailyCat } from "./daily";

/**
 * A purchase's kind by the code its own bank printed beside it («MCC-5411»): the merchant category code of the card
 * networks (ISO 18245), which is also what a bank goes by when it pays a card's reward on «مطاعم» or «سوبرماركت».
 * So when a statement carries the code, the kind is the bank's own word and nobody has to guess it from the shop's
 * name (30 Nov 2026: a real statement of a large bank here prints it on every purchase).
 *
 * Only what the site's kinds are made of is named; every other code is «أخرى» (a pharmacy, a clinic, a barber, a
 * car wash): known, and of none of the kinds a card pays back on.
 *
 * Some codes are no purchase at all: money loaded on a wallet or a prepaid card, cash, a transfer, a broker. That
 * is his own money moved from one place of his to another, so the row is left out of his spending («own»).
 */
const OWN = new Set(["4829", "6010", "6011", "6012", "6050", "6051", "6211", "6540"]);
const within = (n: number, from: number, to: number): boolean => n >= from && n <= to;

export function mccKind(code: string | undefined | null): DailyCat | "own" | null {
  if (!code || !/^\d{4}$/.test(code)) return null;
  if (OWN.has(code)) return "own";
  const n = Number(code);
  // Airlines, car hire and hotels have a code each by company, then the general ones; travel agents, cruises, rail.
  if (within(n, 3000, 3999) || [4112, 4411, 4511, 4722, 4723, 7011, 7012, 7512, 7513, 7519].includes(n)) return "travel";
  if ([5411, 5422, 5441, 5451, 5499, 5300].includes(n)) return "groceries";
  if ([5811, 5812, 5813, 5814, 5462].includes(n)) return "dining";
  if ([5541, 5542, 5983].includes(n)) return "fuel";
  // What is bought and delivered over a network: digital goods, apps and games, and sellers that only sell from afar.
  if ([4816, 5815, 5816, 5817, 5818, 7372].includes(n) || within(n, 5960, 5969)) return "online";
  if (within(n, 5200, 5299) || [5309, 5310, 5311, 5331, 5399].includes(n) || within(n, 5611, 5699) || within(n, 5712, 5739) || within(n, 5931, 5950) || within(n, 5970, 5978) || within(n, 5992, 5999)) return "shopping";
  return "other";
}
