import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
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
  CreditCard,
  HelpCircle,
  Info,
  Minus,
  Star,
} from "lucide-react";
import { Link } from "./runtime";
import type {
  CardNetwork,
  CardTier,
} from "./api-types";
import { formatDate } from "./format";
import { getCardImage } from "./card-assets";
import { getBrandLogo } from "./brand-assets";
import { fadeUp, fadeUpTransition, motionTiming } from "./motion";

/* ------------------------------------------------------------------ */
/* Card render                                                         */
/* ------------------------------------------------------------------ */

export function CardRender({
  bankName,
  cardName,
  imageUrl,
  className = "",
}: {
  color: string;
  bankName: string;
  cardName: string;
  imageUrl?: string | null;
  network: CardNetwork | null;
  tier: CardTier | null;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const image = getCardImage(cardName, imageUrl);
  const [failedImage, setFailedImage] = useState<string>();
  const [loadedImage, setLoadedImage] = useState<string>();
  const reduceMotion = useReducedMotion();
  if (!image || failedImage === image) {
    return (
      <div
        role="img"
        aria-label={`${cardName}: صورة البطاقة غير متاحة`}
        className={`rp-public-card-face w-full aspect-[1.586] border border-[var(--rp-line)] bg-[var(--rp-surface-2)] text-[var(--rp-ink-500)] ${className} flex flex-col items-center justify-center gap-1 text-center`}
      >
        <CreditCard className="h-6 w-6" aria-hidden />
        <span className="text-[11px]">صورة غير متاحة</span>
      </div>
    );
  }
  return (
    <div className={`relative w-full aspect-[1.586] overflow-hidden ${className}`}>
      {loadedImage !== image && (
        <span aria-hidden="true" className="absolute inset-0 animate-pulse bg-[var(--rp-surface-2)]" />
      )}
      <motion.img
        src={image}
        alt={`بطاقة ${cardName} — ${bankName}`}
        onLoad={() => setLoadedImage(image)}
        onError={() => setFailedImage(image)}
        className={`rp-public-card-face relative block h-full w-full object-contain ${loadedImage === image ? "opacity-100" : "opacity-0"}`}
        whileHover={reduceMotion ? undefined : { scale: 1.018 }}
        transition={{ duration: motionTiming.base }}
      />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Rating                                                              */
/* ------------------------------------------------------------------ */

/** The existing editorial rating (0–5), shown as a visual meter on card details. */
export function ScoreRing({ rating }: { rating: number }) {
  const reduceMotion = useReducedMotion();
  const circumference = 2 * Math.PI * 25;
  const offset = circumference * (1 - Math.max(0, Math.min(5, rating)) / 5);

  return (
    <span className="relative inline-grid h-16 w-16 shrink-0 place-items-center" role="img" aria-label={`التقييم ${rating.toFixed(1)} من 5`}>
      <svg className="h-16 w-16 -rotate-90" viewBox="0 0 64 64" aria-hidden="true">
        <circle cx="32" cy="32" r="25" fill="none" stroke="var(--rp-line-strong)" strokeWidth="4" />
        <motion.circle
          cx="32" cy="32" r="25" fill="none" stroke="var(--rp-green-700)" strokeWidth="4" strokeLinecap="round"
          strokeDasharray={circumference}
          initial={reduceMotion ? false : { strokeDashoffset: circumference }}
          animate={{ strokeDashoffset: offset }}
          transition={{ duration: reduceMotion ? 0 : motionTiming.slow, ease: motionTiming.easeOut }}
        />
      </svg>
      <b className="absolute text-sm font-bold tabular-nums">{rating.toFixed(1)}</b>
    </span>
  );
}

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
  const reduceMotion = useReducedMotion();
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <motion.span
        className="flex text-[var(--rp-green-500)]"
        role="img"
        aria-label={`التقييم ${rating.toFixed(1)} من 5`}
        initial={reduceMotion ? "visible" : "hidden"}
        animate="visible"
        variants={fadeUp}
        transition={fadeUpTransition}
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
      </motion.span>
      {showValue && (
        <motion.b
          className={`tabular-nums ${size === "lg" ? "text-[20px]" : "text-[15px]"}`}
          initial={reduceMotion ? "visible" : "hidden"}
          animate="visible"
          variants={fadeUp}
          transition={{ ...fadeUpTransition, delay: reduceMotion ? 0 : 0.06 }}
        >
          {rating.toFixed(1)}
        </motion.b>
      )}
      {caption && (
        <Link
          href="/how-we-compare"
          className="flex items-center gap-1 text-[13px] text-[var(--rp-ink-500)] hover:text-[var(--rp-link)]"
           title="اقرأ كيف نقارن"
        >
          تقييم ريال+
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
      className={`inline-flex items-center rounded-[6px] px-2 py-0.5 text-[12px] font-semibold ${tones[tone]}`}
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
}: {
  updatedAt: string;
  source?: string | null;
  sourceUrl?: string | null;
  tone?: "default" | "onDark";
}) {
  return (
    <div className="flex items-center gap-1 text-[13px] text-[var(--rp-ink-500)]">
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
}: {
  /** One header cell per compared item (render/mark + name + CTA). */
  headers: ReactNode[];
  rows: CompareRow[];
}) {
  const reduceMotion = useReducedMotion();
  return (
    <div className="overflow-x-auto border border-[var(--rp-line)]">
      <table className="rp-compare-table w-full min-w-[900px] border-collapse text-[15px]">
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
