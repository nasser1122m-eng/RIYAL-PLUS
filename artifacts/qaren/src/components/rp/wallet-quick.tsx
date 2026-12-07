import { useEffect, useMemo, useRef, useState } from "react";
import type { CreditCard } from "@workspace/api-client-react";
import { CardArt } from "@/components/rp/wallet-phone";
import { categoryIcon } from "@/components/rp/category-icon";
import { KBar, KButton, KCardRow, KSteps, KTile } from "@/components/kit";
import { SAMPLE_FIRST, V4_HOME } from "@/lib/features";
import { CalendarClock, CreditCard as CardIcon, FileUp, ReceiptText, ShieldCheck, Wallet } from "lucide-react";
import "./wallet-split.css";
import { StatementSheet } from "@/components/rp/statement-sheet";
import { StatementTrial } from "@/components/rp/statement-trial";
import type { DailyCat, DailyTx } from "@/lib/daily";
import { applyBudget, applyCommitments, applyOps, walletSpend } from "@/lib/statement-apply";
import { trackEvent } from "@/lib/analytics";
import { QUICK_TOTALS, WALLET_CATS, WALLET_MAX_CARDS, WALLET_MIN_TOTAL, num, quickSplit, type CatKey, type WalletChoice } from "@/lib/my-wallet";
import type { Recurring } from "@/lib/statement";
import { guestStatementKept, noteGuestStatement, takeSampleStart } from "@/lib/guest";
import { SAVED_KINDS, hasContent, readLocalSaved } from "@/lib/saved-sync";
import { heldMada, isMada, isMadaId, madaCards, toggleMada } from "@/lib/mada";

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
                // 1 Dec 2026: the bank's mada card is the first row (lib/mada.ts); the line under it says which card that is.
                bank={isMada(c) ? "بطاقة حسابك (الصراف)" : undefined}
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
  onStep,
  doneLabel = "احسب حصادي",
  initialMada,
}: {
  /** The last button names the page it opens: «احسب حصادي» on «حصادي», «صمّم محفظتي» on «محفظتي». */
  doneLabel?: string;
  cards: CreditCard[];
  initialIds: number[];
  /** The banks whose mada card he already said he pays with (lib/mada.ts). */
  initialMada?: string[];
  /** `statement`: his spending came from his bank statement, so its figures are never sent to the visit counter. */
  onDone: (choice: Pick<WalletChoice, "ids" | "mada" | "total" | "amounts" | "compare"> & { exact?: boolean; statement?: boolean }) => void;
  onDetailed: () => void;
  /** The step on screen (0 is the start), so the page shows its help with the question it belongs to. */
  onStep?: (step: 0 | 1 | 2 | 3) => void;
}) {
  // 28 Nov 2026 (the owner: «نحذف سؤال إذا يبي البطاقات متوافقة مع الشريعة»): three steps, his cards, his month,
  // and the kinds he spends on. The cards are compared with all the cards, as «كل البطاقات» did.
  // 29 Nov 2026 (the owner: «when someone presses manage my cards it's supposed to show them to upload kashf hisab
  // and then start from there»): the start is his bank statement. It answers his month and its kinds (and fills
  // «التزاماتي» and «صرفي»), so only his cards are asked after it. «ما عندي كشف الحين» keeps the three questions.
  const [step, setStep] = useState<0 | 1 | 2 | 3>(0);
  const [sheet, setSheet] = useState(false);
  // The file he picked from the start itself, handed to the statement's window to read.
  const pickHere = useRef<HTMLInputElement>(null);
  const [hisFile, setHisFile] = useState<File | null>(null);
  // 5 Dec 2026 (the owner: «الكشف التجريبي هو بس الموجود اليوم، مع خيار اضافي صغير تحته اذا يبي يجرب حقه»): the start
  // is the statement for trying, read at once when the sheet opens; his own statement is the small choice under it.
  const [sheetSample, setSheetSample] = useState(false);
  // He has just cleared what this browser kept, to start on the statement for trying (the statement's sheet, «امسح
  // المحفوظ وابدأ بالتجريبي»): the way starts again here with it already open.
  useEffect(() => {
    if (!SAMPLE_FIRST || !takeSampleStart()) return;
    setSheetSample(true);
    setSheet(true);
  }, []);
  const [filled, setFilled] = useState<Record<DailyCat, number> | null>(null);
  const [ids, setIds] = useState<number[]>(initialIds);
  // 1 Dec 2026 (the owner: «نضيف بطاقات مدى ضمن اختيار العميل لبطاقاته»): each bank's mada card is a row among its
  // cards, the first. It is kept by the bank's slug, apart from the catalogue's ids (lib/mada.ts).
  const [mada, setMada] = useState<string[]>(initialMada ?? []);
  const madaAll = useMemo(() => madaCards(cards), [cards]);
  const all = useMemo(() => [...madaAll, ...cards], [madaAll, cards]);
  const picked = useMemo(() => [...heldMada(mada, madaAll).map((c) => c.id), ...ids], [mada, madaAll, ids]);
  const [total, setTotal] = useState<number | null>(null);
  // His statement has answered his spending: his cards are the last question.
  const byStatement = filled != null;
  // A new question starts at the top of the page, and the screen reader starts at the question.
  const first = useRef(true);
  useEffect(() => {
    onStep?.(step);
    if (first.current) {
      first.current = false;
      return;
    }
    window.scrollTo({ top: 0 });
    document.getElementById(["wq-start", "wq-cards", "wq-total", "wq-kinds"][step])?.focus({ preventScroll: true });
    // `onStep` is the page's own setter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  const toggle = (id: number) => {
    if (isMadaId(id)) {
      const slug = madaAll.find((c) => c.id === id)?.bank.slug;
      if (slug) setMada((now) => toggleMada(now, slug));
      return;
    }
    setIds((now) => (now.includes(id) ? now.filter((x) => x !== id) : now.length >= WALLET_MAX_CARDS ? now : [...now, id]));
  };
  /** The cards he holds, as they are kept: the catalogue's ids, and the banks of his mada cards. */
  type Held = { ids: number[]; mada: string[] };
  const heldNow: Held = { ids, mada };
  const NONE: Held = { ids: [], mada: [] };
  // 26 Nov 2026 (the owner: one path): the last step is what he spends on each kind, the same kinds «صرفي» follows,
  // so «صرفي» opens on his own numbers. `exact` says he set them himself (or kept the split as his).
  const doneSplit = (spend: { total: number; amounts: WalletChoice["amounts"] }, held: Held = heldNow, statement = byStatement) => {
    // What his statement read stays out of the counter (the promise on the popup and in the privacy page): it is
    // told that he finished and by which way, never the sums. What he typed himself is counted as before.
    trackEvent("wallet_quick_done", { cards: held.ids.length, mada: held.mada.length, ...(statement ? {} : { total: spend.total }), kinds: Object.keys(spend.amounts).length, statement });
    onDone({ ids: held.ids, mada: held.mada, total: spend.total, amounts: spend.amounts, compare: "all", exact: true, statement });
  };
  // After his statement: his own numbers are the answer, so the result opens. A month under what the page works
  // on goes through the kinds first, where he can set it right.
  const doneStatement = (monthly: Record<DailyCat, number>, held: Held) => {
    const spend = walletSpend(monthly);
    if (spend.total >= WALLET_MIN_TOTAL) doneSplit(spend, held, true);
    else setStep(3);
  };
  // «كمّل» in the statement's popup: one statement fills the three services (28 Nov 2026). His month by kind becomes
  // the budget of «صرفي», the repeating payments he left ticked go to «التزاماتي», and his spending answers «بطاقاتي».
  // 30 Nov 2026 (the owner: «ما يطلع الالتزامات ويسجلها ولا يطلع العمليات في صرفي»): and the purchases themselves
  // go among the operations of «صرفي», one by one.
  // 30 Nov 2026 (the owner: «make sure its showing how much tottal they save after uploading the kashf 7sab»): his
  // cards are worked out on `forCards`, the spending the sheet's figure counted for them (his purchases and the
  // repeating payments a card pays for), so the page after the sheet shows for his cards the very part the total
  // carried. The budget of «صرفي» stays his purchases alone.
  const takeStatement = (monthly: Record<DailyCat, number>, ticked: Recurring[], ops: DailyTx[], forCards: Record<DailyCat, number>, cards?: { ids: number[]; mada: string[] }) => {
    // A statement that names its cards (lib/statement-cards.ts): they are his cards, ticked for him on the next step.
    if (cards && (cards.ids.length > 0 || cards.mada.length > 0)) { setIds(cards.ids.slice(0, WALLET_MAX_CARDS)); setMada(cards.mada); }
    // For a visitor without an account they are part of his try, and go with it (lib/guest.ts): only when nothing
    // was kept in either before his statement.
    const nothingKept = !SAVED_KINDS.some((kind) => hasContent(kind, readLocalSaved(kind)?.data));
    applyBudget(monthly);
    if (ticked.length > 0) applyCommitments(ticked);
    applyOps(ops);
    if (nothingKept || guestStatementKept()) noteGuestStatement();
    setFilled(forCards);
    setTotal(walletSpend(forCards).total);
    setSheet(false);
    // From the start his cards are next; from the question about his month they are already answered.
    if (step === 0) setStep(1);
    else doneStatement(forCards, heldNow);
  };

  return (
    <div className="k k-stack" data-testid="wallet-quick" data-step={step}>
      {step === 0 ? null : byStatement && step === 1 ? (
        <KSteps step={1} of={2} onBack={() => setStep(0)} backTestId="button-wallet-quick-back" />
      ) : (
        <KSteps step={step - 1} of={3} onBack={() => setStep((s) => (s - 1) as 0 | 1 | 2)} backTestId="button-wallet-quick-back" />
      )}

      {step === 0 ? (
        <section className="k-stack wq-start" aria-labelledby="wq-start" data-testid="wallet-start">
          <h2 id="wq-start" className="k-question" tabIndex={-1}>
            {SAMPLE_FIRST ? "ابدأ بكشف تجريبي" : "ابدأ بكشف حسابك"}
          </h2>
          <p className="k-text-2">كشف واحد يعبّي عنك:</p>
          <ul className="wq-start-fills">
            <li>
              <CardIcon aria-hidden /> البطاقات
            </li>
            <li>
              <CalendarClock aria-hidden /> الاشتراكات
            </li>
            <li>
              <ReceiptText aria-hidden /> المصروفات
            </li>
          </ul>
          <button
            type="button"
            className="wq-start-drop"
            onClick={() => {
              trackEvent("wallet_start", { way: SAMPLE_FIRST ? "sample" : "statement" });
              // 7 Dec 2026 (a team member: «رحلة العميل سهله وبسيطه»): one press opens his files. The window that
              // said what a statement is for stood between the button and the picker; the page says it already.
              if (V4_HOME && !SAMPLE_FIRST) return pickHere.current?.click();
              setSheetSample(SAMPLE_FIRST);
              setSheet(true);
            }}
            data-testid="button-wallet-start-statement"
          >
            {SAMPLE_FIRST && <span className="wq-start-tag">تجريبي</span>}
            <span className="wq-start-art" aria-hidden>
              <FileUp />
            </span>
            <b>{SAMPLE_FIRST ? "جرّب بكشف تجريبي" : "ارفع كشف حسابك"}</b>
            <small>{SAMPLE_FIRST ? "بأرقام وهمية، عشان تشوف الموقع كامل" : "PDF أو Excel أو CSV من تطبيق بنكك"}</small>
          </button>
          {SAMPLE_FIRST ? (
            <button
              type="button"
              className="k k-link k-link--on-panel wq-start-own"
              onClick={() => {
                trackEvent("wallet_start", { way: "statement" });
                setSheetSample(false);
                setSheet(true);
              }}
              data-testid="button-wallet-start-own"
            >
              أو ارفع كشف حسابك أنت
            </button>
          ) : null}
          <p className="wq-start-private">
            <ShieldCheck aria-hidden />
            <span>يُقرأ على جهازك فقط، وبدون كلمة سر البنك.</span>
          </p>
          {/* The other way sits in the bar at the bottom, on screen like every step's own action. Not drawn while the
              statement for trying is the start (5 Dec 2026, the owner: it and his own statement are the two ways). */}
          {SAMPLE_FIRST ? null : (
          <KBar>
            <KButton
              variant="link"
              onClick={() => {
                trackEvent("wallet_start", { way: "questions" });
                setFilled(null);
                setStep(1);
              }}
              testId="button-wallet-start-manual"
            >
              ما عندي كشف الحين، أجاوب بنفسي
            </KButton>
          </KBar>
          )}
        </section>
      ) : step === 1 ? (
        <section className="k-stack" aria-labelledby="wq-cards">
          <h2 id="wq-cards" className="k-question" tabIndex={-1}>
            وش البطاقات اللي معك؟
          </h2>
          <p className="k-text-2">اضغط بنكك واختر بطاقاتك: مدى والائتمانية. البنوك الرقمية موجودة.</p>
          <CardsPicker cards={all} ids={picked} onToggle={toggle} />
          <HeldLine cards={all} ids={picked} />
          <KBar>
            {/* After his statement his cards are the last question: the button opens the result. */}
            <KButton block onClick={() => (filled ? doneStatement(filled, heldNow) : setStep(2))} disabled={picked.length === 0} testId="button-wallet-quick-cards-next">
              {filled ? doneLabel : "التالي"}
            </KButton>
            {picked.length === 0 ? (
              <KButton
                variant="link"
                onClick={() => {
                  setIds([]);
                  setMada([]);
                  if (filled) doneStatement(filled, NONE);
                  else setStep(2);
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
          <StatementTrial line="نحدد فئات صرفك منه ونختار لك البطاقات، ونلقى اشتراكاتك بعد." onOpen={() => (setSheetSample(false), setSheet(true))} testId="button-wallet-quick-statement" />
        </section>
      ) : (
        <SpendSplit key={filled ? "statement" : "guess"} total={total ?? 8000} initial={filled} doneLabel={doneLabel} onDone={doneSplit} />
      )}

      <input
        ref={pickHere}
        type="file"
        accept=".pdf,.xlsx,.xls,.csv,.txt,.tsv,.htm,.html,application/pdf,text/csv,text/plain,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (!f) return;
          setSheetSample(false);
          setHisFile(f);
          setSheet(true);
        }}
        data-testid="input-wallet-start-file"
      />
      <StatementSheet
        open={sheet}
        onOpenChange={(on) => { setSheet(on); if (!on) setHisFile(null); }}
        startFile={hisFile}
        answered={{}}
        stores={[]}
        onBudget={applyBudget}
        onCommitments={(list) => void applyCommitments(list)}
        startSample={sheetSample}
        next={{
          label: step === 0 ? "كمّل: بطاقاتك" : doneLabel,
          onNext: takeStatement,
          // From the start, a file we could not read leads to the questions; from the questions he is already there.
          onSkip:
            step === 0
              ? () => {
                  setFilled(null);
                  setStep(1);
                }
              : undefined,
        }}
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
