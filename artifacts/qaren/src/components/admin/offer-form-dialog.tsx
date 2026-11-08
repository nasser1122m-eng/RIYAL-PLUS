import * as React from "react";
import {
  DiscountType,
  OfferBadge,
  OfferCategory,
  OfferStatus,
  useCreateOffer,
  useListBanks,
  useListCards,
  useListCompanies,
  useUpdateOffer,
  type Offer,
  type OfferInput,
  type OfferUpdate,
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
  DISCOUNT_TYPE_LABELS,
  OFFER_BADGE_LABELS,
  OFFER_CATEGORY_LABELS,
} from "@/lib/labels";
import { useToast } from "@/hooks/use-toast";

const options = (labels: Record<string, string>) =>
  Object.entries(labels).map(([value, label]) => ({ value, label }));

interface OfferFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Offer to edit, or null to create a new one. */
  offer: Offer | null;
  /** Called after a successful create or update (the dialog closes itself). */
  onSaved?: (offer: Offer) => void;
}

/**
 * The single add/edit form for offers, shared by the offers list and record view.
 */
export function OfferFormDialog({
  open,
  onOpenChange,
  offer: editing,
  onSaved,
}: OfferFormDialogProps) {
  const { data: companies } = useListCompanies();
  const { data: banks } = useListBanks();
  const { data: cards } = useListCards({ limit: 200 });
  const create = useCreateOffer();
  const update = useUpdateOffer();
  const { toast } = useToast();
  const [errorText, setErrorText] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open) setErrorText(null);
  }, [open, editing?.id]);

  const fields: EntityFormField[] = [
    {
      name: "companyId",
      label: "الشركة",
      kind: "select",
      section: "الأساسيات",
      required: true,
      valueType: "number",
      options:
        companies?.map((company) => ({
          value: company.id,
          label: company.nameAr,
        })) ?? [],
    },
    {
      name: "titleAr",
      label: "عنوان العرض",
      kind: "text",
      section: "الأساسيات",
      required: true,
    },
    {
      name: "imageUrl",
      label: "صورة العرض",
      kind: "image",
      section: "الأساسيات",
      nullable: true,
      altName: "imageAltAr",
    },
    {
      name: "descriptionAr",
      label: "الوصف",
      kind: "textarea",
      section: "الأساسيات",
      required: true,
    },
    {
      name: "category",
      label: "الفئة",
      kind: "select",
      section: "الأساسيات",
      required: true,
      options: options(OFFER_CATEGORY_LABELS),
    },
    {
      name: "discountType",
      label: "نوع الخصم",
      kind: "select",
      section: "الخصم",
      required: true,
      options: options(DISCOUNT_TYPE_LABELS),
    },
    {
      name: "discountPercent",
      label: "نسبة الخصم",
      kind: "number",
      section: "الخصم",
      nullable: true,
    },
    {
      name: "discountValueAr",
      label: "قيمة الخصم المعروضة",
      kind: "text",
      section: "الخصم",
      required: true,
    },
    {
      name: "minSpend",
      label: "الحد الأدنى للإنفاق",
      kind: "number",
      section: "الخصم",
      nullable: true,
    },
    {
      name: "maxDiscount",
      label: "الحد الأعلى للخصم",
      kind: "number",
      section: "الخصم",
      nullable: true,
    },
    {
      name: "cashbackPercent",
      label: "نسبة الكاش باك",
      kind: "number",
      section: "الخصم",
      nullable: true,
    },
    {
      name: "bankId",
      label: "البنك المؤهل",
      kind: "select",
      section: "الأهلية",
      nullable: true,
      valueType: "number",
      options:
        banks?.map((bank) => ({ value: bank.id, label: bank.nameAr })) ?? [],
    },
    {
      name: "eligibleCardIds",
      label: "البطاقات المؤهلة",
      kind: "multiselect",
      section: "الأهلية",
      valueType: "number",
      options:
        cards?.map((card) => ({
          value: card.id,
          label: `${card.nameAr} — ${card.bank.nameAr}`,
        })) ?? [],
    },
    {
      name: "eligibilityAr",
      label: "وصف الأهلية",
      kind: "textarea",
      section: "الأهلية",
    },
    {
      name: "promoCode",
      label: "رمز العرض",
      kind: "text",
      section: "الأهلية",
      nullable: true,
    },
    {
      name: "startsAt",
      label: "تاريخ البداية",
      kind: "date",
      section: "المدة",
      nullable: true,
    },
    {
      name: "expiresAt",
      label: "تاريخ الانتهاء",
      kind: "date",
      section: "المدة",
      nullable: true,
    },
    {
      name: "termsAr",
      label: "الشروط",
      kind: "textarea",
      section: "المدة",
      nullable: true,
    },
    {
      name: "maxUses",
      label: "الحد الأقصى للاستخدام",
      kind: "number",
      section: "المدة",
      nullable: true,
    },
    {
      name: "regionsAr",
      label: "القيود الجغرافية",
      kind: "textarea",
      section: "المدة",
      nullable: true,
    },
    {
      name: "badges",
      label: "الشارات",
      kind: "multiselect",
      section: "النشر",
      options: options(OFFER_BADGE_LABELS),
    },
  ];

  const submit = (values: EntityFormValues) => {
    setErrorText(null);
    const payload = {
      ...values,
      status: OfferStatus.active,
    };
    const callbacks = {
      onSuccess: (saved: Offer) => {
        toast({ description: editing ? "تم تعديل العرض" : "تمت إضافة العرض" });
        onOpenChange(false);
        onSaved?.(saved);
      },
      onError: (error: Error) => setErrorText(error.message),
    };
    if (editing) {
      update.mutate(
        { id: editing.id, data: payload as unknown as OfferUpdate },
        callbacks,
      );
    } else {
      create.mutate({ data: payload as unknown as OfferInput }, callbacks);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        dir="rtl"
        className="max-h-[90vh] max-w-4xl overflow-y-auto rounded-[4px] border-[var(--rp-line)] shadow-none"
      >
        <DialogHeader>
          <DialogTitle>{editing ? "تعديل عرض" : "إضافة عرض"}</DialogTitle>
        </DialogHeader>
        <EntityForm
          key={editing?.id ?? "new"}
          fields={fields}
          initialValues={offerValues(editing)}
          onSubmit={submit}
          pending={create.isPending || update.isPending}
          errorText={errorText}
        />
      </DialogContent>
    </Dialog>
  );
}

function offerValues(offer: Offer | null): EntityFormValues {
  return {
    companyId: offer?.companyId ?? "",
    titleAr: offer?.titleAr ?? "",
    imageUrl: offer?.imageUrl ?? null,
    imageAltAr: offer?.imageAltAr ?? null,
    descriptionAr: offer?.descriptionAr ?? "",
    category: offer?.category ?? OfferCategory.shopping,
    discountType: offer?.discountType ?? DiscountType.percent,
    discountPercent: offer?.discountPercent ?? null,
    discountValueAr: offer?.discountValueAr ?? "",
    bankId: offer?.bankId ?? null,
    eligibleCardIds: offer?.eligibleCards.map((card) => card.id) ?? [],
    eligibilityAr: offer?.eligibilityAr ?? "",
    promoCode: offer?.promoCode ?? null,
    minSpend: offer?.minSpend ?? null,
    maxDiscount: offer?.maxDiscount ?? null,
    startsAt: offer?.startsAt ?? null,
    expiresAt: offer?.expiresAt ?? null,
    termsAr: offer?.termsAr ?? null,
    cashbackPercent: offer?.cashbackPercent ?? null,
    maxUses: offer?.maxUses ?? null,
    regionsAr: offer?.regionsAr ?? null,
    badges: offer?.badges ?? [OfferBadge.new],
  };
}
