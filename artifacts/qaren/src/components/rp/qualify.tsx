import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import type { ApplicantSituation, CardEligibility, CreditCard, EmployerType } from "@workspace/api-client-react";
import { UserRoundCheck } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { useSituation } from "@/hooks/use-situation";
import { APPLICANT_RESIDENCY_LABELS, EMPLOYER_TYPE_LABELS } from "@/lib/labels";
import { formatSAR } from "@/lib/format";
import { useCardEligibility } from "@/hooks/use-card-eligibility";
import { describeSituation, hiddenLine } from "@/lib/situation";
import { trackEvent } from "@/lib/analytics";
import "./qualify.css";
import { SALARY_QUESTIONS } from "@/lib/features";
import { COUNT, countAr } from "@/lib/names";

/**
 * «أتأهل لها» bar: asks for the visitor's situation once, then says how many
 * cards were hidden and lets the visitor show them again.
 */
export function QualifyBar({
  hiddenCount,
  showHidden,
  onShowHiddenChange,
  pending = false,
  scope = "القائمة",
}: {
  hiddenCount: number | null;
  showHidden: boolean;
  onShowHiddenChange: (v: boolean) => void;
  pending?: boolean;
  /** What the hidden cards are left out of, e.g. «الترتيب». */
  scope?: string;
}) {
  const { situation, syncError } = useSituation();
  const [open, setOpen] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  const asked = SALARY_QUESTIONS;
  const openSheet = () => {
    trackEvent("situation_opened", { set: !!situation });
    setOpen(true);
  };

  // The site does not ask about salary or situation (lib/features.ts): nothing is hidden, so there is no bar.
  if (!asked) return null;
  return (
    <section className="rp-qualify" data-testid="qualify-bar" aria-label="البطاقات التي تتأهل لها">
      <UserRoundCheck className="rp-qualify-icon" aria-hidden />
      {!situation ? (
        <div className="rp-qualify-body">
          <p className="rp-qualify-title">البطاقات التي تتأهل لها</p>
          <p className="rp-qualify-text">أخبرنا بوضعك مرة واحدة، ونخفي البطاقات التي لا تنطبق شروطها المنشورة عليك.</p>
        </div>
      ) : (
        <div className="rp-qualify-body">
          <p className="rp-qualify-title" data-testid="text-situation-summary">
            وضعك: {describeSituation(situation).join(" · ")}
          </p>
          {hiddenCount == null || pending ? (
            <p className="rp-qualify-text">نتحقق من شروط البطاقات…</p>
          ) : hiddenCount === 0 ? (
            <p className="rp-qualify-text" data-testid="text-hidden-none">لا توجد في {scope} بطاقة تستبعدك شروطها المنشورة.</p>
          ) : (
            <p className="rp-qualify-text" data-testid="text-hidden-count">
              {showHidden
                ? `أظهرنا ${countAr(hiddenCount, COUNT.card)} لا تنطبق شروطها عليك في قسم منفصل بعد النتائج، خارج الترتيب.`
                : `${hiddenLine(hiddenCount)}.`}{" "}
              <button
                type="button"
                className="rp-qualify-link"
                data-testid="button-toggle-hidden"
                onClick={() => {
                  trackEvent("eligibility_hidden_toggled", { show: !showHidden });
                  onShowHiddenChange(!showHidden);
                }}
              >
                {showHidden ? "أخفها" : "أظهرها"}
              </button>
            </p>
          )}
          <p className="rp-qualify-note">البطاقات التي لم يعلن البنك شرطاً منها تبقى ظاهرة، مع «تحقق من الشروط لدى البنك».</p>
          {syncError && <p className="rp-qualify-note" role="status">{syncError}</p>}
        </div>
      )}
      <button
        type="button"
        ref={opener}
        className={situation ? "btn-outline btn-sm rp-qualify-cta" : "btn-primary btn-sm rp-qualify-cta"}
        data-testid="button-open-situation"
        onClick={openSheet}
      >
        {situation ? "تعديل وضعك" : "حدّد وضعك"}
      </button>
      <SituationSheet open={open} onOpenChange={setOpen} openerRef={opener} />
    </section>
  );
}

type Choice<T> = { value: T; label: string };

const EMPLOYER_CHOICES: Choice<EmployerType | null>[] = [
  ...(Object.entries(EMPLOYER_TYPE_LABELS) as [EmployerType, string][]).map(([value, label]) => ({ value, label })),
  { value: null, label: "بدون إجابة" },
];

function Choices<T extends string | boolean | null>({
  name,
  legend,
  options,
  value,
  onChange,
}: {
  name: string;
  legend: string;
  options: Choice<T>[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <fieldset className="rp-qualify-field">
      <legend>{legend}</legend>
      <div className="rp-qualify-choices">
        {options.map((o) => (
          <label key={String(o.value)} className={value === o.value ? "is-on" : undefined}>
            <input
              type="radio"
              name={name}
              data-testid={`situation-${name}-${String(o.value)}`}
              checked={value === o.value}
              onChange={() => onChange(o.value)}
            />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function SituationSheet({
  open,
  onOpenChange,
  openerRef,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  openerRef?: RefObject<HTMLElement | null>;
}) {
  const saved = useSituation();
  const [draft, setDraft] = useState<ApplicantSituation>({});
  const [salaryText, setSalaryText] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const s = saved.situation ?? {};
    setDraft(s);
    setSalaryText(s.monthlySalary ? String(s.monthlySalary) : "");
    setError(null);
    // Re-seed only when the sheet opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const submit = () => {
    const salary = salaryText.trim() === "" ? null : Number(salaryText.replace(/[,،\s]/g, ""));
    if (salary != null && (!Number.isFinite(salary) || salary < 0 || salary > 1_000_000)) {
      setError("أدخل راتباً بالشهر بين 0 و1,000,000 ريال، أو اتركه فارغاً.");
      return;
    }
    saved.save({ ...draft, monthlySalary: salary });
    trackEvent("situation_saved", {});
    onOpenChange(false);
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        onCloseAutoFocus={(e) => {
          if (openerRef?.current) {
            e.preventDefault();
            openerRef.current.focus();
          }
        }}
        className="rp-public-portal max-h-[88dvh] overflow-auto rounded-t-[24px] p-0 sm:mx-auto sm:max-w-2xl"
      >
        <form
          dir="rtl"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <div className="sticky top-0 z-10 border-b border-[var(--rp-line)] bg-white px-5 pb-3 pt-3">
            <span className="mx-auto block h-1 w-10 rounded-full bg-[var(--rp-line-strong)]" />
            <SheetTitle className="mt-3 text-right text-[20px] font-bold">وضعك</SheetTitle>
            <SheetDescription className="text-right text-[14px] text-[var(--rp-ink-500)]">
              أجب عمّا تريد فقط. نحفظه على جهازك، وفي حسابك إذا سجّلت الدخول، ولا نرسله لأي بنك.
            </SheetDescription>
          </div>
          <div className="space-y-5 px-5 py-4">
            <Choices
              name="nationality"
              legend="الجنسية"
              value={draft.nationality ?? null}
              onChange={(v) => setDraft((d) => ({ ...d, nationality: v }))}
              options={[
                { value: "saudi", label: "سعودي" },
                { value: "resident", label: "مقيم" },
                { value: null, label: "بدون إجابة" },
              ]}
            />
            <Choices
              name="employer"
              legend="جهة العمل"
              value={draft.employer ?? null}
              onChange={(v) => setDraft((d) => ({ ...d, employer: v }))}
              options={EMPLOYER_CHOICES}
            />
            <Choices
              name="transfer"
              legend="هل تستطيع تحويل راتبك إلى البنك المُصدر؟"
              value={draft.canTransferSalary ?? null}
              onChange={(v) => setDraft((d) => ({ ...d, canTransferSalary: v }))}
              options={[
                { value: true, label: "نعم" },
                { value: false, label: "لا" },
                { value: null, label: "غير متأكد" },
              ]}
            />
            <label className="rp-qualify-field block">
              <span className="legend">راتبك الشهري (ريال)</span>
              <input
                inputMode="numeric"
                dir="ltr"
                data-testid="situation-salary"
                className="rp-qualify-input"
                value={salaryText}
                placeholder="اختياري"
                onChange={(e) => setSalaryText(e.target.value)}
              />
            </label>
            {error && <p className="text-[14px] font-semibold text-[var(--rp-red-600)]" role="alert">{error}</p>}
          </div>
          <div className="sticky bottom-0 flex gap-3 border-t border-[var(--rp-line)] bg-white px-5 py-3">
            {saved.situation && (
              <button
                type="button"
                className="btn-outline flex-1"
                data-testid="button-clear-situation"
                onClick={() => {
                  saved.clear();
                  onOpenChange(false);
                }}
              >
                مسح وضعي
              </button>
            )}
            <button type="submit" data-testid="button-save-situation" className="btn-primary flex-[2]">
              احفظ وطبّق
            </button>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}

/** Per-card marker: unknown → «تحقق من الشروط لدى البنك»; shown-but-ineligible → why. */
export function QualifyMark({ q }: { q?: CardEligibility | null }): ReactNode {
  if (!q || q.status === "eligible") return null;
  const ineligible = q.status === "ineligible";
  return (
    <p className={`rp-qualify-mark ${ineligible ? "is-out" : "is-unknown"}`} data-testid={`qualify-mark-${q.cardId}`}>
      <span className="rp-qualify-chip">{ineligible ? "لا تنطبق عليك" : "تحقق من الشروط لدى البنك"}</span>
      <span className="rp-qualify-why">{(ineligible ? q.failedAr : q.unknownAr).join("، ")}</span>
    </p>
  );
}

const NA = "غير معلن";

/** Card page: the published conditions at a glance, then what they mean for the visitor. */
/** `simple` (card page, Nov 2026): only the bank's published text and the one-line «does it apply to you» — the facts sit in the page's own rows. */
export function CardEligibilityBlock({ card, simple = false }: { card: CreditCard; simple?: boolean }) {
  const eligibility = useCardEligibility();
  const { situation } = useSituation();
  const [open, setOpen] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  const q = eligibility.active ? eligibility.byId.get(card.id) : undefined;
  const rows: [string, string][] = [
    ["الحد الأدنى للراتب", card.minSalary == null ? NA : formatSAR(card.minSalary)],
    ["تحويل الراتب", card.salaryTransferRequired == null ? NA : card.salaryTransferRequired ? "مطلوب" : "غير مطلوب"],
    ["من يمكنه التقديم", card.applicantResidency == null ? NA : APPLICANT_RESIDENCY_LABELS[card.applicantResidency]],
    ["جهات العمل المقبولة", card.employerTypes?.length ? card.employerTypes.map((e) => EMPLOYER_TYPE_LABELS[e]).join("، ") : NA],
  ];
  return (
    <div className={`rp-eligibility${simple ? " is-simple" : ""}`} data-testid="card-eligibility">
      {!simple && <dl className="rp-eligibility-grid">
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd className={value === NA ? "is-na" : undefined}>{value}</dd>
          </div>
        ))}
      </dl>}
      {card.eligibilityAr && <p className="rp-eligibility-text">{simple ? "شروط البنك: " : "كما نشرها البنك: "}{card.eligibilityAr}</p>}
      {SALARY_QUESTIONS && <div className="rp-eligibility-you" data-testid="card-eligibility-you">
        {!situation ? (
          <p>{simple ? "تنطبق عليك شروطها؟" : "حدّد وضعك مرة واحدة لنقول لك إن كانت شروطها المنشورة تنطبق عليك."}</p>
        ) : !q ? (
          <p>نتحقق من الشروط لوضعك…</p>
        ) : q.status === "eligible" ? (
          <p className="is-ok">لوضعك ({describeSituation(situation).join(" · ")}): تنطبق عليك شروطها المنشورة. القرار النهائي للبنك.</p>
        ) : q.status === "ineligible" ? (
          <p className="is-out">لا تنطبق عليك: {q.failedAr.join("، ")}.</p>
        ) : (
          <p className="is-unknown">تحقق من الشروط لدى البنك: {q.unknownAr.join("، ")}.</p>
        )}
        <button type="button" ref={opener} className="rp-qualify-link" data-testid="button-open-situation" onClick={() => setOpen(true)}>
          {situation ? "تعديل وضعك" : "حدّد وضعك"}
        </button>
      </div>}
      {SALARY_QUESTIONS && <SituationSheet open={open} onOpenChange={setOpen} openerRef={opener} />}
    </div>
  );
}
