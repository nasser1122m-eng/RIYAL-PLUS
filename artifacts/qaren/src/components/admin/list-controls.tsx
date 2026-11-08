import type { ReactNode } from "react";
import {
  FilterField,
  SearchFilter,
  SelectFilter,
} from "@/components/admin/kit";
import type { AdminListSort } from "@workspace/api-client-react";

const sortOptions: { value: AdminListSort; label: string }[] = [
  { value: "updated", label: "آخر تحديث" },
  { value: "name", label: "الاسم" },
  { value: "created", label: "الأحدث إنشاءً" },
];

export function ListControls({
  q,
  onQ,
  sort,
  onSort,
  includeArchived,
  onIncludeArchived,
  children,
}: {
  q: string;
  onQ: (value: string) => void;
  sort: AdminListSort;
  onSort: (value: AdminListSort) => void;
  includeArchived: boolean;
  onIncludeArchived: (value: boolean) => void;
  children?: ReactNode;
}) {
  return (
    <>
      <SearchFilter value={q} onChange={onQ} />
      {children}
      <SelectFilter
        label="الترتيب"
        value={sort}
        onChange={(value) => value && onSort(value)}
        options={sortOptions}
        allLabel="آخر تحديث"
      />
      <FilterField label="الأرشيف">
        <label className="flex h-10 items-center gap-2 text-[14px] text-[var(--rp-ink-700)]">
          <input
            type="checkbox"
            checked={includeArchived}
            onChange={(event) => onIncludeArchived(event.target.checked)}
          />
          إظهار المؤرشفة
        </label>
      </FilterField>
    </>
  );
}
