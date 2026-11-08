import { Children, isValidElement, useMemo, useState, type ReactNode } from "react";
import { Link } from "wouter";
import { Award, Check, ChevronDown, ExternalLink, Info, Minus, Star, X } from "lucide-react";
import type { InsurancePlan } from "@workspace/api-client-react";
import { formatDate, formatNumber, formatSAR } from "@/lib/format";
import { trackProductVisit, type PointsSource } from "@/lib/apply-link";
import { UNPUBLISHED } from "@/lib/finance-estimates";
import { insuranceTags } from "@/lib/insurance-tags";
import { TrustLine } from "./primitives";
import { ProviderMark, compactSAR, deductibleText, premiumUnit } from "./finance-ui";
import { InsurancePointsChip } from "./points";
import "./insurance-box.css";

/** One reason line in the «ليش هذي؟» block. `tone` picks the check or the note icon. */
export type InsuranceReason = { text: ReactNode; tone?: "good" | "note" };

/**
 * Google Maps rating for the provider. There is no such field in the API yet: the slot renders only
 * when a caller passes real, sourced numbers. Never pass a placeholder.
 */
export type InsuranceGoogleRating = { value: number; count: number; updatedAt: string };

/**
 * Insurance plan as a product box (design approved 2 Nov 2026): badge, logo tile with the provider and
 * plan and 2–3 coverage tags, the deciding facts, the «ليش هذي؟» reasons, the money line, one big
 * «اطلب عرض السعر» with «على موقع …» under it, then compare / details. Same shape as `CardBox` so the
 * sections read as one site. `variant="page"` is the same box at the top of the plan page.
 */
export function InsuranceBox({
  plan,
  estimate,
  estimateLabel = "التكلفة التقديرية",
  badge,
  featured = false,
  reasons,
  reasonsTitle = "ليش هذي؟",
  money,
  peers,
  googleRating,
  isCompared,
  onCompareToggle,
  headingLevel = 3,
  testIdPrefix = "insurance-row",
  variant = "list",
  trackSource,
  estimateHref,
}: {
  plan: InsurancePlan;
  estimate: number | null;
  /** «التكلفة التقديرية» on the list (visitor's answers), «مثال على التكلفة» on the plan page. */
  estimateLabel?: string;
  /** «الأنسب لإجاباتك», «الأقل تحمّلاً في القائمة»… Falls back to the provider name. */
  badge?: string;
  featured?: boolean;
  /** Why this one, from the data only. */
  reasons?: InsuranceReason[];
  reasonsTitle?: string;
  /** The money line: label, small print, and the number. */
  money?: { label: string; sub?: string; value: string };
  /** Other plans on screen: tags lead with what sets this plan apart from them. */
  peers?: readonly InsurancePlan[];
  /** Optional and unused until a sourced rating exists. Renders nothing when absent. */
  googleRating?: InsuranceGoogleRating;
  isCompared?: boolean;
  onCompareToggle?: (id: number, checked: boolean) => void;
  headingLevel?: 2 | 3;
  testIdPrefix?: string;
  variant?: "list" | "page";
  trackSource?: PointsSource;
  /** Page variant: where «احسب لإجاباتك» goes (the type's list). */
  estimateHref?: string;
}) {
  const [open, setOpen] = useState(false);
  const onPage = variant === "page";
  const href = `/insurance/${plan.slug}`;
  const Heading = headingLevel === 2 ? "h2" : "h3";
  const panelId = `ib-panel-${testIdPrefix}-${plan.id}`;
  const titleId = `ib-title-${testIdPrefix}-${plan.id}`;
  const tags = useMemo(() => insuranceTags(plan, peers, featured ? 3 : 2), [plan, peers, featured]);
  const rating = googleRating && Number.isFinite(googleRating.value) && googleRating.value > 0 && googleRating.value <= 5 && googleRating.count > 0 ? googleRating : null;
  const visitTestId = onPage ? "link-visit-insurer" : `link-visit-insurance-${plan.id}`;
  const source: PointsSource = trackSource ?? (onPage ? "insurance_page" : "insurance_list");
  const applyClass = `ib-apply${featured ? "" : " ib-apply--line"}`;

  const brandInner = (
    <>
      <ProviderMark name={plan.providerNameAr} color={plan.brandColor} src={plan.logoUrl} size={featured ? 88 : 68} />
      <span className="ib-brand-txt">
        <Heading id={titleId} className="ib-name">{plan.providerNameAr}</Heading>
        <span className="ib-plan">{plan.nameAr}{plan.isShariaCompliant ? " · تكافلي" : ""}</span>
      </span>
    </>
  );

  return (
    <article
      data-testid={`${testIdPrefix}-${plan.id}`}
      className={`ib${featured ? " is-featured" : ""}${open ? " is-open" : ""}`}
      aria-labelledby={titleId}
    >
      <div className="ib-top">
        {badge
          ? <span className="ib-badge" data-testid={`text-insurance-badge-${plan.id}`}><Award size={14} aria-hidden />{badge}</span>
          : <span className="ib-badge ib-badge--plain">{plan.providerNameAr}</span>}
      </div>

      {onPage
        ? <div className="ib-brand">{brandInner}</div>
        : <Link href={href} className="ib-brand" aria-label={plan.nameAr} tabIndex={-1}>{brandInner}</Link>}

      {tags.length > 0 && (
        <ul className="ib-tags" aria-label="أبرز ما تغطيه" data-testid={`list-insurance-tags-${plan.id}`}>
          {tags.map((t) => (
            <li key={t.full} title={t.trimmed ? t.full : undefined}><Check size={13} aria-hidden />{t.text}</li>
          ))}
        </ul>
      )}

      {rating && (
        <p className="ib-rate" data-testid={`text-insurance-google-rating-${plan.id}`}>
          <Star size={15} aria-hidden className="ib-rate-star" />
          <b dir="ltr">{rating.value.toFixed(1)}</b>
          <small>تقييم Google · {formatNumber(rating.count)} مراجعة · {formatDate(rating.updatedAt)}</small>
        </p>
      )}

      <dl className="ib-facts">
        <div>
          <dt>{estimateLabel}</dt>
          <dd data-testid={`text-insurance-estimate-${plan.id}`}>
            {estimate == null ? UNPUBLISHED : formatSAR(estimate)}
            {estimate != null && <small>{premiumUnit(plan.type)} · تقديري حتى عرض السعر</small>}
          </dd>
        </div>
        <div><dt>تحمّلك عند المطالبة</dt><dd>{deductibleText(plan)}</dd></div>
        <div><dt>حد التغطية</dt><dd>{compactSAR(plan.coverageLimit)}</dd></div>
        {plan.exclusionsAr[0] && <div><dt>لا تغطي</dt><dd className="ib-dd-note">{plan.exclusionsAr[0]}</dd></div>}
      </dl>

      {reasons && reasons.length > 0 && (
        <div className="ib-why">
          <p className="ib-why-t">{reasonsTitle}</p>
          {reasons.map((r, i) => (
            <p key={i} className={`ib-why-r${r.tone === "note" ? " is-note" : ""}`}>
              {r.tone === "note" ? <Info size={15} aria-hidden /> : <Check size={15} aria-hidden />}
              <span>{r.text}</span>
            </p>
          ))}
        </div>
      )}

      {money && (
        <div className="ib-money">
          <span className="ib-money-l">{money.label}{money.sub && <small>{money.sub}</small>}</span>
          <span className="ib-money-n">{money.value}</span>
        </div>
      )}

      <InsurancePointsChip plan={plan} premium={estimate} className="ib-points" />

      <div className="ib-cta">
        {plan.website ? (
          <a
            href={plan.website}
            target="_blank"
            rel="noreferrer"
            className={applyClass}
            data-testid={visitTestId}
            onClick={() => trackProductVisit("insurance", plan, source)}
          >
            اطلب عرض السعر <ExternalLink size={17} aria-hidden />
          </a>
        ) : onPage ? (
          <p className="ib-nolink">رابط الشركة غير متاح عندنا الحين</p>
        ) : (
          <Link href={href} className={applyClass} data-testid={`link-insurance-details-${plan.id}`}>تفاصيل الخطة</Link>
        )}
        <p className="ib-note">
          {plan.website ? <>على موقع <bdi>{plan.providerNameAr}</bdi></> : null}
          {plan.website && !onPage ? " · " : null}
          {!onPage && <Link href={href} data-testid={plan.website ? `link-insurance-details-${plan.id}` : undefined}>وثيقة التغطية والشروط</Link>}
        </p>
        <div className="ib-row2">
          {onCompareToggle && (
            <label className={`ib-compare${isCompared ? " is-on" : ""}`}>
              <input type="checkbox" data-testid={`button-compare-insurance-${plan.id}`} checked={!!isCompared} onChange={(e) => onCompareToggle(plan.id, e.target.checked)} />
              {isCompared ? <><Check size={16} aria-hidden />مضافة للمقارنة</> : "أضف للمقارنة"}
            </label>
          )}
          {onPage ? (
            estimateHref && <Link href={estimateHref} className="ib-more" data-testid="link-insurance-estimate">احسب لإجاباتك</Link>
          ) : (
            <button type="button" className="ib-more" aria-expanded={open} aria-controls={panelId} onClick={() => setOpen((v) => !v)} data-testid={`button-insurance-more-${plan.id}`}>
              {open ? "أخفِ التفاصيل" : "التغطية والشروط"}
              <ChevronDown size={16} aria-hidden className="ib-chev" />
            </button>
          )}
        </div>
      </div>

      {open && !onPage && (
        <div className="ib-panel" id={panelId}>
          {plan.summaryAr && <p className="ib-summary">{plan.summaryAr}</p>}
          <InsuranceCoverLists plan={plan} />
          <Link href={href} className="ib-panel-link">صفحة الخطة كاملة ←</Link>
        </div>
      )}

      <div className="ib-trust"><TrustLine updatedAt={plan.updatedAt} source={plan.providerNameAr} sourceUrl={plan.website} /></div>
    </article>
  );
}

/**
 * «يغطي / لا يغطي» and «لها / عليها» as the same short lists everywhere (box panel, plan page).
 * Empty groups are left out; nothing is filled in.
 */
export function InsuranceCoverLists({ plan, headingLevel = 4, show = "all" }: { plan: InsurancePlan; headingLevel?: 3 | 4; show?: "all" | "cover" | "proscons" }) {
  const H = headingLevel === 3 ? "h3" : "h4";
  const groups = [
    { key: "cover", title: "يغطي", items: plan.coverageAr, tone: "yes" as const, part: "cover" },
    { key: "excl", title: "لا يغطي", items: plan.exclusionsAr, tone: "no" as const, part: "cover" },
    { key: "pros", title: "لها", items: plan.prosAr, tone: "yes" as const, part: "proscons" },
    { key: "cons", title: "عليها", items: plan.consAr, tone: "warn" as const, part: "proscons" },
  ].filter((g) => g.items.length > 0 && (show === "all" || g.part === show));
  if (!groups.length) return null;
  return (
    <div className="ib-lists">
      {groups.map((g) => (
        <section key={g.key} className={`ib-list is-${g.tone}`} aria-label={g.title}>
          <H>{g.title}</H>
          <ul>
            {g.items.map((item, i) => (
              <li key={`${i}-${item}`}>
                {g.tone === "yes" ? <Check size={15} aria-hidden /> : g.tone === "no" ? <X size={15} aria-hidden /> : <Minus size={15} aria-hidden />}
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

export function InsuranceBoxGrid({ children, testId, label }: { children: ReactNode; testId?: string; label: string }) {
  return (
    <ul className="ib-grid" data-testid={testId} aria-label={label}>
      {Children.map(children, (child) => (isValidElement(child) ? <li>{child}</li> : null))}
    </ul>
  );
}
