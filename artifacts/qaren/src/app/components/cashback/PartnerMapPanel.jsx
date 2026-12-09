import { Suspense, lazy } from "react";
import { Navigation } from "lucide-react";
import { CATEGORIES, CATEGORY_COLOR } from "@/app/lib/cashback-meta";

const MapCanvas = lazy(() => import("@/app/components/cashback/MapCanvas"));

export default function PartnerMapPanel({ partners, center, focus, me, selectedId, onSelect, onLocate }) {
  const present = CATEGORIES.filter((entry) => partners.some((partner) => partner.category === entry.key));

  return (
    <section className="panel flex flex-col overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          {present.map((entry) => (
            <span key={entry.key} className="flex items-center gap-1.5 text-[10.5px] font-bold text-ink-soft">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: CATEGORY_COLOR[entry.key] }} />
              {entry.label}
            </span>
          ))}
        </div>
        <button type="button" onClick={onLocate} className="btn-soft px-3 py-1.5 text-[11px]">
          <Navigation className="h-3 w-3" /> موقعي
        </button>
      </div>

      <div className="relative h-[340px] border-y border-ink/[0.06] sm:h-[440px] lg:h-[520px]">
        <Suspense fallback={<div className="h-full w-full animate-pulse bg-[#FFF4EC]" />}>
          <MapCanvas
            partners={partners}
            center={center}
            focus={focus}
            me={me}
            selectedId={selectedId}
            onSelect={onSelect}
          />
        </Suspense>
      </div>

      <p className="px-4 py-2 text-[10.5px] font-semibold text-ink-faint">
        {partners.length} شريكاً على الخريطة · اضغط المؤشر لعرض الخصم والاتجاهات
      </p>
    </section>
  );
}