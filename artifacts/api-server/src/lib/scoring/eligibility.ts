/**
 * «أتأهل لها» — compare the visitor's situation with each card's published
 * conditions.
 *
 * - A card is "ineligible" only when a published condition clearly excludes
 *   the visitor. Those cards are hidden by default.
 * - A condition the bank has not published (null) is "unknown". Unknown never
 *   hides a card; it is marked «تحقق من الشروط لدى البنك».
 * - A question the visitor did not answer is not checked at all.
 */
import { rankCards, type RankedCard, type ScorableCard, type SpendingProfileInput } from "./index";

export type Nationality = "saudi" | "resident";
export type ApplicantResidency = "saudi" | "resident" | "both";
export type EmployerType = "government" | "private" | "military" | "self_employed" | "retired";
export type EligibilityStatus = "eligible" | "ineligible" | "unknown";

export interface ApplicantSituation {
  nationality?: Nationality | null;
  employer?: EmployerType | null;
  canTransferSalary?: boolean | null;
  monthlySalary?: number | null;
}

export interface EligibilityCard {
  id: number;
  minSalary: number | null;
  salaryTransferRequired: boolean | null;
  applicantResidency: ApplicantResidency | null;
  employerTypes: EmployerType[] | null;
}

export interface CardEligibility {
  cardId: number;
  status: EligibilityStatus;
  failedAr: string[];
  unknownAr: string[];
}

export interface EligibilityFilter {
  situation: ApplicantSituation;
  showHidden?: boolean;
}

export const EMPLOYER_LABELS_AR: Record<EmployerType, string> = {
  government: "القطاع الحكومي",
  private: "القطاع الخاص",
  military: "القطاع العسكري",
  self_employed: "الأعمال الحرة",
  retired: "المتقاعدين",
};

const fmtSar = (n: number) => `${Math.round(n).toLocaleString("en-US")} ريال`;

/** A salary of 0 reads as "not entered", never as a real salary that fails every minimum. */
const knownSalary = (n: number | null | undefined): number | null =>
  typeof n === "number" && Number.isFinite(n) && n > 0 ? n : null;

export function situationAnswered(s: ApplicantSituation | null | undefined): boolean {
  if (!s) return false;
  return s.nationality != null || s.employer != null || s.canTransferSalary != null || knownSalary(s.monthlySalary) != null;
}

export function checkEligibility(card: EligibilityCard, situation: ApplicantSituation): CardEligibility {
  const failedAr: string[] = [];
  const unknownAr: string[] = [];

  const salary = knownSalary(situation.monthlySalary);
  if (salary != null) {
    if (card.minSalary == null) unknownAr.push("الحد الأدنى للراتب غير معلن");
    else if (salary < card.minSalary) failedAr.push(`تتطلب راتباً شهرياً من ${fmtSar(card.minSalary)}`);
  }

  if (situation.nationality != null) {
    const r = card.applicantResidency;
    if (r == null) unknownAr.push("لم يعلن البنك إن كانت متاحة للسعوديين والمقيمين");
    else if (r === "saudi" && situation.nationality === "resident") failedAr.push("متاحة للسعوديين فقط");
    else if (r === "resident" && situation.nationality === "saudi") failedAr.push("متاحة للمقيمين فقط");
  }

  if (situation.employer != null) {
    const accepted = card.employerTypes?.length ? card.employerTypes : null;
    if (accepted == null) unknownAr.push("جهات العمل المقبولة غير معلنة");
    else if (!accepted.includes(situation.employer)) {
      failedAr.push(`لا تقبل ${EMPLOYER_LABELS_AR[situation.employer]}؛ تقبل: ${accepted.map((e) => EMPLOYER_LABELS_AR[e]).join("، ")}`);
    }
  }

  // Only someone who cannot transfer their salary is affected by this condition.
  if (situation.canTransferSalary === false) {
    if (card.salaryTransferRequired == null) unknownAr.push("اشتراط تحويل الراتب غير معلن");
    else if (card.salaryTransferRequired) failedAr.push("تشترط تحويل الراتب");
  }

  const status: EligibilityStatus = failedAr.length ? "ineligible" : unknownAr.length ? "unknown" : "eligible";
  return { cardId: card.id, status, failedAr, unknownAr };
}

export interface QualifiedCatalogue {
  answered: boolean;
  byId: Map<number, CardEligibility>;
  results: CardEligibility[];
  /** Cards a published condition clearly excludes. */
  hiddenIds: Set<number>;
}

export function qualifyCards(cards: EligibilityCard[], situation: ApplicantSituation): QualifiedCatalogue {
  const answered = situationAnswered(situation);
  const results = cards.map((c) => checkEligibility(c, situation));
  const hiddenIds = new Set(answered ? results.filter((r) => r.status === "ineligible").map((r) => r.cardId) : []);
  return { answered, results, byId: new Map(results.map((r) => [r.cardId, r])), hiddenIds };
}

type QualifiedRank = RankedCard & { qualification: CardEligibility | null };

export interface QualifiedRanking {
  /** Cards the visitor can get (or every card when nothing was answered), ranked. */
  ranked: QualifiedRank[];
  /**
   * Hidden cards, ranked only among themselves, returned only with showHidden.
   * They are never mixed into `ranked`, so they cannot take a place in the
   * top-N and the top-N never pushes them out of view.
   */
  hidden: QualifiedRank[];
  /** Hidden cards that this ranking would otherwise have listed. */
  hiddenCount: number;
}

/**
 * Best-card ranking with «أتأهل لها». Ineligible cards are removed *before*
 * ranking, so ranks and the top-N slice come from the cards the visitor can
 * get. With `showHidden` they come back as a separate list.
 *
 * Eligibility always reads the salary saved in «وضعك» (filter.situation), the
 * same salary the cards list, card page and travel lists check. The profile's
 * salary only drives the engine's own minimum-salary note.
 */
export function rankCardsForSituation<C extends EligibilityCard>(
  cards: C[],
  toScorable: (c: C) => ScorableCard,
  profile: SpendingProfileInput,
  filter: EligibilityFilter | null | undefined,
): QualifiedRanking {
  if (!filter || !situationAnswered(filter.situation)) {
    return { ranked: rankCards(cards.map(toScorable), profile).map((r) => ({ ...r, qualification: null })), hidden: [], hiddenCount: 0 };
  }
  const q = qualifyCards(cards, filter.situation);
  const tag = (r: RankedCard) => ({ ...r, qualification: q.byId.get(r.cardId) ?? null });
  const ranked = rankCards(cards.filter((c) => !q.hiddenIds.has(c.id)).map(toScorable), profile).map(tag);
  // Count only cards this ranking would otherwise have listed, so «أخفينا N» matches what «أظهرها» shows.
  const hiddenRanked = rankCards(cards.filter((c) => q.hiddenIds.has(c.id)).map(toScorable), profile).map(tag);
  return { ranked, hidden: filter.showHidden ? hiddenRanked : [], hiddenCount: hiddenRanked.length };
}
