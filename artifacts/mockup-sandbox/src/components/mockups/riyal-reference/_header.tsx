import { useEffect, useState, type ReactNode } from "react";
import { Link, useLocation, useAuth, useClerk, useUser, SignInButton } from "./_local-state";
import {
  Bell,
  ChevronDown,
  ChevronLeft,
  Heart,
  Menu,
  Search,
  Settings,
  User,
  CreditCard,
  LogOut,
  TrendingUp,
  Tag,
  House,
} from "lucide-react";
import { Sheet, SheetContent } from "./_sheet";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "./_dropdown-menu";
import { Avatar, AvatarFallback, AvatarImage } from "./_avatar";
/** Primary destinations — the only links visible in the header bar. */
const PRIMARY_LINKS: [string, string][] = [
  ["البطاقات", "/cards"],
  ["العروض", "/offers"],
  ["المحفظة", "/wallet"],
  ["الاستثمار", "/investments"],
  ["السفر", "/travel"],
  ["الحاسبات", "/calculators"],
  ["المعرفة", "/learn"],
  ["البنوك", "/banks"],
];
/** Everything else lives one tap away inside «المزيد» (and in the footer sitemap). */
const MORE_LINKS: [string, string][] = [
  ["دليل الشركات", "/companies"],
  ["كيف نقارن؟", "/how-we-compare"],
  ["أداة المقارنة", "/compare"],
  ["المفضلة", "/favorites"],
];
const ACCOUNT_LINKS: [string, string, typeof User][] = [
  ["حسابي", "/account", User],
  ["بطاقاتي", "/account/cards", CreditCard],
  ["المفضلة", "/favorites", Heart],
  ["التنبيهات", "/account/alerts", Bell],
  ["الإعدادات", "/account/settings", Settings],
];
const isActive = (loc: string, h: string) => loc === h || (h !== "/" && loc.startsWith(`${h}/`));

export function SiteHeader() {
  const [loc, setLoc] = useLocation();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const { isSignedIn } = useAuth();
  const { user } = useUser();
  const { signOut } = useClerk();
  const isAdmin = loc === "/admin" || loc.startsWith("/admin/");
  const primaryLinks = isAdmin ? PRIMARY_LINKS.filter(([, href]) => ["/cards", "/offers", "/investments", "/travel"].includes(href)) : PRIMARY_LINKS;
  const moreLinks: [string, string][] = isAdmin
    ? [["الحاسبات", "/calculators"], ["صمّم محفظتك", "/wallet"], ["البنوك", "/banks"], ["دليل الشركات", "/companies"], ["تعلم", "/learn"], ["كيف نقارن؟", "/how-we-compare"], ["أداة المقارنة", "/compare"], ["المفضلة", "/favorites"]]
    : MORE_LINKS;
  const portalClass = isAdmin ? "" : "rp-public-portal";
  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 24);
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);
  const navLink = ([n, h]: [string, string], size = "text-[15px]") => (
    <Link
      key={h}
      href={h}
      onClick={() => setOpen(false)}
      aria-current={isActive(loc, h) ? "page" : undefined}
      className={`rp-nav-link ${size} font-semibold whitespace-nowrap no-underline`}
    >
      {n}
    </Link>
  );
  const moreActive = moreLinks.some(([, h]) => isActive(loc, h));
  return (
    <header className={`rp-site-header border-b bg-white ${isAdmin ? "" : "sticky top-0 z-40"} ${scrolled && !isAdmin ? "rp-site-header-scrolled" : ""}`}>
      <div className="rp-container flex h-[72px] items-center gap-6">
        <Link
          href="/"
          className="rp-site-wordmark flex shrink-0 items-center gap-2 text-[22px] font-bold text-[var(--rp-ink-900)] no-underline"
        >
          <span
            dir="rtl"
            className="inline-flex items-baseline text-[32px] font-bold tracking-tight"
            aria-label="ريال+"
          >
            ريال<span className="text-[var(--rp-green-600)]">+</span>
          </span>
        </Link>
        <nav aria-label="التنقل الرئيسي" className={`hidden min-w-0 flex-1 items-center gap-1 ${isAdmin ? "lg:flex" : "min-[1200px]:flex"}`}>
          {primaryLinks.map((l) => navLink(l))}
          <DropdownMenu dir="rtl">
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                data-testid="button-more-menu"
                aria-current={moreActive ? "page" : undefined}
                className="rp-nav-link inline-flex items-center gap-1 whitespace-nowrap text-[15px] font-semibold"
              >
                المزيد
                <ChevronDown className="h-4 w-4" aria-hidden />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" sideOffset={10} className={`${portalClass} rp-menu min-w-[220px] p-2`}>
              {moreLinks.map(([n, h]) => (
                <DropdownMenuItem key={h} asChild>
                  <Link
                    href={h}
                    data-testid={h === "/favorites" && !isSignedIn ? "button-favorites" : undefined}
                    aria-current={isActive(loc, h) ? "page" : undefined}
                    className="rp-nav-link w-full cursor-pointer text-[15px] font-semibold no-underline"
                  >
                    {n}
                  </Link>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </nav>
        <div className="ms-auto flex items-center gap-1.5 sm:gap-2">
          {search ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setLoc(
                  `/search?q=${encodeURIComponent((new FormData(e.currentTarget).get("q") as string) || "")}`,
                );
              }}
            >
              <div className="relative">
                <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--rp-ink-500)]" aria-hidden />
                <input
                  autoFocus
                  name="q"
                  aria-label="ابحث في ريال+"
                  onBlur={(e) => { if (!e.currentTarget.value) setSearch(false); }}
                  className="h-10 w-56 border ps-9 pe-3 text-sm"
                  placeholder="ابحث في ريال+"
                />
              </div>
            </form>
          ) : (
            <button
              type="button"
              data-testid="button-search"
              aria-label="بحث"
              onClick={() => window.matchMedia("(max-width: 767px)").matches ? setLoc("/search") : setSearch(true)}
              className="rp-icon-btn grid h-10 w-10 place-items-center"
            >
              <Search className="h-5 w-5" />
            </button>
          )}
          {isSignedIn ? (
            <DropdownMenu dir="rtl">
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  data-testid="button-account-menu"
                  aria-label="حسابي"
                  className="rp-icon-btn grid h-10 w-10 place-items-center"
                >
                  <Avatar className="h-9 w-9">
                    <AvatarImage src={user?.imageUrl} />
                    <AvatarFallback>
                      {user?.firstName?.slice(0, 1) || "ر"}
                    </AvatarFallback>
                  </Avatar>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" sideOffset={10} className={`${portalClass} rp-menu min-w-[220px] p-2`}>
                {ACCOUNT_LINKS.map(([n, h, I]) => (
                  <DropdownMenuItem key={h} asChild>
                    <Link
                      href={h}
                      data-testid={h === "/favorites" ? "button-favorites" : undefined}
                      className="rp-nav-link w-full cursor-pointer gap-2 text-[15px] font-semibold no-underline"
                    >
                      <I className="h-4 w-4" aria-hidden /> {n}
                    </Link>
                  </DropdownMenuItem>
                ))}
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <button
                    type="button"
                    data-testid="button-sign-out"
                    className="rp-nav-link w-full cursor-pointer gap-2 text-start text-[15px] font-semibold"
                    onClick={() => signOut({ redirectUrl: "/" })}
                  >
                    <LogOut className="h-4 w-4" aria-hidden /> تسجيل الخروج
                  </button>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <SignInButton>
              <button
                data-testid="button-sign-in"
                className="btn-primary hidden sm:inline-flex items-center"
              >
                تسجيل الدخول
              </button>
            </SignInButton>
          )}
          {!isAdmin && !isSignedIn && <Link href="/sign-up" className="rp-public-signup hidden sm:inline-flex" data-testid="link-sign-up">أنشئ حسابك</Link>}
          <button
            type="button"
            data-testid="button-mobile-menu"
            aria-label="القائمة"
            className={`rp-icon-btn grid h-10 w-10 place-items-center ${isAdmin ? "lg:hidden" : "min-[1200px]:hidden"}`}
            onClick={() => setOpen(true)}
          >
            <Menu className="h-5 w-5" />
          </button>
        </div>
      </div>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent
          side="right"
          className={`${portalClass} w-[85%] max-w-sm overflow-y-auto p-6`}
        >
          <div className="flex flex-col gap-6">
            <span dir="rtl" className="inline-flex items-baseline text-[28px] font-bold tracking-tight" aria-label="ريال+">
              ريال<span className="text-[var(--rp-green-600)]">+</span>
            </span>
            <div className="flex flex-col gap-1 border-t border-[var(--rp-line)] pt-4">
              {navLink(["الرئيسية", "/"], "text-[18px]")}
              {primaryLinks.map((l) => navLink(l, "text-[18px]"))}
            </div>
            <div className="border-t border-[var(--rp-line)] pt-4">
              <p className="mb-2 px-2 text-[13px] font-bold text-[var(--rp-ink-500)]">المزيد</p>
              <div className="flex flex-col gap-1">{moreLinks.map((l) => navLink(l))}</div>
            </div>
            {isSignedIn ? (
              <div className="flex flex-col gap-1 border-t border-[var(--rp-line)] pt-4">
                {ACCOUNT_LINKS.filter(([, h]) => h !== "/favorites").map(([n, h, I]) => (
                  <Link key={h} href={h} onClick={() => setOpen(false)} className="rp-nav-link inline-flex items-center gap-2 text-[15px] font-semibold no-underline">
                    <I className="h-4 w-4" aria-hidden /> {n}
                  </Link>
                ))}
                <button type="button" className="rp-nav-link inline-flex items-center gap-2 text-start text-[15px] font-semibold" onClick={() => signOut({ redirectUrl: "/" })}>
                  <LogOut className="h-4 w-4" aria-hidden /> تسجيل الخروج
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-2 border-t border-[var(--rp-line)] pt-4">
                <SignInButton>
                  <button type="button" className="btn-primary w-full">تسجيل الدخول</button>
                </SignInButton>
                <button type="button" data-testid="button-sign-up" className="btn-outline w-full" onClick={() => { setOpen(false); setLoc("/sign-up"); }}>
                  إنشاء حساب
                </button>
              </div>
            )}
          </div>
        </SheetContent>
      </Sheet>
    </header>
  );
}

// Copied from qaren/src/components/rp/shell.tsx; routing is local-only.
export function MobileBottomNav() {
  const [loc] = useLocation();
  const items = [
    ["الرئيسية", "/", House],
    ["البطاقات", "/cards", CreditCard],
    ["العروض", "/offers", Tag],
    ["الاستثمار", "/investments", TrendingUp],
    ["حسابي", "/account", User],
  ] as const;
  return (
    <nav className="rp-mobile-nav fixed bottom-0 z-40 flex h-[calc(4rem+env(safe-area-inset-bottom))] w-full border-t bg-white pb-[env(safe-area-inset-bottom)] md:hidden">
      {items.map(([n, h, I]) => (
        <Link key={h} href={h} className={`flex flex-1 flex-col items-center justify-center gap-0.5 text-[12px] font-semibold ${loc === h ? "text-[var(--rp-green-700)]" : "text-[var(--rp-ink-500)]"} no-underline`}>
          <I className="h-5 w-5" />
          {n}
        </Link>
      ))}
    </nav>
  );
}
