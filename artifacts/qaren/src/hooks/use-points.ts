import { useMemo } from "react";
import { useAuth } from "@clerk/react";
import {
  getGetLoyaltyProgramQueryKey,
  getGetMyPointsQueryKey,
  useGetLoyaltyProgram,
  useGetMyPoints,
  type InsurancePlan,
  type LoanProduct,
} from "@workspace/api-client-react";
import { capFor, pointsFor, type LoyaltyProductType, type LoyaltyRules, type PointsResult } from "@workspace/loyalty-rules";
import { DEFAULT_INSURANCE_INPUTS, TYPICAL_LOAN_AMOUNT, estimatePremium } from "@/lib/finance-estimates";
import { POINTS_ENABLED } from "@/lib/features";

/** What a chip shows: the points, the cap, and for loans/insurance the amount the number assumes. */
export interface PointsPreview extends PointsResult {
  /** Loans and insurance depend on the amount on the proof, so the number is an example (≈). */
  approx: boolean;
  /** «لتمويل 100,000 ريال» / «لقسط 2,400 ريال»; null for cards and platforms. */
  amount: number | null;
  kind: LoyaltyProductType;
}

export interface PointsLookup {
  rules: LoyaltyRules;
  card(id: number): PointsPreview;
  loan(product: Pick<LoanProduct, "id" | "type">, amount?: number | null): PointsPreview;
  insurance(plan: Pick<InsurancePlan, "id" | "type" | "basePremium" | "ratePercent" | "deductible" | "coverageLimit">, premium?: number | null): PointsPreview;
  platform(id: number): PointsPreview;
}

/** The public program; one request shared by every chip on the page. */
export function useLoyaltyProgram() {
  return useGetLoyaltyProgram({ query: { queryKey: getGetLoyaltyProgramQueryKey(), staleTime: 5 * 60_000, enabled: POINTS_ENABLED } });
}

/**
 * Points for any product, from the same shared engine the server uses on approval.
 * Returns null while loading or when the owner has switched the program off, so chips simply disappear.
 */
export function usePoints(): PointsLookup | null {
  const { data } = useLoyaltyProgram();
  return useMemo(() => {
    if (!POINTS_ENABLED || !data?.enabled) return null;
    const rules = data.rules as LoyaltyRules;
    const cards = new Map(data.cards.map((c) => [c.productId, c.points]));
    const overrides = new Map(data.overrides.map((o) => [`${o.productType}:${o.productId}`, o.points]));
    const override = (type: LoyaltyProductType, id: number) => overrides.get(`${type}:${id}`) ?? null;
    return {
      rules,
      card(id) {
        const o = override("card", id);
        const known = cards.get(id);
        const base = known != null
          ? { points: known, basis: o != null ? "override" as const : "calculated" as const, cap: capFor("card", rules, o) }
          : pointsFor({ type: "card", yearlyValue: null, override: o }, rules);
        return { ...base, approx: false, amount: null, kind: "card" };
      },
      loan(product, amount) {
        const a = amount != null && amount > 0 ? amount : TYPICAL_LOAN_AMOUNT[product.type];
        const o = override("loan", product.id);
        return { ...pointsFor({ type: "loan", amount: a, override: o }, rules), approx: o == null, amount: o == null ? a : null, kind: "loan" };
      },
      insurance(plan, premium) {
        const p = premium !== undefined ? premium : estimatePremium(plan, DEFAULT_INSURANCE_INPUTS);
        const o = override("insurance", plan.id);
        const r = pointsFor({ type: "insurance", premium: p, override: o }, rules);
        return { ...r, approx: o == null, amount: o == null && p != null && p > 0 ? Math.round(p) : null, kind: "insurance" };
      },
      platform(id) {
        return { ...pointsFor({ type: "platform", override: override("platform", id) }, rules), approx: false, amount: null, kind: "platform" };
      },
    } satisfies PointsLookup;
  }, [data]);
}

/**
 * The signed-in member's balance, codes, claims and voucher codes (not fetched for visitors).
 * The cache key carries the Clerk user id, so after a sign-out and a different sign-in on the
 * same open tab the next person never sees the previous person's cached points or vouchers.
 */
export function useMyPoints() {
  const { isLoaded, isSignedIn, userId } = useAuth();
  const enabled = POINTS_ENABLED && isLoaded && !!isSignedIn && !!userId;
  const query = useGetMyPoints({ query: { queryKey: [...getGetMyPointsQueryKey(), userId ?? "signed-out"], enabled, staleTime: 60_000, retry: false } });
  return { ...query, signedIn: enabled, data: enabled ? query.data : undefined };
}
