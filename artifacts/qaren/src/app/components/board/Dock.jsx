// ريال+: the four places of the app, at the foot of every page on a phone (1 Jan 2027, the owner's reference):
// from the right «الرئيسية», «بطاقاتي», «باقاتي», «خطتي». The one he is on carries a short line above it.
import { Link } from "@/app/shim/router";
import { BillsIcon, HomeIcon, TasksIcon, WalletIcon } from "@/app/components/board/icons";

export const DOCK = [
  { to: "/home", short: "الرئيسية", Icon: HomeIcon },
  { to: "/cards", short: "بطاقاتي", Icon: WalletIcon },
  { to: "/subscriptions", short: "باقاتي", Icon: BillsIcon },
  { to: "/plan", short: "خطتي", Icon: TasksIcon },
];

export default function Dock({ isActive }) {
  return (
    // "fixed bottom-0" are named for the checks that measure the bar; the look is .rp-dock's.
    <nav className="rp-dock fixed bottom-0 lg:hidden" aria-label="القائمة الرئيسية" data-testid="dock">
      <div>
        {DOCK.map(({ to, short, Icon }) => (
          <Link key={to} to={to} className="rp-tab" aria-current={isActive(to) ? "page" : undefined} data-testid={`nav-${to.slice(1)}`}>
            <Icon size={23} />
            {short}
          </Link>
        ))}
      </div>
    </nav>
  );
}
