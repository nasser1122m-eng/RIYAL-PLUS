import { useMemo, useRef, useState, type FormEvent } from "react";
import { Link } from "wouter";
import {
  useRequestLoyaltyProofUploadUrl,
  useSubmitLoyaltyClaim,
  type LoyaltyClaim,
  type LoyaltyClaimCode,
  type LoyaltyLedgerEntry,
  type LoyaltyRedemption,
} from "@workspace/api-client-react";
import { pointsFor, type LoyaltyRules } from "@workspace/loyalty-rules";
import { AccountLayout } from "@/components/layout/account-layout";
import { DataTable, EmptyState, NoticeBox, SectionHeading, StatusChip, type ChipTone, type DataColumn } from "@/components/rp/primitives";
import { Coin, pointsText } from "@/components/rp/points";
import { useMyPoints, usePoints } from "@/hooks/use-points";
import { useToast } from "@/hooks/use-toast";
import { trackEvent } from "@/lib/analytics";
import { formatDate, formatNumber } from "@/lib/format";
import {
  POINTS_CLAIM_STATUS_LABELS,
  POINTS_LEDGER_KIND_LABELS,
  POINTS_PRODUCT_TYPE_LABELS,
  POINTS_REDEMPTION_STATUS_LABELS,
} from "@/lib/labels";
import { usePageMeta } from "@/lib/page-meta";
import AccountGate from "./account-gate";
import "@/components/rp/points.css";

const CLAIM_TONES: Record<LoyaltyClaim["status"], ChipTone> = { pending: "amber", approved: "green", rejected: "red", reversed: "neutral" };
const REDEMPTION_TONES: Record<LoyaltyRedemption["status"], ChipTone> = { requested: "amber", sent: "green", rejected: "neutral" };
const PROOF_TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"] as const;
type ProofType = (typeof PROOF_TYPES)[number];
const MAX_BYTES = 5 * 1024 * 1024;

const signed = (n: number) => <bdi dir="ltr" className="tabular-nums">{n > 0 ? "+" : ""}{formatNumber(n)}</bdi>;

function expectedFor(code: LoyaltyClaimCode, amount: number | null, rules: LoyaltyRules | null): number {
  if (!code.needsAmount || !rules || amount == null || !(amount > 0)) return code.expectedPoints;
  // Same engine as the server; a per-product override is already reflected in expectedPoints.
  const base = code.productType === "loan" ? pointsFor({ type: "loan", amount }, rules) : pointsFor({ type: "insurance", premium: amount }, rules);
  return code.maxPoints !== base.cap ? code.expectedPoints : base.points;
}

function ClaimForm({ codes, rules, preselect }: { codes: LoyaltyClaimCode[]; rules: LoyaltyRules | null; preselect: string }) {
  const { toast } = useToast();
  const requestUpload = useRequestLoyaltyProofUploadUrl();
  const submit = useSubmitLoyaltyClaim();
  const [codeValue, setCodeValue] = useState(preselect || codes[0]?.code || "");
  const [file, setFile] = useState<File | null>(null);
  const [amount, setAmount] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const code = codes.find((c) => c.code === codeValue) ?? null;
  const amountNum = amount.trim() ? Number(amount.replace(/[,\s]/g, "")) : null;
  const expected = code ? expectedFor(code, amountNum, rules) : 0;

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!code) return setError("اختر رمز المنتج الذي فتحته.");
    if (!file) return setError("أرفق إثبات فتح المنتج: صورة أو ملف PDF.");
    if (!PROOF_TYPES.includes(file.type as ProofType)) return setError("الإثبات يجب أن يكون صورة (JPG أو PNG أو WebP) أو ملف PDF.");
    if (file.size > MAX_BYTES) return setError("حجم الملف أكبر من 5 ميغابايت.");
    if (code.needsAmount && !(amountNum && amountNum > 0)) {
      return setError(code.productType === "loan" ? "اكتب مبلغ التمويل كما في الإثبات." : "اكتب قيمة القسط السنوي كما في الإثبات.");
    }
    setBusy(true);
    try {
      const signedUrl = await requestUpload.mutateAsync({ data: { contentType: file.type as ProofType, size: file.size } });
      const put = await fetch(signedUrl.uploadURL, { method: "PUT", body: file, headers: { "Content-Type": file.type } });
      if (!put.ok) throw new Error("تعذر رفع الملف؛ حاول مرة أخرى.");
      const claim = await submit.mutateAsync({ data: { code: code.code, proofPath: signedUrl.objectPath, declaredAmount: code.needsAmount ? amountNum : null } });
      trackEvent("points_claim_submitted", { type: claim.productType });
      toast({ title: "وصل طلبك", description: `سنراجع إثبات «${claim.productNameAr}» ونضيف النقاط بعد الموافقة.` });
      setFile(null);
      setAmount("");
      if (fileInput.current) fileInput.current.value = "";
    } catch (err) {
      setError(err instanceof Error ? err.message : "تعذر إرسال الطلب؛ حاول مرة أخرى.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={onSubmit} className="mt-4 grid gap-4 border border-[var(--rp-line)] bg-white p-4 md:p-6" data-testid="form-points-claim" noValidate>
      <label className="grid gap-1.5">
        <span className="text-[15px] font-bold">المنتج الذي فتحته</span>
        <select className="h-12 border border-[var(--rp-line-strong)] bg-white px-3 text-[16px]" value={codeValue} onChange={(e) => setCodeValue(e.target.value)} data-testid="select-claim-code">
          {codes.map((c) => (
            <option key={c.code} value={c.code}>{c.productNameAr} — {c.code}</option>
          ))}
        </select>
      </label>
      <label className="grid gap-1.5">
        <span className="text-[15px] font-bold">إثبات فتح المنتج</span>
        <span className="text-[14px] text-[var(--rp-ink-500)]">صورة أو PDF حتى 5 ميغابايت: رسالة موافقة الجهة، أو صفحة المنتج في تطبيقها، أو العقد. أخفِ أي رقم حساب أو بطاقة كامل قبل الرفع.</span>
        <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="text-[15px]" data-testid="input-claim-proof" />
      </label>
      {code?.needsAmount && (
        <label className="grid gap-1.5">
          <span className="text-[15px] font-bold">{code.productType === "loan" ? "مبلغ التمويل كما في الإثبات (ر.س)" : "القسط السنوي كما في الإثبات (ر.س)"}</span>
          <input inputMode="numeric" dir="ltr" className="h-12 border border-[var(--rp-line-strong)] bg-white px-3 text-end text-[16px]" value={amount} onChange={(e) => setAmount(e.target.value)} data-testid="input-claim-amount" />
        </label>
      )}
      {code && (
        <p className="flex items-center gap-2 text-[15px]" data-testid="text-claim-expected">
          <Coin size={20} />
          النقاط المتوقعة: <b>{code.needsAmount && !(amountNum && amountNum > 0) ? "≈ " : ""}{pointsText(expected)}</b>
          {code.needsAmount && <span className="text-[var(--rp-ink-500)]">(حتى {formatNumber(code.maxPoints)})</span>}
        </p>
      )}
      {error && <NoticeBox tone="error">{error}</NoticeBox>}
      <div>
        <button type="submit" className="btn-primary min-h-12 px-6" disabled={busy} data-testid="button-submit-claim">{busy ? "جارٍ الإرسال…" : "أرسل الطلب للمراجعة"}</button>
      </div>
    </form>
  );
}

export default function AccountPoints() {
  usePageMeta({ title: "نقاطي", noindex: true });
  const { data, isLoading } = useMyPoints();
  const lookup = usePoints();
  const [preselect, setPreselect] = useState("");
  const [revealed, setRevealed] = useState<Set<number>>(new Set());
  const formRef = useRef<HTMLDivElement>(null);
  const now = Date.now();
  const openCodes = useMemo(() => (data?.codes ?? []).filter((c) => !c.usedAt && Date.parse(c.expiresAt) > now), [data, now]);

  const codeColumns: DataColumn<LoyaltyClaimCode>[] = [
    { key: "code", header: "الرمز", cell: (c) => <bdi dir="ltr" className="font-bold tabular-nums">{c.code}</bdi> },
    { key: "product", header: "المنتج", cell: (c) => <>{c.productNameAr}<div className="text-[13px] text-[var(--rp-ink-500)]">{POINTS_PRODUCT_TYPE_LABELS[c.productType]}</div></> },
    { key: "pts", header: "النقاط", cell: (c) => <>{c.needsAmount ? "≈ " : ""}{pointsText(c.expectedPoints)}</> },
    { key: "exp", header: "صالح حتى", cell: (c) => formatDate(c.expiresAt) },
    {
      key: "act", header: "إجراء", cell: (c) => (
        <button type="button" className="min-h-11 font-bold text-[var(--rp-link)]" data-testid={`button-claim-${c.code}`}
          onClick={() => { setPreselect(c.code); formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }); }}>
          فتحته، أرسل الإثبات
        </button>
      ),
    },
  ];
  const claimColumns: DataColumn<LoyaltyClaim>[] = [
    { key: "product", header: "المنتج", cell: (c) => <>{c.productNameAr}<div className="text-[13px] text-[var(--rp-ink-500)]"><bdi dir="ltr">{c.code}</bdi></div></> },
    { key: "status", header: "الحالة", cell: (c) => <StatusChip tone={CLAIM_TONES[c.status]}>{POINTS_CLAIM_STATUS_LABELS[c.status]}</StatusChip> },
    { key: "pts", header: "النقاط", cell: (c) => c.status === "approved" || c.status === "reversed" ? pointsText(c.awardedPoints ?? 0) : `${pointsText(c.expectedPoints)} متوقعة` },
    { key: "note", header: "ملاحظة", cell: (c) => c.rejectReason ?? (c.declaredAmount != null ? `المبلغ المعلن ${formatNumber(c.declaredAmount)} ر.س` : "—") },
    { key: "date", header: "التاريخ", cell: (c) => formatDate(c.decidedAt ?? c.createdAt) },
  ];
  const ledgerColumns: DataColumn<LoyaltyLedgerEntry>[] = [
    { key: "kind", header: "الحركة", cell: (l) => POINTS_LEDGER_KIND_LABELS[l.kind] },
    { key: "pts", header: "النقاط", cell: (l) => signed(l.points) },
    { key: "note", header: "التفاصيل", cell: (l) => l.noteAr ?? "—" },
    { key: "date", header: "التاريخ", cell: (l) => formatDate(l.createdAt) },
  ];
  const redemptionColumns: DataColumn<LoyaltyRedemption>[] = [
    { key: "reward", header: "المكافأة", cell: (r) => r.rewardNameAr },
    { key: "pts", header: "النقاط", cell: (r) => pointsText(r.points) },
    { key: "status", header: "الحالة", cell: (r) => <><StatusChip tone={REDEMPTION_TONES[r.status]}>{POINTS_REDEMPTION_STATUS_LABELS[r.status]}</StatusChip>{r.rejectReason && <div className="mt-1 text-[13px] text-[var(--rp-ink-500)]">{r.rejectReason}</div>}</> },
    {
      key: "voucher", header: "رمز القسيمة", cell: (r) => r.status !== "sent" ? "—" : !r.voucherCode ? "أُرسلت إلى بريدك" : revealed.has(r.id)
        ? <bdi dir="ltr" className="select-all font-bold tabular-nums" data-testid={`text-voucher-${r.id}`}>{r.voucherCode}</bdi>
        : <button type="button" className="min-h-11 font-bold text-[var(--rp-link)]" onClick={() => setRevealed((s) => new Set(s).add(r.id))} data-testid={`button-reveal-voucher-${r.id}`}>أظهر الرمز</button>,
    },
    { key: "date", header: "التاريخ", cell: (r) => formatDate(r.decidedAt ?? r.createdAt) },
  ];

  return (
    <AccountGate>
      <AccountLayout currentPath="/account/points">
        {isLoading || !data ? (
          <div className="h-56 animate-pulse bg-[var(--rp-surface-2)]" />
        ) : (
          <>
            <section className="rp-vault-hero flex flex-wrap items-center justify-between gap-6 p-5 md:p-8" aria-label="رصيد النقاط" style={{ borderRadius: "var(--rp-r-3)" }}>
              <div>
                <p className="text-[15px] font-semibold text-[var(--rp-on-dark-2)]">رصيدك في «نجوم ريال+»</p>
                <p className="rp-vault-balance tabular-nums" data-testid="text-points-balance">{formatNumber(data.balance)} <span className="text-[20px]">نقطة</span></p>
                {data.pendingPoints > 0 && <p className="mt-1 text-[15px] text-[var(--rp-on-dark-2)]">و{pointsText(data.pendingPoints)} قيد المراجعة</p>}
              </div>
              <div className="min-w-[220px] flex-1 md:max-w-[320px]">
                <p className="text-[15px] font-bold text-[var(--rp-lime)]">المستوى {data.level.labelAr}</p>
                <div className="rp-vault-bar mt-2" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(data.levelProgress * 100)} aria-label="التقدم إلى المستوى التالي"><span style={{ width: `${Math.round(data.levelProgress * 100)}%` }} /></div>
                <p className="mt-2 text-[14px] text-[var(--rp-on-dark-2)]">
                  {data.nextLevel ? `${pointsText(Math.max(0, data.nextLevel.min - data.lifetime))} للمستوى ${data.nextLevel.labelAr}` : "أعلى مستوى في البرنامج"}
                  {" · "}المستوى يعكس مجموع نقاطك فقط.
                </p>
                <span className="mt-3 flex flex-wrap gap-x-6"><Link href="/points" className="inline-flex min-h-11 items-center font-bold text-[var(--rp-lime)]" data-testid="link-points-vault">افتح خزنة النقاط ←</Link><Link href="/points/market" className="inline-flex min-h-11 items-center font-bold text-[var(--rp-lime)]" data-testid="link-account-points-market">سوق النقاط ←</Link></span>
              </div>
            </section>

            {!data.enabled && <div className="mt-5"><NoticeBox>برنامج النقاط متوقف حالياً. سجل نقاطك محفوظ أدناه، ولا يمكن طلب رموز أو مكافآت جديدة الآن.</NoticeBox></div>}

            <div className="mt-8">
              <SectionHeading title="كيف تكسب النقاط؟" description="ثلاث خطوات، ونراجع كل طلب يدوياً." />
              <ol className="mt-3 grid gap-3 text-[15px] md:grid-cols-3">
                <li className="border border-[var(--rp-line)] bg-white p-4"><b>1. اضغط «قدّم الآن» أو «زيارة…»</b><p className="mt-1 text-[var(--rp-ink-500)]">من صفحة أي منتج وأنت مسجّل الدخول، فيظهر لك رمز خاص بهذا المنتج.</p></li>
                <li className="border border-[var(--rp-line)] bg-white p-4"><b>2. افتح المنتج لدى الجهة</b><p className="mt-1 text-[var(--rp-ink-500)]">الرمز صالح 90 يوماً. لا ترسله للجهة؛ هو لنا فقط.</p></li>
                <li className="border border-[var(--rp-line)] bg-white p-4"><b>3. أرسل الإثبات هنا</b><p className="mt-1 text-[var(--rp-ink-500)]">نراجعه ونضيف النقاط، ثم تستبدلها من «خزنة النقاط».</p></li>
              </ol>
            </div>

            {data.enabled && (
              <div ref={formRef} className="mt-8 scroll-mt-28">
                <SectionHeading title="أرسل إثبات فتح منتج" description="اختر الرمز، وأرفق الإثبات، ونخبرك بالقرار هنا." />
                {openCodes.length ? (
                  <ClaimForm key={preselect} codes={openCodes} rules={(lookup?.rules ?? null) as LoyaltyRules | null} preselect={preselect} />
                ) : (
                  <div className="mt-4"><EmptyState art="saved" title="لا توجد رموز مفتوحة" text="اضغط «قدّم الآن» على بطاقة أو «زيارة…» على تمويل أو تأمين أو منصة استثمار، ويظهر رمزك هنا." action={<Link className="btn-primary" href="/cards">تصفح البطاقات</Link>} /></div>
                )}
              </div>
            )}

            {openCodes.length > 0 && (
              <div className="mt-8">
                <SectionHeading title="رموزك المفتوحة" description="كل رمز يُستخدم مرة واحدة، وتنتهي صلاحيته بعد 90 يوماً." />
                <div className="mt-4"><DataTable columns={codeColumns} rows={openCodes} rowKey={(c) => c.id} caption="رموز النقاط المفتوحة" /></div>
              </div>
            )}

            <div className="mt-8">
              <SectionHeading title="طلباتك" />
              <div className="mt-4">
                {data.claims.length ? <DataTable columns={claimColumns} rows={data.claims} rowKey={(c) => c.id} caption="طلبات النقاط" />
                  : <EmptyState title="لم ترسل أي طلب بعد" text="تظهر هنا طلباتك وحالة مراجعتها، وسبب الرفض إن رُفض طلب." />}
              </div>
            </div>

            {data.redemptions.length > 0 && (
              <div className="mt-8">
                <SectionHeading title="مكافآتك" description="رمز القسيمة يظهر لك وحدك بعد أن نرسل المكافأة." />
                <div className="mt-4"><DataTable columns={redemptionColumns} rows={data.redemptions} rowKey={(r) => r.id} caption="طلبات المكافآت" /></div>
              </div>
            )}

            <div className="mt-8">
              <SectionHeading title="سجل النقاط" description="كل حركة على رصيدك، ولا يُحذف منها شيء." />
              <div className="mt-4">
                {data.ledger.length ? <DataTable columns={ledgerColumns} rows={data.ledger} rowKey={(l) => l.id} caption="سجل النقاط" />
                  : <EmptyState title="لا حركات بعد" text="تظهر هنا النقاط التي تكسبها وتستبدلها." />}
              </div>
            </div>
            <p className="mt-6 text-[14px] text-[var(--rp-ink-500)]">يديره ريال بلس وحده، لا البنوك ولا الشركات. <Link href="/terms#points">شروط برنامج النقاط</Link></p>
          </>
        )}
      </AccountLayout>
    </AccountGate>
  );
}
