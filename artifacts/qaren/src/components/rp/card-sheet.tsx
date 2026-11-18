import { useCallback, useState, type MouseEvent } from "react";
import { Link, useLocation } from "wouter";
import { CreditCard as CardIcon, ExternalLink, Gift, MessageSquareText } from "lucide-react";
import type { CreditCard } from "@workspace/api-client-react";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { FavoriteButton } from "@/components/shared/favorite-button";
import { useCompare } from "@/hooks/use-compare";
import { formatDate, formatSAR } from "@/lib/format";
import { rewardSummary } from "@/lib/card-reward";
import { loungeText } from "@/lib/card-lounge";
import { unstoredCapAr } from "@/lib/card-cap";
import { cardApplyTarget, trackCardApplyClick, type ApplySource } from "@/lib/apply-link";
import { CardRender } from "./primitives";
import { EarnDetails, Fold, OpinionDetails, SpecDetails, annualFeeFact, fxFeeText, hasOpinion } from "./product-row";
import "./product-row.css";
import "./card-sheet.css";

const NA = "غير معلن";

/** From this width a tap on a card goes to its page; under it the bottom sheet opens. */
export const DESKTOP_QUERY = "(min-width: 1024px)";

export function opensInSheet(): boolean {
  return typeof window !== "undefined" && !window.matchMedia(DESKTOP_QUERY).matches;
}

/**
 * One opener for every card tile on the page: phones get the bottom sheet, desktops go to `/cards/:slug`.
 * `linkClick(card)` is for a real link to the card page — it only intercepts the click when the sheet should open,
 * so the link stays crawlable and keyboard-reachable.
 */
export function useCardOpener() {
  const [, setLocation] = useLocation();
  const [card, setCard] = useState<CreditCard | null>(null);
  const open = useCallback(
    (next: CreditCard) => {
      if (opensInSheet()) setCard(next);
      else setLocation(`/cards/${next.slug}`);
    },
    [setLocation],
  );
  const linkClick = useCallback(
    (next: CreditCard) => (e: MouseEvent<HTMLAnchorElement>) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
      if (!opensInSheet()) return;
      e.preventDefault();
      setCard(next);
    },
    [],
  );
  const close = useCallback(() => setCard(null), []);
  return { card, open, close, linkClick };
}

/** The bottom sheet of a card: the deciding facts, the three detail folds and a pinned apply footer. */
export function CardSheet({
  card,
  open,
  onOpenChange,
  applySource = "cards_list",
}: {
  card: CreditCard | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  applySource?: ApplySource;
}) {
  const { cardIds, toggleCard } = useCompare();
  return (
    <Sheet open={open && !!card} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="rp-public-portal cs">
        {card && <SheetBody card={card} applySource={applySource} isCompared={cardIds.includes(card.id)} onCompareToggle={toggleCard} onNavigate={() => onOpenChange(false)} />}
      </SheetContent>
    </Sheet>
  );
}

function SheetBody({
  card,
  applySource,
  isCompared,
  onCompareToggle,
  onNavigate,
}: {
  card: CreditCard;
  applySource: ApplySource;
  isCompared: boolean;
  onCompareToggle: (id: number, checked: boolean) => void;
  onNavigate: () => void;
}) {
  const href = `/cards/${card.slug}`;
  const apply = cardApplyTarget(card);
  const reward = rewardSummary(card);
  const fee = annualFeeFact(card);
  const source = card.sourceUrl || card.bank.website;
  return (
    <div className="cs-body" dir="rtl" lang="ar" data-testid={`card-sheet-${card.id}`}>
      <span className="cs-grip" aria-hidden />
      <div className="cs-art">
        <CardRender color={card.cardArtColor} bankName={card.bank.nameAr} bank={card.bank} cardName={card.nameAr} imageUrl={card.imageUrl} network={card.network} tier={card.tier} size="lg" className="rp-card-art" />
      </div>
      <div className="cs-id">
        <SheetTitle className="cs-name">{card.nameAr}</SheetTitle>
        <SheetDescription className="cs-bank">{card.bank.nameAr}</SheetDescription>
        <p className="cs-meta">
          {source && (
            <a href={source} target="_blank" rel="noopener" onClick={() => trackCardApplyClick(card, applySource, "source", "source_page")}>
              المصدر الرسمي <ExternalLink size={13} aria-hidden />
            </a>
          )}
          <span>آخر تحديث {formatDate(card.updatedAt)}</span>
        </p>
      </div>

      <dl className="cs-facts">
        <div><dt>{reward.type || "المكافآت"}</dt><dd><bdi dir="auto">{reward.value ?? NA}</bdi></dd></div>
        <div><dt>الرسوم السنوية</dt><dd>{fee.value}{fee.sub && <small>{fee.sub}</small>}</dd></div>
        <div><dt>السقف الشهري</dt><dd>{card.cashbackMaxMonthly == null ? unstoredCapAr(card) : formatSAR(card.cashbackMaxMonthly)}</dd></div>
        <div><dt>رسوم العملات</dt><dd>{fxFeeText(card)}</dd></div>
        <div><dt>صالات المطارات</dt><dd>{loungeText(card)}</dd></div>
        <div><dt>الحد الأدنى للراتب</dt><dd>{card.minSalary == null ? NA : formatSAR(card.minSalary)}</dd></div>
      </dl>

      <div className="cs-folds pr-folds">
        <Fold icon={Gift} title="تفاصيل المكافآت"><EarnDetails card={card} /></Fold>
        <Fold icon={CardIcon} title="تفاصيل البطاقة"><SpecDetails card={card} /></Fold>
        {hasOpinion(card) && <Fold icon={MessageSquareText} title="اسأل ريال+ عن البطاقة"><OpinionDetails card={card} /></Fold>}
      </div>

      <div className="cs-foot">
        <a
          data-testid={`link-apply-card-${card.id}`}
          href={apply?.href}
          target="_blank"
          rel="noopener"
          aria-disabled={!apply}
          onClick={apply ? () => trackCardApplyClick(card, applySource, "apply", apply.destination) : undefined}
          className={`cs-apply${apply ? "" : " is-off"}`}
        >
          قدّم الآن <ExternalLink size={17} aria-hidden />
        </a>
        <p className="cs-note">
          يفتح موقع <bdi>{apply?.siteLabel ?? (card.bank.shortNameAr || card.bank.nameAr)}</bdi> · ما نطلب بياناتك ولا نحتفظ فيها
        </p>
        <div className="cs-tools">
          <span className="cs-tool cs-tool--fav">
            <FavoriteButton entityType="card" entityId={card.id} className="cs-fav" />
            حفظ
          </span>
          <label className={`cs-tool cs-compare${isCompared ? " is-on" : ""}`}>
            <input type="checkbox" data-testid={`button-compare-card-${card.id}`} checked={isCompared} onChange={(e) => onCompareToggle(card.id, e.target.checked)} />
            {isCompared ? "مضافة للمقارنة" : "أضف للمقارنة"}
          </label>
          <Link href={href} className="cs-tool" data-testid={`link-card-details-${card.id}`} onClick={onNavigate}>
            صفحة البطاقة
          </Link>
        </div>
      </div>
    </div>
  );
}
