import type { RefObject } from "react";
import type { Bank } from "@workspace/api-client-react";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { FilterPanel, type CardFilters } from "./filter-panel";

export function FilterSheet({
  open,
  onOpenChange,
  banks,
  filters,
  onChange,
  onClear,
  count,
  openerRef,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  /** Button that opened the drawer; focus returns to it on close (controlled sheets have no Radix trigger). */
  openerRef?: RefObject<HTMLElement | null>;
  banks?: Bank[];
  filters: CardFilters;
  onChange: (x: CardFilters) => void;
  onClear: () => void;
  count: number;
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        onCloseAutoFocus={(e) => {
          if (openerRef?.current) {
            e.preventDefault();
            openerRef.current.focus();
          }
        }}
        className="rp-public-portal max-h-[88dvh] overflow-auto rounded-t-[24px] p-0 sm:mx-auto sm:max-w-2xl"
      >
        <div className="sticky top-0 z-10 border-b border-[var(--rp-line)] bg-white px-5 pb-3 pt-3">
          <span className="mx-auto block h-1 w-10 rounded-full bg-[var(--rp-line-strong)]" />
          <SheetTitle className="mt-3 text-right text-[20px] font-bold">
            تصفية النتائج
          </SheetTitle>
        </div>
        <div className="px-5 py-4">
          <FilterPanel
            framed={false}
            banks={banks}
            filters={filters}
            onChange={onChange}
            onClear={onClear}
          />
        </div>
        <div className="sticky bottom-0 flex gap-3 border-t border-[var(--rp-line)] bg-white px-5 py-3">
          <button
            type="button"
            className="btn-outline flex-1"
            onClick={onClear}
          >
            مسح
          </button>
          <button
            type="button"
            data-testid="button-apply-filters"
            className="btn-primary flex-[2]"
            onClick={() => onOpenChange(false)}
          >
            عرض {count} نتيجة
          </button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
