import { useState, type ReactNode } from "react";
import {
  Link,
  useLocation,
  useAuth,
  useClerk,
  useUser,
  SignInButton,
  Sheet,
  SheetContent,
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "./runtime";
import {
  ChevronLeft,
  Heart,
  Menu,
  Search,
  User,
  CreditCard,
  LogOut,
  TrendingUp,
  Tag,
} from "lucide-react";
const links = [
  ["الرئيسية", "/"],
  ["البطاقات", "/cards"],
  ["الاستثمار", "/investments"],
  ["العروض", "/offers"],
  ["الحاسبات", "/calculators"],
  ["دليل الشركات", "/companies"],
  ["تعلم", "/learn"],
];
export function SiteHeader() {
  const [loc, setLoc] = useLocation();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState(false);
  const { isSignedIn } = useAuth();
  const { user } = useUser();
  const { signOut } = useClerk();
  const nav = (
    <>
      {links.map(([n, h]) => (
        <Link
          key={h}
          href={h}
          className={`px-1 text-[15px] font-semibold ${loc === h ? "border-b-[3px] border-[var(--rp-green-700)] text-[var(--rp-ink-900)]" : "text-[var(--rp-ink-700)]"}`}
        >
          {n}
        </Link>
      ))}
    </>
  );
  return (
    <header className="border-b bg-white">
      <div className="rp-container flex h-[72px] items-center gap-5">
        <Link
          href="/"
          className="flex shrink-0 items-center gap-2 text-[22px] font-bold text-[var(--rp-ink-900)] no-underline"
        >
          <span
            dir="rtl"
            className="inline-flex items-baseline text-[32px] font-bold tracking-tight"
            aria-label="ريال+"
          >
            ريال<span className="text-[var(--rp-green-600)]">+</span>
          </span>
        </Link>
        <nav className="hidden flex-1 items-center gap-4 lg:flex">{nav}</nav>
        <div className="ms-auto flex items-center gap-2">
          {search ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setLoc(
                  `/search?q=${encodeURIComponent((new FormData(e.currentTarget).get("q") as string) || "")}`,
                );
              }}
            >
              <input
                autoFocus
                name="q"
                className="h-10 w-48 border px-3 text-sm"
                placeholder="ابحث في ريال بلس"
              />
            </form>
          ) : (
            <button
              data-testid="button-search"
              onClick={() => setSearch(true)}
              className="grid h-10 w-10 place-items-center"
            >
              <Search className="h-5 w-5" />
            </button>
          )}
          <button
            data-testid="button-favorites"
            onClick={() => setLoc("/favorites")}
            className="grid h-10 w-10 place-items-center"
          >
            <Heart className="h-5 w-5" />
          </button>
          {isSignedIn ? (
            <div className="flex items-center gap-2">
              <Avatar className="h-8 w-8">
                <AvatarImage src={user?.imageUrl} />
                <AvatarFallback>
                  {user?.firstName?.slice(0, 1) || "ر"}
                </AvatarFallback>
              </Avatar>
              <button
                data-testid="button-sign-out"
                className="hidden text-sm lg:block"
                onClick={() => signOut({ redirectUrl: "/" })}
              >
                تسجيل الخروج
              </button>
            </div>
          ) : (
            <>
              <SignInButton>
                <button
                  data-testid="button-sign-in"
                  className="btn-secondary hidden sm:block"
                >
                  تسجيل الدخول
                </button>
              </SignInButton>
              <button
                data-testid="button-sign-up"
                className="btn-primary hidden sm:block"
                onClick={() => setLoc("/sign-up")}
              >
                إنشاء حساب
              </button>
            </>
          )}
          <button
            data-testid="button-mobile-menu"
            className="grid h-10 w-10 place-items-center lg:hidden"
            onClick={() => setOpen(true)}
          >
            <Menu />
          </button>
        </div>
      </div>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="right" className="w-[85%] p-6">
          <div className="flex flex-col gap-5">
            {nav}
            {isSignedIn && (
              <>
                <Link href="/account">
                  <User className="inline h-4 w-4" /> حسابي
                </Link>
                <Link href="/account/cards">
                  <CreditCard className="inline h-4 w-4" /> بطاقاتي
                </Link>
                <button onClick={() => signOut({ redirectUrl: "/" })}>
                  <LogOut className="inline h-4 w-4" /> تسجيل الخروج
                </button>
              </>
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
    ["الرئيسية", "/", User],
    ["البطاقات", "/cards", CreditCard],
    ["العروض", "/offers", Tag],
    ["الاستثمار", "/investments", TrendingUp],
    ["حسابي", "/account", User],
  ] as const;
  return (
    <nav className="fixed bottom-0 z-40 flex h-16 w-full border-t bg-white md:hidden">
      {items.map(([n, h, I]) => (
        <Link
          key={h}
          href={h}
          className={`flex flex-1 flex-col items-center justify-center text-[11px] ${loc === h ? "text-[var(--rp-green-700)]" : "text-[var(--rp-ink-500)]"} no-underline`}
        >
          <I className="h-5 w-5" />
          {n}
        </Link>
      ))}
    </nav>
  );
}
export function SiteFooter() {
  return (
    <footer className="mt-16 bg-[var(--rp-green-900)] py-10 text-white">
      <div className="rp-container grid gap-8 md:grid-cols-5">
        <div>
          <b
            dir="rtl"
            className="inline-flex items-baseline text-[32px]"
            aria-label="ريال+"
          >
            ريال<span>+</span>
          </b>
          <p className="mt-2 text-sm text-white/70">
            دليل المقارنة المالية في السعودية.
          </p>
        </div>
        {[
          ["البطاقات", "/cards", "قارن البطاقات"],
          ["العروض", "/offers", "كل العروض"],
          ["الاستثمار", "/investments", "المنصات"],
          ["عن ريال بلس", "/how-we-compare", "كيف نقارن؟"],
        ].map(([t, h, x]) => (
          <div key={t}>
            <b>{t}</b>
            <Link href={h} className="mt-2 block text-sm text-white/70">
              {x}
            </Link>
          </div>
        ))}
      </div>
      <div className="rp-container mt-8 border-t border-white/20 pt-4 text-[13px] text-white/70">
        هذه نسخة تجريبية من ريال بلس — البيانات المعروضة توضيحية لأغراض
        المراجعة.
      </div>
    </footer>
  );
}
export type Crumb = { label: string; href?: string };

export function Breadcrumbs({
  crumbs,
  tone = "onDark",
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
}: {
  title: string;
  dek?: string;
  /** Breadcrumb trail after «الرئيسية». */
  crumbs?: Crumb[];
  children?: ReactNode;
}) {
  return (
    <section className="bg-[var(--rp-green-700)] py-9 text-white">
      <div className="rp-container">
        {crumbs && crumbs.length > 0 && <Breadcrumbs crumbs={crumbs} />}
        <h1 className="mt-2 text-[28px] font-bold md:text-[34px]">{title}</h1>
        {dek && (
          <p className="mt-2 max-w-3xl text-[17px] text-white/90">{dek}</p>
        )}
        {children && <div className="mt-4">{children}</div>}
      </div>
    </section>
  );
}
