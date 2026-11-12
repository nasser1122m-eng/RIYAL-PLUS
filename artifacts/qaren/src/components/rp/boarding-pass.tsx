import type { CardRecommendation, CreditCard } from "@workspace/api-client-react";
import { Check, ChevronLeft, Plane } from "lucide-react";
import { Link } from "wouter";
import { FavoriteButton } from "@/components/shared/favorite-button";
import { formatPercent, formatSAR } from "@/lib/format";
import { fxCostPerTrip, type Trip, type TripVerdict } from "@/lib/travel";
import { CardRender, KeyFacts, NoticeBox, StatusChip } from "./primitives";
import { loungeText } from "./product-row";
import { CountUp } from "./motion";
import { QualifyMark } from "./qualify";
import "./paper.css";
import { SALARY_QUESTIONS } from "@/lib/features";

type CompareProps = { cardIds: number[]; onCompareToggle: (id: number, checked: boolean) => void };

function fxLabel(card: CardRecommendation["card"], abroadSpend: number): string {
  const cost = fxCostPerTrip(card, abroadSpend);
  if (cost === null) return "غير معلن";
  if (cost === 0) return "بدون رسوم";
  return `≈ ${formatSAR(cost)}`;
}

function CompareToggle({ id, cardIds, onCompareToggle, className = "" }: CompareProps & { id: number; className?: string }) {
  const checked = cardIds.includes(id);
  return (
    <button
      type="button"
      data-testid={`button-travel-compare-${id}`}
      aria-pressed={checked}
      className={`btn-outline btn-sm inline-flex items-center justify-center gap-2 ${checked ? "border-[var(--rp-green-700)] bg-[var(--rp-mint)] text-[var(--rp-green-700)]" : ""} ${className}`}
      onClick={() => onCompareToggle(id, !checked)}
    >
      {checked && <Check className="h-4 w-4" aria-hidden />}
      {checked ? "في المقارنة" : "قارن"}
    </button>
  );
}

/** The result of the trip form, shaped like a boarding pass: the card on the main leaf, the trip summary on the stub. */
export function BoardingPass({ verdict, trip, cardIds, onCompareToggle }: { verdict: TripVerdict; trip: Trip } & CompareProps) {
  const { best } = verdict;
  if (!best) return null;
  const card = best.card;
  const fee = best.annualFee;
  const fxCharge = best.fxCost ?? null;
  return (
    <article data-testid="travel-pass" className="rp-pass rp-card rp-paper-object overflow-hidden border border-[var(--rp-line)]">
      <div className="grid md:grid-cols-[minmax(0,1fr)_300px]">
        <div className="p-5 md:p-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="rp-eyebrow inline-flex items-center gap-2 text-[var(--rp-green-700)]">
              <Plane className="h-4 w-4" aria-hidden />
              بطاقتك لهذه الرحلة
            </p>
            <span className="text-[13px] text-[var(--rp-ink-500)]">الترتيب {best.rank} حسب صافي القيمة</span>
          </div>
          <div className="mt-5 grid gap-5 sm:grid-cols-[180px_minmax(0,1fr)] sm:items-center">
            <CardRender
              color={card.cardArtColor}
              bankName={card.bank.nameAr} bank={card.bank}
              cardName={card.nameAr}
              imageUrl={card.imageUrl}
              network={card.network}
              tier={card.tier}
              size="md"
              className="mx-auto w-full max-w-[180px] sm:max-w-[220px]"
            />
            <div className="min-w-0">
              <h3 data-testid="text-travel-best-name" className="text-[24px] font-bold leading-tight md:text-[28px]">
                <Link href={`/cards/${card.slug}`} className="text-[var(--rp-ink-900)] no-underline hover:text-[var(--rp-green-700)]">
                  {card.nameAr}
                </Link>
              </h3>
              <p className="mt-1 text-[15px] text-[var(--rp-ink-500)]">{card.bank.nameAr}</p>
              <QualifyMark q={best.qualification} />
              {SALARY_QUESTIONS && <p className={`mt-2 text-[14px] font-semibold ${best.eligible === false ? "text-[var(--rp-amber-700)]" : "text-[var(--rp-green-700)]"}`}>
                {best.eligible === false
                  ? "راتبك أقل من الحد الأدنى المنشور لهذه البطاقة."
                  : best.eligible
                    ? "راتبك يستوفي الحد الأدنى المنشور."
                    : "البنك لم يعلن حداً أدنى للراتب."}
              </p>}
            </div>
          </div>
          <dl className="rp-pass-facts mt-6 grid grid-cols-2 gap-px border border-[var(--rp-line)] bg-[var(--rp-line)] md:grid-cols-4">
            <div className="bg-white p-3 md:p-4">
              <dt className="text-[13px] text-[var(--rp-ink-500)]">رسوم العملات لهذه الرحلة</dt>
              <dd data-testid="text-travel-fx-cost" className="mt-1 text-[18px] font-bold tabular-nums">{fxLabel(card, trip.abroadSpend)}</dd>
              <dd className="text-[13px] text-[var(--rp-ink-500)]">{card.foreignTxFee === null ? "لم يعلن البنك الرسوم" : `${formatPercent(card.foreignTxFee)} من ${formatSAR(trip.abroadSpend)}`}</dd>
            </div>
            <div className="bg-white p-3 md:p-4">
              <dt className="text-[13px] text-[var(--rp-ink-500)]">صالات المطارات</dt>
              <dd className="mt-1 text-[18px] font-bold">{loungeText(card)}</dd>
            </div>
            <div className="bg-white p-3 md:p-4">
              <dt className="text-[13px] text-[var(--rp-ink-500)]">تأمين السفر</dt>
              <dd className="mt-1 text-[15px] font-bold leading-6">{card.travelInsuranceAr || "غير معلن"}</dd>
            </div>
            <div className="bg-white p-3 md:p-4">
              <dt className="text-[13px] text-[var(--rp-ink-500)]">الرسوم السنوية</dt>
              <dd className="mt-1 text-[18px] font-bold tabular-nums">{fee === null ? "غير معلن" : fee === 0 ? "بدون رسوم" : formatSAR(fee)}</dd>
              {card.firstYearFree && <dd className="text-[13px] text-[var(--rp-ink-500)]">السنة الأولى مجاناً</dd>}
            </div>
          </dl>
          {best.reasonsAr.length > 0 && (
            <ul className="mt-4 list-disc space-y-1 ps-5 text-[15px] leading-7 text-[var(--rp-ink-700)]">
              {best.reasonsAr.slice(0, 3).map((reason) => (
                <li key={reason}>{reason}</li>
              ))}
            </ul>
          )}
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Link href={`/cards/${card.slug}`} data-testid="link-travel-best-details" className="btn-primary btn-sm no-underline">
              التفاصيل
            </Link>
            <CompareToggle id={card.id} cardIds={cardIds} onCompareToggle={onCompareToggle} />
            <FavoriteButton entityType="card" entityId={card.id} className="h-11 w-11 rounded-full" />
          </div>
        </div>

        <aside className="rp-pass-stub relative border-t border-dashed border-[var(--rp-line-strong)] bg-[var(--rp-surface-2)] p-5 md:border-s md:border-t-0 md:p-6">
          <p className="rp-eyebrow text-[var(--rp-ink-500)]">صافي القيمة السنوية بنمط سفرك</p>
          <p className={`mt-2 text-[40px] font-bold leading-none tabular-nums ${best.netValue !== null && best.netValue < 0 ? "text-[var(--rp-red-600)]" : "text-[var(--rp-green-700)]"}`}>
            {card.milesProgram ? "خارج ترتيب الريالات" : best.netValue === null ? "غير معلن" : <CountUp value={Math.round(best.netValue)} format={(n) => formatSAR(Math.round(n))} />}
          </p>
          {!card.milesProgram && <p className="mt-2 text-[13px] leading-6 text-[var(--rp-ink-500)]">
            مكافآت {formatSAR(Math.round(best.yearlyRewards))} − رسوم سنوية {fee === null ? "غير معلنة" : formatSAR(fee)}
            {fxCharge !== null && fxCharge > 0.5 ? ` − رسوم عملات ${formatSAR(Math.round(fxCharge))}` : ""}
          </p>}
          {best.netValue !== null && best.netValue < 0 && (
            <p data-testid="text-travel-negative" className="mt-3 text-[14px] font-semibold leading-6 text-[var(--rp-red-600)]">
              بنمط سفرك هذا لا تغطي المكافآت الرسوم؛ هذه البطاقة هي الأقل كلفة لا الأكثر ربحاً.
            </p>
          )}
          <dl className="mt-5 space-y-2 border-t border-[var(--rp-line)] pt-4 text-[14px]">
            <div className="flex items-baseline justify-between gap-3">
              <dt className="text-[var(--rp-ink-500)]">الرحلات في السنة</dt>
              <dd className="font-bold tabular-nums">{trip.tripsPerYear}</dd>
            </div>
            <div className="flex items-baseline justify-between gap-3">
              <dt className="text-[var(--rp-ink-500)]">الإنفاق بالخارج لكل رحلة</dt>
              <dd className="font-bold tabular-nums">{formatSAR(trip.abroadSpend)}</dd>
            </div>
            <div className="flex items-baseline justify-between gap-3">
              <dt className="text-[var(--rp-ink-500)]">الطيران والفنادق سنوياً</dt>
              <dd className="font-bold tabular-nums">{formatSAR(trip.flightsHotelsPerYear)}</dd>
            </div>
          </dl>
        </aside>
      </div>
    </article>
  );
}

export function RunnerUpTile({ result, trip, cardIds, onCompareToggle }: { result: CardRecommendation; trip: Trip } & CompareProps) {
  const card = result.card;
  const fee = result.annualFee;
  return (
    <article data-testid={`travel-runner-up-${card.id}`} className="rp-card rp-paper-object rp-paper-runner flex h-full flex-col border border-[var(--rp-line)] p-5">
      <div className="grid grid-cols-[104px_minmax(0,1fr)] items-center gap-4">
        <CardRender
          color={card.cardArtColor}
          bankName={card.bank.nameAr} bank={card.bank}
          cardName={card.nameAr}
          imageUrl={card.imageUrl}
          network={card.network}
          tier={card.tier}
          size="sm"
        />
        <div className="min-w-0">
          <p className="text-[13px] text-[var(--rp-ink-500)]">الترتيب {result.rank}</p>
          <h3 className="text-[18px] font-bold leading-snug">
            <Link href={`/cards/${card.slug}`} className="text-[var(--rp-ink-900)] no-underline hover:text-[var(--rp-green-700)]">
              {card.nameAr}
            </Link>
          </h3>
          <p className="text-[14px] text-[var(--rp-ink-500)]">{card.bank.nameAr}</p>
          <QualifyMark q={result.qualification} />
        </div>
      </div>
      <div className="mt-4">
        <KeyFacts
          facts={[
            { label: "صافي القيمة السنوية", value: card.milesProgram ? "خارج ترتيب الريالات" : result.netValue === null ? "غير معلن" : formatSAR(result.netValue) },
            { label: "رسوم العملات للرحلة", value: fxLabel(card, trip.abroadSpend) },
            { label: "صالات المطارات", value: loungeText(card) },
          ]}
        />
      </div>
      <div className="mt-auto flex items-center justify-between gap-3 pt-4 text-[14px]">
        <span className="text-[var(--rp-ink-500)]">الرسوم السنوية: {fee === null ? "غير معلن" : fee === 0 ? "بدون رسوم" : formatSAR(fee)}</span>
        <CompareToggle id={card.id} cardIds={cardIds} onCompareToggle={onCompareToggle} />
      </div>
    </article>
  );
}

/** Miles cards are never valued in riyals here; the group states that plainly. */
export function MilesGroup({ cards }: { cards: CreditCard[] }) {
  if (cards.length === 0) return null;
  return (
    <section data-testid="travel-miles-group" className="rp-card rp-paper-object rp-paper-miles border border-[var(--rp-line)] p-5 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-[20px] font-bold">بطاقات الأميال</h3>
        <StatusChip tone="neutral">خارج ترتيب الريالات</StatusChip>
      </div>
      <p className="mt-2 text-[15px] leading-7 text-[var(--rp-ink-700)]">
        ريال+ لا يحوّل الأميال إلى ريالات لأن قيمة الميل تختلف حسب الوجهة والدرجة وتوفر المقاعد. هذه البطاقات تظهر هنا بحقائقها فقط، وتقدّر قيمتها بنفسك في حاسبة الأميال.
      </p>
      <ul className="mt-4 divide-y divide-[var(--rp-line)]">
        {cards.map((card) => (
          <li key={card.id} data-testid={`travel-miles-card-${card.id}`} className="grid gap-3 py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
            <div className="min-w-0">
              <Link href={`/cards/${card.slug}`} className="text-[17px] font-bold text-[var(--rp-ink-900)] no-underline hover:text-[var(--rp-green-700)]">
                {card.nameAr}
              </Link>
              <p className="text-[14px] text-[var(--rp-ink-500)]">{card.bank.nameAr} · {card.milesProgram}</p>
            </div>
            <dl className="grid grid-cols-3 gap-4 text-[14px] sm:text-end">
              <div>
                <dt className="text-[var(--rp-ink-500)]">الأميال لكل ريال</dt>
                <dd className="font-bold tabular-nums">{card.milesPerRiyal ?? "غير معلن"}</dd>
              </div>
              <div>
                <dt className="text-[var(--rp-ink-500)]">الصالات</dt>
                <dd className="font-bold">{loungeText(card)}</dd>
              </div>
              <div>
                <dt className="text-[var(--rp-ink-500)]">تأمين السفر</dt>
                <dd className="font-bold">{card.travelInsuranceAr ? "متاح" : "غير معلن"}</dd>
              </div>
            </dl>
          </li>
        ))}
      </ul>
      <Link href="/calculators" className="mt-2 inline-flex items-center gap-1 text-[15px] font-bold text-[var(--rp-green-700)]">
        احسب قيمة أميالك بنفسك
        <ChevronLeft className="h-4 w-4" aria-hidden />
      </Link>
      <NoticeBox>قيمة الأميال تقديرك أنت؛ لا نفترض سعراً للميل.</NoticeBox>
    </section>
  );
}
