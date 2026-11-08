import { useEffect, type ReactNode } from "react";
import { useAuth } from "@clerk/react";
import { useLocation } from "wouter";

export default function AccountGuard({ children }: { children: ReactNode }) {
  const { isLoaded, isSignedIn } = useAuth();
  const [, setLocation] = useLocation();
  useEffect(() => {
    if (isLoaded && !isSignedIn) setLocation("/sign-in");
  }, [isLoaded, isSignedIn, setLocation]);
  if (!isLoaded)
    return (
      <div className="rp-container space-y-4 py-12">
        <div className="h-10 w-48 animate-pulse bg-[var(--rp-surface-2)]" />
        <div className="h-56 animate-pulse bg-[var(--rp-surface-2)]" />
      </div>
    );
  if (!isSignedIn) return null;
  return <>{children}</>;
}
