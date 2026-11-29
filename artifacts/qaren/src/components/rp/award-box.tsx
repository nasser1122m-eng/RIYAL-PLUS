import type { ReactNode } from "react";
import { Link } from "wouter";
import { Award, CreditCard as CardIcon, ExternalLink, Gift, MessageSquareText } from "lucide-react";
import type { CreditCard } from "@workspace/api-client-react";
import type { CardAward } from "@/lib/card-picks";
import { formatPercent, formatSAR } from "@/lib/format";
import { cardApplyTarget, trackCardApplyClick } from "@/lib/apply-link";
import { FavoriteButton } from "@/components/shared/favorite-button";
import { CardRender } from "./primitives";
import { CardPointsChip } from "./points";
import { CardValue } from "./value";
import { EarnDetails, Fold, OpinionDetails, SpecDetails, annualFeeFact, fxFeeText, hasOpinion, loungeText, rewardHeadline } from "./product-row";
import "./award-box.css";
import { liveWelcome } from "@/lib/welcome-bonus";

const NA = "غير معلن";

/** Latin figures such as «5%» are isolated so a sentence-final «5%.» doesn't flip to «.%5» in RTL. */
function IsolatedFigures({ text }: { text: string }) {
  return <>{text.split(/(\d[\d.,]*%?)/).map((part, i) => (i % 2 ? <bdi key={i}>{part}</bdi> : part))}</>;
}

type Fact = { label: string; value: ReactNode; sub?: string; win?: boolean };

/**
 * Five facts: fee, the winning figure (highlighted), base reward, minimum salary, FX fee — never the same fact twice.
 * The overall box adds a sixth, «قيمتها لك», so its fixed-profile figure and the visitor's own value are both visible.
 */
function awardFacts(card: CreditCard, award: CardAward): Fact[] {
  const fee = annualFeeFact(card);
  const value: Fact = { label: "ترجع لك", value: card.milesProgram ? "خارج ترتيب الريالات" : <CardValue cardId={card.id} /> };
  const facts: Fact[] = [{ label: "الرسوم السنوية", value: fee.value, sub: fee.sub }];
  facts.push(award.figure ? { ...award.figure, win: true } : { ...value, win: true });
  let dropped = false;
  if (award.key === "no_fee") dropped = true;
  else if (card.cashbackRate !== null) facts.push({ label: "الكاش باك الأساسي", value: formatPercent(card.cashbackRate) });
  else {
    const reward = rewardHeadline(card);
    facts.push({ label: "المكافآت", value: reward.value, sub: reward.sub });
  }
  facts.push({ label: "الحد الأدنى للراتب", value: card.minSalary == null ? NA : formatSAR(card.minSalary) });
  if (award.key === "international") dropped = true;
  else facts.push({ label: "رسوم العملة برا", value: fxFeeText(card) });
  // The overall award's figure is the fixed-profile net value; the visitor's own value stays a separate fact.
  if ((dropped || award.key === "overall") && award.figure) facts.push(value);
  // Two rows like the reference box: four facts, then three. The welcome offer closes the first row.
  facts.splice(3, 0, { label: "العرض الترحيبي", value: liveWelcome(card.welcomeBonusAr) || NA });
  for (const extra of [{ label: "صالات المطارات", value: loungeText(card) }, value]) {
    if (facts.length < 7 && !facts.some((f) => f.label === extra.label)) facts.push(extra);
  }
  return facts.slice(0, 7);
}

/**
 * «اختيارات ريال+» award box: ribbon with the award and month, art, name, the reason it won with its figure,
 * a facts grid and the same actions as the card row (apply, details, compare, favourite, points).
 * Test ids are award-specific so the same card's row below keeps its own.
 */
export function AwardBox({
  card,
  award,
  month,
  isCompared,
  onCompareToggle,
  extra,
  artTestId,
}: {
  card: CreditCard;
  award: CardAward;
  /** «أكتوبر 2026» */
  month: string;
  isCompared: boolean;
  onCompareToggle: (id: number, checked: boolean) => void;
  /** Extra line after the reason (the overall leader's «احسبها بمصاريفك»). */
  extra?: ReactNode;
  artTestId?: string;
}) {
  const apply = cardApplyTarget(card);
  const href = `/cards/${card.slug}`;
  const titleId = `award-title-${award.key}`;
  const facts = awardFacts(card, award);
  return (
    <article
      className="rp-award"
      data-testid={`award-${award.key}`}
      data-card-id={card.id}
      aria-labelledby={titleId}
    >
      <div className="rp-award-body">
        <p className="rp-award-ribbon" data-testid={`text-award-ribbon-${award.key}`}>
          <span className="rp-award-flag" aria-hidden><Award size={16} /></span>
          <span>{award.title} — {month}</span>
        </p>
        <div className="rp-award-head">
          <Link href={href} aria-label={card.nameAr} tabIndex={-1} className="rp-award-art" data-testid={artTestId}>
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
          <div className="rp-award-id">
            <h3 id={titleId}>
              <Link href={href} data-testid={`link-award-card-${card.id}`}>{card.nameAr}</Link>
            </h3>
            <p className="rp-award-reason" data-testid={`text-award-reason-${award.key}`}>
              <IsolatedFigures text={award.reason} />{extra && <> {extra}</>}
            </p>
            <div className="pr-tools">
              <label className={`pr-compare${isCompared ? " is-on" : ""}`}>
                <input
                  type="checkbox"
                  data-testid={`button-award-compare-${card.id}`}
                  checked={isCompared}
                  onChange={(e) => onCompareToggle(card.id, e.target.checked)}
                />
                {isCompared ? "مضافة للمقارنة" : "أضف للمقارنة"}
              </label>
              <FavoriteButton entityType="card" entityId={card.id} className="pr-fav rp-award-fav" />
              <CardPointsChip cardId={card.id} className="rp-award-points" />
            </div>
          </div>
          <div className="rp-award-cta">
            <a
              data-testid={`link-award-apply-${card.id}`}
              href={apply?.href}
              target="_blank"
              rel="noopener"
              aria-disabled={!apply}
              onClick={apply ? () => trackCardApplyClick(card, "cards_list", "apply", apply.destination) : undefined}
              className={`btn-primary rp-award-btn ${!apply ? "pointer-events-none opacity-50" : ""}`}
            >
              قدّم الآن <ExternalLink size={16} aria-hidden />
            </a>
            <span className="pr-cta-note">على موقع <bdi>{apply?.siteLabel ?? (card.bank.shortNameAr || card.bank.nameAr)}</bdi></span>
            <Link href={href} className="pr-cta-link" data-testid={`link-award-details-${card.id}`}>التفاصيل الكاملة</Link>
          </div>
        </div>
        <dl className="rp-award-facts" data-testid={`facts-award-${award.key}`}>
          {facts.map((f) => (
            <div key={f.label} className={f.win ? "is-win" : undefined}>
              <dt>{f.label}</dt>
              <dd className={f.value === NA ? "is-na" : undefined}>{typeof f.value === "string" ? <bdi>{f.value}</bdi> : f.value}</dd>
              {f.sub && <small>{f.sub}</small>}
            </div>
          ))}
        </dl>
      </div>
      <div className="pr-folds rp-award-folds">
        <Fold icon={Gift} title="تفاصيل المكافآت"><EarnDetails card={card} /></Fold>
        <Fold icon={CardIcon} title="تفاصيل البطاقة"><SpecDetails card={card} /></Fold>
        {hasOpinion(card) && <Fold icon={MessageSquareText} title="اسأل ريال+ عن البطاقة"><OpinionDetails card={card} /></Fold>}
      </div>
    </article>
  );
}
