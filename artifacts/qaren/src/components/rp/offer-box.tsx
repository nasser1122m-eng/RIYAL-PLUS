import { useId, useState, type CSSProperties, type ReactNode } from "react";
import { Link } from "wouter";
import { Award, Check, ChevronDown, Clock, Copy, CreditCard as CardIcon, ExternalLink, Tag } from "lucide-react";
import type { Offer } from "@workspace/api-client-react";
import { formatCountAr, formatDate, formatPercent, formatSAR } from "@/lib/format";
import { OFFER_CATEGORY_LABELS } from "@/lib/labels";
import { getBrandLogo } from "@/lib/brand-assets";
import { trackEvent } from "@/lib/analytics";
import { copyText } from "@/lib/clipboard";
import { useToast } from "@/hooks/use-toast";
import { FavoriteButton } from "@/components/shared/favorite-button";
import { TrustLine } from "./primitives";
import "./offer-box.css";

const NA = "غير معلن";

/* ------------------------------------------------------------------ */
/* Pure helpers (exported so the pages can order and label consistently) */
/* ------------------------------------------------------------------ */

/** Short urgency label for the top badge: «ينتهي اليوم», «ينتهي غداً», «باقي يومين», «باقي 5 أيام». Null past a week or open-ended. */
export function offerUrgency(offer: Pick<Offer, "daysLeft">): string | null {
  const d = offer.daysLeft;
  if (d == null || d < 0 || d > 7) return null;
  if (d === 0) return "ينتهي اليوم";
  if (d === 1) return "ينتهي غداً";
  if (d === 2) return "باقي يومين";
  return `باقي ${d} أيام`;
}

/** True when the offer ends within a week (server-computed Riyadh days). */
export function isEndingSoon(offer: Pick<Offer, "daysLeft">): boolean {
  return offer.daysLeft != null && offer.daysLeft >= 0 && offer.daysLeft <= 7;
}

/** The one big figure on the brand tile: «25%» (percent or cashback) or the published wording («كاش باك 50 ريال»). */
export function offerHeadline(offer: Pick<Offer, "discountType" | "discountPercent" | "cashbackPercent" | "discountValueAr" | "titleAr">): { big: string; dir: "ltr" | "rtl"; small?: string } {
  if (offer.discountPercent != null) return { big: formatPercent(offer.discountPercent), dir: "ltr", small: offer.discountType === "cashback" ? "كاش باك" : "خصم" };
  if (offer.cashbackPercent != null) return { big: formatPercent(offer.cashbackPercent), dir: "ltr", small: "كاش باك" };
  return { big: offer.discountValueAr || offer.titleAr, dir: "rtl" };
}

/** Light brand colours (Amazon orange, white-ish tiles) need dark ink on the tile. */
export function brandIsLight(hex: string | null | undefined): boolean {
  if (!hex) return false;
  const m = hex.trim().replace(/^#/, "");
  const full = m.length === 3 ? m.split("").map((c) => c + c).join("") : m;
  if (!/^[0-9a-f]{6}$/i.test(full)) return false;
  const channel = (i: number) => {
    const v = parseInt(full.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  const luminance = 0.2126 * channel(0) + 0.7152 * channel(2) + 0.0722 * channel(4);
  // Break-even where white text and our dark ink give equal WCAG contrast (~0.24): above it, dark ink wins.
  return luminance > 0.24;
}

/** «بطاقة واحدة» / «بطاقتين» / «3 بطاقات» / «11 بطاقة». */
export function eligibleCardsCount(n: number): string {
  return formatCountAr(n, ["بطاقة واحدة", "بطاقتين", "بطاقات", "بطاقة"]);
}

/** The mint money line: what the offer is worth, or the figure that gates it. Never invents a saving; null when it would only repeat the tile. */
export function offerMoney(offer: Offer): { label: string; sub?: string; value: string } | null {
  if (offer.maxDiscount != null) {
    return { label: "أقصى توفير بالعرض", sub: offer.minSpend != null ? `بشرط إنفاق ${formatSAR(offer.minSpend)} فأكثر` : "حسب شروط العرض", value: formatSAR(offer.maxDiscount) };
  }
  if (offer.minSpend != null) {
    return { label: "يبدأ من إنفاق", sub: "بدون سقف معلن للخصم", value: formatSAR(offer.minSpend) };
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Brand tile                                                          */
/* ------------------------------------------------------------------ */

/** The merchant's colour as the tile, its logo in a white pill, the discount as the one big line. */
export function OfferBrandTile({ offer, href, size = "md", urgency: showUrgency = true }: { offer: Offer; href?: string; size?: "md" | "lg"; /** Off when the box already carries the urgency in its top badge. */ urgency?: boolean }) {
  const company = offer.company;
  const logo = company.logoUrl || getBrandLogo(company.nameAr);
  const [failed, setFailed] = useState(false);
  const headline = offerHeadline(offer);
  const urgency = showUrgency ? offerUrgency(offer) : null;
  const light = brandIsLight(company.brandColor);
  const style = { ["--ob-brand" as string]: company.brandColor || "#0b3b2d" } as CSSProperties;
  const body = (
    <>
      <span className="ob-tile-top">
        <span className="ob-logo">
          {logo && !failed ? <img src={logo} alt={`شعار ${company.nameAr}`} onError={() => setFailed(true)} /> : <span className="ob-logo-name">{company.nameAr}</span>}
        </span>
        {urgency && <em className="ob-urgency">{urgency}</em>}
      </span>
      <span className="ob-big">
        <strong dir={headline.dir} className={headline.dir === "rtl" ? "is-words" : undefined}>{headline.big}</strong>
        {headline.small && <small>{headline.small}</small>}
      </span>
    </>
  );
  const cls = `ob-tile ob-tile--${size}${light ? " is-light" : ""}`;
  return href
    ? <Link href={href} className={cls} style={style} aria-label={`${offer.titleAr} — ${company.nameAr}`} tabIndex={-1}>{body}</Link>
    : <div className={cls} style={style}>{body}</div>;
}

/* ------------------------------------------------------------------ */
/* The box                                                             */
/* ------------------------------------------------------------------ */

/**
 * Offer as a product box (same family as `CardBox` / `InsuranceBox`): badge row, brand tile with the
 * discount big, the deciding facts (which card, minimum, cap, when it ends), the mint money line, one
 * big action with «على موقع …» under it, then code / details. The detail page uses `detail` to drop
 * the duplicated name and open the terms inline.
 */
export function OfferBox({
  offer,
  badge,
  badgeTone = "pick",
  featured = false,
  headingLevel = 3,
  detail = false,
  source = "offers_list",
  testIdPrefix = "offer-row",
}: {
  offer: Offer;
  /** «يناسب بطاقتك», «أعلى نسبة خصم معلنة هنا»… Falls back to urgency, then the category. */
  badge?: string;
  badgeTone?: "pick" | "mine";
  featured?: boolean;
  headingLevel?: 2 | 3;
  /** Detail page: the band already carries the title; show the code and the terms inline instead. */
  detail?: boolean;
  /** Where the outbound click started, for analytics. */
  source?: "offers_list" | "offer_page" | "company_page";
  testIdPrefix?: string;
}) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const { toast } = useToast();
  const uid = useId().replace(/:/g, "");
  const panelId = `ob-panel-${offer.id}${uid}`;
  const titleId = `ob-title-${offer.id}${uid}`;
  const href = `/offers/${offer.id}`;
  const company = offer.company;
  const Heading = headingLevel === 2 ? "h2" : "h3";
  const urgency = offerUrgency(offer);
  const money = offerMoney(offer);
  const site = company.website || null;
  const cardCount = offer.eligibleCards.length;

  const copyCode = async () => {
    if (!offer.promoCode) return;
    const ok = await copyText(offer.promoCode);
    setCopied(ok);
    toast({ description: ok ? "تم نسخ كود الخصم" : "ما قدرنا ننسخ الكود؛ انسخه يدوياً" });
    trackEvent("offer_code_copied", { category: offer.category });
    window.setTimeout(() => setCopied(false), 2000);
  };
  const trackOutbound = () => trackEvent("outbound_partner_click", { entity: "offer", destination: "company", source });

  return (
    <article
      data-testid={`${testIdPrefix}-${offer.id}`}
      className={`ob${featured ? " is-featured" : ""}${open ? " is-open" : ""}${detail ? " is-detail" : ""}`}
      aria-labelledby={detail ? undefined : titleId}
    >
      <div className="ob-top">
        {badge
          ? <span className={`ob-badge${badgeTone === "mine" ? " ob-badge--mine" : ""}`} data-testid={`text-offer-badge-${offer.id}`}>{badgeTone === "mine" ? <CardIcon size={14} aria-hidden /> : <Award size={14} aria-hidden />}{badge}</span>
          : urgency
            ? <span className="ob-badge ob-badge--urgent"><Clock size={14} aria-hidden />{urgency}</span>
            : <span className="ob-badge ob-badge--plain"><Tag size={14} aria-hidden />{OFFER_CATEGORY_LABELS[offer.category]}</span>}
        <FavoriteButton entityType="offer" entityId={offer.id} className="ob-fav" />
      </div>

      <OfferBrandTile offer={offer} href={detail ? undefined : href} size={detail || featured ? "lg" : "md"} urgency={!!badge} />

      <div className="ob-id">
        {detail
          ? <p className="ob-company"><Link href={`/companies/${company.slug}`}>{company.nameAr}</Link> · {OFFER_CATEGORY_LABELS[offer.category]}</p>
          : <>
              <Heading id={titleId} className="ob-name"><Link href={href} data-testid={`link-offer-${offer.id}`}>{offer.titleAr}</Link></Heading>
              <p className="ob-company">{company.nameAr} · {OFFER_CATEGORY_LABELS[offer.category]}</p>
            </>}
      </div>

      <dl className="ob-facts">
        <div className="ob-fact--needs"><dt>تحتاج</dt><dd>{offer.eligibilityAr || NA}{cardCount > 0 && <small>{eligibleCardsCount(cardCount)} بالاسم</small>}</dd></div>
        <div><dt>الحد الأدنى للإنفاق</dt><dd>{offer.minSpend != null ? formatSAR(offer.minSpend) : NA}</dd></div>
        <div><dt>سقف الخصم</dt><dd>{offer.maxDiscount != null ? formatSAR(offer.maxDiscount) : NA}</dd></div>
        <div><dt>ينتهي</dt><dd className={urgency ? "ob-dd-urgent" : undefined}>{offer.expiresAt ? formatDate(offer.expiresAt) : "مفتوح"}{urgency && badge && <small>{urgency}</small>}</dd></div>
      </dl>

      {money && (
        <div className="ob-money">
          <span className="ob-money-l">{money.label}{money.sub && <small>{money.sub}</small>}</span>
          <span className="ob-money-n">{money.value}</span>
        </div>
      )}

      <div className="ob-cta">
        {site ? (
          <a
            href={site}
            target="_blank"
            rel="noreferrer"
            className="ob-apply"
            data-testid={detail ? "link-offer-company" : `link-offer-site-${offer.id}`}
            onClick={trackOutbound}
          >
            استفد من العرض <ExternalLink size={17} aria-hidden />
          </a>
        ) : detail ? (
          <p className="ob-apply is-off" data-testid="text-offer-link-blocked">رابط {company.nameAr} غير متاح</p>
        ) : (
          <Link href={href} className="ob-apply ob-apply--line" data-testid={`link-offer-details-${offer.id}`}>تفاصيل العرض</Link>
        )}
        <p className="ob-note">
          {site ? <>على موقع <bdi>{company.nameAr}</bdi> · </> : null}
          {detail
            ? "تحقق من الشروط قبل الدفع"
            : site
              ? <Link href={href} data-testid={`link-offer-details-${offer.id}`}>صفحة العرض</Link>
              : "ما عندنا رابط مباشر للعرض؛ الشروط على صفحته."}
        </p>
        <div className="ob-row2">
          {offer.promoCode ? (
            <button type="button" className={`ob-code${copied ? " is-done" : ""}`} onClick={copyCode} data-testid={detail ? "button-copy-promo" : `button-copy-promo-${offer.id}`} aria-label={`انسخ كود الخصم ${offer.promoCode}`}>
              {copied ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />}
              <code dir="ltr">{offer.promoCode}</code>
            </button>
          ) : (
            detail ? (
              <a href="#eligible-cards" className="ob-code">
                <CardIcon size={16} aria-hidden />
                {cardCount > 0 ? `البطاقات المؤهلة (${cardCount})` : "من يستفيد؟"}
              </a>
            ) : (
              <Link href={`${href}#eligible-cards`} className="ob-code">
                <CardIcon size={16} aria-hidden />
                {cardCount > 0 ? `البطاقات المؤهلة (${cardCount})` : "من يستفيد؟"}
              </Link>
            )
          )}
          {detail ? (
            <a href="#terms" className="ob-more">الشروط كاملة</a>
          ) : (
            <button
              type="button"
              className="ob-more"
              aria-expanded={open}
              aria-controls={panelId}
              onClick={() => setOpen((v) => !v)}
              data-testid={`button-offer-more-${offer.id}`}
            >
              {open ? "أخفِ الشروط" : "كل الشروط"}
              <ChevronDown size={16} aria-hidden className="ob-chev" />
            </button>
          )}
        </div>
      </div>

      {open && !detail && (
        <div className="ob-panel" id={panelId}>
          {offer.descriptionAr && <p className="ob-panel-lead">{offer.descriptionAr}</p>}
          <div><h4>الشروط</h4><p>{offer.termsAr || "الشروط غير معلنة؛ تحقق لدى الجهة المصدرة."}</p></div>
          <div><h4>الأهلية</h4><p>{offer.eligibilityAr || NA}{offer.bankNameAr && !cardCount ? ` — أي بطاقة من ${offer.bankNameAr}.` : ""}</p></div>
          <dl className="ob-panel-facts">
            {offer.startsAt && <div><dt>يبدأ</dt><dd>{formatDate(offer.startsAt)}</dd></div>}
            <div><dt>ينتهي</dt><dd>{offer.expiresAt ? formatDate(offer.expiresAt) : "بدون تاريخ معلن"}</dd></div>
            {offer.maxUses != null && <div><dt>مرات الاستخدام</dt><dd>{offer.maxUses} لكل عميل</dd></div>}
            {offer.regionsAr && <div><dt>المناطق</dt><dd>{offer.regionsAr}</dd></div>}
          </dl>
        </div>
      )}

      <div className="ob-trust"><TrustLine updatedAt={offer.updatedAt} source={offer.source} sourceUrl={offer.sourceUrl || company.website} /></div>
    </article>
  );
}

/** Responsive grid: one column on phones, two on tablets, three on wide screens. */
export function OfferBoxGrid({ children, testId, label }: { children: ReactNode; testId?: string; label: string }) {
  return <div className="ob-grid" data-testid={testId} role="list" aria-label={label}>{children}</div>;
}

/** Section head inside an offers list: short Saudi headline, count, optional one-line note. */
export function OfferSection({ id, title, count, note, children, testId }: { id?: string; title: string; count?: number; note?: ReactNode; children: ReactNode; testId?: string }) {
  return (
    <section id={id} className="ob-sec scroll-mt-24" data-testid={testId}>
      <div className="ob-sec-head">
        <h2>{title}{count != null && <small>({count})</small>}</h2>
        {note && <p>{note}</p>}
      </div>
      {children}
    </section>
  );
}
