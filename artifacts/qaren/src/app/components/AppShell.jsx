// Adapted for ريال+: there is no sign-in, so nothing here signs out (that button erased nothing a visitor expects).
// The sections not opened yet (lib/soon.js) are shown faded with «قريباً», and say so when tapped.
// The round button opens «الحسابات», where the statements kept on the device are listed and can be removed.
import { useState } from "react";
import { Link, useNavigate, useRouterState } from "@/app/shim/router";
import { ChartPie, CreditCard, Gauge, House, Landmark, ReceiptText, ShieldCheck, Repeat, Target, UserRound, Wallet } from "lucide-react";
import Logo from "@/app/components/Logo";
import SampleBar from "@/app/components/SampleBar";
import { SoonDialog, usePeeked } from "@/app/components/Soon";
import { OFF_MENU, isHidden, isSoon } from "@/app/lib/soon";
import { useAuth } from "@/app/lib/AuthContext";
import { useAccount } from "@/app/lib/account";
import { initials } from "@/app/lib/format";
import { cn } from "@/app/lib/utils";

const NAV = [
  { to: "/", label: "الرئيسية", short: "الرئيسية", Icon: House },
  { to: "/engine", label: "المحرك", short: "المحرك", Icon: Gauge },
  { to: "/spending", label: "صرفي", short: "صرفي", Icon: ChartPie },
  { to: "/transactions", label: "العمليات", short: "عمليات", Icon: ReceiptText },
  { to: "/budgets", label: "الميزانيات", short: "ميزانيات", Icon: Target },
  { to: "/cards", label: "مستشار البطاقات", short: "بطاقات", Icon: CreditCard },
  { to: "/subscriptions", label: "الاشتراكات", short: "اشتراكات", Icon: Repeat },
  // Partners' cashback is a page for showing only: its figures are examples, and it says so at its top.
  { to: "/cashback", label: "الكاش باك", short: "كاش باك", Icon: Wallet },
  { to: "/accounts", label: "الحسابات", short: "حسابات", Icon: Landmark },
].filter((item) => !isHidden(item.to) && !OFF_MENU.includes(item.to));

export default function AppShell({ children }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { user } = useAuth();
  const account = useAccount();
  const name = account.name || user?.full_name || "زائر";
  const isActive = (to) => (to === "/" ? pathname === "/" : pathname.startsWith(to));
  const [soon, setSoon] = useState(null);
  const peeked = usePeeked();
  const navigate = useNavigate();
  // Asked once in a visit: after «خذ نظرة» the place opens straight away, still marked «قريباً».
  const openSoon = (to) => (peeked.includes(to) ? navigate({ to }) : setSoon(to));

  return (
    <div className="relative min-h-screen bg-canvas">
      {/* Ambient warm glows */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -left-32 -top-40 z-0 h-[480px] w-[480px] rounded-full bg-[#FFC3A8] opacity-60 blur-[70px] [animation:drift_9s_ease-in-out_infinite_alternate]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -right-36 top-[420px] z-0 h-[380px] w-[380px] rounded-full bg-[#FFD98A] opacity-40 blur-[70px] [animation:drift_11s_ease-in-out_infinite_alternate-reverse]"
      />

      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 right-0 z-30 hidden w-[252px] flex-col border-l border-ink/[0.06] bg-white/70 px-5 py-7 backdrop-blur-xl lg:flex">
        <div className="flex items-center justify-between gap-2">
          <Brand />
        </div>

        <nav className="mt-6 flex flex-1 flex-col gap-1.5">
          {NAV.map(({ to, label, Icon }) =>
            isSoon(to) ? (
              <button
                key={to}
                type="button"
                onClick={() => openSoon(to)}
                className="focus-ring flex items-center gap-3 rounded-full px-4 py-3 text-start text-[13.5px] font-bold text-ink-faint/70 transition-colors hover:bg-[#FFF0E6]"
              >
                <Icon className="h-[18px] w-[18px] opacity-60" strokeWidth={2.1} />
                {label}
                <span className="ms-auto rounded-full bg-[#FFE9B8] px-2 py-0.5 text-[10px] font-extrabold text-[#8A5A00]">قريباً</span>
              </button>
            ) : (
              <Link
                key={to}
                to={to}
                className={cn(
                  "focus-ring group flex items-center gap-3 rounded-full px-4 py-3 text-[13.5px] font-bold transition-colors",
                  isActive(to)
                    ? "bg-brand text-white shadow-[0_8px_20px_rgba(243,107,79,0.3)]"
                    : "text-ink-soft hover:bg-[#FFF0E6] hover:text-ink",
                )}
              >
                <Icon className={cn("h-[18px] w-[18px]", isActive(to) ? "text-white" : "text-ink-faint")} strokeWidth={2.1} />
                {label}
              </Link>
            ),
          )}
        </nav>

        <div className="rounded-[24px] bg-[#FFF4EC] p-4">
          <div className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-full bg-brand text-[11px] font-bold text-white">
              {initials(name) || "SW"}
            </span>
            <div className="min-w-0">
              <p className="truncate text-[12.5px] font-bold text-ink">{name}</p>
              <p className="truncate text-[11px] text-ink-faint">{account.signedIn ? account.email || "مسجّل دخول" : "بدون تسجيل دخول"}</p>
            </div>
          </div>
          <Link
            to="/account"
            className="focus-ring mt-3 flex w-full items-center gap-2 rounded-full px-2 py-1.5 text-[11.5px] font-bold text-ink-soft transition-colors hover:bg-white hover:text-ink"
            data-testid="side-account"
          >
            <UserRound className="h-3.5 w-3.5" /> حسابي
          </Link>
          <Link
            to="/accounts"
            className="focus-ring flex w-full items-center gap-2 rounded-full px-2 py-1.5 text-[11.5px] font-bold text-ink-soft transition-colors hover:bg-white hover:text-ink"
          >
            <ShieldCheck className="h-3.5 w-3.5" /> بياناتك محفوظة في جهازك
          </Link>
        </div>
      </aside>

      {/* Mobile top bar */}
      <header className="sticky top-0 z-30 border-b border-ink/[0.06] bg-canvas/85 px-4 py-3 backdrop-blur-xl lg:hidden">
        <div className="flex items-center justify-between">
          <Brand />
          <div className="flex items-center gap-2">
            <Link
              to="/account"
              className="grid h-11 w-11 place-items-center rounded-full bg-white text-brand shadow-soft"
              aria-label="حسابي"
              data-testid="top-account"
            >
              <UserRound className="h-[18px] w-[18px]" />
            </Link>
          </div>
        </div>
      </header>

      <main className="relative z-10 lg:pr-[252px]">
        <div className="mx-auto w-full max-w-[1180px] px-4 pb-28 pt-6 sm:px-6 lg:px-9 lg:pb-16 lg:pt-12">
          <SampleBar />
          {children}
        </div>
      </main>

      {/* Mobile bottom nav */}
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-ink/[0.06] bg-white/90 px-1.5 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden">
        <div className="flex items-stretch justify-between">
          {NAV.map(({ to, short, Icon }) =>
            isSoon(to) ? (
              <button
                key={to}
                type="button"
                onClick={() => openSoon(to)}
                className="relative flex min-w-0 flex-1 flex-col items-center gap-1 px-0.5 py-2.5 text-[9.5px] font-bold text-ink-faint/55"
                data-testid={`soon-nav-${to.slice(1)}`}
              >
                <Icon className="h-[19px] w-[19px] opacity-50" strokeWidth={2} />
                <span className="w-full truncate text-center">{short}</span>
                <span className="absolute top-0.5 rounded-full bg-[#FFE9B8] px-1.5 text-[8px] font-extrabold leading-[1.6] text-[#8A5A00]">قريباً</span>
              </button>
            ) : (
              <Link
                key={to}
                to={to}
                className={cn(
                  "flex min-h-[56px] min-w-0 flex-1 flex-col items-center justify-center gap-1 px-0.5 py-2 text-[11px] font-bold transition-colors",
                  isActive(to) ? "text-brand" : "text-ink-faint",
                )}
              >
                <Icon className="h-[21px] w-[21px]" strokeWidth={isActive(to) ? 2.4 : 2} />
                <span className="w-full truncate text-center">{short}</span>
              </Link>
            ),
          )}
        </div>
      </nav>
      <SoonDialog path={soon} onClose={() => setSoon(null)} />
    </div>
  );
}

function Brand() {
  return (
    // The mark leads out of the app to the site's front page ("~" is the router's way out of /app).
    <Link to="~/" className="flex items-center" aria-label="ريال+: الصفحة الأولى" data-testid="brand-home">
      <Logo className="h-10 w-10" />
    </Link>
  );
}