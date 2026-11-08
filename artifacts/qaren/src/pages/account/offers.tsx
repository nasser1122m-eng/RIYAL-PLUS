import { useAuth } from "@clerk/react";
import {
  getListMyOffersQueryKey,
  useListMyOffers,
} from "@workspace/api-client-react";
import { Link } from "wouter";
import { AccountLayout } from "@/components/layout/account-layout";
import { OfferRow } from "@/components/rp/offer-row";
import { EmptyState, SectionHeading } from "@/components/rp/primitives";
import AccountGuard from "./account-gate";

export default function AccountOffers() {
  const { isSignedIn, userId } = useAuth();
  const { data, isLoading } = useListMyOffers({
    query: { enabled: !!isSignedIn && !!userId, queryKey: [...getListMyOffersQueryKey(), userId] },
  });
  return (
    <AccountGuard>
      <AccountLayout currentPath="/account/offers">
        <SectionHeading
          title="عروض بطاقاتك"
          description="عروض متاحة بحسب البطاقات المسجلة في حسابك."
        />
        {isLoading ? (
          <div className="mt-5 h-64 animate-pulse bg-[var(--rp-surface-2)]" />
        ) : data?.length ? (
          <div className="mt-5 space-y-4">
            {data.map((o) => (
              <OfferRow key={o.id} offer={o} />
            ))}
          </div>
        ) : (
          <div className="mt-5">
            <EmptyState art="saved"
              title="لا توجد عروض متاحة حالياً"
              text="أضف بطاقاتك لنطابقها مع العروض المنشورة."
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
      </AccountLayout>
    </AccountGuard>
  );
}
