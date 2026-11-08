import * as React from "react";
import {
  OfferStatus,
  useListAdminOffers,
  useListCompanies,
  type Offer,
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
import { OfferFormDialog } from "@/components/admin/offer-form-dialog";
import { formatRelativeExpiry } from "@/lib/format";
import {
  OFFER_STATUS_LABELS,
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

export default function AdminOffers() {
  return (
    <AdminPage
      path="/admin/offers"
      title="العروض"
      description="أضف العروض وعدّل تفاصيلها وشروطها."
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
  const [companyId, setCompanyId] = React.useState(
    search.get("companyId") || "",
  );
  const [status, setStatus] = React.useState<OfferStatus | "">(
    (search.get("status") as OfferStatus) || "",
  );
  const [expiring, setExpiring] = React.useState(
    search.get("expiring") === "1",
  );
  const [sort, setSort] = React.useState<"updated" | "name" | "created">("updated");
  const [includeArchived, setIncludeArchived] = React.useState(false);
  const [offset, setOffset] = React.useState(0);
  const { data, isLoading, isError, error, refetch } = useListAdminOffers({
    q: q || undefined,
    companyId: companyId ? Number(companyId) : undefined,
    status: status || undefined,
    expiring: expiring || undefined,
    includeArchived,
    sort,
    limit: 25,
    offset,
  });
  const { data: companies } = useListCompanies();
  const [open, setOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<Offer | null>(null);

  const openForm = (offer: Offer | null) => {
    setEditing(offer);
    setOpen(true);
  };

  const columns: DataColumn<Offer>[] = [
    {
      key: "offer",
      header: "العرض",
      cell: (offer) => (
        <div className="flex items-center gap-3">
          {offer.imageUrl ? (
            <img
              src={offer.imageUrl}
              alt=""
              className="w-16 h-10 object-contain rounded-[4px] border border-[var(--rp-line)] bg-white shrink-0 p-1"
            />
          ) : (
            <div
              className="w-16 h-10 flex items-center justify-center rounded-[4px] border border-[var(--rp-line)] bg-[var(--rp-surface-2)] shrink-0 text-[10px] text-[var(--rp-ink-500)]"
            >
              بدون صورة
            </div>
          )}
          <div className={offer.archivedAt ? "text-[var(--rp-ink-500)]" : ""}>
            <Link href={recordHref("offer", offer.id)} className="font-bold">
              {offer.discountValueAr || offer.titleAr}
            </Link>
            {offer.archivedAt && <StatusChip tone="neutral">مؤرشف</StatusChip>}
            <p className="text-[13px] text-[var(--rp-ink-500)]">
              {offer.company.nameAr}
            </p>
          </div>
        </div>
      ),
    },
    {
      key: "expiry",
      header: "الانتهاء",
      cell: (offer) => {
        const label = formatRelativeExpiry(offer.daysLeft) || "غير محدد";
        return offer.daysLeft != null &&
          offer.daysLeft >= 0 &&
          offer.daysLeft <= 7 ? (
          <span className="font-semibold text-[var(--rp-amber-700)]">
            {label}
          </span>
        ) : (
          label
        );
      },
    },
    {
      key: "updatedAt",
      header: "آخر تحديث",
      cell: (offer) => formatRelativeTime(String(offer.updatedAt)),
    },
    {
      key: "state",
      header: "حالة العرض",
      cell: (offer) => (
        <StatusChip
          tone={
            offer.status === "active"
              ? "green"
              : offer.status === "expired"
                ? "red"
                : "neutral"
          }
        >
          {OFFER_STATUS_LABELS[offer.status]}
        </StatusChip>
      ),
    },
    {
      key: "actions",
      header: "إجراءات",
      cell: (offer) => (
        <ListRecordActions
          entityType="offer"
          id={offer.id}
          archived={!!offer.archivedAt}
          onEdit={() => openForm(offer)}
          onChanged={() => void refetch()}
        />
      ),
    },
  ];

  return (
    <>
      <div className="flex items-start justify-between gap-4">
        <SectionHeading
          title="العروض"
          description="مراجعة حالة العروض وتواريخ انتهائها."
        />
        <div className="flex gap-2">
          <button
            data-testid="button-add-offer"
            className="btn-primary shrink-0"
            onClick={() => openForm(null)}
          >
            <Plus className="me-2 inline h-4 w-4" /> إضافة
          </button>
        </div>
      </div>
      <FilterBar>
        <ListControls
          q={q}
          onQ={(v) => {
            setQ(v);
            setOffset(0);
          }}
          sort={sort}
          onSort={setSort}
          includeArchived={includeArchived}
          onIncludeArchived={setIncludeArchived}
        >
          <FilterField label="الشركة">
            <select
              className="h-10 rounded-[4px] border px-3"
              value={companyId}
              onChange={(e) => setCompanyId(e.target.value)}
            >
              <option value="">كل الشركات</option>
              {companies?.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nameAr}
                </option>
              ))}
            </select>
          </FilterField>
          <FilterField label="حالة العرض">
            <select
              className="h-10 rounded-[4px] border px-3"
              value={status}
              onChange={(e) => setStatus(e.target.value as OfferStatus | "")}
            >
              <option value="">الكل</option>
              {Object.entries(OFFER_STATUS_LABELS).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </FilterField>
          <FilterField label="قرب الانتهاء">
            <label className="flex h-10 items-center gap-2 text-[14px]">
              <input
                type="checkbox"
                checked={expiring}
                onChange={(e) => setExpiring(e.target.checked)}
              />
              ينتهي خلال 7 أيام
            </label>
          </FilterField>
        </ListControls>
      </FilterBar>
      {isLoading ? (
        <LoadingBlock />
      ) : isError ? (
        <ErrorBlock
          message={
            error instanceof Error ? error.message : "تعذر تحميل العروض."
          }
        />
      ) : (
        <div className="mt-5">
          <DataTable
            columns={columns}
            rows={data?.items || []}
            rowKey={(offer) => offer.id}
            empty="لا توجد عروض مطابقة. عدّل الفلاتر أو أضف عرضاً جديداً."
          />
          <Pagination
            total={data?.total ?? 0}
            limit={25}
            offset={offset}
            onChange={setOffset}
          />
        </div>
      )}
      <OfferFormDialog
        open={open}
        onOpenChange={setOpen}
        offer={editing}
        onSaved={() => void refetch()}
      />
    </>
  );
}
