import { useEffect, useMemo, useState } from "react";
import {
  getGetAdminLoyaltySettingsQueryKey,
  getListAdminLoyaltyProductsQueryKey,
  useGetAdminLoyaltySettings,
  useListAdminLoyaltyProducts,
  useUpdateAdminLoyaltyProduct,
  useUpdateAdminLoyaltySettings,
  type AdminLoyaltyProduct,
  type AdminLoyaltySettings,
} from "@workspace/api-client-react";
import { AdminPage } from "@/components/admin/shell";
import { ActionButton, ErrorBlock, FilterBar, LoadingBlock, PageHeader, SearchFilter, SectionTitle, SelectFilter, controlClass } from "@/components/admin/kit";
import { DataTable, NoticeBox, StatusChip, type DataColumn } from "@/components/rp/primitives";
import { POINTS_BASIS_LABELS } from "@/lib/admin-labels";
import { POINTS_PRODUCT_TYPE_LABELS } from "@/lib/labels";
import { formatNumber } from "@/lib/format";
import { useToast } from "@/hooks/use-toast";

type ProductType = AdminLoyaltyProduct["productType"];

function NumberField({ label, value, onChange, hint }: { label: string; value: number; onChange: (n: number) => void; hint?: string }) {
  return (
    <label className="grid gap-1 text-[14px] font-semibold">
      {label}
      <input dir="ltr" type="number" min={0} className={`${controlClass} w-full`} value={Number.isFinite(value) ? value : ""} onChange={(e) => onChange(Number(e.target.value))} />
      {hint && <span className="text-[13px] font-semibold text-[var(--rp-ink-500)]">{hint}</span>}
    </label>
  );
}

function SettingsForm({ initial }: { initial: AdminLoyaltySettings }) {
  const { toast } = useToast();
  const save = useUpdateAdminLoyaltySettings();
  const [s, setS] = useState(initial);
  useEffect(() => setS(initial), [initial]);
  const r = s.rules;
  const setRules = (patch: Partial<typeof r>) => setS((x) => ({ ...x, rules: { ...x.rules, ...patch } }));
  const submit = (next: AdminLoyaltySettings) => save.mutate({ data: next }, {
    onSuccess: () => toast({ description: next.enabled === initial.enabled ? "حُفظت القواعد." : next.enabled ? "شُغّل البرنامج." : "أُوقف البرنامج وأُخفي من الموقع." }),
    onError: (e) => toast({ variant: "destructive", description: e instanceof Error ? e.message : "تعذر الحفظ." }),
  });

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4 border border-[var(--rp-line)] bg-white p-4 md:p-5">
        <div>
          <p className="text-[17px] font-bold">البرنامج {initial.enabled ? "يعمل" : "متوقف"}</p>
          <p className="text-[14px] text-[var(--rp-ink-500)]">عند الإيقاف تختفي النقاط والخزنة من كل الموقع، ولا تصدر رموز ولا طلبات جديدة. يبقى سجل الأعضاء محفوظاً.</p>
        </div>
        <ActionButton variant={initial.enabled ? "danger" : "primary"} pending={save.isPending} onClick={() => submit({ ...initial, enabled: !initial.enabled })}>
          {initial.enabled ? "أوقف البرنامج" : "شغّل البرنامج"}
        </ActionButton>
      </div>
      <div className="mt-3"><NoticeBox>قد يُعدّ منح مكافآت على فتح منتجات مالية تسويقاً منظّماً (البنك المركزي، هيئة التأمين، هيئة السوق المالية). راجع القواعد مع مستشار قبل النشر.</NoticeBox></div>

      <SectionTitle>قواعد النقاط</SectionTitle>
      <div className="grid gap-4 lg:grid-cols-2">
        <fieldset className="grid gap-3 border border-[var(--rp-line)] bg-white p-4 sm:grid-cols-3">
          <legend className="px-1 text-[15px] font-bold">البطاقات</legend>
          <NumberField label="نقاط لكل ريال من القيمة السنوية" value={r.card.pointsPerSar} onChange={(n) => setRules({ card: { ...r.card, pointsPerSar: n } })} />
          <NumberField label="الحد الأدنى" value={r.card.floor} onChange={(n) => setRules({ card: { ...r.card, floor: n } })} hint="لبطاقات الأميال والقيمة غير المعروفة" />
          <NumberField label="الحد الأقصى" value={r.card.cap} onChange={(n) => setRules({ card: { ...r.card, cap: n } })} />
        </fieldset>
        <fieldset className="grid gap-3 border border-[var(--rp-line)] bg-white p-4 sm:grid-cols-3">
          <legend className="px-1 text-[15px] font-bold">التأمين</legend>
          <NumberField label="نقاط لكل 100 ر.س من القسط" value={r.insurance.pointsPer100} onChange={(n) => setRules({ insurance: { ...r.insurance, pointsPer100: n } })} />
          <NumberField label="الحد الأدنى" value={r.insurance.floor} onChange={(n) => setRules({ insurance: { ...r.insurance, floor: n } })} />
          <NumberField label="الحد الأقصى" value={r.insurance.cap} onChange={(n) => setRules({ insurance: { ...r.insurance, cap: n } })} />
        </fieldset>
        <fieldset className="grid gap-3 border border-[var(--rp-line)] bg-white p-4">
          <legend className="px-1 text-[15px] font-bold">التمويل: شرائح حسب المبلغ</legend>
          {r.loan.tiers.map((t, i) => (
            <div key={i} className="grid grid-cols-[1fr_1fr_auto] items-end gap-2">
              <NumberField label={`حتى مبلغ (ر.س)`} value={t.upTo} onChange={(n) => setRules({ loan: { ...r.loan, tiers: r.loan.tiers.map((x, j) => (j === i ? { ...x, upTo: n } : x)) } })} />
              <NumberField label="النقاط" value={t.points} onChange={(n) => setRules({ loan: { ...r.loan, tiers: r.loan.tiers.map((x, j) => (j === i ? { ...x, points: n } : x)) } })} />
              <ActionButton size="sm" disabled={r.loan.tiers.length <= 1} onClick={() => setRules({ loan: { ...r.loan, tiers: r.loan.tiers.filter((_, j) => j !== i) } })}>احذف</ActionButton>
            </div>
          ))}
          <div><ActionButton size="sm" onClick={() => setRules({ loan: { ...r.loan, tiers: [...r.loan.tiers, { upTo: (r.loan.tiers.at(-1)?.upTo ?? 0) + 100_000, points: r.loan.above }] } })}>أضف شريحة</ActionButton></div>
          <div className="grid grid-cols-2 gap-2">
            <NumberField label="أكثر من آخر شريحة" value={r.loan.above} onChange={(n) => setRules({ loan: { ...r.loan, above: n } })} />
            <NumberField label="الحد الأقصى" value={r.loan.cap} onChange={(n) => setRules({ loan: { ...r.loan, cap: n } })} />
          </div>
        </fieldset>
        <fieldset className="grid content-start gap-3 border border-[var(--rp-line)] bg-white p-4 sm:grid-cols-2">
          <legend className="px-1 text-[15px] font-bold">الاستثمار والرموز</legend>
          <NumberField label="نقاط كل منصة استثمار" value={r.platform.flat} onChange={(n) => setRules({ platform: { flat: n } })} />
          <NumberField label="صلاحية الرمز (أيام)" value={r.codeExpiryDays} onChange={(n) => setRules({ codeExpiryDays: n })} />
        </fieldset>
      </div>

      <SectionTitle>شروط البرنامج</SectionTitle>
      <p className="mb-2 text-[14px] text-[var(--rp-ink-500)]">تظهر في صفحة الشروط تحت «شروط برنامج النقاط». كل سطر فقرة.</p>
      <textarea className={`${controlClass} h-48 w-full py-2 leading-7`} value={s.termsAr} onChange={(e) => setS((x) => ({ ...x, termsAr: e.target.value }))} />
      <div className="mt-3">
        <ActionButton variant="primary" pending={save.isPending} onClick={() => submit({ ...s, enabled: initial.enabled })}>احفظ القواعد والشروط</ActionButton>
      </div>
    </>
  );
}

function OverrideCell({ p }: { p: AdminLoyaltyProduct }) {
  const { toast } = useToast();
  const update = useUpdateAdminLoyaltyProduct();
  const [value, setValue] = useState(p.overridePoints != null ? String(p.overridePoints) : "");
  const [repeat, setRepeat] = useState(p.allowRepeat);
  const dirty = value !== (p.overridePoints != null ? String(p.overridePoints) : "") || repeat !== p.allowRepeat;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <input dir="ltr" inputMode="numeric" className={`${controlClass} w-28`} placeholder="حسب القواعد" value={value} onChange={(e) => setValue(e.target.value)} aria-label={`نقاط ${p.productNameAr}`} />
      <label className="flex items-center gap-1 text-[14px]"><input type="checkbox" checked={repeat} onChange={(e) => setRepeat(e.target.checked)} />السماح بالتكرار</label>
      {dirty && (
        <ActionButton size="sm" variant="primary" pending={update.isPending}
          onClick={() => update.mutate(
            { data: { productType: p.productType, productId: p.productId, overridePoints: value.trim() === "" ? null : Number(value), allowRepeat: repeat } },
            { onError: (e) => toast({ variant: "destructive", description: e instanceof Error ? e.message : "تعذر الحفظ." }) },
          )}>احفظ</ActionButton>
      )}
    </div>
  );
}

function ProductOverrides() {
  const products = useListAdminLoyaltyProducts({ query: { queryKey: getListAdminLoyaltyProductsQueryKey() } });
  const [type, setType] = useState<ProductType | "">("");
  const [q, setQ] = useState("");
  const rows = useMemo(() => (products.data ?? []).filter((p) => (!type || p.productType === type) && (!q.trim() || `${p.productNameAr} ${p.providerNameAr}`.includes(q.trim()))), [products.data, type, q]);
  const columns: DataColumn<AdminLoyaltyProduct>[] = [
    { key: "name", header: "المنتج", cell: (p) => <><span className="font-semibold">{p.productNameAr}</span><div className="text-[13px] text-[var(--rp-ink-500)]">{POINTS_PRODUCT_TYPE_LABELS[p.productType]}{p.providerNameAr ? ` · ${p.providerNameAr}` : ""}</div></> },
    { key: "pts", header: "النقاط الآن", cell: (p) => <>{formatNumber(p.points)}{(p.productType === "loan" || p.productType === "insurance") && p.basis !== "override" && <div className="text-[13px] text-[var(--rp-ink-500)]">حسب المبلغ في الإثبات؛ هذا أدنى رقم</div>}</> },
    { key: "basis", header: "الأساس", cell: (p) => <StatusChip tone={p.basis === "override" ? "amber" : "neutral"}>{POINTS_BASIS_LABELS[p.basis]}</StatusChip> },
    { key: "override", header: "رقم يدوي", cell: (p) => <OverrideCell key={`${p.overridePoints}-${p.allowRepeat}`} p={p} /> },
  ];
  return (
    <>
      <SectionTitle>نقاط كل منتج</SectionTitle>
      <p className="mb-3 text-[14px] text-[var(--rp-ink-500)]">الرقم اليدوي يحل محل القواعد لهذا المنتج في كل مكان. «السماح بالتكرار» يقبل أكثر من طلب للعضو نفسه على المنتج نفسه.</p>
      <FilterBar>
        <SelectFilter label="النوع" value={type} onChange={(v) => setType(v as ProductType | "")} options={(Object.keys(POINTS_PRODUCT_TYPE_LABELS) as ProductType[]).map((t) => ({ value: t, label: POINTS_PRODUCT_TYPE_LABELS[t] }))} />
        <SearchFilter value={q} onChange={setQ} />
      </FilterBar>
      <div className="mt-4">
        {products.isLoading ? <LoadingBlock rows={5} /> : products.error ? <ErrorBlock /> : <DataTable columns={columns} rows={rows} rowKey={(p) => `${p.productType}-${p.productId}`} caption="نقاط المنتجات" />}
      </div>
    </>
  );
}

export default function AdminPointsSettings() {
  const settings = useGetAdminLoyaltySettings({ query: { queryKey: getGetAdminLoyaltySettingsQueryKey() } });
  return (
    <AdminPage path="/admin/points/settings" title="إعدادات «نجوم ريال+»" description="تشغيل البرنامج، وقواعد النقاط، والشروط، والأرقام اليدوية لكل منتج.">
      <PageHeader title="البرنامج والقواعد" description="النقاط لا تغيّر ترتيب المنتجات ولا وسوم «الأفضل» ولا التوصيات." />
      {settings.isLoading ? <LoadingBlock rows={4} /> : settings.error || !settings.data ? <ErrorBlock /> : <SettingsForm initial={settings.data} />}
      <ProductOverrides />
    </AdminPage>
  );
}
