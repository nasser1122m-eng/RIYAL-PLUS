import * as React from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useRequestContentImageUploadUrl } from "@workspace/api-client-react";
import { ImagePlus, Loader2, Trash2, UploadCloud } from "lucide-react";
import { motionTiming } from "@/lib/motion";

export type EntityFormValue =
  string | number | boolean | null | string[] | number[];

export interface EntityFormOption {
  value: string | number;
  label: string;
}

export interface EntityFormField {
  name: string;
  label: string;
  testId?: string;
  kind:
    | "text"
    | "textarea"
    | "number"
    | "boolean"
    | "select"
    | "multiselect"
    | "checkboxGroup"
    | "stringList"
    | "date"
    | "color"
    | "image";
  section: string;
  required?: boolean;
  nullable?: boolean;
  options?: EntityFormOption[];
  valueType?: "string" | "number";
  step?: string;
  altName?: string;
  /** One short line under the control explaining what to enter. */
  hint?: string;
}

export type EntityFormValues = Record<string, EntityFormValue>;

interface EntityFormProps {
  fields: EntityFormField[];
  initialValues: EntityFormValues;
  onSubmit: (values: EntityFormValues) => void | Promise<void>;
  pending: boolean;
  errorText?: string | null;
  submitTestId?: string;
  primaryFieldNames?: string[];
  intro?: React.ReactNode;
  submitLabel?: string;
  /** Persist a changed image immediately for an existing record. New records stage it until form submit. */
  onImageChange?: (fieldName: string, imageUrl: string | null) => Promise<void>;
}

const controlClass =
  "w-full rounded-[4px] border border-[var(--rp-line-strong)] bg-white px-3 text-[15px] outline-none focus:ring-2 focus:ring-[var(--rp-green-500)] focus:ring-offset-2";

export function EntityForm({
  fields,
  initialValues,
  onSubmit,
  pending,
  errorText,
  submitTestId = "button-save-entity",
  primaryFieldNames,
  intro,
  submitLabel = "حفظ",
  onImageChange,
}: EntityFormProps) {
  const reduceMotion = useReducedMotion();
  const [values, setValues] = React.useState<EntityFormValues>(initialValues);
  const [uploadPending, setUploadPending] = React.useState(false);

  const primary = primaryFieldNames
    ? fields.filter((field) => primaryFieldNames.includes(field.name))
    : fields;
  const advanced = primaryFieldNames
    ? fields.filter((field) => !primaryFieldNames.includes(field.name))
    : [];

  const setValue = (name: string, value: EntityFormValue) => {
    setValues((current) => ({ ...current, [name]: value }));
  };

  return (
    <form
      className="space-y-6 pt-2"
      onSubmit={(event) => {
        event.preventDefault();
        void onSubmit(values);
      }}
    >
      {intro}
      {Array.from(new Set(primary.map((field) => field.section))).map((section) => (
        <fieldset
          key={section}
          className="grid gap-4 border-t border-[var(--rp-line)] pt-4 sm:grid-cols-2"
        >
          <legend className="col-span-full px-1 text-[13px] font-semibold text-[var(--rp-ink-500)]">
            {section}
          </legend>
          {primary
            .filter((field) => field.section === section)
            .map((field) => (
              <FieldControl
                key={field.name}
                field={field}
                value={values[field.name]}
                onChange={(value) => setValue(field.name, value)}
                altValue={field.altName ? values[field.altName] : undefined}
                onAltChange={
                  field.altName
                    ? (value) => setValue(field.altName!, value)
                    : undefined
                }
                onUploadStart={() => setUploadPending(true)}
                onUploadEnd={() => setUploadPending(false)}
                onImageChange={onImageChange}
              />
            ))}
        </fieldset>
      ))}
      {advanced.length > 0 && (
        <details className="border border-[var(--rp-line)] px-4 py-3">
          <summary className="cursor-pointer text-[15px] font-semibold text-[var(--rp-green-700)]">
            تفاصيل إضافية (اختيارية)
          </summary>
          <div className="mt-4 space-y-5">
            {Array.from(new Set(advanced.map((field) => field.section))).map((section) => (
              <fieldset key={section} className="grid gap-4 border-t border-[var(--rp-line)] pt-4 sm:grid-cols-2">
                <legend className="px-1 text-[13px] font-semibold text-[var(--rp-ink-500)]">{section}</legend>
                {advanced.filter((field) => field.section === section).map((field) => (
                  <FieldControl
                    key={field.name}
                    field={field}
                    value={values[field.name]}
                    onChange={(value) => setValue(field.name, value)}
                    altValue={field.altName ? values[field.altName] : undefined}
                    onAltChange={field.altName ? (value) => setValue(field.altName!, value) : undefined}
                    onUploadStart={() => setUploadPending(true)}
                    onUploadEnd={() => setUploadPending(false)}
                    onImageChange={onImageChange}
                  />
                ))}
              </fieldset>
            ))}
          </div>
        </details>
      )}

      <AnimatePresence initial={false}>
        {errorText ? (
          <motion.p
            key="entity-form-error"
            role="alert"
            initial={reduceMotion ? false : { opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduceMotion ? undefined : { opacity: 0, y: -4 }}
            transition={{ duration: motionTiming.fast }}
            className="border border-[var(--rp-red-600)] p-3 text-sm text-[var(--rp-red-600)]"
          >
            {errorText}
          </motion.p>
        ) : null}
      </AnimatePresence>

      <button
        data-testid={submitTestId}
        type="submit"
        className="btn-primary w-full"
        disabled={pending || uploadPending}
      >
        {uploadPending
          ? "جارٍ رفع الصورة..."
          : pending
            ? "جارٍ الحفظ..."
            : submitLabel}
      </button>
    </form>
  );
}

function FieldControl({
  field,
  value,
  onChange,
  altValue,
  onAltChange,
  onUploadStart,
  onUploadEnd,
  onImageChange,
}: {
  field: EntityFormField;
  value: EntityFormValue | undefined;
  onChange: (value: EntityFormValue) => void;
  altValue?: EntityFormValue;
  onAltChange?: (value: EntityFormValue) => void;
  onUploadStart?: () => void;
  onUploadEnd?: () => void;
  onImageChange?: (fieldName: string, imageUrl: string | null) => Promise<void>;
}) {
  const testId = field.testId ?? `input-${field.name}`;
  const wrapperClass =
    field.kind === "textarea" ||
    field.kind === "stringList" ||
    field.kind === "multiselect" ||
    field.kind === "checkboxGroup" ||
    field.kind === "image"
      ? "sm:col-span-2"
      : "";

  if (field.kind === "image") {
    return (
      <ImageUploadControl
        field={field}
        value={value}
        onChange={onChange}
        altValue={altValue}
        onAltChange={onAltChange}
        onUploadStart={onUploadStart!}
        onUploadEnd={onUploadEnd!}
        onImageChange={onImageChange}
      />
    );
  }

  return (
    <div className={wrapperClass}>
      <label
        htmlFor={testId}
        className="mb-1.5 block text-[14px] font-semibold text-[var(--rp-ink-900)]"
      >
        {field.label}
      </label>

      {field.kind === "boolean" && field.nullable ? (
        <select
          id={testId}
          data-testid={testId}
          value={value == null ? "" : String(value)}
          onChange={(event) =>
            onChange(
              event.target.value === "" ? null : event.target.value === "true",
            )
          }
          className={`${controlClass} h-11`}
        >
          <option value="">غير محدد</option>
          <option value="true">نعم</option>
          <option value="false">لا</option>
        </select>
      ) : field.kind === "boolean" ? (
        <label
          htmlFor={testId}
          className="flex h-11 items-center gap-3 rounded-[4px] border border-[var(--rp-line-strong)] px-3"
        >
          <input
            id={testId}
            data-testid={testId}
            type="checkbox"
            checked={Boolean(value)}
            onChange={(event) => onChange(event.target.checked)}
            className="h-5 w-5 accent-[var(--rp-green-600)]"
          />
          <span className="text-sm">نعم</span>
        </label>
      ) : field.kind === "select" ? (
        <select
          id={testId}
          data-testid={testId}
          required={field.required}
          value={value == null ? "" : String(value)}
          onChange={(event) => {
            if (!event.target.value && field.nullable) {
              onChange(null);
            } else {
              onChange(
                field.valueType === "number"
                  ? Number(event.target.value)
                  : event.target.value,
              );
            }
          }}
          className={`${controlClass} h-11`}
        >
          {(field.nullable || !field.required) && <option value="">—</option>}
          {field.options?.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      ) : field.kind === "checkboxGroup" ? (
        <fieldset id={testId} className="grid gap-2 sm:grid-cols-2" data-testid={testId}>
          <legend className="mb-2 text-[14px] font-semibold text-[var(--rp-ink-900)]">{field.label}</legend>
          {field.options?.map((option) => (
            <label key={option.value} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={Array.isArray(value) && value.map(String).includes(String(option.value))}
                onChange={(event) => {
                  const previous = Array.isArray(value) ? value : [];
                  onChange((event.target.checked
                    ? [...previous, option.value]
                    : previous.filter((item) => String(item) !== String(option.value))) as string[] | number[]);
                }}
                className="h-4 w-4 accent-[var(--rp-green-600)]"
              />
              {option.label}
            </label>
          ))}
        </fieldset>
      ) : field.kind === "multiselect" ? (
        <select
          id={testId}
          data-testid={testId}
          multiple
          required={field.required}
          value={(Array.isArray(value) ? value : []).map(String)}
          onChange={(event) => {
            const selected = Array.from(
              event.target.selectedOptions,
              (option) =>
                field.valueType === "number"
                  ? Number(option.value)
                  : option.value,
            );
            onChange(selected as string[] | number[]);
          }}
          className={`${controlClass} min-h-28 py-2`}
        >
          {field.options?.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      ) : field.kind === "textarea" || field.kind === "stringList" ? (
        <textarea
          id={testId}
          data-testid={testId}
          required={field.required}
          rows={field.kind === "stringList" ? 4 : 3}
          value={
            field.kind === "stringList" && Array.isArray(value)
              ? value.join("\n")
              : String(value ?? "")
          }
          onChange={(event) =>
            onChange(
              field.kind === "stringList"
                ? event.target.value
                    .split("\n")
                    .map((item) => item.trim())
                    .filter(Boolean)
                : event.target.value || (field.nullable ? null : ""),
            )
          }
          className={`${controlClass} py-2`}
        />
      ) : field.kind === "number" ? (
        <input
          id={testId}
          data-testid={testId}
          type="number"
          dir="ltr"
          inputMode="decimal"
          step={field.step ?? "any"}
          required={field.required}
          value={value == null ? "" : String(value)}
          onChange={(event) =>
            onChange(
              event.target.value === ""
                ? field.nullable
                  ? null
                  : ""
                : Number(event.target.value),
            )
          }
          className={`${controlClass} h-11 text-left`}
        />
      ) : field.kind === "date" ? (
        <input
          id={testId}
          data-testid={testId}
          type="datetime-local"
          dir="ltr"
          required={field.required}
          value={typeof value === "string" ? value.slice(0, 16) : ""}
          onChange={(event) =>
            onChange(
              event.target.value
                ? new Date(event.target.value).toISOString()
                : null,
            )
          }
          className={`${controlClass} h-11 text-left`}
        />
      ) : field.kind === "color" ? (
        <div className="flex items-center gap-2">
          <span
            aria-hidden
            className="h-11 w-11 shrink-0 rounded-[4px] border border-[var(--rp-line-strong)]"
            style={{ backgroundColor: String(value || "transparent") }}
          />
          <input
            id={testId}
            data-testid={testId}
            type="text"
            dir="ltr"
            required={field.required}
            value={String(value ?? "")}
            onChange={(event) => onChange(event.target.value)}
            className={`${controlClass} h-11 text-left`}
          />
        </div>
      ) : (
        <input
          id={testId}
          data-testid={testId}
          type="text"
          required={field.required}
          value={String(value ?? "")}
          onChange={(event) =>
            onChange(event.target.value || (field.nullable ? null : ""))
          }
          className={`${controlClass} h-11`}
        />
      )}
      {field.hint && (
        <p className="mt-1 text-[13px] text-[var(--rp-ink-500)]">{field.hint}</p>
      )}
    </div>
  );
}

function ImageUploadControl({
  field,
  value,
  onChange,
  altValue,
  onAltChange,
  onUploadStart,
  onUploadEnd,
  onImageChange,
}: {
  field: EntityFormField;
  value: EntityFormValue | undefined;
  onChange: (value: EntityFormValue) => void;
  altValue?: EntityFormValue;
  onAltChange?: (value: EntityFormValue) => void;
  onUploadStart: () => void;
  onUploadEnd: () => void;
  onImageChange?: (fieldName: string, imageUrl: string | null) => Promise<void>;
}) {
  const reduceMotion = useReducedMotion();
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [uploading, setUploading] = React.useState(false);
  const requestUpload = useRequestContentImageUploadUrl();

  const handleFile = async (file: File) => {
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setError("يجب أن تكون الصورة بصيغة JPEG أو PNG أو WEBP");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("يجب ألا يتجاوز حجم الصورة 5 ميجابايت");
      return;
    }

    setError(null);
    setNotice(null);
    setUploading(true);
    onUploadStart();

    try {
      const res = await requestUpload.mutateAsync({
        data: {
          name: file.name,
          size: file.size,
          contentType: file.type as any,
        },
      });

      const putRes = await fetch(res.uploadURL, {
        method: "PUT",
        body: file,
        headers: {
          "Content-Type": file.type,
        },
      });

      if (!putRes.ok) {
        throw new Error("فشل الرفع");
      }

      await onImageChange?.(field.name, res.imageUrl);
      onChange(res.imageUrl);
      setNotice(onImageChange ? "تم حفظ صورة البطاقة" : "تم رفع الصورة؛ احفظ النموذج لتظهر على الموقع");
    } catch (err) {
      setError("لم تُحفظ الصورة على البطاقة. يرجى المحاولة مرة أخرى.");
    } finally {
      setUploading(false);
      onUploadEnd();
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const removeImage = async () => {
    setError(null);
    setNotice(null);
    setUploading(true);
    onUploadStart();
    try {
      await onImageChange?.(field.name, null);
      onChange(field.nullable ? null : "");
      setNotice(onImageChange ? "تمت إزالة الصورة من البطاقة" : "احفظ النموذج لإزالة الصورة من الموقع");
    } catch {
      setError("لم تُزل الصورة من البطاقة. يرجى المحاولة مرة أخرى.");
    } finally {
      setUploading(false);
      onUploadEnd();
    }
  };

  const imageUrl = typeof value === "string" ? value : "";

  return (
    <div className="sm:col-span-2 space-y-3 rounded-md border border-[var(--rp-line)] p-4 bg-[var(--rp-surface-2)]/30">
      <div className="flex flex-col sm:flex-row gap-6">
        <div className="flex-1 space-y-4">
          <div>
            <label className="block text-[14px] font-semibold text-[var(--rp-ink-900)] mb-2">
              {field.label}
            </label>
            <div className="flex items-center gap-3">
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                ref={fileInputRef}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleFile(file);
                }}
              />
              {imageUrl ? (
                <>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploading}
                    className="btn-secondary h-9 text-[13px] px-3 gap-2 inline-flex items-center"
                  >
                    <UploadCloud className="h-4 w-4" /> تغيير الصورة
                  </button>
                  <button
                    type="button"
                    onClick={() => void removeImage()}
                    disabled={uploading}
                    className="h-9 px-3 gap-2 inline-flex items-center text-[var(--rp-red-600)] hover:bg-[#FDECEA] rounded-[4px] text-[13px] font-semibold transition-colors"
                  >
                    <Trash2 className="h-4 w-4" /> إزالة
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploading}
                  className="btn-primary h-9 text-[13px] px-3 gap-2 inline-flex items-center"
                >
                  <ImagePlus className="h-4 w-4" /> اختيار صورة
                </button>
              )}
              {uploading && (
                <span className="text-[13px] text-[var(--rp-ink-500)] flex items-center gap-1.5 font-medium">
                  <Loader2 className="h-4 w-4 animate-spin" /> جاري الرفع...
                </span>
              )}
            </div>
            <AnimatePresence initial={false}>
              {error && (
                <motion.p
                  key="image-upload-error"
                  role="alert"
                  initial={reduceMotion ? false : { opacity: 0, y: -3 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduceMotion ? undefined : { opacity: 0, y: -3 }}
                  transition={{ duration: motionTiming.fast }}
                  className="mt-2 text-[13px] text-[var(--rp-red-600)] font-medium"
                >
                  {error}
                </motion.p>
              )}
              {notice && (
                <motion.p
                  key="image-upload-notice"
                  role="status"
                  initial={reduceMotion ? false : { opacity: 0, y: -3 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduceMotion ? undefined : { opacity: 0, y: -3 }}
                  transition={{ duration: motionTiming.fast }}
                  className="mt-2 text-[13px] text-[var(--rp-green-700)] font-medium"
                >
                  {notice}
                </motion.p>
              )}
            </AnimatePresence>
          </div>

          {field.altName && onAltChange && (
            <div className="pt-2 border-t border-[var(--rp-line)]">
              <label className="block text-[13px] font-semibold mb-1.5 text-[var(--rp-ink-900)]">
                النص البديل (Alt Text)
              </label>
              <input
                type="text"
                value={String(altValue ?? "")}
                onChange={(e) => onAltChange(e.target.value)}
                placeholder="وصف الصورة لمحركات البحث والمكفوفين"
                className="w-full rounded-[4px] border border-[var(--rp-line-strong)] bg-white px-3 h-10 text-[14px] outline-none focus:ring-2 focus:ring-[var(--rp-green-500)] focus:ring-offset-1"
              />
            </div>
          )}
        </div>

        <div className="shrink-0 flex items-center justify-center">
          <div className="w-full max-w-[380px] aspect-[1.586/1] rounded-md border border-[var(--rp-line)] bg-white flex items-center justify-center overflow-hidden p-2">
            {imageUrl ? (
              <motion.img
                key={imageUrl}
                src={imageUrl}
                alt=""
                initial={reduceMotion ? false : { opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: motionTiming.base, ease: motionTiming.easeOut }}
                className="w-full h-full object-contain"
              />
            ) : (
              <div className="text-center text-[var(--rp-ink-300)]">
                <ImagePlus className="h-8 w-8 mx-auto mb-1 opacity-50" />
                <span className="text-[11px] font-medium">بدون صورة</span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
