import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@/app/shim/router";
import { Map as MapIcon } from "lucide-react";
import CashbackHero from "@/app/components/cashback/CashbackHero";
import ClaimDialog from "@/app/components/cashback/ClaimDialog";
import ClaimList from "@/app/components/cashback/ClaimList";
import PartnerList from "@/app/components/cashback/PartnerList";
import PartnerMap from "@/app/components/cashback/PartnerMap";
import SavingsPots from "@/app/components/cashback/SavingsPots";
import { useServerData } from "@/app/hooks/useServerData";
import { getCashbackOverview } from "@/app/lib/cashback-fns";
import { distanceKm } from "@/app/lib/geo";

export const Route = createFileRoute("/_authed/cashback")({
  ssr: false,
  head: () => ({ meta: [{ title: "الكاش باك · ريال+" }] }),
  component: CashbackPage,
});

const RIYADH = { lat: 24.7136, lng: 46.6753 };

function CashbackPage() {
  const { data, loading, error, reload } = useServerData(getCashbackOverview);
  const [coords, setCoords] = useState(null);
  const [focus, setFocus] = useState(null);
  const [category, setCategory] = useState("all");
  const [open, setOpen] = useState(false);
  const [partner, setPartner] = useState(null);
  const [destination, setDestination] = useState("travel");

  useEffect(() => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (position) => setCoords({ lat: position.coords.latitude, lng: position.coords.longitude }),
      () => {},
      { timeout: 6000 },
    );
  }, []);

  const partners = (data?.partners ?? [])
    .map((entry) => ({ ...entry, distance: distanceKm(coords, { lat: entry.lat, lng: entry.lng }) }))
    .filter((entry) => category === "all" || entry.category === category)
    .sort((a, b) => (a.distance ?? 999) - (b.distance ?? 999));

  const center = focus || coords || RIYADH;

  function openClaim(nextPartner, nextDestination) {
    setPartner(nextPartner ?? null);
    setDestination(nextDestination ?? "travel");
    setOpen(true);
  }

  if (loading) {
    return <div className="h-[520px] animate-pulse rounded-[30px] bg-white/70" />;
  }

  if (error) {
    return (
      <div className="panel p-6">
        <p className="text-[13px] font-bold text-ink">تعذّر تحميل قسم الكاش باك</p>
        <p className="mt-1 text-[12px] text-ink-soft">{error.message}</p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <CashbackHero
        earned={data?.totals?.earned ?? 0}
        count={data?.totals?.count ?? 0}
        onClaim={() => openClaim(null, "travel")}
      />

      <SavingsPots byDestination={data?.totals?.byDestination} onPick={(pot) => openClaim(null, pot)} />

      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[16px] font-black text-ink">شركاؤنا حولك</h2>
        <Link to="/partners" className="btn-soft">
          <MapIcon className="h-3.5 w-3.5" /> الخريطة التفاعلية
        </Link>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.15fr_0.85fr]">
        <PartnerMap center={center} partners={partners.length} />
        <PartnerList
          partners={partners}
          category={category}
          onCategory={setCategory}
          onFocus={(entry) => setFocus({ lat: entry.lat, lng: entry.lng })}
          onPick={(entry) => openClaim(entry, "travel")}
        />
      </div>

      <ClaimList claims={data?.claims ?? []} />

      <ClaimDialog
        open={open}
        onOpenChange={setOpen}
        partners={data?.partners ?? []}
        partner={partner}
        destination={destination}
        onDone={reload}
      />
    </div>
  );
}