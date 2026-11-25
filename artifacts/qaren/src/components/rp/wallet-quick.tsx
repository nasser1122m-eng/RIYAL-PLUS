import { useEffect, useMemo, useRef, useState } from "react";
import type { CreditCard } from "@workspace/api-client-react";
import { CardArt } from "@/components/rp/wallet-phone";
import { categoryIcon } from "@/components/rp/category-icon";
import { KBar, KButton, KCardRow, KChip, KSteps, KTile } from "@/components/kit";
import { trackEvent } from "@/lib/analytics";
import { QUICK_KINDS, QUICK_MAX_KINDS, QUICK_TOTALS, WALLET_MAX_CARDS, quickSplit, type CatKey, type WalletChoice } from "@/lib/my-wallet";

/**
 * «صمّم محفظتي» in 30 seconds (17 Nov 2026, loop 1; the Architect's brief, the Head of Design's brief §1):
 * 1. the cards he holds: his bank (a grid of tiles, digital banks included), then that bank's cards, or «ما عندي بطاقة»;
 * 2. his monthly card spend: four tiles, one tap moves on;
 * 3. where most of it goes: up to three of six chips.
 * One question per screen; the main button sits in the bar at the bottom, so it is on screen at every step.
 * The rest of the spend is estimated (quickSplit) and the result says so, with a way into the detailed questions.
 */
interface BankGroup {
  slug: string;
  name: string;
  logoUrl: string | null;
  cards: CreditCard[];
}

/** Banks with the most cards first; each keeps its own cards in the catalogue's order. */
function useBanks(cards: CreditCard[]): BankGroup[] {
  return useMemo(() => {
    const by = new Map<string, BankGroup>();
    for (const c of cards) {
      const g = by.get(c.bank.slug) ?? { slug: c.bank.slug, name: c.bank.shortNameAr || c.bank.nameAr, logoUrl: c.bank.logoUrl ?? null, cards: [] };
      g.cards.push(c);
      by.set(c.bank.slug, g);
    }
    return [...by.values()].sort((a, b) => b.cards.length - a.cards.length);
  }, [cards]);
}

/** The cards he holds: his bank, then that bank's cards. Used by the 30-second entry and by a store page's sheet. */
export function CardsPicker({ cards, ids, onToggle, startBank = null }: { cards: CreditCard[]; ids: number[]; onToggle: (id: number) => void; startBank?: string | null }) {
  const [bank, setBank] = useState<string | null>(startBank);
  const banks = useBanks(cards);
  const open = banks.find((b) => b.slug === bank) ?? null;
  const heldBanks = new Set(cards.filter((c) => ids.includes(c.id)).map((c) => c.bank.slug));
  return (
    <>
      {banks.length === 0 ? <p className="k-text-2">لحظة، نجيب البنوك.</p> : null}
      <div className="k-tiles" role="group" aria-label="البنوك">
        {banks.map((b) => (
          <KTile key={b.slug} as="expand" chosen={bank === b.slug} check={heldBanks.has(b.slug)} onClick={() => setBank((now) => (now === b.slug ? null : b.slug))} testId={`button-wallet-quick-bank-${b.slug}`}>
            {b.logoUrl ? <img src={b.logoUrl} alt="" loading="lazy" /> : null}
            <span>{b.name}</span>
          </KTile>
        ))}
      </div>
      {open ? (
        <fieldset className="k-stack k-fieldset">
          <legend className="k-question">بطاقات {open.name}: أي وحدة معك؟</legend>
          <div className="k-cardrows">
            {open.cards.map((c) => (
              <KCardRow
                key={c.id}
                as="label"
                size="compact"
                art={<CardArt card={c} />}
                name={c.nameAr}
                action={<input type="checkbox" className="k-check" checked={ids.includes(c.id)} onChange={() => onToggle(c.id)} />}
                testId={`check-wallet-quick-card-${c.slug}`}
              />
            ))}
          </div>
        </fieldset>
      ) : null}
    </>
  );
}

/** «معك: …»: the cards picked so far, by name. */
export function HeldLine({ cards, ids }: { cards: CreditCard[]; ids: number[] }) {
  const names = ids.map((id) => cards.find((c) => c.id === id)?.nameAr).filter((n): n is string => Boolean(n));
  if (names.length === 0) return null;
  return (
    <p className="k-text" data-testid="text-wallet-quick-held">
      <b>معك:</b> {names.join("، ")}
    </p>
  );
}

export function QuickEntry({
  cards,
  initialIds,
  onDone,
  onDetailed,
  doneLabel = "احسب حصادي",
}: {
  /** The last button names the page it opens: «احسب حصادي» on «حصادي», «صمّم محفظتي» on «محفظتي». */
  doneLabel?: string;
  cards: CreditCard[];
  initialIds: number[];
  onDone: (choice: Pick<WalletChoice, "ids" | "total" | "amounts" | "compare">) => void;
  onDetailed: () => void;
}) {
  // 20 Nov 2026 (Nasser's builder prompt): «وش نقارن بطاقتك فيه؟» comes first, before any card is shown, with the
  // demo's two answers. Then the three steps as built. The counter reads «1 من 4».
  const [step, setStep] = useState<0 | 1 | 2 | 3>(0);
  const [compare, setCompare] = useState<"all" | "islamic" | null>(null);
  const [ids, setIds] = useState<number[]>(initialIds);
  const [total, setTotal] = useState<number | null>(null);
  const [kinds, setKinds] = useState<CatKey[]>([]);
  // A new question starts at the top of the page, and the screen reader starts at the question.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    window.scrollTo({ top: 0 });
    document.getElementById(["wq-compare", "wq-cards", "wq-total", "wq-kinds"][step])?.focus({ preventScroll: true });
  }, [step]);

  const toggle = (id: number) => setIds((now) => (now.includes(id) ? now.filter((x) => x !== id) : now.length >= WALLET_MAX_CARDS ? now : [...now, id]));
  const pickKind = (k: CatKey) => setKinds((now) => (now.includes(k) ? now.filter((x) => x !== k) : now.length >= QUICK_MAX_KINDS ? now : [...now, k]));
  const done = () => {
    const spend = quickSplit(total ?? 8000, kinds);
    trackEvent("wallet_quick_done", { cards: ids.length, total: spend.total, kinds: kinds.length });
    onDone({ ids, total: spend.total, amounts: spend.amounts, compare: compare ?? "all" });
  };

  return (
    <div className="k k-stack" data-testid="wallet-quick">
      <KSteps step={step} of={4} onBack={step > 0 ? () => setStep((s) => (s - 1) as 0 | 1 | 2) : undefined} backTestId="button-wallet-quick-back" />

      {step === 0 ? (
        <section className="k-stack" aria-labelledby="wq-compare">
          <h2 id="wq-compare" className="k-question" tabIndex={-1}>
            وش نقارن بطاقتك فيه؟
          </h2>
          <div className="k-stack" role="radiogroup" aria-labelledby="wq-compare">
            {(
              [
                ["islamic", "المتوافقة مع الشريعة بس"],
                ["all", "كل البطاقات"],
              ] as const
            ).map(([key, label]) => (
              <KTile
                key={key}
                as="radio"
                chosen={compare === key}
                onClick={() => {
                  setCompare(key);
                  setStep(1);
                }}
                testId={`button-wallet-quick-compare-${key}`}
              >
                {label}
              </KTile>
            ))}
          </div>
          <p className="k-text">نسألك قبل ما نعرض أي بطاقة، ونلتزم باختيارك.</p>
        </section>
      ) : step === 1 ? (
        <section className="k-stack" aria-labelledby="wq-cards">
          <h2 id="wq-cards" className="k-question" tabIndex={-1}>
            وش البطاقات اللي معك؟
          </h2>
          <p className="k-text-2">اضغط بنكك واختر بطاقتك. البنوك الرقمية موجودة.</p>
          <CardsPicker cards={cards} ids={ids} onToggle={toggle} />
          <HeldLine cards={cards} ids={ids} />
          <KBar>
            <KButton block onClick={() => setStep(2)} disabled={ids.length === 0} testId="button-wallet-quick-cards-next">
              التالي
            </KButton>
            {ids.length === 0 ? (
              <KButton
                variant="link"
                onClick={() => {
                  setIds([]);
                  setStep(2);
                }}
                testId="button-wallet-quick-none"
              >
                ما عندي بطاقة
              </KButton>
            ) : null}
          </KBar>
        </section>
      ) : step === 2 ? (
        <section className="k-stack" aria-labelledby="wq-total">
          <h2 id="wq-total" className="k-question" tabIndex={-1}>
            كم تصرف بالبطاقة بالشهر تقريباً؟
          </h2>
          <div className="k-tiles k-tiles--two" role="radiogroup" aria-labelledby="wq-total">
            {QUICK_TOTALS.map((t) => {
              const more = t.label.includes("أو أكثر");
              return (
                <KTile
                  key={t.total}
                  as="radio"
                  chosen={total === t.total}
                  onClick={() => {
                    setTotal(t.total);
                    setStep(3);
                  }}
                  testId={`button-wallet-quick-total-${t.total}`}
                >
                  <b>{t.label.replace(" أو أكثر", "")} ريال</b>
                  {more ? <span>أو أكثر</span> : null}
                </KTile>
              );
            })}
          </div>
        </section>
      ) : (
        <section className="k-stack" aria-labelledby="wq-kinds">
          <h2 id="wq-kinds" className="k-question" tabIndex={-1}>
            وين يروح أغلبه؟
          </h2>
          <p className="k-text-2">اختر لين ثلاث. الباقي نحسبه بمتوسط، وتقدر تعدّل الأرقام بعدين.</p>
          <div className="k-chips" role="group" aria-labelledby="wq-kinds">
            {QUICK_KINDS.map((k) => {
              const Icon = categoryIcon(k.key);
              return (
                <KChip key={k.key} multi chosen={kinds.includes(k.key)} onClick={() => pickKind(k.key)} testId={`button-wallet-quick-kind-${k.key}`}>
                  {/* A chosen chip shows the kit's check instead, so a chip never carries two icons. */}
                  {Icon && !kinds.includes(k.key) ? <Icon aria-hidden /> : null}
                  {k.label}
                </KChip>
              );
            })}
          </div>
          <KBar>
            <KButton block onClick={done} testId="button-wallet-quick-done">
              {doneLabel}
            </KButton>
          </KBar>
        </section>
      )}

      <div className="k-row">
        <KButton variant="link" onClick={onDetailed} testId="button-wallet-quick-detailed">
          أبي أكتب صرفي بالتفصيل
        </KButton>
      </div>
    </div>
  );
}
