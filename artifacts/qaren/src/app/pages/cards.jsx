// Adapted for ريال+ (9 Dec 2026, the owner's order of the page): his cards with what is available and when to pay,
// then what he spends a month (read from his statement, or typed here: a statement is not a condition),
// then where to pay with each of them, then the wallet ريال+ suggests, all on that same spending.
// A card's limit, what is owed on it and its payment day are typed by him: a statement does not say them.
import { useEffect, useState } from "react";
import { createFileRoute } from "@/app/shim/router";
import { CalendarClock, CreditCard, ExternalLink, Info, Pencil, Plus, Search, Sparkles, Trash2, WifiOff } from "lucide-react";
import CardTile from "@/app/components/cards/CardTile";
import WalletDialog from "@/app/components/cards/WalletDialog";
import EmptyState from "@/app/components/EmptyState";
import Explain from "@/app/components/Explain";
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
  const field = "h-12 w-full rounded-full border border-transparent bg-[#FFF4EC] px-4 text-[16px] font-semibold text-ink outline-none focus-visible:ring-2 focus-visible:ring-brand/40";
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

/** The kinds of return he chooses between. */
const REWARDS = [
  { id: "cashback", label: "كاش باك", about: "ريالات ترجع لحسابك كل شهر. الأبسط، وهي اللي نقدر نحسبها بدقة." },
  { id: "points", label: "نقاط", about: "نقاط تبدّلها بمشتريات أو قسائم من برنامج البنك." },
  { id: "miles", label: "أميال سفر", about: "أميال تحجز فيها تذاكر طيران أو ترقيات." },
];

/** The sum behind a card's figure: what he spends on a kind × the rate = what it pays, then the fee a month. */
/** A yearly fee as its bank prints it: halalas kept when it has them (287.50), none when it is whole (250). */
const feeText = (value) => money(value, { decimals: Number.isInteger(Number(value)) ? 0 : 2 });

function Sum({ rows, gain, fee, feeRead = false, mine = false }) {
  return (
    <div data-testid={mine ? "my-sum" : "sum"} data-gain={gain} data-fee={fee || 0}>
      <p className="font-bold text-ink">كيف حسبناها</p>
      <ul className="mt-1 space-y-0.5">
        {rows.map((row) => (
          <li key={row.key} className="flex flex-wrap items-baseline justify-between gap-x-3" data-testid="sum-row" data-spend={row.spend} data-rate={row.rate} data-gain={row.gain}>
            <span>
              {categoryMeta(row.key).label}: <span className="num">{money(row.spend)}</span> × <span className="num">{row.rate}%</span>
            </span>
            <span className="num font-bold text-ink">
              {money(row.gain)}
              {row.cut ? <span className="font-normal text-ink-soft"> بعد السقف</span> : null}
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-1.5">
        المجموع <span className="num font-bold text-ink">{money(gain)}</span> بالشهر.{" "}
        {fee ? (
          <>
            الرسوم السنوية <span className="num">{feeText(fee)}</span>، يعني <span className="num">{money(Math.round(fee / 12))}</span> بالشهر، ومخصومة من {mine ? "رقم «بطاقاتك» فوق" : "الصافي فوق"}.
            {/* 23 Dec 2026: of the fees re-read on the banks' pages, each was printed before VAT in the catalogue.
                A fee not yet re-read says so, so nobody is surprised by 15% on top. */}
            {!feeRead && <span data-testid="fee-vat"> بعض البنوك تكتب الرسوم قبل ضريبة 15%، فتأكد منها في صفحة البنك.</span>}
          </>
        ) : (
          "بدون رسوم سنوية."
        )}
      </p>
    </div>
  );
}

function CardsPage() {
  const { data, loading, error, reload } = useServerData(getCardsPage, {});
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
  const [reward, setReward] = useState("cashback");
  useEffect(() => {
    if (data?.reward) setReward(data.reward);
  }, [data?.reward]);
  const pickReward = (id) => {
    setReward(id);
    base44.auth.updateMe({ card_reward: id }).catch(() => {});
  };
  const best = data?.best?.[reward];
  const miles = reward === "miles";
  const unitOf = (value) => (miles ? `${Math.round(value).toLocaleString("en-US")} ميل` : money(value));

  return (
    <div className="space-y-5">
      <PageHeader title="مستشار البطاقات" subtitle="اكتب صرفك، اختر نوع العائد، وشوف أفضل البطاقات لك." />

      {loading && !data && (
        <div className="space-y-4" role="status" aria-label="نجهّز قائمة البطاقات">
          <div className="h-[220px] animate-pulse rounded-[30px] bg-white/70" />
          <div className="h-[220px] animate-pulse rounded-[30px] bg-white/70" />
        </div>
      )}

      {/* 24 Dec 2026: when the cards list did not arrive, the page was left empty under its title, with no word and
          no way to ask again. */}
      {!loading && !data && error && (
        <EmptyState
          icon={WifiOff}
          title="ما قدرنا نجيب قائمة البطاقات"
          body="تأكد من النت وجرّب مرة ثانية. أرقامك اللي كتبتها محفوظة في جهازك وما راح منها شي."
          action={
            <button type="button" onClick={reload} className="btn-coral focus-ring min-h-[48px]" data-testid="cards-retry">
              جرّب مرة ثانية
            </button>
          }
        />
      )}

      {data && tab === "mine" && (
        <>
          {/* 1 — what he spends a month: from his statement, or typed here */}
          <section className="panel p-6" data-testid="spend-box">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-[19px] font-extrabold text-ink">كم تصرف بالشهر</h2>
                <p className="mt-1 text-[12px] leading-[1.8] text-ink-faint">
                  {data.spend.source === "typed" && "أرقام كتبتها أنت."}
                  {data.spend.source === "statement" && "قرأناها من كشفك. عدّلها لو صرفك الجاي غير."}
                  {data.spend.source === "none" && "اكتب صرفك التقريبي لكل بند، ونحسب لك أفضل البطاقات."}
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
              </div>
            )}
          </section>

          {/* 2 — the kind of return he wants */}
          <section className="panel p-6" data-testid="reward-box">
            <h2 className="text-[19px] font-extrabold text-ink">وش نوع العائد اللي تبيه؟</h2>
            <div className="mt-3 grid grid-cols-3 gap-1.5 rounded-full bg-[#FFF4EC] p-1.5 text-center">
              {REWARDS.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => pickReward(option.id)}
                  className={cn("focus-ring min-h-[44px] rounded-full px-2 text-[12.5px] font-bold transition-colors", reward === option.id ? "bg-brand text-white shadow-[0_8px_18px_rgba(243,107,79,0.3)]" : "text-ink-soft")}
                  data-testid={`reward-${option.id}`}
                >
                  {option.label}
                </button>
              ))}
            </div>
            <p className="mt-3 text-[11.5px] leading-[1.8] text-ink-faint">{REWARDS.find((option) => option.id === reward).about}</p>
          </section>

          {/* 3 — the best cards from ريال+ for that kind */}
          {data.hasSpend && best && (
            <section className="panel p-6" data-testid="suggested-wallet">
              <h2 className="text-[19px] font-extrabold text-ink">أفضل البطاقات لك من ريال+</h2>
              <p className="mt-1 text-[12px] text-ink-faint">{basisText}.</p>

              {best.cards.length === 0 && <p className="mt-4 rounded-[20px] bg-[#FFF4EC] px-4 py-4 text-[12.5px] leading-[1.9] text-ink-soft">ما لقينا بطاقة من هذا النوع ترجّع شي على صرفك.</p>}

              {best.cards.length > 0 && miles && (
                <p className="mt-3 rounded-[20px] bg-[#FFE9B8] px-4 py-3 text-[11.5px] font-bold leading-[1.8] text-[#8A5A00]">
                  الأميال نعدّها بالميل، ما نحوّلها لريال: قيمتها حسب الرحلة اللي تحجزها. وكل بطاقة لحالها، لأن أميال برنامجين ما تنجمع.
                </p>
              )}
              {best.cards.length > 0 && reward === "points" && (
                <p className="mt-3 rounded-[20px] bg-[#FFE9B8] px-4 py-3 text-[11.5px] font-bold leading-[1.8] text-[#8A5A00]">
                  رتّبنا بطاقات النقاط اللي بنكها ينشر قيمة النقطة بالريال ({data.kinds.pointsValued} من {data.kinds.points}). الباقي ما نقدر نحسبه وما نبي نخمّن.
                </p>
              )}

              {best.cards.length > 0 && !miles && (
                <div className="mt-4 rounded-[24px] bg-ink p-5 text-white">
                  <p className="flex items-center gap-1 text-[11.5px] font-bold text-[#FFD98A]">
                    <Sparkles className="h-3 w-3" /> {best.cards.length === 1 ? "ترجّع لك" : `${best.cards.length} بطاقات مع بعض ترجّع لك`}
                  </p>
                  <p className="num mt-1 text-[30px] font-black leading-none" data-testid="best-net">{money(Math.max(0, best.net))}</p>
                  <p className="mt-2 text-[11px] text-white/55">بالشهر تقريباً · بعد الرسوم السنوية والسقوف الشهرية</p>
                </div>
              )}

              <div className="mt-3 space-y-2.5">
                {best.cards.map((card, index) => (
                  <article key={card.slug} className="rounded-[24px] border border-ink/[0.06] bg-white p-3.5 shadow-[0_10px_28px_rgba(56,45,54,0.08)]" data-testid="suggested-card">
                    <div className="flex items-center gap-3.5">
                      <div className="grid h-[76px] w-[108px] shrink-0 place-items-center rounded-[18px] bg-[#FFF4EC]">
                        <Pic card={card} className="h-[56px] drop-shadow-[0_6px_10px_rgba(56,45,54,0.2)]" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className={cn("chip", card.keep ? "bg-[#FFE9B8] text-[#8A5A00]" : "bg-[#FFF4EC] text-ink-soft")}>{card.keep ? "عندك" : miles ? `${index + 1}` : card.issuer}</span>
                          <b className="num text-[13px] text-brand-deep">
                            {card.gain.toLocaleString("en-US")} {miles ? "ميل" : "ر.س"} بالشهر
                          </b>
                        </div>
                        <p className="mt-1.5 truncate text-[13.5px] font-bold text-ink">{card.name}</p>
                        {card.cats.length > 0 && (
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
                        )}
                        <p className="mt-1.5 text-[11.5px] leading-[1.7] text-ink-faint">
                          {miles || reward === "points" ? `${card.issuer}${card.program ? ` · ${card.program}` : ""} · ` : ""}
                          {card.annual_fee ? `رسوم سنوية ${feeText(card.annual_fee)}` : "بدون رسوم سنوية"}
                          {card.capped ? " · وصلت السقف الشهري" : ""}
                        </p>
                      </div>
                    </div>
                    {/* 23 Dec 2026, the owner: a direct link with each suggestion, and its explanation folded under a
                        button. The link is the card's own page at its bank, not the bank's shared form; the explanation is the sum behind the
                        figure, the bank's terms as we read them, and the day we read them. */}
                    {card.page_url && (
                      <a href={card.page_url} target="_blank" rel="noreferrer" className="btn-soft focus-ring mt-3 min-h-[44px] w-full gap-1.5" data-testid="card-link">
                        {card.keep ? "صفحة بطاقتك في البنك" : "شوفها في صفحة البنك"} <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      </a>
                    )}
                    <Explain className="mt-1">
                      {card.sum.length > 0 && <Sum rows={card.sum} gain={card.gain} fee={card.annual_fee} feeRead={card.fee_read} />}
                      {card.welcome && (
                        <p data-testid="welcome">
                          <span className="font-bold text-ink">هدية ترحيبية حسب البنك:</span> {card.welcome} ما حسبناها ضمن العائد الشهري.
                        </p>
                      )}
                      {card.note ? (
                        <p data-testid="terms">
                          <span className="font-bold text-ink">شروط البنك:</span> {card.note} قرأناها من صفحة البنك {fmtDate(card.readOn, { year: "numeric" })}.
                        </p>
                      ) : (
                        <p data-testid="terms">
                          محسوبة على نِسبها المنشورة في صفحة البنك{card.seenOn ? `، وآخر قراءة لها ${fmtDate(card.seenOn, { year: "numeric" })}` : ""}. شروطها التفصيلية ما راجعناها بعد، فتأكد منها في صفحة البنك.
                        </p>
                      )}
                      {card.terms_url && (
                        <p>
                          المصدر:{" "}
                          <a href={card.terms_url} target="_blank" rel="noreferrer" className="font-bold text-brand-deep underline underline-offset-4" data-testid="card-source">
                            {card.terms_url === card.page_url ? "صفحة البطاقة" : "شروط البطاقة"} عند {card.issuer}
                          </a>
                        </p>
                      )}
                      {card.apply_url && (
                        <p>
                          للتقديم:{" "}
                          <a href={card.apply_url} target="_blank" rel="noreferrer" className="font-bold text-brand-deep underline underline-offset-4" data-testid="card-form">
                            نموذج التقديم عند {card.issuer}
                          </a>
                        </p>
                      )}
                    </Explain>
                  </article>
                ))}
              </div>
            </section>
          )}

          {/* 4 — compare with his own cards */}
          {data.hasSpend && best && best.cards.length > 0 && (
            <section id="my-cards" className="panel scroll-mt-24 p-6" data-testid="compare">
              <h2 className="text-[19px] font-extrabold text-ink">قارن مع بطاقاتك</h2>

              {cards.length === 0 && (
                <>
                  <p className="mt-1 text-[12.5px] leading-[1.9] text-ink-soft">أضف البطاقات اللي عندك، ونوريك الفرق بينها وبين المقترحة على نفس صرفك.</p>
                  <button type="button" onClick={() => setWalletOpen(true)} className="btn-coral focus-ring mt-4 min-h-[48px] w-full" data-testid="add-card">
                    <Plus className="h-4 w-4" /> أضف بطاقاتك وقارن
                  </button>
                </>
              )}

              {cards.length > 0 && (
                <>
                  {best.counted ? (
                    <div className="mt-3 grid grid-cols-2 gap-2 rounded-[24px] bg-ink p-5 text-white" data-testid="compare-box">
                      <div>
                        <p className="text-[11.5px] font-bold text-white/50">بطاقاتك</p>
                        <p className="num mt-1 whitespace-nowrap text-[20px] font-black text-white/75">{unitOf(Math.max(0, best.mine))}</p>
                      </div>
                      <div>
                        <p className="text-[11.5px] font-bold text-[#FFD98A]">المقترحة</p>
                        <p className="num mt-1 whitespace-nowrap text-[20px] font-black">{unitOf(Math.max(0, best.net))}</p>
                      </div>
                      <p className="col-span-2 mt-2 border-t border-white/10 pt-3 text-[13px] font-bold" data-testid="compare-diff">
                        {best.better ? (
                          <>
                            الفرق: <span className="num text-[#FFD98A]">+{unitOf(best.net - Math.max(0, best.mine))}</span> بالشهر
                            {!miles && (
                              <>
                                ، يعني <span className="num">{money((best.net - Math.max(0, best.mine)) * 12)}</span> بالسنة
                              </>
                            )}
                            .
                          </>
                        ) : (
                          "بطاقاتك الحالية مثل المقترحة أو أحسن على صرفك. ما تحتاج تغيّر."
                        )}
                      </p>
                    </div>
                  ) : (
                    <p className="mt-3 rounded-[20px] bg-[#FFE9B8] px-4 py-3.5 text-[12px] font-bold leading-[1.9] text-[#8A5A00]" data-testid="compare-none">
                      {miles
                        ? "ما عندك بطاقة أميال نقارن فيها. بطاقاتك من نوع ثاني، والأميال ما تتقارن مع الريال."
                        : "بطاقاتك تعطي نقاط أو أميال والبنك ما ينشر قيمتها بالريال، فما نقدر نحسب عائدها وما نبي نخمّن. المقترحة فوق محسوبة بالريال."}
                    </p>
                  )}

                  <div className="mt-3 space-y-2">
                    {cards.map((card) => {
                      const used = data.use.cards.find((one) => one.slug === card.slug);
                      return (
                        <div key={card.slug} className="rounded-[20px] bg-[#FFF4EC] px-3.5 py-3" data-testid="my-card">
                          <div className="flex items-center gap-3">
                            <Pic card={card} className="h-[34px] shrink-0 drop-shadow-[0_3px_5px_rgba(56,45,54,0.25)]" />
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-[13px] font-bold text-ink">{card.name}</p>
                              <p className="truncate text-[11.5px] text-ink-faint">{card.issuer}</p>
                            </div>
                            <button type="button" onClick={() => removeCard(card.slug)} aria-label={`احذف ${card.name}`} className="focus-ring grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white text-ink-soft">
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          {!miles && used && (
                            <div className="mt-2 flex flex-wrap items-center gap-1.5">
                              <span className="text-[11px] font-bold text-ink-soft">استخدمها في:</span>
                              {used.cats.slice(0, 3).map((cat) => {
                                const meta = categoryMeta(cat.key);
                                return (
                                  <span key={cat.key} className="chip !px-2.5 !py-0.5 !text-[11px]" style={{ background: meta.tint, color: meta.ink }}>
                                    {meta.label} <span className="num">{cat.rate}%</span>
                                  </span>
                                );
                              })}
                              {used.cats.length > 3 && <span className="text-[11px] text-ink-faint">والباقي</span>}
                            </div>
                          )}
                          {!miles && used?.sum?.length > 0 && (
                            <Explain>
                              <Sum rows={used.sum} gain={used.gain} fee={used.annual_fee} feeRead={used.fee_read} mine />
                              {used.note ? (
                                <p data-testid="my-terms">
                                  <span className="font-bold text-ink">شروط البنك:</span> {used.note} قرأناها من صفحة البنك {fmtDate(used.readOn, { year: "numeric" })}.
                                </p>
                              ) : (
                                <p data-testid="my-terms">
                                  محسوبة على نِسبها المنشورة في صفحة البنك{used.seenOn ? `، وآخر قراءة لها ${fmtDate(used.seenOn, { year: "numeric" })}` : ""}. شروطها التفصيلية ما راجعناها بعد، فتأكد منها في صفحة البنك.
                                </p>
                              )}
                              {used.terms_url && (
                                <p>
                                  المصدر:{" "}
                                  <a href={used.terms_url} target="_blank" rel="noreferrer" className="font-bold text-brand-deep underline underline-offset-4" data-testid="my-source">
                                    {used.terms_url === used.page_url ? "صفحة البطاقة" : "شروط البطاقة"} عند {card.issuer}
                                  </a>
                                </p>
                              )}
                            </Explain>
                          )}
                        </div>
                      );
                    })}
                  </div>
                  <button type="button" onClick={() => setWalletOpen(true)} className="btn-soft focus-ring mt-3 min-h-[44px] w-full" data-testid="add-card">
                    <Plus className="h-4 w-4" /> عدّل بطاقاتي
                  </button>
                </>
              )}
            </section>
          )}

          {data.hasSpend && (
            <p className="flex items-start gap-2 px-1 text-[11.5px] leading-[1.9] text-ink-faint">
              <Info className="mt-1 h-3.5 w-3.5 shrink-0" />
              أرقام تقديرية على {typed ? "الصرف اللي كتبته" : "صرفك من كشفك"}، من النِّسب اللي تنشرها البنوك. العائد الفعلي حسب شروط البنك.
            </p>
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
                className="h-12 w-full rounded-full border border-transparent bg-[#FFF4EC] pl-4 pr-11 text-[16px] font-semibold text-ink outline-none placeholder:font-normal placeholder:text-ink-faint focus-visible:ring-2 focus-visible:ring-brand/40"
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
      <SpendDialog open={spendOpen} spend={data?.spend} onClose={() => setSpendOpen(false)} onSave={saveSpend} />
    </div>
  );
}
