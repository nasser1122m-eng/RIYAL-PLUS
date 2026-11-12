import { useAuth } from "@clerk/react";
import {
  getGetMeDashboardQueryKey,
  useGetMeDashboard,
} from "@workspace/api-client-react";
import { Link } from "wouter";
import { ChevronLeft } from "lucide-react";
import { AccountLayout } from "@/components/layout/account-layout";
import { OfferRow } from "@/components/rp/offer-row";
import {
  EmptyState,
  FactGrid,
  SectionHeading,
} from "@/components/rp/primitives";
import AccountGuard from "./account-gate";
import { isClosed } from "@/lib/features";

export default function AccountOverview() {
  const { isSignedIn } = useAuth();
  const { data, isLoading } = useGetMeDashboard({
    query: { enabled: !!isSignedIn, queryKey: getGetMeDashboardQueryKey() },
  });
  return (
    <AccountGuard>
      <AccountLayout currentPath="/account">
        <SectionHeading
          title="نظرة عامة"
          description="ملخص بطاقاتك والعروض والتنبيهات المرتبطة بها."
          as="h2"
        />
        {isLoading ? (
          <div className="mt-5 h-36 animate-pulse bg-[var(--rp-surface-2)]" />
        ) : (
          <>
            <div className="mt-5">
              <FactGrid
                facts={[
                  { label: "بطاقاتي", value: String(data?.myCardsCount || 0) },
                  {
                    label: "المفضلة",
                    value: String(data?.favoritesCount || 0),
                  },
                  {
                    label: "العروض المتاحة",
                    value: String(data?.availableOffersCount || 0),
                  },
                  {
                    label: "التنبيهات",
                    value: String(data?.expiringSoonCount || 0),
                  },
                ]}
              />
            </div>
            {!isClosed("/where-to-pay") && (data?.myCardsCount ?? 0) > 0 && (
              <Link
                href="/where-to-pay"
                data-testid="link-account-where-to-pay"
                className="mt-6 flex items-center justify-between gap-4 border border-[var(--rp-green-300)] bg-[var(--rp-green-50)] p-4 text-[var(--rp-ink-900)] no-underline hover:border-[var(--rp-green-600)]"
              >
                <span>
                  <b className="block text-[17px]">وين أدفع اليوم؟</b>
                  <span className="text-[15px] text-[var(--rp-ink-700)]">اختر المتجر، ونقول لك أي بطاقة من بطاقاتك تستخدم.</span>
                </span>
                <ChevronLeft className="h-5 w-5 shrink-0" aria-hidden />
              </Link>
            )}
            {!isClosed("/account/offers") && (
            <section className="mt-10">
              <SectionHeading
                title="عروض بطاقاتك"
                href="/account/offers"
                linkLabel="عرض الكل"
              />
              <div className="mt-5 grid gap-4 md:grid-cols-2">
                {data?.recentOffers?.length ? (
                  data.recentOffers
                    .slice(0, 4)
                    .map((offer) => (
                      <OfferRow
                        key={offer.id}
                        offer={offer}
                        variant="compact"
                      />
                    ))
                ) : (
                  <div className="md:col-span-2">
                    <EmptyState art="saved"
                      title="لا توجد عروض مرتبطة ببطاقاتك"
                      text="أضف بطاقة لعرض الخصومات المتاحة لها."
                      action={
                        <Link
                          href="/account/cards"
                          className="btn-primary inline-flex no-underline"
                        >
                          أضف بطاقة
                        </Link>
                      }
                    />
                  </div>
                )}
              </div>
            </section>
            )}
            <nav className="mt-10 flex flex-wrap gap-5 border-t border-[var(--rp-line)] pt-6 text-[15px] font-semibold">
              <Link href="/cards">استكشف البطاقات</Link>
              <Link href="/favorites">راجع المفضلة</Link>
              <Link href="/account/alerts">إدارة التنبيهات</Link>
            </nav>
          </>
        )}
      </AccountLayout>
    </AccountGuard>
  );
}
