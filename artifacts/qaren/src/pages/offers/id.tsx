import { useEffect, useMemo } from "react";
import { useAuth } from "@clerk/react";
import { getListMyOffersQueryKey, useGetOffer, useListMyOffers, useRecordOfferView, type Offer } from "@workspace/api-client-react";
import { Link, useRoute } from "wouter";
import { NoticeBox } from "@/components/rp/primitives";
import { PageBand } from "@/components/rp/shell";
import { OfferDetailBody } from "@/components/rp/offer-detail";
import { useMyBank } from "@/hooks/use-my-bank";
import { offerOnMyCard, type MyCardContext } from "@/lib/my-bank";
import { OFFER_CATEGORY_LABELS } from "@/lib/labels";
import { isNotFoundError, usePageMeta } from "@/lib/page-meta";

export default function OfferDetail() {
  const [, params] = useRoute("/offers/:id");
  const id = Number(params?.id);
  const { data: offer, isLoading, error, refetch } = useGetOffer(id);
  usePageMeta({
    title: offer ? `${offer.titleAr} لدى ${offer.company.nameAr}` : null,
    description: offer?.descriptionAr || null,
    noindex: isNotFoundError(error),
  });
  const recordView = useRecordOfferView();

  // «على بطاقتك»: the visitor's answered bank/card, or the account's own matches.
  const { isLoaded, isSignedIn, userId } = useAuth();
  const signedIn = isLoaded && !!isSignedIn && !!userId;
  const { data: myOffers } = useListMyOffers({ query: { enabled: signedIn, queryKey: [...getListMyOffersQueryKey(), userId ?? "signed-out"], retry: false } });
  const { answer } = useMyBank();
  const ctx = useMemo<MyCardContext>(
    () => ({
      myOfferIds: new Set((signedIn ? myOffers ?? [] : []).map((o) => o.id)),
      bankId: answer && answer.none !== true ? answer.bankId ?? null : null,
      cardId: answer && answer.none !== true ? answer.cardId ?? null : null,
    }),
    [signedIn, myOffers, answer],
  );
  const onMine = (o: Offer) => offerOnMyCard(o, ctx);

  useEffect(() => {
    if (offer && !recordView.isPending) recordView.mutate({ id });
    // Record exactly once when the fetched entity changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offer?.id]);

  if (isLoading) {
    return (
      <div className="rp-offer-page">
        <div className="rp-container od-page" role="status" aria-label="جارٍ تحميل العرض">
          <div className="space-y-4">
            <div className="h-16 w-2/3 animate-pulse rounded-[14px] bg-[var(--rp-surface-2)]" />
            <div className="h-24 animate-pulse rounded-[14px] bg-[var(--rp-surface-2)]" />
            <div className="h-[300px] animate-pulse rounded-[14px] bg-[var(--rp-surface-2)]" />
          </div>
        </div>
      </div>
    );
  }
  if (error || !offer) {
    const missing = isNotFoundError(error);
    return (
      <div className="rp-offer-page">
        <PageBand title={missing ? "العرض ما عاد موجود" : "العرض غير متاح"} crumbs={[{ label: "العروض", href: "/offers" }]} disclosure={false} />
        <div className="rp-container py-16">
          <NoticeBox tone="error">{missing ? "يمكن انتهى أو أُزيل. العروض الحالية كلها في صفحة العروض." : "تعذر تحميل العرض مؤقتاً. هذا لا يعني أنه حُذف."}</NoticeBox>
          <div className="mt-4 flex flex-wrap gap-3">
            {!missing && <button type="button" className="btn-outline" onClick={() => void refetch()}>إعادة المحاولة</button>}
            <Link href="/offers" className="btn-primary inline-flex no-underline">كل العروض</Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="rp-offer-page">
      <div className="rp-container od-page">
        <p className="od-crumb"><Link href="/offers">العروض</Link> › <Link href={`/offers?category=${offer.category}`}>{OFFER_CATEGORY_LABELS[offer.category]}</Link> › {offer.company.nameAr}</p>
        <OfferDetailBody offer={offer} onMyCard={onMine(offer)} source="offer_page" title={(text) => <h1>{text}</h1>} />
        <nav className="od-foot">
          <Link href={`/companies/${offer.company.slug}`}>كل عروض {offer.company.nameAr}</Link>
          <Link href="/offers">كل العروض</Link>
        </nav>
      </div>
    </div>
  );
}
