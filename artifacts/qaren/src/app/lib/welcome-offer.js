// ريال+: a welcome offer is said only while it stands.
//
// 1 Jan 2027: the list holds, as a card's welcome gift, offers their bank dated («حتى 31 أكتوبر 2026»,
// «للبطاقات الصادرة في 2026»). Three of them are on Alinma's cards, which joined the suggestion that day, and the
// last day each names had passed. A sentence that names a day is dropped from the day after the last day it
// names; a sentence that names none stays. Nothing is guessed about an offer the bank may have renewed: the page
// says nothing, and the card is counted at its full yearly fee.
const MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
const pad = (n) => String(n).padStart(2, "0");
const daysIn = (year, month) => new Date(year, month, 0).getDate();

// «31 ديسمبر 2026», «1-30 نوفمبر 2026», «نوفمبر 2026», and a year alone («في 2026»): the day and the month are the
// last of their month and of their year when the text does not say them. A year is 2020 to 2039 and stands apart
// from other digits, so an amount («2000 نقطة», «12,025») is not read as one.
const DATED = new RegExp(`(?<![\\d,.])(?:(\\d{1,2})\\s+)?(?:(${MONTHS.join("|")})\\s+)?(20[23]\\d)(?![\\d,])`, "g");

/** The last day a sentence names, as yyyy-mm-dd, or null when it names none. */
export function lastDayIn(sentence) {
  let last = null;
  for (const [, day, monthName, yearText] of String(sentence || "").matchAll(DATED)) {
    const year = Number(yearText);
    const month = monthName ? MONTHS.indexOf(monthName) + 1 : 12;
    const end = monthName && day ? Math.min(Number(day), daysIn(year, month)) : daysIn(year, month);
    const iso = `${year}-${pad(month)}-${pad(end)}`;
    if (!last || iso > last) last = iso;
  }
  return last;
}

/** A card's welcome text without the offers whose last day has passed, or null when nothing of it stands. */
export function standingWelcome(text, today = new Date()) {
  if (!text) return null;
  const now = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
  const kept = String(text)
    .split(/(?<=\.)\s+/)
    .filter((sentence) => {
      const last = lastDayIn(sentence);
      return !last || last >= now;
    });
  return kept.join(" ").trim() || null;
}
