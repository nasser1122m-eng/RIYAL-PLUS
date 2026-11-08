import type { ReactNode } from "react";
import { useUser } from "@clerk/react";
import { useGetMe } from "@workspace/api-client-react";
import { Link } from "wouter";
import { POINTS_ENABLED } from "@/lib/features";

const links = ([
  ["نظرة عامة", "/account"],
  ["نقاطي", "/account/points"],
  ["بطاقاتي", "/account/cards"],
  ["المفضلة", "/favorites"],
  ["عروض بطاقاتك", "/account/offers"],
  ["التنبيهات", "/account/alerts"],
  ["الإعدادات", "/account/settings"],
] as const).filter(([, href]) => POINTS_ENABLED || href !== "/account/points");

export function AccountLayout({
  children,
  currentPath,
}: {
  children: ReactNode;
  currentPath: string;
}) {
  const { user } = useUser();
  const { data: profile } = useGetMe();
  const navigationLinks =
    profile?.role === "admin"
      ? ([...links, ["لوحة الإدارة", "/admin/dashboard"]] as const)
      : links;
  return (
    <div className="rp-container py-8 pb-24">
      <header className="rp-account-header border-b border-[var(--rp-line)] pb-6">
        <h2 className="text-[28px] font-bold md:text-[34px]">حسابي</h2>
        <p className="mt-2 text-[17px] font-semibold">
          {user?.fullName || "مستخدم ريال بلس"}
        </p>
        <p className="text-[14px] text-[var(--rp-ink-500)]">
          {user?.primaryEmailAddress?.emailAddress}
        </p>
      </header>

      <nav
        aria-label="أقسام الحساب"
        className="mt-5 flex overflow-x-auto border-b border-[var(--rp-line)] lg:hidden"
      >
        {navigationLinks.map(([label, href]) => (
          <Link
            key={href}
            href={href}
            data-testid={`link-account-${href.split("/").pop() || "home"}`}
            className={`flex h-11 shrink-0 items-center border-b-2 px-4 text-[14px] font-semibold no-underline ${
              currentPath === href
                ? "border-[var(--rp-green-700)] text-[var(--rp-green-700)]"
                : "border-transparent text-[var(--rp-ink-500)]"
            }`}
          >
            {label}
          </Link>
        ))}
      </nav>

      <div className="mt-8 grid gap-8 lg:grid-cols-[220px_minmax(0,1fr)]">
        <aside className="hidden lg:block">
          <nav className="border-s border-[var(--rp-line)]">
            {navigationLinks.map(([label, href]) => (
              <Link
                key={href}
                href={href}
                data-testid={`link-account-${href.split("/").pop() || "home"}`}
                className={`-ms-px flex h-11 items-center border-s-2 px-4 text-[15px] no-underline ${
                  currentPath === href
                    ? "border-[var(--rp-green-700)] font-bold text-[var(--rp-green-700)]"
                    : "border-transparent text-[var(--rp-ink-700)] hover:bg-[var(--rp-surface-2)]"
                }`}
              >
                {label}
              </Link>
            ))}
          </nav>
        </aside>
        <div className="rp-account-main min-w-0">{children}</div>
      </div>
    </div>
  );
}
