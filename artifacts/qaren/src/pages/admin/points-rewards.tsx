import { useRef, useState } from "react";
import {
  getListAdminLoyaltyRedemptionsQueryKey,
  getListAdminLoyaltyRewardsQueryKey,
  useCreateAdminLoyaltyReward,
  useDeleteAdminLoyaltyReward,
  useListAdminLoyaltyRedemptions,
  useListAdminLoyaltyRewards,
  useRejectAdminLoyaltyRedemption,
  useRequestContentImageUploadUrl,
  useSendAdminLoyaltyRedemption,
  useUpdateAdminLoyaltyReward,
  type AdminLoyaltyRedemption,
  type AdminLoyaltyRewardInput,
  type ListAdminLoyaltyRedemptionsStatus,
  type LoyaltyReward,
  type LoyaltyRewardCategory,
} from "@workspace/api-client-react";
import { AdminPage } from "@/components/admin/shell";
import { ActionButton, ErrorBlock, LoadingBlock, PageHeader, SectionTitle, controlClass } from "@/components/admin/kit";
import { DataTable, EmptyState, StatusChip, type DataColumn } from "@/components/rp/primitives";
import { POINTS_REDEMPTION_TONES, formatDateTime } from "@/lib/admin-labels";
import { POINTS_REDEMPTION_STATUS_LABELS } from "@/lib/labels";
import { formatNumber } from "@/lib/format";
import { OFFER_CATEGORIES } from "@/lib/points-market";
import { useToast } from "@/hooks/use-toast";

const EMPTY: AdminLoyaltyRewardInput = {
  nameAr: "", descriptionAr: "", imageUrl: null, pointsCost: 1000, stock: 10, status: "active", sortOrder: 0,
  category: "other", faceValueSar: null, regularPointsCost: null, endsAt: null,
};
const toInput = (r: LoyaltyReward): AdminLoyaltyRewardInput => ({
  nameAr: r.nameAr, descriptionAr: r.descriptionAr, imageUrl: r.imageUrl, pointsCost: r.pointsCost, stock: r.stock, status: r.status, sortOrder: r.sortOrder,
  category: r.category, faceValueSar: r.faceValueSar, regularPointsCost: r.regularPointsCost, endsAt: r.endsAt,
});
/** «yyyy-mm-dd» for the date input ↔ end of that day in Riyadh, as ISO. */
const dateInput = (iso: string | null | undefined) => (iso ? new Date(new Date(iso).getTime() + 3 * 3600_000).toISOString().slice(0, 10) : "");
const endOfDay = (d: string) => (d ? new Date(`${d}T23:59:59+03:00`).toISOString() : null);
const optionalNumber = (v: string) => (v.trim() === "" ? null : Number(v));

function RewardEditor({ reward, onDone }: { reward: LoyaltyReward | null; onDone: () => void }) {
  const { toast } = useToast();
  const create = useCreateAdminLoyaltyReward();
  const update = useUpdateAdminLoyaltyReward();
  const upload = useRequestContentImageUploadUrl();
  const [form, setForm] = useState<AdminLoyaltyRewardInput>(reward ? toInput(reward) : EMPTY);
  const [uploading, setUploading] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const set = <K extends keyof AdminLoyaltyRewardInput>(k: K, v: AdminLoyaltyRewardInput[K]) => setForm((f) => ({ ...f, [k]: v }));
  const fail = (e: unknown) => toast({ variant: "destructive", description: e instanceof Error ? e.message : "تعذر الحفظ." });

  const onImage = async (f: File) => {
    if (!["image/jpeg", "image/png", "image/webp"].includes(f.type) || f.size > 5 * 1024 * 1024) {
      toast({ variant: "destructive", description: "الصورة يجب أن تكون JPEG أو PNG أو WEBP وحجمها حتى 5 ميغابايت." });
      return;
    }
    setUploading(true);
    try {
      const res = await upload.mutateAsync({ data: { name: f.name, size: f.size, contentType: f.type as "image/png" } });
      const put = await fetch(res.uploadURL, { method: "PUT", body: f, headers: { "Content-Type": f.type } });
      if (!put.ok) throw new Error("فشل رفع الصورة.");
      set("imageUrl", res.imageUrl);
    } catch (e) {
      fail(e);
    } finally {
      setUploading(false);
      if (file.current) file.current.value = "";
    }
  };

  const save = () => {
    const done = { onError: fail, onSuccess: () => { toast({ description: "حُفظت المكافأة." }); onDone(); } };
    if (reward) update.mutate({ id: reward.id, data: form }, done);
    else create.mutate({ data: form }, done);
  };

  return (
    <div className="mb-6 grid gap-3 border border-[var(--rp-line)] bg-white p-4 md:grid-cols-2 md:p-5" data-testid="form-reward">
      <label className="grid gap-1 text-[14px] font-semibold">اسم المكافأة
        <input className={controlClass} value={form.nameAr} onChange={(e) => set("nameAr", e.target.value)} placeholder="قسيمة متجر بقيمة 100 ر.س" />
      </label>
      <label className="grid gap-1 text-[14px] font-semibold">التكلفة بالنقاط
        <input dir="ltr" type="number" min={1} className={controlClass} value={form.pointsCost} onChange={(e) => set("pointsCost", Number(e.target.value))} />
      </label>
      <label className="grid gap-1 text-[14px] font-semibold md:col-span-2">الوصف
        <textarea className={`${controlClass} h-20 py-2`} value={form.descriptionAr} onChange={(e) => set("descriptionAr", e.target.value)} />
      </label>
      <label className="grid gap-1 text-[14px] font-semibold">المخزون المتبقي
        <input dir="ltr" type="number" min={0} className={controlClass} value={form.stock} onChange={(e) => set("stock", Number(e.target.value))} />
      </label>
      <label className="grid gap-1 text-[14px] font-semibold">نوع العرض في سوق النقاط
        <select className={controlClass} value={form.category ?? "other"} onChange={(e) => set("category", e.target.value as LoyaltyRewardCategory)} data-testid="select-reward-category">
          {OFFER_CATEGORIES.map((c) => <option key={c.key} value={c.key}>{c.labelAr}</option>)}
        </select>
      </label>
      <label className="grid gap-1 text-[14px] font-semibold">قيمتها بالريال (اختياري)
        <input dir="ltr" type="number" min={1} className={controlClass} value={form.faceValueSar ?? ""} onChange={(e) => set("faceValueSar", optionalNumber(e.target.value))} placeholder="50" />
      </label>
      <label className="grid gap-1 text-[14px] font-semibold">التكلفة المعتادة قبل العرض (اختياري)
        <input dir="ltr" type="number" min={1} className={controlClass} value={form.regularPointsCost ?? ""} onChange={(e) => set("regularPointsCost", optionalNumber(e.target.value))} placeholder="أعلى من التكلفة الحالية" />
      </label>
      <label className="grid gap-1 text-[14px] font-semibold">ينتهي العرض في (اختياري)
        <input dir="ltr" type="date" className={controlClass} value={dateInput(form.endsAt)} onChange={(e) => set("endsAt", endOfDay(e.target.value))} />
      </label>
      <label className="grid gap-1 text-[14px] font-semibold">الترتيب في الخزنة
        <input dir="ltr" type="number" min={0} className={controlClass} value={form.sortOrder} onChange={(e) => set("sortOrder", Number(e.target.value))} />
      </label>
      <label className="flex items-center gap-2 text-[15px] font-semibold">
        <input type="checkbox" className="h-4 w-4" checked={form.status === "active"} onChange={(e) => set("status", e.target.checked ? "active" : "paused")} />
        ظاهرة في الخزنة
      </label>
      <div className="flex flex-wrap items-center gap-3">
        {form.imageUrl && <img src={form.imageUrl} alt="" className="h-14 w-24 border border-[var(--rp-line)] object-cover" />}
        <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" className="text-[14px]" onChange={(e) => e.target.files?.[0] && void onImage(e.target.files[0])} />
        {uploading && <span className="text-[14px]">جارٍ الرفع…</span>}
        {form.imageUrl && <ActionButton size="sm" onClick={() => set("imageUrl", null)}>أزل الصورة</ActionButton>}
      </div>
      <div className="flex gap-2 md:col-span-2">
        <ActionButton variant="primary" pending={create.isPending || update.isPending} disabled={uploading || form.nameAr.trim().length < 2 || !(form.pointsCost > 0)} onClick={save}>احفظ</ActionButton>
        <ActionButton onClick={onDone}>إلغاء</ActionButton>
      </div>
    </div>
  );
}

function RedemptionActions({ r }: { r: AdminLoyaltyRedemption }) {
  const { toast } = useToast();
  const send = useSendAdminLoyaltyRedemption();
  const reject = useRejectAdminLoyaltyRedemption();
  const [mode, setMode] = useState<"" | "send" | "reject">("");
  const [voucher, setVoucher] = useState("");
  const [text, setText] = useState("");
  const fail = (e: unknown) => toast({ variant: "destructive", description: e instanceof Error ? e.message : "تعذر تنفيذ الإجراء." });
  if (r.status !== "requested") return <>{r.voucherCode ? <bdi dir="ltr">{r.voucherCode}</bdi> : r.rejectReason ?? "—"}</>;
  if (mode === "send") return (
    <div className="grid min-w-[220px] gap-2">
      <input className={controlClass} placeholder="رمز القسيمة (يراه العضو وحده)" value={voucher} onChange={(e) => setVoucher(e.target.value)} dir="ltr" />
      <input className={controlClass} placeholder="ملاحظة داخلية" value={text} onChange={(e) => setText(e.target.value)} />
      <div className="flex gap-2">
        <ActionButton size="sm" variant="primary" pending={send.isPending} onClick={() => send.mutate({ id: r.id, data: { voucherCode: voucher, note: text } }, { onError: fail })}>أرسلتها</ActionButton>
        <ActionButton size="sm" onClick={() => setMode("")}>رجوع</ActionButton>
      </div>
    </div>
  );
  if (mode === "reject") return (
    <div className="grid min-w-[220px] gap-2">
      <input className={controlClass} placeholder="السبب (يراه العضو)" value={text} onChange={(e) => setText(e.target.value)} />
      <div className="flex gap-2">
        <ActionButton size="sm" variant="danger" pending={reject.isPending} disabled={!text.trim()} onClick={() => reject.mutate({ id: r.id, data: { reason: text } }, { onError: fail })}>ارفض وأعد النقاط</ActionButton>
        <ActionButton size="sm" onClick={() => setMode("")}>رجوع</ActionButton>
      </div>
    </div>
  );
  return (
    <div className="flex gap-2">
      <ActionButton size="sm" variant="primary" onClick={() => setMode("send")}>أُرسلت</ActionButton>
      <ActionButton size="sm" variant="danger" onClick={() => setMode("reject")}>ارفض</ActionButton>
    </div>
  );
}

export default function AdminPointsRewards() {
  const { toast } = useToast();
  const rewards = useListAdminLoyaltyRewards({ query: { queryKey: getListAdminLoyaltyRewardsQueryKey() } });
  const [status, setStatus] = useState<ListAdminLoyaltyRedemptionsStatus>("requested");
  const params = { status };
  const redemptions = useListAdminLoyaltyRedemptions(params, { query: { queryKey: getListAdminLoyaltyRedemptionsQueryKey(params) } });
  const update = useUpdateAdminLoyaltyReward();
  const remove = useDeleteAdminLoyaltyReward();
  const [editing, setEditing] = useState<LoyaltyReward | "new" | null>(null);
  const fail = (e: unknown) => toast({ variant: "destructive", description: e instanceof Error ? e.message : "تعذر تنفيذ الإجراء." });

  const rewardColumns: DataColumn<LoyaltyReward>[] = [
    { key: "name", header: "المكافأة", cell: (r) => <div className="flex items-center gap-3">{r.imageUrl && <img src={r.imageUrl} alt="" className="h-10 w-16 object-cover" />}<span className="font-semibold">{r.nameAr}</span>{r.isExample && <StatusChip tone="neutral">مثال</StatusChip>}</div> },
    { key: "cost", header: "النقاط", cell: (r) => formatNumber(r.pointsCost) },
    { key: "stock", header: "المخزون", cell: (r) => r.stock > 0 ? formatNumber(r.stock) : <StatusChip tone="amber">نفدت</StatusChip> },
    { key: "status", header: "الحالة", cell: (r) => <StatusChip tone={r.status === "active" ? "green" : "neutral"}>{r.status === "active" ? "ظاهرة" : "موقوفة"}</StatusChip> },
    {
      key: "act", header: "إجراء", cell: (r) => (
        <div className="flex flex-wrap gap-2">
          <ActionButton size="sm" onClick={() => setEditing(r)}>عدّل</ActionButton>
          <ActionButton size="sm" onClick={() => update.mutate({ id: r.id, data: { ...toInput(r), status: r.status === "active" ? "paused" : "active" } }, { onError: fail })}>{r.status === "active" ? "أوقفها" : "أظهرها"}</ActionButton>
          <ActionButton size="sm" onClick={() => update.mutate({ id: r.id, data: { ...toInput(r), stock: r.stock + 10 } }, { onError: fail })}>أضف 10 للمخزون</ActionButton>
          <ActionButton size="sm" variant="danger" onClick={() => { if (window.confirm(`حذف «${r.nameAr}»؟`)) remove.mutate({ id: r.id }, { onError: fail }); }}>احذف</ActionButton>
        </div>
      ),
    },
  ];
  const redemptionColumns: DataColumn<AdminLoyaltyRedemption>[] = [
    { key: "who", header: "العضو", cell: (r) => <>{r.userName}<div className="text-[13px] text-[var(--rp-ink-500)]"><bdi dir="ltr">{r.userEmail}</bdi></div></> },
    { key: "reward", header: "المكافأة", cell: (r) => r.rewardNameAr },
    { key: "pts", header: "النقاط", cell: (r) => formatNumber(r.points) },
    { key: "status", header: "الحالة", cell: (r) => <StatusChip tone={POINTS_REDEMPTION_TONES[r.status]}>{POINTS_REDEMPTION_STATUS_LABELS[r.status]}</StatusChip> },
    { key: "when", header: "الطلب", cell: (r) => formatDateTime(r.createdAt) },
    { key: "act", header: "إجراء / الرمز", cell: (r) => <RedemptionActions r={r} /> },
  ];

  return (
    <AdminPage path="/admin/points/rewards" title="المكافآت وطلباتها" description="ما يظهر في «خزنة النقاط»، وطلبات الأعضاء التي ترسلها يدوياً.">
      <PageHeader title="طلبات المكافآت" description="عند الطلب تُحجز النقاط. «أُرسلت» يثبت الصرف ويُظهر رمز القسيمة للعضو وحده، و«ارفض» يعيد النقاط والمخزون." />
      <div className="mb-4 flex flex-wrap gap-2">
        {(["requested", "sent", "rejected"] as const).map((s) => (
          <button key={s} type="button" aria-pressed={status === s} onClick={() => setStatus(s)}
            className={`min-h-10 rounded-[4px] border px-4 text-[14px] font-bold ${status === s ? "border-[var(--rp-green-700)] bg-[var(--rp-green-700)] text-white" : "border-[var(--rp-line-strong)] bg-white"}`}>
            {POINTS_REDEMPTION_STATUS_LABELS[s]}
          </button>
        ))}
      </div>
      {redemptions.isLoading ? <LoadingBlock rows={3} />
        : redemptions.error || !redemptions.data ? <ErrorBlock />
        : redemptions.data.length ? <DataTable columns={redemptionColumns} rows={redemptions.data} rowKey={(r) => r.id} caption="طلبات المكافآت" />
        : <EmptyState title="لا توجد طلبات هنا" text="حين يستبدل عضو نقاطه بمكافأة يظهر طلبه هنا." />}

      <SectionTitle action={editing ? undefined : <ActionButton variant="primary" size="sm" onClick={() => setEditing("new")}>أضف مكافأة</ActionButton>}>مكافآت الخزنة</SectionTitle>
      {editing && <RewardEditor key={editing === "new" ? "new" : editing.id} reward={editing === "new" ? null : editing} onDone={() => setEditing(null)} />}
      {rewards.isLoading ? <LoadingBlock rows={3} />
        : rewards.error || !rewards.data ? <ErrorBlock />
        : rewards.data.length ? <DataTable columns={rewardColumns} rows={rewards.data} rowKey={(r) => r.id} caption="مكافآت الخزنة" />
        : <EmptyState title="لا توجد مكافآت" text="أضف أول مكافأة لتظهر في «خزنة النقاط»." />}
      <p className="mt-3 text-[14px] text-[var(--rp-ink-500)]">المكافآت المعلّمة «مثال» أُضيفت للتجربة؛ عدّلها أو احذفها قبل النشر. لا تُحذف مكافأة طُلبت من قبل؛ أوقفها بدلاً من ذلك.</p>
    </AdminPage>
  );
}
