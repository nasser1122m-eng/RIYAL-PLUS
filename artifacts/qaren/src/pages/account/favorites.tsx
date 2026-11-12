import { useAuth } from "@clerk/react";
import {
  getListFavoritesQueryKey,
  useListFavorites,
} from "@workspace/api-client-react";
import { Link } from "wouter";
import { AccountLayout } from "@/components/layout/account-layout";
import { FavoriteButton } from "@/components/shared/favorite-button";
import { OfferRow } from "@/components/rp/offer-row";
import { PlatformRow } from "@/components/rp/platform-row";
import { ProductRow } from "@/components/rp/product-row";
import {
  BrandMark,
  EmptyState,
  SectionHeading,
} from "@/components/rp/primitives";
import AccountGuard from "./account-gate";
import { usePageMeta } from "@/lib/page-meta";
import { INVESTMENTS_ENABLED, OFFERS_ENABLED } from "@/lib/features";

export default function FavoritesPage() {
  usePageMeta({ title: "المفضلة", description: "البطاقات والعروض والمنصات اللي حفظتها في ريال بلس." });
  const { isSignedIn } = useAuth();
  const { data, isLoading } = useListFavorites({
    query: { enabled: !!isSignedIn, queryKey: getListFavoritesQueryKey() },
  });
  return (
    <AccountGuard>
      <AccountLayout currentPath="/favorites">
        <SectionHeading
          title="المفضلة"
          description="كل العناصر التي حفظتها في مكان واحد."
        />
        {isLoading ? (
          <div className="mt-5 h-64 animate-pulse bg-[var(--rp-surface-2)]" />
        ) : !data ||
          (!data.cards.length &&
            !data.offers.length &&
            !data.platforms.length &&
            !data.companies.length) ? (
          <div className="mt-5">
            <EmptyState art="saved"
              title="المفضلة فارغة"
              text="احفظ البطاقات والعروض والمنصات للعودة إليها لاحقاً."
            />
          </div>
        ) : (
          <div className="mt-8 space-y-12">
            {!!data.cards.length && (
              <Section title={`البطاقات (${data.cards.length})`}>
                {data.cards.map((c) => (
                  <ProductRow key={c.id} card={c} variant="compact" />
                ))}
              </Section>
            )}
            {OFFERS_ENABLED && !!data.offers.length && (
              <Section title={`العروض (${data.offers.length})`}>
                {data.offers.map((o) => (
                  <OfferRow key={o.id} offer={o} variant="compact" />
                ))}
              </Section>
            )}
            {INVESTMENTS_ENABLED && !!data.platforms.length && (
              <Section title={`منصات الاستثمار (${data.platforms.length})`}>
                {data.platforms.map((p) => (
                  <PlatformRow key={p.id} platform={p} source="favorites" variant="compact" />
                ))}
              </Section>
            )}
            {OFFERS_ENABLED && !!data.companies.length && (
              <Section title={`الشركات (${data.companies.length})`}>
                {data.companies.map((c) => (
                  <article
                    key={c.id}
                    className="flex items-center gap-4 border border-[var(--rp-line)] p-4"
                  >
                    <BrandMark name={c.nameAr} color={c.brandColor} size={56} />
                    <div className="min-w-0 flex-1">
                      <Link
                        href={`/companies/${c.slug}`}
                        className="text-[17px] font-bold"
                      >
                        {c.nameAr}
                      </Link>
                      <p className="text-[13px] text-[var(--rp-ink-500)]">
                        {c.offersCount} عروض متاحة
                      </p>
                    </div>
                    <FavoriteButton entityType="company" entityId={c.id} />
                  </article>
                ))}
              </Section>
            )}
          </div>
        )}
      </AccountLayout>
    </AccountGuard>
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section>
      <h2 className="mb-4 border-b border-[var(--rp-line)] pb-2 text-[20px] font-bold">
        {title}
      </h2>
      <div className="space-y-4">{children}</div>
    </section>
  );
}
