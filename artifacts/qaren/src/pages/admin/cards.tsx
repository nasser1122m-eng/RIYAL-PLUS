import * as React from "react";
import {
  CardStatus,
  useListAdminCards,
  useListBanks,
  type CreditCard,
} from "@workspace/api-client-react";
import { Plus } from "lucide-react";
import { Link, useSearch } from "wouter";
import { AdminPage } from "@/components/admin/shell";
import {
  DataTable,
  SectionHeading,
  StatusChip,
  type DataColumn,
} from "@/components/rp/primitives";
import { CardFormDialog } from "@/components/admin/card-form-dialog";
import { getCardImage } from "@/lib/card-assets";
import { formatSAR } from "@/lib/format";
import {
  CARD_CATEGORY_LABELS,
  CARD_STATUS_LABELS,
} from "@/lib/labels";
import {
  ErrorBlock,
  FilterBar,
  FilterField,
  LoadingBlock,
  Pagination,
} from "@/components/admin/kit";
import { ListControls } from "@/components/admin/list-controls";
import { ListRecordActions } from "@/components/admin/list-record-actions";
import { formatRelativeTime, recordHref } from "@/lib/admin-labels";

export default function AdminCards() {
  return (
    <AdminPage
      path="/admin/cards"
      title="البطاقات"
      description="إضافة البطاقات وتعديل معلوماتها وصورها."
    >
      <Content />
    </AdminPage>
  );
}

function Content() {
  const searchText = useSearch();
  const search = React.useMemo(
    () => new URLSearchParams(searchText),
    [searchText],
  );
  const [q, setQ] = React.useState("");
  const [bankId, setBankId] = React.useState(search.get("bankId") || "");
  const [status, setStatus] = React.useState<CardStatus | "">(
    (search.get("status") as CardStatus) || "",
  );
  const [sort, setSort] = React.useState<"updated" | "name" | "created">("updated");
  const [includeArchived, setIncludeArchived] = React.useState(false);
  const [offset, setOffset] = React.useState(0);
  const { data, isLoading, isError, error, refetch } = useListAdminCards({
    q: q || undefined,
    bankId: bankId ? Number(bankId) : undefined,
    status: status || undefined,
    includeArchived,
    sort,
    limit: 25,
    offset,
  });
  const { data: banks } = useListBanks();
  const [open, setOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<CreditCard | null>(null);

  const openForm = (card: CreditCard | null) => {
    setEditing(card);
    setOpen(true);
  };


  const columns: DataColumn<CreditCard>[] = [
    {
      key: "name",
      header: "البطاقة",
      cell: (card) => (
        <div className="flex items-center gap-3">
          {getCardImage(card.nameAr, card.imageUrl) ? (
            <img
              src={getCardImage(card.nameAr, card.imageUrl)}
              alt=""
              className="w-32 aspect-[1.586/1] object-contain rounded-[4px] border border-[var(--rp-line)] bg-white shrink-0 p-1"
            />
          ) : (
            <div
              className="w-32 aspect-[1.586/1] flex items-center justify-center rounded-[4px] border border-[var(--rp-line)] bg-[var(--rp-surface-2)] shrink-0 text-[10px] text-[var(--rp-ink-500)]"
            >
              بدون صورة
            </div>
          )}
          <div className={card.archivedAt ? "text-[var(--rp-ink-500)]" : ""}>
            <Link href={recordHref("card", card.id)} className="font-bold">
              {card.nameAr}
            </Link>
            {card.archivedAt && <StatusChip tone="neutral">مؤرشف</StatusChip>}
            <p className="text-[13px] text-[var(--rp-ink-500)]">
              {card.categories
                .map((category) => CARD_CATEGORY_LABELS[category])
                .join("، ")}
            </p>
          </div>
        </div>
      ),
    },
    {
      key: "updatedAt",
      header: "آخر تحديث",
      cell: (card) => formatRelativeTime(String(card.updatedAt)),
    },
    { key: "bank", header: "البنك", cell: (card) => card.bank.nameAr },
    {
      key: "fee",
      header: "الرسوم",
      cell: (card) =>
        card.annualFee == null ? "غير محددة" : card.annualFee === 0 ? "بدون رسوم" : formatSAR(card.annualFee),
    },
    {
      key: "actions",
      header: "إجراءات",
      cell: (card) => (
        <ListRecordActions
          entityType="card"
          id={card.id}
          archived={!!card.archivedAt}
          onEdit={() => openForm(card)}
          onChanged={() => void refetch()}
        />
      ),
    },
  ];

  return (
    <>
      <div className="flex items-start justify-between gap-4">
        <SectionHeading
          title="البطاقات"
          description="إدارة معلومات البطاقات ومزاياها."
        />
        <div className="flex gap-2">
          <button
            data-testid="button-add-card"
            className="btn-primary shrink-0"
            onClick={() => openForm(null)}
          >
            <Plus className="me-2 inline h-4 w-4" /> إضافة
          </button>
        </div>
      </div>
      <div className="mb-4 max-w-3xl space-y-1 text-[13px] text-[var(--rp-ink-500)]">
        <p>
          التقييم المحسوب المعروض للزوار (من 0 إلى 5) يعتمد على إنفاق مرجعي
          قدره 8,000 ر.س شهرياً: صافي القيمة السنوية = المكافآت المقدّرة بعد
          سقف الكاش باك − الرسوم السنوية − رسوم المشتريات الدولية. نقسم الصافي
          على 200 ونحصر النتيجة بين 0 و5 ثم نقرّبها إلى منزلة واحدة.
        </p>
        <p>
          تتغير النتيجة تلقائياً عند تعديل بيانات البطاقة. التقييم اليدوي
          المحفوظ في النموذج مستقل عنها؛ ولا نقدّر قيمة نقدية للأميال دون
          سعر تحويل معلوم. التوصيات الشخصية ترتب البطاقات المؤهلة بالراتب
          أولاً بحسب صافي قيمتها لنمط إنفاق الزائر.
        </p>
      </div>
      <FilterBar>
        <ListControls
          q={q}
          onQ={(value) => {
            setQ(value);
            setOffset(0);
          }}
          sort={sort}
          onSort={setSort}
          includeArchived={includeArchived}
          onIncludeArchived={setIncludeArchived}
        >
          <FilterField label="البنك">
            <select
              className="h-10 rounded-[4px] border px-3"
              value={bankId}
              onChange={(e) => {
                setBankId(e.target.value);
                setOffset(0);
              }}
            >
              <option value="">كل البنوك</option>
              {banks?.map((bank) => (
                <option key={bank.id} value={bank.id}>
                  {bank.nameAr}
                </option>
              ))}
            </select>
          </FilterField>
          <FilterField label="حالة البطاقة">
            <select
              className="h-10 rounded-[4px] border px-3"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value as CardStatus | "");
                setOffset(0);
              }}
            >
              <option value="">الكل</option>
              {Object.entries(CARD_STATUS_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </FilterField>
        </ListControls>
      </FilterBar>
      {isLoading ? (
        <LoadingBlock />
      ) : isError ? (
        <ErrorBlock
          message={
            error instanceof Error ? error.message : "تعذر تحميل البطاقات."
          }
        />
      ) : (
        <div className="mt-5">
          <DataTable
            columns={columns}
            rows={data?.items || []}
            rowKey={(card) => card.id}
            empty="لا توجد بطاقات مطابقة. عدّل الفلاتر أو أضف بطاقة جديدة."
          />
          <Pagination
            total={data?.total ?? 0}
            limit={25}
            offset={offset}
            onChange={setOffset}
          />
        </div>
      )}
      <CardFormDialog
        open={open}
        onOpenChange={setOpen}
        card={editing}
        onSaved={() => void refetch()}
      />
    </>
  );
}


function Loading() {
  return <div className="mt-5 h-56 animate-pulse bg-[var(--rp-surface-2)]" />;
}
