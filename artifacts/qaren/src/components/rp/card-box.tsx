import { useId, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { Link } from "wouter";
import { Award, BadgeCheck, ChevronDown, CreditCard as CardIcon, ExternalLink, Gift, MessageSquareText } from "lucide-react";
import type { CardEligibility, CreditCard } from "@workspace/api-client-react";
import { formatSAR } from "@/lib/format";
import { rewardSummary } from "@/lib/card-reward";
import { loungeText } from "@/lib/card-lounge";
import { cardApplyTarget, trackCardApplyClick, type ApplySource } from "@/lib/apply-link";
import { FavoriteButton } from "@/components/shared/favorite-button";
import { CardRender, TrustLine } from "./primitives";
import { CardPointsChip } from "./points";
import { QualifyMark } from "./qualify";
import { CardValue } from "./value";
import { EarnDetails, Fold, OpinionDetails, SpecDetails, annualFeeFact, fxFeeText, hasOpinion } from "./product-row";
import { opensInSheet } from "./card-sheet";
import "./product-row.css";
import "./card-box.css";

const NA = "غير معلن";

/**
 * Compact product box (cards page full-list view, Nov 2026): the figure pill, a 96×60 identity row, three facts
 * in one line, a full-width «قدّم الآن» and the «يفتح موقع …» line. No salary row, favourite, compare or fold:
 * a tap anywhere else opens the card's bottom sheet on phones (its page on desktop) through `onOpen`.
 */
export function CompactCardBox({
  card,
  figure,
  onOpen,
  qualification,
  headingLevel = 3,
  applySource = "cards_list",
}: {
  card: CreditCard;
  /** The reason/figure pill («1,935 ريال/سنة», «ميل لكل 3 ريال»); the bank name when there is none. */
  figure?: string;
  onOpen?: (card: CreditCard) => void;
  qualification?: CardEligibility | null;
  headingLevel?: 2 | 3;
  applySource?: ApplySource;
}) {
  const uid = useId().replace(/:/g, "");
  const titleId = `cbc-title-${card.id}${uid}`;
  const href = `/cards/${card.slug}`;
  const apply = cardApplyTarget(card);
  const fee = annualFeeFact(card);
  const reward = rewardSummary(card);
  const Heading = headingLevel === 2 ? "h2" : "h3";
  // Third fact, by what decides for this card: the cashback cap, else lounges, else the FX fee.
  const fx = fxFeeText(card);
  const third = card.cashbackMaxMonthly != null
    ? `سقف ${formatSAR(card.cashbackMaxMonthly)} بالشهر`
    : card.loungeAccess
      ? `صالات: ${loungeText(card)}`
      : fx !== NA
        ? `دولي ${fx}`
        : null;
  const openFromLink = (e: MouseEvent<HTMLAnchorElement>) => {
    if (!onOpen || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0 || !opensInSheet()) return;
    e.preventDefault();
    onOpen(card);
  };
  const openFromBox = (e: MouseEvent<HTMLElement>) => {
    if (!onOpen) return;
    const target = e.target as HTMLElement;
    if (target.closest("a, button, input, label, summary")) return;
    onOpen(card);
  };

  return (
    <article
      data-testid={`card-row-${card.id}`}
      className={`cb cb--compact${onOpen ? " is-tappable" : ""}`}
      aria-labelledby={titleId}
      onClick={onOpen ? openFromBox : undefined}
    >
      <span className={`cb-badge${figure ? "" : " cb-badge--bank"}`} data-testid={`text-row-ribbon-${card.id}`}>
        <bdi dir="auto">{figure ?? (card.bank.shortNameAr || card.bank.nameAr)}</bdi>
      </span>
      <div className="cb-cid">
        <Link href={href} aria-label={card.nameAr} tabIndex={-1} className="cb-cart" onClick={openFromLink}>
          <CardRender color={card.cardArtColor} bankName={card.bank.nameAr} bank={card.bank} cardName={card.nameAr} imageUrl={card.imageUrl} network={card.network} tier={card.tier} size="sm" className="rp-card-art" />
        </Link>
        <div className="cb-cnm">
          <Heading id={titleId} className="cb-cname"><Link href={href} data-testid={`link-card-${card.id}`} onClick={openFromLink}>{card.nameAr}</Link></Heading>
          <p className="cb-cbank">{card.bank.nameAr}</p>
          <QualifyMark q={qualification} />
        </div>
      </div>
      <ul className="cb-cfacts" aria-label="أهم الأرقام">
        <li><bdi dir="auto">{reward.value ? `${reward.type === "كاش باك" ? "كاش باك " : ""}${reward.value}` : reward.type || "بدون مكافآت"}</bdi></li>
        <li>{fee.value === "بدون رسوم" ? "بدون رسوم" : `رسوم ${fee.value}`}{fee.sub && <small> · {fee.sub}</small>}</li>
        {third && <li>{third}</li>}
      </ul>
      <a
        data-testid={`link-apply-card-${card.id}`}
        href={apply?.href}
        target="_blank"
        rel="noopener"
        aria-disabled={!apply}
        onClick={apply ? () => trackCardApplyClick(card, applySource, "apply", apply.destination) : undefined}
        className={`cb-apply cb-apply--sm${apply ? "" : " is-off"}`}
      >
        قدّم الآن <ExternalLink size={16} aria-hidden />
      </a>
      <p className="cb-note" data-testid={`text-apply-site-${card.id}`}>
        يفتح موقع <bdi>{apply?.siteLabel ?? (card.bank.shortNameAr || card.bank.nameAr)}</bdi> · <Link href={href} data-testid={`link-card-details-${card.id}`} onClick={openFromLink}>التفاصيل</Link>
      </p>
    </article>
  );
}

/**
 * Product card (design direction, Nov 2026): the card as a product — framed art, name, the award line,
 * four deciding facts, the «قيمتها لك» line, one big «قدّم الآن» with «على موقع البنك» under it, then
 * compare / details. Everything else opens under «كل التفاصيل والشروط». Same props as `CardLine`, so a
 * list can swap one for the other.
 */
export function CardBox({
  card,
  ribbon,
  bestFor,
  pick,
  lead,
  featured = false,
  artTestId,
  qualification,
  isCompared,
  onCompareToggle,
  headingLevel = 3,
  applySource = "cards_list",
  compact = false,
  figure,
  onOpen,
}: {
  card: CreditCard;
  /** The 168px-tall variant of the cards page full-list view (see `CompactCardBox`). */
  compact?: boolean;
  /** Compact only: the reason/figure pill. */
  figure?: string;
  /** Compact only: a tap outside the buttons opens the card (bottom sheet on phones, its page on desktop). */
  onOpen?: (card: CreditCard) => void;
  /** «أفضل بطاقة للمطاعم — أكتوبر 2026»: only for «اختيارات ريال+» winners on the unfiltered «الأفضل» list. */
  ribbon?: string;
  /** Short «الأفضل لـ…» line of the card's award. */
  bestFor?: string;
  /** Leader label of a scoped list («الأعلى قيمة في هذه النتائج — …»). */
  pick?: string;
  /** One sentence under the leader label (why it leads, with the calculator link). */
  lead?: ReactNode;
  featured?: boolean;
  artTestId?: string;
  qualification?: CardEligibility | null;
  isCompared?: boolean;
  onCompareToggle?: (id: number, checked: boolean) => void;
  headingLevel?: 2 | 3;
  applySource?: ApplySource;
}) {
  const [open, setOpen] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const uid = useId().replace(/:/g, "");
  if (compact) {
    return <CompactCardBox card={card} figure={figure} onOpen={onOpen} qualification={qualification} headingLevel={headingLevel} applySource={applySource} />;
  }
  const panelId = `cb-panel-${card.id}${uid}`;
  const titleId = `cb-title-${card.id}${uid}`;
  const href = `/cards/${card.slug}`;
  const apply = cardApplyTarget(card);
  const fee = annualFeeFact(card);
  const reward = rewardSummary(card);
  const Heading = headingLevel === 2 ? "h2" : "h3";
  const badge = ribbon ?? pick ?? (bestFor ? `الأفضل ${bestFor.replace(/^الأفضل\s*/, "")}` : undefined);
  const cap = card.cashbackMaxMonthly == null ? null : formatSAR(card.cashbackMaxMonthly);
  const minSalary = card.minSalary == null ? NA : formatSAR(card.minSalary);

  return (
    <article
      data-testid={`card-row-${card.id}`}
      className={`cb${featured ? " is-featured" : ""}${open ? " is-open" : ""}${badge ? " has-badge" : ""}`}
      aria-labelledby={titleId}
    >
      <div className="cb-top">
        {badge
          ? <span className="cb-badge" data-testid={`text-row-ribbon-${card.id}`}><Award size={14} aria-hidden />{badge}</span>
          : <span className="cb-badge cb-badge--bank">{card.bank.shortNameAr || card.bank.nameAr}</span>}
        <FavoriteButton entityType="card" entityId={card.id} className="cb-fav" />
      </div>

      <Link href={href} aria-label={card.nameAr} tabIndex={-1} className="cb-art pr-art" data-testid={artTestId}>
        <CardRender
          color={card.cardArtColor}
          bankName={card.bank.nameAr} bank={card.bank}
          cardName={card.nameAr}
          imageUrl={card.imageUrl}
          network={card.network}
          tier={card.tier}
          className="rp-card-art"
        />
      </Link>

      <div className="cb-id">
        <Heading id={titleId} className="cb-name"><Link href={href} data-testid={`link-card-${card.id}`}>{card.nameAr}</Link></Heading>
        <p className="cb-bank">{card.bank.nameAr}{bestFor && badge !== bestFor && <span className="cb-bestfor"><BadgeCheck size={14} aria-hidden />{bestFor}</span>}</p>
        {lead && <p className="cb-lead">{lead}</p>}
        <QualifyMark q={qualification} />
        <CardPointsChip cardId={card.id} className="cb-points" />
      </div>

      <dl className="cb-facts">
        <div><dt>{reward.type}</dt><dd><bdi dir="auto">{reward.value ?? NA}</bdi></dd></div>
        <div><dt>الرسوم السنوية</dt><dd>{fee.value}{fee.sub && <small>{fee.sub}</small>}</dd></div>
        {cap && <div><dt>السقف الشهري</dt><dd>{cap}</dd></div>}
        <div><dt>الحد الأدنى للراتب</dt><dd>{minSalary}</dd></div>
      </dl>

      <div className="cb-value">
        <span className="cb-value-label">ترجع لك في السنة<small>بعد خصم الرسوم</small></span>
        <span className="cb-value-num">{card.milesProgram ? <em>خارج ترتيب الريالات</em> : <CardValue cardId={card.id} />}</span>
      </div>

      <div className="cb-cta">
        <a
          data-testid={`link-apply-card-${card.id}`}
          href={apply?.href}
          target="_blank"
          rel="noopener"
          aria-disabled={!apply}
          onClick={apply ? () => trackCardApplyClick(card, applySource, "apply", apply.destination) : undefined}
          className={`cb-apply${apply ? "" : " is-off"}`}
        >
          قدّم الآن <ExternalLink size={17} aria-hidden />
        </a>
        <p className="cb-note" data-testid={`text-apply-site-${card.id}`}>
          على موقع <bdi>{apply?.siteLabel ?? (card.bank.shortNameAr || card.bank.nameAr)}</bdi> · <Link href={href} data-testid={`link-card-details-${card.id}`}>الرسوم والشروط</Link>
        </p>
        <div className="cb-row2">
          {onCompareToggle && (
            <label className={`cb-compare${isCompared ? " is-on" : ""}`}>
              <input
                type="checkbox"
                data-testid={`button-compare-card-${card.id}`}
                checked={!!isCompared}
                onChange={(e) => onCompareToggle(card.id, e.target.checked)}
              />
              {isCompared ? "مضافة للمقارنة" : "أضف للمقارنة"}
            </label>
          )}
          <button
            ref={toggleRef}
            type="button"
            className="cb-more"
            aria-expanded={open}
            aria-controls={panelId}
            onClick={() => setOpen((v) => !v)}
            data-testid={`button-card-more-${card.id}`}
          >
            {open ? "أخفِ التفاصيل" : "كل التفاصيل والشروط"}
            <ChevronDown size={16} aria-hidden className="cb-chev" />
          </button>
        </div>
      </div>

      {open && (
        <div className="cb-panel pr-folds" id={panelId}>
          <Fold icon={Gift} title="تفاصيل المكافآت"><EarnDetails card={card} /></Fold>
          <Fold icon={CardIcon} title="تفاصيل البطاقة" testId={`button-card-details-${card.id}`}><SpecDetails card={card} /></Fold>
          {hasOpinion(card) && <Fold icon={MessageSquareText} title="اسأل ريال+ عن البطاقة"><OpinionDetails card={card} /></Fold>}
        </div>
      )}

      <div className="cb-trust"><TrustLine updatedAt={card.updatedAt} source={card.source} sourceUrl={card.sourceUrl || card.bank.website} /></div>
    </article>
  );
}

/** Responsive grid for product cards: one column on phones, two on tablets, three on wide screens. */
export function CardBoxGrid({ children, testId, label }: { children: ReactNode; testId?: string; label: string }) {
  return <div className="cb-grid" data-testid={testId} role="list" aria-label={label}>{children}</div>;
}
