import type { ReactNode } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Link } from "wouter";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type {
  ActivityLog,
  AgentKey,
  ChangeRequestStatus,
  FieldDiff,
  LogLevel,
} from "@workspace/api-client-react";
import { StatusChip, type ChipTone } from "@/components/rp/primitives";
import {
  CHANGE_REQUEST_STATUS_LABELS,
  CHANGE_REQUEST_STATUS_TONES,
  agentHref,
  formatConfidence,
  formatRelativeTime,
  formatValue,
} from "@/lib/admin-labels";
import { fadeUp, fadeUpTransition, motionTiming, revealViewport } from "@/lib/motion";

// ------------------------------------------------------------------ pills

export function ChangeRequestStatusPill({
  status,
}: {
  status: ChangeRequestStatus;
}) {
  return (
    <StatusChip tone={CHANGE_REQUEST_STATUS_TONES[status]}>
      {CHANGE_REQUEST_STATUS_LABELS[status]}
    </StatusChip>
  );
}

const LEVEL_TONES: Record<LogLevel, ChipTone> = {
  info: "neutral",
  warn: "amber",
  error: "red",
};

export function LevelPill({ level }: { level: LogLevel }) {
  const labels: Record<LogLevel, string> = {
    info: "معلومة",
    warn: "تنبيه",
    error: "خطأ",
  };
  return <StatusChip tone={LEVEL_TONES[level]}>{labels[level]}</StatusChip>;
}

// ------------------------------------------------------------------ buttons

type ButtonVariant = "primary" | "outline" | "secondary" | "danger";

const BUTTON_CLASSES: Record<ButtonVariant, string> = {
  primary: "btn-primary",
  outline: "btn-outline",
  secondary: "btn-secondary",
  danger:
    "h-11 rounded-[4px] border border-[#F1C2BD] bg-white px-5 text-[15px] font-bold text-[var(--rp-red-600)] hover:bg-[#FDECEA]",
};

export function ActionButton({
  children,
  onClick,
  variant = "outline",
  disabled,
  pending,
  type = "button",
  size = "md",
  className = "",
}: {
  children: ReactNode;
  onClick?: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  pending?: boolean;
  type?: "button" | "submit";
  size?: "sm" | "md";
  className?: string;
}) {
  const reduceMotion = useReducedMotion();
  return (
    <motion.button
      type={type}
      onClick={onClick}
      disabled={disabled || pending}
      aria-busy={pending || undefined}
      whileHover={reduceMotion ? undefined : { y: -1 }}
      whileTap={reduceMotion ? undefined : { y: 0 }}
      transition={{ duration: motionTiming.fast, ease: motionTiming.easeOut }}
      className={`inline-flex items-center justify-center gap-2 whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-50 ${BUTTON_CLASSES[variant]} ${
        size === "sm" ? "!h-9 !px-3 !text-[14px]" : ""
      } ${className}`}
    >
      {pending ? "جارٍ التنفيذ…" : children}
    </motion.button>
  );
}

// ------------------------------------------------------------------ filters

export const controlClass =
  "h-10 rounded-[4px] border border-[var(--rp-line-strong)] bg-white px-3 text-[14px] outline-none focus:ring-2 focus:ring-[var(--rp-green-500)] focus:ring-offset-2";

export function FilterBar({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end gap-3 border-b border-[var(--rp-line)] pb-4">
      {children}
    </div>
  );
}

export function FilterField({
  label,
  children,
  className = "",
}: {
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={`flex flex-col gap-1 text-[13px] font-semibold text-[var(--rp-ink-500)] ${className}`}>
      {label}
      {children}
    </label>
  );
}

export function SelectFilter<T extends string>({
  label,
  value,
  onChange,
  options,
  allLabel = "الكل",
}: {
  label: string;
  value: T | "";
  onChange: (value: T | "") => void;
  options: { value: T; label: string }[];
  allLabel?: string;
}) {
  return (
    <FilterField label={label}>
      <select
        className={`${controlClass} min-w-[160px]`}
        value={value}
        onChange={(e) => onChange(e.target.value as T | "")}
      >
        <option value="">{allLabel}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </FilterField>
  );
}

export function SearchFilter({
  value,
  onChange,
  placeholder = "بحث…",
  label = "بحث",
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  label?: string;
}) {
  return (
    <FilterField label={label} className="min-w-[220px] flex-1">
      <input
        type="search"
        className={controlClass}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
    </FilterField>
  );
}

// ------------------------------------------------------------------ pagination

export function Pagination({
  total,
  limit,
  offset,
  onChange,
}: {
  total: number;
  limit: number;
  offset: number;
  onChange: (offset: number) => void;
}) {
  if (total <= limit) return null;
  const page = Math.floor(offset / limit) + 1;
  const pages = Math.ceil(total / limit);
  return (
    <div className="mt-4 flex items-center justify-between text-[14px] text-[var(--rp-ink-500)]">
      <span className="tabular-nums">
        صفحة {page} من {pages} — {total} سجل
      </span>
      <div className="flex gap-2">
        <button
          type="button"
          className="btn-outline !h-9 !px-3 disabled:opacity-40"
          disabled={offset === 0}
          onClick={() => onChange(Math.max(0, offset - limit))}
        >
          <ChevronRight className="h-4 w-4" aria-hidden /> السابق
        </button>
        <button
          type="button"
          className="btn-outline !h-9 !px-3 disabled:opacity-40"
          disabled={offset + limit >= total}
          onClick={() => onChange(offset + limit)}
        >
          التالي <ChevronLeft className="h-4 w-4" aria-hidden />
        </button>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ blocks

export function LoadingBlock({ rows = 6 }: { rows?: number }) {
  return (
    <div className="space-y-2" aria-busy="true" aria-live="polite">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-11 animate-pulse bg-[var(--rp-surface-2)]" />
      ))}
    </div>
  );
}

export function ErrorBlock({ message }: { message?: string }) {
  return (
    <div
      role="alert"
      className="border border-[#F1C2BD] bg-[#FDECEA] px-4 py-3 text-[14px] text-[var(--rp-ink-700)]"
    >
      {message ?? "تعذر تحميل البيانات. أعد المحاولة."}
    </div>
  );
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  const reduceMotion = useReducedMotion();
  return (
    <motion.div
      className="mb-6 flex flex-wrap items-start justify-between gap-4"
      variants={fadeUp}
      initial={reduceMotion ? false : "hidden"}
      whileInView={reduceMotion ? undefined : "visible"}
      viewport={revealViewport}
      transition={fadeUpTransition}
    >
      <div>
        <h2 className="text-[22px] font-bold md:text-[24px]">{title}</h2>
        {description && (
          <p className="mt-1 text-[15px] text-[var(--rp-ink-500)]">{description}</p>
        )}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </motion.div>
  );
}

export function KeyValueList({
  items,
}: {
  items: { label: string; value: ReactNode }[];
}) {
  return (
    <dl className="grid grid-cols-1 gap-x-8 border-y border-[var(--rp-line)] md:grid-cols-2">
      {items.map((item) => (
        <div
          key={item.label}
          className="flex justify-between gap-4 border-b border-[var(--rp-line)] py-3 text-[15px] last:border-b-0 md:[&:nth-last-child(2)]:border-b-0"
        >
          <dt className="text-[var(--rp-ink-500)]">{item.label}</dt>
          <dd className="text-end font-semibold">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function SectionTitle({
  children,
  action,
}: {
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="mb-3 mt-8 flex items-center justify-between gap-3">
      <h3 className="text-[18px] font-bold">{children}</h3>
      {action}
    </div>
  );
}

// ------------------------------------------------------------------ diffs

/** Old → new comparison table for a change request. */
export function DiffTable({
  diffs,
  editable,
  values,
  onEdit,
}: {
  diffs: FieldDiff[];
  /** When true, new values become inputs (edit-then-approve). */
  editable?: boolean;
  values?: Record<string, unknown>;
  onEdit?: (field: string, raw: string) => void;
}) {
  return (
    <div className="overflow-x-auto border border-[var(--rp-line)]">
      <table className="w-full min-w-[640px] border-collapse text-[15px]">
        <thead>
          <tr className="bg-[var(--rp-surface-2)] text-[13px] font-semibold text-[var(--rp-ink-500)]">
            <th scope="col" className="px-4 py-3 text-start font-semibold">الحقل</th>
            <th scope="col" className="px-4 py-3 text-start font-semibold">القيمة الحالية</th>
            <th scope="col" className="px-4 py-3 text-start font-semibold">القيمة المقترحة</th>
            <th scope="col" className="px-4 py-3 text-start font-semibold">الدليل من المصدر</th>
            <th scope="col" className="px-4 py-3 text-start font-semibold">الثقة</th>
          </tr>
        </thead>
        <tbody>
          {diffs.map((d) => (
            <tr key={d.field} className="border-t border-[var(--rp-line)] align-top">
              <td className="px-4 py-3 font-semibold">{d.labelAr}</td>
              <td className="px-4 py-3 text-[var(--rp-ink-500)] line-through decoration-[var(--rp-ink-300)]">
                {formatValue(d.oldValue)}
              </td>
              <td className="px-4 py-3 font-semibold text-[var(--rp-green-700)]">
                {editable && onEdit ? (
                  <input
                    aria-label={`القيمة الجديدة لـ ${d.labelAr}`}
                    className={`${controlClass} w-full font-semibold`}
                    value={rawValue(values?.[d.field] ?? d.newValue)}
                    onChange={(e) => onEdit(d.field, e.target.value)}
                  />
                ) : (
                  formatValue(d.newValue)
                )}
              </td>
              <td className="max-w-[320px] px-4 py-3 text-[13px] leading-6 text-[var(--rp-ink-700)]">
                {d.evidenceQuote ? (
                  <q className="[quotes:'«'_'»']">{d.evidenceQuote}</q>
                ) : (
                  <span className="text-[var(--rp-ink-500)]">—</span>
                )}
              </td>
              <td className="px-4 py-3 tabular-nums">{formatConfidence(d.confidence)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** String form of a JSON value for an edit input. */
export function rawValue(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (Array.isArray(value)) return value.map(String).join("، ");
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

/**
 * Turn an edited string back into the JSON type of the original value so the
 * server-side schema still accepts it.
 */
export function parseEdited(raw: string, original: unknown): unknown {
  const trimmed = raw.trim();
  if (trimmed === "") return null;
  if (typeof original === "number") {
    const n = Number(trimmed.replace(/[٬,]/g, ""));
    return Number.isNaN(n) ? original : n;
  }
  if (typeof original === "boolean") return /^(نعم|true|1|yes)$/i.test(trimmed);
  if (Array.isArray(original))
    return trimmed
      .split(/[،,]/)
      .map((s) => s.trim())
      .filter(Boolean);
  return trimmed;
}

// ------------------------------------------------------------------ activity

export function ActivityList({
  items,
  empty = "لا يوجد نشاط بعد.",
  showAgent = true,
}: {
  items: ActivityLog[];
  empty?: string;
  showAgent?: boolean;
}) {
  if (items.length === 0)
    return <p className="py-5 text-[15px] text-[var(--rp-ink-500)]">{empty}</p>;
  return (
    <ol className="divide-y divide-[var(--rp-line)] border-y border-[var(--rp-line)]">
      {items.map((log) => (
        <li key={`${log.scope}-${log.id}`} className="flex items-start gap-4 py-3">
          <span
            aria-hidden
            className={`mt-2 h-2 w-2 shrink-0 rounded-full ${
              log.level === "error"
                ? "bg-[var(--rp-red-600)]"
                : log.level === "warn"
                  ? "bg-[var(--rp-amber-700)]"
                  : "bg-[var(--rp-green-600)]"
            }`}
          />
          <div className="min-w-0 flex-1">
            <p className="text-[15px] leading-6">{log.messageAr}</p>
            <p className="mt-0.5 flex flex-wrap gap-x-3 text-[13px] text-[var(--rp-ink-500)]">
              {showAgent && log.agentKey && log.agentNameAr && (
                <Link href={agentHref(log.agentKey as AgentKey)} className="font-semibold">
                  {log.agentNameAr}
                </Link>
              )}
              {log.userEmail && <span>{log.userEmail}</span>}
              {log.taskId && (
                <Link href={`/admin/ai-tasks/${log.taskId}`}>المهمة #{log.taskId}</Link>
              )}
              <time dateTime={log.createdAt}>{formatRelativeTime(log.createdAt)}</time>
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}
