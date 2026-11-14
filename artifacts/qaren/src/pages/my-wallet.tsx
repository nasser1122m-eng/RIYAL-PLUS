import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { Link } from "wouter";
import { ArrowLeft, Check, ExternalLink, Plus, Search } from "lucide-react";
import { useListCards, type CreditCard } from "@workspace/api-client-react";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { Breadcrumbs } from "@/components/rp/shell";
import { RayyanFace } from "@/components/rp/rayyan-face";
import { CardArt, WalletPhone, WalletStage, fetchBuiltWallet, useHoldings, type StageChip } from "@/components/rp/wallet-phone";
import { usePageMeta } from "@/lib/page-meta";
import { trackEvent } from "@/lib/analytics";
import { formatDate, formatPercent } from "@/lib/format";
import {
  KIND_AR,
  OFFER_CATEGORY_AR,
  WALLET_CATS,
  WALLET_MAX_CARDS,
  WALLET_MAX_TOTAL,
  WALLET_MIN_TOTAL,
  WALLET_PREFS,
  abroadFact,
  basisAr,
  cardsAr,
  daysLeft,
  effectiveTotal,
  feeAr,
  filterOffers,
  hasPerks,
  isAbroad,
  kindLineAr,
  listAr,
  loadChoice,
  loungeAr,
  nameWithBank,
  num,
  offersAr,
  rewardAr,
  sar,
  saveChoice,
  verdictAr,
  type CatKey,
  type HeldLine,
  type HeldResult,
  type HoldingsReply,
  type OfferCategory,
  type WalletChoice,
  type WalletOffer,
  type WalletOffersReply,
  type WalletPref,
} from "@/lib/my-wallet";
import "@/components/rp/my-wallet.css";

/**
 * «محفظتي» (owner, 14 Nov 2026): the visitor adds every card he already holds, sees them together on a phone
 * screen, and reads what they return in a year after their fees, which card to pay with for each kind of
 * spending, what Rayyan thinks of the wallet and the wallet he would build instead, the offers the banks
 * publish for those cards, and the benefits they carry. The figures come from the server
 * (/api/advisor/holdings); the choice lives in this browser only, and no card number is ever asked.
 *
 * The phone is our own drawing (components/rp/wallet-phone.tsx). It is not a picture of any company's wallet
 * app and carries no brand of one.
 */

const TOTAL_CHIPS = [3000, 5000, 8000, 12000, 20000];

const fold = (t: string) =>
  t
    .toLowerCase()
    .replace(/[\u064B-\u0652\u0640]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .trim();

// ------------------------------------------------------------------ the picker

function CardPicker({
  open,
  onOpenChange,
  openerRef,
  cards,
  ids,
  onToggle,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  openerRef: RefObject<HTMLElement | null>;
  cards: CreditCard[];
  ids: number[];
  onToggle: (id: number) => void;
}) {
  const [query, setQuery] = useState("");
  const [bankId, setBankId] = useState<number | null>(null);
  const banks = useMemo(() => {
    const seen = new Map<number, { id: number; name: string; count: number }>();
    for (const c of cards) {
      const b = seen.get(c.bank.id) ?? { id: c.bank.id, name: c.bank.shortNameAr || c.bank.nameAr, count: 0 };
      b.count++;
      seen.set(c.bank.id, b);
    }
    return [...seen.values()].sort((a, b) => b.count - a.count);
  }, [cards]);
  const shown = useMemo(() => {
    const q = fold(query);
    // One bank after another, in the order of the bank chips, so a visitor finds his bank's cards together.
    const rank = new Map(banks.map((b, i) => [b.id, i]));
    const ordered = [...cards].sort((a, b) => (rank.get(a.bank.id) ?? 0) - (rank.get(b.bank.id) ?? 0));
    return ordered.filter((c) => {
      if (bankId != null && c.bank.id !== bankId) return false;
      if (!q) return true;
      return [c.nameAr, c.nameEn ?? "", c.bank.nameAr, c.bank.nameEn ?? "", c.bank.shortNameAr ?? ""].some((t) => fold(t).includes(q));
    });
  }, [cards, banks, query, bankId]);
  const full = ids.length >= WALLET_MAX_CARDS;
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        onCloseAutoFocus={(e) => {
          if (openerRef.current) {
            e.preventDefault();
            openerRef.current.focus();
          }
        }}
        className="rp-public-portal mw-sheet flex max-h-[88dvh] flex-col overflow-hidden rounded-t-[24px] p-0 sm:mx-auto sm:max-w-2xl"
      >
        <div className="mw-sheet-head">
          <span className="mx-auto block h-1 w-10 rounded-full bg-[var(--rp-line-strong)]" />
          <SheetTitle className="mt-3 text-right text-[20px] font-bold">أضف بطاقاتك</SheetTitle>
          <SheetDescription className="mw-sheet-dek">
            {full ? `وصلت ${WALLET_MAX_CARDS} بطاقة، وهذا الحد. شيل وحدة عشان تضيف غيرها.` : "اختر كل البطاقات اللي معك. ما نطلب رقم البطاقة."}
          </SheetDescription>
          <label className="mw-search">
            <Search size={18} aria-hidden />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="اسم البطاقة أو البنك"
              aria-label="ابحث باسم البطاقة أو البنك"
              data-testid="input-wallet-search"
            />
          </label>
          <div className="mw-banks" role="group" aria-label="البنك">
            <button type="button" className={`mw-chip${bankId == null ? " is-on" : ""}`} aria-pressed={bankId == null} onClick={() => setBankId(null)}>
              كل البنوك
            </button>
            {banks.map((b) => (
              <button type="button" key={b.id} className={`mw-chip${bankId === b.id ? " is-on" : ""}`} aria-pressed={bankId === b.id} onClick={() => setBankId(bankId === b.id ? null : b.id)}>
                {b.name}
              </button>
            ))}
          </div>
        </div>
        <ul className="mw-pick" data-testid="list-wallet-picker">
          {shown.length === 0 ? <li className="mw-pick-none">ما لقينا بطاقة بهذا الاسم. جرّب اسم البنك.</li> : null}
          {shown.map((c) => {
            const on = ids.includes(c.id);
            return (
              <li key={c.id}>
                <button
                  type="button"
                  className={`mw-pick-row${on ? " is-on" : ""}`}
                  aria-pressed={on}
                  disabled={!on && full}
                  onClick={() => onToggle(c.id)}
                  data-testid={`button-wallet-pick-${c.slug}`}
                >
                  <span className="mw-pick-art">
                    <CardArt card={c} />
                  </span>
                  <span className="mw-pick-text">
                    <b>{c.nameAr}</b>
                    <span>{c.bank.nameAr}</span>
                  </span>
                  <span className="mw-pick-state">
                    {on ? <Check size={16} aria-hidden /> : <Plus size={16} aria-hidden />}
                    {on ? "في محفظتك" : "أضف"}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        <div className="mw-sheet-foot">
          <button type="button" className="btn-primary w-full" onClick={() => onOpenChange(false)} data-testid="button-wallet-picker-done">
            {ids.length === 0 ? "إغلاق" : `تم، في محفظتي ${cardsAr(ids.length)}`}
          </button>
        </div>
      </SheetContent>
    </Sheet>
  );
}

// ------------------------------------------------------------------ the monthly spend

function SpendBox({ choice, onChange }: { choice: WalletChoice; onChange: (next: Partial<WalletChoice>) => void }) {
  const [text, setText] = useState(String(choice.total));
  const [detail, setDetail] = useState(Object.keys(choice.amounts).length > 0);
  useEffect(() => setText(String(choice.total)), [choice.total]);
  const commit = (raw: string) => {
    const n = Number(raw.replace(/[^\d.]/g, ""));
    if (Number.isFinite(n) && n >= WALLET_MIN_TOTAL && n <= WALLET_MAX_TOTAL) onChange({ total: Math.round(n) });
    else setText(String(choice.total));
  };
  const setAmount = (key: CatKey, raw: string) => {
    const n = Math.round(Number(raw.replace(/[^\d.]/g, "")));
    const amounts = { ...choice.amounts };
    if (Number.isFinite(n) && n > 0) amounts[key] = Math.min(n, WALLET_MAX_TOTAL);
    else delete amounts[key];
    onChange({ amounts });
  };
  const named = Object.values(choice.amounts).reduce((t, v) => t + (v ?? 0), 0);
  return (
    <div className="mw-spend">
      <label className="mw-spend-q" htmlFor="mw-total">
        كم تصرف على بطاقاتك بالشهر؟
      </label>
      <div className="mw-spend-row">
        <div className="mw-chips" role="group" aria-label="مبلغ الصرف الشهري">
          {TOTAL_CHIPS.map((v) => (
            <button type="button" key={v} className={`mw-chip${choice.total === v ? " is-on" : ""}`} aria-pressed={choice.total === v} onClick={() => onChange({ total: v })}>
              {num(v)}
            </button>
          ))}
        </div>
        <span className="mw-amount">
          <input
            id="mw-total"
            inputMode="numeric"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onBlur={(e) => commit(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") commit((e.target as HTMLInputElement).value);
            }}
            data-testid="input-wallet-total"
          />
          <span>ريال</span>
        </span>
      </div>
      <button type="button" className="mw-link" aria-expanded={detail} onClick={() => setDetail(!detail)} data-testid="button-wallet-detail">
        {detail ? "اخفِ التفصيل" : "حدّد صرفك على كل نوع، والأرقام تصير أدق"}
      </button>
      {detail ? (
        <div className="mw-detail">
          {WALLET_CATS.map((c) => (
            <label key={c.key}>
              <span>{c.label}</span>
              <input
                inputMode="numeric"
                placeholder="0"
                defaultValue={choice.amounts[c.key] ?? ""}
                onBlur={(e) => setAmount(c.key, e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                }}
                data-testid={`input-wallet-${c.key}`}
              />
            </label>
          ))}
          <p>
            {named > choice.total
              ? `مجموع اللي كتبته ${sar(named)}، فحسبنا عليه.`
              : named > 0
                ? `الباقي (${sar(choice.total - named)}) نحسبه مصاريف عامة.`
                : "اكتب المبلغ الشهري لكل نوع تعرفه. اللي تتركه فاضي نحسبه مصاريف عامة."}
          </p>
        </div>
      ) : null}
      <div className="mw-pref">
        <p className="mw-spend-q" id="mw-pref-q">
          وش تبي ترجع لك بطاقاتك؟
        </p>
        <div className="mw-chips" role="group" aria-labelledby="mw-pref-q">
          {WALLET_PREFS.map((p) => (
            <button type="button" key={p.key} className={`mw-chip${choice.pref === p.key ? " is-on" : ""}`} aria-pressed={choice.pref === p.key} data-kind={p.key} onClick={() => onChange({ pref: p.key })} data-testid={`button-wallet-pref-${p.key}`}>
              {p.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ one card in the results

function CardRow({ r, card, lines, alone, onRemove }: { r: HeldResult; card: CreditCard; lines: HeldLine[]; alone: boolean; onRemove?: (id: number) => void }) {
  const verdict = verdictAr(r, alone, hasPerks(card));
  const reward = rewardAr(r);
  return (
    <li id={`mw-card-${r.cardId}`} className={`mw-card${r.monthlySpend === 0 ? " is-idle" : ""}`} data-testid={`wallet-card-${card.slug}`}>
      <div className="mw-card-art">
        <CardArt card={card} />
      </div>
      <div className="mw-card-body">
        <h3>{card.nameAr}</h3>
        <p className="mw-card-bank">{card.bank.nameAr}</p>
        {lines.length > 0 ? (
          <p className="mw-pay">
            <span>ادفع فيها على</span>
            {lines.map((g) => (
              <b key={g.category}>
                {g.categoryAr}
                {g.ratePct != null && g.ratePct > 0 ? <i>{formatPercent(g.ratePct)}</i> : null}
              </b>
            ))}
          </p>
        ) : null}
        {/* A card at rest with a fee: the verdict already states the fee, so the line would repeat it. */}
        {r.monthlySpend === 0 && r.fee > 0 && r.canPrice ? null : <p className="mw-card-line">{[reward, feeAr(r), r.fxCost > 0 ? `ورسوم العملة على صرفك برا ${sar(r.fxCost)}` : null].filter(Boolean).join("، ")}.</p>}
        {verdict.text ? <p className={`mw-verdict is-${verdict.tone}`}>{verdict.text}</p> : null}
        <p className="mw-card-links">
          <Link href={`/cards/${card.slug}`}>
            صفحة البطاقة <ArrowLeft size={14} aria-hidden />
          </Link>
          {onRemove ? (
            <button type="button" onClick={() => onRemove(card.id)}>
              شيلها من محفظتي
            </button>
          ) : null}
        </p>
      </div>
    </li>
  );
}

// ------------------------------------------------------------------ Rayyan in the wallet

/** How Rayyan's wallet is chosen, said next to it every time. */
function builtBasis(pref: WalletPref): string {
  const from = pref === "best" ? "من كل بطاقاتنا" : `من بطاقات ${pref === "cash" ? "الكاش باك" : pref === "miles" ? "الأميال" : "النقاط اللي بنكها ينشر قيمة النقطة"} عندنا`;
  const low = pref === "miles" ? " والميل محسوب بأقل قيمة له (سياحي)." : pref === "points" ? " والنقطة محسوبة بأقل قيمة منشورة لها." : "";
  return `يختارها ${from} على أعلى صافي في سنة عادية بعد الرسوم، بثلاث بطاقات كحد أقصى، ومن غير العروض الترحيبية.${low}`;
}

/** Rayyan's opinion: worked out by the engine, and reworded by the model when its wording passes the guard. */
function useOpinion(ids: number[], total: number, amounts: WalletChoice["amounts"], pref: WalletPref, base: string | null): string | null {
  const [said, setSaid] = useState<{ key: string; text: string } | null>(null);
  const key = JSON.stringify([ids, total, amounts, pref]);
  useEffect(() => {
    if (!base || ids.length === 0) return;
    let alive = true;
    fetch("/api/advisor/holdings/opinion", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ cardIds: ids, monthlyTotal: total, amounts, preference: pref }),
    })
      .then((r) => (r.ok ? (r.json() as Promise<{ opinionAr: string | null; source: string }>) : null))
      .then((d) => {
        if (alive && d?.opinionAr && d.source === "ai") setSaid({ key, text: d.opinionAr });
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
    // `key` stands for ids, total and amounts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, base]);
  return said?.key === key ? said.text : base;
}

function RayyanBox({ opinion, best, bestCards, pref, onShowBest }: { opinion: string; best: HoldingsReply["best"]; bestCards: CreditCard[]; pref: WalletPref; onShowBest: () => void }) {
  return (
    <section className="mw-ry" aria-labelledby="mw-ry-title" data-testid="wallet-rayyan">
      <div className="mw-ry-head">
        <RayyanFace size={44} />
        <h2 id="mw-ry-title">رأي ريّان في محفظتك</h2>
      </div>
      <p className="mw-ry-text" data-testid="text-wallet-opinion">
        {opinion}
      </p>
      {best && bestCards.length > 0 ? (
        <div className="mw-ry-best">
          <div className="mw-ry-arts" aria-hidden>
            {bestCards.map((c) => (
              <span key={c.id}>
                <CardArt card={c} />
              </span>
            ))}
          </div>
          <div className="mw-ry-best-text">
            <p className="mw-card-line">
              المحفظة اللي يهندسها لك ريّان{pref === "best" ? "" : ` ${KIND_AR[pref]}`}: {listAr(bestCards.map((c) => `«${nameWithBank(c)}»`))}
              {best.kind ? (
                <>
                  ، تجمع لك <b>{kindLineAr(best.kind)}</b> بالسنة، وصافيها بعد الرسوم {best.net < 0 ? `ناقص ${sar(-best.net)}` : sar(best.net)}.
                </>
              ) : (
                <>
                  ، ترجع <b>{sar(best.net)} بالسنة</b>.
                </>
              )}
            </p>
            <p className="mw-basis">{builtBasis(pref)}</p>
            <p className="mw-next-actions">
              <button type="button" className="btn-primary" onClick={onShowBest} data-testid="button-wallet-show-best">
                شوفها في الجوال
              </button>
            </p>
          </div>
        </div>
      ) : null}
      <p className="mw-ry-ask">
        عندك سؤال عن بطاقة أو بنك؟{" "}
        <Link href="/rayyan">
          اسأل ريّان <ArrowLeft size={14} aria-hidden />
        </Link>
      </p>
    </section>
  );
}

// ------------------------------------------------------------------ offers on the held cards

function useOffers(ids: number[]): WalletOffersReply | null {
  const [data, setData] = useState<{ key: string; reply: WalletOffersReply } | null>(null);
  const key = [...ids].sort((a, b) => a - b).join(",");
  useEffect(() => {
    if (!key) return;
    let alive = true;
    fetch("/api/advisor/holdings/offers", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ cardIds: key.split(",").map(Number) }) })
      .then((r) => (r.ok ? (r.json() as Promise<WalletOffersReply>) : Promise.reject(new Error(String(r.status)))))
      .then((reply) => {
        if (alive) setData({ key, reply });
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [key]);
  return data?.key === key ? data.reply : null;
}

const OFFERS_FIRST = 8;
const OFFERS_MORE = 16;

function Offers({ reply, byId }: { reply: WalletOffersReply; byId: Map<number, CreditCard> }) {
  const [category, setCategory] = useState<OfferCategory | null>(null);
  const [abroad, setAbroad] = useState(false);
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState(OFFERS_FIRST);
  // Riyadh's date, to say how many days an offer has left.
  const today = useMemo(() => new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10), []);
  const { offers, sources, uncoveredBanksAr } = reply;
  const inside = offers.filter((o) => !isAbroad(o));
  const outside = offers.length - inside.length;
  const scope = abroad ? offers.filter(isAbroad) : inside;
  const categories = (Object.keys(OFFER_CATEGORY_AR) as OfferCategory[]).filter((c) => scope.some((o) => o.category === c));
  const list = filterOffers(offers, { category, abroad, query });
  const cardOnly = offers.filter((o) => o.cardOnly).length;
  const pick = (next: () => void) => {
    next();
    setShown(OFFERS_FIRST);
  };
  const cardLine = (o: WalletOffer) => {
    const first = byId.get(o.cardIds[0]);
    if (!first) return o.cardsAr;
    return o.cardIds.length === 1 ? `على «${nameWithBank(first)}»` : `على «${nameWithBank(first)}» و${o.cardIds.length === 2 ? "بطاقة ثانية" : `${o.cardIds.length - 1} من بطاقاتك`}`;
  };

  return (
    <section className="mw-offers" aria-labelledby="mw-offers-title" data-testid="wallet-offers">
      <h2 id="mw-offers-title">عروض على بطاقاتك</h2>
      {offers.length === 0 ? (
        <p className="mw-lead" data-testid="text-wallet-no-offers">
          ما قرأنا عروض {listAr(uncoveredBanksAr)} بعد. نضيف كل بنك بعد ما نقرأ صفحة عروضه ونتأكد من تاريخ كل عرض، وما نعرض عرض ما وثّقناه.
        </p>
      ) : (
        <>
          <p className="mw-lead">
            {sources.map((s) => `${offersAr(s.count)} من ${s.titleAr}، قرأناها يوم ${formatDate(s.checkedAt)} وتأكدنا من تاريخ كل عرض في صفحته`).join("؛ ")}. الشروط وطريقة الاستخدام في صفحة كل عرض عند البنك.
            {uncoveredBanksAr.length > 0 ? ` عروض ${listAr(uncoveredBanksAr)} ما قرأناها بعد.` : ""}
          </p>
          {cardOnly > 0 ? (
            <p className="mw-verdict is-warn" data-testid="text-wallet-card-only">
              انتبه: {offersAr(cardOnly)} من هذي مكتوب في شروطها إنها ما تسري لو دفعت بمحفظة الجوال. ادفع بالبطاقة نفسها، وهي معلّمة تحت.
            </p>
          ) : null}
          <div className="mw-offer-tools">
            <label className="mw-search">
              <Search size={18} aria-hidden />
              <input type="search" value={query} onChange={(e) => pick(() => setQuery(e.target.value))} placeholder="اسم المتجر أو الفندق" aria-label="ابحث باسم المتجر" data-testid="input-wallet-offer-search" />
            </label>
            <div className="mw-offer-chips" role="group" aria-label="نوع العرض">
              <button type="button" className={`mw-chip${category == null ? " is-on" : ""}`} aria-pressed={category == null} onClick={() => pick(() => setCategory(null))}>
                الكل
              </button>
              {categories.map((c) => (
                <button type="button" key={c} className={`mw-chip${category === c ? " is-on" : ""}`} aria-pressed={category === c} onClick={() => pick(() => setCategory(category === c ? null : c))} data-testid={`button-wallet-offers-${c}`}>
                  {OFFER_CATEGORY_AR[c]}
                </button>
              ))}
              {outside > 0 ? (
                <button type="button" className={`mw-chip${abroad ? " is-on" : ""}`} aria-pressed={abroad} onClick={() => pick(() => { setAbroad(!abroad); setCategory(null); })} data-testid="button-wallet-offers-abroad">
                  برا السعودية
                </button>
              ) : null}
            </div>
          </div>
          <p className="mw-basis">
            {offersAr(list.length)}
            {abroad ? " برا السعودية" : " داخل السعودية وأونلاين"}، مرتّبة من أعلى نسبة خصم داخل كل نوع.
          </p>
          <ul className="mw-offer-list">
            {list.slice(0, shown).map((o) => {
              const left = daysLeft(o.endsAt, today);
              return (
                <li key={o.id} className="mw-offer">
                  <div className="mw-offer-main">
                    <h3>{o.merchantAr}</h3>
                    <p className="mw-offer-title">{o.titleAr}</p>
                    <p className="mw-offer-meta">
                      <span>{cardLine(o)}</span>
                      {isAbroad(o) ? <span>في {o.countryAr}</span> : null}
                      <span className={left <= 30 ? "is-soon" : undefined}>{left <= 30 ? (left <= 0 ? "ينتهي اليوم" : `باقي ${left} يوم، ينتهي ${formatDate(o.endsAt)}`) : `ينتهي ${formatDate(o.endsAt)}`}</span>
                    </p>
                    {o.codeAr || o.needsCode || o.cardOnly || o.network ? (
                      <p className="mw-offer-notes">
                        {o.network ? <span>{o.cardsAr} فقط</span> : null}
                        {o.codeAr ? <span>الرمز: {o.codeAr}</span> : null}
                        {o.needsCode ? <span>يحتاج رمز خصم، تلقاه في صفحة العرض</span> : null}
                        {o.cardOnly ? <span>ادفع بالبطاقة نفسها، ما يسري بمحفظة الجوال</span> : null}
                      </p>
                    ) : null}
                  </div>
                  <a className="btn-outline mw-offer-go" href={o.url} target="_blank" rel="noopener noreferrer" onClick={() => trackEvent("my_wallet_offer_open", { offer: o.id })}>
                    افتح العرض عند البنك <ExternalLink size={15} aria-hidden />
                  </a>
                </li>
              );
            })}
          </ul>
          {list.length === 0 ? <p className="mw-lead">ما لقينا عرض بهذا الاسم على بطاقاتك.</p> : null}
          {list.length > shown ? (
            <button type="button" className="btn-outline mw-offer-more" onClick={() => setShown(shown + OFFERS_MORE)} data-testid="button-wallet-offers-more">
              شوف {offersAr(Math.min(OFFERS_MORE, list.length - shown))} زيادة
            </button>
          ) : null}
        </>
      )}
    </section>
  );
}

// ------------------------------------------------------------------ the page

export default function MyWalletPage() {
  usePageMeta({
    title: "محفظتي: كم ترجع لك بطاقاتك مع بعض؟",
    description: "أضف البطاقات الائتمانية اللي معك وشوف كم ترجع لك مع بعض بالسنة بعد رسومها، وأي بطاقة تدفع فيها على كل نوع صرف، ورأي ريّان فيها، والعروض اللي على بطاقاتك من البنك نفسه.",
  });
  const { data: all = [], isLoading: loadingCards } = useListCards({ limit: 250 });
  // Cards for companies are not a person's wallet.
  const cards = useMemo(() => all.filter((c) => !c.slug.endsWith("-business")), [all]);
  const byId = useMemo(() => new Map(cards.map((c) => [c.id, c])), [cards]);

  const [choice, setChoice] = useState<WalletChoice>(() => loadChoice());
  const [picking, setPicking] = useState(false);
  // The wallet Rayyan builds, shown on the phone in place of the visitor's own until he keeps it or goes back.
  const [preview, setPreview] = useState<{ ids: number[]; ownNet: number | null; spend: string } | null>(null);
  const [building, setBuilding] = useState(false);
  const addRef = useRef<HTMLButtonElement | null>(null);
  useEffect(() => saveChoice(choice), [choice]);
  const change = useCallback((next: Partial<WalletChoice>) => setChoice((c) => ({ ...c, ...next })), []);

  // «/my-wallet?add=12» from a card page: the card goes in, and the address is cleaned.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const add = Number(params.get("add"));
    if (!params.has("add")) return;
    if (Number.isSafeInteger(add) && add > 0) setChoice((c) => (c.ids.includes(add) || c.ids.length >= WALLET_MAX_CARDS ? c : { ...c, ids: [...c.ids, add] }));
    params.delete("add");
    const rest = params.toString();
    window.history.replaceState(null, "", `${window.location.pathname}${rest ? `?${rest}` : ""}`);
  }, []);

  // A stored card that left the catalogue is dropped once the catalogue is here.
  useEffect(() => {
    if (cards.length === 0) return;
    setChoice((c) => (c.ids.every((id) => byId.has(id)) ? c : { ...c, ids: c.ids.filter((id) => byId.has(id)) }));
  }, [cards.length, byId]);

  const total = effectiveTotal(choice);
  const spendKey = JSON.stringify([total, choice.amounts, choice.pref]);
  const ids = preview?.ids ?? choice.ids;
  const { state, reply } = useHoldings(ids, total, choice.amounts, choice.pref);
  // The server did not find a stored card: it leaves the wallet here too.
  const missing = reply?.missingIds.join(",") ?? "";
  useEffect(() => {
    if (!missing) return;
    const gone = new Set(missing.split(",").map(Number));
    setChoice((c) => (c.ids.some((id) => gone.has(id)) ? { ...c, ids: c.ids.filter((id) => !gone.has(id)) } : c));
  }, [missing]);
  const h = reply?.holdings ?? null;
  const byCard = useMemo(() => new Map((h?.cards ?? []).map((r) => [r.cardId, r])), [h]);
  // On the phone: the cards that carry spend first, in the server's order, then the ones at rest; a card just
  // added keeps its place at the end until its figure arrives.
  const held = useMemo(() => {
    const place = new Map((h?.cards ?? []).map((r, i) => [r.cardId, i]));
    return ids
      .map((id, i) => ({ card: byId.get(id), at: place.get(id) ?? 1000 + i }))
      .filter((x): x is { card: CreditCard; at: number } => x.card != null)
      .sort((a, b) => a.at - b.at)
      .map((x) => x.card);
    // `ids` is a new array each render; its content is what matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids.join(","), byId, h]);

  const toggle = useCallback((id: number) => {
    setChoice((c) => {
      if (c.ids.includes(id)) return { ...c, ids: c.ids.filter((x) => x !== id) };
      if (c.ids.length >= WALLET_MAX_CARDS) return c;
      trackEvent("my_wallet_add", { card: id });
      return { ...c, ids: [...c.ids, id] };
    });
  }, []);
  const remove = useCallback((id: number) => setChoice((c) => ({ ...c, ids: c.ids.filter((x) => x !== id) })), []);

  const toTop = () => document.querySelector(".mw-band")?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  /** «خلّ ريّان يهندسها»: his wallet for this spend goes on the phone. */
  const build = useCallback(
    async (known?: number[]) => {
      setBuilding(true);
      try {
        const built = known ?? (await fetchBuiltWallet(total, choice.amounts, choice.pref));
        if (built.length > 0) {
          // What his own wallet returns is kept only while the spend it was measured on stands.
          setPreview((p) => ({ ids: built, ownNet: p ? (p.spend === spendKey ? p.ownNet : null) : (reply?.holdings?.net ?? null), spend: spendKey }));
          trackEvent("my_wallet_build", { cards: built.length, total, pref: choice.pref, had: choice.ids.length });
        }
      } catch {
        // The phone keeps what it shows; the button can be pressed again.
      } finally {
        setBuilding(false);
      }
    },
    [total, choice.amounts, choice.pref, choice.ids.length, reply, spendKey],
  );
  // The built wallet belongs to the spend it was built for: a new spend builds it again.
  useEffect(() => {
    if (preview && preview.spend !== spendKey) void build();
  }, [preview, spendKey, build]);

  // The results follow the server's order (the card that carries most first) and wait for the catalogue.
  const rows = (h?.cards ?? []).map((r) => ({ r, card: byId.get(r.cardId) })).filter((x): x is { r: HeldResult; card: CreditCard } => x.card != null);
  const used = rows.filter(({ r }) => r.monthlySpend > 0);
  const idle = rows.filter(({ r }) => r.monthlySpend === 0);
  const addition = !preview && reply?.addition ? { ...reply.addition, card: byId.get(reply.addition.cardId) } : null;
  const bestCards = (reply?.best?.cardIds ?? []).map((id) => byId.get(id)).filter((c): c is CreditCard => c != null);
  const opinion = useOpinion(preview ? [] : ids, total, choice.amounts, choice.pref, preview ? null : (reply?.opinionAr ?? null));
  const offers = useOffers(held.length > 0 ? ids : []);
  const lounges = held.filter((c) => c.loungeAccess);
  const named = (id: number) => {
    const c = byId.get(id);
    return c ? `«${nameWithBank(c)}»` : "";
  };
  const abroad = abroadFact(held);
  const mine = preview ? "هذي المحفظة" : "محفظتك";
  const prefKind = h && choice.pref !== "best" ? (h.byKind.find((k) => k.kind === choice.pref) ?? null) : null;
  // Beside the phone: the best rate in the wallet, the offers on its cards, and what Rayyan's wallet would add.
  const chips: StageChip[] = [];
  if (h) {
    const top = [...h.guide].filter((g) => g.ratePct != null && g.ratePct > 0).sort((a, b) => b.ratePct! - a.ratePct!)[0];
    if (top) chips.push({ label: top.categoryAr, value: formatPercent(top.ratePct!) });
    if (offers && offers.offers.length > 0) chips.push({ label: "عروض على بطاقاتك", value: num(offers.offers.length) });
    if (!preview && reply?.best && choice.pref === "best") chips.push({ label: "مع محفظة ريّان", value: `+${num(reply.best.net - h.net)} ريال` });
    else if (h.idleFees > 0) chips.push({ label: "رسوم على الفاضي", value: sar(h.idleFees) });
  }

  return (
    <>
      <section className="rp-shell-band mw-band">
        <div className="rp-container mw-band-inner">
          <div className="mw-intro">
            <Breadcrumbs crumbs={[{ label: "محفظتي" }]} tone="onDark" />
            <h1>خلنا نهندس لك محفظتك</h1>
            <p className="rp-shell-dek">أضف البطاقات اللي معك في جوالك، ونحسب لك كم ترجع لك مع بعض بالسنة، وأي وحدة تدفع فيها على كل نوع صرف، ووش العروض اللي عليها.</p>
            <SpendBox choice={choice} onChange={change} />
            <p className="mw-private">بطاقاتك تنحفظ في متصفحك فقط. ما نطلب رقم بطاقة ولا تسجيل.</p>
          </div>
          <WalletStage fan={held} chips={chips}>
            <WalletPhone
              held={held}
              byCard={byCard}
              state={building ? "loading" : state}
              reply={reply}
              loadingCards={loadingCards}
              titleAr={preview ? "محفظة ريّان" : "محفظتي"}
              tagAr={preview ? "مقترحة" : undefined}
              pref={choice.pref}
              onAdd={preview ? undefined : () => setPicking(true)}
              onRemove={preview ? undefined : remove}
              addRef={addRef}
              footer={
                !preview && choice.ids.length === 0 ? (
                  <button type="button" className="mw-link mw-example" onClick={() => void build()} disabled={building || loadingCards} data-testid="button-wallet-build">
                    ما عندك بطاقة الحين؟ خلّ ريّان يهندس لك محفظة {choice.pref === "best" ? "على صرفك" : KIND_AR[choice.pref]}
                  </button>
                ) : null
              }
            />
          </WalletStage>
        </div>
      </section>

      {h && reply && rows.length > 0 ? (
        <div className={`rp-container mw-results${state === "loading" ? " is-busy" : ""}`} data-testid="wallet-results">
          {preview ? (
            <section className="mw-ry" aria-labelledby="mw-preview-title" data-testid="wallet-preview">
              <div className="mw-ry-head">
                <RayyanFace size={44} />
                <h2 id="mw-preview-title">محفظة ريّان{choice.pref === "best" ? " لصرفك" : `: ${KIND_AR[choice.pref]}`}</h2>
              </div>
              <p className="mw-ry-text" data-testid="text-wallet-built">
                هذي المحفظة اللي أهندسها لك على صرف {sar(reply.spend.monthlyTotal)} بالشهر:{" "}
                {prefKind ? `تجمع لك ${kindLineAr(prefKind)} بالسنة، وصافيها بعد الرسوم ${h.net < 0 ? `ناقص ${sar(-h.net)}` : sar(h.net)}` : `ترجع ${sar(h.net)} بالسنة بعد الرسوم`}
                {preview.ownNet == null ? "" : preview.ownNet < 0 ? `، ومحفظتك الحالية تكلّفك ${sar(-preview.ownNet)}` : `، ومحفظتك الحالية ترجع ${sar(preview.ownNet)}`}.
              </p>
              <p className="mw-basis">{builtBasis(choice.pref)} هذي مو بطاقاتك: هي اقتراح، والتقديم عليها عند البنك.</p>
              <p className="mw-next-actions">
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => {
                    change({ ids: preview.ids });
                    setPreview(null);
                  }}
                  data-testid="button-wallet-keep-built"
                >
                  {choice.ids.length > 0 ? "اعتمدها مكان محفظتي" : "اعتمدها محفظتي"}
                </button>
                <button type="button" className="btn-outline" onClick={() => setPreview(null)} data-testid="button-wallet-back">
                  {choice.ids.length > 0 ? "رجّع محفظتي" : "ابدأ من الصفر"}
                </button>
              </p>
            </section>
          ) : opinion ? (
            <RayyanBox
              opinion={opinion}
              best={reply.best}
              bestCards={bestCards}
              pref={choice.pref}
              onShowBest={() => {
                void build(reply.best?.cardIds);
                toTop();
              }}
            />
          ) : null}

          <section className="mw-sum" aria-labelledby="mw-sum-title">
            <h2 id="mw-sum-title">{h.net < 0 ? `${mine} تكلّفك ${sar(-h.net)} بالسنة` : `${mine} ترجع لك ${sar(h.net)} بالسنة`}</h2>
            <dl className="mw-eq">
              <div>
                <dt>مكافآت السنة</dt>
                <dd>{sar(h.rewards)}</dd>
              </div>
              <div>
                <dt>الرسوم السنوية</dt>
                <dd>{h.fees === 0 ? "0 ريال" : `ناقص ${sar(h.fees)}`}</dd>
              </div>
              {h.fxCost > 0 ? (
                <div>
                  <dt>رسوم العملة برا</dt>
                  <dd>ناقص {sar(h.fxCost)}</dd>
                </div>
              ) : null}
              <div className="is-net">
                <dt>الصافي</dt>
                <dd>{h.net < 0 ? `ناقص ${sar(-h.net)}` : sar(h.net)}</dd>
              </div>
            </dl>
            {h.byKind.length > 0 ? (
              <dl className="mw-kinds" data-testid="wallet-kinds">
                {h.byKind.map((k) => (
                  <div key={k.kind} className={`is-${k.kind}`}>
                    <dt>{k.kind === "cash" ? "كاش باك بالسنة" : k.kind === "miles" ? "أميال بالسنة" : "نقاط بالسنة"}</dt>
                    <dd>{kindLineAr(k)}</dd>
                  </div>
                ))}
              </dl>
            ) : null}
            <p className="mw-basis">{basisAr(reply, h)}</p>
          </section>

          <section className={preview ? "mw-wide" : undefined} aria-labelledby="mw-pay-title">
            <h2 id="mw-pay-title">ادفع بأي بطاقة؟</h2>
            <p className="mw-lead">كل نوع صرف على البطاقة اللي ترجع لك عليه أكثر من بين هذي البطاقات. النسبة جنب النوع هي اللي يرجع لك من كل 100 ريال.</p>
            <ul className="mw-cards">
              {used.map(({ r, card }) => (
                <CardRow key={r.cardId} r={r} card={card} lines={h.guide.filter((g) => g.cardId === r.cardId)} alone={rows.length === 1} onRemove={preview ? undefined : remove} />
              ))}
            </ul>
            {idle.length > 0 ? (
              <div className="mw-idle" data-testid="wallet-idle">
                <h3 className="mw-idle-title">{idle.length === 1 ? "بطاقة ما تحتاج تدفع فيها" : `${cardsAr(idle.length)} ما تحتاج تدفع فيها`}</h3>
                <p className="mw-lead">
                  بطاقاتك الثانية ترجع أكثر على كل أنواع صرفك.
                  {h.idleFees > 0 ? ` رسومها ${idle.length === 1 ? "" : "مع بعض "}${sar(h.idleFees)} بالسنة${idle.some(({ r }) => !r.feeKnown) ? "، غير اللي رسومها غير منشورة" : ""}.` : ""}
                  {idle.some(({ card }) => hasPerks(card)) ? " هذا على المكافآت فقط: الصالات والتأمين ما تنحسب بالريال، وتلقاها تحت في مزايا بطاقاتك." : ""}
                </p>
                <ul className="mw-cards is-idle">
                  {idle.map(({ r, card }) => (
                    <CardRow key={r.cardId} r={r} card={card} lines={[]} alone={rows.length === 1} onRemove={preview ? undefined : remove} />
                  ))}
                </ul>
              </div>
            ) : null}
          </section>

          {preview ? null : (
            <section className="mw-next" aria-labelledby="mw-next-title">
              <div className="mw-next-stick">
                <h2 id="mw-next-title">بطاقة تزيد محفظتك</h2>
                {addition?.card ? (
                  <div className="mw-next-box" data-testid="wallet-addition">
                    <div className="mw-card-art">
                      <CardArt card={addition.card} />
                    </div>
                    <div className="mw-card-body">
                      <h3>{addition.card.nameAr}</h3>
                      <p className="mw-card-bank">{addition.card.bank.nameAr}</p>
                      <p className="mw-card-line">
                        لو أضفتها ترجع محفظتك <b>{sar(addition.gain)} أكثر بالسنة</b> بعد رسومها، وتدفع فيها على {listAr(addition.categoriesAr)}.
                      </p>
                      <p className="mw-basis">اخترناها لأنها أكثر بطاقة عندنا تزيد صافي محفظتك في سنة عادية، بعد رسومها السنوية ومن غير عرضها الترحيبي.</p>
                      <p className="mw-next-actions">
                        <button type="button" className="btn-primary" disabled={held.length >= WALLET_MAX_CARDS} onClick={() => toggle(addition.cardId)} data-testid="button-wallet-try-addition">
                          جرّبها في محفظتي
                        </button>
                        <Link href={`/cards/${addition.card.slug}`} className="btn-outline">
                          صفحة البطاقة
                        </Link>
                      </p>
                    </div>
                  </div>
                ) : (
                  <p className="mw-lead">ما لقينا بطاقة تزيد صافي محفظتك أكثر من 100 ريال بالسنة على هذا الصرف، بعد رسومها ومن غير عرضها الترحيبي.</p>
                )}
              </div>
            </section>
          )}

          {offers ? <Offers reply={offers} byId={byId} /> : null}

          <section className="mw-perks" aria-labelledby="mw-perks-title">
            <h2 id="mw-perks-title">{preview ? "مزايا هذي البطاقات" : "مزايا بطاقاتك"}</h2>
            <p className="mw-lead">كما ينشرها كل بنك في صفحة البطاقة. تأكد من الشروط عند البنك قبل ما تعتمد عليها.</p>
            <dl className="mw-facts">
              <div>
                <dt>صالات المطارات</dt>
                <dd>
                  {lounges.length === 0
                    ? "ما فيها بطاقة مسجّل لها دخول صالات."
                    : lounges.map((c) => (
                        <span key={c.id}>
                          {nameWithBank(c)}: {loungeAr(c)}
                        </span>
                      ))}
                </dd>
              </div>
              <div>
                <dt>الدفع برا السعودية</dt>
                <dd>
                  {abroad == null ? (
                    "رسوم العملة الأجنبية غير منشورة لهذي البطاقات."
                  ) : held.length === 1 ? (
                    <span>{abroad.lowest === 0 ? "بدون رسوم عملة برا." : `تأخذ ${formatPercent(abroad.lowest)} رسوم عملة برا.`}</span>
                  ) : abroad.allSame ? (
                    <span>كل البطاقات اللي نعرف رسومها تأخذ {formatPercent(abroad.lowest)} رسوم عملة برا.</span>
                  ) : (
                    <span>
                      {abroad.lowest === 0 ? "بدون رسوم عملة" : `أقل رسوم عملة فيها ${formatPercent(abroad.lowest)}`}: {listAr(abroad.cardIds.map(named))}.
                    </span>
                  )}
                  {abroad && abroad.unknownIds.length > 0 ? <span>غير منشورة لـ{listAr(abroad.unknownIds.map(named))}.</span> : null}
                </dd>
              </div>
            </dl>
            <div className="mw-perk-list">
              {held.map((c) => {
                const groups: [string, string[]][] = [
                  ["السفر", c.travelBenefitsAr],
                  ["التأمين والحماية", c.insuranceBenefitsAr],
                  ["مزايا ثانية", c.benefitsAr],
                ];
                const count = groups.reduce((t, [, list]) => t + list.length, 0);
                return (
                  <details key={c.id} className="mw-perk">
                    <summary>
                      <b>{nameWithBank(c)}</b>
                      <span>{count === 0 ? "ما عندنا مزايا مسجّلة لها" : count === 1 ? "ميزة واحدة" : count === 2 ? "ميزتين" : count <= 10 ? `${count} مزايا` : `${count} ميزة`}</span>
                    </summary>
                    {groups.map(([title, list]) =>
                      list.length > 0 ? (
                        <div key={title}>
                          <h4>{title}</h4>
                          <ul>
                            {list.map((t) => (
                              <li key={t}>{t}</li>
                            ))}
                          </ul>
                        </div>
                      ) : null,
                    )}
                    <p className="mw-perk-source">
                      {c.sourceUrl ? (
                        <a href={c.sourceUrl} target="_blank" rel="noopener noreferrer">
                          المصدر: موقع البنك
                        </a>
                      ) : null}
                      <span>آخر تحديث عندنا: {formatDate(c.updatedAt)}</span>
                    </p>
                  </details>
                );
              })}
            </div>
          </section>

          <p className="mw-disclaimer">{reply.disclaimerAr}</p>
        </div>
      ) : null}

      <CardPicker open={picking} onOpenChange={setPicking} openerRef={addRef} cards={cards} ids={choice.ids} onToggle={toggle} />
    </>
  );
}
