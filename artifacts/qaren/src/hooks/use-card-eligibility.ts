import { useCallback, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { checkCardEligibility, type CardEligibility, type EligibilityFilter } from "@workspace/api-client-react";
import { useSituation } from "./use-situation";

/**
 * «أتأهل لها» for pages that list catalogue cards: the server checks the saved
 * situation against every card; the page hides `ineligible` ones unless the
 * visitor asks to see them. Unknown conditions never hide a card.
 */
export function useCardEligibility() {
  const { situation, answered } = useSituation();
  const [showHidden, setShowHidden] = useState(false);
  const key = situation ? JSON.stringify(situation) : "";
  const query = useQuery({
    queryKey: ["rp-card-eligibility", key],
    queryFn: ({ signal }) => checkCardEligibility(situation!, { signal }),
    enabled: answered,
    staleTime: 10 * 60 * 1000,
  });
  const data = answered ? query.data : undefined;
  const byId = useMemo(() => new Map<number, CardEligibility>((data?.results ?? []).map((r) => [r.cardId, r])), [data]);
  const active = answered && !!query.data;
  // Ineligible cards are always out of the main list; «أظهرها» lists them separately.
  const hides = useCallback(
    (id: number) => active && byId.get(id)?.status === "ineligible",
    [active, byId],
  );
  return {
    answered,
    active,
    byId,
    showHidden,
    setShowHidden,
    isLoading: answered && query.isLoading,
    isError: answered && query.isError,
    /** True when the card should be left out of this list. */
    hides,
  };
}

/** The request-only filter the ranking endpoints take, built from the saved situation. */
export function useEligibilityRequest(): {
  filter: EligibilityFilter | null;
  showHidden: boolean;
  setShowHidden: (v: boolean) => void;
} {
  const { situation } = useSituation();
  const [showHidden, setShowHidden] = useState(false);
  const filter = useMemo(
    () => (situation ? { situation, showHidden } : null),
    [situation, showHidden],
  );
  return { filter, showHidden, setShowHidden };
}
