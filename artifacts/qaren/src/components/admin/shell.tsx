import { useEffect, type ReactNode } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { useAuth } from "@/lib/auth";
import {
  getGetMeQueryKey,
  getListChangeRequestsQueryKey,
  useGetMe,
  useListChangeRequests,
} from "@workspace/api-client-react";
import { Link, useLocation } from "wouter";
import { NoticeBox } from "@/components/rp/primitives";
import AccountGuard from "@/pages/account/guard";
import { fadeUp, fadeUpTransition, motionTiming } from "@/lib/motion";

interface NavItem {
  label: string;
  href: string;
  /** Also highlight for nested routes (e.g. /admin/ai-team/cards-agent). */
  prefix?: string;
  badge?: "pendingChangeRequests";
  ownerOnly?: boolean;
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    title: "نظرة عامة",
    items: [
      { label: "لوحة التحكم", href: "/admin/dashboard" },
      { label: "سجل الأحداث", href: "/admin/events" },
      { label: "رمز فاتورة تجريبي", href: "/admin/deals-test" },
      { label: "تدقيق البطاقات", href: "/admin/card-checks" },
    ],
  },
  {
    title: "مساعد المحتوى",
    items: [
      { label: "كتابة مسودة", href: "/admin/content-assistant" },
      { label: "المستورد المالي الذكي", href: "/admin/smart-import" },
      { label: "مؤشر ريال+", href: "/admin/market-index" },
      { label: "البريد الأسبوعي", href: "/admin/email-digest" },
      {
        label: "مسودات المحتوى",
        href: "/admin/change-requests",
        prefix: "/admin/change-requests",
        badge: "pendingChangeRequests",
      },
    ],
  },
  {
    title: "البيانات",
    items: [
      {
        label: "البطاقات",
        href: "/admin/cards",
        prefix: "/admin/records/card",
      },
      {
        label: "العروض",
        href: "/admin/offers",
        prefix: "/admin/records/offer",
      },
      {
        label: "منصات الاستثمار",
        href: "/admin/investment-platforms",
        prefix: "/admin/records/platform",
      },
      {
        label: "المنتجات الاستثمارية",
        href: "/admin/investment-products",
        prefix: "/admin/records/product",
      },
      {
        label: "التأمين",
        href: "/admin/insurance",
      },
      {
        label: "التمويل",
        href: "/admin/loans",
      },
      {
        label: "الشركات",
        href: "/admin/companies",
        prefix: "/admin/records/company",
      },
      { label: "البنوك", href: "/admin/banks", prefix: "/admin/records/bank" },
    ],
  },
  {
    title: "نجوم ريال+",
    items: [
      { label: "طلبات النقاط", href: "/admin/points", ownerOnly: true },
      { label: "المكافآت وطلباتها", href: "/admin/points/rewards" },
      { label: "إعدادات البرنامج", href: "/admin/points/settings" },
    ],
  },
  {
    title: "النظام",
    items: [
      { label: "السجلات", href: "/admin/logs" },
      { label: "المشرفون", href: "/admin/admins", ownerOnly: true },
    ],
  },
];

const isActive = (item: NavItem, path: string): boolean =>
  path === item.href || (!!item.prefix && path.startsWith(item.prefix));

export function AdminLayout({
  children,
  currentPath,
  title = "لوحة الإدارة",
  description = "أدِر محتوى ريال+ مباشرة من مكان واحد.",
}: {
  children: ReactNode;
  currentPath: string;
  title?: string;
  description?: string;
}) {
  const reduceMotion = useReducedMotion();
  const { data: me } = useGetMe({
    query: { queryKey: getGetMeQueryKey() },
  });

  const { data: pending } = useListChangeRequests(
    { status: "pending", limit: 1 },
    {
      query: {
        queryKey: getListChangeRequestsQueryKey({
          status: "pending",
          limit: 1,
        }),
        refetchInterval: 30_000,
      },
    },
  );
  const badges = {
    pendingChangeRequests: pending?.total ?? 0,
  };

  const filteredGroups = NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => !item.ownerOnly || me?.isOwner),
  })).filter((group) => group.items.length > 0);

  return (
    <div className="rp-container py-8 pb-24">
      <header className="border-b border-[var(--rp-line)] pb-6">
        <h1 className="text-[28px] font-bold md:text-[34px]">{title}</h1>
        <p className="mt-2 text-[15px] text-[var(--rp-ink-500)]">
          {description}
        </p>
      </header>
      <nav
        aria-label="أقسام الإدارة"
        className="mt-5 flex overflow-x-auto border-b border-[var(--rp-line)] lg:hidden"
      >
        {filteredGroups
          .flatMap((g) => g.items)
          .map((item) => (
            <AdminLink
              key={item.href}
              item={item}
              active={isActive(item, currentPath)}
              badge={item.badge ? badges[item.badge] : 0}
            />
          ))}
      </nav>
      <div className="mt-8 grid gap-8 lg:grid-cols-[250px_minmax(0,1fr)]">
        <motion.aside
          className="hidden lg:block"
          initial={reduceMotion ? false : { opacity: 0, x: 8 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: motionTiming.base, ease: motionTiming.easeOut }}
        >
          <nav
            aria-label="أقسام الإدارة"
            className="border-s border-[var(--rp-line)]"
          >
            {filteredGroups.map((group) => (
              <div key={group.title} className="mb-4">
                <p className="px-4 pb-1 pt-2 text-[12px] font-semibold uppercase tracking-wide text-[var(--rp-ink-500)]">
                  {group.title}
                </p>
                {group.items.map((item) => (
                  <AdminLink
                    key={item.href}
                    item={item}
                    active={isActive(item, currentPath)}
                    badge={item.badge ? badges[item.badge] : 0}
                    rail
                  />
                ))}
              </div>
            ))}
          </nav>
        </motion.aside>
        <motion.main
          key={currentPath}
          className="min-w-0"
          variants={fadeUp}
          initial={reduceMotion ? false : "hidden"}
          animate="visible"
          transition={fadeUpTransition}
        >
          {children}
        </motion.main>
      </div>
    </div>
  );
}

function AdminLink({
  item,
  active,
  badge,
  rail = false,
}: {
  item: NavItem;
  active: boolean;
  badge: number;
  rail?: boolean;
}) {
  const reduceMotion = useReducedMotion();
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={`${rail ? "-ms-px border-s-2 px-4" : "shrink-0 border-b-2 px-4"} relative flex h-11 items-center justify-between gap-3 text-[14px] font-semibold no-underline ${
        active
          ? "border-[var(--rp-green-700)] text-[var(--rp-green-700)]"
          : "border-transparent text-[var(--rp-ink-700)] hover:bg-[var(--rp-surface-2)]"
      }`}
    >
      {active && (
        <motion.span
          aria-hidden
          layoutId={rail ? "admin-active-rail" : "admin-active-mobile"}
          className={`absolute bg-[var(--rp-green-700)] ${rail ? "inset-y-0 -start-[2px] w-0.5" : "inset-x-0 -bottom-0.5 h-0.5"}`}
          transition={
            reduceMotion
              ? { duration: 0 }
              : { duration: motionTiming.fast, ease: motionTiming.easeOut }
          }
        />
      )}
      <span>{item.label}</span>
      {badge > 0 && (
        <span className="inline-flex min-w-6 items-center justify-center rounded-[4px] bg-[var(--rp-amber-50)] px-1.5 text-[12px] font-bold tabular-nums text-[var(--rp-amber-700)]">
          {badge}
        </span>
      )}
    </Link>
  );
}

export function AdminGuard({ children }: { children: ReactNode }) {
  const { isSignedIn } = useAuth();
  const { data, isLoading } = useGetMe({
    query: { enabled: !!isSignedIn, queryKey: getGetMeQueryKey() },
  });
  if (isLoading)
    return (
      <div className="rp-container py-12">
        <div className="h-56 animate-pulse bg-[var(--rp-surface-2)]" />
      </div>
    );
  if (!data || data.role !== "admin")
    return (
      <div className="rp-container py-12">
        <NoticeBox tone="error">
          تم تسجيل الدخول، لكن هذا الحساب لا يملك صلاحية المشرف. استخدم حساب
          المالك المضاف إلى إعدادات الإدارة.
        </NoticeBox>
      </div>
    );
  return <>{children}</>;
}

/**
 * Wrapper every admin page uses: sign-in guard → admin guard → layout.
 */
export function AdminPage({
  path,
  children,
  title,
  description,
}: {
  path: string;
  children: ReactNode;
  title?: string;
  description?: string;
}) {
  return (
    <AccountGuard>
      <AdminGuard>
        <AdminLayout currentPath={path} title={title} description={description}>
          {children}
        </AdminLayout>
      </AdminGuard>
    </AccountGuard>
  );
}

/** Client-side redirect helper for legacy admin URLs. */
export function AdminRedirect({ to }: { to: string }) {
  const [, setLocation] = useLocation();
  useEffect(() => {
    setLocation(to, { replace: true });
  }, [to, setLocation]);
  return null;
}
