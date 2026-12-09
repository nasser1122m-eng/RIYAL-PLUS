import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@/app/shim/router";
import { MapPin, Navigation, Receipt } from "lucide-react";
import PageHeader from "@/app/components/PageHeader";
import PartnerDirectory from "@/app/components/cashback/PartnerDirectory";
import PartnerMapPanel from "@/app/components/cashback/PartnerMapPanel";
import { useServerData } from "@/app/hooks/useServerData";
import { getCashbackOverview } from "@/app/lib/cashback-fns";
import { CATEGORY_LABEL } from "@/app/lib/cashback-meta";
import { distanceKm } from "@/app/lib/geo";

export const Route = createFileRoute("/_authed/partners")({
  ssr: false,
  head: () => ({ meta: [{ title: "خريطة الشركاء · ريال+" }] }),
  component: PartnersMapPage,
});

const RIYADH = { lat: 24.7136, lng: 46.6753 };

function PartnersMapPage() {
  const { data, loading, error } = useServerData(getCashbackOverview);
  const [coords, setCoords] = useState(null);
  const [category, setCategory] = useState("all");
  const [selected, setSelected] = useState(null);

  function locate() {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (position) => setCoords({ lat: position.coords.latitude, lng: position.coords.longitude }),
      () => {},
      { timeout: 6000 },
    );
  }

  useEffect(() => {
    locate();
  }, []);

  const all = useMemo(
    () =>
      (data?.partners ?? [])
        .filter((partner) => partner.lat && partner.lng)
        .map((partner) => ({ ...partner, distance: distanceKm(coords, { lat: partner.lat, lng: partner.lng }) }))
        .sort((a, b) => (a.distance ?? 999) - (b.distance ?? 999) || b.cashback_pct - a.cashback_pct),
    [data, coords],
  );

  const counts = useMemo(() => {
    const base = { all: all.length };
    for (const partner of all) base[partner.category] = (base[partner.category] ?? 0) + 1;
    return base;
  }, [all]);

  const partners = all.filter((partner) => category === "all" || partner.category === category);
  const nearest = partners[0] ?? null;
  const center = coords || RIYADH;

  if (loading) return <div className="h-[560px] animate-pulse rounded-[30px] bg-white/70" />;

  if (error) {
    return (
      <div className="panel p-6">
        <p className="text-[13px] font-bold text-ink">تعذّر تحميل خريطة الشركاء</p>
        <p className="mt-1 text-[12px] text-ink-soft">{error.message}</p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="خريطة الشركاء"
        subtitle="أقرب شركائنا إليك مقسّمين حسب الفئة، مع نسبة الكاش باك والاتجاهات لكل موقع."
      >
        <button type="button" onClick={locate} className="btn-soft">
          <Navigation className="h-3.5 w-3.5" /> تحديد موقعي
        </button>
        <Link to="/cashback" className="btn-dark">
          <Receipt className="h-3.5 w-3.5" /> رفع فاتورة
        </Link>
      </PageHeader>

      {nearest && (
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-[30px] bg-ink px-5 py-5 text-white">
          <div className="flex items-center gap-3">
            <span className="grid h-11 w-11 place-items-center rounded-[16px] bg-white/12">
              <MapPin className="h-5 w-5 text-[#FFD98A]" />
            </span>
            <div>
              <p className="text-[10.5px] font-extrabold uppercase tracking-[0.06em] text-white/60">أقرب خصم متاح</p>
              <p className="mt-0.5 text-[18px] font-black leading-tight">{nearest.name_ar}</p>
              <p className="mt-0.5 text-[11.5px] font-semibold text-white/70">
                {CATEGORY_LABEL[nearest.category] || "شريك"}
                {nearest.distance != null ? ` · ${nearest.distance} كم منك` : ""}
                {nearest.address_ar ? ` · ${nearest.address_ar}` : ""}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span className="num text-[26px] font-black text-[#FFD98A]">{nearest.cashback_pct}%</span>
            <a
              href={`https://www.google.com/maps/dir/?api=1&destination=${nearest.lat},${nearest.lng}`}
              target="_blank"
              rel="noreferrer"
              className="rounded-full bg-white px-4 py-2 text-[12px] font-bold text-ink transition-colors hover:bg-[#FFF4EC]"
            >
              الاتجاهات
            </a>
          </div>
        </section>
      )}

      <div className="grid gap-4 lg:grid-cols-[1.35fr_0.65fr]">
        <PartnerMapPanel
          partners={partners}
          center={center}
          focus={selected ? { lat: selected.lat, lng: selected.lng } : null}
          me={coords}
          selectedId={selected?.id ?? null}
          onSelect={setSelected}
          onLocate={locate}
        />
        <PartnerDirectory
          partners={partners}
          category={category}
          counts={counts}
          onCategory={setCategory}
          onSelect={setSelected}
          selectedId={selected?.id ?? null}
        />
      </div>
    </div>
  );
}