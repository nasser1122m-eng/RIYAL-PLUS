import * as React from "react";
import { MobileBottomNav, SiteFooter, SiteHeader } from "@/components/rp/shell";
import { CompareBar } from "@/components/rp/compare-bar";
import { DashRail } from "@/components/rp/dash-rail";
import { SampleBar } from "@/components/rp/sample-bar";
import { WalkBar, WalkNext } from "@/components/rp/walk";
import { MySpendingSync } from "@/hooks/use-my-spending";
import { SituationSync } from "@/hooks/use-situation";
import { ProfileSheetHost } from "@/components/rp/profile-sheet";
import { WeeklyEmailInviteHost } from "@/components/rp/weekly-email";
import { useCompare } from "@/hooks/use-compare";
import { useLocation } from "wouter";
import { motion, useReducedMotion } from "framer-motion";
import { motionTiming } from "@/lib/motion";
import { useHashScroll } from "@/hooks/use-hash-scroll";
import { useScrollReveal } from "@/components/layout/reveal";
import { V4_HOME } from "@/lib/features";
import { V4Foot, V4Nav, V4Tabs } from "@/v4/chrome";
import "@/v4/v4.css";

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
  // «اللمسة» (18 Nov 2026): sections below the first screen ease in once as they scroll into view.
  useScrollReveal(isAdmin ? "admin" : location);
  // 6 Dec 2026 (Renad: «حوّل كل القديم للجديد»): while the new home is the home, every older page stands inside the
  // new pages' frame (their header, footer and the phone's menu) and takes their colours and type (v4.css «v4-old»).
  // What each older page does is untouched. The admin keeps its own frame.
  const renewed = V4_HOME && !isAdmin;
  React.useEffect(() => {
    if (!renewed) return;
    const root = document.documentElement;
    root.classList.add("v4-on");
    return () => root.classList.remove("v4-on");
  }, [renewed]);
  if (renewed) {
    return (
      <div dir="rtl" className="min-h-[100dvh] flex flex-col rp-public v4-old">
        <div className="v4 v4-site v4-old-frame"><V4Nav /></div>
        <main className="flex flex-1 flex-col">
          <SampleBar />
          {children}
        </main>
        <div className="v4 v4-site v4-old-frame"><V4Foot /><V4Tabs /></div>
        {showCompareTray && <div aria-hidden className="h-[calc(5.5rem+env(safe-area-inset-bottom))] shrink-0 md:h-24" />}
        {isCardBrowsing && <CompareBar ids={cardIds} onClear={clearCards} onRemove={(id) => toggleCard(id, false)} />}
        <MySpendingSync />
        <SituationSync />
        <ProfileSheetHost />
        <WeeklyEmailInviteHost />
      </div>
    );
  }
  return (
    <div
      dir="rtl"
      className={`min-h-[100dvh] flex flex-col bg-background ${isAdmin ? "rp-admin-shell" : "rp-public"}`}
    >
      <SiteHeader />
      {/* 28 Nov 2026 (the owner): the four boards as four circles over each of them, outside the page's fade so only
          the filled circle changes from board to board. */}
      {!isAdmin && <DashRail />}
      <motion.main
        key={isAdmin ? "admin" : location}
        initial={isAdmin || reducedMotion ? false : { opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: motionTiming.base, ease: motionTiming.easeOut }}
        className="flex flex-1 flex-col"
      >
        {/* 20 Nov 2026 (Nasser's builder prompt): a page opened as a step of the plan carries its place and the next step. */}
        {!isAdmin && <WalkBar />}
        {/* 5 Dec 2026: while the statement for trying fills his sections, each says so at its top. */}
        {!isAdmin && <SampleBar />}
        {children}
        {!isAdmin && <WalkNext />}
      </motion.main>
      <SiteFooter />
      {showCompareTray && <div aria-hidden className="h-[calc(5.5rem+env(safe-area-inset-bottom))] shrink-0 md:h-24" />}
      {!isAdmin && isCardBrowsing && (
        <CompareBar ids={cardIds} onClear={clearCards} onRemove={(id) => toggleCard(id, false)} />
      )}
      {/* 15 Nov 2026: no floating «اسأل ريال+» over the cards; the card page and the cards list carry it in the page. */}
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
