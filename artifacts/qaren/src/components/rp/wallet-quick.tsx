import { useEffect, useMemo, useRef, useState } from "react";
import type { CreditCard } from "@workspace/api-client-react";
import { CardArt } from "@/components/rp/wallet-phone";
import { categoryIcon } from "@/components/rp/category-icon";
import { KBar, KButton, KCardRow, KSteps, KTile } from "@/components/kit";
import { Wallet } from "lucide-react";
import "./wallet-split.css";
import { StatementSheet } from "@/components/rp/statement-sheet";
import { StatementTrial } from "@/components/rp/statement-trial";
import type { DailyCat } from "@/lib/daily";
import { applyBudget, applyCommitments, walletSpend } from "@/lib/statement-apply";
import { trackEvent } from "@/lib/analytics";
import { QUICK_TOTALS, WALLET_CATS, WALLET_MAX_CARDS, num, quickSplit, type CatKey, type WalletChoice } from "@/lib/my-wallet";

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
  onDone: (choice: Pick<WalletChoice, "ids" | "total" | "amounts" | "compare"> & { exact?: boolean }) => void;
  onDetailed: () => void;
}) {
  // 28 Nov 2026 (the owner: «نحذف سؤال إذا يبي البطاقات متوافقة مع الشريعة»): three steps, his cards, his month,
  // and the kinds he spends on. The cards are compared with all the cards, as «كل البطاقات» did.
  const [step, setStep] = useState<1 | 2 | 3>(1);
  // The statement (a trial) can answer the last two steps for him: it opens the kinds already filled.
  const [sheet, setSheet] = useState(false);
  const [filled, setFilled] = useState<Record<DailyCat, number> | null>(null);
  const [ids, setIds] = useState<number[]>(initialIds);
  const [total, setTotal] = useState<number | null>(null);
  // A new question starts at the top of the page, and the screen reader starts at the question.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    window.scrollTo({ top: 0 });
    document.getElementById(["", "wq-cards", "wq-total", "wq-kinds"][step])?.focus({ preventScroll: true });
  }, [step]);

  const toggle = (id: number) => setIds((now) => (now.includes(id) ? now.filter((x) => x !== id) : now.length >= WALLET_MAX_CARDS ? now : [...now, id]));
  // 26 Nov 2026 (the owner: one path): the last step is what he spends on each kind, the same kinds «صرفي» follows,
  // so «صرفي» opens on his own numbers. `exact` says he set them himself (or kept the split as his).
  const doneSplit = (spend: { total: number; amounts: WalletChoice["amounts"] }) => {
    trackEvent("wallet_quick_done", { cards: ids.length, total: spend.total, kinds: Object.keys(spend.amounts).length });
    onDone({ ids, total: spend.total, amounts: spend.amounts, compare: "all", exact: true });
  };

  return (
    <div className="k k-stack" data-testid="wallet-quick">
      <KSteps step={step - 1} of={3} onBack={step > 1 ? () => setStep((s) => (s - 1) as 1 | 2) : undefined} backTestId="button-wallet-quick-back" />

      {step === 1 ? (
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
          {/* A trial: his bank's statement says what he spends on each kind, in place of guessing it. */}
          <p className="k-text-2 wsp-or">أو خلّنا نحسبها عنك من كشف حسابك</p>
          <StatementTrial line="نحدد فئات صرفك منه ونختار لك البطاقات، ونلقى اشتراكاتك بعد." onOpen={() => setSheet(true)} testId="button-wallet-quick-statement" />
        </section>
      ) : (
        <SpendSplit key={filled ? "statement" : "guess"} total={total ?? 8000} initial={filled} doneLabel={doneLabel} onDone={doneSplit} />
      )}

      <StatementSheet
        open={sheet}
        onOpenChange={setSheet}
        answered={{}}
        stores={[]}
        onWallet={(monthly) => {
          const spend = walletSpend(monthly);
          setFilled(monthly);
          setTotal(spend.total);
          setSheet(false);
          setStep(3);
        }}
        onBudget={applyBudget}
        onCommitments={(list) => void applyCommitments(list)}
      />

      {/* 28 Nov 2026 (the owner): with the questions about his spending, not while he picks his cards. */}
      {step >= 2 ? (
        <div className="k-row">
          <KButton variant="link" onClick={onDetailed} testId="button-wallet-quick-detailed">
            أبي أكتب صرفي بالتفصيل
          </KButton>
        </div>
      ) : null}
    </div>
  );
}

// ------------------------------------------------------------------ what he spends on each kind

type SplitKey = CatKey | "other";
const SPLIT: { key: SplitKey; label: string; tone: string }[] = [
  ...WALLET_CATS.map((c, i) => ({ ...c, tone: ["#0A7A50", "#E0A93B", "#2F7DD1", "#8B5CF6", "#E0607E", "#14A3A3", "#C2703D"][i % 7] })),
  { key: "other", label: "باقي مصاريفك", tone: "#94B3A3" },
];
const STEP = 50;

/**
 * «كم تصرف على كل فئة؟»: one slider a kind, a bar that shows the split, and the month's total as he moves them. It
 * opens on the usual split of the total he tapped, so a visitor who changes nothing still gets an answer; what he
 * leaves here is what «محفظتي» works on and what «صرفي» follows as his budget.
 */
function SpendSplit({ total, initial, doneLabel, onDone }: { total: number; /** What his statement read, when he used it. */ initial?: Record<DailyCat, number> | null; doneLabel: string; onDone: (spend: { total: number; amounts: WalletChoice["amounts"] }) => void }) {
  const [amounts, setAmounts] = useState<Record<SplitKey, number>>(() => {
    if (initial) return Object.fromEntries(SPLIT.map(({ key }) => [key, Math.max(0, Math.round(initial[key as DailyCat] ?? 0))])) as Record<SplitKey, number>;
    const guess = quickSplit(total, []).amounts;
    const named = Object.values(guess).reduce((t, v) => t + (v ?? 0), 0);
    return Object.fromEntries(SPLIT.map(({ key }) => [key, key === "other" ? Math.max(0, total - named) : (guess[key] ?? 0)])) as Record<SplitKey, number>;
  });
  const sum = SPLIT.reduce((t, { key }) => t + amounts[key], 0);
  const top = Math.max(3000, Math.ceil((total * 0.6) / 500) * 500);
  const set = (key: SplitKey, v: number) => setAmounts((now) => ({ ...now, [key]: Math.max(0, Math.min(99_999, Math.round(v))) }));
  const finish = () => {
    const out: WalletChoice["amounts"] = {};
    for (const { key } of WALLET_CATS) if (amounts[key] > 0) out[key] = amounts[key];
    onDone({ total: Math.max(sum, 0), amounts: out });
  };
  return (
    <section className="k-stack wsp" aria-labelledby="wq-kinds" data-testid="wallet-split">
      <h2 id="wq-kinds" className="k-question" tabIndex={-1}>
        كم تصرف على كل فئة بالشهر؟
      </h2>
      <p className="k-text-2">حرّك كل فئة لين تقرب من صرفك. تقديرك يكفي، وتقدر تعدّله بعدين.</p>
      <div className="wsp-sum" aria-live="polite">
        <span>مجموع صرفك بالشهر</span>
        <b data-testid="text-wallet-split-total">
          {num(sum)} <small>ريال</small>
        </b>
        <div className="wsp-bar" role="img" aria-label="توزيع صرفك على الفئات">
          {SPLIT.map(({ key, tone }) => (amounts[key] > 0 ? <i key={key} style={{ flexGrow: amounts[key], background: tone }} /> : null))}
        </div>
      </div>
      <ul className="wsp-rows">
        {SPLIT.map(({ key, label, tone }) => {
          const Icon = categoryIcon(key) ?? Wallet;
          const pct = sum > 0 ? Math.round((amounts[key] / sum) * 100) : 0;
          return (
            <li key={key} className="wsp-row" style={{ ["--tone" as string]: tone, ["--fill" as string]: `${Math.min(100, (amounts[key] / top) * 100)}%` }}>
              <span className="wsp-icon" aria-hidden>
                <Icon size={20} />
              </span>
              <label htmlFor={`wsp-${key}`} className="wsp-name">
                {label}
                <small>{pct}%</small>
              </label>
              <span className="wsp-amount">
                <input inputMode="numeric" value={amounts[key] === 0 ? "" : String(amounts[key])} placeholder="0" onChange={(e) => set(key, Number(e.target.value.replace(/[^0-9]/g, "")) || 0)} aria-label={`${label}، ريال بالشهر`} data-testid={`input-wallet-split-${key}`} />
                <small>ريال</small>
              </span>
              <input id={`wsp-${key}`} className="wsp-range" type="range" min={0} max={Math.max(top, amounts[key])} step={STEP} value={amounts[key]} onChange={(e) => set(key, Number(e.currentTarget.value))} aria-valuetext={`${num(amounts[key])} ريال`} data-testid={`range-wallet-split-${key}`} />
            </li>
          );
        })}
      </ul>
      <KBar>
        <KButton block onClick={finish} disabled={sum < 500} testId="button-wallet-quick-done">
          {doneLabel}
        </KButton>
      </KBar>
    </section>
  );
}
