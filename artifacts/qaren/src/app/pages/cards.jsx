// Adapted for ريال+ (9 Dec 2026, the owner's order of the page): his cards with what is available and when to pay,
// then what he spends a month (read from his statement, or typed here: a statement is not a condition),
// then where to pay with each of them, then the wallet ريال+ suggests, all on that same spending.
// A card's limit, what is owed on it and its payment day are typed by him: a statement does not say them.
//
// 1 Jan 2027, the owner: «the preview is still bad and not clear for Rugular users, the Options of cards suggested
// is still limted, people cant shose the banks they want the cards from, they cant look for other options when
// the banks refuse to give this cards, also if they will change the suggested cards how can they optimze based
// on the spending categuries». So the page now opens on the answer in plain words (what comes back a month and a
// year, on what spending), then what he can ask of it (his banks, no yearly fee, one card), then the cards, each
// with «بدّلها», then «كل بند وبطاقته»: every kind he spends on with the card to pay it with, for whichever cards
// he ends with. The kinds of return (two of them «قريباً») moved under the answer's own parts.
//
// 1 Jan 2027, the owner: «now lets do 1,4», then «abn» to the table of what the banks' pages say. A points card
// whose bank publishes what a point pays in cash is suggested beside the cashback cards, with the word «نقاط»
// beside its bank; what each bank's page says about who can take a card is under the card's «الشرح» (the same
// evening, the owner: «too much explaintion under every cards», so none of it is on the card's face); and
// «مسبقة الدفع فقط» is a third thing he can ask of the suggestion.
import { useEffect, useState } from "react";
import { createFileRoute } from "@/app/shim/router";
import { ArrowLeftRight, Check, ChevronDown, CreditCard, ExternalLink, Info, Landmark, Pencil, Plus, Search, Sparkles, Trash2, WifiOff } from "lucide-react";
import { toast } from "sonner";
import Count from "@/app/components/Count";
import GotBack from "@/app/components/GotBack";
import { readGotBackQuietly } from "@/app/lib/got-back";
import BanksDialog from "@/app/components/cards/BanksDialog";
import CardTile from "@/app/components/cards/CardTile";
import PayHere from "@/app/components/cards/PayHere";
import PayPlan from "@/app/components/cards/PayPlan";
import Pic from "@/app/components/cards/Pic";
import SwapDialog from "@/app/components/cards/SwapDialog";
import WalletDialog from "@/app/components/cards/WalletDialog";
import EmptyState from "@/app/components/EmptyState";
import Explain from "@/app/components/Explain";
import PageHeader from "@/app/components/PageHeader";
import Waiting from "@/app/components/Waiting";
import { base44 } from "@/app/api/base44Client";
import { Button } from "@/app/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/app/components/ui/dialog";
import { useServerData } from "@/app/hooks/useServerData";
import { BLOCK_MONTHS } from "@/app/lib/cards-engine";
import { getCardsPage, REWARDS_SOON } from "@/app/lib/cards-page-fns";
import { categoryMeta } from "@/app/lib/categories";
import { fmtDate, money, todayISO } from "@/app/lib/format";
import { cn } from "@/app/lib/utils";

export const Route = createFileRoute("/_authed/cards")({
  ssr: false,
  head: () => ({ meta: [{ title: "مستشار البطاقات · ريال+" }] }),
  component: CardsPage,
});

const daysText = (days) => (days === 0 ? "اليوم" : days === 1 ? "بكرة" : `بعد ${days} يوم`);

/** One wallet of the comparison: its cards as a small stack, then what it pays, what it costs and what is left. */
function Wallet({ tag, list, gain, fee, net, miles, unitOf, lead, testid }) {
  const shown = list.slice(0, 3);
  return (
    <div className={cn("rounded-[22px] bg-white p-3.5", lead ? "border-2 border-brand" : "border border-ink/[0.08]")} data-testid={testid}>
      <span className={cn("inline-block rounded-full px-2.5 py-0.5 text-[13px] font-bold", lead ? "bg-brand-soft text-brand-deep" : "bg-[#FFF4EC] text-ink-soft")}>{tag}</span>
      <div className="mt-2.5 flex h-[34px] items-center">
        {shown.map((card, index) => (
          <Pic key={card.slug} card={card} className={cn("h-[34px] shrink-0 drop-shadow-[0_3px_5px_rgba(56,45,54,0.22)]", index > 0 && "-ms-5")} />
        ))}
      </div>
      <p className="mt-1.5 text-[13px] font-bold text-ink">{list.length === 1 ? "بطاقة وحدة" : list.length === 2 ? "بطاقتين" : `${list.length} بطاقات`}</p>
      {miles ? (
        <p className="mt-2 flex items-baseline justify-between gap-1 border-t border-ink/[0.07] pt-2">
          <span className="text-[13px] font-bold text-ink">الأميال</span>
          <b className={cn("num whitespace-nowrap text-[17px] font-black", lead ? "gain" : "text-ink")}>{unitOf(Math.max(0, net))}</b>
        </p>
      ) : (
        <dl className="mt-2 text-[13px]">
          <div className="flex items-baseline justify-between gap-1 border-t border-ink/[0.07] py-1.5">
            <dt className="text-ink-soft">العائد</dt>
            <dd className="num whitespace-nowrap font-bold text-ink">{money(gain)}</dd>
          </div>
          <div className="flex items-baseline justify-between gap-1 border-t border-ink/[0.07] py-1.5">
            <dt className="text-ink-soft">الرسوم</dt>
            <dd className="num whitespace-nowrap font-bold text-ink">{fee > 0 ? `− ${money(fee)}` : money(0)}</dd>
          </div>
          <div className="flex items-baseline justify-between gap-1 border-t border-ink/[0.07] pt-2">
            <dt className="font-bold text-ink">الصافي</dt>
            <dd className={cn("num whitespace-nowrap text-[17px] font-black", lead ? "gain" : "text-ink")}>{money(Math.max(0, net))}</dd>
          </div>
        </dl>
      )}
    </div>
  );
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
  const field = "h-12 w-full rounded-full border border-transparent bg-[#FFF4EC] px-4 text-[17px] font-semibold text-ink outline-none focus-visible:ring-2 focus-visible:ring-brand/40";
  const day = Number(dueDay);
  const dayOk = dueDay === "" || (Number.isInteger(day) && day >= 1 && day <= 31);
  return (
    <Dialog open={Boolean(card)} onOpenChange={(value) => !value && onClose()}>
      <DialogContent className="rounded-[26px] sm:max-w-[420px]">
        <DialogHeader>
          <DialogTitle className="text-[20px] font-extrabold tracking-tight">{card?.name}</DialogTitle>
          <DialogDescription className="text-[13px] leading-relaxed">
            هذي الأرقام تكتبها أنت من تطبيق بنكك، وتنحفظ في جهازك. كشف الحساب ما يذكرها.
          </DialogDescription>
        </DialogHeader>
        <label className="mt-1 block text-[13px] font-bold text-ink-soft">
          حد البطاقة (ر.س)
          <input inputMode="numeric" value={limit} onChange={(e) => setLimit(e.target.value.replace(/[^\d]/g, ""))} className={cn(field, "mt-1.5")} data-testid="card-limit" />
        </label>
        <label className="block text-[13px] font-bold text-ink-soft">
          عليك الحين (ر.س)
          <input inputMode="numeric" value={owed} onChange={(e) => setOwed(e.target.value.replace(/[^\d]/g, ""))} className={cn(field, "mt-1.5")} data-testid="card-owed" />
        </label>
        <label className="block text-[13px] font-bold text-ink-soft">
          يوم السداد من كل شهر (1 إلى 31)
          <input inputMode="numeric" value={dueDay} onChange={(e) => setDueDay(e.target.value.replace(/[^\d]/g, "").slice(0, 2))} className={cn(field, "mt-1.5")} data-testid="card-due" />
        </label>
        {!dayOk && <p className="rounded-xl bg-rose-soft px-3 py-2 text-[13px] font-semibold text-rose">اكتب يوم من 1 إلى 31.</p>}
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
          <DialogTitle className="text-[20px] font-extrabold tracking-tight">كم تصرف بالشهر</DialogTitle>
          <DialogDescription className="text-[13px] leading-relaxed">
            رقم تقريبي لكل بند بالريال، واترك اللي ما تصرف عليه فاضي. ما تطلع من جهازك.
          </DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-2.5">
          {keys.map((key) => {
            const meta = categoryMeta(key);
            const Icon = meta.Icon;
            return (
              <label key={key} className="block rounded-[20px] bg-[#FFF4EC] px-3.5 py-2.5">
                <span className="flex items-center gap-1.5 text-[13px] font-bold text-ink-soft">
                  <Icon className="h-3.5 w-3.5" style={{ color: meta.ink }} /> {meta.label}
                </span>
                <input
                  inputMode="numeric"
                  placeholder="0"
                  value={values[key] ?? ""}
                  onChange={(event) => setValues((now) => ({ ...now, [key]: event.target.value.replace(/[^\d]/g, "").slice(0, 6) }))}
                  className="num mt-1 h-9 w-full bg-transparent text-[20px] font-black text-ink outline-none placeholder:text-ink-faint/50"
                  data-testid={`spend-${key}`}
                />
              </label>
            );
          })}
        </div>
        <p className="text-[13px] font-bold text-ink-soft">
          المجموع: <span className="num text-ink">{money(total)}</span> بالشهر
        </p>
        <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
          {spend?.source === "typed" ? (
            <button type="button" onClick={() => onSave(null)} className="focus-ring min-h-[44px] rounded-full text-[13px] font-bold text-brand-deep" data-testid="spend-reset">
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

/** The kinds of return he chooses between. A kind in REWARDS_SOON is shown with «قريباً» and cannot be chosen. */
const REWARDS = [
  { id: "cashback", label: "كاش باك" },
  { id: "points", label: "نقاط" },
  { id: "miles", label: "أميال سفر" },
];

/** What he can ask of the suggestion (lib/cards-engine.js, suggestWallet). `hint` says what the wish means, and
 *  such a wish takes the whole row. */
const WANTS = [
  { id: "free", label: "بدون رسوم سنوية" },
  { id: "one", label: "بطاقة وحدة تكفيني" },
  // 1 Jan 2027 (the owner's «abn»): for someone a bank refused a credit card. A prepaid card is loaded with his
  // own money, so it asks for no credit limit; what each one does ask for is said under its «الشرح».
  { id: "prepaid", label: "مسبقة الدفع فقط", hint: "تشحنها من رصيدك" },
];

/** How many points a riyal earns, in words: «كل ريال يعطيك 3 نقاط», or a hundred riyals when a riyal earns under one. */
const earnText = (perRiyal) => {
  const n = Number(perRiyal) || 0;
  if (n < 1) return `كل 100 ريال تعطيك ${Math.round(n * 100 * 100) / 100} نقطة`;
  const word = n === 1 ? "نقطة وحدة" : n === 2 ? "نقطتين" : Number.isInteger(n) && n <= 10 ? `${n} نقاط` : `${n} نقطة`;
  return `كل ريال يعطيك ${word}`;
};

/** «كل 3 أشهر»: how often a block of points fills. */
const everyText = (months) => (months <= 1 ? "كل شهر" : months === 2 ? "كل شهرين" : months <= 10 ? `كل ${months} أشهر` : `كل ${months} شهر`);
/**
 * The months a block of points takes to fill on what the card returns a month, rounded up. The card's figure is a
 * whole riyal, so at the edge it can say a month more than it is: a card is only suggested when a year fills a
 * block (lib/cards-engine.js, BLOCK_MONTHS), and the answer never says longer than that.
 */
const blockEvery = (points, gain) => Math.min(BLOCK_MONTHS, Math.max(1, Math.ceil((points.block * points.sar) / gain)));

/** A points card counted in cash: what a riyal earns, what a point pays, and the bank's page that says so. */
function PointsHow({ points, issuer, gain = 0 }) {
  return (
    <p data-testid="points-how" data-percent={points.percent}>
      <span className="font-bold text-ink">النقاط:</span> {earnText(points.per_riyal)} من «{points.program}»، والنقطة تسوى <span className="num">{points.sar}</span> ر.س لما تحوّلها نقد ({points.how}).{" "}
      {points.note ? `${points.note} ` : ""}
      {/* A bank that cashes points a block at a time: how often a block fills on what he puts on this card. */}
      {points.block && gain > 0 ? (
        <span data-testid="points-block" data-months={blockEvery(points, gain)}>
          على صرفك تكمّل <span className="num">{Number(points.block).toLocaleString("en-US")}</span> نقطة {everyText(blockEvery(points, gain))} تقريباً.{" "}
        </span>
      ) : null}
      {points.zero_note}
      {points.source ? (
        <>
          {" "}
          قرأنا السعر من{" "}
          <a href={points.source} target="_blank" rel="noreferrer" className="font-bold text-brand-deep underline underline-offset-4" data-testid="points-source">
            صفحة {issuer}
          </a>{" "}
          {fmtDate(points.readOn, { year: "numeric" })}.
        </>
      ) : null}
    </p>
  );
}

/** The sum behind a card's figure: what he spends on a kind × the rate = what it pays, then the fee a month. */
/** A yearly fee as its bank prints it: halalas kept when it has them (287.50), none when it is whole (250). */
const feeText = (value) => money(value, { decimals: Number.isInteger(Number(value)) ? 0 : 2 });

function Sum({ rows, gain, fee, feeRead = false, feeKnown = true, mine = false }) {
  return (
    <div data-testid={mine ? "my-sum" : "sum"} data-gain={gain} data-fee={fee || 0} data-fee-known={feeKnown ? "yes" : "no"}>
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
        {/* 31 Dec 2026, the owner: «Treat null as "not published", not zero». A fee the bank's page does not publish
            is said to be unknown; it is not taken off the figure, and the card is not called free. */}
        {!feeKnown ? (
          <span data-testid="fee-unknown">الرسوم السنوية غير منشورة في صفحة البنك، فما خصمناها من الرقم. اسأل البنك عنها.</span>
        ) : fee ? (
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
  const [banksOpen, setBanksOpen] = useState(false);
  const [wantsOpen, setWantsOpen] = useState(false);
  const [mineOpen, setMineOpen] = useState(false);
  // The suggested card he is changing for another («بدّلها»), by its slug.
  const [swapping, setSwapping] = useState(null);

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
  // 29 Dec 2026, the owner: «the two checks where he wants cards without annual fees and 1 card is enough».
  // What he asks of the suggestion is kept on his device with the rest, and the suggestion is worked out again.
  const saveWants = async (patch) => {
    await base44.auth.updateMe({ card_wants: { ...(data?.wants ?? {}), ...patch } });
    await reload();
  };
  // A wish changed (no yearly fee, one card, his banks) is a new question: the engine answers it afresh, and a
  // card he had chosen himself in place of a suggested one is let go.
  const setWant = (id, value) => saveWants({ [id]: value, pick: [] });
  const setBanks = (banks) => saveWants({ banks, pick: [] });
  // «بدّلها» (1 Jan 2027): the card he leaves is set aside, so it is not suggested to him again, and the cards he
  // ends with are kept as his own choice. `to` is null when he keeps the other card alone.
  const swapCard = async (wallet, from, to) => {
    const now = wallet.cards.map((card) => card.slug);
    const pick = to ? now.map((slug) => (slug === from ? to : slug)) : now.filter((slug) => slug !== from);
    setSwapping(null);
    await saveWants({ skip: [...new Set([...(data?.wants?.skip ?? []), from])], pick });
  };
  // A card set aside is brought back, and the engine answers again with it among the rest.
  const bringBack = (slug) => saveWants({ skip: (data?.wants?.skip ?? []).filter((one) => one !== slug), pick: [] });
  // «أخذتها» (29 Dec 2026, the owner): he says he took the suggested cards. They become his cards, and what they
  // leave him over the ones he held is kept for «رجع لك» (lib/gains.ts), with the cards he held so it can be undone.
  const takeSuggested = async (wallet) => {
    const me = await base44.auth.me();
    const before = { card_wallet: data?.walletSlugs ?? [], card_switch: me.card_switch ?? null };
    const to = wallet.cards.map((card) => card.slug);
    const year = Math.round((wallet.net - (wallet.counted ? Math.max(0, wallet.mine) : 0)) * 12);
    const was = await readGotBackQuietly();
    await base44.auth.updateMe({ card_wallet: to, card_switch: { on: todayISO(), year, from: before.card_wallet, to } });
    await reload();
    const now = await readGotBackQuietly();
    // 29 Dec 2026, the owner chose this moment: «رجع لك» fills in front of him, from what it was to what it is.
    toast.custom(
      (id) => (
        <GotBack from={was?.year ?? 0} to={now?.year ?? year} whole={now?.whole ?? year} className="w-[min(92vw,360px)] shadow-[0_18px_44px_rgba(56,45,54,0.3)]">
          <p className="mt-2.5 flex items-center justify-between gap-3 text-[13px] leading-[1.7] text-white/75">
            <span>{wallet.custom ? "صارت هي بطاقاتك. الرقم تقريبي." : "صارت المقترحة هي بطاقاتك. الرقم تقريبي."}</span>
            <button
              type="button"
              onClick={() => {
                toast.dismiss(id);
                base44.auth.updateMe(before).then(reload);
              }}
              className="focus-ring-light min-h-[44px] shrink-0 rounded-full px-2 font-bold text-gain underline underline-offset-4"
              data-testid="toast-undo"
            >
              تراجع
            </button>
          </p>
        </GotBack>
      ),
      { duration: 7000 },
    );
  };
  const undoTake = async () => {
    if (!data?.cardSwitch) return;
    await base44.auth.updateMe({ card_wallet: data.cardSwitch.from, card_switch: null });
    await reload();
  };
  // From «الرئيسية» straight to «وين أدفع؟»: the page is drawn once the cards arrive, so the jump waits for them.
  const arrived = Boolean(data);
  useEffect(() => {
    if (arrived && window.location.hash === "#pay-here") document.getElementById("pay-here")?.scrollIntoView({ block: "start" });
  }, [arrived]);
  const needle = query.trim().toLowerCase();
  const filteredCatalog = needle ? catalog.filter((card) => `${card.name} ${card.issuer} ${card.bank_slug}`.toLowerCase().includes(needle)) : catalog;
  const bankCount = new Set(catalog.map((card) => card.issuer)).size;
  const [reward, setReward] = useState("cashback");
  useEffect(() => {
    if (data?.reward) setReward(REWARDS_SOON.includes(data.reward) ? "cashback" : data.reward);
  }, [data?.reward]);
  const pickReward = (id) => {
    if (REWARDS_SOON.includes(id)) return;
    setReward(id);
    base44.auth.updateMe({ card_reward: id }).catch(() => {});
  };
  const best = data?.best?.[reward];
  const miles = reward === "miles";
  // The banks he chose, by name, for the button that opens them.
  const chosenBanks = (data?.wants?.banks ?? []).map((slug) => (data?.banks ?? []).find((bank) => bank.slug === slug) ?? { slug, name: slug });
  // «غيّر الاقتراح» is one folded row (1 Jan 2027, 18:55). It says what he has asked for beside its title, and
  // stands open when there is nothing to suggest.
  const wantsSaid = [chosenBanks.length === 0 ? null : chosenBanks.length <= 2 ? chosenBanks.map((bank) => bank.name).join("، ") : `${chosenBanks.length} بنوك`, ...WANTS.filter((option) => data?.wants?.[option.id]).map((option) => option.label)]
    .filter(Boolean)
    .join(" · ");
  const wantsShown = wantsOpen || Boolean(best && best.cards.length === 0);
  // 1 Jan 2027, 19:06, the owner: the page opens on what his own cards return, when he has cards counted in riyals,
  // and on what the suggestion would add to that.
  const mineFirst = Boolean(!miles && best && best.cards.length > 0 && cards.length > 0 && best.counted);
  const more = mineFirst ? Math.max(0, Math.round(best.net) - Math.round(Math.max(0, best.mine))) : 0;
  // While every kind of return but cashback is held back, the choice between kinds is one line, not three buttons.
  const onlyCashback = REWARDS.every((option) => option.id === "cashback" || REWARDS_SOON.includes(option.id));
  const swapOf = swapping ? best?.cards?.find((card) => card.slug === swapping) ?? null : null;
  const swapOther = swapOf ? best.cards.find((card) => card.slug !== swapOf.slug) ?? null : null;
  const unitOf = (value) => (miles ? `${Math.round(value).toLocaleString("en-US")} ميل` : money(value));

  return (
    <div className="space-y-5">
      <PageHeader title="مستشار البطاقات" />

      {loading && !data && <Waiting label="نجهّز قائمة البطاقات" />}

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
          {/* Nothing typed yet: the page asks for the one thing the answer needs. */}
          {!data.hasSpend && (
            <section className="panel p-5" data-testid="spend-box">
              <h2 className="text-[20px] font-extrabold text-ink">كم تصرف بالشهر؟</h2>
              <button type="button" onClick={() => setSpendOpen(true)} className="btn-coral focus-ring mt-3 min-h-[48px] w-full" data-testid="spend-type">
                اكتب صرفك
              </button>
            </section>
          )}

          {/* 1 — the answer, in plain words: what comes back a month and a year, and on what spending.
              24 Dec 2026, the owner: «تحسّن ترتيبها، تقلّل السواليف، تكبّر الصور شوي». 1 Jan 2027, the owner: «the
              preview is still bad and not clear for Rugular users»: the figure was a bare «286 ر.س» under «أفضل
              بطاقتين لك», with what he spends in a box of its own above it. */}
          {data.hasSpend && best && (
            <section className="space-y-3" data-testid="suggested-wallet">
              <div className="rounded-[30px] bg-ink p-6 text-white" data-testid="answer" data-custom={best.custom ? "yes" : "no"}>
                {best.cards.length === 0 ? (
                  <h2 className="text-[17px] font-bold leading-[1.8]" data-testid="no-suggestion">
                    {data.wants?.banks?.length
                      ? "ما لقينا بطاقة من البنوك اللي اخترتها ترجّع شي على صرفك. أضف بنك ثاني."
                      : data.skipped?.length
                        ? "ما بقى بطاقة بشروطك ترجّع شي على صرفك. رجّع بطاقة من اللي استبعدتها، أو شيل شرط."
                        : data.wants?.free || data.wants?.one || data.wants?.prepaid
                          ? "ما لقينا بطاقة بهالشروط ترجّع شي على صرفك. جرّب تشيل شرط."
                          : "ما لقينا بطاقة من هذا النوع ترجّع شي على صرفك."}
                  </h2>
                ) : (
                  <>
                    {/* 1 Jan 2027, 19:06, the owner: «shouldnt it be how much thier cards get them back, at the top and how
                        much they can get more and bellow is our suggestions». With cards of his that are counted in riyals,
                        the page opens on what they return and on what the suggestion adds; the suggestion's own
                        figure then heads the cards under this box. Without cards of his, the box is the suggestion
                        and the way to add them. */}
                    {mineFirst ? (
                      <>
                        {/* 19:31, the owner: «ابي صورة بطاقته فوق معه برضو». His cards' pictures stand at the top of the
                            box, beside its title: up to three, one over the edge of the next, and «+2» for the rest.
                            They sit beside the title and not beside the figure, so the figure keeps its line on a
                            narrow phone. Their names are in «بطاقاتك» further down, so they are not read out here. */}
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <h2 className="flex items-center gap-1.5 text-[15px] font-bold text-[#FFD98A]">
                              <CreditCard className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> بطاقاتك الحين
                            </h2>
                            <p className="mt-3 text-[15px] font-bold text-white/80">ترجّع لك كل شهر</p>
                          </div>
                          <div className="flex shrink-0 items-center" data-testid="mine-pics" data-count={Math.min(3, cards.length)} aria-hidden="true">
                            {cards.slice(0, 3).map((card, index) => (
                              <span key={card.slug} className={cn("grid h-[44px] w-[68px] place-items-center", index > 0 && "-ms-9")} style={{ zIndex: 3 - index }}>
                                <Pic card={card} className="h-[44px] max-w-[68px] object-contain drop-shadow-[0_4px_8px_rgba(0,0,0,0.4)]" />
                              </span>
                            ))}
                            {cards.length > 3 && (
                              <span dir="ltr" className="num ms-1.5 text-[13px] font-bold text-white/70">
                                +{cards.length - 3}
                              </span>
                            )}
                          </div>
                        </div>
                        <p className="num mt-1.5 whitespace-nowrap text-[46px] font-black leading-none" data-testid="mine-net" data-value={Math.round(Math.max(0, best.mine))}>
                          <Count to={Math.max(0, best.mine)} format={money} ms={400} />
                        </p>
                        {best.better ? (
                          <div className="mt-4 rounded-[20px] bg-white/10 px-4 py-3" data-testid="more-box">
                            <p className="text-[15px] font-bold text-white/80">تقدر تزيد</p>
                            <p className="mt-1 flex flex-wrap items-baseline gap-x-2">
                              <span className="num text-[34px] font-black leading-none text-gain" data-testid="more-net" data-value={more}>
                                <Count to={more} format={money} ms={400} />
                              </span>
                              <span className="text-[15px] font-bold text-white/80">بالشهر</span>
                            </p>
                            <p className="mt-2 text-[15px] font-bold" data-testid="more-year" data-value={more * 12}>
                              يعني <span className="num">{money(more * 12)}</span> بالسنة
                            </p>
                          </div>
                        ) : (
                          <p className="mt-4 rounded-[20px] bg-white/10 px-4 py-3 text-[15px] font-bold leading-[1.8]" data-testid="mine-best">
                            بطاقاتك مثل اقتراحنا أو أحسن. ما تحتاج تغيّر.
                          </p>
                        )}
                        <p className="mt-2 text-[13px] leading-[1.8] text-white/60">تقريباً، بعد الرسوم وسقوف البنك.</p>
                      </>
                    ) : (
                      <>
                        <h2 className="flex items-center gap-1.5 text-[15px] font-bold text-[#FFD98A]">
                          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />{" "}
                          {miles
                            ? "أفضل بطاقة أميال لك"
                            : best.custom
                              ? best.cards.length === 1
                                ? "البطاقة اللي اخترتها"
                                : "البطاقتين اللي اخترتهم"
                              : best.cards.length === 1
                                ? "أفضل بطاقة لصرفك"
                                : "أفضل بطاقتين لصرفك"}
                          {/* With his banks chosen, «أفضل» is the best of theirs, and the title says so. */}
                          {!miles && !best.custom && chosenBanks.length > 0 && <span data-testid="answer-banks">{chosenBanks.length <= 2 ? ` من ${chosenBanks.map((bank) => bank.name).join(" و")}` : " من بنوكك"}</span>}
                        </h2>
                        <div className="md:flex md:items-end md:justify-between md:gap-8">
                          <div className="min-w-0">
                            {miles ? (
                              <p className="num mt-2 text-[34px] font-black leading-none" data-testid="best-miles">{unitOf(best.net)}</p>
                            ) : (
                              <>
                                <p className="mt-3 text-[15px] font-bold text-white/80">يرجع لك كل شهر</p>
                                <p className="num mt-1.5 text-[46px] font-black leading-none text-gain" data-testid="best-net" data-value={Math.round(Math.max(0, best.net))}>
                                  {/* When he changes what he asks of the suggestion, the figure moves to its new value. */}
                                  <Count to={Math.max(0, best.net)} format={money} ms={400} />
                                </p>
                                <p className="mt-3 text-[17px] font-bold" data-testid="best-year" data-value={Math.max(0, best.year)}>
                                  يعني <span className="num">{money(Math.max(0, best.year))}</span> بالسنة
                                </p>
                              </>
                            )}
                            {/* Miles are counted in miles and never turned into riyals: what one is worth depends on the flight. */}
                            <p className="mt-1 text-[13px] leading-[1.8] text-white/60">
                              {miles ? "بالشهر تقريباً · قيمة الميل حسب الرحلة اللي تحجزها" : best.cards.length === 1 ? "تقريباً، بعد رسوم البطاقة وسقوف البنك." : "تقريباً، بعد رسوم البطاقتين وسقوف البنك."}
                            </p>
                          </div>
                          {/* 1 Jan 2027, 18:55, the owner: «make the Cards page simpler its too complicated for some reason».
                              The two cards were named here and shown again, whole, further down, with the wishes box
                              between. They are now shown once, right under this box. */}
                        </div>
                        {!miles && cards.length === 0 && (
                          <button type="button" onClick={() => setWalletOpen(true)} className="btn-coral focus-ring-light mt-4 min-h-[48px] w-full" data-testid="add-card">
                            <Plus className="h-4 w-4" /> أضف بطاقاتك وقارن
                          </button>
                        )}
                      </>
                    )}
                  </>
                )}
                <div className="mt-4 flex items-center justify-between gap-3 rounded-[18px] bg-white/10 py-1 pe-1.5 ps-4">
                  <p className="text-[13px] text-white/75">
                    على صرف <b className="num text-[15px] text-white" data-testid="spend-total">{money(data.spend.total)}</b> بالشهر
                  </p>
                  <button type="button" onClick={() => setSpendOpen(true)} className="focus-ring-light inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full px-3 text-[13px] font-bold text-[#FFD98A]" data-testid="spend-edit">
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" /> عدّل
                  </button>
                </div>
              </div>

              {/* His own choice leaves him less than the engine's answer: said once, with the way back. */}
              {best.custom && best.engine && best.engine.net > best.net && (
                <p className="flex flex-wrap items-center justify-between gap-x-3 rounded-[20px] bg-[#FFF6DC] px-4 py-2 text-[13px] leading-[1.8] text-ink" data-testid="custom-note" data-value={best.engine.net}>
                  <span>
                    اقتراح ريال+ يرجّع لك <b className="num">{money(best.engine.net)}</b> بالشهر، أكثر من اختيارك بـ<span className="num">{money(best.engine.net - best.net)}</span>.
                  </span>
                  <button type="button" onClick={() => saveWants({ pick: [] })} className="focus-ring min-h-[44px] rounded-full font-bold text-brand-deep underline underline-offset-4" data-testid="back-to-best">
                    ارجع للاقتراح
                  </button>
                </p>
              )}

              {best.cards.length > 0 && reward === "points" && (
                <p className="rounded-[20px] bg-[#FFE9B8] px-4 py-3 text-[13px] font-bold leading-[1.8] text-[#8A5A00]" data-testid="points-note">
                  نرتّب فقط بطاقات النقاط اللي بنكها ينشر قيمة النقطة بالريال ({data.kinds.pointsValued} من {data.kinds.points}).
                </p>
              )}

              {/* 2 — the cards, right under the answer. Two sit side by side on a wide screen, one under the other on a phone. */}
              {mineFirst && best.cards.length > 0 && (
                <h2 className="flex flex-wrap items-baseline gap-x-2 px-1 pt-1 text-[17px] font-extrabold text-ink" data-testid="ours-title">
                  <span>
                    {best.custom ? "اختيارك" : "اقتراح ريال+"}
                    {!best.custom && chosenBanks.length > 0 && <span data-testid="answer-banks">{chosenBanks.length <= 2 ? ` من ${chosenBanks.map((bank) => bank.name).join(" و")}` : " من بنوكك"}</span>}:
                  </span>
                  <span className="gain num" data-testid="best-net" data-value={Math.round(Math.max(0, best.net))}>
                    {money(Math.max(0, best.net))}
                  </span>
                  <span className="text-[15px] font-bold text-ink-soft">بالشهر</span>
                </h2>
              )}
              <div className={cn("grid items-start gap-3", best.cards.length > 1 && "lg:grid-cols-2")}>
              {best.cards.map((card) => (
                <article key={card.slug} id={`card-${card.slug}`} className="panel scroll-mt-24 p-4" data-testid="suggested-card" data-slug={card.slug}>
                  <div className="flex items-center gap-3.5">
                    <div className="grid h-[96px] w-[136px] shrink-0 place-items-center rounded-[20px] bg-[#FFF4EC]">
                      <Pic card={card} className="h-[76px] drop-shadow-[0_8px_12px_rgba(56,45,54,0.22)]" />
                    </div>
                    <div className="min-w-0 flex-1">
                      {card.keep && <span className="chip mb-1 bg-[#FFE9B8] !px-2.5 !py-0.5 !text-[13px] text-[#8A5A00]">عندك</span>}
                      <h3 className="line-clamp-2 text-[15px] font-extrabold leading-[1.5] text-ink">{card.name}</h3>
                      {/* One miles card: its figure is the one in the dark box above, so it is not said twice. */}
                      {!miles && (
                        <p className="mt-1 text-[13px] font-bold text-ink-soft" data-testid="card-gain" data-value={card.gain}>
                          ترجّع <b className="gain num inline-block text-[17px] font-black">{card.gain.toLocaleString("en-US")} ر.س</b> بالشهر
                        </p>
                      )}
                      <p className="mt-1 text-[13px] leading-[1.7] text-ink-faint">
                        {card.issuer}
                        {card.prepaid && !String(card.name).includes("مسبقة الدفع") ? " · مسبقة الدفع" : ""}
                        {(miles || reward === "points") && card.program ? ` · ${card.program}` : card.points ? " · نقاط" : ""}
                        {" · "}
                        {card.fee_known === false ? "الرسوم السنوية غير منشورة" : card.annual_fee ? `رسوم سنوية ${feeText(card.annual_fee)}` : "بدون رسوم سنوية"}
                        {card.capped ? " · وصلت السقف" : ""}
                      </p>
                    </div>
                  </div>
                  {/* 1 Jan 2027, 18:30, the owner on the pictures of this build: «WHY THERE ARE TOO MUCH EXPLAINTION UNDER
                      EVERY CARDS THAT EXACTLY AGAINST WHAT I WANT». A card's face is its name, what it returns, its bank
                      and fee, and where to pay with it. That its points are counted as cash, and who its bank says
                      can take it, are said under «الشرح» and nowhere on the face; a points card keeps the one word
                      «نقاط» beside its bank. */}
                  {card.cats.length > 0 && (
                    <div className="mt-3 flex flex-wrap items-center gap-1.5" data-testid="pay-with">
                      <span className="text-[13px] font-bold text-ink-soft">ادفع فيها:</span>
                      {card.cats.slice(0, 4).map((key) => {
                        const meta = categoryMeta(key);
                        return (
                          <span key={key} className="chip !px-2.5 !py-0.5 !text-[13px]" style={{ background: meta.tint, color: meta.ink }}>
                            {meta.label}
                          </span>
                        );
                      })}
                    </div>
                  )}
                  {/* 23 Dec 2026, the owner: a direct link with each suggestion, and its explanation folded under a
                      button. The link is the card's own page at its bank, not the bank's shared form; the explanation is the sum behind the
                      figure, the bank's terms as we read them, and the day we read them.
                      1 Jan 2027, the owner: «they cant look for other options when the banks refuse to give this
                      cards»: «بدّلها» beside the link opens the cards that can take this one's place. */}
                  <Explain
                    className="mt-2"
                    beside={
                      <span className="flex flex-wrap items-center gap-2">
                        {card.page_url ? (
                          <a href={card.page_url} target="_blank" rel="noreferrer" className="btn-soft focus-ring min-h-[44px] gap-1.5" data-testid="card-link">
                            {card.keep ? "صفحة بطاقتك" : "صفحة البنك"} <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                          </a>
                        ) : null}
                        {!miles && (
                          <button type="button" onClick={() => setSwapping(card.slug)} className="btn-soft focus-ring min-h-[44px] gap-1.5" data-testid="swap-open">
                            <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" /> بدّلها
                          </button>
                        )}
                      </span>
                    }
                  >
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
                        محسوبة على {card.points ? "نقاطها" : "نِسبها"} المنشورة في صفحة البنك{card.seenOn ? `، وآخر قراءة لها ${fmtDate(card.seenOn, { year: "numeric" })}` : ""}. {card.points ? "باقي شروطها ما راجعناها كلها" : "شروطها التفصيلية ما راجعناها بعد"}، فتأكد منها في صفحة البنك.
                      </p>
                    )}
                    {!miles && card.points && <PointsHow points={card.points} issuer={card.issuer} gain={card.gain} />}
                    {card.accept && (
                      <p data-testid="accept-full">
                        <span className="font-bold text-ink">شروط القبول حسب البنك:</span> {card.accept.full}
                        {card.accept.salary === "unpublished" ? " الحد الأدنى للراتب ما تذكره صفحة البطاقة، فاسأل البنك قبل ما تقدّم." : ""}
                        {card.accept.source ? (
                          <>
                            {" "}
                            قرأناها من{" "}
                            <a href={card.accept.source} target="_blank" rel="noreferrer" className="font-bold text-brand-deep underline underline-offset-4" data-testid="accept-source">
                              صفحة البنك
                            </a>{" "}
                            {fmtDate(card.accept.readOn, { year: "numeric" })}.
                          </>
                        ) : null}{" "}
                        القبول النهائي عند البنك.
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

              {/* «أخذتها» (29 Dec 2026): said once, under the cards it is about, whether he holds cards or not. */}
              {!miles && best.cards.length > 0 && best.net > 0 && (cards.length === 0 || (best.counted && best.better)) && (
                <button type="button" onClick={() => takeSuggested(best)} className="btn-soft focus-ring min-h-[44px] w-full" data-testid="take-suggested">
                  <Check className="h-4 w-4" aria-hidden="true" />{" "}
                  {cards.length === 0 ? (best.custom ? "ما عندي بطاقات، وأخذت اللي اخترتها" : "ما عندي بطاقات، وأخذت المقترحة") : best.custom ? "أخذت اللي اخترتها، حدّث بطاقاتي" : "أخذت المقترحة، حدّث بطاقاتي"}
                </button>
              )}

              {/* 3 — what he can ask of the suggestion, folded under one row (1 Jan 2027, 18:55, the owner: «simpler»):
                  it opens on a press, and says beside its title what he has asked for. It stands open when there is
                  nothing to suggest, because changing what he asks is then the way out.
                  29 Dec 2026: no yearly fee, one card. 1 Jan 2027, the owner:
                  «people cant shose the banks they want the cards from»: his banks, with what the choice costs him
                  said beside it, and the cards he set aside, each with its way back. */}
              {!miles && (
                <div className="panel p-4" data-testid="wants-panel" data-open={wantsShown ? "yes" : "no"}>
                  <button
                    type="button"
                    aria-expanded={wantsShown}
                    aria-controls="wants-body"
                    onClick={() => setWantsOpen(!wantsShown)}
                    className="focus-ring flex min-h-[48px] w-full items-center justify-between gap-3 rounded-[16px] text-start"
                    data-testid="wants-toggle"
                  >
                    <span className="min-w-0">
                      <span className="block text-[17px] font-extrabold text-ink">غيّر الاقتراح</span>
                      {wantsSaid && (
                        <span className="block truncate text-[13px] font-bold text-brand-deep" data-testid="wants-said">
                          {wantsSaid}
                        </span>
                      )}
                    </span>
                    <span className="btn-soft pointer-events-none shrink-0 !gap-1 !px-3.5">
                      {wantsShown ? "أخفِ" : "افتح"} <ChevronDown className={cn("h-4 w-4 transition-transform motion-reduce:transition-none", wantsShown && "rotate-180")} aria-hidden="true" />
                    </span>
                  </button>
                  {wantsShown && (
                <div id="wants-body" className="mt-3" role="group" aria-label="شروطك في الاقتراح" data-testid="wants-box">
                  <button
                    type="button"
                    onClick={() => setBanksOpen(true)}
                    className={cn("focus-ring flex min-h-[48px] w-full items-center justify-between gap-3 rounded-full border px-4 text-[13px] font-bold transition-colors", chosenBanks.length ? "border-brand bg-brand-soft text-brand-deep" : "border-ink/10 bg-white text-ink-soft")}
                    data-testid="want-banks"
                    data-count={chosenBanks.length}
                  >
                    <span className="flex shrink-0 items-center gap-2">
                      <Landmark className="h-4 w-4" aria-hidden="true" /> من أي بنك؟
                    </span>
                    <span className={cn("flex min-w-0 items-center gap-1", chosenBanks.length ? "text-brand-deep" : "text-ink")}>
                      <span className="truncate" data-testid="banks-label">
                        {chosenBanks.length === 0 ? "كل البنوك" : chosenBanks.length <= 2 ? chosenBanks.map((bank) => bank.name).join("، ") : `${chosenBanks.length} بنوك`}
                      </span>
                      <ChevronDown className="h-4 w-4 shrink-0" aria-hidden="true" />
                    </span>
                  </button>
                  {best.open !== null && best.open > best.net && (
                    <p className="mt-1 flex flex-wrap items-center justify-between gap-x-3 px-1 text-[13px] leading-[1.8] text-ink-soft" data-testid="banks-cost" data-value={best.open}>
                      <span>
                        من كل البنوك يرجع لك <b className="num text-ink">{money(best.open)}</b> بالشهر.
                      </span>
                      <button type="button" onClick={() => setBanks([])} className="focus-ring min-h-[44px] rounded-full font-bold text-brand-deep underline underline-offset-4" data-testid="banks-clear">
                        كل البنوك
                      </button>
                    </p>
                  )}
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    {WANTS.map((option) => {
                      const on = Boolean(data.wants?.[option.id]);
                      return (
                        <button
                          key={option.id}
                          type="button"
                          aria-pressed={on}
                          onClick={() => setWant(option.id, !on)}
                          className={cn("focus-ring flex min-h-[46px] items-center gap-2 rounded-full border px-3 text-start text-[13px] font-bold leading-[1.35] transition-colors", option.hint && "col-span-2", on ? "border-brand bg-brand-soft text-brand-deep" : "border-ink/10 bg-white text-ink-soft")}
                          data-testid={`want-${option.id}`}
                        >
                          <span className={cn("grid h-5 w-5 shrink-0 place-items-center rounded-[7px] border", on ? "border-brand bg-brand text-on-brand" : "border-ink/25 bg-white")} aria-hidden="true">
                            {on && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                          </span>
                          {option.label}
                          {option.hint && <span className="ms-auto shrink-0 font-normal text-ink-soft">{option.hint}</span>}
                        </button>
                      );
                    })}
                  </div>
                  {data.skipped?.length > 0 && (
                    <ul className="mt-2 divide-y divide-ink/[0.07] border-t border-ink/[0.07]" aria-label="بطاقات استبعدتها" data-testid="skipped">
                      {data.skipped.map((card) => (
                        <li key={card.slug} className="flex items-center justify-between gap-3 ps-1 text-[13px]" data-testid="skip-row" data-slug={card.slug}>
                          <span className="min-w-0 truncate text-ink-soft">
                            استبعدت: <b className="text-ink">{card.name}</b>
                          </span>
                          <button type="button" onClick={() => bringBack(card.slug)} className="focus-ring min-h-[44px] shrink-0 rounded-full font-bold text-brand-deep underline underline-offset-4" data-testid="skip-back">
                            رجّعها
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                  )}
                </div>
              )}
            </section>
          )}

          {/* 4 — how to use them: every kind he spends on, and the card to pay it with */}
          {data.hasSpend && !miles && best?.cards?.length > 0 && <PayPlan rows={best.plan} gain={best.gain} fee={best.fee} net={best.net} count={best.cards.length} />}

          {/* 5 — his own cards. 1 Jan 2027, 19:06: what they return is the first thing the page says, so this part is
              their detail, folded under its title: each card, where to use it, the two wallets side by side. Without
              cards of his the part is not shown: the way to add them is in the box at the top. */}
          {data.hasSpend && best && best.cards.length > 0 && cards.length > 0 && (
            <section id="my-cards" className="panel scroll-mt-24 p-5" data-testid="compare" data-open={mineOpen ? "yes" : "no"}>
              <h2>
                <button
                  type="button"
                  aria-expanded={mineOpen}
                  aria-controls="my-cards-body"
                  onClick={() => setMineOpen((value) => !value)}
                  className="focus-ring flex min-h-[48px] w-full items-center justify-between gap-3 rounded-[16px] text-start"
                  data-testid="mine-toggle"
                >
                  <span className="text-[17px] font-extrabold text-ink">
                    بطاقاتك <span className="num text-[15px] font-bold text-ink-faint">{cards.length}</span>
                  </span>
                  <span className="btn-soft pointer-events-none shrink-0 !gap-1 !px-3.5">
                    {mineOpen ? "أخفِ" : "افتح"} <ChevronDown className={cn("h-4 w-4 transition-transform motion-reduce:transition-none", mineOpen && "rotate-180")} aria-hidden="true" />
                  </span>
                </button>
              </h2>

              {mineOpen && (
                <div id="my-cards-body" data-testid="mine-body">
                  {best.counted ? (
                    // 25 Dec 2026, a team member: the two wallets side by side, his own and the one suggested, as a whole
                    // and not card by card. No new colour: the site's own orange marks the suggestion.
                    <div className="mt-3" data-testid="compare-box">
                      <div className="grid grid-cols-2 gap-2.5">
                        <Wallet tag={best.custom ? "اختيارك" : "اقتراح ريال+"} list={best.cards} gain={best.gain} fee={best.fee} net={best.net} miles={miles} unitOf={unitOf} lead testid="wallet-ours" />
                        <Wallet tag="محفظتك" list={cards} gain={best.mineGain} fee={best.mineFee} net={best.mine} miles={miles} unitOf={unitOf} testid="wallet-mine" />
                      </div>
                      {/* 31 Dec 2026: a card of his whose bank publishes no yearly fee is counted without one, and the
                          page says which, so «محفظتك» is not read as cheaper than it is. */}
                      {!miles && data.use.feeUnknown?.length > 0 && (
                        <p className="mt-2 text-[13px] leading-[1.8] text-ink-soft" data-testid="mine-fee-unknown">
                          رسوم {data.use.feeUnknown.join(" و")} السنوية غير منشورة في صفحة البنك، فما دخلت في رسوم محفظتك.
                        </p>
                      )}
                      {!best.better && data.cardSwitch && (
                        <p className="mt-3 flex flex-wrap items-center justify-between gap-x-3 rounded-[20px] bg-[#FFF6DC] px-4 py-2 text-[13px] leading-[1.8] text-ink" data-testid="took">
                          <span>
                            أخذت المقترحة {fmtDate(data.cardSwitch.on)}: <b className="num">{money(data.cardSwitch.year)}</b> بالسنة تقريباً.
                          </span>
                          <button type="button" onClick={undoTake} className="focus-ring min-h-[44px] rounded-full font-bold text-brand-deep underline underline-offset-4" data-testid="undo-take">
                            تراجع
                          </button>
                        </p>
                      )}
                    </div>
                  ) : (
                    <p className="mt-3 rounded-[20px] bg-[#FFE9B8] px-4 py-3.5 text-[13px] font-bold leading-[1.9] text-[#8A5A00]" data-testid="compare-none">
                      {miles
                        ? "ما عندك بطاقة أميال نقارن فيها."
                        : "بطاقاتك تعطي نقاط أو أميال، وبنكها ما ينشر قيمتها بالريال، فما نقدر نقارنها."}
                    </p>
                  )}

                  {/* 29 Dec 2026: one layer less. Each card was a cream box inside the white panel, with chips inside
                      it; now a line parts them. */}
                  <div className="mt-2 divide-y divide-ink/[0.07]">
                    {cards.map((card) => {
                      const used = data.use.cards.find((one) => one.slug === card.slug);
                      return (
                        <div key={card.slug} className="py-3.5" data-testid="my-card">
                          <div className="flex items-center gap-3">
                            <Pic card={card} className="h-[56px] shrink-0 drop-shadow-[0_4px_6px_rgba(56,45,54,0.25)]" />
                            <div className="min-w-0 flex-1">
                              <p className="line-clamp-2 text-[15px] leading-[1.5] font-bold text-ink">{card.name}</p>
                              <p className="truncate text-[13px] text-ink-faint">{card.issuer}</p>
                            </div>
                            <button type="button" onClick={() => removeCard(card.slug)} aria-label={`احذف ${card.name}`} className="focus-ring grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#FFF4EC] text-ink-soft">
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          {!miles && used && (
                            <div className="mt-2 flex flex-wrap items-center gap-1.5">
                              <span className="text-[13px] font-bold text-ink-soft">استخدمها في:</span>
                              {used.cats.slice(0, 3).map((cat) => {
                                const meta = categoryMeta(cat.key);
                                return (
                                  <span key={cat.key} className="chip !px-2.5 !py-0.5 !text-[13px]" style={{ background: meta.tint, color: meta.ink }}>
                                    {meta.label} <span className="num">{cat.rate}%</span>
                                  </span>
                                );
                              })}
                              {used.cats.length > 3 && <span className="text-[13px] text-ink-faint">والباقي</span>}
                            </div>
                          )}
                          {!miles && used?.sum?.length > 0 && (
                            <Explain>
                              <Sum rows={used.sum} gain={used.gain} fee={used.annual_fee} feeRead={used.fee_read} feeKnown={used.fee_known !== false} mine />
                              {card.points && <PointsHow points={card.points} issuer={card.issuer} gain={used.gain} />}
                              {used.note ? (
                                <p data-testid="my-terms">
                                  <span className="font-bold text-ink">شروط البنك:</span> {used.note} قرأناها من صفحة البنك {fmtDate(used.readOn, { year: "numeric" })}.
                                </p>
                              ) : (
                                <p data-testid="my-terms">
                                  محسوبة على {card.points ? "نقاطها" : "نِسبها"} المنشورة في صفحة البنك{used.seenOn ? `، وآخر قراءة لها ${fmtDate(used.seenOn, { year: "numeric" })}` : ""}. {card.points ? "باقي شروطها ما راجعناها كلها" : "شروطها التفصيلية ما راجعناها بعد"}، فتأكد منها في صفحة البنك.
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
                </div>
              )}
            </section>
          )}

          {/* 6 — where to pay, with his own cards or the suggested ones */}
          {data.hasSpend && !miles && best?.pay && (best.cards.length > 0 || data.use.pay.some((row) => row.slug)) && (
            <PayHere mine={data.use.pay} ours={best.pay} both={cards.length > 0 && best.counted && best.better} custom={best.custom} />
          )}

          {/* 7 — the kinds of return. Two of the three are held back as «قريباً» (27 Dec 2026), so the row no longer
              stands between him and the answer; it is still said, where the page's own parts end.
              1 Jan 2027, 18:55 («simpler»): while cashback is the only kind that can be chosen, three buttons with two of
              them dead are one line; the buttons come back with the first kind that opens. */}
          {onlyCashback ? (
            <p className="px-1 text-[13px] leading-[1.9] text-ink-faint" data-testid="reward-soon">
              ترتيب بطاقات النقاط والأميال: قريباً.
            </p>
          ) : (
          <section className="panel p-4" data-testid="reward-panel">
            <h2 className="px-1 text-[13px] font-bold text-ink-soft">نوع العائد</h2>
            <div className="mt-2 grid grid-cols-3 gap-1.5 rounded-full bg-[#FFF4EC] p-1.5 text-center" role="group" aria-label="نوع العائد" data-testid="reward-box">
              {REWARDS.map((option) => {
                const soon = REWARDS_SOON.includes(option.id);
                return (
                  <button
                    key={option.id}
                    type="button"
                    disabled={soon}
                    aria-pressed={soon ? undefined : reward === option.id}
                    onClick={() => pickReward(option.id)}
                    className={cn(
                      "focus-ring min-h-[44px] rounded-full px-2 text-[13px] font-bold leading-tight transition-colors",
                      soon ? "cursor-not-allowed py-1 text-ink-soft" : reward === option.id ? "bg-brand text-on-brand shadow-[0_8px_18px_rgba(243,107,79,0.3)]" : "text-ink-soft",
                    )}
                    data-testid={`reward-${option.id}`}
                  >
                    {option.label}
                    {soon && (
                      <span className="mt-0.5 block text-[13px] font-bold text-ink-faint" data-testid={`reward-${option.id}-soon`}>
                        قريباً
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </section>
          )}

          {data.hasSpend && (
            <p className="flex items-start gap-2 px-1 text-[13px] leading-[1.9] text-ink-faint">
              <Info className="mt-1 h-3.5 w-3.5 shrink-0" />
              أرقام تقديرية من النِّسب اللي تنشرها البنوك. العائد الفعلي حسب شروط البنك.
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
                className="h-12 w-full rounded-full border border-transparent bg-[#FFF4EC] pl-4 pr-11 text-[17px] font-semibold text-ink outline-none placeholder:font-normal placeholder:text-ink-faint focus-visible:ring-2 focus-visible:ring-brand/40"
              />
            </div>
            <p className="mt-3 px-1 text-[13px] font-semibold text-ink-faint">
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
      <BanksDialog open={banksOpen} onOpenChange={setBanksOpen} banks={data?.banks ?? []} selected={data?.wants?.banks ?? []} onSave={setBanks} />
      <SwapDialog card={swapOf} net={best?.net ?? 0} other={swapOther} mine={mineFirst ? Math.round(Math.max(0, best.mine)) : null} onClose={() => setSwapping(null)} onPick={(slug) => swapCard(best, swapOf.slug, slug)} onAlone={() => swapCard(best, swapOf.slug, null)} />
      <SpendDialog open={spendOpen} spend={data?.spend} onClose={() => setSpendOpen(false)} onSave={saveSpend} />
    </div>
  );
}
