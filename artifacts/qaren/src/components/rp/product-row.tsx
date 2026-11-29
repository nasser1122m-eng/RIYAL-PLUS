import { useState, type ReactNode } from "react";
import {
  BadgeCheck,
  Check,
  ChevronDown,
  CreditCard as CardIcon,
  ExternalLink,
  Gift,
  MessageSquareText,
  X,
  type LucideIcon,
} from "lucide-react";
import { Link } from "wouter";
import type { CardEligibility, CreditCard, SpendCategory } from "@workspace/api-client-react";
import { formatNumber, formatPercent, formatSAR } from "@/lib/format";
import { cardApplyTarget, trackCardApplyClick, type ApplySource } from "@/lib/apply-link";
import { CardValue } from "./value";
import { QualifyMark } from "./qualify";
import { CardPointsChip } from "./points";
import {
  CARD_CATEGORY_LABELS,
  CARD_NETWORK_LABELS,
  CARD_TIER_LABELS,
  SPEND_CATEGORY_LABELS,
} from "@/lib/labels";
import { FavoriteButton } from "@/components/shared/favorite-button";
import { CardRender, TrustLine } from "./primitives";
import { perRiyalText, rewardSummary } from "@/lib/card-reward";
import { loungeText } from "@/lib/card-lounge";
import "./product-row.css";
import { liveWelcome } from "@/lib/welcome-bonus";

const NA = "غير معلن";

/** Headline reward figure: cashback % for cashback cards, otherwise the published points/miles per riyal in words. */
export function rewardHeadline(card: CreditCard): {
  value: string;
  sub?: string;
} {
  const r = rewardSummary(card);
  if (r.kind === "cashback") return { value: r.value ?? NA, sub: "كاش باك" };
  if (r.kind === "points") return { value: r.value ?? card.pointsProgram ?? NA, sub: r.value ? (card.pointsProgram ?? "نقاط") : "نقاط" };
  if (r.kind === "miles") return { value: r.value ?? card.milesProgram ?? NA, sub: r.value ? (card.milesProgram ?? "أميال") : "أميال" };
  return { value: NA };
}

export { loungeText };

export function annualFeeFact(card: CreditCard): { value: string; sub?: string } {
  if (card.annualFee == null) return { value: NA };
  if (card.annualFee === 0) return { value: "بدون رسوم" };
  return { value: formatSAR(card.annualFee), sub: card.firstYearFree ? "السنة الأولى مجاناً" : undefined };
}

export function fxFeeText(card: CreditCard): string {
  if (card.foreignTxFee == null) return NA;
  if (card.foreignTxFee === 0) return "بدون رسوم";
  return formatPercent(card.foreignTxFee);
}

function Fact({ label, value, sub, ltr, more }: { label: string; value: ReactNode; sub?: string; ltr?: boolean; more?: boolean }) {
  return (
    <div className={more ? "pr-fact pr-fact--more" : "pr-fact"}>
      <dt>{label}</dt>
      <dd className={value === NA ? "is-na" : undefined}>{ltr ? <span dir="ltr">{value}</span> : value}</dd>
      {sub && <small>{sub}</small>}
    </div>
  );
}

export function Fold({ icon: Icon, title, testId, children }: { icon: LucideIcon; title: string; testId?: string; children: ReactNode }) {
  return (
    <details className="pr-fold">
      <summary>
        <Icon size={20} aria-hidden />
        <span data-testid={testId}>{title}</span>
        <ChevronDown className="pr-fold-chev" size={20} aria-hidden />
      </summary>
      <div className="pr-fold-body">{children}</div>
    </details>
  );
}

export function hasOpinion(card: CreditCard): boolean {
  return !!(card.summaryAr || card.prosAr.length || card.consAr.length);
}

function earnList(card: CreditCard) {
  return (Object.entries(card.earnRates ?? {}) as [SpendCategory, number][])
    .filter(([, r]) => r > 0)
    .sort((a, b) => b[1] - a[1]);
}

/** «تفاصيل المكافآت»: per-category earn rates, caps, point value, welcome bonus and current offer. */
export function EarnDetails({ card }: { card: CreditCard }) {
  const earn = earnList(card);
  return (
    <>
      {earn.length > 0 ? (
        <ul className="pr-earn">
          {earn.map(([cat, rate]) => (
            <li key={cat}>
              <span>{SPEND_CATEGORY_LABELS[cat]}</span>
              <b className="tabular-nums" dir="auto">
                {card.cashbackRate !== null ? formatPercent(rate) : perRiyalText(rate, card.milesProgram ? "ميل" : "نقطة") ?? formatNumber(rate)}
              </b>
            </li>
          ))}
        </ul>
      ) : (
        <p>لا تتوفر تفاصيل معدلات الكسب لهذه البطاقة.</p>
      )}
      {card.cashbackMaxMonthly != null && <p>الحد الأقصى الشهري للكاش باك: <b>{formatSAR(card.cashbackMaxMonthly)}</b></p>}
      {card.pointValueSar != null && <p>قيمة النقطة التقريبية: <b>{formatSAR(card.pointValueSar)}</b></p>}
      {liveWelcome(card.welcomeBonusAr) && <p>المكافأة الترحيبية: {liveWelcome(card.welcomeBonusAr)}</p>}
      {card.currentOfferAr && <p>العرض الحالي: {card.currentOfferAr}</p>}
    </>
  );
}

/** «تفاصيل البطاقة»: network, tier, categories, Sharia, FX fee, lounges and published benefits. */
export function SpecDetails({ card }: { card: CreditCard }) {
  return (
    <>
      <dl className="pr-kv">
        <div><dt>الشبكة</dt><dd>{card.network ? CARD_NETWORK_LABELS[card.network] : NA}</dd></div>
        <div><dt>الفئة</dt><dd>{card.tier ? CARD_TIER_LABELS[card.tier] : NA}</dd></div>
        <div><dt>مناسبة لـ</dt><dd>{card.categories.map((c) => CARD_CATEGORY_LABELS[c]).join("، ") || NA}</dd></div>
        <div><dt>متوافقة مع الشريعة</dt><dd>{card.isIslamic ? "نعم" : "لا"}</dd></div>
        <div><dt>رسوم العملة برا</dt><dd>{fxFeeText(card)}</dd></div>
        <div><dt>صالات المطارات</dt><dd>{loungeText(card)}</dd></div>
      </dl>
      {card.benefitsAr.length > 0 && (
        <ul className="pr-bullets">{card.benefitsAr.map((b) => <li key={b}>{b}</li>)}</ul>
      )}
      {card.travelBenefitsAr.length > 0 && <p>مزايا السفر: {card.travelBenefitsAr.join("، ")}</p>}
      {card.insuranceBenefitsAr.length > 0 && <p>التأمين والحماية: {card.insuranceBenefitsAr.join("، ")}</p>}
    </>
  );
}

/** «رأي ريال+»: summary, pros and cons. */
export function OpinionDetails({ card }: { card: CreditCard }) {
  return (
    <>
        {card.summaryAr && <p>{card.summaryAr}</p>}
        {(card.prosAr.length > 0 || card.consAr.length > 0) && (
          <div className="pr-proscons">
            <div>
              <b>المميزات</b>
              <ul>{card.prosAr.map((x) => <li key={x}><Check size={16} aria-hidden /><span>{x}</span></li>)}</ul>
            </div>
            <div>
              <b>العيوب</b>
              <ul>{card.consAr.map((x) => <li key={x}><X size={16} aria-hidden /><span>{x}</span></li>)}</ul>
            </div>
          </div>
        )}
    </>
  );
}

/**
 * Product row (DESIGN.md §3.3): pick label · art | name, bank, compare + favourite | apply CTA,
 * then a two-row key-figures grid and, on the full variant, three collapsible detail sections.
 */
export function ProductRow({
  card,
  variant = "full",
  pickReason,
  bestFor,
  onCompareToggle,
  isCompared,
  onAddMyCard,
  showAddMyCard = false,
  showTrustLine = variant === "full",
  showApplyNote = false,
  featured = false,
  lead,
  artTestId,
  headingLevel = 2,
  valueOverride,
  qualification,
  applySource = "cards_list",
}: {
  card: CreditCard;
  /** Page the row sits on, recorded with every outbound click to the bank. */
  applySource?: ApplySource;
  /** «أتأهل لها» result; unknown and shown-ineligible cards get a short mark. */
  qualification?: CardEligibility | null;
  variant?: "full" | "compact";
  pickReason?: string;
  /** Short «الأفضل لـ…» line under the name for a card that won a «اختيارات ريال+» award. */
  bestFor?: string;
  onCompareToggle?: (id: number, checked: boolean) => void;
  isCompared?: boolean;
  onAddMyCard?: () => void;
  showAddMyCard?: boolean;
  showTrustLine?: boolean;
  showApplyNote?: boolean;
  /** Listing layout hint kept for callers; every row now uses the same anatomy. */
  layout?: "stack" | "table";
  /** First row of a ranked list: thicker border and the optional `lead` line. */
  featured?: boolean;
  lead?: ReactNode;
  artTestId?: string;
  headingLevel?: 2 | 3;
  /** A value already computed on this page (e.g. the best-card result) replaces the «احسبها لإنفاقك» chip. */
  valueOverride?: ReactNode;
}) {
  const reward = rewardHeadline(card);
  const fee = annualFeeFact(card);
  const detailHref = `/cards/${card.slug}`;
  const minSalary = card.minSalary == null ? NA : formatSAR(card.minSalary);
  const full = variant === "full";
  const apply = cardApplyTarget(card);
  const Heading = headingLevel === 2 ? "h2" : "h3";
  const value = card.milesProgram ? "خارج ترتيب الريالات" : valueOverride ?? <CardValue cardId={card.id} />;
  // Narrow rows (phones) show the deciding figures first; the rest opens under «كل التفاصيل».
  const [moreOpen, setMoreOpen] = useState(false);
  const moreId = `pr-more-${card.id}`;

  return (
    <article
      data-testid={`card-row-${card.id}`}
      className={`rp-product-row pr pr--${variant}${featured ? " is-featured" : ""}${moreOpen ? " is-more" : ""}`}
      aria-labelledby={`pr-title-${card.id}`}
    >
      <div className="pr-body">
        {pickReason && (
          <span className="pr-pick"><BadgeCheck size={16} aria-hidden />{pickReason}</span>
        )}
        {lead && <div className="pr-lead">{lead}</div>}
        <div className="pr-head">
          <Link href={detailHref} aria-label={card.nameAr} tabIndex={-1} className="pr-art" data-testid={artTestId}>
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
          <div className="pr-id">
            <Heading id={`pr-title-${card.id}`}>
              <Link href={detailHref} data-testid={`link-card-${card.id}`}>{card.nameAr}</Link>
            </Heading>
            <p>{card.bank.nameAr}</p>
            {bestFor && <p className="pr-bestfor" data-testid={`text-best-for-${card.id}`}><BadgeCheck size={16} aria-hidden />{bestFor}</p>}
            <QualifyMark q={qualification} />
            <CardPointsChip cardId={card.id} className="pr-points" />
            <div className="pr-tools">
              {onCompareToggle && (
                <label className={`pr-compare${isCompared ? " is-on" : ""}`}>
                  <input
                    type="checkbox"
                    data-testid={`button-compare-card-${card.id}`}
                    checked={!!isCompared}
                    onChange={(e) => onCompareToggle(card.id, e.target.checked)}
                  />
                  {isCompared ? "مضافة للمقارنة" : "أضف للمقارنة"}
                </label>
              )}
              <FavoriteButton entityType="card" entityId={card.id} className="pr-fav" />
            </div>
            {showTrustLine && <div className="pr-trust"><TrustLine updatedAt={card.updatedAt} source={card.source} sourceUrl={card.sourceUrl || card.bank.website} /></div>}
          </div>
          <div className="pr-cta">
            {full ? (
              <>
                <a
                  data-testid={`link-apply-card-${card.id}`}
                  href={apply?.href}
                  target="_blank"
                  rel="noopener"
                  aria-disabled={!apply}
                  onClick={apply ? () => trackCardApplyClick(card, applySource, "apply", apply.destination) : undefined}
                  className={`btn-primary pr-btn ${!apply ? "pointer-events-none opacity-50" : ""}`}
                >
                  قدّم الآن <ExternalLink size={16} aria-hidden />
                </a>
                <span className="pr-cta-note" data-testid={`text-apply-site-${card.id}`}>على موقع <bdi>{apply?.siteLabel ?? (card.bank.shortNameAr || card.bank.nameAr)}</bdi></span>
                <Link href={detailHref} data-testid={`link-card-details-${card.id}`} className="pr-cta-link">
                  التفاصيل الكاملة
                </Link>
              </>
            ) : (
              <Link href={detailHref} data-testid={`link-card-details-${card.id}`} className="btn-primary pr-btn">
                التفاصيل
              </Link>
            )}
            {showAddMyCard && (
              <button type="button" data-testid={`button-add-card-${card.id}`} className="btn-outline pr-btn" onClick={onAddMyCard}>
                أضف إلى بطاقاتي
              </button>
            )}
            {full && showApplyNote && (
              <span className="pr-cta-note">
                تحقق من الشروط لدى البنك قبل التقديم.{" "}
                {card.bank.website && (
                  <a data-testid={`link-verify-bank-${card.id}`} href={card.bank.website} target="_blank" rel="noopener" onClick={() => trackCardApplyClick(card, applySource, "verify", "bank_site")}>
                    تحقق لدى البنك
                  </a>
                )}
              </span>
            )}
          </div>
        </div>

        <dl className="pr-facts">
          <div className="pr-facts-r1">
            <Fact label="الرسوم السنوية" value={fee.value} sub={fee.sub} />
            <Fact label="المكافآت" value={reward.value} sub={reward.sub} ltr={!/[\u0600-\u06FF]/.test(reward.value)} />
            {full && <Fact label="المكافأة الترحيبية" value={liveWelcome(card.welcomeBonusAr) || NA} more />}
            <Fact label="الحد الأدنى للراتب" value={minSalary} more={full} />
            {!full && <Fact label="ترجع لك" value={value} />}
          </div>
          {full && (
            <div className="pr-facts-r2">
              <Fact label="رسوم العملة برا" value={fxFeeText(card)} more />
              <Fact label="صالات المطارات" value={loungeText(card)} more />
              <Fact label="ترجع لك" value={value} />
            </div>
          )}
        </dl>
      </div>

      {full && (
        <div className="pr-folds" id={moreId}>
          <Fold icon={Gift} title="تفاصيل المكافآت">
            <EarnDetails card={card} />
          </Fold>
          <Fold icon={CardIcon} title="تفاصيل البطاقة" testId={`button-card-details-${card.id}`}>
            <SpecDetails card={card} />
          </Fold>
          {hasOpinion(card) && (
            <Fold icon={MessageSquareText} title="اسأل ريال+ عن البطاقة">
              <OpinionDetails card={card} />
            </Fold>
          )}
        </div>
      )}
      {full && (
        <button
          type="button"
          className="pr-more"
          aria-expanded={moreOpen}
          aria-controls={moreId}
          onClick={() => setMoreOpen((open) => !open)}
          data-testid={`button-card-more-${card.id}`}
        >
          {moreOpen ? "أخفِ التفاصيل" : "كل التفاصيل والشروط"}
          <ChevronDown size={18} aria-hidden className="pr-more-chev" />
        </button>
      )}
    </article>
  );
}
