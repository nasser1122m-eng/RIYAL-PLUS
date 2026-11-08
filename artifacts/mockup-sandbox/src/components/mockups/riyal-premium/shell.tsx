import { useEffect, useState, type ReactNode } from "react";
import { Link, useLocation } from "./runtime";
import { useAuth, useClerk, useUser, SignInButton } from "./runtime";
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
import { Sheet, SheetContent } from "@/components/ui/sheet";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
/** Primary destinations — the only links visible in the header bar. */
const PRIMARY_LINKS: [string, string][] = [
  ["البطاقات", "/cards"],
  ["العروض", "/offers"],
  ["الاستثمار", "/investments"],
  ["السفر", "/travel"],
];
/** Everything else lives one tap away inside «المزيد» (and in the footer sitemap). */
const MORE_LINKS: [string, string][] = [
  ["الحاسبات", "/calculators"],
  ["صمّم محفظتك", "/wallet"],
  ["البنوك", "/banks"],
  ["دليل الشركات", "/companies"],
  ["تعلم", "/learn"],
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
  const moreActive = MORE_LINKS.some(([, h]) => isActive(loc, h));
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
        <nav aria-label="التنقل الرئيسي" className="hidden min-w-0 flex-1 items-center gap-1 lg:flex">
          {PRIMARY_LINKS.map((l) => navLink(l))}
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
              {MORE_LINKS.map(([n, h]) => (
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
          <button
            type="button"
            data-testid="button-mobile-menu"
            aria-label="القائمة"
            className="rp-icon-btn grid h-10 w-10 place-items-center lg:hidden"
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
              {PRIMARY_LINKS.map((l) => navLink(l, "text-[18px]"))}
            </div>
            <div className="border-t border-[var(--rp-line)] pt-4">
              <p className="mb-2 px-2 text-[13px] font-bold text-[var(--rp-ink-500)]">المزيد</p>
              <div className="flex flex-col gap-1">{MORE_LINKS.map((l) => navLink(l))}</div>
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
        <Link
          key={h}
          href={h}
          className={`flex flex-1 flex-col items-center justify-center gap-0.5 text-[12px] font-semibold ${loc === h ? "text-[var(--rp-green-700)]" : "text-[var(--rp-ink-500)]"} no-underline`}
        >
          <I className="h-5 w-5" />
          {n}
        </Link>
      ))}
    </nav>
  );
}
export function SiteFooter() {
  const columns: [string, [string, string][]][] = [
    ["المقارنة", [["البطاقات الائتمانية", "/cards"], ["البنوك", "/banks"], ["منصات الاستثمار", "/investments"], ["أداة المقارنة", "/compare"]]],
    ["الاستكشاف", [["العروض", "/offers"], ["جاهز للسفر", "/travel"], ["دليل الشركات", "/companies"], ["الحاسبات", "/calculators"], ["أفضل بطاقة لك", "/best-card"], ["صمّم محفظتك", "/wallet"]]],
    ["عن ريال+", [["كيف نقارن؟", "/how-we-compare"], ["تعلم", "/learn"], ["حسابي", "/account"], ["المفضلة", "/favorites"]]],
  ];
  return (
    <footer className="mt-20 bg-[var(--rp-green-900)] py-14 text-white">
      <div className="rp-container">
        <div className="grid gap-10 md:grid-cols-[minmax(0,1.4fr)_repeat(3,minmax(0,1fr))]">
          <div>
            <b
              dir="rtl"
              className="inline-flex items-baseline text-[32px] font-bold tracking-tight"
              aria-label="ريال+"
            >
              ريال<span className="text-[#7fd3a8]">+</span>
            </b>
            <p className="mt-3 max-w-xs text-[16px] leading-7 text-white/80">
              دليل المقارنة المالية في السعودية: بطاقات، عروض، ومنصات استثمار بأرقام واضحة.
            </p>
          </div>
          {columns.map(([title, items]) => (
            <div key={title}>
              <p className="text-[14px] font-bold tracking-wide text-white/70">{title}</p>
              <ul className="mt-4 space-y-2.5">
                {items.map(([label, href]) => (
                  <li key={href}>
                    <Link href={href} className="text-[16px] font-medium text-white/90 no-underline hover:text-white hover:underline">
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="mt-12 flex flex-col gap-3 border-t border-white/15 pt-6 text-[14px] text-white/70 md:flex-row md:items-center md:justify-between">
          <p>© {new Date().getFullYear()} ريال+. جميع الحقوق محفوظة.</p>
          <p className="max-w-xl md:text-start">
            المعلومات لأغراض المقارنة فقط وليست نصيحة مالية. تأكد من الرسوم والشروط لدى البنك أو المنصة قبل التقديم.
          </p>
        </div>
      </div>
    </footer>
  );
}
export type Crumb = { label: string; href?: string };

export function Breadcrumbs({
  crumbs,
  tone = "default",
}: {
  crumbs: Crumb[];
  tone?: "onDark" | "default";
}) {
  const muted =
    tone === "onDark" ? "text-white/80" : "text-[var(--rp-ink-500)]";
  const strong = tone === "onDark" ? "text-white" : "text-[var(--rp-ink-900)]";
  return (
    <nav aria-label="مسار التصفح" className={`text-[13px] ${muted}`}>
      <ol className="flex flex-wrap items-center gap-1">
        <li>
          <Link href="/" className={`${muted} no-underline hover:underline`}>
            الرئيسية
          </Link>
        </li>
        {crumbs.map((c, i) => {
          const last = i === crumbs.length - 1;
          return (
            <li key={`${c.label}-${i}`} className="flex items-center gap-1">
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden />
              {c.href && !last ? (
                <Link
                  href={c.href}
                  className={`${muted} no-underline hover:underline`}
                >
                  {c.label}
                </Link>
              ) : (
                <span
                  className={last ? `${strong} font-semibold` : undefined}
                  aria-current={last ? "page" : undefined}
                >
                  {c.label}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export function PageBand({
  title,
  dek,
  crumbs,
  children,
  compact = false,
}: {
  title: string;
  dek?: string;
  /** Breadcrumb trail after «الرئيسية». */
  crumbs?: Crumb[];
  children?: ReactNode;
  compact?: boolean;
}) {
  return (
    <section className={`rp-page-band border-b border-[var(--rp-line)] bg-[var(--rp-surface)] ${compact ? "py-8 md:py-12" : "py-10 md:py-16"}`}>
      <div className="rp-container">
        {crumbs && crumbs.length > 0 && <Breadcrumbs crumbs={crumbs} />}
        <h1 className={`${crumbs && crumbs.length > 0 ? "mt-4" : ""} rp-h1 max-w-4xl text-balance`}>{title}</h1>
        {dek && (
          <p className="rp-dek mt-4 max-w-2xl">{dek}</p>
        )}
        {children && <div className="mt-5">{children}</div>}
      </div>
    </section>
  );
}
