import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { valueCards, type SpendingProfile } from "@workspace/api-client-react";
import { useMySpending } from "./use-my-spending";
import { DEFAULT_SALARY, DEFAULT_SPEND } from "@/lib/spending";
import { formatSAR } from "@/lib/format";

function useValues(profile: SpendingProfile | null, namespace: string, keepPrevious = false) {
  const key = profile ? JSON.stringify(Object.entries(profile).sort(([a], [b]) => a.localeCompare(b))) : "";
  const query = useQuery({
    queryKey: ["rp-card-values", namespace, key],
    queryFn: ({ signal }) => valueCards(profile!, { signal }),
    enabled: !!profile, staleTime: 10 * 60 * 1000,
    placeholderData: keepPrevious ? keepPreviousData : undefined,
  });
  const results = query.data?.results ?? [];
  return {
    results, byId: new Map(results.map(r => [r.cardId, r])), bySlug: new Map(results.map(r => [r.slug, r])),
    profileSummaryAr: query.data?.profileSummaryAr, disclaimerAr: query.data?.disclaimerAr,
    computedAt: query.data?.computedAt, isLoading: query.isLoading, isError: query.isError, refetch: query.refetch,
    isStale: query.isPlaceholderData || query.isFetching,
  };
}
/** Values for any profile (the home hero's live pick): the previous answer stays, dimmed, while the next loads. */
export function useCardValuesFor(profile: SpendingProfile | null, namespace = "pick") { return useValues(profile, namespace, true); }
export function useCardValues() { return useValues(useMySpending().profile, "personal"); }
const typical: SpendingProfile = { ...DEFAULT_SPEND, monthlySalary: DEFAULT_SALARY, monthlySpend: Object.values(DEFAULT_SPEND).reduce((a, b) => a + b, 0) };
export function useTypicalCardValues() {
  return { ...useValues(typical, "typical"), monthlyTotal: typical.monthlySpend!, labelAr: `لإنفاق نموذجي ${formatSAR(typical.monthlySpend)} شهرياً` };
}
