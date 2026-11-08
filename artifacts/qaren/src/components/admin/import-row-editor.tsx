import { useMemo, useRef, useState } from "react";
import type { ImportRow } from "@workspace/api-client-react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  HIDDEN_IMPORT_FIELDS,
  RELATION_NAME_LABELS,
  coerceImportInput,
  importFieldsFor,
  type ImportFieldDef,
} from "@/lib/import-fields";

export interface RelationOption {
  value: number;
  label: string;
}

export type RelationOptions = Record<"bank" | "company" | "platform" | "card", RelationOption[]>;

export interface StagedImageOption {
  path: string;
  label: string;
}

interface ImportRowEditorProps {
  row: ImportRow;
  fields: Record<string, unknown>;
  onFieldChange: (key: string, value: unknown) => void;
  jsonText: string;
  jsonError?: string;
  onJsonChange: (text: string) => void;
  relations: RelationOptions;
  /** Staged images extracted for other rows of the same job, offered as replacements. */
  otherImages: StagedImageOption[];
  imageBusy: boolean;
  onDiscardImage: () => void;
  onReplaceImage: (file: File) => void;
  onPickImage: (path: string) => void;
}

const STAGED_PREFIX = "/objects/imports/staged/";
export const stagedImageSrc = (path: string) => `/api/storage${path}`;

const inputClass =
  "h-9 w-full rounded-[4px] border border-[var(--rp-line-strong)] bg-white px-2 text-[13px] outline-none focus:ring-2 focus:ring-[var(--rp-green-500)]";

function hasValue(value: unknown): boolean {
  if (value === undefined || value === null || value === "") return false;
  if (Array.isArray(value)) return value.length > 0;
  return true;
}

export function ImportRowEditor({
  row,
  fields,
  onFieldChange,
  jsonText,
  jsonError,
  onJsonChange,
  relations,
  otherImages,
  imageBusy,
  onDiscardImage,
  onReplaceImage,
  onPickImage,
}: ImportRowEditorProps) {
  const defs = importFieldsFor(row.entityType);
  const [extraVisible, setExtraVisible] = useState<string[]>([]);
  // Once a field has been shown it stays on screen even after the reviewer
  // clears it; otherwise the input would vanish under the cursor mid-edit.
  const shownKeys = useRef(new Set<string>());
  const fileInputRef = useRef<HTMLInputElement>(null);

  const visibleDefs = useMemo(() => {
    for (const def of defs) {
      if (def.relation || hasValue(fields[def.key]) || extraVisible.includes(def.key)) shownKeys.current.add(def.key);
    }
    return defs.filter((def) => shownKeys.current.has(def.key));
  }, [defs, fields, extraVisible]);
  const hiddenDefs = defs.filter((def) => !visibleDefs.includes(def));
  const unknownKeys = Object.keys(fields).filter(
    (key) => !HIDDEN_IMPORT_FIELDS.has(key) && !defs.some((def) => def.key === key) && hasValue(fields[key]),
  );
  const stagedImages = row.imageUrls.filter((url) => url.startsWith(STAGED_PREFIX));
  const externalImage = [fields.imageUrl, fields.logoUrl].find((value) => typeof value === "string" && value) as string | undefined;
  const relationEvidence = Object.entries(row.evidence ?? {}).filter(([key]) => key in RELATION_NAME_LABELS);
  const otherEvidence = Object.entries(row.evidence ?? {}).filter(
    ([key, value]) => !(key in RELATION_NAME_LABELS) && typeof value === "string" && value,
  );
  const rawText = typeof row.rawRow.text === "string" ? row.rawRow.text : null;

  return (
    <div className="space-y-4">
      <section className="flex flex-wrap items-start gap-4 rounded-[6px] border border-[var(--rp-line)] bg-[var(--rp-surface-2)] p-3">
        <div className="flex gap-2">
          {stagedImages.length > 0 ? (
            stagedImages.map((url) => (
              <img
                key={url}
                src={stagedImageSrc(url)}
                alt={`صورة مستخرجة للصف ${row.rowNumber}`}
                className="h-20 w-32 rounded border border-[var(--rp-line)] bg-white object-contain"
              />
            ))
          ) : externalImage ? (
            <img
              src={externalImage}
              alt={`صورة الصف ${row.rowNumber}`}
              className="h-20 w-32 rounded border border-[var(--rp-line)] bg-white object-contain"
            />
          ) : (
            <div className="flex h-20 w-32 items-center justify-center rounded border border-dashed border-[var(--rp-line-strong)] bg-white text-[12px] text-[var(--rp-ink-500)]">
              لا توجد صورة
            </div>
          )}
        </div>
        <div className="min-w-[220px] flex-1 space-y-2 text-[12px]">
          <div className="font-semibold text-[var(--rp-ink-700)]">
            {stagedImages.length > 0
              ? "صورة مستخرجة من الملف — تُنشر فقط عند تنفيذ الاستيراد"
              : externalImage
                ? "رابط صورة خارجي ورد في الملف"
                : "يمكنك رفع صورة أو اختيار صورة مستخرجة من صف آخر"}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) onReplaceImage(file);
                event.target.value = "";
              }}
            />
            <button
              type="button"
              disabled={imageBusy}
              onClick={() => fileInputRef.current?.click()}
              className="h-8 rounded-[4px] border border-[var(--rp-line-strong)] bg-white px-3 font-semibold hover:bg-[var(--rp-surface-2)] disabled:opacity-50"
            >
              {stagedImages.length > 0 ? "استبدال بصورة من جهازك" : "رفع صورة"}
            </button>
            {stagedImages.length > 0 && (
              <button
                type="button"
                disabled={imageBusy}
                onClick={onDiscardImage}
                className="h-8 rounded-[4px] px-3 font-semibold text-[var(--rp-red-600)] hover:bg-[#FDECEA] disabled:opacity-50"
              >
                إزالة الصورة
              </button>
            )}
            {otherImages.length > 0 && (
              <select
                className="h-8 rounded-[4px] border border-[var(--rp-line-strong)] bg-white px-2"
                value=""
                disabled={imageBusy}
                onChange={(event) => {
                  if (event.target.value) onPickImage(event.target.value);
                }}
              >
                <option value="">استخدام صورة من صف آخر…</option>
                {otherImages.map((image) => (
                  <option key={image.path} value={image.path}>{image.label}</option>
                ))}
              </select>
            )}
            {imageBusy && <span className="text-[var(--rp-ink-500)]">جارٍ تحديث الصورة…</span>}
          </div>
        </div>
      </section>

      {relationEvidence.length > 0 && (
        <div className="rounded-[6px] border border-[var(--rp-amber-500,#d9a01b)] bg-[var(--rp-amber-50,#fff8e6)] p-3 text-[12px]">
          {relationEvidence.map(([key, value]) => (
            <div key={key}>
              <span className="font-semibold">{RELATION_NAME_LABELS[key]}:</span>{" "}
              {Array.isArray(value) ? value.map(String).join("، ") : String(value)}
            </div>
          ))}
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        {visibleDefs.map((def) => (
          <FieldControl
            key={def.key}
            def={def}
            value={fields[def.key]}
            relations={relations}
            onChange={(value) => onFieldChange(def.key, value)}
          />
        ))}
        {unknownKeys.map((key) => (
          <label key={key} className="space-y-1 text-[12px] font-semibold text-[var(--rp-ink-700)]">
            <span>{key}</span>
            <Input
              className={inputClass}
              value={typeof fields[key] === "string" ? String(fields[key]) : JSON.stringify(fields[key])}
              onChange={(event) => onFieldChange(key, event.target.value)}
            />
          </label>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-3 text-[12px]">
        {hiddenDefs.length > 0 && (
          <select
            className="h-8 rounded-[4px] border border-[var(--rp-line-strong)] bg-white px-2"
            value=""
            onChange={(event) => {
              if (event.target.value) setExtraVisible((previous) => [...previous, event.target.value]);
            }}
          >
            <option value="">إضافة حقل آخر…</option>
            {hiddenDefs.map((def) => (
              <option key={def.key} value={def.key}>{def.label}</option>
            ))}
          </select>
        )}
      </div>

      {(otherEvidence.length > 0 || rawText || Object.keys(row.rawRow).length > 0) && (
        <details className="rounded-[6px] border border-[var(--rp-line)] text-[12px]">
          <summary className="cursor-pointer select-none px-3 py-2 font-semibold text-[var(--rp-ink-700)]">
            المصدر والدليل من الملف
          </summary>
          <div className="space-y-2 border-t border-[var(--rp-line)] p-3">
            {otherEvidence.length > 0 && (
              <dl className="grid gap-1 sm:grid-cols-2">
                {otherEvidence.map(([key, value]) => (
                  <div key={key} className="flex gap-2">
                    <dt className="shrink-0 text-[var(--rp-ink-500)]">{defs.find((def) => def.key === key)?.label ?? key}:</dt>
                    <dd className="break-words">{String(value)}</dd>
                  </div>
                ))}
              </dl>
            )}
            {rawText ? (
              <p className="whitespace-pre-wrap break-words rounded bg-[var(--rp-surface-2)] p-2">{rawText}</p>
            ) : (
              <pre dir="ltr" className="max-h-48 overflow-auto whitespace-pre-wrap break-words rounded bg-[var(--rp-surface-2)] p-2 font-mono text-[11px]">
                {JSON.stringify(row.rawRow, null, 2)}
              </pre>
            )}
          </div>
        </details>
      )}

      <details className="rounded-[6px] border border-[var(--rp-line)] text-[12px]">
        <summary className="cursor-pointer select-none px-3 py-2 font-semibold text-[var(--rp-ink-700)]">
          تحرير JSON (متقدم)
        </summary>
        <div className="border-t border-[var(--rp-line)] p-3">
          <textarea
            dir="ltr"
            className={`min-h-[140px] w-full rounded border bg-[var(--rp-surface-2)] p-2 font-mono text-[12px] outline-none focus:bg-white focus:ring-1 focus:ring-[var(--rp-green-500)] ${jsonError ? "border-[var(--rp-red-600)]" : "border-[var(--rp-line)]"}`}
            value={jsonText}
            onChange={(event) => onJsonChange(event.target.value)}
          />
          {jsonError && <div className="mt-1 text-[var(--rp-red-600)]">{jsonError}</div>}
        </div>
      </details>
    </div>
  );
}

/** Comma-separated list that only becomes an array once the reviewer leaves the field. */
function ListInput({ def, value, onChange }: { def: ImportFieldDef; value: unknown; onChange: (value: unknown) => void }) {
  const joined = Array.isArray(value) ? value.map(String).join("، ") : value === undefined || value === null ? "" : String(value);
  const [text, setText] = useState(joined);
  const [lastValue, setLastValue] = useState(joined);
  if (joined !== lastValue) {
    setLastValue(joined);
    setText(joined);
  }
  const commit = () => onChange(coerceImportInput(def, text));
  return (
    <Input
      className={inputClass}
      placeholder={def.hint}
      value={text}
      onChange={(event) => setText(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          commit();
        }
      }}
    />
  );
}

function FieldControl({
  def,
  value,
  relations,
  onChange,
}: {
  def: ImportFieldDef;
  value: unknown;
  relations: RelationOptions;
  onChange: (value: unknown) => void;
}) {
  const label = (
    <span className="block text-[12px] font-semibold text-[var(--rp-ink-700)]">{def.label}</span>
  );
  if (def.kind === "boolean") {
    return (
      <label className="flex h-9 items-center gap-2 self-end text-[13px]">
        <input
          type="checkbox"
          className="h-4 w-4 rounded border-[var(--rp-line-strong)]"
          checked={value === true}
          onChange={(event) => onChange(coerceImportInput(def, event.target.checked))}
        />
        {def.label}
      </label>
    );
  }
  if (def.kind === "select") {
    const options: RelationOption[] | Array<[string, string]> = def.relation
      ? relations[def.relation]
      : Object.entries(def.options ?? {});
    const current = value === undefined || value === null ? "" : String(value);
    const known = def.relation
      ? (options as RelationOption[]).some((option) => String(option.value) === current)
      : Boolean(def.options && current in def.options);
    return (
      <label className="space-y-1">
        {label}
        <select
          className={inputClass}
          value={current}
          onChange={(event) => onChange(coerceImportInput(def, event.target.value))}
        >
          <option value="">— غير محدد —</option>
          {current && !known && <option value={current}>{current} (قيمة غير معروفة)</option>}
          {def.relation
            ? (options as RelationOption[]).map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))
            : (options as Array<[string, string]>).map(([key, text]) => (
                <option key={key} value={key}>{text}</option>
              ))}
        </select>
      </label>
    );
  }
  if (def.kind === "multiselect") {
    const selected = Array.isArray(value) ? value.map(String) : [];
    const options: Array<{ key: string; text: string }> = def.relation
      ? relations[def.relation].map((option) => ({ key: String(option.value), text: option.label }))
      : Object.entries(def.options ?? {}).map(([key, text]) => ({ key, text }));
    const labelFor = (key: string) => options.find((option) => option.key === key)?.text ?? key;
    const update = (next: string[]) => onChange(coerceImportInput(def, next));
    return (
      <div className="space-y-1 sm:col-span-2">
        {label}
        <div className="flex flex-wrap items-center gap-2">
          {selected.map((key) => (
            <span key={key} className="inline-flex items-center gap-1 rounded-full border border-[var(--rp-line-strong)] bg-white px-2 py-0.5 text-[12px]">
              {labelFor(key)}
              <button
                type="button"
                aria-label={`إزالة ${labelFor(key)}`}
                className="text-[var(--rp-ink-500)] hover:text-[var(--rp-red-600)]"
                onClick={() => update(selected.filter((item) => item !== key))}
              >
                ×
              </button>
            </span>
          ))}
          <select
            className="h-8 rounded-[4px] border border-[var(--rp-line-strong)] bg-white px-2 text-[12px]"
            value=""
            onChange={(event) => {
              if (event.target.value && !selected.includes(event.target.value)) update([...selected, event.target.value]);
            }}
          >
            <option value="">إضافة…</option>
            {options.filter((option) => !selected.includes(option.key)).map((option) => (
              <option key={option.key} value={option.key}>{option.text}</option>
            ))}
          </select>
        </div>
      </div>
    );
  }
  if (def.kind === "textarea") {
    return (
      <label className="space-y-1 sm:col-span-2">
        {label}
        <Textarea
          className="min-h-[72px] rounded-[4px] border-[var(--rp-line-strong)] text-[13px]"
          value={value === undefined || value === null ? "" : String(value)}
          onChange={(event) => onChange(event.target.value)}
        />
      </label>
    );
  }
  if (def.kind === "list") {
    return (
      <label className="space-y-1 sm:col-span-2">
        {label}
        <ListInput def={def} value={value} onChange={onChange} />
      </label>
    );
  }
  return (
    <label className="space-y-1">
      {label}
      <Input
        type={def.kind === "number" ? "number" : def.kind === "date" ? "date" : "text"}
        step={def.kind === "number" ? "any" : undefined}
        dir={def.kind === "number" || def.kind === "date" || def.key.endsWith("Url") || def.key === "website" || def.key === "slug" ? "ltr" : undefined}
        className={inputClass}
        value={value === undefined || value === null ? "" : String(value)}
        onChange={(event) => onChange(coerceImportInput(def, event.target.value))}
      />
    </label>
  );
}
