import { useEffect, useState } from "react";
import { Link } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import {
  getGetAdminMarketIndexEditionQueryKey,
  getGetMarketIndexQueryKey,
  getListAdminMarketIndexQueryKey,
  useDeleteMarketIndexDraft,
  useGenerateMarketIndexDraft,
  useGetAdminMarketIndexEdition,
  useListAdminMarketIndex,
  usePublishMarketIndexEdition,
  useUpdateMarketIndexDraft,
  type MarketIndexChanges,
  type MarketIndexEdition,
  type MarketIndexSummary,
  type MarketItem,
} from "@workspace/api-client-react";
import { AdminPage } from "@/components/admin/shell";
import {
  ActionButton,
  ErrorBlock,
  KeyValueList,
  LoadingBlock,
  PageHeader,
  SectionTitle,
  controlClass,
} from "@/components/admin/kit";
import { DataTable, EmptyState, NoticeBox, StatusChip, type DataColumn } from "@/components/rp/primitives";
import { formatRelativeTime } from "@/lib/admin-labels";
import { formatNumber } from "@/lib/format";
import { useToast } from "@/hooks/use-toast";

/** Gregorian month in Riyadh (UTC+3), matching the server default. */
function riyadhMonth(): string {
  const d = new Date(Date.now() + 3 * 3_600_000);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

const names = (items: MarketItem[]) => items.map((i) => i.nameAr).join("، ");

function ChangesSummary({ changes }: { changes: MarketIndexChanges | null }) {
  if (!changes) return <p className="text-[15px] text-[var(--rp-ink-500)]">أول إصدار: لا يوجد إصدار منشور قبله للمقارنة.</p>;
  const rows: [string, MarketItem[]][] = [
    ["بطاقات أضيفت", changes.cardsAdded],
    ["بطاقات أزيلت", changes.cardsRemoved],
    ["تغيّرت رسومها", changes.feeChanges.map((c) => c.item)],
    ["تغيّرت مكافآتها أو شروطها", changes.cardsChanged.map((c) => c.item)],
    ["عروض بدأت", changes.offersStarted],
    ["عروض انتهت", changes.offersEnded],
  ];
  return <>
    <p className="mb-3 text-[15px] text-[var(--rp-ink-500)]">مقارنة مع {changes.previousMonthLabelAr}.</p>
    <KeyValueList items={rows.map(([label, items]) => ({
      label,
      value: items.length ? <span title={names(items)}>{formatNumber(items.length)}{items.length <= 5 && ` — ${names(items)}`}</span> : "لا شيء",
    }))} />
  </>;
}

function Review({ edition, onDeleted }: { edition: MarketIndexEdition; onDeleted: () => void }) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [intro, setIntro] = useState(edition.introAr ?? "");
  useEffect(() => setIntro(edition.introAr ?? ""), [edition.id, edition.introAr]);
  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: getListAdminMarketIndexQueryKey() }),
      queryClient.invalidateQueries({ queryKey: getGetAdminMarketIndexEditionQueryKey(edition.id) }),
      queryClient.invalidateQueries({ queryKey: getGetMarketIndexQueryKey() }),
    ]);
  };
  const fail = (error: Error) => toast({ variant: "destructive", description: error.message });
  const save = useUpdateMarketIndexDraft();
  const regenerate = useGenerateMarketIndexDraft();
  const publish = usePublishMarketIndexEdition();
  const remove = useDeleteMarketIndexDraft();
  const draft = edition.status === "draft";
  const dirty = (edition.introAr ?? "") !== intro.trim();
  const { content } = edition;

  return <section aria-label={`مراجعة ${edition.titleAr}`} className="mt-8 border-t border-[var(--rp-line)] pt-2">
    <SectionTitle action={<StatusChip tone={draft ? "amber" : "green"}>{draft ? "مسودة" : "منشور"}</StatusChip>}>{edition.titleAr}</SectionTitle>
    <KeyValueList items={[
      { label: "وُلّدت", value: formatRelativeTime(String(edition.generatedAt)) },
      { label: "نُشرت", value: edition.publishedAt ? formatRelativeTime(String(edition.publishedAt)) : "—" },
      { label: "البطاقات", value: `${formatNumber(content.totals.cards)} (${formatNumber(content.totals.cashbackCards)} كاش باك)` },
      { label: "العروض النشطة", value: formatNumber(content.totals.activeOffers) },
    ]} />

    <SectionTitle>الخلاصة كما ستظهر للزوار</SectionTitle>
    {content.summaryLinesAr.length
      ? <ul className="list-disc space-y-1 ps-5 text-[15px] leading-7">{content.summaryLinesAr.map((l) => <li key={l}>{l}</li>)}</ul>
      : <p className="text-[15px] text-[var(--rp-ink-500)]">لا توجد قيم معلنة كافية لأي سطر.</p>}
    <p className="mt-2 text-[14px] font-semibold text-[var(--rp-ink-700)]">{content.citationAr}</p>

    <SectionTitle>ما الذي تغيّر</SectionTitle>
    <ChangesSummary changes={content.changes} />

    <SectionTitle>مقدمة المالك</SectionTitle>
    <textarea
      aria-label="مقدمة المالك"
      className={`${controlClass} !h-auto min-h-[120px] w-full py-2 leading-7`}
      maxLength={1200}
      value={intro}
      disabled={!draft}
      onChange={(e) => setIntro(e.target.value)}
      placeholder="سطران أو ثلاثة عن أبرز ما في هذا الشهر (اختياري)."
    />
    {draft ? <div className="mt-4 flex flex-wrap gap-2">
      <ActionButton pending={save.isPending} disabled={!dirty}
        onClick={() => save.mutate({ id: edition.id, data: { introAr: intro.trim() || null } }, { onSuccess: () => { toast({ description: "حُفظت المقدمة" }); void refresh(); }, onError: fail })}>
        حفظ المقدمة
      </ActionButton>
      <ActionButton pending={regenerate.isPending} disabled={dirty}
        onClick={() => regenerate.mutate({ data: { month: edition.month } }, { onSuccess: () => { toast({ description: "أُعيد توليد المسودة من بيانات اليوم" }); void refresh(); }, onError: fail })}>
        إعادة التوليد
      </ActionButton>
      <ActionButton variant="primary" pending={publish.isPending} disabled={dirty}
        onClick={() => {
          if (!window.confirm(`نشر ${edition.titleAr}؟ لا يمكن تعديل الإصدار بعد نشره.`)) return;
          publish.mutate({ id: edition.id }, { onSuccess: () => { toast({ description: "نُشر الإصدار" }); void refresh(); }, onError: fail });
        }}>
        نشر
      </ActionButton>
      <ActionButton pending={remove.isPending}
        onClick={() => {
          if (!window.confirm("حذف هذه المسودة؟")) return;
          remove.mutate({ id: edition.id }, { onSuccess: () => { toast({ description: "حُذفت المسودة" }); onDeleted(); void queryClient.invalidateQueries({ queryKey: getListAdminMarketIndexQueryKey() }); }, onError: fail });
        }}>
        حذف المسودة
      </ActionButton>
      {dirty && <p className="w-full text-[14px] text-[var(--rp-ink-500)]">احفظ المقدمة قبل إعادة التوليد أو النشر.</p>}
    </div>
      : <p className="mt-4 text-[15px]">الإصدار منشور ولا يتغير. <Link href={`/market-index/${edition.month}`} className="font-bold text-[var(--rp-link)]">فتح الصفحة العامة</Link></p>}
  </section>;
}

export default function AdminMarketIndex() {
  const list = useListAdminMarketIndex();
  const generate = useGenerateMarketIndexDraft();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [month, setMonth] = useState(riyadhMonth);
  const [selected, setSelected] = useState<number | null>(null);
  const rows = list.data ?? [];
  const activeId = selected ?? rows.find((r) => r.status === "draft")?.id ?? rows[0]?.id ?? null;
  const edition = useGetAdminMarketIndexEdition(activeId ?? 0, { query: { queryKey: getGetAdminMarketIndexEditionQueryKey(activeId ?? 0), enabled: activeId != null } });
  const existing = rows.find((r) => r.month === month);

  const columns: DataColumn<MarketIndexSummary>[] = [
    { key: "title", header: "الإصدار", cell: (r) => <button type="button" className="font-bold text-[var(--rp-link)]" onClick={() => setSelected(r.id)} aria-pressed={r.id === activeId}>{r.titleAr}</button> },
    { key: "status", header: "الحالة", cell: (r) => <StatusChip tone={r.status === "draft" ? "amber" : "green"}>{r.status === "draft" ? "مسودة" : "منشور"}</StatusChip> },
    { key: "generated", header: "وُلّدت", cell: (r) => formatRelativeTime(String(r.generatedAt)) },
    { key: "published", header: "نُشرت", cell: (r) => r.publishedAt ? formatRelativeTime(String(r.publishedAt)) : "—" },
  ];

  return <AdminPage path="/admin/market-index" title="مؤشر ريال+" description="تقرير شهري عن سوق البطاقات والعروض. تولّد مسودة من بيانات اليوم، تراجعها، ثم تنشرها بنفسك.">
    <PageHeader
      title="الإصدارات الشهرية"
      description="المسودة صورة من الكتالوج وقت توليدها. بعد النشر لا يتغير الإصدار مهما تغيّرت البيانات."
      actions={<>
        <label className="flex items-center gap-2 text-[14px]">الشهر
          <input type="month" className={controlClass} value={month} max={riyadhMonth()} onChange={(e) => setMonth(e.target.value)} />
        </label>
        <ActionButton variant="primary" pending={generate.isPending} disabled={!/^\d{4}-\d{2}$/.test(month) || month > riyadhMonth() || existing?.status === "published"}
          onClick={() => generate.mutate({ data: { month } }, {
            onSuccess: (row) => { setSelected(row.id); toast({ description: `وُلّدت مسودة ${row.titleAr}` }); void queryClient.invalidateQueries({ queryKey: getListAdminMarketIndexQueryKey() }); void queryClient.invalidateQueries({ queryKey: getGetAdminMarketIndexEditionQueryKey(row.id) }); },
            onError: (error: Error) => toast({ variant: "destructive", description: error.message }),
          })}>
          {existing?.status === "draft" ? "إعادة توليد المسودة" : "ولّد مسودة"}
        </ActionButton>
      </>}
    />
    <NoticeBox>لا يُنشر أي إصدار تلقائياً. «ما الذي تغيّر» يقارن بآخر إصدار منشور قبل هذا الشهر؛ إن نشرت شهراً آخر بعد توليد المسودة فأعد توليدها.</NoticeBox>
    <div className="mt-6">
      {list.isLoading ? <LoadingBlock rows={3} />
        : list.error ? <ErrorBlock message={list.error instanceof Error ? list.error.message : undefined} />
        : !rows.length ? <EmptyState title="لا توجد إصدارات بعد" text="اختر الشهر ثم «ولّد مسودة» لتجهيز أول إصدار." />
        : <DataTable columns={columns} rows={rows} rowKey={(r) => r.id} />}
    </div>
    {activeId != null && (edition.isLoading ? <LoadingBlock rows={4} />
      : edition.data ? <Review key={edition.data.id} edition={edition.data} onDeleted={() => setSelected(null)} />
      : null)}
  </AdminPage>;
}
