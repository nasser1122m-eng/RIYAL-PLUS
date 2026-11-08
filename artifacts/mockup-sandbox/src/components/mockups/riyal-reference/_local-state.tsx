import { forwardRef, useState, type AnchorHTMLAttributes, type ReactNode } from "react";
import homeSnapshot from "./home.snapshot.json";
import cardsSnapshot from "./cards.snapshot.json";

// Public catalogue only. Keep the server's published values (including source
// disclaimers) untouched; only relocate its public media to sandbox-owned files.
function relocateMedia<T>(value: T): T {
  if (Array.isArray(value)) return value.map(relocateMedia) as T;
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [
      key,
      (key === "imageUrl" || key === "logoUrl") && typeof item === "string"
        ? `/__mockup/images/riyal-reference/${new URL(item, "http://localhost").pathname.split("/").pop()}`
        : relocateMedia(item),
    ])) as T;
  }
  return value;
}

export type CreditCard = Omit<(typeof cardsSnapshot)[number], "earnRates"> & {
  earnRates: Record<string, number> | null;
};
const cards = relocateMedia(cardsSnapshot) as CreditCard[];
const snapshot = relocateMedia(homeSnapshot);
const home = {
  ...snapshot,
  topCashbackCard: snapshot.topCashbackCard as CreditCard,
  bestTravelCard: snapshot.bestTravelCard as CreditCard,
};
const refetch = async () => undefined;
export function useGetHome() {
  return { data: home, isLoading: false, isError: false, refetch };
}
export function useListCards(_options: { sort: string; limit: number }) {
  return { data: cards, isLoading: false, isError: false, refetch };
}
export function useCompare() {
  const [cardIds, setCardIds] = useState<number[]>([]);
  return {
    cardIds,
    toggleCard: (id: number, add: boolean) => setCardIds((ids) =>
      add ? (ids.includes(id) ? ids : [...ids, id]) : ids.filter((item) => item !== id)),
  };
}

// Links retain their source destinations for traceability without leaving the
// reference. Route state is intentionally isolated from the sandbox router.
export const Link = forwardRef<HTMLAnchorElement, AnchorHTMLAttributes<HTMLAnchorElement>>(
  function Link({ href, onClick, ...props }, ref) {
    return <a {...props} href={href} ref={ref} onClick={(event) => {
      event.preventDefault();
      onClick?.(event);
    }} />;
  },
);
export function useLocation(): [string, (destination: string) => void] {
  return useState("/");
}
export function useAuth() { return { isSignedIn: false }; }
export function useUser(): { user: { imageUrl?: string; firstName?: string } | null } {
  return { user: null };
}
export function useClerk() {
  return { signOut: (_options: { redirectUrl: string }) => undefined };
}
export function SignInButton({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
