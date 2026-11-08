import { useState } from "react";
import { Link } from "wouter";
import {
  getGetMeQueryKey,
  useGetMe,
  getListAdminLoyaltyClaimsQueryKey,
  useApproveAdminLoyaltyClaim,
  useListAdminLoyaltyClaims,
  useRejectAdminLoyaltyClaim,
  useReverseAdminLoyaltyClaim,
  type AdminLoyaltyClaim,
  type ListAdminLoyaltyClaimsStatus,
} from "@workspace/api-client-react";
import { AdminPage } from "@/components/admin/shell";
import { ActionButton, ErrorBlock, LoadingBlock, PageHeader, controlClass } from "@/components/admin/kit";
import { EmptyState, NoticeBox, StatusChip } from "@/components/rp/primitives";
import { POINTS_CLAIM_TONES, POINTS_SOURCE_LABELS, formatDateTime } from "@/lib/admin-labels";
import { POINTS_CLAIM_STATUS_LABELS, POINTS_PRODUCT_TYPE_LABELS } from "@/lib/labels";
import { formatNumber } from "@/lib/format";
import { useToast } from "@/hooks/use-toast";

type Status = ListAdminLoyaltyClaimsStatus;
const STATUSES: Status[] = ["pending", "approved", "rejected", "reversed"];
const proofUrl = (id: number) => `/api/admin/points/claims/${id}/proof`;
const num = (v: string): number | null => (v.trim() === "" ? null : Number(v.replace(/[,\s]/g, "")));

function ClaimCard({ claim }: { claim: AdminLoyaltyClaim }) {
  const { toast } = useToast();
  const approve = useApproveAdminLoyaltyClaim();
  const reject = useRejectAdminLoyaltyClaim();
  const reverse = useReverseAdminLoyaltyClaim();
  const needsAmount = claim.productType === "loan" || claim.productType === "insurance";
  const [points, setPoints] = useState("");
  const [amount, setAmount] = useState(claim.declaredAmount != null ? String(claim.declaredAmount) : "");
  const [note, setNote] = useState("");
  const [reason, setReason] = useState("");
  const [mode, setMode] = useState<"" | "reject" | "reverse">("");
  const fail = (e: unknown) => toast({ variant: "destructive", description: e instanceof Error ? e.message : "تعذر تنفيذ الإجراء." });
  const isImage = claim.proofContentType.startsWith("image/");
  const repeat = claim.sameProductApprovedCount > 0;

  return (
    <article className="border border-[var(--rp-line)] bg-white p-4 md:p-5" data-testid={`admin-claim-${claim.id}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[13px] font-semibold text-[var(--rp-ink-500)]">طلب رقم {claim.id} · {POINTS_PRODUCT_TYPE_LABELS[claim.productType]}</p>
          <h3 className="text-[18px] font-bold">{claim.productNameAr}</h3>
          <p className="text-[15px]">{claim.userName} · <bdi dir="ltr">{claim.userEmail}</bdi></p>
        </div>
        <StatusChip tone={POINTS_CLAIM_TONES[claim.status]}>{POINTS_CLAIM_STATUS_LABELS[claim.status]}</StatusChip>
      </div>

      <dl className="mt-4 grid gap-x-6 gap-y-2 text-[15px] sm:grid-cols-2 lg:grid-cols-3">
        <div><dt className="text-[var(--rp-ink-500)]">الرمز</dt><dd className="font-semibold"><bdi dir="ltr">{claim.code}</bdi></dd></div>
        <div><dt className="text-[var(--rp-ink-500)]">الضغطة</dt><dd className="font-semibold">{formatDateTime(claim.codeCreatedAt)} · من {POINTS_SOURCE_LABELS[claim.codeSource] ?? claim.codeSource}</dd></div>
        <div><dt className="text-[var(--rp-ink-500)]">أُرسل الطلب</dt><dd className="font-semibold">{formatDateTime(claim.createdAt)}</dd></div>
        {needsAmount && <div><dt className="text-[var(--rp-ink-500)]">{claim.productType === "loan" ? "مبلغ التمويل المعلن" : "القسط السنوي المعلن"}</dt><dd className="font-semibold">{claim.declaredAmount != null ? `${formatNumber(claim.declaredAmount)} ر.س` : "—"}</dd></div>}
        <div><dt className="text-[var(--rp-ink-500)]">النقاط المحسوبة</dt><dd className="font-semibold">{formatNumber(claim.calculatedPoints)} (الحد {formatNumber(claim.maxPoints)})</dd></div>
        {claim.awardedPoints != null && <div><dt className="text-[var(--rp-ink-500)]">النقاط الممنوحة</dt><dd className="font-semibold">{formatNumber(claim.awardedPoints)}</dd></div>}
      </dl>

      <div className="mt-3 flex flex-wrap gap-2">
        {claim.duplicateOfClaimId != null && <StatusChip tone="red">ملف الإثبات نفسه في الطلب رقم {claim.duplicateOfClaimId}</StatusChip>}
        {repeat && <StatusChip tone={claim.allowRepeat ? "neutral" : "amber"}>{claim.allowRepeat ? "سبق قبول هذا المنتج له، والتكرار مسموح" : "سبق قبول هذا المنتج لهذا العضو"}</StatusChip>}
      </div>

      <div className="mt-4">
        {claim.proofAvailable ? (
          <div className="flex flex-wrap items-start gap-4">
            {isImage && (
              <a href={proofUrl(claim.id)} target="_blank" rel="noreferrer" className="block border border-[var(--rp-line)]">
                <img src={proofUrl(claim.id)} alt={`إثبات الطلب ${claim.id}`} className="max-h-56 max-w-[280px] object-contain" loading="lazy" />
              </a>
            )}
            <a href={proofUrl(claim.id)} target="_blank" rel="noreferrer" className="font-bold" data-testid={`link-proof-${claim.id}`}>
              {isImage ? "افتح الإثبات بالحجم الكامل" : "نزّل ملف الإثبات (PDF)"} · {formatNumber(Math.round(claim.proofSize / 1024))} ك.ب
            </a>
          </div>
        ) : <p className="text-[14px] text-[var(--rp-ink-500)]">حُذف ملف الإثبات بعد 90 يوماً من القرار.</p>}
      </div>

      {claim.ownerNote && <p className="mt-3 whitespace-pre-line text-[14px] text-[var(--rp-ink-700)]">ملاحظتك: {claim.ownerNote}</p>}
      {claim.rejectReason && claim.status !== "pending" && <p className="mt-1 text-[14px] text-[var(--rp-ink-700)]">السبب الذي يراه العضو: {claim.rejectReason}</p>}

      {claim.status === "pending" && (
        <div className="mt-4 border-t border-[var(--rp-line)] pt-4">
          {mode === "reject" ? (
            <div className="grid gap-2">
              <label className="grid gap-1 text-[14px] font-semibold">سبب الرفض (يراه العضو)
                <input className={controlClass} value={reason} onChange={(e) => setReason(e.target.value)} data-testid={`input-reject-reason-${claim.id}`} />
              </label>
              <div className="flex gap-2">
                <ActionButton variant="danger" pending={reject.isPending} disabled={!reason.trim()}
                  onClick={() => reject.mutate({ id: claim.id, data: { reason } }, { onError: fail, onSuccess: () => toast({ description: "رُفض الطلب." }) })}>ارفض الطلب</ActionButton>
                <ActionButton onClick={() => setMode("")}>رجوع</ActionButton>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-end gap-3">
              {needsAmount && (
                <label className="grid gap-1 text-[14px] font-semibold">{claim.productType === "loan" ? "المبلغ في الإثبات" : "القسط في الإثبات"}
                  <input dir="ltr" inputMode="numeric" className={`${controlClass} w-36`} value={amount} onChange={(e) => setAmount(e.target.value)} />
                </label>
              )}
              <label className="grid gap-1 text-[14px] font-semibold">النقاط (اتركها فارغة للحساب)
                <input dir="ltr" inputMode="numeric" className={`${controlClass} w-36`} placeholder={String(claim.calculatedPoints)} value={points} onChange={(e) => setPoints(e.target.value)} data-testid={`input-approve-points-${claim.id}`} />
              </label>
              <label className="grid min-w-[200px] flex-1 gap-1 text-[14px] font-semibold">ملاحظة داخلية
                <input className={controlClass} value={note} onChange={(e) => setNote(e.target.value)} />
              </label>
              <ActionButton variant="primary" pending={approve.isPending}
                onClick={() => approve.mutate(
                  { id: claim.id, data: { points: num(points), declaredAmount: needsAmount ? num(amount) : null, note } },
                  { onError: fail, onSuccess: (c) => toast({ description: `قُبل الطلب بـ ${formatNumber(c.awardedPoints ?? 0)} نقطة.` }) },
                )}>اقبل الطلب</ActionButton>
              <ActionButton variant="danger" onClick={() => setMode("reject")}>ارفض</ActionButton>
            </div>
          )}
        </div>
      )}

      {claim.status === "approved" && (
        <div className="mt-4 border-t border-[var(--rp-line)] pt-4">
          {mode === "reverse" ? (
            <div className="grid gap-2">
              <label className="grid gap-1 text-[14px] font-semibold">سبب إلغاء النقاط (يراه العضو، ويبقى الطلب في السجل)
                <input className={controlClass} value={reason} onChange={(e) => setReason(e.target.value)} />
              </label>
              <div className="flex gap-2">
                <ActionButton variant="danger" pending={reverse.isPending} disabled={!reason.trim()}
                  onClick={() => reverse.mutate({ id: claim.id, data: { reason } }, { onError: fail, onSuccess: () => toast({ description: "أُلغيت النقاط وبقي السجل." }) })}>ألغِ النقاط</ActionButton>
                <ActionButton onClick={() => setMode("")}>رجوع</ActionButton>
              </div>
            </div>
          ) : <ActionButton size="sm" onClick={() => setMode("reverse")}>إلغاء النقاط</ActionButton>}
        </div>
      )}
    </article>
  );
}

/** Proof files are financial documents: the privacy policy promises only the site owner reviews them. */
export default function AdminPointsClaims() {
  const me = useGetMe({ query: { queryKey: getGetMeQueryKey() } });
  if (me.isLoading) {
    return <AdminPage path="/admin/points" title="طلبات النقاط"><LoadingBlock rows={4} /></AdminPage>;
  }
  if (!me.data?.isOwner) {
    return (
      <AdminPage path="/admin/points" title="طلبات النقاط">
        <PageHeader title="«نجوم ريال+»" description="مراجعة طلبات النقاط وإثباتاتها." />
        <NoticeBox tone="error">
          مراجعة طلبات النقاط متاحة لمالك المنصة فقط، لأن الإثباتات مستندات مالية شخصية تعهدنا في سياسة الخصوصية بألا يطّلع
          عليها غيره. تستطيع إدارة <Link href="/admin/points/rewards">المكافآت وطلباتها</Link> و<Link href="/admin/points/settings">إعدادات البرنامج</Link>.
        </NoticeBox>
      </AdminPage>
    );
  }
  return <OwnerClaims />;
}

function OwnerClaims() {
  const [status, setStatus] = useState<Status>("pending");
  const params = { status };
  const list = useListAdminLoyaltyClaims(params, { query: { queryKey: getListAdminLoyaltyClaimsQueryKey(params) } });
  const data = list.data;
  return (
    <AdminPage path="/admin/points" title="طلبات النقاط" description="راجع إثبات فتح كل منتج قبل أن تصبح نقاطه متاحة للعضو.">
      <PageHeader title="«نجوم ريال+»" description="لا يرى الموقع موافقات البنوك؛ لذلك يرتبط كل طلب برمز صدر عند ضغطة العضو، وبإثبات يرفعه." />
      {data && data.requestedRedemptions > 0 && (
        <div className="mb-4"><NoticeBox>لديك {formatNumber(data.requestedRedemptions)} طلب مكافأة بانتظار الإرسال. <Link href="/admin/points/rewards">افتح طلبات المكافآت</Link></NoticeBox></div>
      )}
      <div role="tablist" aria-label="حالة الطلب" className="mb-5 flex flex-wrap gap-2 border-b border-[var(--rp-line)] pb-3">
        {STATUSES.map((s) => (
          <button key={s} role="tab" aria-selected={status === s} type="button" onClick={() => setStatus(s)} data-testid={`tab-claims-${s}`}
            className={`min-h-10 rounded-[4px] border px-4 text-[14px] font-bold ${status === s ? "border-[var(--rp-green-700)] bg-[var(--rp-green-700)] text-white" : "border-[var(--rp-line-strong)] bg-white"}`}>
            {POINTS_CLAIM_STATUS_LABELS[s]} {data ? `(${formatNumber(data.counts[s])})` : ""}
          </button>
        ))}
      </div>
      {list.isLoading ? <LoadingBlock rows={4} />
        : list.error || !data ? <ErrorBlock message={list.error instanceof Error ? list.error.message : undefined} />
        : data.claims.length ? <div className="grid gap-4">{data.claims.map((c) => <ClaimCard key={c.id} claim={c} />)}</div>
        : <EmptyState title="لا توجد طلبات هنا" text={status === "pending" ? "حين يرسل عضو إثبات فتح منتج، يظهر طلبه هنا للمراجعة." : "لا توجد طلبات بهذه الحالة."} />}
    </AdminPage>
  );
}
