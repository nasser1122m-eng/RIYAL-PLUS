import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Link } from "wouter";
import { ArrowLeft, ChevronDown } from "lucide-react";
import { getListCardsQueryKey, useListCards, type Bank, type CreditCard, type ListCardsParams, type Offer } from "@workspace/api-client-react";
import { formatCountAr } from "@/lib/format";
import { trackEvent } from "@/lib/analytics";
import { CARD_NETWORK_LABELS } from "@/lib/labels";
import { countOffersForCard, type MyBankAnswer } from "@/lib/my-bank";
import { CardRender } from "./primitives";
import "./bank-picker.css";

/** The banks most visitors hold, in the order they are shown; everything else waits behind «بنوك ثانية». */
const PRIMARY_BANKS = ["alrajhi", "snb", "riyad", "sab", "alinma", "albilad", "anb", "stcbank"];
const PRIMARY_RANK = new Map(PRIMARY_BANKS.map((slug, i) => [slug, i]));
const TOP_CARDS_PARAMS: ListCardsParams = { limit: 250 };

/** «عرض واحد» / «عرضين» / «7 عروض» / «11 عرضاً». */
export const offersCountAr = (n: number) => formatCountAr(n, ["عرض واحد", "عرضين", "عروض", "عرضاً"]);
/** «7 عروض على بطاقات الراجحي الحين» — or the honest zero. */
const mineLine = (n: number, what: string) => (n === 0 ? `ما فيه عروض على ${what} الحين` : `${offersCountAr(n)} على ${what} الحين`);

const shortName = (bank: Bank) => bank.shortNameAr || bank.nameAr;

export function BankPicker({
  banks,
  answer,
  onAnswer,
  offers,
  mineCount,
  savedCards,
  scope,
}: {
  banks: Bank[] | undefined;
  answer: MyBankAnswer | null;
  onAnswer: (next: MyBankAnswer | null) => void;
  /** The offers loaded on the page right now; every count on the strip and in the top-3 block comes from these. */
  offers: Offer[];
  /** How many of `offers` are «على بطاقتك» under the current answer (or the account's saved cards). */
  mineCount: number;
  /** Cards saved in the account: 0 for visitors and accounts without cards, null while that request is still loading. */
  savedCards: number | null;
  /** «عروض هذا الشهر» or «عروض سفر هذا الشهر» — names the scope the counts were taken from. */
  scope: string;
}) {
  const titleId = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState<Bank | null>(null);
  const [more, setMore] = useState(false);

  const live = useMemo(() => (banks ?? []).filter((b) => !b.archivedAt), [banks]);
  const primary = useMemo(
    () => live.filter((b) => PRIMARY_RANK.has(b.slug)).sort((a, b) => (PRIMARY_RANK.get(a.slug) ?? 99) - (PRIMARY_RANK.get(b.slug) ?? 99)),
    [live],
  );
  const others = useMemo(() => live.filter((b) => !PRIMARY_RANK.has(b.slug)).sort((a, b) => a.nameAr.localeCompare(b.nameAr, "ar")), [live]);

  // The answered bank: undefined while the banks are still loading, null when the saved id no longer exists.
  const answeredBank: Bank | null | undefined = answer && answer.none !== true ? (banks ? live.find((b) => b.id === answer.bankId) ?? null : undefined) : null;
  const cardId = answer && answer.none !== true ? answer.cardId ?? null : null;

  // One cards query serves the second question (pending bank) and the strip (the named card's name).
  const cardsBankId = pending?.id ?? (cardId != null && answeredBank ? answeredBank.id : null);
  const cardsParams: ListCardsParams = { bankId: cardsBankId ?? undefined, limit: 250 };
  const cards = useListCards(cardsParams, { query: { enabled: cardsBankId != null, queryKey: getListCardsQueryKey(cardsParams), staleTime: 5 * 60 * 1000 } });
  const namedCard = cardId != null ? cards.data?.find((c) => c.id === cardId) ?? null : null;

  useEffect(() => {
    if (open) headingRef.current?.focus();
  }, [open, pending]);

  const start = () => {
    trackEvent("my_bank_opened", { answered: !!answer });
    setMore(false);
    setPending(null);
    setOpen(true);
  };
  const finish = (next: MyBankAnswer) => {
    onAnswer(next);
    trackEvent("my_bank_answered", { bank: next.none === true ? "none" : next.bankSlug ?? "", has_card: next.none !== true && next.cardId != null });
    setPending(null);
    setOpen(false);
  };
  const pickBank = (bank: Bank) => setPending(bank);
  const pickCard = (bank: Bank, card: CreditCard | null) =>
    finish(card ? { bankId: bank.id, bankSlug: bank.slug, cardId: card.id, at: new Date().toISOString() } : { bankId: bank.id, bankSlug: bank.slug, at: new Date().toISOString() });
  const pickNone = () => finish({ none: true, at: new Date().toISOString() });

  /* ---- the question, open ---- */
  if (open) {
    return (
      <section className="bp" aria-labelledby={titleId} data-testid="my-bank-question">
        {pending ? (
          <>
            <div className="bp-head">
              <button type="button" className="bp-back" onClick={() => setPending(null)} aria-label="رجوع إلى البنوك">→</button>
              <h2 id={titleId} ref={headingRef} tabIndex={-1}>أي بطاقة من {shortName(pending)}؟</h2>
            </div>
            <p className="bp-dek">اختر بطاقتك بالاسم، أو خلّها على كل بطاقات البنك.</p>
            <ul className="bp-cards">
              <li>
                <button type="button" className="bp-card bp-card--any" onClick={() => pickCard(pending, null)} data-testid="button-card-any">
                  <b>ما أدري / كل بطاقات البنك</b>
                  <span>نرتّب لك كل عروض {shortName(pending)}</span>
                </button>
              </li>
              {cards.isLoading && [1, 2, 3].map((i) => <li key={i} className="bp-card-skeleton" aria-hidden />)}
              {cards.data?.map((card) => (
                <li key={card.id}>
                  <button type="button" className="bp-card" onClick={() => pickCard(pending, card)} data-testid={`button-card-${card.id}`}>
                    <b>{card.nameAr}</b>
                    {card.network && <span dir="auto">{CARD_NETWORK_LABELS[card.network]}</span>}
                  </button>
                </li>
              ))}
              {cards.data && cards.data.length === 0 && <li className="bp-fine">ما عندنا بطاقات {shortName(pending)} بالاسم بعد؛ نرتّب على كل بطاقات البنك.</li>}
              {cards.error && <li className="bp-fine">تعذر تحميل بطاقات {shortName(pending)}؛ اختر «كل بطاقات البنك».</li>}
            </ul>
          </>
        ) : (
          <>
            <div className="bp-head">
              <h2 id={titleId} ref={headingRef} tabIndex={-1}>وش بطاقتك؟</h2>
              {answer && <button type="button" className="bp-link" onClick={() => setOpen(false)}>إلغاء</button>}
            </div>
            <p className="bp-dek">اختر البنك — وبعدها إذا تبي، البطاقة نفسها.</p>
            {!banks ? (
              <div className="bp-banks" aria-hidden>{[1, 2, 3, 4, 5, 6].map((i) => <span key={i} className="bp-bank bp-bank--skeleton" />)}</div>
            ) : (
              <div className="bp-banks">
                {primary.map((bank) => <BankButton key={bank.id} bank={bank} onPick={pickBank} />)}
                {more && others.map((bank) => <BankButton key={bank.id} bank={bank} onPick={pickBank} />)}
                {!more && others.length > 0 && (
                  <button type="button" className="bp-bank bp-bank--more" onClick={() => setMore(true)} aria-expanded={false} data-testid="button-banks-more">
                    بنوك ثانية ({others.length}) <ChevronDown size={16} aria-hidden />
                  </button>
                )}
                <button type="button" className="bp-bank bp-bank--none" onClick={pickNone} data-testid="button-bank-none">ما عندي بطاقة</button>
              </div>
            )}
          </>
        )}
      </section>
    );
  }

  /* ---- answered: «ما عندي بطاقة» ---- */
  if (answer?.none) {
    return (
      <>
        <div className="bp-mine bp-mine--none" data-testid="my-bank-strip">
          <span className="bp-mine-logo" aria-hidden>—</span>
          <span className="bp-mine-text">
            <b>ما عندك بطاقة</b>
            <span>هذي الـ3 عليها أكثر عروض الشهر</span>
          </span>
          <button type="button" className="bp-edit" onClick={start} data-testid="button-my-bank-edit">عدّل</button>
        </div>
        <TopCards offers={offers} scope={scope} />
      </>
    );
  }

  /* ---- answered: a bank (and maybe a card) ---- */
  if (answer && answeredBank === undefined) {
    return <div className="bp-mine bp-mine--loading" role="status" aria-label="جارٍ تحميل بنكك" data-testid="my-bank-strip" />;
  }
  if (answer && answeredBank) {
    const short = shortName(answeredBank);
    return (
      <div className="bp-mine" data-testid="my-bank-strip">
        <span className="bp-mine-logo">
          {answeredBank.logoUrl ? <img src={answeredBank.logoUrl} alt="" /> : <b aria-hidden>{short.slice(0, 1)}</b>}
        </span>
        <span className="bp-mine-text">
          <b data-testid="text-my-bank">بطاقتك: {namedCard ? `${namedCard.nameAr} — ${short}` : answeredBank.nameAr}</b>
          <span data-testid="text-my-bank-count">{mineLine(mineCount, namedCard ? "بطاقتك" : `بطاقات ${short}`)}</span>
        </span>
        <button type="button" className="bp-edit" onClick={start} data-testid="button-my-bank-edit">عدّل</button>
      </div>
    );
  }

  /* ---- no local answer: wait for the account's cards before deciding between the strip and the question ---- */
  if (savedCards === null) {
    return <div className="bp-mine bp-mine--loading" role="status" aria-label="جارٍ تحميل بطاقاتك" data-testid="my-bank-strip" />;
  }
  /* ---- no local answer, but the account has saved cards ---- */
  if (savedCards > 0) {
    return (
      <div className="bp-mine" data-testid="my-bank-strip">
        <span className="bp-mine-logo" aria-hidden>✓</span>
        <span className="bp-mine-text">
          <b>بطاقاتك المحفوظة ({savedCards})</b>
          <span data-testid="text-my-bank-count">{mineLine(mineCount, "بطاقاتك")}</span>
        </span>
        <Link href="/account/cards" className="bp-edit" data-testid="link-my-bank-account">عدّل</Link>
      </div>
    );
  }

  /* ---- idle: the big question ---- */
  return (
    <section className="bp-hero" aria-labelledby={titleId}>
      <button type="button" className="bp-open" onClick={start} data-testid="button-my-bank">
        <span className="bp-open-icon" aria-hidden>؟</span>
        <span className="bp-open-text">
          <b id={titleId}>وش بطاقتك؟</b>
          <span>اختر بنكك ونرتّب العروض على بطاقتك أول. بدون تسجيل.</span>
        </span>
        <ArrowLeft size={24} aria-hidden className="bp-open-arrow" />
      </button>
    </section>
  );
}

function BankButton({ bank, onPick }: { bank: Bank; onPick: (bank: Bank) => void }) {
  const [failed, setFailed] = useState(false);
  const short = shortName(bank);
  return (
    <button type="button" className="bp-bank" onClick={() => onPick(bank)} data-testid={`button-bank-${bank.slug}`}>
      <span className="bp-bank-logo" aria-hidden>
        {bank.logoUrl && !failed ? <img src={bank.logoUrl} alt="" onError={() => setFailed(true)} /> : <b>{short.slice(0, 1)}</b>}
      </span>
      <span className="bp-bank-name">{short}</span>
    </button>
  );
}

/**
 * «ما عندي بطاقة» is not a dead end: the three catalogue cards that open the most of the loaded
 * offers (named on them, or bank-wide for their bank). Real counts only; nothing when there are none.
 */
function TopCards({ offers, scope }: { offers: Offer[]; scope: string }) {
  const cards = useListCards(TOP_CARDS_PARAMS, { query: { queryKey: getListCardsQueryKey(TOP_CARDS_PARAMS), staleTime: 5 * 60 * 1000 } });
  const top = useMemo(
    () =>
      (cards.data ?? [])
        .filter((c) => c.status === "active")
        .map((card) => ({ card, count: countOffersForCard(offers, card) }))
        .filter((x) => x.count > 0)
        .sort((a, b) => b.count - a.count || a.card.nameAr.localeCompare(b.card.nameAr, "ar"))
        .slice(0, 3),
    [cards.data, offers],
  );
  return (
    <section className="bp-top" aria-labelledby="bp-top-title" data-testid="top-cards-by-offers">
      <h2 id="bp-top-title">أكثر 3 بطاقات عليها {scope}</h2>
      {cards.isLoading ? (
        <div className="bp-top-list" role="status" aria-label="جارٍ تحميل البطاقات">{[1, 2, 3].map((i) => <div key={i} className="bp-top-skeleton" />)}</div>
      ) : cards.error ? (
        <p className="bp-fine">تعذر تحميل البطاقات مؤقتاً.</p>
      ) : top.length === 0 ? (
        <p className="bp-fine">ما فيه {scope} مربوطة ببطاقة محددة.</p>
      ) : (
        <ol className="bp-top-list">
          {top.map(({ card, count }) => (
            <li key={card.id}>
              <Link href={`/cards/${card.slug}`} className="bp-top-card" data-testid={`link-top-card-${card.id}`}>
                <span className="bp-top-art">
                  <CardRender color={card.cardArtColor} bankName={card.bank.nameAr} bank={card.bank} cardName={card.nameAr} imageUrl={card.imageUrl} network={card.network} tier={card.tier} size="sm" />
                </span>
                <span className="bp-top-text">
                  <b>{card.nameAr}</b>
                  <span>{card.bank.shortNameAr || card.bank.nameAr} · {offersCountAr(count)}</span>
                </span>
                <ArrowLeft size={18} aria-hidden className="bp-top-chev" />
              </Link>
            </li>
          ))}
        </ol>
      )}
      <Link href="/cards" className="bp-cta" data-testid="link-design-wallet">صمّم محفظتك</Link>
    </section>
  );
}
