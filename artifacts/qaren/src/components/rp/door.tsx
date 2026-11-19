import { Link } from "wouter";
import { PageBand } from "@/components/rp/shell";
import { NAMES } from "@/lib/names";
import "./door.css";

/** «العروض» (the header's door, 17 Nov 2026) has two tabs: the banks' own offers (/offers) first, then the online
 * stores (/shops). */
export function ShopTabs({ active }: { active: "online" | "bank" }) {
  return (
    <nav className="sh-tabs" aria-label="العروض">
      <Link href="/offers" className={active === "bank" ? "is-on" : undefined} aria-current={active === "bank" ? "page" : undefined} data-testid="tab-shops-bank">
        {NAMES.offers}
      </Link>
      <Link href="/shops" className={active === "online" ? "is-on" : undefined} aria-current={active === "online" ? "page" : undefined} data-testid="tab-shops-online">
        {NAMES.stores}
      </Link>
    </nav>
  );
}

/** What each tab is for, in one line (Innovation Scout's brief A2, 19 Nov 2026; Nasser's option B at 02:18). */
export const DOOR_LINE = {
  bank: "خصومات بنكك في المطاعم والفنادق والمحلات.",
  online: "اختر المتجر، ونقول لك بأي بطاقة تدفع.",
} as const;

/**
 * The top both tabs share (Innovation Scout's brief A, 19 Nov 2026): the page's title, the two tabs, and one line
 * saying what the tab is for. The page's own controls and its list follow, with nothing else above the list. The
 * same height sits above the tabs on both pages, so switching tabs never moves them. On a phone the title has no
 * tinted band and no breadcrumb, as the offers page has had since «اللمسة».
 */
export function DoorTop({ active }: { active: "online" | "bank" }) {
  const bank = active === "bank";
  return (
    <div className="rp-door">
      <PageBand
        tone="band"
        title={bank ? NAMES.offers : NAMES.stores}
        crumbs={bank ? [{ label: NAMES.offers }] : [{ label: NAMES.offers, href: "/offers" }, { label: NAMES.stores }]}
        crumbsWide
        disclosure={false}
      />
      <div className="rp-container rp-door-top">
        <ShopTabs active={active} />
        <p className="rp-door-line" data-testid="text-door-line">
          {DOOR_LINE[active]}
        </p>
      </div>
    </div>
  );
}
