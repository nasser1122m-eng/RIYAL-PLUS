import { useCallback, useState, type MouseEvent } from "react";
import { useLocation } from "wouter";
import type { Offer } from "@workspace/api-client-react";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { OfferDetailBody } from "./offer-detail";
import { opensInSheet } from "./card-sheet";
import "./offer-sheet.css";

type BankShort = (bankId: number | null, fallback: string | null) => string | null;

/**
 * One opener for every offer row: phones get the bottom sheet, desktops go to `/offers/:id`.
 * `linkClick(offer)` is for the title link — it only intercepts when the sheet should open, so the
 * link stays crawlable and keyboard-reachable.
 */
export function useOfferOpener() {
  const [, setLocation] = useLocation();
  const [offer, setOffer] = useState<Offer | null>(null);
  const open = useCallback(
    (next: Offer) => {
      if (opensInSheet()) setOffer(next);
      else setLocation(`/offers/${next.id}`);
    },
    [setLocation],
  );
  const linkClick = useCallback(
    (next: Offer) => (e: MouseEvent<HTMLAnchorElement>) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
      if (!opensInSheet()) return;
      e.preventDefault();
      setOffer(next);
    },
    [],
  );
  const close = useCallback(() => setOffer(null), []);
  return { offer, open, close, linkClick };
}

/** The bottom sheet of an offer (phones): the same body as the offer page — logo and name, figure, two facts, how to use it, «استفد», the cards. */
export function OfferSheet({
  offer,
  open,
  onOpenChange,
  onMyCard,
}: {
  offer: Offer | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Whether this offer is «على بطاقتك» for the visitor. */
  onMyCard: boolean;
  /** Kept for the callers; the body resolves banks from the offer itself now. */
  bankShort?: BankShort;
  offers?: Offer[];
}) {
  return (
    <Sheet open={open && !!offer} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="rp-public-portal os">
        {offer && (
          <div className="os-body" dir="rtl" lang="ar" data-testid={`offer-sheet-${offer.id}`}>
            <span className="os-grip" aria-hidden />
            <SheetDescription className="sr-only">{offer.titleAr}</SheetDescription>
            <OfferDetailBody
              offer={offer}
              onMyCard={onMyCard}
              source="offers_sheet"
              title={(text) => <SheetTitle className="od-title" data-od-title>{text}</SheetTitle>}
              onNavigate={() => onOpenChange(false)}
            />
            <div className="os-end" />
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
