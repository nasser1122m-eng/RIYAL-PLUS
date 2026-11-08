import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { getListCardsQueryKey, useListCards, type Bank, type ListCardsParams, type Offer } from "@workspace/api-client-react";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { trackEvent } from "@/lib/analytics";
import { countOffersForCard, type MyBankAnswer } from "@/lib/my-bank";
import { offersCountAr } from "./bank-picker";
import "./bank-picker.css";
import "./bank-row.css";

/** The banks most visitors hold, in the order they are shown; the rest follow, alphabetically. */
const PRIMARY = ["alrajhi", "snb", "riyad", "sab", "alinma", "albilad", "anb", "stcbank"];
const RANK = new Map(PRIMARY.map((slug, i) => [slug, i]));

/** How many of the loaded offers a bank's customers can use: bank-wide, or named on one of its cards. */
function countForBank(offers: readonly Pick<Offer, "bankId" | "eligibleCards">[], bankId: number): number {
  let n = 0;
  for (const o of offers) if (o.bankId === bankId || o.eligibleCards.some((c) => c.bankId === bankId)) n++;
  return n;
}

/**
 * The bank row in the offers hero (Nov 2026): «الكل» then the banks as logo tiles. One tap answers
 * «وش بطاقتك؟» for the whole site (same device store the picker used); the line under it says what
 * that opens, with the real count from the loaded offers — zero included. «عروض بطاقتك» opens a sheet:
 * the bank (if not picked yet), then that bank's cards with each one's count; picking one filters the page.
 */
export function BankRow({ banks, answer, onAnswer, offers }: { banks: Bank[] | undefined; answer: MyBankAnswer | null; onAnswer: (next: MyBankAnswer | null) => void; offers: Offer[] }) {
  const live = useMemo(() => {
    const list = (banks ?? []).filter((b) => !b.archivedAt);
    return list.sort((a, b) => (RANK.get(a.slug) ?? 99) - (RANK.get(b.slug) ?? 99) || a.nameAr.localeCompare(b.nameAr, "ar"));
  }, [banks]);
  const [more, setMore] = useState(false);
  const picked = answer && answer.none !== true ? answer.bankId : null;
  const extra = live.filter((b) => !RANK.has(b.slug));
  // A picked bank outside the first row keeps the row open so the tick is visible.
  const open = more || (picked != null && extra.some((b) => b.id === picked));
  const pickedBank = picked != null ? live.find((b) => b.id === picked) ?? null : null;
  const cardId = answer && answer.none !== true ? answer.cardId ?? null : null;
  const count = pickedBank ? countForBank(offers, pickedBank.id) : null;

  // The picked bank's cards, each with how many of the loaded offers it opens (named on it, or bank-wide).
  const [sheet, setSheet] = useState(false);
  const [sheetBank, setSheetBank] = useState<Bank | null>(null);
  const bankForCards = sheet ? sheetBank ?? pickedBank : pickedBank;
  const cardsParams: ListCardsParams = { bankId: bankForCards?.id, limit: 250 };
  const cardsQuery = useListCards(cardsParams, { query: { enabled: !!bankForCards, queryKey: getListCardsQueryKey(cardsParams), staleTime: 5 * 60 * 1000 } });
  const cards = useMemo(
    () => (cardsQuery.data ?? []).filter((c) => c.status === "active").map((card) => ({ card, count: countOffersForCard(offers, card) })).sort((a, b) => b.count - a.count || a.card.nameAr.localeCompare(b.card.nameAr, "ar")),
    [cardsQuery.data, offers],
  );
  const pickedCard = cardId != null && pickedBank ? cards.find((c) => c.card.id === cardId) ?? null : null;
  const short = pickedBank ? pickedBank.shortNameAr || pickedBank.nameAr : "";

  // One tap on the row: the bank (bank-wide), or «الكل».
  const pick = (bank: Bank | null) => {
    if (bank) {
      onAnswer({ bankId: bank.id, bankSlug: bank.slug, at: new Date().toISOString() });
      trackEvent("my_bank_answered", { bank: bank.slug, has_card: false, control: "hero_row" });
    } else {
      onAnswer(null);
      trackEvent("my_bank_cleared", { control: "hero_row" });
    }
  };
  const openSheet = () => {
    setSheetBank(pickedBank);
    setSheet(true);
    trackEvent("my_bank_opened", { answered: !!pickedBank, control: "hero_button" });
  };
  const pickCard = (bank: Bank, id: number | null) => {
    onAnswer({ bankId: bank.id, bankSlug: bank.slug, ...(id != null ? { cardId: id } : {}), at: new Date().toISOString() });
    trackEvent("my_bank_answered", { bank: bank.slug, has_card: id != null, control: "hero_sheet" });
    setSheet(false);
  };
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (sheet) headingRef.current?.focus();
  }, [sheet, sheetBank]);
  const sheetShort = sheetBank ? sheetBank.shortNameAr || sheetBank.nameAr : "";

  return (
    <div className={`br${open ? " is-more" : ""}`} data-testid="bank-row">
      <div className="br-row" role="group" aria-label="وش بطاقتك؟">
        <button type="button" className={`br-bank br-bank--all${picked == null ? " is-on" : ""}`} aria-pressed={picked == null} onClick={() => pick(null)} data-testid="button-bank-all">
          الكل
        </button>
        {live.length === 0
          ? [1, 2, 3, 4, 5, 6].map((i) => <span key={i} className="br-bank br-bank--skeleton" aria-hidden />)
          : live.map((bank) => <BankTile key={bank.id} bank={bank} on={picked === bank.id} extra={!RANK.has(bank.slug)} onPick={() => pick(bank)} />)}
        {extra.length > 0 && !open && (
          <button type="button" className="br-bank br-bank--more" onClick={() => setMore(true)} data-testid="button-bank-more" aria-expanded={false}>
            <b aria-hidden>+{extra.length}</b>
            <span>بنوك ثانية</span>
          </button>
        )}
      </div>
      <button type="button" className="br-cta" onClick={openSheet} data-testid="button-my-card-offers">
        {pickedCard ? `بطاقتك: ${pickedCard.card.nameAr} — غيّرها` : pickedBank ? `اختر بطاقتك من ${short}` : "عروض بطاقتك"}
        <ArrowLeft size={20} aria-hidden />
      </button>
      <p className="br-line" data-testid="text-my-bank-count" aria-live="polite">
        {pickedCard
          ? pickedCard.count === 0
            ? `ما فيه عروض على ${pickedCard.card.nameAr} الحين — هذي كل العروض.`
            : `${offersCountAr(pickedCard.count)} على ${pickedCard.card.nameAr} — تطلع لك أول.`
          : pickedBank
            ? count === 0
              ? `ما فيه عروض على بطاقات ${short} الحين — هذي كل العروض.`
              : `${offersCountAr(count ?? 0)} على بطاقات ${short} — تطلع لك أول.`
            : "اختر بنكك أو بطاقتك وتطلع عروضها أول. تنحفظ على جهازك بس."}
      </p>

      <Sheet open={sheet} onOpenChange={setSheet}>
        <SheetContent side="bottom" className="rp-public-portal br-sheet">
          <div className="br-sheet-body" dir="rtl" lang="ar" data-testid="my-card-sheet">
            <SheetDescription className="sr-only">اختر بنكك ثم بطاقتك لتشوف عروضها</SheetDescription>
            {sheetBank ? (
              <>
                <div className="bp-head">
                  <button type="button" className="bp-back" onClick={() => setSheetBank(null)} aria-label="رجوع إلى البنوك">→</button>
                  <SheetTitle asChild><h2 ref={headingRef} tabIndex={-1} data-od-title>أي بطاقة من {sheetShort}؟</h2></SheetTitle>
                </div>
                <ul className="bp-cards br-sheet-cards">
                  <li>
                    <button type="button" className="bp-card bp-card--any" onClick={() => pickCard(sheetBank, null)} data-testid="button-card-any">
                      <b>كل بطاقات {sheetShort}</b>
                      <span>{offersCountAr(countForBank(offers, sheetBank.id))} الحين</span>
                    </button>
                  </li>
                  {cardsQuery.isLoading && [1, 2, 3].map((i) => <li key={i} className="bp-card-skeleton" aria-hidden />)}
                  {!cardsQuery.isLoading && cards.map(({ card, count: n }) => (
                    <li key={card.id}>
                      <button type="button" className={`bp-card${cardId === card.id ? " is-on" : ""}`} onClick={() => pickCard(sheetBank, card.id)} data-testid={`button-card-${card.id}`}>
                        <b>{card.nameAr}</b>
                        <span>{n === 0 ? "ما عليها عروض الحين" : `${offersCountAr(n)} الحين`}</span>
                      </button>
                    </li>
                  ))}
                  {!cardsQuery.isLoading && cards.length === 0 && <li className="br-sheet-fine">{cardsQuery.error ? `تعذر تحميل بطاقات ${sheetShort}؛ اختر «كل بطاقات ${sheetShort}».` : `ما عندنا بطاقات ${sheetShort} بالاسم بعد؛ اختر «كل بطاقات ${sheetShort}».`}</li>}
                </ul>
              </>
            ) : (
              <>
                <div className="bp-head">
                  <SheetTitle asChild><h2 ref={headingRef} tabIndex={-1} data-od-title>وش بنكك؟</h2></SheetTitle>
                </div>
                <div className="bp-banks">
                  {live.map((bank) => <BankButton key={bank.id} bank={bank} onPick={() => setSheetBank(bank)} />)}
                </div>
              </>
            )}
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}

function BankTile({ bank, on, extra, onPick }: { bank: Bank; on: boolean; extra: boolean; onPick: () => void }) {
  const [failed, setFailed] = useState(false);
  const short = bank.shortNameAr || bank.nameAr;
  return (
    <button type="button" className={`br-bank${on ? " is-on" : ""}${extra ? " br-bank--extra" : ""}`} aria-pressed={on} onClick={onPick} data-testid={`button-bank-${bank.slug}`} title={bank.nameAr}>
      {bank.logoUrl && !failed ? <img src={bank.logoUrl} alt="" onError={() => setFailed(true)} /> : <b aria-hidden>{short.slice(0, 1)}</b>}
      <span>{short}</span>
    </button>
  );
}

function BankButton({ bank, onPick }: { bank: Bank; onPick: () => void }) {
  const [failed, setFailed] = useState(false);
  const short = bank.shortNameAr || bank.nameAr;
  return (
    <button type="button" className="bp-bank" onClick={onPick} data-testid={`button-sheet-bank-${bank.slug}`}>
      <span className="bp-bank-logo" aria-hidden>
        {bank.logoUrl && !failed ? <img src={bank.logoUrl} alt="" onError={() => setFailed(true)} /> : <b>{short.slice(0, 1)}</b>}
      </span>
      <span className="bp-bank-name">{short}</span>
    </button>
  );
}
