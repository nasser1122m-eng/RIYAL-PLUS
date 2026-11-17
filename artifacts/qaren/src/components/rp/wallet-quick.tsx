import { useMemo, useState } from "react";
import { Check } from "lucide-react";
import type { CreditCard } from "@workspace/api-client-react";
import { CardArt } from "@/components/rp/wallet-phone";
import { trackEvent } from "@/lib/analytics";
import { QUICK_KINDS, QUICK_MAX_KINDS, QUICK_TOTALS, WALLET_MAX_CARDS, cardsAr, quickSplit, type CatKey, type WalletChoice } from "@/lib/my-wallet";

/**
 * «صمّم محفظتي» in 30 seconds (17 Nov 2026, loop 1; the Architect's brief, the Head of Design's boards):
 * 1. the cards he holds: his bank, then that bank's cards (every issuer, digital banks included), or «ما عندي»;
 * 2. his monthly card spend, one of four chips;
 * 3. where most of it goes, up to three kinds.
 * The rest is estimated (quickSplit) and the result says so, with a way into the detailed questions.
 */
interface BankGroup {
  slug: string;
  name: string;
  logoUrl: string | null;
  cards: CreditCard[];
}

/** The cards he holds: his bank, then that bank's cards. Used by the 30-second entry and by a store page. */
export function CardsPicker({ cards, ids, onToggle }: { cards: CreditCard[]; ids: number[]; onToggle: (id: number) => void }) {
  const [bank, setBank] = useState<string | null>(null);
  // Banks with the most cards first; each keeps its own cards in the catalogue's order.
  const banks = useMemo<BankGroup[]>(() => {
    const by = new Map<string, BankGroup>();
    for (const c of cards) {
      const g = by.get(c.bank.slug) ?? { slug: c.bank.slug, name: c.bank.shortNameAr || c.bank.nameAr, logoUrl: c.bank.logoUrl ?? null, cards: [] };
      g.cards.push(c);
      by.set(c.bank.slug, g);
    }
    return [...by.values()].sort((a, b) => b.cards.length - a.cards.length);
  }, [cards]);
  const open = banks.find((b) => b.slug === bank) ?? null;
  const heldBanks = new Set(cards.filter((c) => ids.includes(c.id)).map((c) => c.bank.slug));
  return (
    <>
      {banks.length === 0 ? <p className="mw-q-hint">لحظة، نجيب البنوك.</p> : null}
      <div className="wq-banks" role="group" aria-label="البنوك">
        {banks.map((b) => (
          <button
            key={b.slug}
            type="button"
            className={`wq-bank${bank === b.slug ? " is-open" : ""}${heldBanks.has(b.slug) ? " is-held" : ""}`}
            aria-expanded={bank === b.slug}
            onClick={() => setBank((now) => (now === b.slug ? null : b.slug))}
            data-testid={`button-wallet-quick-bank-${b.slug}`}
          >
            {b.logoUrl ? <img src={b.logoUrl} alt="" loading="lazy" /> : null}
            <span>{b.name}</span>
            {heldBanks.has(b.slug) ? <Check size={16} aria-hidden className="wq-bank-check" /> : null}
          </button>
        ))}
      </div>
      {open ? (
        <fieldset className="wq-cards">
          <legend>بطاقات {open.name}: أي وحدة معك؟</legend>
          {open.cards.map((c) => (
            <label key={c.id} className="wq-card" data-testid={`check-wallet-quick-card-${c.slug}`}>
              <input type="checkbox" checked={ids.includes(c.id)} onChange={() => onToggle(c.id)} />
              <span className="wq-card-art" aria-hidden>
                <CardArt card={c} />
              </span>
              <span className="wq-card-name">{c.nameAr}</span>
            </label>
          ))}
        </fieldset>
      ) : null}
    </>
  );
}

export function QuickEntry({
  cards,
  initialIds,
  onDone,
  onDetailed,
}: {
  cards: CreditCard[];
  initialIds: number[];
  onDone: (choice: Pick<WalletChoice, "ids" | "total" | "amounts">) => void;
  onDetailed: () => void;
}) {
  const [step, setStep] = useState<0 | 1 | 2>(0);
  const [ids, setIds] = useState<number[]>(initialIds);
  const [total, setTotal] = useState<number | null>(null);
  const [kinds, setKinds] = useState<CatKey[]>([]);

  const toggle = (id: number) => setIds((now) => (now.includes(id) ? now.filter((x) => x !== id) : now.length >= WALLET_MAX_CARDS ? now : [...now, id]));
  const pickKind = (k: CatKey) => setKinds((now) => (now.includes(k) ? now.filter((x) => x !== k) : now.length >= QUICK_MAX_KINDS ? now : [...now, k]));
  const done = () => {
    const spend = quickSplit(total ?? 8000, kinds);
    trackEvent("wallet_quick_done", { cards: ids.length, total: spend.total, kinds: kinds.length });
    onDone({ ids, total: spend.total, amounts: spend.amounts });
  };

  return (
    <div className="wq" data-testid="wallet-quick">
      <div className="mw-q-top">
        <span>
          {step + 1} من 3
        </span>
        {step > 0 ? (
          <button type="button" className="mw-q-back" onClick={() => setStep((s) => (s === 2 ? 1 : 0))} data-testid="button-wallet-quick-back">
            رجوع
          </button>
        ) : null}
      </div>
      <div className="mw-q-bar" aria-hidden>
        <i style={{ width: `${((step + 1) / 3) * 100}%` }} />
      </div>

      {step === 0 ? (
        <section className="wq-step" aria-labelledby="wq-cards">
          <h2 id="wq-cards" className="mw-q" tabIndex={-1}>
            وش البطاقات اللي معك؟
          </h2>
          <p className="mw-q-hint">اضغط بنكك واختر بطاقتك. البنوك الرقمية موجودة.</p>
          <CardsPicker cards={cards} ids={ids} onToggle={toggle} />
          {ids.length > 0 ? <p className="wq-held">معك: {cardsAr(ids.length)}</p> : null}
          <div className="wq-actions">
            <button type="button" className="btn-primary mw-q-next" onClick={() => setStep(1)} disabled={ids.length === 0} data-testid="button-wallet-quick-cards-next">
              التالي
            </button>
            <button
              type="button"
              className="btn-outline mw-q-next"
              onClick={() => {
                setIds([]);
                setStep(1);
              }}
              data-testid="button-wallet-quick-none"
            >
              ما عندي بطاقات
            </button>
          </div>
        </section>
      ) : step === 1 ? (
        <section className="wq-step" aria-labelledby="wq-total">
          <h2 id="wq-total" className="mw-q" tabIndex={-1}>
            كم تصرف بالبطاقة بالشهر تقريباً؟
          </h2>
          <div className="wq-chips is-two" role="radiogroup" aria-labelledby="wq-total">
            {QUICK_TOTALS.map((t) => (
              <button
                key={t.total}
                type="button"
                role="radio"
                aria-checked={total === t.total}
                className={`wq-chip${total === t.total ? " is-on" : ""}`}
                onClick={() => {
                  setTotal(t.total);
                  setStep(2);
                }}
                data-testid={`button-wallet-quick-total-${t.total}`}
              >
                {t.label} <small>ريال</small>
              </button>
            ))}
          </div>
        </section>
      ) : (
        <section className="wq-step" aria-labelledby="wq-kinds">
          <h2 id="wq-kinds" className="mw-q" tabIndex={-1}>
            وين يروح أغلبه؟
          </h2>
          <p className="mw-q-hint">اختر لين ثلاث. الباقي نحسبه بمتوسط، وتقدر تعدّل الأرقام بعدين.</p>
          <div className="wq-chips" role="group" aria-labelledby="wq-kinds">
            {QUICK_KINDS.map((k) => (
              <button
                key={k.key}
                type="button"
                aria-pressed={kinds.includes(k.key)}
                className={`wq-chip${kinds.includes(k.key) ? " is-on" : ""}`}
                onClick={() => pickKind(k.key)}
                data-testid={`button-wallet-quick-kind-${k.key}`}
              >
                {k.label}
              </button>
            ))}
          </div>
          <button type="button" className="btn-primary mw-q-next" onClick={done} data-testid="button-wallet-quick-done">
            صمّم محفظتي
          </button>
        </section>
      )}

      <button type="button" className="mw-link wq-detailed" onClick={onDetailed} data-testid="button-wallet-quick-detailed">
        أبي أكتب صرفي بالتفصيل
      </button>
    </div>
  );
}
