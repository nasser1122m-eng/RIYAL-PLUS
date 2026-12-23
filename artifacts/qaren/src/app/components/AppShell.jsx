// ريال+: the app's frame. Two sections and no sign-in (23 Dec 2026): the cards adviser and the commitments.
// What he types stays on his device, so the frame says so and carries the one button that clears it.
import { useState } from "react";
import { Link, useRouterState } from "@/app/shim/router";
import { CreditCard, Repeat, ShieldCheck, Trash2 } from "lucide-react";
import Logo from "@/app/components/Logo";
import { clearDeviceData } from "@/app/api/base44Client";
import { cn } from "@/app/lib/utils";

const NAV = [
  { to: "/cards", label: "مستشار البطاقات", short: "البطاقات", Icon: CreditCard },
  { to: "/subscriptions", label: "الاشتراكات", short: "الاشتراكات", Icon: Repeat },
];

/** Says where his figures are kept, and clears them when he asks twice. */
function DeviceData({ className }) {
  const [asking, setAsking] = useState(false);
  const clear = () => {
    clearDeviceData();
    window.location.reload();
  };
  return (
    <div className={cn("text-[12px] leading-[1.8] text-ink-faint", className)} data-testid="device-data">
      <p className="flex items-center gap-1.5 font-bold text-ink-soft">
        <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-brand" /> أرقامك تنحفظ في جهازك فقط
      </p>
      {asking ? (
        <p className="mt-1.5 flex flex-wrap items-center gap-2">
          <span>ينمسح صرفك وبطاقاتك والتزاماتك من هذا الجهاز.</span>
          <button type="button" onClick={clear} className="focus-ring min-h-[44px] rounded-full bg-rose px-5 text-[12.5px] font-bold text-white" data-testid="clear-data-yes">
            امسح
          </button>
          <button type="button" onClick={() => setAsking(false)} className="focus-ring min-h-[44px] rounded-full bg-white px-5 text-[12.5px] font-bold text-ink shadow-soft">
            لا
          </button>
        </p>
      ) : (
        <button type="button" onClick={() => setAsking(true)} className="focus-ring mt-1 inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-1 text-[12px] font-bold text-ink-soft underline underline-offset-4" data-testid="clear-data">
          <Trash2 className="h-3.5 w-3.5" /> امسح بياناتي
        </button>
      )}
    </div>
  );
}

export default function AppShell({ children }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const isActive = (to) => pathname.startsWith(to);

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
        <Brand />
        <nav className="mt-6 flex flex-1 flex-col gap-1.5" aria-label="أقسام ريال+">
          {NAV.map(({ to, label, Icon }) => (
            <Link
              key={to}
              to={to}
              className={cn(
                "focus-ring group flex items-center gap-3 rounded-full px-4 py-3 text-[13.5px] font-bold transition-colors",
                isActive(to) ? "bg-brand text-white shadow-[0_8px_20px_rgba(243,107,79,0.3)]" : "text-ink-soft hover:bg-[#FFF0E6] hover:text-ink",
              )}
            >
              <Icon className={cn("h-[18px] w-[18px]", isActive(to) ? "text-white" : "text-ink-faint")} strokeWidth={2.1} />
              {label}
            </Link>
          ))}
        </nav>
        <DeviceData className="rounded-[24px] bg-[#FFF4EC] p-4" />
      </aside>

      {/* Mobile top bar */}
      <header className="sticky top-0 z-30 border-b border-ink/[0.06] bg-canvas/85 px-4 py-3 backdrop-blur-xl lg:hidden">
        <Brand />
      </header>

      <main className="relative z-10 lg:pr-[252px]">
        <div className="mx-auto w-full max-w-[1180px] px-4 pb-28 pt-6 sm:px-6 lg:px-9 lg:pb-16 lg:pt-12">
          {children}
          <footer className="mt-10 border-t border-ink/[0.06] px-1 pt-5">
            <DeviceData className="lg:hidden" />
            <p className="mt-3 flex gap-4 text-[12px] font-bold text-ink-faint">
              <Link to="~/privacy" className="focus-ring inline-flex min-h-[44px] min-w-[44px] items-center underline underline-offset-4">الخصوصية</Link>
              <Link to="~/terms" className="focus-ring inline-flex min-h-[44px] min-w-[44px] items-center underline underline-offset-4">الشروط</Link>
            </p>
          </footer>
        </div>
      </main>

      {/* Mobile bottom nav */}
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-ink/[0.06] bg-white/90 px-1.5 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden" aria-label="أقسام ريال+">
        <div className="flex items-stretch justify-between">
          {NAV.map(({ to, short, Icon }) => (
            <Link
              key={to}
              to={to}
              className={cn("focus-ring flex min-h-[56px] min-w-0 flex-1 flex-col items-center justify-center gap-1 px-0.5 py-2 text-[12px] font-bold transition-colors", isActive(to) ? "text-brand-deep" : "text-ink-soft")}
              aria-current={isActive(to) ? "page" : undefined}
              data-testid={`nav-${to.slice(1)}`}
            >
              <Icon className="h-[21px] w-[21px]" strokeWidth={isActive(to) ? 2.4 : 2} />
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
    // The mark leads out of the app to the site's front page ("~" is the router's way out of /app).
    <Link to="~/" className="focus-ring inline-flex min-h-[44px] min-w-[44px] items-center rounded-full" aria-label="ريال+: الصفحة الأولى" data-testid="brand-home">
      <Logo className="h-10 w-10" />
    </Link>
  );
}
