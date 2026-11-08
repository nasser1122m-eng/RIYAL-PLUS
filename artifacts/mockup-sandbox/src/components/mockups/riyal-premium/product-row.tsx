import {
  Check,
  CreditCard as CardIcon,
  ExternalLink,
  Gift,
  MessageSquareText,
  X,
} from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import { Link } from "./runtime";
import type { CreditCard, SpendCategory } from "./api-types";
import { formatPercent, formatSAR } from "./format";
import {
  CARD_CATEGORY_LABELS,
  CARD_NETWORK_LABELS,
  CARD_TIER_LABELS,
  SPEND_CATEGORY_LABELS,
} from "./labels";
import { FavoriteButton } from "./favorite-button";
import {
  AccordionRow,
  CardRender,
  FactGrid,
  PickLabel,
  RatingStars,
  ScoreRing,
  TrustLine,
} from "./primitives";
import { fadeUp, fadeUpTransition, revealViewport } from "./motion";

/** Headline reward figure: cashback % for cashback cards, otherwise the program name. */
export function rewardHeadline(card: CreditCard): {
  value: string;
  sub?: string;
} {
  if (card.cashbackRate !== null) {
    const rates = Object.values(card.earnRates ?? {}).filter((r) => r > 0);
    const max = rates.length ? Math.max(...rates) : card.cashbackRate;
    const value =
      max > card.cashbackRate
        ? `${formatPercent(card.cashbackRate)}–${formatPercent(max)}`
        : formatPercent(card.cashbackRate);
    return { value, sub: "كاش باك" };
  }
  if (card.pointsProgram) {
    return {
      value: card.pointsPerRiyal
        ? `${card.pointsPerRiyal} نقطة / ر.س`
        : card.pointsProgram,
      sub: card.pointsPerRiyal ? card.pointsProgram : "نقاط",
    };
  }
  if (card.milesProgram) {
    return {
      value: card.milesPerRiyal
        ? `${card.milesPerRiyal} ميل / ر.س`
        : card.milesProgram,
      sub: card.milesPerRiyal ? card.milesProgram : "أميال",
    };
  }
  return { value: "غير محددة" };
}

export function loungeText(card: CreditCard): string {
  if (!card.loungeAccess) return "غير متاح";
  if (card.loungeVisitsPerYear === null) return "غير محدود";
  return `${card.loungeVisitsPerYear} زيارة / سنة`;
}

export function ProductRow({
  card,
  variant = "full",
  pickReason,
  onCompareToggle,
  isCompared,
  onAddMyCard,
  showAddMyCard = false,
  showTrustLine = variant === "full",
  showApplyNote = false,
  showScoreRing = false,
}: {
  card: CreditCard;
  variant?: "full" | "compact";
  pickReason?: string;
  onCompareToggle?: (id: number, checked: boolean) => void;
  isCompared?: boolean;
  onAddMyCard?: () => void;
  showAddMyCard?: boolean;
  showTrustLine?: boolean;
  showApplyNote?: boolean;
  showScoreRing?: boolean;
}) {
  const reduceMotion = useReducedMotion();
  const reward = rewardHeadline(card);
  const earn = (Object.entries(card.earnRates ?? {}) as [SpendCategory, number][])
    .filter(([, r]) => r > 0)
    .sort((a, b) => b[1] - a[1]);
  const detailHref = `/cards/${card.slug}`;
  const minSalary = card.minSalary == null ? "غير محدد" : formatSAR(card.minSalary);
  // The full variant always carries the card-details block; compact rows defer to the detail page.
  const hasDetails = variant === "full";
  // Compact rows with nothing to compare or verify keep the favourite next to the action instead of an empty quiet line.
  const hasQuietLine = !!onCompareToggle || (variant === "full" && showApplyNote) || showTrustLine;

  return (
    <motion.article
      data-testid={`card-row-${card.id}`}
      className="rp-product-row rp-card @container border border-[var(--rp-line)] bg-white p-4 md:p-6"
      initial={reduceMotion ? "visible" : "hidden"}
      whileInView="visible"
      viewport={revealViewport}
      variants={fadeUp}
      transition={fadeUpTransition}
      whileHover={reduceMotion ? undefined : { y: -2 }}
    >
      {pickReason && (
        <div className="mb-4">
          <PickLabel reason={pickReason} />
        </div>
      )}

      {/* One screen, one decision: image → name → three figures → one action. */}
      <div className="grid items-center gap-5 @md:grid-cols-[minmax(160px,200px)_minmax(0,1fr)] @md:gap-6 @3xl:grid-cols-[minmax(200px,240px)_minmax(0,1fr)_200px] @3xl:gap-8">
        <Link href={detailHref} aria-label={card.nameAr} className="block w-full max-w-[300px] @md:max-w-none">
          <CardRender
            color={card.cardArtColor}
            bankName={card.bank.nameAr}
            cardName={card.nameAr}
            imageUrl={card.imageUrl}
            network={card.network}
            tier={card.tier}
            className="rp-card-art"
          />
        </Link>

        <div className="min-w-0">
          <Link
            href={detailHref}
            data-testid={`link-card-${card.id}`}
            className="rp-row-title block text-[22px] font-bold leading-snug text-[var(--rp-ink-900)] no-underline hover:text-[var(--rp-green-700)]"
          >
            {card.nameAr}
          </Link>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-3 text-[15px] text-[var(--rp-ink-500)]">
            <span>{card.bank.nameAr}</span>
            {variant === "full" && card.computedRating > 0 && (
              <div className="inline-flex items-center gap-2">
                {showScoreRing && <ScoreRing rating={card.computedRating} />}
                <RatingStars rating={card.computedRating} showValue={!showScoreRing} />
              </div>
            )}
          </div>
          {/* One benefit, one cost. Everything else waits in the expander or on the detail page. */}
          <div className="rp-row-lead">
            <p className="rp-row-benefit">
              <span dir="ltr">{reward.value}</span>
              {reward.sub && <small>{reward.sub}</small>}
            </p>
            <p className="rp-row-fee">
              {card.annualFee == null
                ? "الرسوم السنوية غير محددة"
                : card.annualFee === 0
                  ? "بدون رسوم سنوية"
                  : `${formatSAR(card.annualFee)} رسوم سنوية${card.firstYearFree ? " · السنة الأولى مجاناً" : ""}`}
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-2 @md:col-span-2 @md:items-stretch @3xl:col-span-1">
          {variant === "full" ? (
            <a
              data-testid={`link-apply-card-${card.id}`}
              href={card.bank.website || undefined}
              target="_blank"
              rel="noreferrer"
              aria-disabled={!card.bank.website}
              className={`btn-primary flex w-full items-center justify-center gap-1 no-underline ${!card.bank.website ? "pointer-events-none opacity-50" : ""}`}
            >
              قدّم الآن <ExternalLink className="h-4 w-4" aria-hidden />
            </a>
          ) : (
            <Link
              href={detailHref}
              data-testid={`link-card-details-${card.id}`}
              className="btn-primary flex w-full items-center justify-center no-underline"
            >
              التفاصيل
            </Link>
          )}
          {showAddMyCard && (
            <button
              type="button"
              data-testid={`button-add-card-${card.id}`}
              className="btn-outline w-full"
              onClick={onAddMyCard}
            >
              أضف إلى بطاقاتي
            </button>
          )}
          {!hasQuietLine && (
            <div className="flex justify-center">
              <FavoriteButton entityType="card" entityId={card.id} className="h-9 w-9 rounded-full" />
            </div>
          )}
        </div>
      </div>

      {/* Quiet secondary line: compare, favorite and bank note. */}
      {hasQuietLine && <div className="rp-row-secondary mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-[var(--rp-line)] pt-3 text-[14px] text-[var(--rp-ink-500)]">
        {onCompareToggle && (
          <label
            className={`inline-flex h-9 cursor-pointer select-none items-center gap-2 rounded-full border px-3 text-[14px] font-semibold ${isCompared ? "border-[var(--rp-green-700)] bg-[var(--rp-green-50)] text-[var(--rp-green-700)]" : "border-[var(--rp-line-strong)] text-[var(--rp-ink-900)] hover:bg-[var(--rp-surface-2)]"}`}
          >
            <input
              type="checkbox"
              data-testid={`button-compare-card-${card.id}`}
              className="h-4 w-4 accent-[var(--rp-green-600)]"
              checked={!!isCompared}
              onChange={(e) => onCompareToggle(card.id, e.target.checked)}
            />
            {isCompared ? "مضافة للمقارنة" : "قارن"}
          </label>
        )}
        <FavoriteButton entityType="card" entityId={card.id} className="h-9 w-9 rounded-full" />
        {variant === "full" && showApplyNote && (
          <span className="inline-flex flex-wrap items-center gap-x-2">
            تحقق من الشروط لدى البنك قبل التقديم.
            {card.bank.website && (
              <a
                data-testid={`link-verify-bank-${card.id}`}
                href={card.bank.website}
                target="_blank"
                rel="noreferrer"
                className="font-semibold text-[var(--rp-green-700)]"
              >
                تحقق لدى البنك
              </a>
            )}
          </span>
        )}
        {showTrustLine && (
          <div className="ms-auto">
            <TrustLine
              updatedAt={card.updatedAt}
              source={card.source}
              sourceUrl={card.sourceUrl || card.bank.website}
            />
          </div>
        )}
      </div>}

      {hasDetails && (
        <details className="rp-expander mt-3">
          <summary data-testid={`button-card-details-${card.id}`}>كل التفاصيل والمزايا</summary>
          <div className="pt-4">
            <FactGrid
              columns={4}
              facts={[
                { label: "الحد الأدنى للراتب", value: minSalary },
                {
                  label: "رسوم العملات الأجنبية",
                  value:
                    card.foreignTxFee == null
                      ? "غير محددة"
                      : card.foreignTxFee === 0
                      ? "بدون رسوم"
                      : formatPercent(card.foreignTxFee),
                },
                { label: "صالات المطارات", value: loungeText(card) },
                {
                  label: "التأمين والحماية",
                  value: card.insuranceBenefitsAr[0] || "—",
                  sub:
                    card.insuranceBenefitsAr.length > 1
                      ? `+${card.insuranceBenefitsAr.length - 1} مزايا أخرى`
                      : undefined,
                },
              ]}
            />

            {(earn.length > 0 || card.cashbackMaxMonthly != null || card.welcomeBonusAr || card.currentOfferAr) && (
              <AccordionRow value="rewards" title="تفاصيل المكافآت" icon={Gift}>
                {earn.length > 0 ? (
                  <ul className="grid gap-x-8 gap-y-1 sm:grid-cols-2">
                    {earn.map(([cat, rate]) => (
                      <li key={cat} className="flex justify-between gap-4">
                        <span>{SPEND_CATEGORY_LABELS[cat]}</span>
                        <b className="tabular-nums">
                          {card.cashbackRate !== null
                            ? formatPercent(rate)
                            : `${rate} / ر.س`}
                        </b>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p>لا تتوفر تفاصيل معدلات الكسب لهذه البطاقة.</p>
                )}
                {card.cashbackMaxMonthly !== null && (
                  <p className="mt-2">
                    الحد الأقصى الشهري للكاش باك:{" "}
                    {formatSAR(card.cashbackMaxMonthly)}
                  </p>
                )}
                {card.pointValueSar !== null && (
                  <p className="mt-1">
                    قيمة النقطة التقريبية: {formatSAR(card.pointValueSar)}
                  </p>
                )}
                {card.welcomeBonusAr && (
                  <p className="mt-2">المكافأة الترحيبية: {card.welcomeBonusAr}</p>
                )}
                {card.currentOfferAr && (
                  <p className="mt-1">العرض الحالي: {card.currentOfferAr}</p>
                )}
              </AccordionRow>
            )}

            <AccordionRow value="details" title="تفاصيل البطاقة" icon={CardIcon}>
              <dl className="grid gap-x-8 gap-y-1 sm:grid-cols-2">
                <Row k="الشبكة" v={card.network ? CARD_NETWORK_LABELS[card.network] : "غير مكتمل"} />
                <Row k="الفئة" v={card.tier ? CARD_TIER_LABELS[card.tier] : "غير مكتمل"} />
                <Row
                  k="التصنيفات"
                  v={card.categories
                    .map((c) => CARD_CATEGORY_LABELS[c])
                    .join("، ")}
                />
                <Row k="متوافقة مع الشريعة" v={card.isIslamic ? "نعم" : "لا"} />
              </dl>
              {card.benefitsAr.length > 0 && (
                <ul className="mt-3 list-disc space-y-1 ps-5">
                  {card.benefitsAr.map((b) => (
                    <li key={b}>{b}</li>
                  ))}
                </ul>
              )}
              {card.travelBenefitsAr.length > 0 && (
                <p className="mt-2">
                  مزايا السفر: {card.travelBenefitsAr.join("، ")}
                </p>
              )}
              {card.insuranceBenefitsAr.length > 0 && (
                <p className="mt-1">
                  التأمين والحماية: {card.insuranceBenefitsAr.join("، ")}
                </p>
              )}
            </AccordionRow>

            {!!(card.summaryAr || card.prosAr.length || card.consAr.length) ? (
              <AccordionRow
                value="take"
                title="رأي ريال+"
                icon={MessageSquareText}
              >
                <p>{card.summaryAr}</p>
                <div className="mt-3 grid gap-4 sm:grid-cols-2">
                  <div>
                    <p className="font-bold text-[var(--rp-ink-900)]">المميزات</p>
                    <ul className="mt-1 space-y-1">
                      {card.prosAr.map((x) => (
                        <li key={x} className="flex gap-2">
                          <Check
                            className="mt-1.5 h-4 w-4 shrink-0 text-[var(--rp-green-700)]"
                            aria-hidden
                          />
                          <span>{x}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <p className="font-bold text-[var(--rp-ink-900)]">العيوب</p>
                    <ul className="mt-1 space-y-1">
                      {card.consAr.map((x) => (
                        <li key={x} className="flex gap-2">
                          <X
                            className="mt-1.5 h-4 w-4 shrink-0 text-[var(--rp-red-600)]"
                            aria-hidden
                          />
                          <span>{x}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </AccordionRow>
            ) : null}
          </div>
        </details>
      )}
    </motion.article>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-[var(--rp-ink-500)]">{k}</dt>
      <dd className="font-semibold text-[var(--rp-ink-900)]">{v}</dd>
    </div>
  );
}
