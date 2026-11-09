import * as React from "react";
import { MobileBottomNav, SiteFooter, SiteHeader } from "@/components/rp/shell";
import { CompareBar } from "@/components/rp/compare-bar";
import { RayyanFab } from "@/components/rp/rayyan-promo";
import { MySpendingSync } from "@/hooks/use-my-spending";
import { SituationSync } from "@/hooks/use-situation";
import { ProfileSheetHost } from "@/components/rp/profile-sheet";
import { WeeklyEmailInviteHost } from "@/components/rp/weekly-email";
import { useCompare } from "@/hooks/use-compare";
import { useLocation } from "wouter";
import { motion, useReducedMotion } from "framer-motion";
import { motionTiming } from "@/lib/motion";
import { useHashScroll } from "@/hooks/use-hash-scroll";

interface ShellProps {
  children: React.ReactNode;
}

export function Shell({ children }: ShellProps) {
  const [location] = useLocation();
  const reducedMotion = useReducedMotion();
  const { cardIds, clearCards, toggleCard } = useCompare();
  const isAdmin = location === "/admin" || location.startsWith("/admin/");
  const isCardBrowsing =
    location === "/cards" ||
    (location.startsWith("/cards/") && location !== "/cards/compare");
  const showCompareTray = !isAdmin && isCardBrowsing && cardIds.length > 0;
  useHashScroll();
  return (
    <div
      dir="rtl"
      className={`min-h-[100dvh] flex flex-col bg-background ${isAdmin ? "rp-admin-shell" : "rp-public"}`}
    >
      <SiteHeader />
      <motion.main
        key={isAdmin ? "admin" : location}
        initial={isAdmin || reducedMotion ? false : { opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: motionTiming.base, ease: motionTiming.easeOut }}
        className="flex flex-1 flex-col pb-16 md:pb-0"
      >
        {children}
      </motion.main>
      <SiteFooter />
      {showCompareTray && <div aria-hidden className="h-[calc(11rem+env(safe-area-inset-bottom))] shrink-0 md:h-28" />}
      {!isAdmin && isCardBrowsing && (
        <CompareBar ids={cardIds} onClear={clearCards} onRemove={(id) => toggleCard(id, false)} />
      )}
      {!isAdmin && isCardBrowsing && cardIds.length === 0 && <RayyanFab where={location} />}
      <MobileBottomNav />
      {!isAdmin && (
        <>
          <MySpendingSync />
          <SituationSync />
          <ProfileSheetHost />
          <WeeklyEmailInviteHost />
        </>
      )}
    </div>
  );
}
