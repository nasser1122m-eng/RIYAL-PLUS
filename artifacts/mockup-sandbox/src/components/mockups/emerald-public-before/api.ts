import { useEffect, useState } from "react";
import type { CreditCard, HomeData, Offer, UserCard } from "./api-types";

type QueryState<T> = {
  data?: T;
  isLoading: boolean;
  error: Error | null;
};

function useFetch<T>(url: string, enabled = true): QueryState<T> {
  const [state, setState] = useState<QueryState<T>>({
    data: undefined,
    isLoading: enabled,
    error: null,
  });

  useEffect(() => {
    if (!enabled) {
      setState({ data: undefined, isLoading: false, error: null });
      return;
    }

    let disposed = false;
    setState((previous) => ({ ...previous, isLoading: true, error: null }));
    fetch(url, { headers: { Accept: "application/json" } })
      .then(async (response) => {
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}: تعذر تحميل البيانات`);
        }
        return (await response.json()) as T;
      })
      .then((data) => {
        if (!disposed) setState({ data, isLoading: false, error: null });
      })
      .catch((cause: unknown) => {
        if (disposed) return;
        const error =
          cause instanceof Error ? cause : new Error("تعذر تحميل البيانات");
        setState({ data: undefined, isLoading: false, error });
      });

    return () => {
      disposed = true;
    };
  }, [enabled, url]);

  return state;
}

export function useGetHome() {
  return useFetch<HomeData>("/api/home");
}

export function useListCards(params: {
  category?: string;
  sort?: string;
  limit?: number;
}) {
  const search = new URLSearchParams();
  if (params.category) search.set("category", params.category);
  if (params.sort) search.set("sort", params.sort);
  if (params.limit) search.set("limit", String(params.limit));
  const query = search.toString();
  return useFetch<CreditCard[]>(`/api/cards${query ? `?${query}` : ""}`);
}

export function useListMyCards({
  query,
}: {
  query?: { enabled?: boolean; queryKey?: readonly unknown[] };
}) {
  return useFetch<UserCard[]>("/api/me/cards", query?.enabled ?? true);
}

export function useListMyOffers({
  query,
}: {
  query?: { enabled?: boolean; queryKey?: readonly unknown[] };
}) {
  return useFetch<Offer[]>("/api/me/offers", query?.enabled ?? true);
}

export function getListMyCardsQueryKey() {
  return ["/api/me/cards"] as const;
}

export function getListMyOffersQueryKey() {
  return ["/api/me/offers"] as const;
}