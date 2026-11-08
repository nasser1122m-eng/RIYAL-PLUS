import * as React from "react";
import { motion, useReducedMotion } from "framer-motion";
import { useQueryClient } from "@tanstack/react-query";
import {
  getGetCardQueryKey,
  getGetHomeQueryKey,
  getListCardsQueryKey,
  useCreateCard,
  useListBanks,
  useUpdateCard,
  type CreditCard,
  type CreditCardInput,
  type CreditCardUpdate,
  type EarnRates,
} from "@workspace/api-client-react";
import {
  EntityForm,
  type EntityFormField,
  type EntityFormValues,
} from "@/components/admin/entity-form";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  CARD_CATEGORY_LABELS,
  CARD_NETWORK_LABELS,
  CARD_STATUS_LABELS,
  CARD_TYPE_LABELS,
  CARD_TIER_LABELS,
  APPLICANT_RESIDENCY_LABELS,
  EMPLOYER_TYPE_LABELS,
} from "@/lib/labels";
import { useToast } from "@/hooks/use-toast";
import { fadeUp, fadeUpTransition } from "@/lib/motion";

const earnRateLabels: Record<keyof EarnRates, string> = {
  dining: "المطاعم",
  travel: "السفر",
  groceries: "البقالة",
  fuel: "الوقود",
  online: "التسوق الإلكتروني",
  shopping: "التسوق",
  international: "المشتريات الدولية",
  other: "أخرى",
};

const options = (labels: Record<string, string>) =>
  Object.entries(labels).map(([value, label]) => ({ value, label }));

interface CardFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Card to edit, or null to create a new one. */
  card: CreditCard | null;
  /** Called after a successful create or update (the dialog closes itself). */
  onSaved?: (card: CreditCard) => void;
}

const QUICK_FIELDS = ["bankId", "nameAr", "categories", "annualFee", "minSalary", "foreignTxFee"];

/**
 * The single add/edit form for cards, shared by the cards list and record view.
 */
export function CardFormDialog({
  open,
  onOpenChange,
  card: editing,
  onSaved,
}: CardFormDialogProps) {
  const reduceMotion = useReducedMotion();
  const { data: banks } = useListBanks();
  const create = useCreateCard();
  const update = useUpdateCard();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [errorText, setErrorText] = React.useState<string | null>(null);
  const [formSession, setFormSession] = React.useState(0);

  React.useEffect(() => {
    if (open) setErrorText(null);
  }, [open, editing?.id]);

  const handleDialogOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) setFormSession((session) => session + 1);
    onOpenChange(nextOpen);
  };
  const closeDialog = () => handleDialogOpenChange(false);

  const fields: EntityFormField[] = [
    {
      name: "slug",
      label: "Slug",
      kind: "text",
      section: "الأساسيات",
      required: true,
    },
    {
      name: "bankId",
      label: "البنك",
      kind: "select",
      section: "الأساسيات",
      required: true,
      valueType: "number",
      options:
        banks?.map((bank) => ({ value: bank.id, label: bank.nameAr })) ?? [],
    },
    {
      name: "nameAr",
      label: "الاسم بالعربية",
      kind: "text",
      section: "الأساسيات",
      required: true,
    },
    {
      name: "nameEn",
      label: "الاسم بالإنجليزية",
      kind: "text",
      section: "الأساسيات",
      nullable: true,
    },
    {
      name: "imageUrl",
      label: "صورة البطاقة",
      kind: "image",
      section: "الأساسيات",
      nullable: true,
      altName: "imageAltAr",
    },
    {
      name: "network",
      label: "الشبكة",
      kind: "select",
      section: "الأساسيات",
      nullable: true,
      options: options(CARD_NETWORK_LABELS),
    },
    {
      name: "tier",
      label: "الفئة",
      kind: "select",
      section: "الأساسيات",
      nullable: true,
      options: options(CARD_TIER_LABELS),
    },
    {
      name: "cardType",
      label: "نوع البطاقة",
      kind: "select",
      section: "الأساسيات",
      options: options(CARD_TYPE_LABELS),
    },
    {
      name: "status",
      label: "حالة البطاقة",
      kind: "select",
      section: "النشر",
      options: options(CARD_STATUS_LABELS),
    },
    {
      name: "cardArtColor",
      label: "لون البطاقة",
      kind: "color",
      section: "الأساسيات",
      required: true,
    },
    {
      name: "annualFee",
      label: "الرسوم السنوية",
      kind: "number",
      section: "الرسوم",
      nullable: true,
    },
    {
      name: "firstYearFree",
      label: "السنة الأولى مجاناً",
      kind: "boolean",
      section: "الرسوم",
    },
    {
      name: "minSalary",
      label: "الحد الأدنى للراتب",
      kind: "number",
      section: "الرسوم",
      nullable: true,
    },
    {
      name: "salaryTransferRequired",
      label: "يشترط تحويل الراتب (غير محدد = غير معلن)",
      kind: "boolean",
      section: "الأهلية",
      nullable: true,
    },
    {
      name: "applicantResidency",
      label: "من يمكنه التقديم (— = غير معلن)",
      kind: "select",
      section: "الأهلية",
      nullable: true,
      options: options(APPLICANT_RESIDENCY_LABELS),
    },
    {
      name: "employerTypes",
      label: "جهات العمل المقبولة (لا شيء = غير معلن)",
      kind: "checkboxGroup",
      section: "الأهلية",
      options: options(EMPLOYER_TYPE_LABELS),
    },
    {
      name: "foreignTxFee",
      label: "رسوم العملات الأجنبية (%)",
      kind: "number",
      section: "الرسوم",
      nullable: true,
    },
    {
      name: "cashbackRate",
      label: "نسبة الكاش باك",
      kind: "number",
      section: "المكافآت",
      nullable: true,
    },
    {
      name: "cashbackMaxMonthly",
      label: "حد الكاش باك الشهري",
      kind: "number",
      section: "المكافآت",
      nullable: true,
    },
    {
      name: "pointsProgram",
      label: "برنامج النقاط",
      kind: "text",
      section: "المكافآت",
      nullable: true,
    },
    {
      name: "pointsPerRiyal",
      label: "النقاط لكل ريال",
      kind: "number",
      section: "المكافآت",
      nullable: true,
    },
    {
      name: "pointValueSar",
      label: "قيمة النقطة بالريال",
      kind: "number",
      section: "المكافآت",
      nullable: true,
    },
    {
      name: "milesProgram",
      label: "برنامج الأميال",
      kind: "text",
      section: "المكافآت",
      nullable: true,
    },
    {
      name: "milesPerRiyal",
      label: "الأميال لكل ريال",
      kind: "number",
      section: "المكافآت",
      nullable: true,
    },
    {
      name: "welcomeBonusAr",
      label: "المكافأة الترحيبية",
      kind: "textarea",
      section: "المكافآت",
      nullable: true,
    },
    {
      name: "currentOfferAr",
      label: "العرض الحالي",
      kind: "textarea",
      section: "المكافآت",
      nullable: true,
    },
    ...Object.entries(earnRateLabels).map(([name, label]): EntityFormField => ({
      name: `earnRates.${name}`,
      label: `معدل ${label}`,
      kind: "number",
      section: "معدلات الكسب",
      nullable: true,
    })),
    {
      name: "loungeAccess",
      label: "دخول صالات المطارات",
      kind: "boolean",
      section: "المزايا",
    },
    {
      name: "loungeVisitsPerYear",
      label: "زيارات الصالات سنوياً",
      kind: "number",
      section: "المزايا",
      nullable: true,
    },
    {
      name: "benefitsAr",
      label: "المزايا (واحدة في كل سطر)",
      kind: "stringList",
      section: "المزايا",
    },
    {
      name: "travelBenefitsAr",
      label: "مزايا السفر",
      kind: "stringList",
      section: "المزايا",
    },
    {
      name: "insuranceBenefitsAr",
      label: "مزايا التأمين",
      kind: "stringList",
      section: "المزايا",
    },
    {
      name: "additionalCardFee",
      label: "رسوم البطاقة الإضافية",
      kind: "number",
      section: "المزايا",
      nullable: true,
    },
    {
      name: "cashWithdrawalFeeAr",
      label: "رسوم السحب النقدي",
      kind: "text",
      section: "المزايا",
      nullable: true,
    },
    {
      name: "installmentAr",
      label: "برامج التقسيط",
      kind: "textarea",
      section: "المزايا",
      nullable: true,
    },
    {
      name: "purchaseProtectionAr",
      label: "حماية المشتريات",
      kind: "textarea",
      section: "المزايا",
      nullable: true,
    },
    {
      name: "travelInsuranceAr",
      label: "تأمين السفر",
      kind: "textarea",
      section: "المزايا",
      nullable: true,
    },
    {
      name: "applePay",
      label: "يدعم Apple Pay",
      kind: "boolean",
      section: "المزايا",
      nullable: true,
    },
    {
      name: "samsungPay",
      label: "يدعم Samsung Pay",
      kind: "boolean",
      section: "المزايا",
      nullable: true,
    },
    {
      name: "digitalWalletsAr",
      label: "المحافظ الرقمية",
      kind: "stringList",
      section: "المزايا",
    },
    {
      name: "eligibilityAr",
      label: "شروط الأهلية",
      kind: "textarea",
      section: "المحتوى",
      nullable: true,
    },
    {
      name: "limitationsAr",
      label: "القيود (واحدة في كل سطر)",
      kind: "stringList",
      section: "المحتوى",
    },
    {
      name: "categories",
      label: "تصنيفات البطاقة",
      kind: "checkboxGroup",
      section: "المحتوى",
      required: true,
      options: options(CARD_CATEGORY_LABELS),
    },
    {
      name: "isIslamic",
      label: "متوافقة مع الشريعة",
      kind: "boolean",
      section: "المحتوى",
    },
    {
      name: "summaryAr",
      label: "الملخص",
      kind: "textarea",
      section: "المحتوى",
    },
    {
      name: "prosAr",
      label: "الإيجابيات",
      kind: "stringList",
      section: "المحتوى",
    },
    {
      name: "consAr",
      label: "السلبيات",
      kind: "stringList",
      section: "المحتوى",
    },
    { name: "rating", label: "التقييم", kind: "number", section: "النشر" },
    {
      name: "popularityScore",
      label: "درجة الشعبية",
      kind: "number",
      section: "النشر",
    },
    {
      name: "termsUrl",
      label: "رابط الشروط والأحكام",
      kind: "text",
      section: "المصدر",
      nullable: true,
    },
    {
      name: "applyUrl",
      label: "رابط التقديم الرسمي للبطاقة",
      kind: "text",
      section: "المصدر",
      nullable: true,
      hint: "صفحة البطاقة أو طلب التقديم على موقع البنك (يبدأ بـ https://). يفتحه زر «قدّم الآن»؛ إن تُرك فارغاً يُفتح موقع البنك.",
    },
  ];

  const submit = (values: EntityFormValues) => {
    setErrorText(null);
    if (!Array.isArray(values.categories) || values.categories.length === 0) {
      setErrorText("اختر تصنيفاً واحداً على الأقل.");
      return;
    }
    const applyUrl = typeof values.applyUrl === "string" ? values.applyUrl.trim() : "";
    if (applyUrl && !/^https?:\/\/[^\s/]+\.[^\s]+$/i.test(applyUrl)) {
      setErrorText("رابط التقديم يجب أن يكون رابطاً كاملاً يبدأ بـ https://");
      return;
    }
    const earnRateKeys = Object.keys(earnRateLabels);
    const knownRates = earnRateKeys.filter((key) => values[`earnRates.${key}`] != null);
    if (knownRates.length > 0 && knownRates.length !== earnRateKeys.length) {
      setErrorText("أدخل معدلات الكسب لجميع الفئات أو اتركها كلها فارغة حتى لا تُحسب قيمة غير معروفة صفراً.");
      return;
    }
    const earnRates = knownRates.length === earnRateKeys.length
      ? Object.fromEntries(earnRateKeys.map((key) => [
          key, values[`earnRates.${key}`],
        ])) as unknown as EarnRates
      : null;
    const dataValues = { ...values };
    Object.keys(earnRateLabels).forEach(
      (key) => delete dataValues[`earnRates.${key}`],
    );
    // No ticked employer type means the bank has not published one: store «غير معلن», never "accepts nobody".
    const employerTypes = Array.isArray(values.employerTypes) && values.employerTypes.length ? values.employerTypes : null;
    const payload = { ...dataValues, earnRates, employerTypes, applyUrl: applyUrl || null };
    const callbacks = {
      onSuccess: (saved: CreditCard) => {
        void queryClient.invalidateQueries({ queryKey: getListCardsQueryKey() });
        void queryClient.invalidateQueries({ queryKey: ["/api/admin/cards"] });
        void queryClient.invalidateQueries({ queryKey: getGetHomeQueryKey() });
        void queryClient.invalidateQueries({ queryKey: getGetCardQueryKey(saved.slug) });
        if (editing && editing.slug !== saved.slug)
          void queryClient.invalidateQueries({ queryKey: getGetCardQueryKey(editing.slug) });
        toast({
          description: editing ? "تم تعديل البطاقة" : "تمت إضافة البطاقة",
        });
        closeDialog();
        onSaved?.(saved);
      },
      onError: (error: Error) => setErrorText(error.message),
    };
    if (editing) {
      update.mutate(
        { id: editing.id, data: payload as unknown as CreditCardUpdate },
        callbacks,
      );
    } else {
      create.mutate({ data: payload as unknown as CreditCardInput }, callbacks);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleDialogOpenChange}>
      <DialogContent
        dir="rtl"
        className="max-h-[90vh] max-w-4xl overflow-y-auto rounded-[4px] border-[var(--rp-line)] shadow-none"
      >
        <motion.div
          variants={fadeUp}
          initial={reduceMotion ? false : "hidden"}
          animate="visible"
          transition={fadeUpTransition}
        >
          <DialogHeader>
            <DialogTitle>{editing ? "تعديل بطاقة" : "إضافة بطاقة"}</DialogTitle>
          </DialogHeader>
          <EntityForm
            key={`${editing?.id ?? "new"}-${formSession}`}
            fields={fields}
            initialValues={cardValues(editing)}
            onSubmit={submit}
            pending={create.isPending || update.isPending}
            errorText={errorText}
            primaryFieldNames={QUICK_FIELDS}
            intro={
              <p className="text-sm leading-6 text-[var(--rp-ink-700)]">
                أدخل معلومات البطاقة واحفظها مباشرة. اترك أي معلومة غير متاحة فارغة؛ لا تُحتسب كأنها صفر.
              </p>
            }
            submitLabel={editing ? "حفظ التعديلات" : "إضافة البطاقة"}
          />
        </motion.div>
      </DialogContent>
    </Dialog>
  );
}

function cardValues(card: CreditCard | null): EntityFormValues {
  const earnRates = card?.earnRates;
  return {
    slug: card?.slug ?? `card-${crypto.randomUUID().slice(0, 12)}`,
    bankId: card?.bankId ?? "",
    nameAr: card?.nameAr ?? "",
    nameEn: card?.nameEn ?? null,
    imageUrl: card?.imageUrl ?? null,
    imageAltAr: card?.imageAltAr ?? null,
    network: card?.network ?? null,
    tier: card?.tier ?? null,
    cardArtColor: card?.cardArtColor ?? "#0D6A48",
    cardType: card?.cardType ?? "credit",
    status: card?.status ?? "active",
    annualFee: card?.annualFee ?? null,
    firstYearFree: card?.firstYearFree ?? false,
    minSalary: card?.minSalary ?? null,
    cashbackRate: card?.cashbackRate ?? null,
    cashbackMaxMonthly: card?.cashbackMaxMonthly ?? null,
    pointsProgram: card?.pointsProgram ?? null,
    pointsPerRiyal: card?.pointsPerRiyal ?? null,
    pointValueSar: card?.pointValueSar ?? null,
    milesProgram: card?.milesProgram ?? null,
    milesPerRiyal: card?.milesPerRiyal ?? null,
    loungeAccess: card?.loungeAccess ?? false,
    loungeVisitsPerYear: card?.loungeVisitsPerYear ?? null,
    foreignTxFee: card?.foreignTxFee ?? null,
    benefitsAr: card?.benefitsAr ?? [],
    travelBenefitsAr: card?.travelBenefitsAr ?? [],
    insuranceBenefitsAr: card?.insuranceBenefitsAr ?? [],
    additionalCardFee: card?.additionalCardFee ?? null,
    cashWithdrawalFeeAr: card?.cashWithdrawalFeeAr ?? null,
    installmentAr: card?.installmentAr ?? null,
    purchaseProtectionAr: card?.purchaseProtectionAr ?? null,
    travelInsuranceAr: card?.travelInsuranceAr ?? null,
    applePay: card?.applePay ?? null,
    samsungPay: card?.samsungPay ?? null,
    digitalWalletsAr: card?.digitalWalletsAr ?? [],
    eligibilityAr: card?.eligibilityAr ?? null,
    salaryTransferRequired: card?.salaryTransferRequired ?? null,
    applicantResidency: card?.applicantResidency ?? null,
    employerTypes: card?.employerTypes ?? [],
    limitationsAr: card?.limitationsAr ?? [],
    welcomeBonusAr: card?.welcomeBonusAr ?? null,
    currentOfferAr: card?.currentOfferAr ?? null,
    categories: card?.categories ?? [],
    isIslamic: card?.isIslamic ?? false,
    summaryAr: card?.summaryAr ?? "",
    prosAr: card?.prosAr ?? [],
    consAr: card?.consAr ?? [],
    ...Object.fromEntries(
      Object.keys(earnRateLabels).map((key) => [`earnRates.${key}`, earnRates?.[key as keyof EarnRates] ?? null]),
    ),
    rating: card?.rating ?? 0,
    popularityScore: card?.popularityScore ?? 0,
    termsUrl: card?.termsUrl ?? null,
    applyUrl: card?.applyUrl ?? null,
  };
}
