import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  getListMyCardsQueryKey,
  useAddMyCard,
  useListMyCards,
  usePlanWallet,
  useListCards,
  type CreditCard,
  type WalletPlan,
  type WalletPlanResponse,
  type WalletSize,
} from "@workspace/api-client-react";
import { useAuth } from "@clerk/react";
import { Check, ChevronLeft, Link2, Wallet } from "lucide-react";
import { Link, useLocation } from "wouter";
import { CompareBar } from "@/components/rp/compare-bar";
import { DataTable, NoticeBox, StatusChip, type DataColumn } from "@/components/rp/primitives";
import { ProductRow } from "@/components/rp/product-row";
import { QualifyBar } from "@/components/rp/qualify";
import { HiddenCards } from "@/components/rp/hidden-cards";
import { useEligibilityRequest } from "@/hooks/use-card-eligibility";
import { PageBand } from "@/components/rp/shell";
import { ToolLayout } from "@/components/rp/template";
import { ToolGuide } from "@/components/rp/tool-guide";
import { CardFan } from "@/components/rp/paper";
import "@/components/rp/tools.css";
import { SpendingFields, useSpendingProfile } from "@/components/rp/spending-form";
import { useCompare } from "@/hooks/use-compare";
import { useToast } from "@/hooks/use-toast";
import { trackEvent } from "@/lib/analytics";
import { copyText } from "@/lib/clipboard";
import { formatDate, formatPercent, formatSAR } from "@/lib/format";
import { latestUpdate } from "@/lib/travel";
import { parseWalletLink, serializeWalletLink } from "@/lib/wallet-link";
import { BandArt } from "@/components/rp/band-art";
import { notifyCardSaved } from "@/lib/weekly-email";
import { usePageMeta } from "@/lib/page-meta";

const SIZE_OPTIONS: { value: WalletSize; label: string }[] = [
  { value: "auto", label: "اختر لي العدد الأنسب" },
  { value: "two", label: "بطاقتان" },
  { value: "three", label: "ثلاث بطاقات" },
];

const VERDICT_TITLE: Record<WalletPlanResponse["verdict"], string> = {
  single: "بطاقة واحدة تكفيك",
  two: "محفظة من بطاقتين",
  three: "محفظة من ثلاث بطاقات",
  none: "لا يمكن تصميم محفظة بهذه البيانات",
};

type AssignmentRow = WalletPlan["assignments"][number] & { cardName: string };

const ASSIGNMENT_COLUMNS: DataColumn<AssignmentRow>[] = [
  { key: "category", header: "فئة الإنفاق", cell: (r) => <b>{r.labelAr}</b> },
  { key: "spend", header: "شهرياً", cell: (r) => formatSAR(r.monthlySpend) },
  { key: "card", header: "تدفع بها", cell: (r) => r.cardName },
  {
    key: "rate",
    header: "المعدل",
    cell: (r) =>
      r.effectiveRatePercent !== r.ratePercent
        ? `${formatPercent(r.ratePercent)} − رسوم عملات = ${formatPercent(r.effectiveRatePercent)}`
        : formatPercent(r.ratePercent),
  },
  { key: "yearly", header: "سنوياً", cell: (r) => <b className="tabular-nums">{formatSAR(r.yearlyValue)}</b> },
];

export default function WalletPlanner() {
  usePageMeta({ title: "صمّم محفظة بطاقاتك", description: "اختر بطاقتين أو ثلاثاً تكمّل بعضها، ونوزّع إنفاقك بينها لأعلى صافي قيمة سنوية." });
  // A shared link (`/wallet?salary=…&dining=…&size=two`) restores the wallet; the
  // query string is read once at mount so later edits flow state → URL only.
  const [restored] = useState(() => parseWalletLink(window.location.search));
  const spending = useSpendingProfile(restored.spend, restored.salary);
  const catalogue = useListCards({ limit: 100 });
  const [size, setSize] = useState<WalletSize>(restored.size);
  const [includeOwned, setIncludeOwned] = useState(false);
  const [, navigate] = useLocation();
  const { isSignedIn } = useAuth();
  const plan = usePlanWallet();
  const { cardIds, toggleCard, clearCards, replaceCards } = useCompare();
  const mutate = plan.mutate;
  const timer = useRef<number | undefined>(undefined);
  const tracked = useRef<unknown>(undefined);
  const qualify = useEligibilityRequest();
  // «أتأهل لها»: the server leaves out cards the visitor can't get (never one they already hold).
  const profile = useMemo(() => ({ ...spending.profile, eligibility: qualify.filter }), [spending.profile, qualify.filter]);
  const includeOwnedCards = Boolean(isSignedIn && includeOwned);

  const { salary, spend } = spending;
  const linkQuery = useMemo(() => serializeWalletLink({ salary, spend, size }), [salary, spend, size]);
  const untouchedQuery = useRef(serializeWalletLink(restored));
  const walletUrl = useMemo(() => {
    const url = new URL(window.location.href);
    url.search = linkQuery;
    url.hash = "";
    return url.toString();
  }, [linkQuery]);

  // Keep the address bar equal to the planned wallet so reloading, bookmarking or
  // copying it brings the same plan back. A visitor who has not touched the
  // planner keeps the clean `/wallet` URL.
  const syncLink = useCallback(() => {
    const current = window.location.search.replace(/^\?/, "");
    if (current === linkQuery) return;
    if (current === "" && linkQuery === untouchedQuery.current) return;
    navigate(`/wallet?${linkQuery}`, { replace: true });
  }, [linkQuery, navigate]);

  useEffect(() => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      mutate({ data: { profile, size, includeOwnedCards } });
      syncLink();
    }, 350);
    return () => window.clearTimeout(timer.current);
  }, [profile, size, includeOwnedCards, mutate, syncLink]);

  const planNow = () => {
    window.clearTimeout(timer.current);
    trackEvent("calculator_submitted", { calculator: "wallet" });
    mutate({ data: { profile, size, includeOwnedCards } });
    syncLink();
  };

  useEffect(() => {
    if (!plan.data || tracked.current === plan.data) return;
    tracked.current = plan.data;
    trackEvent("calculator_result_shown", { calculator: "wallet", verdict: plan.data.verdict });
  }, [plan.data]);

  const data = plan.data;
  const qualification = useMemo(() => new Map((data?.qualifications ?? []).map((q) => [q.cardId, q])), [data]);
  const shown = data?.recommended ?? null;
  const shownIds = shown?.cards.map((c) => c.card.id) ?? [];
  const walletCards: CreditCard[] = shown
    ? shown.cards.map((c) => c.card)
    : data?.verdict === "single" && data.singleBest
      ? [data.singleBest.card]
      : [];

  return (
    <div className="rp-tool">
      <PageBand art={<BandArt illus="wallet" />}
        updated={formatDate(latestUpdate(catalogue.data ?? []))}
        title="صمّم محفظتك"
        dek="بدل بطاقة واحدة لكل شيء: نوزّع إنفاقك على بطاقتين أو ثلاث، كلٌّ لما تكافئ عليه أكثر، ونحسب الصافي بعد كل الرسوم."
        crumbs={[{ label: "الحاسبات", href: "/calculators" }, { label: "صمّم محفظتك" }]}
      />
      <div className="rp-container py-8">
        <ToolLayout inputsTitle="راتبك وإنفاقك" resultTitle="محفظتك المقترحة" inputs={<>
            <p className="rp-dek">فصّل الفئات قدر الإمكان؛ توزيع الإنفاق هو ما يحدد دور كل بطاقة.</p>
            <SpendingFields state={spending} expanded />
            <fieldset className="mt-5">
              <legend className="text-[15px] font-semibold">كم بطاقة تريد؟</legend>
              <div className="mt-2 grid gap-px border border-[var(--rp-line)] bg-[var(--rp-line)]">
                {SIZE_OPTIONS.map((option) => (
                  <label
                    key={option.value}
                    className={`flex min-h-11 cursor-pointer items-center gap-3 px-3 text-[15px] ${size === option.value ? "bg-[var(--rp-green-50)] font-semibold" : "bg-white"}`}
                  >
                    <input
                      type="radio"
                      name="wallet-size"
                      value={option.value}
                      data-testid={`radio-wallet-size-${option.value}`}
                      checked={size === option.value}
                      onChange={() => setSize(option.value)}
                      className="h-4 w-4 accent-[var(--rp-green-600)]"
                    />
                    {option.label}
                  </label>
                ))}
              </div>
            </fieldset>
            {isSignedIn ? (
              <label className="mt-4 flex min-h-11 items-center gap-3 text-[15px]">
                <input
                  type="checkbox"
                  data-testid="checkbox-wallet-owned"
                  checked={includeOwned}
                  onChange={(e) => setIncludeOwned(e.currentTarget.checked)}
                  className="h-4 w-4 accent-[var(--rp-green-600)]"
                />
                قيّم محفظتي الحالية (بطاقاتي المحفوظة)
              </label>
            ) : (
              <p className="mt-4 text-[13px] leading-6 text-[var(--rp-ink-500)]">
                سجّل الدخول وأضف بطاقاتك في «محفظتي» لنقيّم محفظتك الحالية ونقترح الإضافة الأنسب.
              </p>
            )}
            <button
              type="button"
              data-testid="button-plan-wallet"
              className="btn-primary mt-4 w-full"
              onClick={planNow}
              disabled={plan.isPending}
            >
              {plan.isPending ? "جاري التصميم…" : "صمّم المحفظة"}
            </button>
          </>} result={<div className="min-w-0">
            <p className="rp-dek">{data?.profileSummaryAr || "تظهر المحفظة تلقائياً بعد إدخال أرقامك."}</p>
            <div className="mt-4">
              <QualifyBar
                scope="المحفظة"
                hiddenCount={data?.hiddenCount ?? null}
                pending={plan.isPending}
                showHidden={qualify.showHidden}
                onShowHiddenChange={qualify.setShowHidden}
              />
            </div>

            {plan.isError && (
              <div className="mt-5">
                <NoticeBox tone="error">تعذر تصميم المحفظة. عدّل أحد المدخلات أو حاول مرة أخرى.<button type="button" className="btn-outline mt-3" onClick={planNow}>إعادة المحاولة</button></NoticeBox>
              </div>
            )}

            {!data && plan.isPending && (
              <div className="mt-5 space-y-4" aria-busy="true">
                {[1, 2].map((item) => (
                  <div key={item} className="h-64 animate-pulse bg-[var(--rp-surface-2)]" />
                ))}
              </div>
            )}

            {data && (
              <div className={plan.isPending ? "opacity-60" : ""}>
                {shown && <CardFan caption="البطاقة المخصصة لكل فئة حسب المحرك" picks={shown.cards.flatMap(({ card }) => {
                  const assignments = shown.assignments.filter(a => a.cardId === card.id && a.monthlySpend > 0);
                  return assignments.length ? [{ category: assignments.map(a => a.labelAr).join("، "), card }] : [];
                })} />}
                {!shown && data.singleBest && <CardFan picks={[{ category: "لإنفاقك الشهري", card: data.singleBest.card }]} />}
                <section
                  data-testid="wallet-verdict"
                  data-verdict={data.verdict}
                  className="mt-5"
                >
                  {/* 1. The decision and the cards, before any explanation. */}
                  <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
                    <h3 className="text-[24px] font-bold leading-tight md:text-[28px]">{VERDICT_TITLE[data.verdict]}</h3>
                    {(shown || data.singleBest) && (
                      <p className="text-[15px] text-[var(--rp-ink-500)]">
                        صافي سنوي{" "}
                        <b
                          data-testid="wallet-net-value"
                          className={`text-[28px] font-bold leading-none tabular-nums ${(shown?.netValue ?? data.singleBest?.netValue ?? 0) < 0 ? "text-[var(--rp-red-600)]" : "text-[var(--rp-green-700)]"}`}
                        >
                          {formatSAR(shown ? shown.netValue : data.singleBest!.netValue)}
                        </b>
                      </p>
                    )}
                  </div>

                  {data.verdict === "single" && data.singleBest && (
                    <div className="mt-4" data-testid="wallet-single-card">
                      <ProductRow card={data.singleBest.card} variant="compact" qualification={qualification.get(data.singleBest.card.id)} isCompared={cardIds.includes(data.singleBest.card.id)} onCompareToggle={toggleCard} />
                    </div>
                  )}

                  {shown && (
                    <div className="mt-4 space-y-4" data-testid="wallet-cards">
                      {shown.cards.map((item, index) => (
                        <article key={item.card.id} data-testid={`wallet-card-${index + 1}`}>
                          <div className="flex flex-wrap items-center justify-between gap-3 border border-b-0 border-[var(--rp-line)] bg-[var(--rp-surface-2)] px-4 py-3">
                            <div className="flex items-center gap-3">
                              <Wallet className="h-5 w-5 text-[var(--rp-green-700)]" aria-hidden />
                              <StatusChip tone="green">{item.roleAr}</StatusChip>
                            </div>
                            <p className="text-[15px] tabular-nums">
                              <span className="text-[var(--rp-ink-500)]">صافي</span>{" "}
                              <b className={item.netValue < 0 ? "text-[var(--rp-red-600)]" : ""}>{formatSAR(item.netValue)}</b>
                            </p>
                          </div>
                          <ProductRow card={item.card} variant="compact" qualification={qualification.get(item.card.id)} isCompared={cardIds.includes(item.card.id)} onCompareToggle={toggleCard} />
                        </article>
                      ))}
                    </div>
                  )}

                  {/* 2. One short explanation; everything else waits behind «التفاصيل». */}
                  <div className="mt-4 border border-[var(--rp-line)] bg-[var(--rp-surface-2)] p-4">
                    {shown && data.singleBest && data.gainOverSingle != null ? (
                      <p data-testid="wallet-gain" className="text-[15px] leading-7">
                        {data.gainOverSingle > 0 ? (
                          <>
                            أكثر بـ<b className="tabular-nums">{formatSAR(data.gainOverSingle)}</b> سنوياً من أفضل بطاقة واحدة ({data.singleBest.card.nameAr}).
                          </>
                        ) : (
                          <>لا تزيد عن أفضل بطاقة واحدة ({data.singleBest.card.nameAr})؛ الرسوم الإضافية تلتهم الفرق.</>
                        )}
                      </p>
                    ) : (
                      data.reasonsAr[0] && <p className="text-[15px] leading-7">{data.reasonsAr[0]}</p>
                    )}
                    {shown && (
                      <dl className="mt-3 grid grid-cols-3 gap-px border border-[var(--rp-line)] bg-[var(--rp-line)] text-[15px]">
                        {[
                          ["المكافآت", formatSAR(shown.yearlyRewards)],
                          ["الرسوم", shown.totalFees === 0 ? "بدون رسوم" : formatSAR(shown.totalFees)],
                          ["رسوم العملات", shown.totalForeignTxCost === 0 ? "لا شيء" : formatSAR(shown.totalForeignTxCost)],
                        ].map(([label, value]) => (
                          <div key={label} className="bg-white p-3">
                            <dt className="text-[13px] text-[var(--rp-ink-500)]">{label}</dt>
                            <dd className="font-bold tabular-nums">{value}</dd>
                          </div>
                        ))}
                      </dl>
                    )}
                    {(shown || data.reasonsAr.length > 1) && (
                      <details className="rp-expander mt-3" data-testid="wallet-details">
                        <summary data-testid="button-wallet-details">التفاصيل: لماذا هذه التركيبة وأي بطاقة لكل فئة</summary>
                        <div className="pt-3">
                          {[...data.reasonsAr, ...(shown?.reasonsAr ?? [])].length > 0 && (
                            <ul className="space-y-1 text-[14px] text-[var(--rp-ink-700)]">
                              {[...data.reasonsAr, ...(shown?.reasonsAr ?? [])].map((reason) => (
                                <li key={reason} className="flex gap-2">
                                  <Check className="mt-1 h-4 w-4 shrink-0 text-[var(--rp-green-700)]" aria-hidden />
                                  <span>{reason}</span>
                                </li>
                              ))}
                            </ul>
                          )}
                          {shown && (
                            <div className="mt-4" data-testid="wallet-assignments">
                              <DataTable
                                caption="أي بطاقة تستخدم لكل فئة؟"
                                columns={ASSIGNMENT_COLUMNS}
                                rows={shown.assignments.map((a) => ({
                                  ...a,
                                  cardName: shown.cards.find((c) => c.card.id === a.cardId)?.card.nameAr ?? "",
                                }))}
                                rowKey={(r) => r.category}
                              />
                            </div>
                          )}
                        </div>
                      </details>
                    )}
                  </div>
                </section>

                {walletCards.length > 0 && (
                  <KeepWallet cards={walletCards} walletUrl={walletUrl} onBeforeCopy={syncLink} />
                )}

                <AlternativesStrip data={data} size={size} onSize={setSize} />
                {qualify.showHidden && (
                  <HiddenCards
                    items={data.hiddenCards.map((card) => ({ card, qualification: qualification.get(card.id) }))}
                    cardIds={cardIds}
                    onCompareToggle={toggleCard}
                  />
                )}
                {data.current && <CurrentWallet current={data.current} />}

                {data.milesCards.length > 0 && (
                  <div className="mt-5" data-testid="notice-wallet-miles">
                    <NoticeBox>
                      بطاقات الأميال ({data.milesCards.map((c) => c.nameAr).join("، ")}) لا تدخل في الحساب لأن قيمة الميل بالريال غير منشورة. قارنها بنفسك إن كنت تجمع الأميال.
                    </NoticeBox>
                  </div>
                )}
                {data.excludedUnknownCount > 0 && (
                  <p className="mt-3 text-[13px] text-[var(--rp-ink-500)]">
                    استُبعدت {data.excludedUnknownCount} بطاقة لأن رسومها أو مكافآتها غير معلنة بالكامل.
                  </p>
                )}
                <p className="mt-5 text-[13px] leading-6 text-[var(--rp-ink-500)]">{data.disclaimerAr}</p>
              </div>
            )}

            <nav className="mt-10 flex flex-wrap gap-5 border-t border-[var(--rp-line)] pt-5 text-[15px] font-semibold">
              {shownIds.length >= 2 && (
                <Link
                  href={`/cards/compare?ids=${shownIds.join(",")}`}
                  data-testid="link-wallet-compare"
                  onClick={() => replaceCards(shownIds)}
                >
                  قارن بطاقات المحفظة جنباً إلى جنب
                  <ChevronLeft className="inline h-4 w-4" aria-hidden />
                </Link>
              )}
              <Link href="/best-card" data-testid="link-wallet-best-card">
                أريد بطاقة واحدة فقط
                <ChevronLeft className="inline h-4 w-4" aria-hidden />
              </Link>
              <Link href="/cards">
                تصفح كل البطاقات
                <ChevronLeft className="inline h-4 w-4" aria-hidden />
              </Link>
            </nav>
          </div>} />
        <ToolGuide kind="wallet" />
      </div>

      <CompareBar ids={cardIds} onClear={clearCards} onRemove={(id) => toggleCard(id, false)} />
    </div>
  );
}

const ADDED_COPY: Record<number, string> = {
  1: "أُضيفت بطاقة واحدة إلى محفظتي",
  2: "أُضيفت بطاقتان إلى محفظتي",
  3: "أُضيفت ثلاث بطاقات إلى محفظتي",
};

/**
 * «احتفظ بهذه المحفظة»: copy the shareable link, and (signed in) add every wallet
 * card to «محفظتي» through the existing POST /me/cards — one request per card the
 * visitor does not own yet; a 409 means it was already there.
 */
function KeepWallet({ cards, walletUrl, onBeforeCopy }: { cards: CreditCard[]; walletUrl: string; onBeforeCopy: () => void }) {
  const { toast } = useToast();
  const { isLoaded, isSignedIn } = useAuth();
  const { data: mine } = useListMyCards({ query: { enabled: !!isSignedIn, queryKey: getListMyCardsQueryKey() } });
  const addMyCard = useAddMyCard();
  const [copied, setCopied] = useState(false);
  const [adding, setAdding] = useState(false);
  const copiedTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(copiedTimer.current), []);

  const ownedIds = new Set((mine ?? []).map((m) => m.cardId));
  const missing = cards.filter((card) => !ownedIds.has(card.id));
  const ownedCount = cards.length - missing.length;

  const copyLink = async () => {
    onBeforeCopy();
    const ok = await copyText(walletUrl);
    if (ok) {
      setCopied(true);
      window.clearTimeout(copiedTimer.current);
      copiedTimer.current = window.setTimeout(() => setCopied(false), 2500);
      toast({ description: "تم نسخ رابط المحفظة. افتحه لاحقاً أو أرسله لمن تريد." });
    } else {
      toast({ variant: "destructive", description: "تعذر النسخ تلقائياً؛ انسخ الرابط من شريط العنوان." });
    }
  };

  const addAll = async () => {
    setAdding(true);
    let added = 0;
    let failedName: string | null = null;
    for (const card of missing) {
      try {
        await addMyCard.mutateAsync({ data: { cardId: card.id } });
        added += 1;
      } catch (error) {
        if ((error as { status?: unknown } | null)?.status === 409) continue; // already in «محفظتي»
        failedName = card.nameAr;
        break;
      }
    }
    setAdding(false);
    if (added > 0) notifyCardSaved();
    if (failedName) {
      toast({
        variant: "destructive",
        description: added > 0 ? `${ADDED_COPY[added]}، وتعذر إضافة ${failedName}؛ حاول مرة أخرى.` : `تعذر إضافة ${failedName} إلى محفظتي؛ حاول مرة أخرى.`,
      });
    } else {
      toast({ description: added > 0 ? ADDED_COPY[added] ?? `أُضيفت ${added} بطاقات إلى محفظتي` : "بطاقات هذه المحفظة في محفظتك بالفعل" });
    }
  };

  return (
    <section className="mt-8 border border-[var(--rp-line)] p-4 md:p-5" data-testid="wallet-keep">
      <h3 className="text-[17px] font-bold">احتفظ بهذه المحفظة</h3>
      <p className="mt-2 text-[15px] leading-7 text-[var(--rp-ink-700)]">
        الرابط يحفظ راتبك وتوزيع إنفاقك وعدد البطاقات؛ افتحه لاحقاً أو أرسله لمن تريد فتعود المحفظة نفسها.
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button type="button" className="btn-outline btn-sm inline-flex items-center gap-2" onClick={copyLink} data-testid="button-wallet-copy-link">
          {copied ? <Check className="h-4 w-4 text-[var(--rp-green-700)]" aria-hidden /> : <Link2 className="h-4 w-4" aria-hidden />}
          {copied ? "تم نسخ الرابط" : "انسخ رابط هذه المحفظة"}
        </button>
        {/* The sign-in / add slot waits for Clerk so a signed-in visitor never sees a sign-in prompt flash. */}
        {!isLoaded ? null : isSignedIn ? (
          missing.length > 0 ? (
            <button type="button" className="btn-primary btn-sm inline-flex items-center gap-2" onClick={addAll} disabled={adding} data-testid="button-wallet-add-cards">
              <Wallet className="h-4 w-4" aria-hidden />
              {adding ? "جاري الإضافة…" : cards.length === 1 ? "أضف هذه البطاقة إلى محفظتي" : "أضف هذه البطاقات إلى محفظتي"}
            </button>
          ) : (
            <p className="text-[15px]" data-testid="wallet-cards-owned">
              بطاقات هذه المحفظة في محفظتك بالفعل.{" "}
              <Link href="/account/cards" className="font-semibold" data-testid="link-wallet-my-cards">
                افتح محفظتي
                <ChevronLeft className="inline h-4 w-4" aria-hidden />
              </Link>
            </p>
          )
        ) : (
          <Link href={`/sign-in?redirect_url=${encodeURIComponent(walletUrl)}`} className="text-[15px] font-semibold" data-testid="link-wallet-sign-in">
            سجّل الدخول لإضافة البطاقات إلى محفظتي
            <ChevronLeft className="inline h-4 w-4" aria-hidden />
          </Link>
        )}
      </div>
      {isSignedIn && missing.length > 0 && ownedCount > 0 && (
        <p className="mt-2 text-[13px] text-[var(--rp-ink-500)]">
          {ownedCount} من {cards.length} في محفظتك بالفعل؛ نضيف الباقي فقط.
        </p>
      )}
    </section>
  );
}

function AlternativesStrip({ data, size, onSize }: { data: WalletPlanResponse; size: WalletSize; onSize: (s: WalletSize) => void }) {
  const rows: { key: WalletSize; label: string; value: number | null; names: string }[] = [
    { key: "auto", label: "أفضل بطاقة واحدة", value: data.singleBest?.netValue ?? null, names: data.singleBest?.card.nameAr ?? "" },
    { key: "two", label: "أفضل بطاقتين", value: data.alternatives.two?.netValue ?? null, names: names(data.alternatives.two) },
    { key: "three", label: "أفضل ثلاث بطاقات", value: data.alternatives.three?.netValue ?? null, names: names(data.alternatives.three) },
  ];
  if (rows.every((r) => r.value == null)) return null;
  return (
    <section className="mt-8" data-testid="wallet-alternatives">
      <h3 className="text-[17px] font-bold">الصافي السنوي حسب عدد البطاقات</h3>
      <div className="mt-3 divide-y divide-[var(--rp-line)] border border-[var(--rp-line)]">
        {rows.map((row) => (
          <div key={row.key} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 text-[15px]">
            <div className="min-w-0">
              <p className="font-semibold">
                {row.label}
                {row.key !== "auto" && row.key === size && <span className="text-[var(--rp-green-700)]"> · المعروضة</span>}
              </p>
              <p className="truncate text-[13px] text-[var(--rp-ink-500)]">{row.value == null ? "لا توجد تركيبة مجدية بهذا العدد" : row.names}</p>
            </div>
            {row.value == null ? (
              <span className="text-[13px] text-[var(--rp-ink-500)]">—</span>
            ) : row.key === "auto" || row.key === size ? (
              <b className="tabular-nums">{formatSAR(row.value)}</b>
            ) : (
              <button type="button" className="font-bold tabular-nums underline underline-offset-4" onClick={() => onSize(row.key)} data-testid={`button-wallet-show-${row.key}`}>
                {formatSAR(row.value)}
              </button>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}

const names = (p: WalletPlan | null | undefined) => (p ? p.cards.map((c) => c.card.nameAr).join(" + ") : "");

function CurrentWallet({ current }: { current: NonNullable<WalletPlanResponse["current"]> }) {
  return (
    <section className="mt-8 border border-[var(--rp-line)] p-4 md:p-5" data-testid="wallet-current">
      <h3 className="text-[17px] font-bold">محفظتك الحالية</h3>
      {current.wallet ? (
        <>
          <p className="mt-2 text-[15px] leading-7">
            بطاقاتك ({names(current.wallet)}) تحقق معاً صافي <b className="tabular-nums">{formatSAR(current.wallet.netValue)}</b> سنوياً بهذا الإنفاق.
          </p>
          {current.bestAddition ? (
            <p className="mt-2 text-[15px] leading-7" data-testid="wallet-best-addition">
              أفضل إضافة: <b>{current.bestAddition.card.nameAr}</b> ترفع الصافي بـ<b className="tabular-nums">{formatSAR(current.bestAddition.gain)}</b> سنوياً إلى {formatSAR(current.bestAddition.wallet.netValue)}.
            </p>
          ) : (
            <p className="mt-2 text-[15px] leading-7 text-[var(--rp-green-700)]">لا تحتاج بطاقة إضافية؛ لا توجد إضافة تزيد الصافي بما يستحق رسومها.</p>
          )}
        </>
      ) : (
        <p className="mt-2 text-[15px] leading-7 text-[var(--rp-ink-700)]">لم نجد بطاقات محفوظة يمكن تقييمها. أضف بطاقاتك من «محفظتي» أولاً.</p>
      )}
      {current.unvaluedCards.length > 0 && (
        <p className="mt-2 text-[13px] text-[var(--rp-ink-500)]">
          لم تُقيَّم: {current.unvaluedCards.map((c: CreditCard) => c.nameAr).join("، ")} (أميال أو بيانات غير معلنة).
        </p>
      )}
    </section>
  );
}
