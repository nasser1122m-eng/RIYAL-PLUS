/**
 * Which cards the wallet we suggest may draw from. Rules only, no database: the routes and the tests read them here.
 */
type Kinded = { cardType: string; slug: string };

/**
 * Personal credit and charge cards: the only cards «صمّم محفظتك», «أفضل بطاقة لك» and the current-card check
 * suggest. Prepaid, wallet and debit cards (card_type) and cards for companies (slug ending «-business») stay in
 * the catalogue and on their own pages, but are never offered as the credit card to get.
 */
export function isPersonalCreditCard(card: Kinded): boolean {
  return (card.cardType === "credit" || card.cardType === "charge") && !card.slug.endsWith("-business");
}

/**
 * Personal debit and prepaid cards: the ones that spend his own money, with no credit line (card_type), never a
 * company's. 1 Dec 2026 (the owner: «let them be able to choose only mada cards or it doesnt matter»): suggested only
 * to a visitor who asked for them. The catalogue lists no card by the mada network itself; the account cards of the
 * digital banks and the wallets' prepaid cards are what a visitor who wants «مدى» can be offered.
 */
export function isOwnMoneyCard(card: Kinded): boolean {
  return (card.cardType === "debit" || card.cardType === "prepaid") && !card.slug.endsWith("-business");
}

/** What a visitor may hold the suggestions to. Each one narrows the cards; together they narrow them twice. */
export interface PoolOnly {
  /** Only the cards the database lists as Sharia-compliant (20 Nov 2026). */
  islamic?: boolean;
  /** Only debit and prepaid cards, in place of credit cards (1 Dec 2026). */
  ownMoney?: boolean;
}

/** The cards the suggested wallet is built from, before the kind of reward he asked for narrows them further. */
export function suggestionCards<T extends Kinded & { isIslamic?: boolean | null }>(cards: T[], only: PoolOnly = {}): T[] {
  return cards.filter((c) => (only.ownMoney ? isOwnMoneyCard(c) : isPersonalCreditCard(c)) && (!only.islamic || c.isIslamic === true));
}
