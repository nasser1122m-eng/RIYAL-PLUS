// ريال+: the app's frame. Two sections: the cards adviser and the commitments.
// What he types stays on his device, so the frame says so and carries the one button that clears it.
// 24 Dec 2026, the owner: a visitor who has not registered starts afresh each time he opens the site; registering
// is offered after the result, as a choice, and keeps his figures on this device. So the frame tells a guest that
// his result lasts for the visit and offers to keep it, and tells a member whose account is keeping it.
import { useEffect, useState } from "react";
import { Link, useRouterState } from "@/app/shim/router";
import { CreditCard, House, ListChecks, Repeat, Save, ShieldCheck, Trash2, UserRound } from "lucide-react";
import Logo from "@/app/components/Logo";
import BoardBar from "@/app/components/board/BoardBar";
import Dock from "@/app/components/board/Dock";
import { clearDeviceData } from "@/app/api/base44Client";
import { SIGN_IN, SIGN_UP, useAccount } from "@/app/lib/account";
import { planOf } from "@/app/lib/board";
import { useTheme } from "@/app/lib/theme";
import { cn } from "@/app/lib/utils";

const NAV = [
  // 29 Dec 2026: the one figure and the steps that bring it back (pages/home.jsx). First, so it sits on the right.
  { to: "/home", label: "الرئيسية", short: "الرئيسية", Icon: House },
  // 29 Dec 2026, the owner: «اخفي حسابي و حط الحساب حق التسجيل بس صوره فوق يسار». «حسابي» is no longer a
  // section here; the page is reached from the round mark at the top left (AccountMark, below).
  { to: "/cards", label: "مستشار البطاقات", short: "البطاقات", Icon: CreditCard },
  { to: "/subscriptions", label: "الاشتراكات", short: "الاشتراكات", Icon: Repeat },
  // 1 Jan 2027, the owner's reference for «الرئيسية»: every step, and the ones he took (pages/plan.jsx).
  { to: "/plan", label: "خطتي", short: "خطتي", Icon: ListChecks },
];
// 1 Jan 2027: the two pages drawn as the owner's reference draws them. They carry their own bar at the top, and
// open dark unless he chose the light look (lib/theme.js). The other pages keep the look they had.
const BOARD = ["/home", "/plan"];
const DARK_GROUND = "#19141c";

/** Says where his figures are kept and for how long, offers to keep them, and clears them when he asks twice. */
function DeviceData({ className }) {
  const account = useAccount();
  const [asking, setAsking] = useState(null); // "clear"
  const clear = () => {
    clearDeviceData();
    window.location.reload();
  };
  const quiet = "focus-ring inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-1 text-[13px] font-bold text-ink-soft underline underline-offset-4";
  // 29 Dec 2026: the sign-in service has not answered yet for a browser that may be a member's. Until it does he is
  // told neither «لهذي الزيارة فقط» nor offered «سجّل»: both are a guest's, and he may not be one.
  if (account.open && !account.loaded) {
    return (
      <div className={cn("text-[13px] leading-[1.8] text-ink-faint", className)} data-testid="device-data" data-keeper="checking">
        <p className="flex items-center gap-1.5 font-bold text-ink-soft">
          <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-brand" /> أرقامك ما تطلع من جهازك
        </p>
        <p className="mt-1" role="status" data-testid="kept-checking">
          نتأكد من حسابك…
        </p>
      </div>
    );
  }
  return (
    <div className={cn("text-[13px] leading-[1.8] text-ink-faint", className)} data-testid="device-data" data-keeper={account.signedIn ? "member" : "guest"}>
      <p className="flex items-center gap-1.5 font-bold text-ink-soft">
        <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-brand" /> أرقامك ما تطلع من جهازك
      </p>
      {account.signedIn ? (
        <p className="mt-1" data-testid="kept-for">
          محفوظة في هذا الجهاز لحسابك{account.email ? <> <span dir="ltr" className="font-bold text-ink-soft">{account.email}</span></> : null}، وتلقاها كل ما رجعت.
        </p>
      ) : account.open ? (
        <p className="mt-1" data-testid="kept-visit">
          لهذي الزيارة فقط: إذا قفلت الموقع تنمسح. سجّل وتبقى في جهازك.
        </p>
      ) : (
        <p className="mt-1" data-testid="kept-visit">
          لهذي الزيارة فقط: إذا قفلت الموقع تنمسح.
        </p>
      )}

      {asking === "clear" ? (
        <p className="mt-1.5 flex flex-wrap items-center gap-2">
          <span>ينمسح صرفك وبطاقاتك والتزاماتك من هذا الجهاز.</span>
          <button type="button" onClick={clear} className="focus-ring min-h-[44px] rounded-full bg-rose px-5 text-[13px] font-bold text-white" data-testid="clear-data-yes">
            امسح
          </button>
          <button type="button" onClick={() => setAsking(null)} className="focus-ring min-h-[44px] rounded-full bg-white px-5 text-[13px] font-bold text-ink shadow-soft">
            لا
          </button>
        </p>

      ) : account.signedIn ? null : (
        // 25 Dec 2026: a member's way out, clearing and deleting are in «بياناتي» (pages/account.jsx), not here.
        <p className="mt-1 flex flex-wrap items-center gap-x-4">
          {account.open ? (
            <>
              <Link to={`~${SIGN_UP}`} className={cn(quiet, "text-brand-deep")} data-testid="device-sign-up">
                <Save className="h-3.5 w-3.5" /> سجّل واحفظها
              </Link>
              <Link to={`~${SIGN_IN}`} className={quiet} data-testid="device-sign-in">
                عندي حساب
              </Link>
            </>
          ) : null}
          <button type="button" onClick={() => setAsking("clear")} className={quiet} data-testid="clear-data">
            <Trash2 className="h-3.5 w-3.5" /> امسح بياناتي
          </button>
        </p>
      )}
    </div>
  );
}

/** Over a guest's result: it lasts for the visit, and registering keeps it. Not shown to a member, nor where sign-in is not set up. */
function KeepOffer() {
  const account = useAccount();
  if (!account.open || account.signedIn || !account.loaded) return null;
  return (
    <aside className="mb-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-[22px] border border-[#FFD98A] bg-[#FFF6DC] px-4 py-3" data-testid="keep-offer" aria-label="حفظ نتيجتك">
      <p className="min-w-0 flex-1 text-[15px] leading-[1.8] text-ink">
        <b>نتيجتك لهذي الزيارة فقط.</b> إذا قفلت الموقع تنمسح.
      </p>
      <Link to={`~${SIGN_UP}`} className="focus-ring inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full bg-ink px-4 text-[13px] font-bold text-white" data-testid="keep-sign-up">
        <Save className="h-4 w-4" aria-hidden="true" /> سجّل واحفظها
      </Link>
    </aside>
  );
}

export default function AppShell({ children }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const isActive = (to) => pathname.startsWith(to);
  const account = useAccount();
  const theme = useTheme();
  const board = BOARD.some(isActive);
  const dark = board && theme === "dark";

  // The ground behind the page (what shows when it is pulled past its ends) follows the page while it is dark.
  useEffect(() => {
    if (!dark) return undefined;
    const root = document.documentElement;
    const before = { ground: root.style.backgroundColor, scheme: root.style.colorScheme };
    root.style.backgroundColor = DARK_GROUND;
    root.style.colorScheme = "dark";
    return () => {
      root.style.backgroundColor = before.ground;
      root.style.colorScheme = before.scheme;
    };
  }, [dark]);

  const foot = (
    <footer className={cn("mt-10 border-t border-ink/[0.06] px-1 pt-5", board && "rp-foot")}>
      <DeviceData className="lg:hidden" />
      <p className="mt-3 flex gap-4 text-[13px] font-bold text-ink-faint">
        <Link to="~/privacy" className="focus-ring inline-flex min-h-[44px] min-w-[44px] items-center underline underline-offset-4">الخصوصية</Link>
        <Link to="~/terms" className="focus-ring inline-flex min-h-[44px] min-w-[44px] items-center underline underline-offset-4">الشروط</Link>
      </p>
    </footer>
  );

  return (
    <div className={board ? cn("rp-board", dark ? "rp-dark" : "rp-light") : "relative min-h-screen bg-canvas"} data-theme={board ? (dark ? "dark" : "light") : undefined} data-testid="app-frame">
      {/* Ambient warm glows. 29 Dec 2026: they stand still. Drifting, they made the page redraw without stop while
          nothing on it changed: measured on the build machine, a third of a processor core for as long as the page
          was open (3.3 s of drawing work in every 10 s). Still, the look is the same and the drawing stops. */}
      {dark ? (
        <div aria-hidden="true" className="rp-board-bg" />
      ) : (
        <>
          <div
            aria-hidden="true"
            className="pointer-events-none fixed -left-32 -top-40 z-0 h-[480px] w-[480px] rounded-full bg-[#FFC3A8] opacity-60 blur-[70px]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none fixed -right-36 top-[420px] z-0 h-[380px] w-[380px] rounded-full bg-[#FFD98A] opacity-40 blur-[70px]"
          />
        </>
      )}

      {/* Desktop sidebar */}
      <aside className="rp-side fixed inset-y-0 right-0 z-30 hidden w-[252px] flex-col border-l border-ink/[0.06] bg-white/70 px-5 py-7 backdrop-blur-xl lg:flex">
        <div className="flex items-center justify-between">
          <Brand />
          <AccountMark active={isActive("/account")} />
        </div>
        <nav className="mt-6 flex flex-1 flex-col gap-1.5" aria-label="أقسام ريال+">
          {NAV.map(({ to, label, Icon }) => (
            <Link
              key={to}
              to={to}
              aria-current={isActive(to) ? "page" : undefined}
              className={cn(
                "focus-ring group flex items-center gap-3 rounded-full px-4 py-3 text-[15px] font-bold transition-colors",
                isActive(to) ? "bg-brand text-on-brand shadow-[0_8px_20px_rgba(243,107,79,0.3)]" : "text-ink-soft hover:bg-[#FFF0E6] hover:text-ink",
              )}
            >
              <Icon className={cn("h-[18px] w-[18px]", isActive(to) ? "text-white" : "text-ink-faint")} strokeWidth={2.1} />
              {label}
            </Link>
          ))}
        </nav>
        <DeviceData className="rounded-[24px] bg-[#FFF4EC] p-4" />
      </aside>

      {board ? (
        <main className="lg:pr-[252px]">
          <div className="rp-phone">
            {/* The reference's own bar: the name, the plan he is on, and the way to «حسابي». What a guest is told of
                his result lasting for the visit, and the way to keep it, stay under the page (DeviceData). */}
            <BoardBar plan={planOf(account).label} member={account.signedIn} />
            {children}
            {foot}
          </div>
        </main>
      ) : (
        <>
          {/* Mobile top bar */}
          <header className="sticky top-0 z-30 flex items-center justify-between border-b border-ink/[0.06] bg-canvas/85 px-4 py-3 backdrop-blur-xl lg:hidden">
            <Brand />
            <AccountMark active={isActive("/account")} />
          </header>

          <main className="relative z-10 lg:pr-[252px]">
            <div className="mx-auto w-full max-w-[1180px] px-4 pb-28 pt-6 sm:px-6 lg:px-9 lg:pb-16 lg:pt-12">
              {/* «حسابي» carries the two ways in itself. */}
              {!isActive("/account") && <KeepOffer />}
              {children}
              {foot}
            </div>
          </main>
        </>
      )}

      {/* The four places, at the foot of every page on a phone (1 Jan 2027). */}
      <Dock isActive={isActive} />
    </div>
  );
}

/**
 * The way to «حسابي»: a round mark at the top left, where the registration sits. A member's shows the first letter
 * of his name; a guest's shows a person, and the page it opens offers him the two ways in.
 */
function AccountMark({ active }) {
  const account = useAccount();
  const letter = account.signedIn ? Array.from((account.name || account.email || "").trim())[0] : "";
  return (
    <Link
      to="/account"
      aria-label={account.signedIn ? "حسابي" : "حسابي: سجّل أو ادخل"}
      aria-current={active ? "page" : undefined}
      className={cn(
        "focus-ring grid h-11 w-11 place-items-center rounded-full border text-[17px] font-black transition-colors",
        account.signedIn ? "border-transparent bg-brand text-on-brand" : "border-ink/15 bg-white text-ink-soft hover:text-ink",
        active && "ring-2 ring-brand ring-offset-2 ring-offset-canvas",
      )}
      data-testid="account-mark"
      data-member={account.signedIn ? "1" : "0"}
    >
      {letter ? <span aria-hidden="true">{letter.toUpperCase()}</span> : <UserRound className="h-5 w-5" strokeWidth={2.1} aria-hidden="true" />}
    </Link>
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
