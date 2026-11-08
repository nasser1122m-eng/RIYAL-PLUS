import { useState, type ReactNode } from "react";
import { Link } from "wouter";
import { Award, Check, ChevronDown, ExternalLink, Info } from "lucide-react";
import type { LoanProduct } from "@workspace/api-client-react";
import { formatSAR } from "@/lib/format";
import { trackProductVisit, type PointsSource } from "@/lib/apply-link";
import { UNPUBLISHED, type LoanInputs, type LoanQuote } from "@/lib/finance-estimates";
import { TrustLine } from "./primitives";
import { ProviderMark, adminFeeRuleText, aprRangeText, compactSAR, orUnpublished, percent, sarWhole } from "./finance-ui";
import { LoanPointsChip } from "./points";
import "./loan-box.css";

/** One reason line in the «ليش هذي؟» block. `tone` picks the check or the note icon. */
export type LoanReason = { text: ReactNode; tone?: "good" | "note" };

/** The money line: label, small print, and the number. */
export type LoanMoney = { label: string; sub?: string; value: string };

/** «5 سنوات» / «سنتين و6 أشهر» / «18 شهراً» — the term in words a person says. */
export function termText(months: number): string {
  const years = Math.floor(months / 12);
  const rest = months % 12;
  const y = years === 0 ? "" : years === 1 ? "سنة" : years === 2 ? "سنتين" : years <= 10 ? `${years} سنوات` : `${years} سنة`;
  const m = rest === 0 ? "" : rest === 1 ? "شهر" : rest === 2 ? "شهرين" : rest <= 10 ? `${rest} أشهر` : `${rest} شهراً`;
  if (!y) return m || "0 أشهر";
  return m ? `${y} و${m}` : y;
}

/**
 * Finance product as a decision box (same family as `CardBox` and `InsuranceBox`): badge, logo tile with
 * the provider and product, the deciding facts for the person's amount and term, the «ليش هذي؟» reasons
 * (winner only), the money line, one big «اطلب التمويل» with «على موقع …» under it, then compare /
 * details. An ineligible product stays visible, says why, and is never pushed to apply.
 */
export function LoanBox({
  product,
  quote,
  inputs,
  logoUrl,
  badge,
  featured = false,
  reasons,
  money,
  isCompared,
  onCompareToggle,
  headingLevel = 3,
  testIdPrefix = "loan-row",
  source = "loans_list",
}: {
  product: LoanProduct;
  quote: LoanQuote;
  /** The amount and term the figures were computed for. */
  inputs: Pick<LoanInputs, "amount" | "termMonths">;
  /** Resolved artwork (bank directory or bundled institution logo); falls back to the product's own. */
  logoUrl?: string | null;
  /** «الأنسب لمدخلاتك», «الأقل نسبة سنوية»… Falls back to the provider name. */
  badge?: string;
  featured?: boolean;
  /** Winner only: why this one beats the others, from the data. */
  reasons?: LoanReason[];
  money?: LoanMoney;
  isCompared?: boolean;
  onCompareToggle?: (id: number, checked: boolean) => void;
  headingLevel?: 2 | 3;
  testIdPrefix?: string;
  source?: PointsSource;
}) {
  const [open, setOpen] = useState(false);
  const href = `/loans/${product.slug}`;
  const Heading = headingLevel === 2 ? "h2" : "h3";
  const panelId = `lb-panel-${product.id}`;
  const titleId = `lb-title-${product.id}`;
  const eligible = quote.eligible;
  const financeCost = quote.total == null ? null : Math.max(0, quote.total - inputs.amount);
  const tags = product.isShariaCompliant ? "متوافق مع الشريعة" : "";
  const logo = logoUrl ?? product.logoUrl;
  // First row when the product does not qualify (the person needs the «why» before the numbers), last row otherwise.
  const eligibilityRow = (
    <div>
      <dt>الأهلية</dt>
      <dd data-testid={`text-loan-eligibility-${product.id}`} className={eligible ? "lb-dd-ok" : "lb-dd-note"}>
        {eligible ? "مؤهل لمدخلاتك" : "غير مؤهل"}
        {!eligible && quote.reasons.length > 0 && <small>{quote.reasons.join(" · ")}</small>}
      </dd>
    </div>
  );

  return (
    <article
      data-testid={`${testIdPrefix}-${product.id}`}
      data-eligible={eligible ? "true" : "false"}
      className={`lb${featured ? " is-featured" : ""}${open ? " is-open" : ""}${eligible ? "" : " is-off"}`}
      aria-labelledby={titleId}
    >
      <div className="lb-top">
        {!eligible ? (
          <span className="lb-badge lb-badge--off"><Info size={14} aria-hidden />غير مؤهل لمدخلاتك</span>
        ) : badge ? (
          <span className="lb-badge" data-testid={`text-loan-badge-${product.id}`}><Award size={14} aria-hidden />{badge}</span>
        ) : (
          <span className="lb-badge lb-badge--plain">{product.providerNameAr}</span>
        )}
      </div>

      <Link href={href} className="lb-brand" aria-label={product.nameAr} tabIndex={-1}>
        <ProviderMark name={product.providerNameAr} color={product.brandColor} src={logo} size={featured ? 92 : 72} />
        <span className="lb-brand-txt">
          <Heading id={titleId} className="lb-name">{product.providerNameAr}</Heading>
          <span className="lb-plan">{product.nameAr}</span>
          {tags && <small className="lb-sub">{tags}</small>}
        </span>
      </Link>

      <dl className="lb-facts">
        {!eligible && eligibilityRow}
        <div>
          <dt>القسط الشهري</dt>
          <dd data-testid={`text-loan-monthly-${product.id}`}>
            {orUnpublished(quote.monthly)}
            {quote.monthly != null && <small>لمدة {termText(inputs.termMonths)}{quote.apr != null ? ` · بنسبة ${percent(quote.apr)}` : ""}</small>}
          </dd>
        </div>
        <div>
          <dt>الكلفة الإجمالية</dt>
          <dd>
            {orUnpublished(quote.total)}
            {financeCost != null && <small>منها {sarWhole(financeCost)} أرباح ورسوم فوق مبلغك</small>}
          </dd>
        </div>
        <div><dt>النسبة السنوية</dt><dd>{aprRangeText(product)}</dd></div>
        <div>
          <dt>الرسوم الإدارية</dt>
          <dd>
            {quote.adminFee == null ? UNPUBLISHED : quote.adminFee === 0 ? "بدون رسوم" : sarWhole(quote.adminFee)}
            {quote.adminFee != null && quote.adminFee > 0 && <small>{adminFeeRuleText(product)}</small>}
          </dd>
        </div>
        <div>
          <dt>الشروط</dt>
          <dd>
            {product.minSalary == null ? `راتب: ${UNPUBLISHED}` : `راتب من ${formatSAR(product.minSalary)}`}
            <small>
              {product.salaryTransferRequired ? "تحويل الراتب مطلوب" : "بدون تحويل راتب"}
              {product.maxTermMonths != null ? ` · مدة حتى ${termText(product.maxTermMonths)}` : ""}
              {product.maxAmount != null ? ` · مبلغ حتى ${compactSAR(product.maxAmount)}` : ""}
            </small>
          </dd>
        </div>
        {eligible && eligibilityRow}
      </dl>

      {reasons && reasons.length > 0 && (
        <div className="lb-why">
          <p className="lb-why-t">ليش هذي؟</p>
          {reasons.map((r, i) => (
            <p key={i} className={`lb-why-r${r.tone === "note" ? " is-note" : ""}`}>
              {r.tone === "note" ? <Info size={15} aria-hidden /> : <Check size={15} aria-hidden />}
              <span>{r.text}</span>
            </p>
          ))}
        </div>
      )}

      {money && (
        <div className="lb-money">
          <span className="lb-money-l">{money.label}{money.sub && <small>{money.sub}</small>}</span>
          <span className="lb-money-n">{money.value}</span>
        </div>
      )}

      <LoanPointsChip product={product} amount={inputs.amount} className="lb-points" />

      <div className="lb-cta">
        {product.website && eligible ? (
          <a
            href={product.website}
            target="_blank"
            rel="noreferrer"
            className={`lb-apply${featured ? "" : " lb-apply--line"}`}
            data-testid={`link-visit-loan-${product.id}`}
            onClick={() => trackProductVisit("loan", product, source)}
          >
            اطلب التمويل <ExternalLink size={17} aria-hidden />
          </a>
        ) : (
          <Link href={href} className="lb-apply lb-apply--line" data-testid={`link-loan-details-${product.id}`}>تفاصيل التمويل</Link>
        )}
        <p className="lb-note">
          {product.website && eligible ? (
            <>على موقع <bdi>{product.providerNameAr}</bdi> · <Link href={href} data-testid={`link-loan-details-${product.id}`}>الشروط كاملة</Link></>
          ) : product.website ? (
            <>غير مؤهل حسب مدخلاتك · <a href={product.website} target="_blank" rel="noreferrer" data-testid={`link-visit-loan-${product.id}`} onClick={() => trackProductVisit("loan", product, source)}>موقع {product.providerNameAr}</a></>
          ) : (
            <>رابط الجهة غير متاح · الشروط كاملة في صفحة المنتج</>
          )}
        </p>
        <div className="lb-row2">
          {onCompareToggle && (
            <label className={`lb-compare${isCompared ? " is-on" : ""}`}>
              <input type="checkbox" data-testid={`button-compare-loan-${product.id}`} checked={!!isCompared} onChange={(e) => onCompareToggle(product.id, e.target.checked)} />
              {isCompared ? "مضاف للمقارنة" : "أضف للمقارنة"}
            </label>
          )}
          <button type="button" className="lb-more" aria-expanded={open} aria-controls={panelId} onClick={() => setOpen((v) => !v)} data-testid={`button-loan-more-${product.id}`}>
            {open ? "أخفِ التفاصيل" : "كل التفاصيل والشروط"}
            <ChevronDown size={16} aria-hidden className="lb-chev" />
          </button>
        </div>
      </div>

      {open && (
        <div className="lb-panel" id={panelId}>
          {product.summaryAr && <p className="lb-summary">{product.summaryAr}</p>}
          <dl className="lb-panel-facts">
            <div><dt>المبلغ</dt><dd>{product.maxAmount == null ? UNPUBLISHED : `${product.minAmount != null ? `من ${compactSAR(product.minAmount)} ` : ""}حتى ${compactSAR(product.maxAmount)}`}</dd></div>
            <div><dt>مدة السداد</dt><dd>{product.maxTermMonths == null ? UNPUBLISHED : `${product.minTermMonths ?? 1}–${product.maxTermMonths} شهراً`}</dd></div>
            <div><dt>أقصى استقطاع من الراتب</dt><dd>{product.maxDsrPercent == null ? UNPUBLISHED : percent(product.maxDsrPercent)}</dd></div>
            <div><dt>متوافق مع الشريعة</dt><dd>{product.isShariaCompliant == null ? UNPUBLISHED : product.isShariaCompliant ? "نعم" : "لا"}</dd></div>
          </dl>
          {product.featuresAr.length > 0 && <div><h4>يميّزه</h4><ul>{product.featuresAr.map((c) => <li key={c}>{c}</li>)}</ul></div>}
          {(product.prosAr.length > 0 || product.consAr.length > 0) && (
            <div className="lb-pc">
              {product.prosAr.length > 0 && <div><h4>له</h4><ul>{product.prosAr.map((c) => <li key={c}>{c}</li>)}</ul></div>}
              {product.consAr.length > 0 && <div><h4>عليه</h4><ul>{product.consAr.map((c) => <li key={c}>{c}</li>)}</ul></div>}
            </div>
          )}
          <Link href={href} className="lb-panel-link">صفحة المنتج كاملة ←</Link>
        </div>
      )}

      <div className="lb-trust"><TrustLine updatedAt={product.updatedAt} source={product.providerNameAr} sourceUrl={product.website} /></div>
    </article>
  );
}

export function LoanBoxGrid({ children, testId, label }: { children: ReactNode; testId?: string; label: string }) {
  return <div className="lb-grid" data-testid={testId} role="list" aria-label={label}>{children}</div>;
}
