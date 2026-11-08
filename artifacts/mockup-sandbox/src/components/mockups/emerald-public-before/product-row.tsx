import {
  Check,
  CreditCard as CardIcon,
  ExternalLink,
  Gift,
  MessageSquareText,
  X,
} from "lucide-react";
import type { CreditCard, SpendCategory } from "./api-types";
import { Link } from "./runtime";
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
  TrustLine,
} from "./primitives";

/** Headline reward figure: cashback % for cashback cards, otherwise the program name. */
export function rewardHeadline(card: CreditCard): {
  value: string;
  sub?: string;
} {
  if (card.cashbackRate !== null) {
    const rates = Object.values(card.earnRates).filter((r) => r > 0);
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
  return { value: "—" };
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
}: {
  card: CreditCard;
  variant?: "full" | "compact";
  pickReason?: string;
  onCompareToggle?: (id: number, checked: boolean) => void;
  isCompared?: boolean;
  onAddMyCard?: () => void;
  showAddMyCard?: boolean;
}) {
  const reward = rewardHeadline(card);
  const earn = (Object.entries(card.earnRates) as [SpendCategory, number][])
    .filter(([, r]) => r > 0)
    .sort((a, b) => b[1] - a[1]);
  const detailHref = `/cards/${card.slug}`;

  return (
    <article
      data-testid={`card-row-${card.id}`}
      className="border border-[var(--rp-line)] bg-white p-4 hover:border-[var(--rp-line-strong)] md:p-6"
    >
      {pickReason && (
        <div className="mb-4">
          <PickLabel reason={pickReason} />
        </div>
      )}

      <div className="grid items-start gap-5 md:grid-cols-[160px_minmax(0,1fr)_200px]">
        <div className="justify-self-center">
          <Link href={detailHref} aria-label={card.nameAr}>
            <CardRender
              color={card.cardArtColor}
              bankName={card.bank.nameAr}
              cardName={card.nameAr}
              network={card.network}
              tier={card.tier}
            />
          </Link>
        </div>

        <div className="min-w-0">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <Link
                href={detailHref}
                data-testid={`link-card-${card.id}`}
                className="text-[20px] font-bold leading-snug text-[var(--rp-ink-900)] hover:text-[var(--rp-green-700)]"
              >
                {card.nameAr}
              </Link>
              <p className="text-[15px] text-[var(--rp-ink-500)]">
                {card.bank.nameAr}
              </p>
            </div>
            <FavoriteButton
              entityType="card"
              entityId={card.id}
              className="shrink-0"
            />
          </div>
          <div className="mt-2">
            <RatingStars rating={card.rating} />
          </div>
          {onCompareToggle && (
            <label
              className={`mt-3 inline-flex h-10 cursor-pointer select-none items-center gap-2 border px-3 text-sm font-semibold ${isCompared ? "border-[var(--rp-green-700)] bg-[var(--rp-green-50)] text-[var(--rp-green-700)]" : "border-[var(--rp-line-strong)] text-[var(--rp-ink-900)] hover:bg-[var(--rp-surface-2)]"}`}
            >
              <input
                type="checkbox"
                data-testid={`button-compare-card-${card.id}`}
                className="h-4 w-4 accent-[var(--rp-green-600)]"
                checked={!!isCompared}
                onChange={(e) => onCompareToggle(card.id, e.target.checked)}
              />
              {isCompared ? "مضافة للمقارنة" : "أضف للمقارنة"}
            </label>
          )}
        </div>

        <div className="w-full text-center">
          {variant === "full" ? (
            <a
              data-testid={`link-apply-card-${card.id}`}
              href={card.bank.website || undefined}
              target="_blank"
              rel="noreferrer"
              aria-disabled={!card.bank.website}
              className={`btn-primary flex w-full items-center justify-center gap-1 ${!card.bank.website ? "pointer-events-none opacity-50" : ""}`}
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
              className="btn-outline mt-2 w-full"
              onClick={onAddMyCard}
            >
              أضف إلى بطاقاتي
            </button>
          )}
          {variant === "full" && (
            <>
              <p className="mt-2 text-[13px] text-[var(--rp-ink-500)]">
                عبر موقع {card.bank.nameAr}
              </p>
              <Link href={`${detailHref}#fees`} className="text-[13px]">
                الرسوم والشروط
              </Link>
            </>
          )}
        </div>
      </div>

      <div className="mt-5">
        <FactGrid
          facts={[
            {
              label: "الرسوم السنوية",
              value:
                card.annualFee === 0 ? "بدون رسوم" : formatSAR(card.annualFee),
              sub: card.firstYearFree ? "السنة الأولى مجاناً" : undefined,
            },
            { label: "نسبة المكافآت", value: reward.value, sub: reward.sub },
            { label: "المكافأة الترحيبية", value: card.welcomeBonusAr || "—" },
            { label: "الحد الأدنى للراتب", value: formatSAR(card.minSalary) },
          ]}
        />
      </div>

      {variant === "full" && (
        <>
          <FactGrid
            columns={3}
            facts={[
              {
                label: "رسوم العملات الأجنبية",
                value:
                  card.foreignTxFee === 0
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

          <AccordionRow value="details" title="تفاصيل البطاقة" icon={CardIcon}>
            <dl className="grid gap-x-8 gap-y-1 sm:grid-cols-2">
              <Row k="الشبكة" v={CARD_NETWORK_LABELS[card.network]} />
              <Row k="الفئة" v={CARD_TIER_LABELS[card.tier]} />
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

          <AccordionRow
            value="take"
            title="رأي ريال بلس"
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
        </>
      )}

      <div className="mt-4">
        <TrustLine
          lastVerifiedAt={card.lastVerifiedAt}
          updatedAt={card.updatedAt}
          source={card.source}
          status={card.verificationStatus}
        />
      </div>
    </article>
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
