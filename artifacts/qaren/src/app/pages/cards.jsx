// Adapted for ريال+: wording only (a statement is uploaded and read on the device; no bank is linked).
import { useState } from "react";
import { Link, createFileRoute } from "@/app/shim/router";
import { CreditCard, Info, Search, Sparkles } from "lucide-react";
import CardTile from "@/app/components/cards/CardTile";
import WalletDialog from "@/app/components/cards/WalletDialog";
import WalletPanel from "@/app/components/cards/WalletPanel";
import EmptyState from "@/app/components/EmptyState";
import PageHeader from "@/app/components/PageHeader";
import { base44 } from "@/app/api/base44Client";
import { useServerData } from "@/app/hooks/useServerData";
import { CATEGORIES, categoryMeta } from "@/app/lib/categories";
import { money } from "@/app/lib/format";
import { recommendCards } from "@/app/lib/server-fns";
import { getCardWallet } from "@/app/lib/wallet-fns";
import { cn } from "@/app/lib/utils";

export const Route = createFileRoute("/_authed/cards")({
  ssr: false,
  head: () => ({ meta: [{ title: "مستشار البطاقات · ريال+" }] }),
  component: CardsPage,
});

function CardsPage() {
  const { data, loading } = useServerData(recommendCards);
  const [tab, setTab] = useState("mix");
  const [query, setQuery] = useState("");
  const [preference, setPreference] = useState(null);
  const [walletOpen, setWalletOpen] = useState(false);

  const wallet = useServerData(getCardWallet, preference ? { preference } : {});
  const activePreference = preference || wallet.data?.preference || "value";

  const mix = wallet.data?.recommendation ?? data?.mix;
  const catalog = data?.catalog ?? [];
  const hasMix = (mix?.cards?.length ?? 0) > 0;

  const choosePreference = async (value) => {
    setPreference(value);
    try {
      await base44.auth.updateMe({ card_preference: value });
    } catch {
      /* remembered next visit when it saves */
    }
  };

  const saveWallet = async (slugs) => {
    await base44.auth.updateMe({ card_wallet: slugs });
    await wallet.reload();
  };

  const removeCard = (slug) => saveWallet((wallet.data?.walletSlugs ?? []).filter((value) => value !== slug));

  const needle = query.trim();
  const filteredCatalog = needle
    ? catalog.filter((card) => `${card.name} ${card.issuer} ${card.bank_slug}`.includes(needle))
    : catalog;
  const bankCount = new Set(catalog.map((card) => card.issuer)).size;

  const cardForCategory = (key) => (mix?.cards ?? []).find((card) => card.assigned.includes(key));

  return (
    <div className="space-y-5">
      <PageHeader
        title="مستشار البطاقات"
        subtitle="نقرأ بطاقاتك من كشوفك، ونقارن محفظتك الحالية بأفضل محفظة لإنفاقك — كاش باك أو أميال أو نقاط أو أعلى قيمة."
      />

      <p className="rounded-[20px] bg-[#FFE9B8] px-4 py-3 text-[12.5px] font-semibold leading-[1.8] text-[#8A5A00]">
        الأرقام تقديرية: محسوبة من نِسب كل بطاقة المنشورة على صرفك، بدون سقوف الكاش باك الشهرية وشروط الحد الأدنى. العائد
        الفعلي حسب شروط البنك.
      </p>

      {wallet.data && (
        <WalletPanel
          data={wallet.data}
          preference={activePreference}
          onPreference={choosePreference}
          onAdd={() => setWalletOpen(true)}
          onRemove={removeCard}
        />
      )}

      <WalletDialog
        open={walletOpen}
        onOpenChange={setWalletOpen}
        catalog={catalog}
        selected={wallet.data?.walletSlugs ?? []}
        onSave={saveWallet}
      />

      <div className="flex gap-1.5">
        {[
          { key: "mix", label: "التوزيع المثالي" },
          { key: "catalog", label: `الكتالوج · ${catalog.length}` },
        ].map((option) => (
          <button
            key={option.key}
            type="button"
            onClick={() => setTab(option.key)}
            className={cn(
              "rounded-full px-5 py-2.5 text-[13px] font-bold transition-colors",
              tab === option.key
                ? "bg-brand text-white shadow-[0_8px_20px_rgba(243,107,79,0.3)]"
                : "bg-white text-ink-soft hover:bg-[#FFF0E6] hover:text-ink",
            )}
          >
            {option.label}
          </button>
        ))}
      </div>

      {loading && (
        <div className="grid gap-4 lg:grid-cols-3">
          {[0, 1, 2].map((row) => (
            <div key={row} className="h-[220px] animate-pulse rounded-[26px] bg-white/70" />
          ))}
        </div>
      )}

      {!loading && tab === "mix" && !hasMix && (wallet.data?.recommendation?.totalSpend ?? 0) > 0 && (
        <div className="panel p-6">
          <p className="text-[13px] font-bold text-ink">لا بطاقة في هذا التفضيل تتفوّق على أساس 1% لفئاتك</p>
          <p className="mt-1 text-[12px] leading-[1.8] text-ink-soft">
            الفرق مقابل محفظتك الحالية ظاهر أعلاه — جرّب «أعلى قيمة» أو «كاش باك» لترى مزيج الفئات.
          </p>
        </div>
      )}

      {!loading && tab === "mix" && !hasMix && (wallet.data?.recommendation?.totalSpend ?? 0) === 0 && (
        <EmptyState
          icon={CreditCard}
          title="نحتاج بعض الإنفاق لنبدأ"
          body="ارفع كشف حسابك، ونقيّم كل بطاقات الكتالوج مقابل صرفك الفعلي."
          action={
            <Link to="/accounts" className="rounded-full bg-brand px-5 py-2.5 text-[12.5px] font-semibold text-white">
              ارفع كشف حسابك
            </Link>
          }
        />
      )}

      {!loading && tab === "mix" && hasMix && (
        <>
          <section className="relative overflow-hidden rounded-[34px] bg-ink p-7 text-white shadow-[0_20px_50px_rgba(56,45,54,0.28)] sm:p-8">
            <div aria-hidden="true" className="pointer-events-none absolute -right-20 -top-24 h-60 w-60 rounded-full bg-brand/40 blur-3xl" />
            <div aria-hidden="true" className="pointer-events-none absolute -bottom-28 -left-16 h-56 w-56 rounded-full bg-[#FFD98A]/20 blur-3xl" />
            <div className="relative flex flex-wrap items-end justify-between gap-5">
              <div>
                <p className="flex items-center gap-1.5 text-[11px] font-extrabold tracking-[0.04em] text-[#FFD98A]">
                  <Sparkles className="h-3.5 w-3.5" /> محفظتك المثالية
                </p>
                <p className="num mt-2 text-[46px] font-black leading-[1.1] sm:text-[52px]">{money(mix.savings)}</p>
                <p className="mt-1.5 text-[12.5px] leading-[1.7] text-white/70">
                  عائد إضافي سنوياً عن بطاقة 1% ثابتة، بعد {money(mix.fees)} رسوم سنوية
                </p>
              </div>
              <div className="space-y-1 text-[11.5px] text-white/70">
                <p>
                  <span className="font-semibold text-white">{money(mix.totalSpend)}</span> إنفاق مُحلَّل سنوياً
                </p>
                <p>
                  <span className="font-semibold text-white">{money(mix.gross)}</span> إجمالي المكافآت المكتسبة
                </p>
                <p>
                  <span className="font-semibold text-white">{money(mix.baseline)}</span> من بطاقة 1% يومية
                </p>
              </div>
            </div>
          </section>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {mix.cards.map((card) => (
              <article key={card.id} className="rounded-[26px] border border-ink/[0.06] bg-white p-4 shadow-[0_10px_28px_rgba(56,45,54,0.08)]">
                <div
                  className="flex h-[96px] flex-col justify-between rounded-[20px] p-4 text-white"
                  style={{ background: `linear-gradient(135deg, ${card.color || "#F36B4F"} 0%, ${card.color || "#F36B4F"}b3 100%)` }}
                >
                  <div>
                    <p className="text-[12.5px] font-bold leading-tight">{card.name}</p>
                    <p className="text-[10px] text-white/70">{card.issuer}</p>
                  </div>
                  <p className="num text-[11px] font-semibold text-white/85">+{money(card.rewards)} بالسنة</p>
                </div>
                <p className="mt-3 text-[10px] font-bold text-ink-faint">استخدمها في</p>
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {card.assigned.map((key) => {
                    const meta = categoryMeta(key);
                    return (
                      <span key={key} className="chip" style={{ background: meta.tint, color: meta.ink }}>
                        {meta.label}
                      </span>
                    );
                  })}
                </div>
                <p className="mt-3 text-[10.5px] text-ink-faint">
                  {card.annual_fee ? `رسوم سنوية ${money(card.annual_fee)}` : "بدون رسوم سنوية"}
                </p>
              </article>
            ))}
          </div>

          <section className="panel p-7">
            <h2 className="text-[19px] font-extrabold text-ink">أين تُمرّر البطاقة</h2>
            <p className="mt-1 text-[12.5px] leading-[1.7] text-ink-soft">طابق الفئة لا المتجر — كل بطاقة في التوزيع تستحق مكانها.</p>
            <div className="mt-4 divide-y divide-ink/[0.05]">
              {CATEGORIES.map((category) => {
                const card = cardForCategory(category.key);
                const Icon = category.Icon;
                return (
                  <div key={category.key} className="flex items-center gap-3 py-2.5">
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full" style={{ background: category.tint }}>
                      <Icon className="h-3.5 w-3.5" style={{ color: category.ink }} />
                    </span>
                    <p className="flex-1 text-[12.5px] font-semibold text-ink">{category.label}</p>
                    <p className="text-end text-[11.5px] text-ink-soft">
                      {card ? (
                        <>
                          <span className="font-semibold text-ink">{card.name}</span>
                          <span className="block text-[10px] text-ink-faint">{card.issuer}</span>
                        </>
                      ) : (
                        <span className="text-ink-faint">أي بطاقة · أساس 1%</span>
                      )}
                    </p>
                  </div>
                );
              })}
            </div>
            <p className="mt-4 flex items-start gap-2 rounded-[20px] bg-[#FFF4EC] px-4 py-3.5 text-[12px] leading-[1.8] text-ink-soft">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
              محسوبة على {data?.days} يوماً من الإنفاق المصنّف، مُحوّلة إلى أساس سنوي. تُخصم الرسوم، ولا تُسند إلا الفئات التي
              تتفوّق فيها البطاقة على بطاقة 1% العادية.
            </p>
          </section>
        </>
      )}

      {!loading && tab === "catalog" && (
        <>
          <div className="panel p-5">
            <div className="relative">
              <Search className="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="ابحث باسم البطاقة أو البنك"
                className="h-12 w-full rounded-full border border-transparent bg-[#FFF4EC] pl-4 pr-11 text-[13px] font-semibold text-ink outline-none placeholder:font-normal placeholder:text-ink-faint focus-visible:ring-2 focus-visible:ring-brand/40"
              />
            </div>
            <p className="mt-3 px-1 text-[11.5px] font-semibold text-ink-faint">
              {filteredCatalog.length} بطاقة من أصل {catalog.length} · {bankCount} جهة إصدار
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredCatalog.map((card) => (
              <CardTile key={card.id} card={card} />
            ))}
          </div>

          {filteredCatalog.length === 0 && (
            <EmptyState
              icon={CreditCard}
              title="لا بطاقة بهذا الاسم"
              body="جرّب اسم بنك أو جزءاً من اسم البطاقة — الكتالوج يغطي 21 جهة إصدار سعودية."
            />
          )}

          <p className="px-1 text-[11px] leading-relaxed text-ink-faint">
            النقاط والأميال مُحوّلة إلى نسبة كاش باك فعلية حتى تُقارن البطاقات بعدل، والرسوم السنوية تُخصم في التوزيع.
          </p>
        </>
      )}
    </div>
  );
}