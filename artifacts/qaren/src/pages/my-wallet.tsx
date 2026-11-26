import React, { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { Link, useLocation, useRoute } from "wouter";
import { Armchair, ArrowLeft, Calculator, Check, ChevronDown, ChevronLeft, ExternalLink, Gift, Globe, MapPin, Plane, Plus, ReceiptText, Repeat, Search, ShieldCheck, Tag } from "lucide-react";
import { partOf } from "@/components/rp/wallet-parts";
import { Harvest } from "@/components/rp/harvest";
import { HARVEST, SUBS } from "@/lib/site-tabs";
import { GuideBubble, resetGuide } from "@/components/home/guide-bubble";
import { BeforeAfter } from "@/components/rp/wallet-before-after";
import { isGuest } from "@/lib/guest";
import { PayHere } from "@/components/rp/pay-here";
import { Commitments } from "@/components/rp/commitments";
import { useListCards, type CreditCard } from "@workspace/api-client-react";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { Breadcrumbs } from "@/components/rp/shell";
import { RayyanFace } from "@/components/rp/rayyan-face";
import { CardArt, useHoldings, useCountUp } from "@/components/rp/wallet-phone";
import { QuickEntry } from "@/components/rp/wallet-quick";
import { WalletResult, type ResultView } from "@/components/rp/wallet-result";
import { riyadhToday } from "@/components/rp/offer-tile";
import { KButton, KChip, KLabel, KPageHeader, KSearch, KSheet } from "@/components/kit";
import { useAuth } from "@/lib/auth";
import { ACCOUNTS_OPEN, ASK_PUBLIC } from "@/lib/features";
import { WalletOffers, WalletPoints, WalletShops } from "@/components/rp/wallet-hub";
import { usePageMeta } from "@/lib/page-meta";
import { countHeldCards, trackEvent } from "@/lib/analytics";
import { bankNameAr, shortCardName } from "@/lib/offer-words";
import { categoryIcon } from "@/components/rp/category-icon";
import { cardApplyTarget, trackCardApplyClick } from "@/lib/apply-link";
import { formatDate, formatPercent } from "@/lib/format";
import {
  KIND_AR,
  OFFER_CATEGORY_AR,
  WALLET_CATS,
  WALLET_MAX_CARDS,
  WALLET_MAX_TOTAL,
  WALLET_MIN_TOTAL,
  WALLET_PREFS,
  WALLET_GUESS,
  WALLET_QUESTIONS,
  abroadFact,
  answersFrom,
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
  saveAsked,
  saveEstimate,
  loadEstimate,
  saveChoice,
  loadAsked,
  spendFrom,
  verdictAr,
  worthAr,
  type AnswerKey,
  type Answers,
  type CardRole,
  type HeldLine,
  walletRoles,
  type HeldResult,
  type HoldingsReply,
  type OfferCategory,
  type WalletChoice,
  type WalletOffer,
  type WalletOffersReply,
  type WalletPref,
  resultState,
  sameIds,
} from "@/lib/my-wallet";
import { OfferTile } from "@/components/rp/offer-tile";
import "@/components/rp/my-wallet.css";
import { COUNT, countAr } from "@/lib/names";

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
      const b = seen.get(c.bank.id) ?? { id: c.bank.id, name: bankNameAr(c.bank.slug, c.bank.nameAr), count: 0 };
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
            {full ? `وصلت ${countAr(WALLET_MAX_CARDS, COUNT.card)}، وهذا الحد. شيل وحدة عشان تضيف غيرها.` : "اختر كل البطاقات اللي معك. ما نطلب رقم البطاقة."}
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
                    <span>{bankNameAr(c.bank.slug, c.bank.nameAr)}</span>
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

// ------------------------------------------------------------------ the questions, one at a time

/** The number in what was typed: ASCII or Arabic digits (٩٥٠٠), with or without separators. */
function typedNumber(raw: string): number {
  const ascii = raw.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)));
  return Number(ascii.replace(/[^\d.]/g, ""));
}

const PREF_STEP = WALLET_QUESTIONS.length;
const CARDS_STEP = PREF_STEP + 1;
const DONE_STEP = CARDS_STEP + 1;
const QUESTION_COUNT = CARDS_STEP + 1;

const PREF_LINE: Record<WalletPref, string> = {
  best: "اللي يرجع لي أكثر بالريال",
  cash: "فلوس ترجع على بطاقتي",
  miles: "أميال للطيران",
  points: "نقاط أستبدلها",
};

/**
 * «ارسلها لربعك» (15 Nov 2026): the result in one line and the link to the questions, through the phone's own share
 * sheet, or WhatsApp where there is none. Only the figure goes out: no card he holds, no amount he typed.
 */
async function shareWallet(net: number): Promise<void> {
  {
    const url = `${window.location.origin}/my-wallet`;
    const text = net > 0 ? `صمّمت محفظتي في ريال+: بطاقات ترجع لي ${sar(net)} بالسنة بعد الرسوم. جرّب حقك:` : "صمّمت محفظتي في ريال+. جرّب حقك:";
    trackEvent("wallet_share", { net: net > 0 });
    try {
      if (navigator.share) {
        await navigator.share({ text, url });
        return;
      }
    } catch {
      // Closed the sheet, or the browser refused: WhatsApp below.
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`, "_blank", "noopener,noreferrer");
  }
}

function ShareButton({ net }: { net: number }) {
  return (
    <button type="button" className="btn-primary mw-share" onClick={() => void shareWallet(net)} data-testid="button-wallet-share">
      ارسلها لربعك
    </button>
  );
}

/**
 * The best wallet's net a year for the answers so far (15 Nov 2026), asked of the engine 600ms after the last change.
 * Null below the engine's least monthly spend or when the call fails; the line then says only the total.
 */
function useRunningNet(answers: Answers, pref: WalletPref): number | null {
  const { total, amounts } = spendFrom(answers);
  const key = JSON.stringify([total, amounts, pref]);
  const [got, setGot] = useState<{ key: string; net: number | null } | null>(null);
  useEffect(() => {
    if (total < WALLET_MIN_TOTAL) return;
    let alive = true;
    const t = window.setTimeout(() => {
      fetch("/api/advisor/holdings/best", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ monthlyTotal: total, amounts, preference: pref }) })
        .then((r) => (r.ok ? (r.json() as Promise<{ net: number | null }>) : Promise.reject(new Error(String(r.status)))))
        .then((d) => alive && setGot({ key, net: typeof d.net === "number" ? d.net : null }))
        .catch(() => alive && setGot({ key, net: null }));
    }, 600);
    return () => {
      alive = false;
      window.clearTimeout(t);
    };
    // `key` carries total, amounts and pref.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  if (total < WALLET_MIN_TOTAL) return null;
  // While the next figure is on its way the last one stays, so the number moves instead of blinking.
  return got?.net ?? null;
}

/** Under each question: what he spends so far, and what the best cards would return him on it. */
function RunningFigure({ total, net }: { total: number; net: number | null }) {
  const shown = useCountUp(Math.max(0, Math.round(net ?? 0)), 700);
  if (total <= 0) return null;
  return (
    <div className="mw-q-run" aria-live="polite" data-testid="text-wallet-running">
      <p>مجموع صرفك إلى الآن: {sar(total)} بالشهر</p>
      {net != null && net > 0 ? (
        <p className="mw-q-run-net">
          أنسب بطاقات لهذا الصرف ترجع لك حوالي <b>{sar(shown)}</b> بالسنة بعد الرسوم
        </p>
      ) : total < WALLET_MIN_TOTAL ? (
        <p className="mw-q-run-hint">كمّل، ونحسب لك كم ترجع البطاقات من {sar(WALLET_MIN_TOTAL)} بالشهر.</p>
      ) : null}
    </div>
  );
}

const DRAFT_KEY = "rp-my-wallet-draft";
function readDraft(): { step: number; answers: Answers; guessed: AnswerKey[] } | null {
  try {
    const d: unknown = JSON.parse(sessionStorage.getItem(DRAFT_KEY) || "null");
    if (!d || typeof d !== "object") return null;
    const { step, answers, guessed } = d as { step?: unknown; answers?: unknown; guessed?: unknown };
    if (typeof step !== "number" || !Number.isFinite(step) || !answers || typeof answers !== "object") return null;
    const clean: Answers = {};
    for (const q of WALLET_QUESTIONS) {
      const v = (answers as Record<string, unknown>)[q.key];
      if (typeof v === "number" && Number.isFinite(v) && v >= 0) clean[q.key] = Math.min(Math.round(v), WALLET_MAX_TOTAL);
    }
    const keys = new Set<string>(WALLET_QUESTIONS.map((q) => q.key));
    return { step, answers: clean, guessed: Array.isArray(guessed) ? (guessed.filter((k) => typeof k === "string" && keys.has(k)) as AnswerKey[]) : [] };
  } catch {
    return null;
  }
}
function clearDraft(): void {
  try {
    sessionStorage.removeItem(DRAFT_KEY);
  } catch {
    // Nothing to clear.
  }
}

/**
 * The questions (owner, 14 Nov 2026): one per screen, the next one once this one is answered, and at the end one
 * button, «صمّم محفظتي». The spend is asked kind by kind and added up, so the total is never asked on its own.
 */
function Questions({
  choice,
  held,
  start,
  onPref,
  onPick,
  onFinish,
}: {
  choice: WalletChoice;
  held: CreditCard[];
  start: number;
  onPref: (p: WalletPref) => void;
  onPick: () => void;
  onFinish: (answers: Answers) => void;
}) {
  // A reload or a step away in the middle of the questions comes back to the same question with the same
  // answers (kept for this tab only; cleared when he finishes).
  const draft = useMemo(() => readDraft(), []);
  const [step, setStep] = useState(draft ? Math.max(0, Math.min(DONE_STEP, draft.step)) : start);
  const [answers, setAnswers] = useState<Answers>(() => draft?.answers ?? (loadAsked() ? answersFrom(choice) : {}));
  // The kinds answered with «ما أدري»: their amount is the site's typical month, marked «تقدير» in the summary.
  const [guessed, setGuessed] = useState<Set<AnswerKey>>(() => new Set(draft?.guessed ?? []));
  useEffect(() => {
    try {
      sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ step, answers, guessed: [...guessed] }));
    } catch {
      // No storage in this browser: the questions still work, they just start over after a reload.
    }
  }, [step, answers, guessed]);
  const question = step < PREF_STEP ? WALLET_QUESTIONS[step] : null;
  const [text, setText] = useState("");
  const input = useRef<HTMLInputElement | null>(null);
  const head = useRef<HTMLHeadingElement | null>(null);
  const card = useRef<HTMLDivElement | null>(null);
  // Each screen starts from its own answer, and the keyboard goes to it (or to the question when there is no box).
  useEffect(() => {
    if (question) {
      const v = answers[question.key];
      setText(v ? num(v) : "");
    }
    const t = window.setTimeout(() => {
      // A shorter screen after a taller one: bring the card's top back into view before the keyboard moves.
      const top = card.current?.getBoundingClientRect().top ?? 0;
      if (top < 0 || top > window.innerHeight * 0.6) card.current?.scrollIntoView({ block: "start", behavior: "auto" });
      (question ? input.current : head.current)?.focus({ preventScroll: true });
    }, 30);
    return () => window.clearTimeout(t);
    // Only on a new screen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  const typed = typedNumber(text);
  const value = Number.isFinite(typed) && typed > 0 ? Math.min(Math.round(typed), WALLET_MAX_TOTAL) : 0;
  const { total } = spendFrom(question ? { ...answers, [question.key]: value } : answers);
  const go = (to: number) => setStep(Math.max(0, Math.min(DONE_STEP, to)));
  const answer = (guess = false) => {
    if (!question) return;
    const v = guess ? WALLET_GUESS[question.key] : value;
    setAnswers((a) => ({ ...a, [question.key]: v }));
    setGuessed((g) => {
      const next = new Set(g);
      if (guess) next.add(question.key);
      else next.delete(question.key);
      return next;
    });
    if (guess) trackEvent("my_wallet_dont_know", { kind: question.key });
    trackEvent("my_wallet_answer", { step: step + 1, answered: value > 0 });
    // The funnel's second step: the first question answered.
    if (step === 0) trackEvent("wallet_start", { answered: value > 0 });
    go(step + 1);
  };
  const listed = WALLET_QUESTIONS.filter((q) => (answers[q.key] ?? 0) > 0);
  // The figure that grows with each answer: the best wallet the engine finds for what he said so far.
  const running = useRunningNet(question ? { ...answers, [question.key]: value } : answers, choice.pref);

  return (
    <div className="mw-q-card" ref={card} data-testid="wallet-questions">
      {step < DONE_STEP ? (
        <div className="mw-q-top">
          <span>
            سؤال {step + 1} من {QUESTION_COUNT}
          </span>
          {step > 0 ? (
            <button type="button" className="mw-q-back" onClick={() => go(step - 1)} data-testid="button-wallet-q-back">
              رجوع
            </button>
          ) : null}
        </div>
      ) : null}
      <div className="mw-q-bar" aria-hidden>
        <i style={{ width: `${(Math.min(step, QUESTION_COUNT) / QUESTION_COUNT) * 100}%` }} />
      </div>

      <div className="mw-q-body" key={step}>
        {question ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              answer();
            }}
          >
            <label className="mw-q" htmlFor="mw-q-in">
              {question.q}
            </label>
            {question.hint ? <p className="mw-q-hint">{question.hint}</p> : null}
            <div className="mw-q-amount">
              <input
                ref={input}
                id="mw-q-in"
                size={1}
                inputMode="numeric"
                autoComplete="off"
                placeholder="0"
                value={text}
                onChange={(e) => {
                  const n = typedNumber(e.target.value);
                  setText(e.target.value.trim() === "" ? "" : Number.isFinite(n) && n > 0 ? num(Math.min(n, WALLET_MAX_TOTAL)) : e.target.value.replace(/[^\d٠-٩۰-۹,]/g, ""));
                }}
                data-testid={`input-wallet-q-${question.key}`}
              />
              <span>ريال بالشهر</span>
            </div>
            <button type="submit" className={value > 0 ? "btn-primary mw-q-next" : "btn-outline mw-q-next"} data-testid="button-wallet-q-next">
              {value > 0 ? "التالي" : "ما أصرف عليه"}
            </button>
            {value > 0 ? null : (
              <button type="button" className="mw-q-dunno" onClick={() => answer(true)} data-testid="button-wallet-q-dunno">
                ما أدري، حطوا تقدير ({sar(WALLET_GUESS[question.key])})
              </button>
            )}
            <RunningFigure total={total} net={running} />
          </form>
        ) : step === PREF_STEP ? (
          <div>
            <h2 className="mw-q" tabIndex={-1} ref={head} id="mw-q-pref">
              وش تبي ترجع لك بطاقاتك؟
            </h2>
            <div className="mw-q-choices" role="group" aria-labelledby="mw-q-pref">
              {WALLET_PREFS.map((p) => (
                <button
                  type="button"
                  key={p.key}
                  className={`mw-q-choice${choice.pref === p.key ? " is-on" : ""}`}
                  data-kind={p.key}
                  aria-pressed={choice.pref === p.key}
                  onClick={() => {
                    onPref(p.key);
                    go(CARDS_STEP);
                  }}
                  data-testid={`button-wallet-pref-${p.key}`}
                >
                  <b>{p.label}</b>
                  <span>{PREF_LINE[p.key]}</span>
                </button>
              ))}
            </div>
          </div>
        ) : step === CARDS_STEP ? (
          <div>
            <h2 className="mw-q" tabIndex={-1} ref={head}>
              {held.length > 0 ? `معك ${cardsAr(held.length)}. فيه غيرها؟` : "معك بطاقات ائتمانية الحين؟"}
            </h2>
            {held.length > 0 ? (
              <div className="mw-q-held" aria-hidden>
                {held.slice(0, 6).map((c) => (
                  <span key={c.id}>
                    <CardArt card={c} />
                  </span>
                ))}
              </div>
            ) : (
              <p className="mw-q-hint">نحسب كم ترجع لك ونقارنها بأفضل محفظة لصرفك.</p>
            )}
            <div className="mw-q-pair">
              <button type="button" className="btn-outline mw-q-next" onClick={onPick} data-testid="button-wallet-q-add">
                {held.length > 0 ? "أضف أو شيل بطاقة" : "إيه، أضيفها"}
              </button>
              <button type="button" className="btn-primary mw-q-next" onClick={() => go(DONE_STEP)} data-testid="button-wallet-q-cards-next">
                {held.length > 0 ? "التالي" : "لا، ما عندي"}
              </button>
            </div>
          </div>
        ) : (
          <div>
            <h2 className="mw-q" tabIndex={-1} ref={head}>
              كل شي جاهز
            </h2>
            <p className="mw-q-total">
              <b>{sar(total)}</b>
              <span>صرفك بالشهر</span>
            </p>
            <ul className="mw-q-list">
                {listed.map((q) => (
                  <li key={q.key}>
                    <button type="button" onClick={() => go(WALLET_QUESTIONS.indexOf(q))} aria-label={`عدّل: ${q.key === "other" ? "باقي الصرف" : WALLET_CATS.find((c) => c.key === q.key)?.label}`}>
                      <span>{q.key === "other" ? "باقي الصرف" : WALLET_CATS.find((c) => c.key === q.key)?.label}</span>
                      <b>
                        {sar(answers[q.key] ?? 0)}
                        {guessed.has(q.key) ? <em className="mw-q-guess"> تقدير</em> : null}
                      </b>
                    </button>
                  </li>
                ))}
                <li>
                  <button type="button" onClick={() => go(PREF_STEP)}>
                    <span>ترجع لك</span>
                    <b>{WALLET_PREFS.find((p) => p.key === choice.pref)?.label}</b>
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => go(CARDS_STEP)}>
                    <span>بطاقاتك</span>
                    <b>{held.length === 0 ? "ما فيه" : cardsAr(held.length)}</b>
                  </button>
                </li>
              </ul>
            {total < WALLET_MIN_TOTAL ? (
              <p className="mw-q-hint is-warn">نحتاج صرف {sar(WALLET_MIN_TOTAL)} بالشهر على الأقل عشان نحسب. ارجع وعدّل الأرقام.</p>
            ) : null}
            <button
              type="button"
              className="btn-primary mw-q-go"
              disabled={total < WALLET_MIN_TOTAL}
              onClick={() => onFinish(answers)}
              data-testid="button-wallet-engineer"
            >
              احسب حصادي
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ one card in the results

/** 17 Nov 2026 (loop 1, design brief §5): the yearly figure a card returns is green, like the lists; the rest stays ink. */
function GreenRiyals({ text }: { text: string }) {
  const m = text.match(/[\d,]+(\.\d+)? ريال/);
  if (!m || m.index == null) return <>{text}</>;
  return (
    <>
      {text.slice(0, m.index)}
      <span className="k-money k-money--back">{m[0]}</span>
      {text.slice(m.index + m[0].length)}
    </>
  );
}

function CardRow({ r, card, lines, alone, onRemove, role }: { r: HeldResult; card: CreditCard; lines: HeldLine[]; alone: boolean; onRemove?: (id: number) => void; role?: CardRole }) {
  const verdict = verdictAr(r, alone, false);
  const reward = rewardAr(r);
  const atRest = r.monthlySpend === 0;
  // Few words (owner, 14 Nov 2026): the picture, where to pay with it and one line of figures. A sentence stays
  // only when it is a warning or says that the card could not be priced.
  const say = verdict.text && (!r.canPrice || (!atRest && verdict.tone === "warn")) ? verdict : null;
  return (
    <li id={`mw-card-${r.cardId}`} className={`mw-card${atRest ? " is-idle" : ""}`} data-testid={`wallet-card-${card.slug}`}>
      <div className="mw-card-art">
        <CardArt card={card} />
      </div>
      <div className="mw-card-body">
        {role ? <p className="mw-card-role">{role.labelAr}</p> : null}
        <h3>{shortCardName(card.nameAr, card.bank.slug)}</h3>
        <p className="mw-card-bank">{bankNameAr(card.bank.slug, card.bank.nameAr)}</p>
        {lines.length > 0 ? (
          <p className="mw-pay">
            <span className="mw-sr">ادفع فيها على</span>
            {lines.map((g) => {
              const Icon = categoryIcon(g.category);
              return (
                <b key={g.category}>
                  {Icon ? <Icon size={16} aria-hidden /> : null}
                  {g.categoryAr}
                  {g.ratePct != null && g.ratePct > 0 ? <i>{formatPercent(g.ratePct)}</i> : null}
                </b>
              );
            })}
          </p>
        ) : null}
        <p className="mw-card-line">
          {(atRest ? [feeAr(r)] : [reward, feeAr(r), r.fxCost > 0 ? `ورسوم العملة على صرفك برا ${sar(r.fxCost)}` : null])
            .filter((t): t is string => Boolean(t))
            .map((t, i) => (
              <React.Fragment key={i}>
                {i > 0 ? "، " : ""}
                {t === reward ? <GreenRiyals text={t} /> : t}
              </React.Fragment>
            ))}
          .
        </p>
        {say ? <p className={`mw-verdict is-${say.tone}`}>{say.text}</p> : null}
        <p className="mw-card-links">
          <Link href={`/cards/${card.slug}`}>
            صفحة البطاقة <ArrowLeft size={14} aria-hidden />
          </Link>
          {onRemove ? (
            <button type="button" onClick={() => onRemove(card.id)} aria-label={`شيل ${card.nameAr} من محفظتي`}>
              شيلها
            </button>
          ) : null}
        </p>
      </div>
    </li>
  );
}

/**
 * «قدّم الآن» on a card Rayyan proposes: the step the whole page leads to. It opens the bank's own page in a new
 * tab and counts the click (card and bank only, nothing about the visitor). A card with no link at the bank
 * leads to its page here instead.
 */
function ApplyButton({ card, where }: { card: CreditCard; where: "built" | "addition" }) {
  const apply = cardApplyTarget(card);
  if (!apply)
    return (
      <Link href={`/cards/${card.slug}`} className="btn-outline mw-apply">
        صفحة البطاقة
      </Link>
    );
  return (
    <a className="btn-primary mw-apply" href={apply.href} target="_blank" rel="noopener" data-testid={`link-wallet-apply-${card.slug}`} onClick={() => trackCardApplyClick(card, "my_wallet", "apply", apply.destination)} data-where={where}>
      قدّم الآن <ExternalLink size={16} aria-hidden />
    </a>
  );
}

// ------------------------------------------------------------------ Rayyan in the wallet

/** How Rayyan's wallet is chosen, said next to it every time. */
/**
 * How the suggested wallet is chosen (18 Nov 2026, Architect's update §1): from his own cards that pay for themselves,
 * then a card only when it adds 200 riyals a year or more after its fee, up to three cards.
 */
function builtBasis(pref: WalletPref, holds: boolean): string {
  const from = pref === "best" ? "من كل بطاقاتنا" : `من بطاقات ${pref === "cash" ? "الكاش باك" : pref === "miles" ? "الأميال" : "النقاط اللي بنكها ينشر قيمة النقطة"} عندنا`;
  const low = pref === "miles" ? " والميل محسوب بأقل قيمة له (سياحي)." : pref === "points" ? " والنقطة محسوبة بأقل قيمة منشورة لها." : "";
  const start = holds
    ? "نبدأ من بطاقاتك اللي ترجع لك أكثر من رسومها، ونضيف"
    : "نختار البطاقة اللي ترجع لك أكثر بعد رسومها، ونضيف";
  return `${start} ${from} بطاقة بس إذا زادت المحفظة 200 ريال بالسنة أو أكثر بعد رسومها، لين 3 بطاقات. على سنة عادية، ومن غير العروض الترحيبية.${low} هذي اقتراح، والتقديم عند البنك.`;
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

/** What Rayyan points at, as pictures: the same facts his paragraph states, from the same reply. */
interface Say {
  top: { r: HeldResult; card: CreditCard } | null;
  idle: CreditCard[];
  idleFees: number;
  /** How many of the cards at rest carry a fee. */
  idlePaid: number;
}

/**
 * «رأي ريال+» on his own wallet. 18 Nov 2026: the card to add and the better wallet left this box: the result above
 * shows the one suggested wallet with its «قدّم الآن», and nothing here puts a card into his wallet for him.
 */
function RayyanBox({ opinion, say }: { opinion: string; say: Say }) {
  const arts = (cards: CreditCard[]) => (
    <div className="mw-say-art" aria-hidden>
      {cards.slice(0, 3).map((c) => (
        <span key={c.id}>
          <CardArt card={c} />
        </span>
      ))}
    </div>
  );
  return (
    <section className="mw-ry" aria-labelledby="mw-ry-title" data-testid="wallet-rayyan">
      <div className="mw-ry-head">
        <RayyanFace size={44} />
        <h2 id="mw-ry-title">اسأل ريال+ عن محفظتك</h2>
        {ASK_PUBLIC ? (
          <Link href="/rayyan" className="mw-ry-go">
            اسأل ريال+ <ArrowLeft size={14} aria-hidden />
          </Link>
        ) : null}
      </div>
      <ul className="mw-says">
        {say.top ? (
          <li className="mw-say">
            {arts([say.top.card])}
            <b className="mw-say-k">أكثر بطاقة ترجع لك</b>
            <span className="mw-say-v">{sar(say.top.r.rewardsSar)}</span>
            <span className="mw-say-n">بالسنة: {shortCardName(say.top.card.nameAr, say.top.card.bank.slug)}</span>
          </li>
        ) : null}
        {say.idle.length > 0 ? (
          <li className="mw-say is-warn" data-testid="wallet-say-idle">
            {arts(say.idle)}
            <b className="mw-say-k">ما تحتاجها</b>
            <span className="mw-say-v">{say.idleFees > 0 ? sar(say.idleFees) : cardsAr(say.idle.length)}</span>
            <span className="mw-say-n">{say.idleFees > 0 ? (say.idlePaid === say.idle.length ? "رسومها بالسنة، وأنت ما تدفع فيها" : `رسوم ${cardsAr(say.idlePaid)} منها بالسنة`) : "ما تدفع فيها، وبدون رسوم"}</span>
          </li>
        ) : null}
      </ul>
      <details className="mw-fold">
        <summary>التفاصيل</summary>
        <p className="mw-ry-text" data-testid="text-wallet-opinion">
          {opinion}
        </p>
      </details>
    </section>
  );
}

// ------------------------------------------------------------------ offers on the held cards

/** A wide screen shows every part of the page open; a phone shows each part as one line that opens. */
function useWide(): boolean {
  const [wide, setWide] = useState(() => typeof window === "undefined" || window.matchMedia("(min-width: 900px)").matches);
  useEffect(() => {
    const q = window.matchMedia("(min-width: 900px)");
    const on = () => setWide(q.matches);
    q.addEventListener("change", on);
    return () => q.removeEventListener("change", on);
  }, []);
  return wide;
}

/**
 * One part of the results. On a phone it is a single line (its title and its one figure) that opens, so the page
 * is a short list a visitor can read at a glance (owner, 14 Nov 2026: «مربع تحت مربع… أبغاه للناس البسيطة»).
 * On a wide screen it is always open and the line is just its heading.
 */
type ExploreTab = "pay" | "offers" | "perks" | "sum";
/** Which part of the results is open: the visitor picks it from the four tiles above the parts. */
const ExploreCtx = React.createContext<ExploreTab | null>(null);

function Part({ id, tab, title, children }: { id: string; tab: ExploreTab; title: string; note?: string | null; wide?: boolean; children: React.ReactNode }) {
  const open = React.useContext(ExploreCtx);
  return (
    <div className="mw-part" hidden={open != null && open !== tab} role="tabpanel" aria-labelledby={`mw-tile-${tab}`}>
      <h2 id={id} className="mw-part-title">
        {title}
      </h2>
      {children}
    </div>
  );
}

/**
 * The four doors into the results (15 Nov 2026, owner: «more something to explore the features of the wallet and
 * cards, offers, and where to use the cards… beautiful and simple for the simple user»). Each tile is one question
 * a visitor has about his wallet, with its one figure; pressing it shows that part below.
 */
/**
 * A pill over the bottom of the screen that says there is more under the wallet, and takes the visitor to it
 * (15 Nov 2026, owner: «how can they know that there is more details they can use below?»). It leaves once the
 * tiles have been on screen.
 */
function ExploreCue() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const tiles = document.querySelector(".mw-explore");
    const result = document.querySelector('[data-testid="wallet-result"]');
    if (!tiles || !result) return;
    // 18 Nov 2026 (Design sign-off, fix 1): the pill waits until the whole result has scrolled up and away (his
    // cards, the cards we suggest and the offers on his cards), so it never covers a card row or an offer; and it
    // leaves for good once the explore tiles have been seen.
    let seen = false;
    let past = false;
    const update = () => setShow(!seen && past);
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) seen = true;
        update();
      },
      { threshold: 0.25 },
    );
    io.observe(tiles);
    const ro = new IntersectionObserver(([e]) => {
      past = !e.isIntersecting && e.boundingClientRect.top < 0;
      update();
    });
    ro.observe(result);
    return () => {
      io.disconnect();
      ro.disconnect();
    };
  }, []);
  if (!show) return null;
  return (
    <button
      type="button"
      className="mw-cue"
      onClick={() => {
        trackEvent("wallet_explore_cue");
        document.getElementById("mw-explore-title")?.scrollIntoView({ behavior: "smooth", block: "start" });
      }}
      data-testid="button-wallet-cue"
    >
      <span>شوف محفظتك: العروض، والمزايا، ووين تستخدمها</span>
      <ChevronDown size={20} aria-hidden />
    </button>
  );
}

function Explore({ tab, onPick, tiles }: { tab: ExploreTab; onPick: (t: ExploreTab) => void; tiles: { tab: ExploreTab; icon: React.ReactNode; title: string; figure: string; line: string }[] }) {
  return (
    <>
    <div className="mw-explore-head">
      <h2 id="mw-explore-title">شوف محفظتك</h2>
      <p>اضغط أي مربع وشوف تفاصيله.</p>
    </div>
    <div className="mw-explore" role="tablist" aria-labelledby="mw-explore-title" data-testid="wallet-explore">
      {tiles.map((t) => (
        <button key={t.tab} type="button" role="tab" id={`mw-tile-${t.tab}`} aria-selected={tab === t.tab} className={`mw-tile2${tab === t.tab ? " is-on" : ""}`} onClick={() => onPick(t.tab)} data-testid={`wallet-tile-${t.tab}`}>
          <span className="mw-tile2-icon" aria-hidden>
            {t.icon}
          </span>
          <b>{t.title}</b>
          <strong>{t.figure}</strong>
          <span className="mw-tile2-line">{t.line}</span>
        </button>
      ))}
    </div>
    <ExploreCue />
    </>
  );
}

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

/** A phone screen starts with fewer offers: the list is one tap longer, the page much shorter. */
const offersFirst = () => (typeof window !== "undefined" && window.matchMedia("(max-width: 899px)").matches ? 4 : OFFERS_FIRST);

/**
 * The offers on the wallet's cards. `own`: the cards are his (with none held they are the suggested wallet's, and an
 * offer then names the bank's cards, never «على بطاقتك»).
 */
function Offers({ reply, byId, own }: { reply: WalletOffersReply; byId: Map<number, CreditCard>; own: boolean }) {
  const [category, setCategory] = useState<OfferCategory | null>(null);
  const [abroad, setAbroad] = useState(false);
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState(offersFirst);
  // Riyadh's date, to say how many days an offer has left.
  const today = useMemo(() => new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10), []);
  const { offers, sources, uncoveredBanksAr } = reply;
  const inside = offers.filter((o) => !isAbroad(o));
  const outside = offers.length - inside.length;
  const scope = abroad ? offers.filter(isAbroad) : inside;
  const categories = (Object.keys(OFFER_CATEGORY_AR) as OfferCategory[]).filter((c) => scope.some((o) => o.category === c));
  const list = filterOffers(offers, { category, abroad, query });
  const cardOnly = offers.filter((o) => o.cardOnly).length;
  const wide = useWide();
  const pick = (next: () => void) => {
    next();
    setShown(offersFirst());
  };

  return (
    <section className="mw-offers" aria-labelledby="mw-offers-title" data-testid="wallet-offers">
      <Part id="mw-offers-title" tab="offers" title="عروض على بطاقاتك" note={offers.length > 0 ? num(offers.length) : null} wide={wide}>
      {offers.length === 0 ? (
        <p className="mw-lead" data-testid="text-wallet-no-offers">
          ما قرأنا عروض {listAr(uncoveredBanksAr)} بعد. ما نعرض عرض ما وثّقناه.
        </p>
      ) : (
        <>
          <p className="mw-lead">{sources.map((s) => `${offersAr(s.count)} من ${s.titleAr}، بتاريخ ${formatDate(s.checkedAt)}`).join("؛ ")}.</p>
          {cardOnly > 0 ? (
            <p className="mw-verdict is-warn" data-testid="text-wallet-card-only">
              انتبه: {offersAr(cardOnly)} ما تسري بمحفظة الجوال. ادفع بالبطاقة نفسها.
            </p>
          ) : null}
          <div className="mw-offer-tools">
            <KSearch value={query} onChange={(v) => pick(() => setQuery(v))} placeholder="اسم المتجر أو الفندق" label="ابحث باسم المتجر" testId="input-wallet-offer-search" />
            <div className="k-chips" role="group" aria-label="نوع العرض">
              <KChip chosen={category == null} onClick={() => pick(() => setCategory(null))}>
                الكل
              </KChip>
              {categories.map((c) => (
                <KChip key={c} chosen={category === c} onClick={() => pick(() => setCategory(category === c ? null : c))} testId={`button-wallet-offers-${c}`}>
                  {OFFER_CATEGORY_AR[c]}
                </KChip>
              ))}
              {outside > 0 ? (
                <KChip
                  chosen={abroad}
                  onClick={() =>
                    pick(() => {
                      setAbroad(!abroad);
                      setCategory(null);
                    })
                  }
                  testId="button-wallet-offers-abroad"
                >
                  برا السعودية
                </KChip>
              ) : null}
            </div>
          </div>
          <p className="mw-basis">
            {offersAr(list.length)}
            {abroad ? " برا السعودية" : ""}، مرتّبة من أعلى خصم.
          </p>
          {/* 18 Nov 2026 (release A2): the same one-link tile as /offers, naming the card of his it is on. */}
          <ul className="ot-tiles">
            {list.slice(0, shown).map((o) => (
              <OfferTile
                key={o.id}
                offer={o}
                today={today}
                held={own ? o.cardIds.map((id) => byId.get(id)).filter((c): c is CreditCard => c != null) : []}
                where="my_wallet"
                onOpen={() => trackEvent("my_wallet_offer_open", { offer: o.id })}
              />
            ))}
          </ul>
          {list.length === 0 ? <p className="mw-lead">ما لقينا عرض بهذا الاسم على بطاقاتك.</p> : null}
          {list.length > shown ? (
            <KButton variant="secondary" block onClick={() => setShown(shown + OFFERS_MORE)} testId="button-wallet-offers-more">
              شوف {offersAr(Math.min(OFFERS_MORE, list.length - shown))} زيادة
            </KButton>
          ) : null}
          <details className="mw-fold">
            <summary>من وين العروض؟</summary>
            <p className="mw-basis">قرأناها من صفحة العروض عند البنك وتأكدنا من تاريخ كل عرض في صفحته. الشروط وطريقة الاستخدام في صفحة كل عرض عند البنك.{uncoveredBanksAr.length > 0 ? ` عروض ${listAr(uncoveredBanksAr)} ما قرأناها بعد.` : ""}</p>
          </details>
        </>
      )}
      </Part>
    </section>
  );
}

// ------------------------------------------------------------------ the page

export default function MyWalletPage() {
  // 20 Nov 2026 (Nasser, 18:12): one wallet in three parts, each with its own address: his cards (/my-wallet), his
  // spending against them (/my-wallet/spending) and his subscriptions (/my-wallet/subscriptions).
  const [, routeParams] = useRoute("/my-wallet/:part?");
  const [onHarvest] = useRoute(HARVEST);
  const [, go] = useLocation();
  // «حصادي» (/harvest) is the number and the plan; «محفظتي» (/my-wallet) is the cards; «خفّض فواتيرك» (first «اشتراكاتي») is a step of the plan.
  const part: "harvest" | "cards" | "subs" = onHarvest ? "harvest" : partOf(routeParams?.part) === "subs" ? "subs" : "cards";
  usePageMeta(
    part === "harvest"
      ? { title: "حصادي: كم ضاع عليك هالسنة، ووش تسوي | ريال+", description: "رقم واحد بالسنة على صرفك وبطاقاتك، وتحته خطتك مرتّبة من الأكبر ريالاً، خطوة خطوة." }
      : part === "subs"
        ? { title: "التزاماتي: كل اللي يتكرر عليك دفعه | ريال+", description: "اشتراكاتك وجوالك وفواتيرك والتزاماتك في مكان واحد: كم تطلع بالشهر والسنة، ووش الجاي في 14 يوم. بدون ربط بنكي." }
        : {
            title: "محفظتي: كم ترجع لك بطاقاتك مع بعض؟",
            description: "أضف البطاقات الائتمانية اللي معك وشوف كم ترجع لك مع بعض بالسنة بعد رسومها، وأي بطاقة تدفع فيها على كل نوع صرف، وعروض بطاقاتك.",
          },
  );
  const { data: all = [], isLoading: loadingCards } = useListCards({ limit: 250 });
  // Cards for companies are not a person's wallet.
  const cards = useMemo(() => all.filter((c) => !c.slug.endsWith("-business")), [all]);
  const byId = useMemo(() => new Map(cards.map((c) => [c.id, c])), [cards]);

  const [choice, setChoice] = useState<WalletChoice>(() => loadChoice());
  const [picking, setPicking] = useState(false);
  const [askOpen, setAskOpen] = useState(false);
  const addRef = useRef<HTMLButtonElement | null>(null);
  const { isSignedIn: signedIn, isLoaded: authLoaded } = useAuth();
  // The questions come first, once per browser; after «صمّم محفظتي» the page opens on the wallet.
  const [asking, setAsking] = useState(() => !loadAsked());
  // 17 Nov 2026 (loop 1): a first visit answers the 30-second entry; «عدّل» opens the detailed questions.
  const [quick, setQuick] = useState(() => !loadAsked());
  const [estimate, setEstimate] = useState(() => loadEstimate());
  // 17 Nov 2026 (design pass): focus mode while answering. Only the logo stays; the menus and the phone bar wait.
  useEffect(() => {
    // «اشتراكاتي» needs none of the wallet's answers, so it never waits behind the questions.
    document.documentElement.classList.toggle("rp-focus", asking && part !== "subs");
    return () => document.documentElement.classList.remove("rp-focus");
  }, [asking, part]);
  const [askFrom, setAskFrom] = useState(0);
  useEffect(() => saveChoice(choice), [choice]);
  const change = useCallback((next: Partial<WalletChoice>) => setChoice((c) => ({ ...c, ...next })), []);

  // «/my-wallet?add=12» from a card page («معك هذي البطاقة؟»): the card goes in, and the address is cleaned.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const add = Number(params.get("add"));
    if (!params.has("add")) return;
    if (Number.isSafeInteger(add) && add > 0) setChoice((c) => (c.ids.includes(add) || c.ids.length >= WALLET_MAX_CARDS ? c : { ...c, ids: [...c.ids, add] }));
    params.delete("add");
    const rest = params.toString();
    window.history.replaceState(null, "", `${window.location.pathname}${rest ? `?${rest}` : ""}`);
  }, []);

  // A stored card that left the catalogue is dropped once the catalogue is here (from his cards and his plan).
  useEffect(() => {
    if (cards.length === 0) return;
    setChoice((c) => (c.ids.every((id) => byId.has(id)) && c.plan.every((id) => byId.has(id)) ? c : { ...c, ids: c.ids.filter((id) => byId.has(id)), plan: c.plan.filter((id) => byId.has(id)) }));
  }, [cards.length, byId]);

  const total = effectiveTotal(choice);
  const heldIds = choice.ids;
  // 18 Nov 2026 (Architect's update): one request gives his own wallet and the one we suggest from it; with no cards
  // held, the wallet suggested from nothing. Asked once the questions are answered.
  const { state, reply, retry } = useHoldings(heldIds, total, choice.amounts, choice.pref, true, !asking, choice.compare === "islamic");
  // The server did not find a stored card: it leaves the wallet here too.
  const missing = reply?.missingIds.join(",") ?? "";
  useEffect(() => {
    if (!missing) return;
    const gone = new Set(missing.split(",").map(Number));
    setChoice((c) => (c.ids.some((id) => gone.has(id)) ? { ...c, ids: c.ids.filter((id) => !gone.has(id)) } : c));
  }, [missing]);
  const sug = reply?.suggested ?? null;
  const heldH = heldIds.length > 0 ? (reply?.holdings ?? null) : null;
  const sugH = sug?.holdings ?? null;
  // The parts under the result describe his own wallet; with no cards held, the one we suggest.
  const h = heldIds.length > 0 ? heldH : sugH;
  const ids = heldIds.length > 0 ? heldIds : (sug?.cardIds ?? []);
  const byCard = useMemo(() => new Map((h?.cards ?? []).map((r) => [r.cardId, r])), [h]);
  const roles = useMemo(() => walletRoles(h?.guide ?? []), [h]);
  // The cards that carry spend first, in the server's order, then the ones at rest; a card just added keeps its place
  // at the end until its figure arrives.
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

  // «معي بطاقات» on the home page: straight to adding them (once, when the catalogue has arrived).
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current || loadingCards) return;
    opened.current = true;
    const params = new URLSearchParams(window.location.search);
    if (!params.has("mine")) return;
    params.delete("mine");
    const rest = params.toString();
    window.history.replaceState(null, "", `${window.location.pathname}${rest ? `?${rest}` : ""}`);
    if (choice.ids.length === 0) setPicking(true);
    // Runs once, when the catalogue has arrived.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadingCards]);

  // The questions' last button reads «احسب حصادي», so it opens «حصادي» wherever they were answered: on «محفظتي»
  // (its tab on a first visit, an old link, «عدّل الأرقام») as on «حصادي» itself. The answers are stored before the
  // address changes, so the page reads them whichever way it is drawn next.
  // 25 Nov 2026 (the owner's path from the home page): the result opens where the questions were answered. «ابدأ
  // تصميم محفظتي» asks them on «محفظتي» and shows the wallet there; «حصادي» still shows its number.
  const openHarvest = (next: WalletChoice) => {
    saveChoice(next);
    // A new wallet is a new result to explain: the guide's second bubble shows again.
    resetGuide("wallet");
    window.scrollTo({ top: 0 });
  };
  const finishQuick = (q: Pick<WalletChoice, "ids" | "total" | "amounts" | "compare"> & { exact?: boolean }) => {
    clearDraft();
    const next: WalletChoice = { ...choice, ids: q.ids, total: q.total, amounts: q.amounts, pref: "best", compare: q.compare };
    setChoice(next);
    saveAsked();
    // His own numbers for each kind are not an estimate.
    saveEstimate(!q.exact);
    setEstimate(!q.exact);
    setAsking(false);
    trackEvent("wallet_finish", { total: q.total, cards: q.ids.length, quick: true });
    countHeldCards(q.ids);
    openHarvest(next);
  };
  const finish = (answers: Answers) => {
    clearDraft();
    saveEstimate(false);
    setEstimate(false);
    const spend = spendFrom(answers);
    const next: WalletChoice = { ...choice, total: spend.total, amounts: spend.amounts };
    setChoice(next);
    saveAsked();
    setAsking(false);
    trackEvent("wallet_finish", { total: spend.total, cards: choice.ids.length });
    countHeldCards(choice.ids);
    trackEvent("my_wallet_engineer", { total: spend.total, kinds: Object.keys(spend.amounts).length, pref: choice.pref, cards: choice.ids.length });
    openHarvest(next);
  };

  // The results follow the server's order (the card that carries most first) and wait for the catalogue.
  const rows = (h?.cards ?? []).map((r) => ({ r, card: byId.get(r.cardId) })).filter((x): x is { r: HeldResult; card: CreditCard } => x.card != null);
  const used = rows.filter(({ r }) => r.monthlySpend > 0);
  const idle = rows.filter(({ r }) => r.monthlySpend === 0);
  const opinion = useOpinion(heldIds, total, choice.amounts, choice.pref, heldIds.length > 0 ? (reply?.opinionAr ?? null) : null);
  const offers = useOffers(ids);
  const [tab, setTab] = useState<ExploreTab>("pay");
  const lounges = held.filter((c) => c.loungeAccess);
  const abroad = abroadFact(held);
  const mine = heldIds.length > 0 ? "محفظتك" : "المحفظة اللي نقترحها";
  const wide = useWide();
  // The card Rayyan's paragraph calls the strongest: the same rule as the engine's words (holdings-opinion.ts).
  const strongest = rows.length > 1 ? [...used].filter(({ r }) => r.rewardsSar > 0).sort((a, b) => b.r.rewardsSar - a.r.rewardsSar)[0] : undefined;
  const top = strongest && strongest.r.adds >= 0 ? strongest : null;
  const prefKind = h && choice.pref !== "best" ? (h.byKind.find((k) => k.kind === choice.pref) ?? null) : null;
  const resultKind = prefKind && prefKind.kind !== "cash" ? prefKind : null;

  // 18 Nov 2026: the result's three states, his cards («معك») and the cards we suggest («نقترح»), from one reply.
  const view = useMemo<ResultView | null>(() => {
    if (!reply || (heldIds.length > 0 ? !heldH : !sug)) return null;
    const { state: at, gapFirst } = resultState(sug, heldIds.length);
    const heldById = new Map((heldH?.cards ?? []).map((r) => [r.cardId, r]));
    const sugById = new Map((sugH?.cards ?? []).map((r) => [r.cardId, r]));
    const costs = new Map((sug?.costly ?? []).map((c) => [c.cardId, c.costs]));
    const heldRoles = walletRoles(heldH?.guide ?? []);
    const sugRoles = walletRoles(sugH?.guide ?? []);
    const place = new Map((heldH?.cards ?? []).map((r, i) => [r.cardId, i]));
    const mineCards = heldIds
      .map((id) => byId.get(id))
      .filter((c): c is CreditCard => c != null)
      .sort((a, b) => (place.get(a.id) ?? 1000) - (place.get(b.id) ?? 1000));
    const planIds = heldIds.length > 0 ? (sug?.added ?? []).map((a) => a.cardId) : (sug?.cardIds ?? []);
    return {
      state: at,
      gapFirst,
      held: mineCards.map((card) => ({ card, r: heldById.get(card.id), costs: costs.get(card.id) ?? null, role: heldRoles.get(card.id) })),
      plan: planIds
        .map((id) => byId.get(id))
        .filter((c): c is CreditCard => c != null)
        .map((card) => ({ card, r: sugById.get(card.id), role: sugRoles.get(card.id) })),
      heldH,
      sugH,
      heldNet: heldIds.length > 0 ? (sug?.heldNet ?? heldH?.net ?? null) : null,
      sugNet: sug?.net ?? null,
      gap: sug?.gap ?? null,
    };
    // `heldIds` is a new array each render; its content is what matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reply, heldIds.join(","), byId, heldH, sug, sugH]);
  const planCount = view?.plan.length ?? 0;
  const today = riyadhToday();
  const fineOffers = offers && heldIds.length > 0 && offers.offers.length > 0 ? { list: [...offers.offers].sort((a, b) => a.endsAt.localeCompare(b.endsAt)).slice(0, 4), today, heldOf: (o: WalletOffer) => o.cardIds.map((id) => byId.get(id)).filter((c): c is CreditCard => c != null) } : null;

  // The card that carries his online payments, for «ادفعها من محفظتك» on «اشتراكاتي».
  const payLine = heldIds.length > 0 ? (heldH?.guide.find((g) => g.category === "online") ?? null) : null;
  const payCard = payLine ? byId.get(payLine.cardId) : undefined;
  const editNumbers = () => {
    setQuick(false);
    setAskFrom(estimate ? 0 : DONE_STEP);
    setAsking(true);
  };

  if (part === "subs") {
    return (
      <>
        {/* 26 Nov 2026: «التزاماتي» takes the place of «خفّض فواتيرك» here (components/rp/commitments.tsx). */}
        <Commitments
          pay={payLine && payCard ? { cardId: payCard.id, name: shortCardName(payCard.nameAr, payCard.bank?.slug), ratePct: payLine.ratePct } : null}
          cards={heldIds.flatMap((id) => {
            const c = byId.get(id);
            return c ? [{ id: c.id, name: shortCardName(c.nameAr, c.bank?.slug), annualFee: c.annualFee ?? null }] : [];
          })}
        />
      </>
    );
  }

  return (
    <>
      {asking && quick ? (
        <div className="k k-page" data-testid="wallet-ask">
          <KPageHeader title={part === "cards" ? "خلنا نصمّم محفظتك" : "خلنا نحسب حصادك"} line="أربع خطوات، وبدون رقم بطاقة." />
          <QuickEntry cards={cards} initialIds={choice.ids} onDone={finishQuick} onDetailed={() => setQuick(false)} doneLabel={part === "cards" ? "صمّم محفظتي" : "احسب حصادي"} />
          <GuideBubble id="spend" when title="خلنا نبدأ بصرفك">
            <p>كم تدفع تقريباً في شهر عادي على المقاضي، البنزين، المطاعم وغيرها؟ تقديرك يكفي.</p>
            <p>البطاقة المناسبة لك تعتمد على وين تصرف ووش يهمك، وعشان كذا نستخدم إجاباتك عشان نقترح لك محفظة تناسبك.</p>
          </GuideBubble>
        </div>
      ) : asking ? (
        <section className="rp-shell-band mw-band mw-ask">
          <div className="rp-container mw-ask-inner">
            <Breadcrumbs crumbs={[{ label: "محفظتي" }]} tone="onDark" />
            <h1>خلنا نحسب حصادك</h1>
            <Questions
              choice={choice}
              held={choice.ids.map((id) => byId.get(id)).filter((c): c is CreditCard => c != null)}
              start={askFrom}
              onPref={(pref) => change({ pref })}
              onPick={() => setPicking(true)}
              onFinish={finish}
            />
            <p className="mw-private">بدون رقم بطاقة.</p>
          </div>
        </section>
      ) : part === "harvest" ? (
        <Harvest
          total={total}
          estimate={estimate}
          onEdit={editNumbers}
          heldIds={heldIds}
          heldH={heldH}
          sug={sug}
          byId={byId}
          busy={state === "loading" || loadingCards}
          failed={state === "error"}
          onRetry={retry}
          offersCount={heldIds.length > 0 && offers ? offers.offers.length : null}
          onShare={sug ? () => void shareWallet(sug.net) : undefined}
          basisAr={reply && h ? basisAr(reply, h) : undefined}
          ask={
            heldIds.length > 0 && opinion && h ? (
              <button type="button" className="hv-ask" onClick={() => setAskOpen(true)} data-testid="button-wallet-ask-float">
                <RayyanFace size={28} /> اسأل ريال+
              </button>
            ) : null
          }
        />
      ) : (
        <WalletResult
          title="محفظتي"
          total={total}
          prefAr={choice.pref === "best" ? "" : `، وتبي ${KIND_AR[choice.pref]}`}
          ownCount={heldIds.length}
          onEditAnswers={() => {
            setQuick(false);
            setAskFrom(DONE_STEP);
            setAsking(true);
          }}
          estimate={estimate}
          onEditEstimate={() => {
            setQuick(false);
            setAskFrom(0);
            setAsking(true);
          }}
          view={view}
          kind={resultKind}
          kindWorthAr={resultKind ? worthAr(resultKind.sar, resultKind.sarHigh, resultKind.lowAr, resultKind.highAr) : undefined}
          busy={state === "loading" || loadingCards}
          failed={state === "error"}
          onRetry={retry}
          offers={fineOffers}
          onAdd={heldIds.length > 0 ? () => setPicking(true) : undefined}
          addRef={addRef}
          onOwn={heldIds.length === 0 ? () => setPicking(true) : undefined}
          save={
            sug && planCount > 0
              ? {
                  saved: choice.plan.length > 0 && sameIds(choice.plan, sug.cardIds),
                  // Head of Product's words §3: say where it is kept, honestly (this browser, until accounts open).
                  savedAr: ACCOUNTS_OPEN && signedIn ? "محفوظة في حسابك" : "محفوظة في هالجوال",
                  onSave: () => {
                    // «احفظها» keeps the plan; his own cards stay as they are (Architect's update §3).
                    change({ plan: sug.cardIds });
                    trackEvent("my_wallet_plan_save", { cards: sug.cardIds.length, held: heldIds.length });
                  },
                }
              : null
          }
        >
          {/* 3 and 4 of «محفظتي» (Nasser's builder prompt, 20 Nov 2026): where to use each card, then the perks, closed. */}
          {h && reply && rows.length > 0 ? (
            <>
              {view && heldIds.length > 0 && view.heldNet != null && view.sugNet != null ? <BeforeAfter heldNet={view.heldNet} sugNet={view.sugNet} heldH={view.heldH} sugH={view.sugH} byId={byId} /> : null}
              <section className="k-stack" aria-labelledby="wm-pay-t" data-testid="wallet-pay">
                <h2 id="wm-pay-t" className="k-section-title">
                  وين تستخدم كل بطاقة؟
                </h2>
                {/* 26 Nov 2026: at the till he types the place and reads the card (components/rp/pay-here.tsx). */}
                <PayHere guide={h.guide} byId={byId} />
                <ul className="ws-guide">
                  {h.guide
                    .filter((g) => g.monthly > 0)
                    .map((g) => {
                      const Icon = categoryIcon(g.category);
                      const card = byId.get(g.cardId);
                      return (
                        <li key={g.category}>
                          <span className="ws-guide-icon">{Icon ? <Icon aria-hidden /> : null}</span>
                          <span className="ws-guide-words">
                            <b>{g.categoryAr}</b>
                            <span>{card ? shortCardName(card.nameAr, card.bank.slug) : ""}</span>
                          </span>
                          {g.ratePct != null ? <span className="ws-guide-rate">{Number.isInteger(g.ratePct) ? g.ratePct : g.ratePct.toFixed(1)}%</span> : null}
                        </li>
                      );
                    })}
                </ul>
              </section>
              {/* 25 Nov 2026 (the owner's path): the offers on these cards, then, clearly apart, the next feature: his subscriptions. */}
              <KButton variant="secondary" block href="/offers" testId="link-wallet-offers">
                <Tag aria-hidden /> عروض بطاقاتي
              </KButton>
              {isGuest(authLoaded, signedIn) ? (
                <section className="wm-feature" aria-labelledby="wm-save-t" data-testid="wallet-save">
                  <p className="wm-feature-tag">
                    <Check size={16} aria-hidden /> لا تضيّع نتيجتك
                  </p>
                  <h2 id="wm-save-t">احفظ بطاقاتك بحساب مجاني</h2>
                  <p className="wm-feature-line">بدون حساب ما نحفظ أجوبتك، وتعيد الأسئلة كل مرة. احفظها الحين، وتنفتح لك «التزاماتي» و«صرفي» و«عروضي».</p>
                  <Link href={`/sign-up?redirect_url=${encodeURIComponent("/my-wallet")}`} className="wm-feature-btn" onClick={() => trackEvent("wallet_save_cards", {})} data-testid="link-wallet-save-cards">
                    احفظ بطاقاتي
                  </Link>
                  <Link href={`/sign-in?redirect_url=${encodeURIComponent("/my-wallet")}`} className="wm-feature-alt" data-testid="link-wallet-save-sign-in">
                    عندي حساب، سجّل دخولي
                  </Link>
                </section>
              ) : (
                <section className="wm-feature" aria-labelledby="wm-feature-t" data-testid="wallet-next">
                  <p className="wm-feature-tag">
                    <Repeat size={16} aria-hidden /> الخطوة الجاية
                  </p>
                  <h2 id="wm-feature-t">الخطوة الثانية: التزاماتك</h2>
                  <p className="wm-feature-line">عرفت كيف توزّع مشترياتك على بطاقاتك. أضف جوالك واشتراكاتك وفواتيرك في «التزاماتي»: نوريك مواعيدها ووين تدفع أقل، وبعدها تجتمع كلها مع صرفك في لوحة «صرفي».</p>
                  <Link href={SUBS} className="wm-feature-btn" onClick={() => trackEvent("wallet_add_subs", {})} data-testid="link-wallet-add-subs">
                    <Plus aria-hidden /> أضف اشتراكاتي
                  </Link>
                </section>
              )}
            </>
          ) : null}
        </WalletResult>
      )}

      {/* 18 Nov 2026 (loop 1.1, Nasser: «محفظتي… بطاقاتك… نقاطك… ويكون في شوب»): under his cards, his Riyal+ points and
          the shops, side by side on a computer. */}
      {part === "cards" && !asking && h && reply && rows.length > 0 ? (
        <div className={`rp-container mw-results${state === "loading" ? " is-busy" : ""}`} data-testid="wallet-results">
          <div id="mw-parts" className="mw-parts">
          <details className="mw-fold wm-perks" data-testid="wallet-perks">
          <summary>{heldIds.length > 0 ? "مزايا بطاقاتك" : "مزايا هذي البطاقات"}</summary>
          <section className="mw-perks" aria-labelledby="mw-perks-title">
            <Part id="mw-perks-title" tab="perks" title={heldIds.length > 0 ? "مزايا بطاقاتك" : "مزايا هذي البطاقات"} note={num(held.reduce((t, c) => t + c.travelBenefitsAr.length + c.insuranceBenefitsAr.length + c.benefitsAr.length, 0))} wide={wide}>
            {/* Three figures first, then one tile per card: its picture, two facts, and its first three benefits. */}
            <ul className="mw-perk-stats">
              <li className="is-lounge">
                <span className="mw-perk-icon" aria-hidden>
                  <Armchair size={26} />
                </span>
                <b>{lounges.length === 0 ? "ما فيه" : cardsAr(lounges.length)}</b>
                <span className="mw-perk-k">{lounges.length === 0 ? "بطاقة تدخّلك صالات المطارات" : "تدخّلك صالات المطارات"}</span>
              </li>
              <li className="is-abroad">
                <span className="mw-perk-icon" aria-hidden>
                  <Globe size={26} />
                </span>
                <b>{abroad == null ? "غير منشورة" : abroad.lowest === 0 ? "بدون رسوم" : formatPercent(abroad.lowest)}</b>
                <span className="mw-perk-k">{held.length === 1 || abroad == null ? "رسوم العملة برا السعودية" : "أقل رسوم عملة برا السعودية"}</span>
              </li>
              <li className="is-count">
                <span className="mw-perk-icon" aria-hidden>
                  <Gift size={26} />
                </span>
                <b>{num(held.reduce((t, c) => t + c.travelBenefitsAr.length + c.insuranceBenefitsAr.length + c.benefitsAr.length, 0))}</b>
                <span className="mw-perk-k">ميزة منشورة على بطاقاتك</span>
              </li>
            </ul>
            <ul className="mw-perk-cards">
              {held.map((c) => {
                const groups: [string, string[], typeof Plane][] = [
                  ["السفر", c.travelBenefitsAr, Plane],
                  ["التأمين والحماية", c.insuranceBenefitsAr, ShieldCheck],
                  ["مزايا ثانية", c.benefitsAr, Gift],
                ];
                const count = groups.reduce((t, [, list]) => t + list.length, 0);
                // The first benefit of each kind, then the rest in the bank's order: three on the tile.
                const firsts = groups.filter(([, list]) => list.length > 0).map(([, list, Icon]) => ({ text: list[0], Icon }));
                const rest = groups.flatMap(([, list, Icon]) => list.slice(1).map((text) => ({ text, Icon })));
                const top = [...firsts, ...rest].slice(0, 3);
                return (
                  <li key={c.id} className="mw-perk-card" data-testid={`wallet-perks-${c.slug}`}>
                    <div className="mw-perk-head">
                      <span className="mw-perk-art" aria-hidden>
                        <CardArt card={c} />
                      </span>
                      <div>
                        <h3>{shortCardName(c.nameAr, c.bank.slug)}</h3>
                        <p className="mw-card-bank">{bankNameAr(c.bank.slug, c.bank.nameAr)}</p>
                      </div>
                    </div>
                    <p className="mw-perk-tags">
                      <span className={c.loungeAccess ? "is-on" : undefined}>
                        <Armchair size={16} aria-hidden /> {c.loungeAccess ? `صالات: ${loungeAr(c)}` : "بدون صالات"}
                      </span>
                      <span>
                        <Globe size={16} aria-hidden /> {c.foreignTxFee == null ? "رسوم العملة برا غير منشورة" : c.foreignTxFee === 0 ? "بدون رسوم عملة برا" : `${formatPercent(c.foreignTxFee)} رسوم عملة برا`}
                      </span>
                    </p>
                    {top.length > 0 ? (
                      <ul className="mw-perk-top">
                        {top.map(({ text, Icon }) => (
                          <li key={text}>
                            <Icon size={18} aria-hidden />
                            <span>{text}</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="mw-lead">ما عندنا مزايا مسجّلة لها.</p>
                    )}
                    {count > top.length ? (
                      <details className="mw-fold mw-perk-all">
                        <summary>كل المزايا ({num(count)})</summary>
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
                      </details>
                    ) : null}
                    <p className="mw-perk-source">
                      {c.sourceUrl ? (
                        <a href={c.sourceUrl} target="_blank" rel="noopener">
                          المصدر: موقع البنك
                        </a>
                      ) : null}
                      <span>آخر تحديث عندنا: {formatDate(c.updatedAt)}</span>
                    </p>
                  </li>
                );
              })}
            </ul>
            </Part>
          </section>
          </details>
          </div>
          <p className="mw-disclaimer">{reply.disclaimerAr}</p>
        </div>
      ) : null}

      {/* «اسأل ريال+ عن محفظتك» left the page's flow (Nasser's builder prompt, 20 Nov 2026): one floating button on
          «حصادي» and «محفظتي» opens it. */}
      {!asking && heldIds.length > 0 && opinion && h ? (
        <>
          {part === "cards" ? (
            <button type="button" className="wm-ask" onClick={() => setAskOpen(true)} data-testid="button-wallet-ask-float">
              <RayyanFace size={28} /> اسأل ريال+
            </button>
          ) : null}
          <KSheet open={askOpen} onOpenChange={setAskOpen} title="اسأل ريال+ عن محفظتك">
            <RayyanBox
              opinion={opinion}
              say={{
                top,
                idle: idle.map(({ card }) => card),
                idleFees: h.idleFees,
                idlePaid: idle.filter(({ r }) => r.fee > 0).length,
              }}
            />
          </KSheet>
        </>
      ) : null}

      <GuideBubble id="wallet" when={part === "cards" && !asking && view != null && rows.length > 0} title="هذي البطاقات اللي تناسب صرفك">
        <p>الحين أوريك كيف تستخدمها في يومك: مثلاً أي بطاقة تدفع فيها للبنزين؟ وأي وحدة تخليها للمقاضي؟</p>
        <p>رتّبنا لك توصية لكل فئة، ومعها العروض اللي تقدر تستفيد منها على هذي البطاقات. وبعدها تقدر تعرف كيف توفّر في اشتراكاتك.</p>
      </GuideBubble>

      <CardPicker open={picking} onOpenChange={setPicking} openerRef={addRef} cards={cards} ids={choice.ids} onToggle={toggle} />
    </>
  );
}
