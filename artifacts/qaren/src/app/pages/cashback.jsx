// ريال+: partners' cashback, shown for pictures only (10 Dec 2026, the owner's word). The design is the design
// tool's own (.base44/pages/cashback.jsx); what changed: the partners and bills are examples and the page says
// so at its top, a bill cannot be uploaded (there is nobody to pay it), the visitor's place is not asked for,
// and the link to the map page is gone (that page needs a map package the site does not carry).
// It is not in the menu: it opens from its own address, /app/cashback.
import { useState } from "react";
import { createFileRoute } from "@/app/shim/router";
import { Info } from "lucide-react";
import { toast } from "sonner";
import CashbackHero from "@/app/components/cashback/CashbackHero";
import ClaimList from "@/app/components/cashback/ClaimList";
import PartnerList from "@/app/components/cashback/PartnerList";
import PartnerMap from "@/app/components/cashback/PartnerMap";
import SavingsPots from "@/app/components/cashback/SavingsPots";
import { useServerData } from "@/app/hooks/useServerData";
import { getCashbackOverview } from "@/app/lib/cashback-fns";

export const Route = createFileRoute("/_authed/cashback")({
  ssr: false,
  head: () => ({ meta: [{ title: "الكاش باك · ريال+" }] }),
  component: CashbackPage,
});

const RIYADH = { lat: 24.7136, lng: 46.6753 };

function CashbackPage() {
  const { data, loading, error } = useServerData(getCashbackOverview);
  const [focus, setFocus] = useState(null);
  const [category, setCategory] = useState("all");

  const partners = (data?.partners ?? []).filter((entry) => category === "all" || entry.category === category);
  const center = focus || RIYADH;
  const notYet = () => toast("هذي صفحة للعرض", { description: "رفع الفواتير يشتغل لما يصير عندنا شركاء." });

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
      <p className="flex items-start gap-2 rounded-[20px] bg-[#F6E6D9] px-4 py-3 text-[12px] font-bold leading-[1.8] text-[#6B4A2B]" data-testid="cashback-example">
        <Info className="mt-1 h-3.5 w-3.5 shrink-0" />
        صفحة للعرض فقط: الشركاء والفواتير والأرقام أمثلة. ما عندنا شركاء بعد، والكاش باك هنا ما هو حقيقي.
      </p>

      <CashbackHero earned={data?.totals?.earned ?? 0} count={data?.totals?.count ?? 0} onClaim={notYet} />

      <SavingsPots byDestination={data?.totals?.byDestination} onPick={notYet} />

      <h2 className="text-[16px] font-black text-ink">شركاؤنا حولك</h2>

      {/* Each side may shrink: the row of kinds scrolls inside its panel, not the page. */}
      <div className="grid gap-4 lg:grid-cols-[1.15fr_0.85fr]">
        <div className="min-w-0">
          <PartnerMap center={center} partners={partners.length} />
        </div>
        <div className="min-w-0">
          <PartnerList
            partners={partners}
            category={category}
            onCategory={setCategory}
            onFocus={(entry) => setFocus({ lat: entry.lat, lng: entry.lng })}
            onPick={notYet}
          />
        </div>
      </div>

      <ClaimList claims={data?.claims ?? []} />
    </div>
  );
}
