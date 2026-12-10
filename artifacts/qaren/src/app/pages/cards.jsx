// Adapted for ريال+ (9 Dec 2026, the owner's order of the page): his cards with what is available and when to pay,
// then what he spends a month (read from his statement, or typed here: a statement is not a condition),
// then where to pay with each of them, then the wallet ريال+ suggests, all on that same spending.
// A card's limit, what is owed on it and its payment day are typed by him: a statement does not say them.
import { useEffect, useState } from "react";
import { Link, createFileRoute } from "@/app/shim/router";
import { CalendarClock, CreditCard, Info, Pencil, Plus, Search, Sparkles, Trash2 } from "lucide-react";
import CardTile from "@/app/components/cards/CardTile";
import WalletDialog from "@/app/components/cards/WalletDialog";
import EmptyState from "@/app/components/EmptyState";
import PageHeader from "@/app/components/PageHeader";
import { base44 } from "@/app/api/base44Client";
import { Button } from "@/app/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/app/components/ui/dialog";
import { useServerData } from "@/app/hooks/useServerData";
import { getCardsPage } from "@/app/lib/cards-page-fns";
import { categoryMeta } from "@/app/lib/categories";
import { fmtDate, money } from "@/app/lib/format";
import { cn } from "@/app/lib/utils";

export const Route = createFileRoute("/_authed/cards")({
  ssr: false,
  head: () => ({ meta: [{ title: "مستشار البطاقات · ريال+" }] }),
  component: CardsPage,
});

const daysText = (days) => (days === 0 ? "اليوم" : days === 1 ? "بكرة" : `بعد ${days} يوم`);

/** The card's own picture; a card the catalogue has no picture for shows its bank's colour. */
function Pic({ card, className }) {
  if (card.image) return <img src={card.image} alt={`صورة ${card.name}`} loading="lazy" className={cn("w-auto rounded-[7px]", className)} />;
  return <span aria-hidden="true" className={cn("inline-block aspect-[520/328] rounded-[7px]", className)} style={{ background: `linear-gradient(135deg, ${card.color} 0%, ${card.color}b3 100%)` }} />;
}

function DetailsDialog({ card, onClose, onSave }) {
  const [limit, setLimit] = useState("");
  const [owed, setOwed] = useState("");
  const [dueDay, setDueDay] = useState("");
  useEffect(() => {
    if (!card) return;
    setLimit(card.limit ? String(card.limit) : "");
    setOwed(card.owed ? String(card.owed) : "");
    setDueDay(card.dueDay ? String(card.dueDay) : "");
  }, [card]);
  const field = "h-12 w-full rounded-full border border-transparent bg-[#FFF4EC] px-4 text-[14px] font-semibold text-ink outline-none focus-visible:ring-2 focus-visible:ring-brand/40";
  const day = Number(dueDay);
  const dayOk = dueDay === "" || (Number.isInteger(day) && day >= 1 && day <= 31);
  return (
    <Dialog open={Boolean(card)} onOpenChange={(value) => !value && onClose()}>
      <DialogContent className="rounded-[26px] sm:max-w-[420px]">
        <DialogHeader>
          <DialogTitle className="text-[18px] font-extrabold tracking-tight">{card?.name}</DialogTitle>
          <DialogDescription className="text-[12.5px] leading-relaxed">
            هذي الأرقام تكتبها أنت من تطبيق بنكك، وتنحفظ في جهازك. كشف الحساب ما يذكرها.
          </DialogDescription>
        </DialogHeader>
        <label className="mt-1 block text-[12px] font-bold text-ink-soft">
          حد البطاقة (ر.س)
          <input inputMode="numeric" value={limit} onChange={(e) => setLimit(e.target.value.replace(/[^\d]/g, ""))} className={cn(field, "mt-1.5")} data-testid="card-limit" />
        </label>
        <label className="block text-[12px] font-bold text-ink-soft">
          عليك الحين (ر.س)
          <input inputMode="numeric" value={owed} onChange={(e) => setOwed(e.target.value.replace(/[^\d]/g, ""))} className={cn(field, "mt-1.5")} data-testid="card-owed" />
        </label>
        <label className="block text-[12px] font-bold text-ink-soft">
          يوم السداد من كل شهر (1 إلى 31)
          <input inputMode="numeric" value={dueDay} onChange={(e) => setDueDay(e.target.value.replace(/[^\d]/g, "").slice(0, 2))} className={cn(field, "mt-1.5")} data-testid="card-due" />
        </label>
        {!dayOk && <p className="rounded-xl bg-rose-soft px-3 py-2 text-[11.5px] font-semibold text-rose">اكتب يوم من 1 إلى 31.</p>}
        <div className="mt-2 flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>إلغاء</Button>
          <Button
            disabled={!dayOk}
            onClick={() => onSave(card.slug, { limit: Number(limit || 0), owed: Number(owed || 0), dueDay: dueDay === "" ? null : day, at: new Date().toISOString() })}
            className="rounded-full px-5"
            data-testid="card-save"
          >
            احفظ
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** What he spends a month on each kind, typed by him. Starts from what the page is counting on now. */
function SpendDialog({ open, spend, onClose, onSave }) {
  const [values, setValues] = useState({});
  useEffect(() => {
    if (!open || !spend) return;
    setValues(Object.fromEntries(spend.keys.map((key) => [key, spend.monthly[key] > 0 ? String(spend.monthly[key]) : ""])));
  }, [open, spend]);
  const keys = spend?.keys ?? [];
  const total = keys.reduce((sum, key) => sum + Number(values[key] || 0), 0);
  return (
    <Dialog open={open} onOpenChange={(value) => !value && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto rounded-[26px] sm:max-w-[440px]" data-testid="spend-dialog">
        <DialogHeader>
          <DialogTitle className="text-[18px] font-extrabold tracking-tight">كم تصرف بالشهر</DialogTitle>
          <DialogDescription className="text-[12.5px] leading-relaxed">
            رقم تقريبي لكل بند بالريال، واترك اللي ما تصرف عليه فاضي. تنحفظ في جهازك.
          </DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-2.5">
          {keys.map((key) => {
            const meta = categoryMeta(key);
            const Icon = meta.Icon;
            return (
              <label key={key} className="block rounded-[20px] bg-[#FFF4EC] px-3.5 py-2.5">
                <span className="flex items-center gap-1.5 text-[11.5px] font-bold text-ink-soft">
                  <Icon className="h-3.5 w-3.5" style={{ color: meta.ink }} /> {meta.label}
                </span>
                <input
                  inputMode="numeric"
                  placeholder="0"
                  value={values[key] ?? ""}
                  onChange={(event) => setValues((now) => ({ ...now, [key]: event.target.value.replace(/[^\d]/g, "").slice(0, 6) }))}
                  className="num mt-1 h-9 w-full bg-transparent text-[18px] font-black text-ink outline-none placeholder:text-ink-faint/50"
                  data-testid={`spend-${key}`}
                />
              </label>
            );
          })}
        </div>
        <p className="text-[12.5px] font-bold text-ink-soft">
          المجموع: <span className="num text-ink">{money(total)}</span> بالشهر
        </p>
        <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
          {spend?.source === "typed" ? (
            <button type="button" onClick={() => onSave(null)} className="focus-ring min-h-[44px] rounded-full text-[12.5px] font-bold text-brand-deep" data-testid="spend-reset">
              {spend.statement ? "رجّعها لأرقام كشفي" : "امسح اللي كتبته"}
            </button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button variant="ghost" onClick={onClose}>إلغاء</Button>
            <Button
              disabled={total <= 0}
              onClick={() => onSave(Object.fromEntries(keys.map((key) => [key, Number(values[key] || 0)])))}
              className="rounded-full px-5"
              data-testid="spend-save"
            >
              احسب
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function CardsPage() {
  const { data, loading, reload } = useServerData(getCardsPage, {});
  const [spendOpen, setSpendOpen] = useState(false);
  const [tab, setTab] = useState("mine");
  const [query, setQuery] = useState("");
  const [walletOpen, setWalletOpen] = useState(false);
  const [editing, setEditing] = useState(null);

  const catalog = data?.catalog ?? [];
  const cards = data?.cards ?? [];
  const nameOf = (slug) => cards.find((card) => card.slug === slug);

  const saveWallet = async (slugs) => {
    await base44.auth.updateMe({ card_wallet: slugs });
    await reload();
  };
  const removeCard = (slug) => saveWallet((data?.walletSlugs ?? []).filter((value) => value !== slug));
  const saveDetails = async (slug, details) => {
    const me = await base44.auth.me();
    await base44.auth.updateMe({ card_details: { ...(me.card_details || {}), [slug]: details } });
    setEditing(null);
    await reload();
  };

  const saveSpend = async (spend) => {
    await base44.auth.updateMe({ card_spend: spend });
    setSpendOpen(false);
    await reload();
  };
  const typed = data?.spend?.source === "typed";
  const basisText = typed ? "على الصرف الشهري اللي كتبته" : `على صرفك في آخر ${data?.days} يوم من كشفك${data?.through ? ` (لين ${fmtDate(data.through)})` : ""}`;

  const needle = query.trim();
  const filteredCatalog = needle ? catalog.filter((card) => `${card.name} ${card.issuer} ${card.bank_slug}`.includes(needle)) : catalog;
  const bankCount = new Set(catalog.map((card) => card.issuer)).size;
  const suggestion = data?.suggestion;

  return (
    <div className="space-y-5">
      <PageHeader title="مستشار البطاقات" />

      {loading && !data && (
        <div className="space-y-4">
          <div className="h-[220px] animate-pulse rounded-[30px] bg-white/70" />
          <div className="h-[220px] animate-pulse rounded-[30px] bg-white/70" />
        </div>
      )}

      {data && tab === "mine" && (
        <>
          {/* 1 — his cards */}
          <section data-testid="my-cards">
            {cards.length === 0 && (
              <button type="button" onClick={() => setWalletOpen(true)} className="panel focus-ring flex w-full items-center gap-4 p-6 text-start" data-testid="add-card">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-brand text-white"><Plus className="h-5 w-5" /></span>
                <span>
                  <span className="block text-[14px] font-bold text-ink">أضف بطاقاتك</span>
                  <span className="mt-1 block text-[12.5px] leading-[1.8] text-ink-soft">نوريك وين تستخدم كل وحدة، ونذكّرك بموعد سدادها.</span>
                </span>
              </button>
            )}

            {cards.length > 0 && (
              <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-3 [scrollbar-width:none] sm:mx-0 sm:px-0">
                {cards.map((card) => {
                  const pct = card.limit > 0 ? Math.min(100, Math.round((card.owed / card.limit) * 100)) : 0;
                  const filled = card.limit > 0 || card.due;
                  return (
                    <article key={card.slug} className={cn("relative shrink-0 snap-center overflow-hidden rounded-[30px] bg-ink p-5 text-white shadow-[0_20px_50px_rgba(56,45,54,0.28)] sm:w-[360px]", "w-[86%]")}>
                      <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-20 h-52 w-52 rounded-full bg-brand/40 blur-3xl" />
                      <div aria-hidden="true" className="pointer-events-none absolute -bottom-24 -left-10 h-48 w-48 rounded-full bg-[#FFD98A]/20 blur-3xl" />
                      <div className="relative flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate text-[14.5px] font-bold">{card.name}</p>
                          <p className="text-[11px] text-white/55">{card.issuer}</p>
                        </div>
                        <Pic card={card} className="h-[62px] shrink-0 -rotate-6 drop-shadow-[0_10px_14px_rgba(0,0,0,0.45)]" />
                      </div>

                      {card.limit > 0 ? (
                        <>
                          <p className="relative mt-4 text-[10.5px] font-bold text-white/50">المتاح</p>
                          <p className="num relative mt-1 text-[38px] font-black leading-none">{money(card.available)}</p>
                          <div className="relative mt-4 h-[9px] overflow-hidden rounded-full bg-white/15">
                            <div className="h-full rounded-full bg-brand" style={{ width: `${pct}%` }} />
                          </div>
                          <div className="relative mt-2 flex justify-between text-[11px] text-white/60">
                            <span>عليك <b className="num text-white">{money(card.owed)}</b></span>
                            <span>الحد <span className="num">{money(card.limit)}</span></span>
                          </div>
                        </>
                      ) : (
                        <p className="relative mt-5 text-[12.5px] leading-[1.8] text-white/70">اكتب حد البطاقة ويوم سدادها، ونعرض لك المتاح ونذكّرك بالموعد.</p>
                      )}

                      <div className="relative mt-4 flex flex-wrap items-center gap-2">
                        {card.due && (
                          <span className={cn("chip", card.due.days <= 7 ? "bg-[#FDE0E4] text-[#B32348]" : "bg-[#FFE9B8] text-[#8A5A00]")}>
                            <CalendarClock className="h-3.5 w-3.5" /> سدّد قبل {fmtDate(card.due.date)} · {daysText(card.due.days)}
                          </span>
                        )}
                        <button type="button" onClick={() => setEditing(card)} className="focus-ring inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-white/15 px-3.5 text-[12px] font-bold text-white" data-testid="edit-card">
                          <Pencil className="h-3.5 w-3.5" /> {filled ? "عدّل" : "اكتب الأرقام"}
                        </button>
                        <button type="button" onClick={() => removeCard(card.slug)} className="focus-ring grid h-9 w-9 place-items-center rounded-full bg-white/10 text-white/70" aria-label={`شيل ${card.name} من بطاقاتك`}>
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      {card.limit > 0 && card.savedAt && <p className="relative mt-2 text-[10.5px] text-white/45">حسب ما كتبته {fmtDate(card.savedAt)}</p>}
                    </article>
                  );
                })}
                <button type="button" onClick={() => setWalletOpen(true)} className="focus-ring flex w-[120px] shrink-0 snap-center flex-col items-center justify-center gap-2 rounded-[30px] border-2 border-dashed border-ink/15 bg-white/60 text-[12.5px] font-bold text-ink-soft" data-testid="add-card">
                  <span className="grid h-11 w-11 place-items-center rounded-full bg-brand text-white"><Plus className="h-5 w-5" /></span>
                  أضف بطاقة
                </button>
              </div>
            )}
          </section>

          {/* 2 — what he spends a month: from his statement, or typed here */}
          <section className="panel p-6" data-testid="spend-box">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-[19px] font-extrabold text-ink">كم تصرف بالشهر</h2>
                <p className="mt-1 text-[12px] leading-[1.8] text-ink-faint">
                  {data.spend.source === "typed" && "أرقام كتبتها أنت."}
                  {data.spend.source === "statement" && "قرأناها من كشفك. عدّلها لو صرفك الجاي غير."}
                  {data.spend.source === "none" && "اكتب صرفك التقريبي لكل بند، ونحسب لك بدون كشف."}
                </p>
              </div>
              {data.hasSpend && (
                <button type="button" onClick={() => setSpendOpen(true)} className="btn-soft focus-ring min-h-[44px] shrink-0" data-testid="spend-edit">
                  <Pencil className="h-3.5 w-3.5" /> عدّل
                </button>
              )}
            </div>

            {data.hasSpend ? (
              <>
                <p className="num mt-3 text-[30px] font-black leading-none text-ink" data-testid="spend-total">{money(data.spend.total)}</p>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {data.spend.keys
                    .filter((key) => data.spend.monthly[key] > 0)
                    .sort((a, b) => data.spend.monthly[b] - data.spend.monthly[a])
                    .map((key) => {
                      const meta = categoryMeta(key);
                      return (
                        <span key={key} className="chip" style={{ background: meta.tint, color: meta.ink }}>
                          {meta.label} <span className="num">{data.spend.monthly[key].toLocaleString("en-US")}</span>
                        </span>
                      );
                    })}
                </div>
              </>
            ) : (
              <div className="mt-4 flex flex-wrap gap-2">
                <button type="button" onClick={() => setSpendOpen(true)} className="btn-coral focus-ring" data-testid="spend-type">
                  اكتب صرفك
                </button>
                <Link to="/accounts" className="btn-soft focus-ring">
                  أو ارفع كشف حسابك
                </Link>
              </div>
            )}
          </section>

          {/* 2 — where to pay with each of his cards */}
          {data.hasSpend && cards.length > 0 && data.use.rows.length > 0 && (
            <section className="panel overflow-hidden" data-testid="use-cards">
              <div className="relative overflow-hidden bg-brand px-7 py-6 text-white">
                <div aria-hidden="true" className="pointer-events-none absolute -left-10 -top-16 h-44 w-44 rounded-full bg-[#FFD98A]/40 blur-3xl" />
                <p className="relative flex items-center gap-1.5 text-[11px] font-extrabold text-white/85">
                  <Sparkles className="h-3.5 w-3.5" /> بنفس بطاقاتك، بدون ما تطلع بطاقة جديدة
                </p>
                <p className="num relative mt-1.5 text-[44px] font-black leading-[1.1]">{money(data.use.total)}</p>
                <p className="relative mt-1 text-[12.5px] text-white/85">ترجع لك بالشهر تقريباً، لو دفعت كل بند بالبطاقة الأنسب له</p>
                {data.use.fees > 0 && (
                  <p className="relative mt-2 text-[12px] font-bold text-white/90" data-testid="use-net">
                    بعد رسومها السنوية ({money(data.use.fees)} بالشهر): <span className="num">{money(Math.max(0, data.use.net))}</span>
                  </p>
                )}
              </div>
              <div className="px-6 pb-6 pt-5">
                <h2 className="text-[19px] font-extrabold text-ink">وين تستخدم كل بطاقة</h2>
                <div className="mt-3 space-y-2.5">
                  {data.use.cards.map((one) => {
                    const card = nameOf(one.slug);
                    const low = Math.min(...one.cats.map((cat) => cat.rate));
                    const top = one.cats.filter((cat) => cat.rate > low || one.cats.length <= 2);
                    const others = one.cats.length - top.length;
                    return (
                      <div key={one.slug} className="rounded-[22px] bg-[#FFF4EC] px-4 py-3.5" data-testid="use-card">
                        <div className="flex items-center gap-3">
                          {card && <Pic card={card} className="h-[34px] shrink-0 drop-shadow-[0_3px_5px_rgba(56,45,54,0.25)]" />}
                          <p className="min-w-0 flex-1 truncate text-[13.5px] font-bold text-ink">{card?.name}</p>
                          <b className="num shrink-0 text-[13px] text-brand-deep">{one.gain} ر.س</b>
                        </div>
                        <div className="mt-2.5 flex flex-wrap gap-1.5">
                          {top.map((cat) => {
                            const meta = categoryMeta(cat.key);
                            return (
                              <span key={cat.key} className="chip" style={{ background: meta.tint, color: meta.ink }}>
                                {meta.label} <span className="num">{cat.rate}%</span>
                              </span>
                            );
                          })}
                          {others > 0 && (
                            <span className="chip bg-white text-ink-soft">
                              وباقي مشترياتك <span className="num">{low}%</span>
                            </span>
                          )}
                        </div>
                        {one.note && <p className="mt-2 text-[11px] leading-[1.8] text-ink-faint">{one.note}</p>}
                      </div>
                    );
                  })}
                </div>
                {data.use.unknown.length > 0 && (
                  <p className="mt-3 rounded-[18px] bg-[#FFE9B8] px-4 py-3 text-[11.5px] font-bold leading-[1.8] text-[#8A5A00]" data-testid="use-unknown">
                    {data.use.unknown.join("، ")}: {data.use.unknown.length === 1 ? "بطاقة نقاط" : "بطاقات نقاط"}، والبنك ما ينشر قيمة النقطة بالريال، فما حسبنا لها رقم.
                  </p>
                )}
                <p className="mt-3 text-[11px] leading-[1.8] text-ink-faint">
                  {basisText}.
                  {data.use.capped.length > 0 ? " وصلت بطاقة لسقف الكاش باك الشهري، وحسبناه." : ""}
                </p>
              </div>
            </section>
          )}

          {data.hasSpend && cards.length > 0 && data.use.rows.length === 0 && data.use.unknown.length > 0 && (
            <section className="rounded-[30px] bg-[#FFE9B8] p-6" data-testid="points-only">
              <h2 className="text-[17px] font-extrabold text-[#6B4500]">{cards.length === 1 ? "بطاقتك تعطي نقاط، مو ريالات" : "بطاقاتك تعطي نقاط، مو ريالات"}</h2>
              <p className="mt-1.5 text-[12.5px] leading-[1.9] text-[#8A5A00]">
                البنك ما ينشر قيمة النقطة بالريال، فما نقدر نقول لك كم ترجّع بالضبط وما نبي نخمّن. تحت بطاقات كاش باك نعرف كم ترجّع على صرفك، وتقدر تقارن بنفسك.
              </p>
            </section>
          )}

          {/* 3 — the wallet ريال+ suggests */}
          {data.hasSpend && suggestion.cards.length > 0 && (
            <section className="panel p-6" data-testid="suggested-wallet">
              <h2 className="text-[19px] font-extrabold text-ink">المحفظة اللي يقترحها ريال+</h2>
              <p className="mt-1 text-[12px] text-ink-faint">{basisText}.</p>

              <div className="mt-4 grid grid-cols-2 items-end gap-3 rounded-[24px] bg-ink p-5 text-white">
                {suggestion.counted && (
                  <div>
                    <p className="text-[10.5px] font-bold text-white/50">بطاقاتك اليوم</p>
                    <p className="num mt-1 whitespace-nowrap text-[20px] font-black text-white/70">{money(Math.max(0, suggestion.mineNet))}</p>
                  </div>
                )}
                <div className={suggestion.counted ? "" : "col-span-2"}>
                  <p className="flex items-center gap-1 text-[10.5px] font-bold text-[#FFD98A]">
                    <Sparkles className="h-3 w-3" /> {suggestion.counted ? "مع المقترحة" : "المحفظة المقترحة ترجّع لك"}
                  </p>
                  <p className="num mt-1 whitespace-nowrap text-[26px] font-black leading-none">{money(Math.max(0, suggestion.net))}</p>
                </div>
                {suggestion.counted && (
                  <div className="col-span-2 flex h-[9px] gap-1 overflow-hidden rounded-full">
                    <i className="rounded-full bg-white/35" style={{ flex: Math.max(1, suggestion.mineNet) }} />
                    {suggestion.better && <i className="rounded-full bg-brand" style={{ flex: suggestion.net - Math.max(0, suggestion.mineNet) }} />}
                  </div>
                )}
                <p className="col-span-2 text-[11px] text-white/55">بالشهر تقريباً · بعد الرسوم السنوية والسقوف الشهرية</p>
              </div>

              {!suggestion.better && suggestion.counted && (
                <p className="mt-3 rounded-[20px] bg-[#FFE9B8] px-4 py-3 text-[12.5px] font-bold text-[#8A5A00]">بطاقاتك الحالية هي الأنسب لصرفك. ما نقترح تغيير.</p>
              )}

              <div className="mt-3 space-y-2.5">
                {suggestion.cards.map((card) => (
                  <article key={card.slug} className="rounded-[24px] border border-ink/[0.06] bg-white p-3.5 shadow-[0_10px_28px_rgba(56,45,54,0.08)]" data-testid="suggested-card">
                    <div className="flex items-center gap-3.5">
                      <div className="grid h-[76px] w-[108px] shrink-0 place-items-center rounded-[18px] bg-[#FFF4EC]">
                        <Pic card={card} className="h-[56px] drop-shadow-[0_6px_10px_rgba(56,45,54,0.2)]" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className={cn("chip", card.keep ? "bg-[#FFE9B8] text-[#8A5A00]" : "bg-[#FFF4EC] text-ink-soft")}>{card.keep ? "عندك، خلّها" : card.issuer}</span>
                          <b className="num text-[13px] text-brand-deep">{card.gain} ر.س بالشهر</b>
                        </div>
                        <p className="mt-1.5 truncate text-[13.5px] font-bold text-ink">{card.name}</p>
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {card.cats.slice(0, 4).map((key) => {
                            const meta = categoryMeta(key);
                            return (
                              <span key={key} className="chip !px-2.5 !py-0.5 !text-[11px]" style={{ background: meta.tint, color: meta.ink }}>
                                {meta.label}
                              </span>
                            );
                          })}
                        </div>
                        <p className="mt-1.5 text-[10.5px] text-ink-faint">
                          {card.annual_fee ? `رسوم سنوية ${money(card.annual_fee)}` : "بدون رسوم سنوية"}
                          {card.capped ? " · وصلت السقف الشهري" : ""}
                        </p>
                      </div>
                    </div>
                    {card.note && (
                      <p className="mt-3 rounded-[16px] bg-[#FFF4EC] px-3.5 py-2.5 text-[11px] leading-[1.8] text-ink-soft">
                        {card.note} <span className="text-ink-faint">قرأناها من صفحة البنك {fmtDate(card.readOn)}.</span>
                      </p>
                    )}
                    {!card.note && <p className="mt-3 text-[11px] leading-[1.8] text-ink-faint">محسوبة على نِسبها المنشورة. شروطها التفصيلية ما راجعناها بعد.</p>}
                    {!card.keep && card.apply_url && (
                      <a href={card.apply_url} target="_blank" rel="noreferrer" className="btn-soft focus-ring mt-3 min-h-[44px] w-full" data-testid="apply">
                        شوفها في صفحة البنك
                      </a>
                    )}
                  </article>
                ))}
              </div>
              <p className="mt-4 flex items-start gap-2 rounded-[20px] bg-[#FFF4EC] px-4 py-3.5 text-[12px] leading-[1.8] text-ink-soft">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
                أرقام تقديرية على {typed ? "الصرف اللي كتبته" : "صرفك من كشفك"}. نقترح من بطاقات الكاش باك بس، لأن قيمة النقاط بالريال ما تنشرها البنوك. والعائد الفعلي حسب شروط البنك.
              </p>
            </section>
          )}
        </>
      )}

      {data && tab === "mine" && (
        <button type="button" onClick={() => setTab("catalog")} className="btn-soft focus-ring min-h-[44px] w-full" data-testid="open-catalog">
          تصفّح كل البطاقات · {catalog.length}
        </button>
      )}

      {data && tab === "catalog" && (
        <>
          <button type="button" onClick={() => setTab("mine")} className="btn-soft focus-ring min-h-[44px]">
            رجوع لبطاقاتي
          </button>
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
          {filteredCatalog.length === 0 && <EmptyState icon={CreditCard} title="لا بطاقة بهذا الاسم" body="جرّب اسم بنك أو جزءاً من اسم البطاقة." />}
        </>
      )}

      <WalletDialog open={walletOpen} onOpenChange={setWalletOpen} catalog={catalog} selected={data?.walletSlugs ?? []} onSave={saveWallet} />
      <DetailsDialog card={editing} onClose={() => setEditing(null)} onSave={saveDetails} />
      <SpendDialog open={spendOpen} spend={data?.spend} onClose={() => setSpendOpen(false)} onSave={saveSpend} />
    </div>
  );
}
