import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { brandInitial } from "@/lib/brand-initial";
import { motion, useReducedMotion } from "framer-motion";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import {
  BadgeCheck,
  Check,
  ChevronLeft,
  Clock,
  HelpCircle,
  Info,
  Minus,
} from "lucide-react";
import { Link } from "wouter";
import type {
  CardNetwork,
  CardTier,
} from "@workspace/api-client-react";
import { formatDate } from "@/lib/format";
import { getCardImage } from "@/lib/card-assets";
import { getBrandLogo } from "@/lib/brand-assets";
import { motionTiming } from "@/lib/motion";
import { CARD_NETWORK_LABELS, CARD_TIER_LABELS } from "@/lib/labels";
import "./card-art.css";

/* ------------------------------------------------------------------ */
/* Card render                                                         */
/* ------------------------------------------------------------------ */

/**
 * Card art. A saved catalogue photo always wins. Without one, a neutral
 * card-shaped face (owner-approved 2026-10-20): our dark surface tinted with the
 * bank's saved brand colour, the bank's logo (or short name until a logo is
 * uploaded), the card name and network. It never reproduces a bank's real card
 * design and says so to assistive tech and, at the large size, on the face.
 */
export function CardRender({
  color,
  bankName,
  cardName,
  imageUrl,
  network,
  tier,
  bank,
  size = "md",
  className = "",
}: {
  color: string;
  bankName: string;
  cardName: string;
  imageUrl?: string | null;
  network: CardNetwork | null;
  tier: CardTier | null;
  /** Saved bank identity for the illustrative face (brand colour, logo, short name). */
  bank?: { brandColor?: string | null; logoUrl?: string | null; shortNameAr?: string | null };
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const image = getCardImage(cardName, imageUrl);
  const [failedImage, setFailedImage] = useState<string>();
  const [loadedImage, setLoadedImage] = useState<string>();
  const reduceMotion = useReducedMotion();
  const face = (placeholder: boolean) => (
    <IllustrativeCardFace
      color={color}
      bankName={bankName}
      cardName={cardName}
      network={network}
      tier={tier}
      bank={bank}
      size={size}
      placeholder={placeholder}
      className={placeholder ? "" : className}
    />
  );
  if (!image || failedImage === image) return face(false);
  const loaded = loadedImage === image;
  return (
    <div className={`relative w-full aspect-[1.586] overflow-hidden ${className}`}>
      {/* While the photo downloads, the drawn face holds its place instead of an empty box. */}
      {!loaded && face(true)}
      <motion.img
        src={image}
        alt={`بطاقة ${cardName} — ${bankName}`}
        // A picture already in the browser cache can finish before React listens, so onLoad never
        // fires and the card stayed invisible. Check on mount too.
        ref={(el: HTMLImageElement | null) => {
          if (!el || !el.complete) return;
          if (el.naturalWidth > 0) { if (loadedImage !== image) setLoadedImage(image); }
          else if (failedImage !== image) setFailedImage(image);
        }}
        onLoad={() => setLoadedImage(image)}
        onError={() => setFailedImage(image)}
        className={`rp-public-card-face relative block h-full w-full object-contain transition-opacity duration-300 ${loaded ? "opacity-100" : "opacity-0"}`}
        whileHover={reduceMotion ? undefined : { scale: 1.018 }}
        transition={{ duration: motionTiming.base }}
      />
    </div>
  );
}

function IllustrativeCardFace({
  color,
  bankName,
  cardName,
  network,
  tier,
  bank,
  size,
  placeholder,
  className,
}: {
  color: string;
  bankName: string;
  cardName: string;
  network: CardNetwork | null;
  tier: CardTier | null;
  bank?: { brandColor?: string | null; logoUrl?: string | null; shortNameAr?: string | null };
  size: "sm" | "md" | "lg";
  /** Shown under a loading photo: hidden from assistive tech, no "illustrative" tag. */
  placeholder: boolean;
  className: string;
}) {
    const networkLabel = network ? CARD_NETWORK_LABELS[network] : null;
    const tierLabel = tier ? CARD_TIER_LABELS[tier] : null;
    return (
      <div
        role={placeholder ? undefined : "img"}
        aria-hidden={placeholder || undefined}
        aria-label={placeholder ? undefined : `${cardName} من ${bankName}${networkLabel ? ` — ${networkLabel}` : ""}. تصميم توضيحي وليس صورة البطاقة الرسمية.`}
        title={placeholder ? undefined : "تصميم توضيحي — ليست صورة البطاقة الرسمية"}
        data-art={placeholder ? "placeholder" : "illustrative"}
        className={`rp-art rp-art--${size} rp-art--plain ${placeholder ? "rp-art--placeholder" : "rp-public-card-face"} ${className}`}
        style={{ ["--rp-art-bank" as string]: bank?.brandColor || color } as CSSProperties}
      >
        <div className="rp-art-face">
          <svg className="rp-art-lines" viewBox="0 0 320 202" aria-hidden preserveAspectRatio="none">
            <circle cx="0" cy="202" r="120" />
            <circle cx="0" cy="202" r="160" />
            <circle cx="0" cy="202" r="200" />
          </svg>
          <div className="rp-art-top">
            {bank?.logoUrl ? (
              <span className="rp-art-logo"><img src={bank.logoUrl} alt="" /></span>
            ) : (
              <span className="rp-art-bank">{bank?.shortNameAr || bankName}</span>
            )}
            {size === "lg" && <span className="rp-art-tag">تصميم توضيحي</span>}
          </div>
          <svg className="rp-art-chip" viewBox="0 0 40 30" aria-hidden>
            <rect x="0.5" y="0.5" width="39" height="29" rx="5" />
            <path d="M0 10h12M0 20h12M28 10h12M28 20h12M12 0v30M28 0v30M12 15h16" />
          </svg>
          <div className="rp-art-bottom">
            <span className="rp-art-name">
              {size !== "sm" && <b>{cardName.replace(/^بطاقة\s+/, "")}</b>}
              {size === "lg" && tierLabel && <small>{tierLabel}</small>}
            </span>
            {networkLabel && <span className="rp-art-network" dir="ltr">{networkLabel}</span>}
          </div>
        </div>
      </div>
    );
}

/* ------------------------------------------------------------------ */
/* Labels & chips                                                      */
/* ------------------------------------------------------------------ */

export function PickLabel({
  reason,
  variant = "pick",
}: {
  reason?: string;
  variant?: "pick" | "editor";
}) {
  return (
    <span className="inline-flex items-center gap-1 rounded-[6px] bg-[var(--rp-green-100)] px-2 py-1 text-[13px] font-semibold text-[var(--rp-green-700)]">
      <BadgeCheck className="h-4 w-4" aria-hidden />
      {variant === "editor" ? "اختيار المحرر" : reason}
    </span>
  );
}

export type ChipTone = "neutral" | "green" | "amber" | "red";

export function StatusChip({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: ChipTone;
}) {
  const tones: Record<ChipTone, string> = {
    neutral: "bg-[var(--rp-surface-2)] text-[var(--rp-ink-700)]",
    green: "bg-[var(--rp-green-50)] text-[var(--rp-green-700)]",
    amber: "bg-[var(--rp-amber-50)] text-[var(--rp-amber-700)]",
    red: "bg-[#FDECEA] text-[var(--rp-red-600)]",
  };
  return (
    <span
      className={`inline-flex items-center rounded-[6px] px-2 py-0.5 text-[13px] font-semibold ${tones[tone]}`}
    >
      {children}
    </span>
  );
}

/** Official brand artwork; without artwork, the brand's first letter in its colour (same rule as every logo tile). */
export function BrandMark({
  name,
  color,
  size = 64,
  src,
}: {
  name: string;
  color: string;
  size?: number;
  src?: string | null;
}) {
  const logo = src || getBrandLogo(name);
  const [failedLogo, setFailedLogo] = useState<string>();
  return (
    <div
      className="flex shrink-0 items-center justify-center rounded-md border bg-white font-bold"
      style={{
        width: size,
        height: size,
        borderColor: "var(--rp-line)",
        color,
        fontSize: Math.round(size * 0.38),
      }}
    >
      {logo && failedLogo !== logo ? (
        <img
          src={logo}
          alt={`شعار ${name}`}
          onError={() => setFailedLogo(logo)}
          className="h-full w-full object-contain p-2"
        />
      ) : (
        <span aria-label={name}>{brandInitial(name)}</span>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Facts                                                               */
/* ------------------------------------------------------------------ */

export type Fact = { label: string; value: ReactNode; sub?: string };

/** Three (or so) headline figures without the ledger grid: label over a big number. */
export function KeyFacts({ facts, className = "" }: { facts: Fact[]; className?: string }) {
  return (
    <dl className={`rp-keyfacts grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3 ${className}`}>
      {facts.map((f, i) => {
        const long = typeof f.value === "string" && f.value.length > 14;
        return (
          <div key={f.label} className={`min-w-0 ${i === 2 && facts.length === 3 ? "col-span-2 border-t border-[var(--rp-line)] pt-3 sm:col-span-1 sm:border-0 sm:pt-0" : ""}`}>
            <dt className="text-[13px] font-semibold text-[var(--rp-ink-500)]">{f.label}</dt>
            <dd className={`mt-0.5 font-bold tabular-nums text-[var(--rp-ink-900)] ${long ? "text-[15px] leading-6" : "text-[20px] leading-tight"}`}>
              {f.value}
            </dd>
            {f.sub && <dd className="text-[13px] text-[var(--rp-ink-500)]">{f.sub}</dd>}
          </div>
        );
      })}
    </dl>
  );
}

export function FactGrid({
  facts,
  columns = 4,
}: {
  facts: Fact[];
  columns?: number;
}) {
  return (
    <div
      className="grid grid-cols-2 border-y border-[var(--rp-line)] md:[grid-template-columns:repeat(var(--cols),minmax(0,1fr))]"
      style={{ "--cols": columns } as CSSProperties}
    >
      {facts.map((f, i) => (
        <div
          key={f.label}
          className={[
            "min-w-0 border-[var(--rp-line)] p-3 md:p-4",
            i % 2 === 1 ? "border-s" : "",
            i >= 2 ? "border-t" : "",
            i % columns === 0 ? "md:border-s-0" : "md:border-s",
            i >= columns ? "md:border-t" : "md:border-t-0",
          ].join(" ")}
        >
          <p className="text-[13px] font-medium text-[var(--rp-ink-500)]">
            {f.label}
          </p>
          <p
            className={`mt-1 font-bold tabular-nums ${typeof f.value === "string" && f.value.length > 18 ? "text-[15px] leading-6" : "text-[17px]"}`}
          >
            {f.value}
          </p>
          {f.sub && (
            <p className="text-[13px] text-[var(--rp-ink-500)]">{f.sub}</p>
          )}
        </div>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Accordion row                                                       */
/* ------------------------------------------------------------------ */

export function AccordionRow({
  value,
  title,
  icon: Icon,
  children,
  defaultOpen = false,
}: {
  value: string;
  title: string;
  icon?: typeof Info;
  children: ReactNode;
  defaultOpen?: boolean;
}) {
  return (
    <Accordion
      type="single"
      collapsible
      defaultValue={defaultOpen ? value : undefined}
    >
      <AccordionItem value={value} className="border-b border-[var(--rp-line)]">
        <AccordionTrigger className="py-4 text-[17px] font-semibold hover:no-underline">
          <span className="flex items-center gap-2 text-start">
            {Icon && (
              <Icon
                className="h-5 w-5 shrink-0 text-[var(--rp-green-700)]"
                aria-hidden
              />
            )}
            {title}
          </span>
        </AccordionTrigger>
        <AccordionContent
          className={`pb-5 text-[15px] leading-7 text-[var(--rp-ink-700)] ${Icon ? "ps-7" : ""}`}
        >
          {children}
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  );
}

/* ------------------------------------------------------------------ */
/* Trust                                                               */
/* ------------------------------------------------------------------ */

export function TrustLine({
  updatedAt,
  label,
}: {
  updatedAt: string;
  /** Names the record when several update lines are listed together (compare pages). */
  label?: string;
  source?: string | null;
  sourceUrl?: string | null;
  tone?: "default" | "onDark";
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-[var(--rp-ink-500)]">
      {label && <span className="font-semibold text-[var(--rp-ink-700)]">{label}</span>}
      <span className="flex items-center gap-1">
        <Clock className="h-3.5 w-3.5" aria-hidden />
        {`آخر تحديث: ${formatDate(updatedAt)}`}
      </span>
    </div>
  );
}

/** Standard comparison-data disclaimer shown above card/offer listings. */
export function ComparisonDisclaimer() {
  return (
    <p className="mb-5 flex items-start gap-2 text-[13px] leading-6 text-[var(--rp-ink-500)]">
      <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      <span>
        المعلومات للمقارنة فقط وليست توصية ائتمانية أو ضمان قبول. قد تتغير
        الرسوم والمزايا؛ تحقق من شروط البنك قبل التقديم.
      </span>
    </p>
  );
}

export function NoticeBox({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: "neutral" | "error";
}) {
  return (
    <div
      role={tone === "error" ? "alert" : undefined}
      className={`flex items-start gap-2 border px-4 py-3 text-sm leading-6 text-[var(--rp-ink-700)] ${tone === "error" ? "border-[#F1C2BD] bg-[#FDECEA]" : "border-[var(--rp-line)] bg-[var(--rp-surface-2)]"}`}
    >
      <Info
        className={`mt-1 h-4 w-4 shrink-0 ${tone === "error" ? "text-[var(--rp-red-600)]" : "text-[var(--rp-ink-500)]"}`}
        aria-hidden
      />
      <div>{children}</div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Headings, empty state, article                                      */
/* ------------------------------------------------------------------ */

export function SectionHeading({
  title,
  description,
  href,
  linkLabel = "عرض الكل",
  rule = false,
  as: Tag = "h2",
  id,
}: {
  title: string;
  description?: string;
  href?: string;
  linkLabel?: string;
  rule?: boolean;
  as?: "h1" | "h2" | "h3";
  id?: string;
}) {
  return (
    <div
      id={id}
      className={`rp-section-heading scroll-mt-24 ${rule ? "border-b-[3px] border-[var(--rp-green-700)] pb-2" : ""}`}
    >
      <div className="flex items-end justify-between gap-4">
        <div>
          <Tag className="rp-section-title text-[22px] font-bold md:text-[24px]">{title}</Tag>
          {description && (
            <p className="rp-section-desc mt-1 text-[15px] text-[var(--rp-ink-500)]">
              {description}
            </p>
          )}
        </div>
        {href && (
          <Link href={href} className="rp-chip inline-flex shrink-0 items-center gap-1 text-[15px] font-semibold no-underline">
            {linkLabel} <ChevronLeft className="h-4 w-4" aria-hidden />
          </Link>
        )}
      </div>
    </div>
  );
}

/** Public-only natural-colour illustrations for empty states (DESIGN §8.6); admin never passes `art`. */
const EMPTY_ART = { saved: "empty-saved", search: "empty-search" } as const;

export function EmptyState({
  title,
  text,
  action,
  art,
}: {
  title: string;
  text: string;
  action?: ReactNode;
  /** Opt-in illustration on a mint disc, for public pages only. */
  art?: keyof typeof EMPTY_ART;
}) {
  return (
    <div className="border border-[var(--rp-line)] p-8 text-center">
      {art && (
        <div aria-hidden className="mx-auto mb-5 grid h-[120px] w-[120px] place-items-center rounded-[var(--rp-r-pill)] bg-[var(--rp-mint)]">
          <img src={`${import.meta.env.BASE_URL}images/riyal-illus/${EMPTY_ART[art]}.webp`} alt="" width={96} height={96} loading="lazy" className="h-24 w-24 object-contain" />
        </div>
      )}
      <h3 className="text-xl font-bold">{title}</h3>
      <p className="mt-2 text-[15px] text-[var(--rp-ink-500)]">{text}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ArticleCard({
  category,
  title,
  summary,
  minutes = 4,
  href,
}: {
  category: string;
  title: string;
  summary: string;
  minutes?: number;
  href?: string;
}) {
  const body = (
    <>
      <p className="text-[13px] font-semibold text-[var(--rp-green-700)]">
        {category}
      </p>
      <h3 className="mt-2 line-clamp-2 text-[18px] font-bold text-[var(--rp-ink-900)]">
        {title}
      </h3>
      <p className="mt-2 line-clamp-2 text-sm text-[var(--rp-ink-500)]">
        {summary}
      </p>
    </>
  );
  const cls =
    "rp-card block border border-[var(--rp-line)] bg-white p-6 no-underline transition-[border-color,transform] duration-200 hover:-translate-y-0.5 hover:border-[var(--rp-line-strong)]";
  return href ? (
    <Link href={href} className={cls}>
      {body}
    </Link>
  ) : (
    <article className={cls}>{body}</article>
  );
}

/* ------------------------------------------------------------------ */
/* Sticky table of contents                                            */
/* ------------------------------------------------------------------ */

export function StickyToc({
  items,
  title = "محتويات الصفحة",
}: {
  items: { id: string; label: string }[];
  title?: string;
}) {
  const [active, setActive] = useState(items[0]?.id);
  useEffect(() => {
    const els = items
      .map((i) => document.getElementById(i.id))
      .filter((el): el is HTMLElement => !!el);
    if (!els.length) return;
    const obs = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setActive(visible[0].target.id);
      },
      { rootMargin: "-96px 0px -60% 0px", threshold: 0 },
    );
    els.forEach((el) => obs.observe(el));
    return () => obs.disconnect();
  }, [items]);
  return (
    <nav aria-label={title} className="sticky top-24 hidden lg:block">
      <p className="text-[15px] font-bold">{title}</p>
      <ul className="mt-3 space-y-2 border-s border-[var(--rp-line)]">
        {items.map((i) => (
          <li key={i.id}>
            <a
              href={`#${i.id}`}
              className={`-ms-px block border-s-2 ps-4 text-[15px] no-underline ${active === i.id ? "border-[var(--rp-green-700)] font-semibold text-[var(--rp-green-700)]" : "border-transparent text-[var(--rp-ink-500)] hover:text-[var(--rp-ink-900)]"}`}
            >
              {i.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/* ------------------------------------------------------------------ */
/* Tables                                                              */
/* ------------------------------------------------------------------ */

export type DataColumn<T> = {
  key: string;
  header: ReactNode;
  cell: (row: T) => ReactNode;
  align?: "start" | "end" | "center";
  className?: string;
};

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  caption,
  empty = "لا توجد بيانات.",
}: {
  columns: DataColumn<T>[];
  rows: T[];
  rowKey: (row: T) => string | number;
  caption?: string;
  empty?: string;
}) {
  const align = (a?: "start" | "end" | "center") =>
    a === "end" ? "text-end" : a === "center" ? "text-center" : "text-start";
  return (
    <div className="overflow-x-auto border border-[var(--rp-line)]">
      <table className="w-full min-w-[640px] border-collapse text-[15px]">
        {caption && <caption className="sr-only">{caption}</caption>}
        <thead>
          <tr className="bg-[var(--rp-surface-2)] text-[13px] font-semibold text-[var(--rp-ink-500)]">
            {columns.map((c) => (
              <th
                key={c.key}
                scope="col"
                className={`px-4 py-3 font-semibold ${align(c.align)} ${c.className ?? ""}`}
              >
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td
                colSpan={columns.length}
                className="px-4 py-8 text-center text-[var(--rp-ink-500)]"
              >
                {empty}
              </td>
            </tr>
          ) : (
            rows.map((r) => (
              <tr
                key={rowKey(r)}
                className="border-t border-[var(--rp-line)] hover:bg-[var(--rp-surface-2)]/60"
              >
                {columns.map((c) => (
                  <td
                    key={c.key}
                    className={`px-4 py-3 align-top tabular-nums ${align(c.align)} ${c.className ?? ""}`}
                  >
                    {c.cell(r)}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

export type CompareRow = {
  label: string;
  /** One value per compared item, in order. */
  values: ReactNode[];
  /** Index of the winning column, or null for ties / non-objective rows. */
  winner?: number | null;
  /** Renders a gray section divider instead of values. */
  section?: boolean;
};

export function BooleanCell({ value }: { value: boolean }) {
  return value ? (
    <span className="inline-flex items-center gap-1 text-[var(--rp-green-700)]">
      <Check className="h-4 w-4" aria-hidden /> نعم
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 text-[var(--rp-ink-500)]">
      <Minus className="h-4 w-4" aria-hidden /> لا
    </span>
  );
}

export function CompareTable({
  headers,
  rows,
  names,
  thumbs,
}: {
  /** One header cell per compared item (render/mark + name + CTA). */
  headers: ReactNode[];
  rows: CompareRow[];
  /**
   * The items' short names. When given (cards, 15 Nov 2026), the big header scrolls away with the page and only a
   * thin row of names stays pinned, so it never covers the rows under it.
   */
  names?: string[];
  /** A small picture of each card, shown beside its name in the pinned strip. */
  thumbs?: ReactNode[];
}) {
  const reduceMotion = useReducedMotion();
  return (
    <div className={`overflow-x-auto border border-[var(--rp-line)]${names ? " has-names" : ""}`}>
      {names ? (
        <div className="rp-compare-names" aria-hidden style={{ "--n": headers.length } as CSSProperties}>
          <span className="rp-compare-names-lead" />
          {names.map((n, i) => (
            <span key={i}>{thumbs?.[i] ? <i className="rp-compare-names-art">{thumbs[i]}</i> : null}<b>{n}</b></span>
          ))}
        </div>
      ) : null}
      <table className="rp-compare-table w-full min-w-[900px] border-collapse text-[15px]" style={{ "--n": headers.length } as CSSProperties}>
        <thead>
          <tr className="rp-compare-head">
            <th className="sticky start-0 z-10 w-[200px] bg-white p-4 text-start text-[13px] font-semibold text-[var(--rp-ink-500)]">
              المقارنة
            </th>
            {headers.map((h, i) => (
              <th
                key={i}
                scope="col"
                className="border-s border-[var(--rp-line)] p-4 text-start align-top font-normal"
              >
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) =>
            r.section ? (
              <tr key={r.label} className="bg-[var(--rp-surface-2)]">
                <th
                  colSpan={headers.length + 1}
                  scope="rowgroup"
                  className="px-4 py-2 text-start text-[13px] font-semibold text-[var(--rp-ink-500)]"
                >
                  {r.label}
                </th>
              </tr>
            ) : (
              <tr key={r.label} className="border-t border-[var(--rp-line)]">
                <th
                  scope="row"
                  className="sticky start-0 z-10 bg-white px-4 py-3 text-start text-[15px] font-semibold"
                >
                  {r.label}
                </th>
                {r.values.map((v, i) => {
                  const win = r.winner === i;
                  return (
                    <td
                      key={i}
                      className={`relative border-s border-[var(--rp-line)] px-4 py-3 align-top tabular-nums ${win ? "bg-[var(--rp-green-50)]" : ""}`}
                    >
                      {win && <motion.span aria-hidden className="pointer-events-none absolute inset-0 bg-[var(--rp-green-100)]/60" initial={reduceMotion ? false : { opacity: 0 }} whileInView={{ opacity: 1 }} viewport={{ once: true }} transition={{ duration: reduceMotion ? 0 : motionTiming.slow }} />}
                      <div className="relative flex items-start justify-between gap-2">
                        <span>{v}</span>
                        {win && <StatusChip tone="green">الأفضل</StatusChip>}
                      </div>
                    </td>
                  );
                })}
              </tr>
            ),
          )}
        </tbody>
      </table>
    </div>
  );
}
