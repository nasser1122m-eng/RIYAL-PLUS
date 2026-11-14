import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { Link } from "wouter";
import { ArrowLeft, Check, Plus, Search, X } from "lucide-react";
import { useListCards, type CreditCard } from "@workspace/api-client-react";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { CardRender } from "@/components/rp/primitives";
import { Breadcrumbs } from "@/components/rp/shell";
import { usePageMeta } from "@/lib/page-meta";
import { trackEvent } from "@/lib/analytics";
import { formatDate, formatPercent } from "@/lib/format";
import {
  WALLET_CATS,
  WALLET_MAX_CARDS,
  WALLET_MAX_TOTAL,
  WALLET_MIN_TOTAL,
  abroadFact,
  basisAr,
  cardsAr,
  effectiveTotal,
  feeAr,
  hasPerks,
  listAr,
  loadChoice,
  loungeAr,
  nameWithBank,
  num,
  rewardAr,
  sar,
  saveChoice,
  tileAr,
  verdictAr,
  type CatKey,
  type HeldLine,
  type HeldResult,
  type HoldingsReply,
  type WalletChoice,
} from "@/lib/my-wallet";
import "@/components/rp/my-wallet.css";

/**
 * «محفظتي» (owner, 14 Nov 2026): the visitor adds every card he already holds, sees them together on a phone
 * screen, and reads what they return in a year after their fees, which card to pay with for each kind of
 * spending, the benefits they carry, and the one card that would add the most. The figures come from the
 * server (/api/advisor/holdings); the choice lives in this browser only, and no card number is ever asked.
 *
 * The phone is our own drawing. It is not a picture of any company's wallet app and carries no brand of one.
 */

const TOTAL_CHIPS = [3000, 5000, 8000, 12000, 20000];
/** Three real cards that show every kind of verdict; offered only while the wallet is empty. */
const EXAMPLE_SLUGS = ["sab-cashback-visa", "alrajhi-alfursan-platinum", "snb-cashback-premium"];

type State = "idle" | "loading" | "done" | "error";

/** One valuation at a time; a newer wallet replaces an older request still on its way. */
function useHoldings(ids: number[], total: number, amounts: WalletChoice["amounts"]) {
  const [state, setState] = useState<State>("idle");
  const [reply, setReply] = useState<HoldingsReply | null>(null);
  const turn = useRef(0);
  const key = JSON.stringify([ids, total, amounts]);
  useEffect(() => {
    const mine = ++turn.current;
    if (ids.length === 0) {
      setState("idle");
      setReply(null);
      return;
    }
    setState("loading");
    // A short wait so typing an amount does not send a request per digit.
    const timer = window.setTimeout(() => {
      fetch("/api/advisor/holdings", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ cardIds: ids, monthlyTotal: total, amounts }),
      })
        .then((r) => (r.ok ? (r.json() as Promise<HoldingsReply>) : Promise.reject(new Error(String(r.status)))))
        .then((data) => {
          if (mine !== turn.current) return;
          setReply(data);
          setState("done");
          trackEvent("my_wallet_valued", { cards: ids.length, total, detailed: Object.keys(amounts).length > 0 });
        })
        .catch(() => {
          if (mine !== turn.current) return;
          setState("error");
        });
    }, 250);
    return () => window.clearTimeout(timer);
    // `key` stands for ids, total and amounts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return { state, reply };
}

const fold = (t: string) =>
  t
    .toLowerCase()
    .replace(/[ً-ْـ]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .trim();

function Art({ card, className }: { card: CreditCard; className?: string }) {
  return (
    <CardRender
      color={card.cardArtColor}
      bankName={card.bank.nameAr}
      bank={card.bank}
      cardName={card.nameAr}
      imageUrl={card.imageUrl}
      network={card.network}
      tier={card.tier}
      size="sm"
      className={className}
    />
  );
}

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
                    <Art card={c} />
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
    </div>
  );
}

// ------------------------------------------------------------------ the phone

function Phone({
  held,
  byCard,
  state,
  reply,
  loadingCards,
  onAdd,
  onRemove,
  onExample,
  addRef,
}: {
  held: CreditCard[];
  byCard: Map<number, HeldResult>;
  state: State;
  reply: HoldingsReply | null;
  loadingCards: boolean;
  onAdd: () => void;
  onRemove: (id: number) => void;
  onExample: (() => void) | null;
  addRef: RefObject<HTMLButtonElement | null>;
}) {
  const h = reply?.holdings ?? null;
  const empty = held.length === 0;
  return (
    <div className="mw-phone" data-testid="wallet-phone">
      <div className="mw-screen" aria-busy={state === "loading"}>
        <div className="mw-screen-head">
          <b>محفظتي</b>
          {empty ? null : <span>{cardsAr(held.length)}</span>}
        </div>
        <div className={`mw-total${h && h.net < 0 ? " is-minus" : ""}${state === "loading" ? " is-busy" : ""}`} aria-live="polite">
          {empty ? (
            <>
              <span className="mw-total-label">محفظتك فاضية</span>
              <span className="mw-total-sub">{loadingCards ? "نجهّز قائمة البطاقات." : "أضف البطاقات اللي معك، ونحسب لك كم ترجع بالسنة."}</span>
            </>
          ) : h ? (
            <>
              <span className="mw-total-label">{h.net < 0 ? "تكلّفك بالسنة" : "ترجع لك بالسنة بعد الرسوم"}</span>
              <span className="mw-total-figure" data-testid="text-wallet-net">
                {num(Math.abs(h.net))} <small>ريال</small>
              </span>
              <span className="mw-total-sub">
                {h.net < 0 ? `رسومها ${sar(h.fees + h.fxCost)} ومكافآتها ${sar(h.rewards)}` : `${sar(h.rewards)} مكافآت، ناقص ${sar(h.fees + h.fxCost)} رسوم`}
              </span>
            </>
          ) : (
            <>
              <span className="mw-total-label">{state === "error" ? "ما قدرنا نحسب الحين" : "نحسب محفظتك"}</span>
              <span className="mw-total-sub">{state === "error" ? "تأكد من الاتصال وجرّب مرة ثانية." : "لحظة."}</span>
            </>
          )}
        </div>
        <ul className="mw-tiles">
          {held.map((card) => {
            const r = byCard.get(card.id);
            return (
              <li key={card.id} className={`mw-tile${r && r.monthlySpend === 0 ? " is-idle" : ""}`}>
                <a href={`#mw-card-${card.id}`} className="mw-tile-art" aria-label={`${card.nameAr}: التفاصيل`}>
                  <Art card={card} />
                </a>
                <span className="mw-tile-figure">{r ? tileAr(r) : " "}</span>
                <button type="button" className="mw-tile-x" onClick={() => onRemove(card.id)} aria-label={`شيل ${card.nameAr} من محفظتي`}>
                  <X size={14} aria-hidden />
                </button>
              </li>
            );
          })}
          {held.length < WALLET_MAX_CARDS ? (
            <li className="mw-tile">
              <button type="button" ref={addRef} className="mw-tile-add" onClick={onAdd} disabled={loadingCards} data-testid="button-wallet-add">
                <Plus size={20} aria-hidden />
                <span>أضف بطاقة</span>
              </button>
            </li>
          ) : null}
        </ul>
        {empty && onExample ? (
          <button type="button" className="mw-link mw-example" onClick={onExample} data-testid="button-wallet-example">
            ما عندك بطاقة الحين؟ جرّب بمثال من ثلاث بطاقات
          </button>
        ) : null}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ one card in the results

function CardRow({ r, card, lines, alone, onRemove }: { r: HeldResult; card: CreditCard; lines: HeldLine[]; alone: boolean; onRemove: (id: number) => void }) {
  const verdict = verdictAr(r, alone, hasPerks(card));
  const reward = rewardAr(r);
  return (
    <li id={`mw-card-${r.cardId}`} className={`mw-card${r.monthlySpend === 0 ? " is-idle" : ""}`} data-testid={`wallet-card-${card.slug}`}>
      <div className="mw-card-art">
        <Art card={card} />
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
          <button type="button" onClick={() => onRemove(card.id)}>
            شيلها من محفظتي
          </button>
        </p>
      </div>
    </li>
  );
}

// ------------------------------------------------------------------ the page

export default function MyWalletPage() {
  usePageMeta({
    title: "محفظتي: كم ترجع لك بطاقاتك مع بعض؟",
    description: "أضف البطاقات الائتمانية اللي معك وشوف كم ترجع لك مع بعض بالسنة بعد رسومها، وأي بطاقة تدفع فيها على كل نوع صرف، ومزاياها كلها في مكان واحد.",
  });
  const { data: all = [], isLoading: loadingCards } = useListCards({ limit: 250 });
  // Cards for companies are not a person's wallet.
  const cards = useMemo(() => all.filter((c) => !c.slug.endsWith("-business")), [all]);
  const byId = useMemo(() => new Map(cards.map((c) => [c.id, c])), [cards]);

  const [choice, setChoice] = useState<WalletChoice>(() => loadChoice());
  const [picking, setPicking] = useState(false);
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
  const { state, reply } = useHoldings(choice.ids, total, choice.amounts);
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
    return choice.ids
      .map((id, i) => ({ card: byId.get(id), at: place.get(id) ?? 1000 + i }))
      .filter((x): x is { card: CreditCard; at: number } => x.card != null)
      .sort((a, b) => a.at - b.at)
      .map((x) => x.card);
  }, [choice.ids, byId, h]);

  const toggle = useCallback((id: number) => {
    setChoice((c) => {
      if (c.ids.includes(id)) return { ...c, ids: c.ids.filter((x) => x !== id) };
      if (c.ids.length >= WALLET_MAX_CARDS) return c;
      trackEvent("my_wallet_add", { card: id });
      return { ...c, ids: [...c.ids, id] };
    });
  }, []);
  const remove = useCallback((id: number) => setChoice((c) => ({ ...c, ids: c.ids.filter((x) => x !== id) })), []);
  const example = useMemo(() => {
    const ids = EXAMPLE_SLUGS.map((slug) => cards.find((c) => c.slug === slug)?.id).filter((id): id is number => id != null);
    return ids.length === EXAMPLE_SLUGS.length ? ids : null;
  }, [cards]);

  // The results follow the server's order (the card that carries most first) and wait for the catalogue.
  const rows = (h?.cards ?? []).map((r) => ({ r, card: byId.get(r.cardId) })).filter((x): x is { r: HeldResult; card: CreditCard } => x.card != null);
  const used = rows.filter(({ r }) => r.monthlySpend > 0);
  const idle = rows.filter(({ r }) => r.monthlySpend === 0);
  const addition = reply?.addition ? { ...reply.addition, card: byId.get(reply.addition.cardId) } : null;
  const lounges = held.filter((c) => c.loungeAccess);
  const named = (id: number) => {
    const c = byId.get(id);
    return c ? `«${nameWithBank(c)}»` : "";
  };
  const abroad = abroadFact(held);

  return (
    <>
      <section className="rp-shell-band mw-band">
        <div className="rp-container mw-band-inner">
          <div className="mw-intro">
            <Breadcrumbs crumbs={[{ label: "محفظتي" }]} tone="onDark" />
            <h1>محفظتي</h1>
            <p className="rp-shell-dek">أضف البطاقات اللي معك في جوالك، ونحسب لك كم ترجع لك مع بعض بالسنة، وأي وحدة تدفع فيها على كل نوع صرف.</p>
            <SpendBox choice={choice} onChange={change} />
            <p className="mw-private">بطاقاتك تنحفظ في متصفحك فقط. ما نطلب رقم بطاقة ولا تسجيل.</p>
          </div>
          <Phone
            held={held}
            byCard={byCard}
            state={state}
            reply={reply}
            loadingCards={loadingCards}
            onAdd={() => setPicking(true)}
            onRemove={remove}
            onExample={example ? () => change({ ids: example }) : null}
            addRef={addRef}
          />
        </div>
      </section>

      {h && reply && rows.length > 0 ? (
        <div className={`rp-container mw-results${state === "loading" ? " is-busy" : ""}`} data-testid="wallet-results">
          <section className="mw-sum" aria-labelledby="mw-sum-title">
            <h2 id="mw-sum-title">{h.net < 0 ? `محفظتك تكلّفك ${sar(-h.net)} بالسنة` : `محفظتك ترجع لك ${sar(h.net)} بالسنة`}</h2>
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
            <p className="mw-basis">{basisAr(reply, h)}</p>
          </section>

          <section aria-labelledby="mw-pay-title">
            <h2 id="mw-pay-title">ادفع بأي بطاقة؟</h2>
            <p className="mw-lead">كل نوع صرف على البطاقة اللي ترجع لك عليه أكثر من بين بطاقاتك. النسبة جنب النوع هي اللي يرجع لك من كل 100 ريال.</p>
            <ul className="mw-cards">
              {used.map(({ r, card }) => (
                <CardRow key={r.cardId} r={r} card={card} lines={h.guide.filter((g) => g.cardId === r.cardId)} alone={rows.length === 1} onRemove={remove} />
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
                    <CardRow key={r.cardId} r={r} card={card} lines={[]} alone={rows.length === 1} onRemove={remove} />
                  ))}
                </ul>
              </div>
            ) : null}
          </section>

          <section className="mw-next" aria-labelledby="mw-next-title">
            <div className="mw-next-stick">
            <h2 id="mw-next-title">بطاقة تزيد محفظتك</h2>
            {addition?.card ? (
              <div className="mw-next-box" data-testid="wallet-addition">
                <div className="mw-card-art">
                  <Art card={addition.card} />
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

          <section className="mw-perks" aria-labelledby="mw-perks-title">
            <h2 id="mw-perks-title">مزايا بطاقاتك</h2>
            <p className="mw-lead">كما ينشرها كل بنك في صفحة البطاقة. تأكد من الشروط عند البنك قبل ما تعتمد عليها.</p>
            <dl className="mw-facts">
              <div>
                <dt>صالات المطارات</dt>
                <dd>
                  {lounges.length === 0
                    ? "ما في محفظتك بطاقة مسجّل لها دخول صالات."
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
                    "رسوم العملة الأجنبية غير منشورة لبطاقاتك."
                  ) : held.length === 1 ? (
                    <span>{abroad.lowest === 0 ? "بطاقتك بدون رسوم عملة برا." : `بطاقتك تأخذ ${formatPercent(abroad.lowest)} رسوم عملة برا.`}</span>
                  ) : abroad.allSame ? (
                    <span>كل بطاقاتك اللي نعرف رسومها تأخذ {formatPercent(abroad.lowest)} رسوم عملة برا.</span>
                  ) : (
                    <span>
                      {abroad.lowest === 0 ? "بدون رسوم عملة" : `أقل رسوم عملة في محفظتك ${formatPercent(abroad.lowest)}`}: {listAr(abroad.cardIds.map(named))}.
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
          <p className="mw-more">
            تبي بطاقة جديدة من الأساس؟{" "}
            <Link href="/rayyan">
              اسأل ريّان <ArrowLeft size={14} aria-hidden />
            </Link>
          </p>
        </div>
      ) : null}

      <CardPicker open={picking} onOpenChange={setPicking} openerRef={addRef} cards={cards} ids={choice.ids} onToggle={toggle} />
    </>
  );
}
