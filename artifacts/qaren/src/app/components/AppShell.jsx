// Adapted for ريال+: there is no sign-in, so nothing here signs out (that button erased nothing a visitor expects).
// The round button opens «الحسابات», where the statements kept on the device are listed and can be removed.
import { Link, useRouterState } from "@/app/shim/router";
import {
  CreditCard,
  Gauge,
  Landmark,
  LayoutDashboard,
  ReceiptText,
  ShieldCheck,
  Repeat,
  Sparkles,
  Target,
  UserRound,
} from "lucide-react";
import RenewalBell from "@/app/components/notifications/RenewalBell";
import SampleBar from "@/app/components/SampleBar";
import { useAuth } from "@/app/lib/AuthContext";
import { initials } from "@/app/lib/format";
import { cn } from "@/app/lib/utils";

const NAV = [
  { to: "/", label: "نظرة عامة", short: "نظرة", Icon: LayoutDashboard },
  { to: "/engine", label: "المحرك", short: "المحرك", Icon: Gauge },
  { to: "/transactions", label: "العمليات", short: "عمليات", Icon: ReceiptText },
  { to: "/budgets", label: "الميزانيات", short: "ميزانيات", Icon: Target },
  { to: "/cards", label: "مستشار البطاقات", short: "بطاقات", Icon: CreditCard },
  { to: "/subscriptions", label: "الاشتراكات", short: "اشتراكات", Icon: Repeat },
  { to: "/accounts", label: "الحسابات", short: "حسابات", Icon: Landmark },
];

export default function AppShell({ children }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { user } = useAuth();
  const name = user?.full_name || "زائر";
  const isActive = (to) => (to === "/" ? pathname === "/" : pathname.startsWith(to));

  return (
    <div className="relative min-h-screen bg-canvas">
      {/* Ambient warm glows */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -left-32 -top-40 z-0 h-[480px] w-[480px] rounded-full bg-[#ffc3a8] opacity-60 blur-[70px] [animation:drift_9s_ease-in-out_infinite_alternate]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -right-36 top-[420px] z-0 h-[380px] w-[380px] rounded-full bg-[#FFD98A] opacity-40 blur-[70px] [animation:drift_11s_ease-in-out_infinite_alternate-reverse]"
      />

      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 right-0 z-30 hidden w-[252px] flex-col border-l border-ink/[0.06] bg-white/70 px-5 py-7 backdrop-blur-xl lg:flex">
        <div className="flex items-center justify-between gap-2">
          <Brand />
          <RenewalBell />
        </div>

        <nav className="mt-6 flex flex-1 flex-col gap-1.5">
          {NAV.map(({ to, label, Icon }) => (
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
              <Icon
                className={cn("h-[18px] w-[18px]", isActive(to) ? "text-white" : "text-ink-faint")}
                strokeWidth={2.1}
              />
              {label}
            </Link>
          ))}
        </nav>

        <div className="rounded-[24px] bg-[#FFF4EC] p-4">
          <div className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-full bg-brand text-[11px] font-bold text-white">
              {initials(name) || "SW"}
            </span>
            <div className="min-w-0">
              <p className="truncate text-[12.5px] font-bold text-ink">{name}</p>
              <p className="truncate text-[11px] text-ink-faint">بدون تسجيل دخول</p>
            </div>
          </div>
          <Link
            to="/accounts"
            className="focus-ring mt-3 flex w-full items-center gap-2 rounded-full px-2 py-1.5 text-[11.5px] font-bold text-ink-soft transition-colors hover:bg-white hover:text-ink"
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
            <RenewalBell />
            <Link
              to="/accounts"
              className="grid h-11 w-11 place-items-center rounded-full bg-white text-brand shadow-soft"
              aria-label="الحسابات وبياناتك"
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
          {NAV.map(({ to, short, Icon }) => (
            <Link
              key={to}
              to={to}
              className={cn(
                "flex min-w-0 flex-1 flex-col items-center gap-1 px-0.5 py-2.5 text-[9.5px] font-bold transition-colors",
                isActive(to) ? "text-brand" : "text-ink-faint",
              )}
            >
              <Icon className="h-[19px] w-[19px]" strokeWidth={isActive(to) ? 2.4 : 2} />
              <span className="w-full truncate text-center">{short}</span>
            </Link>
          ))}
        </div>
      </nav>
    </div>
  );
}

function Brand() {
  return (
    <Link to="/" className="flex items-center gap-2.5">
      <span className="grid h-9 w-9 place-items-center rounded-[13px] bg-brand text-white shadow-[0_8px_18px_-8px_rgba(243,107,79,0.9)]">
        <Sparkles className="h-[17px] w-[17px]" strokeWidth={2.3} />
      </span>
      <span className="text-[16.5px] font-extrabold tracking-tight text-ink">
        ريال+
      </span>
    </Link>
  );
}