import { Link, useLocation } from "wouter";
import { BadgePercent, CalendarClock, Lock, ReceiptText, Wallet, type LucideIcon } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { trackEvent } from "@/lib/analytics";
import { CARDS_ONLY } from "@/lib/features";
import { isGuest, isMemberPage } from "@/lib/guest";
import { onDemo, siteTabs, tabOf, type SiteTab } from "@/lib/site-tabs";
import "./dash-rail.css";

/**
 * The four boards, one row of circles over each of them (28 Nov 2026, the owner: «when someone goes to my wallet
 * there is no going to the next dashboard, so I want four circles at the top with signs to which dashboard is this»).
 * Without an account the bar is «الرئيسية» and «تسجيل الدخول», so from «محفظتي» there was no way on to the other three.
 *
 * The order, the names and the signs are the bar's own (lib/site-tabs.ts, components/rp/shell.tsx): his wallet, his
 * commitments, his spending, his offers. The circle of the board he is on is filled. A board that opens with an
 * account only (lib/guest.ts) carries a small lock for a visitor, and still leads to its page, which says so.
 */
const SIGN: Partial<Record<SiteTab, LucideIcon>> = { wallet: Wallet, commit: CalendarClock, daily: ReceiptText, deals: BadgePercent };

export function DashRail() {
  const [loc] = useLocation();
  const { isSignedIn, isLoaded } = useAuth();
  const here = tabOf(loc);
  if (!CARDS_ONLY || onDemo(loc) || !here || !SIGN[here]) return null;
  const guest = isGuest(isLoaded, isSignedIn);
  const boards = siteTabs(loc, true).filter((b) => SIGN[b.tab]);
  return (
    <nav className="dr" aria-label="لوحاتك" dir="rtl" data-testid="dash-rail">
      <ol>
        {boards.map(({ tab, label, href }) => {
          const Icon = SIGN[tab]!;
          const on = tab === here;
          const locked = guest && isMemberPage(href);
          return (
            <li key={tab} className={on ? "is-on" : undefined}>
              <Link href={href} aria-current={on ? "page" : undefined} onClick={() => (on ? undefined : trackEvent("dash_rail", { from: here, to: tab }))} data-testid={`link-rail-${tab}`}>
                <span className="dr-dot" aria-hidden>
                  <Icon />
                  {locked ? (
                    <i>
                      <Lock />
                    </i>
                  ) : null}
                </span>
                <span className="dr-name">{label}</span>
                {locked ? <span className="dr-sr">، تفتح بحسابك</span> : null}
              </Link>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
