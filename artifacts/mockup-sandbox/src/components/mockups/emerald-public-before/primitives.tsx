import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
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
  Link2,
  Minus,
  Star,
} from "lucide-react";
import { Link } from "./runtime";
import type {
  CardNetwork,
  CardTier,
  VerificationStatus,
} from "./api-types";
import { formatDate } from "./format";
import { getCardImage } from "./card-assets";
import { getBrandLogo } from "./brand-assets";

/* ------------------------------------------------------------------ */
/* Card render                                                         */
/* ------------------------------------------------------------------ */

export function CardRender({
  color,
  bankName,
  cardName,
  network,
  tier,
  size = "md",
  className = "",
}: {
  color: string;
  bankName: string;
  cardName: string;
  network: CardNetwork;
  tier: CardTier;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const widths = { sm: "w-[120px]", md: "w-[160px]", lg: "w-[240px]" };
  const image = getCardImage(cardName);
  const [failedImage, setFailedImage] = useState<string>();
  if (image && failedImage !== image) {
    return (
      <img
        src={image}
        alt={`بطاقة ${cardName} — ${bankName}`}
        onError={() => setFailedImage(image)}
        className={`${widths[size]} aspect-[1.586] shrink-0 object-contain ${className}`}
      />
    );
  }
  return (
    <div
      className={`${widths[size]} flex aspect-[1.586] shrink-0 items-center justify-center border bg-[var(--rp-surface-2)] p-3 text-center text-xs text-[var(--rp-ink-500)] ${className}`}
    >
      صورة البطاقة غير متاحة
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Rating                                                              */
/* ------------------------------------------------------------------ */

export function RatingStars({
  rating,
  caption = true,
  size = "sm",
  showValue = true,
}: {
  rating: number;
  caption?: boolean;
  size?: "sm" | "lg";
  /** Hide the numeric value when it is already displayed nearby. */
  showValue?: boolean;
}) {
  const star = size === "lg" ? "h-6 w-6" : "h-4 w-4";
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <span
        className="flex text-[var(--rp-green-500)]"
        role="img"
        aria-label={`التقييم ${rating.toFixed(1)} من 5`}
      >
        {[0, 1, 2, 3, 4].map((i) => {
          const fill = Math.max(0, Math.min(1, rating - i));
          return (
            <span key={i} className={`relative ${star}`}>
              <Star
                className={`${star} text-[var(--rp-ink-300)]`}
                aria-hidden
              />
              <span
                className="absolute inset-y-0 start-0 overflow-hidden"
                style={{ width: `${fill * 100}%` }}
              >
                <Star className={`${star} fill-current`} aria-hidden />
              </span>
            </span>
          );
        })}
      </span>
      {showValue && (
        <b
          className={`tabular-nums ${size === "lg" ? "text-[20px]" : "text-[15px]"}`}
        >
          {rating.toFixed(1)}
        </b>
      )}
      {caption && (
        <Link
          href="/how-we-compare"
          className="flex items-center gap-1 text-[13px] text-[var(--rp-ink-500)] hover:text-[var(--rp-link)]"
          title="تقييم تحريري لأغراض العرض — اقرأ كيف نقارن"
        >
          تقييم ريال بلس
          <HelpCircle className="h-3.5 w-3.5" aria-hidden />
        </Link>
      )}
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
    <span className="inline-flex items-center gap-1 rounded-[4px] bg-[var(--rp-green-100)] px-2 py-1 text-[13px] font-semibold text-[var(--rp-green-700)]">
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
      className={`inline-flex items-center rounded-[4px] px-2 py-0.5 text-[12px] font-semibold ${tones[tone]}`}
    >
      {children}
    </span>
  );
}

/** Official brand artwork; unavailable artwork is explicitly labeled. */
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
        <span className="px-1 text-center text-[10px] font-normal text-[var(--rp-ink-500)]">
          الشعار غير متاح
        </span>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Facts                                                               */
/* ------------------------------------------------------------------ */

export type Fact = { label: string; value: ReactNode; sub?: string };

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
  lastVerifiedAt,
  updatedAt,
  source,
  sourceUrl,
  status,
  tone = "default",
}: {
  lastVerifiedAt?: string | null;
  updatedAt: string;
  source?: string | null;
  sourceUrl?: string;
  status: VerificationStatus;
  tone?: "default" | "onDark";
}) {
  const light = tone === "onDark";
  const date = lastVerifiedAt || updatedAt;
  const wording =
    status === "verified"
      ? "تم التحقق"
      : status === "demo"
        ? "بيانات تجريبية"
        : "قيد المراجعة";
  const Icon =
    status === "verified" ? BadgeCheck : status === "demo" ? Info : Clock;
  const sep = <span aria-hidden>·</span>;
  return (
    <div
      className={`flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] ${light ? "text-white/80" : "text-[var(--rp-ink-500)]"}`}
    >
      <span className="flex items-center gap-1">
        <Clock className="h-3.5 w-3.5" aria-hidden />
        آخر تحديث: {formatDate(date)}
      </span>
      {source && (
        <>
          {sep}
          {sourceUrl ? (
            <a
              href={sourceUrl}
              target="_blank"
              rel="noreferrer"
              className={light ? "text-white" : "text-[var(--rp-link)]"}
            >
              المصدر: {source}
            </a>
          ) : (
            <span className="flex items-center gap-1">
              <Link2 className="h-3.5 w-3.5" aria-hidden />
              المصدر: {source}
            </span>
          )}
        </>
      )}
      {sep}
      <Link
        href="/how-we-compare"
        className={`flex items-center gap-1 ${status === "verified" ? (light ? "text-white" : "text-[var(--rp-green-700)]") : light ? "text-white/80" : "text-[var(--rp-ink-500)]"}`}
        title="اقرأ كيف نتحقق من البيانات"
      >
        <Icon className="h-3.5 w-3.5" aria-hidden />
        {wording}
      </Link>
    </div>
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
      className={`scroll-mt-24 ${rule ? "border-b-[3px] border-[var(--rp-green-700)] pb-2" : ""}`}
    >
      <div className="flex items-end justify-between gap-4">
        <div>
          <Tag className="text-[22px] font-bold md:text-[24px]">{title}</Tag>
          {description && (
            <p className="mt-1 text-[15px] text-[var(--rp-ink-500)]">
              {description}
            </p>
          )}
        </div>
        {href && (
          <Link href={href} className="shrink-0 text-[15px] font-semibold">
            {linkLabel} <ChevronLeft className="inline h-4 w-4" aria-hidden />
          </Link>
        )}
      </div>
    </div>
  );
}

export function EmptyState({
  title,
  text,
  action,
}: {
  title: string;
  text: string;
  action?: ReactNode;
}) {
  return (
    <div className="border border-[var(--rp-line)] p-8 text-center">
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
      <p className="mt-4 text-[13px] text-[var(--rp-ink-500)]">
        قراءة {minutes} دقائق
      </p>
    </>
  );
  const cls =
    "block border border-[var(--rp-line)] p-5 no-underline hover:border-[var(--rp-line-strong)]";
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
}: {
  /** One header cell per compared item (render/mark + name + CTA). */
  headers: ReactNode[];
  rows: CompareRow[];
}) {
  return (
    <div className="overflow-x-auto border border-[var(--rp-line)]">
      <table className="w-full min-w-[720px] border-collapse text-[15px]">
        <thead>
          <tr>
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
                      className={`border-s border-[var(--rp-line)] px-4 py-3 align-top tabular-nums ${win ? "bg-[var(--rp-green-50)]" : ""}`}
                    >
                      <div className="flex items-start justify-between gap-2">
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
