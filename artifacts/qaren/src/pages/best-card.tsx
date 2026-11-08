import { useEffect, useMemo, useRef, useState } from "react";
import { useListCards, useRecommendCards } from "@workspace/api-client-react";
import { Check, ChevronLeft } from "lucide-react";
import { Link } from "wouter";
import { CompareBar } from "@/components/rp/compare-bar";
import { CardRender, NoticeBox } from "@/components/rp/primitives";
import { ProductRow } from "@/components/rp/product-row";
import { PageBand } from "@/components/rp/shell";
import { ToolLayout } from "@/components/rp/template";
import { ToolGuide } from "@/components/rp/tool-guide";
import { Receipt } from "@/components/rp/paper";
import "@/components/rp/tools.css";
import { SpendingFields, useSpendingProfile } from "@/components/rp/spending-form";
import { useCompare } from "@/hooks/use-compare";
import { useEligibilityRequest } from "@/hooks/use-card-eligibility";
import { QualifyBar } from "@/components/rp/qualify";
import { HiddenCards } from "@/components/rp/hidden-cards";
import { formatDate, formatSAR } from "@/lib/format";
import { latestUpdate } from "@/lib/travel";
import { parseWalletLink, serializeWalletLink } from "@/lib/wallet-link";
import { trackEvent } from "@/lib/analytics";
import { motion, useReducedMotion } from "framer-motion";
import { motionTiming } from "@/lib/motion";
import { BandArt } from "@/components/rp/band-art";
import { usePageMeta } from "@/lib/page-meta";

export default function BestCardCalculator() {
  usePageMeta({ title: "حاسبة أفضل بطاقة ائتمانية لإنفاقك", description: "أدخل إنفاقك الشهري واعرف البطاقة التي تعطيك أعلى صافي قيمة سنوية بعد الرسوم." });
  const reducedMotion = useReducedMotion();
  const [restored] = useState(() => parseWalletLink(window.location.search));
  const spending = useSpendingProfile(restored.spend, restored.salary);
  const catalogue = useListCards({ limit: 250 });
  const untouched = useRef(serializeWalletLink(restored));
  const linkQuery = serializeWalletLink({ salary: spending.salary, spend: spending.spend, size: "auto" });
  const qualify = useEligibilityRequest();
  // «أتأهل لها» travels with the request so cards the visitor can't get are dropped before ranking.
  const spendingProfile = useMemo(
    () => ({ ...spending.profile, eligibility: qualify.filter }),
    [spending.profile, qualify.filter],
  );
  const recommend = useRecommendCards();
  const { cardIds, toggleCard, clearCards } = useCompare();
  const mutate = recommend.mutate;
  const timer = useRef<number | undefined>(undefined);
  const trackedResult = useRef<unknown>(undefined);
  // Phones scroll 17 screens for 10 full result blocks: the top 3 open, the rest behind one button.
  const [showAll, setShowAll] = useState(false);
  const TOP = 3;
  // The mutation drops its data while a new request runs; hold the last ranking and dim it until the next arrives.
  const [held, setHeld] = useState(recommend.data);
  useEffect(() => { if (recommend.data) setHeld(recommend.data); }, [recommend.data]);
  const data = recommend.data ?? held;

  useEffect(() => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      mutate({ data: spendingProfile });
      if (window.location.search || linkQuery !== untouched.current) window.history.replaceState(null, "", `/best-card?${linkQuery}`);
    }, 350);
    return () => window.clearTimeout(timer.current);
  }, [spendingProfile, mutate, linkQuery]);
  const calculateNow = () => {
    window.clearTimeout(timer.current);
    trackEvent("calculator_submitted", { calculator: "best_card" });
    mutate({ data: spendingProfile });
  };

  useEffect(() => {
    if (!recommend.data || trackedResult.current === recommend.data) return;
    trackedResult.current = recommend.data;
    trackEvent("calculator_completed", {
      calculator: "best_card",
      result_count: recommend.data.results.length,
    });
  }, [recommend.data]);

  return (
    <div className="rp-tool">
      <PageBand art={<BandArt illus="calc" />}
        updated={formatDate(latestUpdate(catalogue.data ?? []))}
        title="حاسبة أفضل بطاقة لك"
        dek="أدخل راتبك وإنفاقك الشهري، ونرتّب البطاقات حسب صافي المكافآت السنوية بعد خصم الرسوم."
        crumbs={[
          { label: "الحاسبات", href: "/calculators" },
          { label: "أفضل بطاقة لك" },
        ]}
      />

      <div className="rp-container py-8">
        <ToolLayout inputsTitle="راتبك وإنفاقك" resultTitle="البطاقات الأنسب لإنفاقك" inputs={<>
            <p className="rp-dek">استخدم متوسطاً شهرياً قريباً من كشوفك الفعلية.</p>
              <SpendingFields state={spending} />
              <div>
              <button
                type="button"
                data-testid="button-calculate-recommendations"
                className="btn-primary mt-4 w-full"
                onClick={calculateNow}
                disabled={recommend.isPending}
              >
                {recommend.isPending ? "جاري الحساب…" : "حدّث النتائج"}
              </button>
            </div>
          </>} result={<div className={`min-w-0 transition-opacity ${recommend.isPending && data ? "opacity-60" : ""}`} aria-busy={recommend.isPending || undefined}>
            <p className="rp-dek">{
                data?.profileSummaryAr ||
                "تظهر النتائج تلقائياً بعد إدخال أرقامك."
              }</p>
            <div className="mt-4">
              <QualifyBar
                scope="الترتيب"
                hiddenCount={data?.hiddenCount ?? null}
                pending={recommend.isPending}
                showHidden={qualify.showHidden}
                onShowHiddenChange={qualify.setShowHidden}
              />
            </div>

            {recommend.isError && (
              <div className="mt-5">
                <NoticeBox tone="error">
                  تعذر حساب التوصيات. عدّل أحد المدخلات أو حاول مرة أخرى.
                  <button type="button" className="btn-outline mt-3" onClick={calculateNow}>إعادة المحاولة</button>
                </NoticeBox>
              </div>
            )}

            {!data && recommend.isPending && (
              <div className="mt-5 space-y-4" aria-busy="true">
                {[1, 2, 3].map((item) => (
                  <div
                    key={item}
                    className="h-72 animate-pulse bg-[var(--rp-surface-2)]"
                  />
                ))}
              </div>
            )}

            {data && data.results.length === 0 && (
              <div className="mt-5" data-testid="notice-no-recommendations">
                <NoticeBox>
                  لا توجد بطاقات يمكن ترتيبها وفق البيانات المتاحة حالياً. جرّب
                  تعديل أرقام الإنفاق أو الراتب، وتحقّق من الرسوم والمكافآت
                  المنشورة لدى البنك.
                </NoticeBox>
              </div>
            )}

            {data && (
              <>
                {data.results[0] && (() => {
                  const top = data.results[0];
                  return <Receipt
                    testId="best-card-receipt"
                    subject={{ name: top.card.nameAr, issuer: top.card.bank.nameAr, art: <CardRender color={top.card.cardArtColor} bankName={top.card.bank.nameAr} bank={top.card.bank} cardName={top.card.nameAr} imageUrl={top.card.imageUrl} network={top.card.network} tier={top.card.tier} size="sm" /> }}
                    state={top.card.milesProgram ? "unvalued" : "ready"}
                    lines={[
                      ...top.breakdown.map(item => ({ label: item.labelAr, amount: item.yearlyValue, sign: "+" as const })),
                      { label: "الرسوم السنوية", amount: top.annualFee ?? NaN, sign: "-" },
                      { label: "رسوم العملات الأجنبية", amount: top.fxCost ?? NaN, sign: "-" },
                    ]}
                    total={{ label: "صافي القيمة السنوية", amount: top.netValue ?? NaN }}
                    footnote={data.disclaimerAr}
                  />;
                })()}
                <div
                  className={`mt-5 space-y-5 ${recommend.isPending ? "opacity-60" : ""}`}
                >
                  {(showAll ? data.results : data.results.slice(0, TOP)).map((result) => (
                    <motion.article
                      key={result.card.id}
                      initial={reducedMotion ? false : { opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: motionTiming.base, ease: motionTiming.easeOut, delay: reducedMotion ? 0 : Math.min(result.rank - 1, 3) * 0.05 }}
                    >
                      <div className="border border-b-0 border-[var(--rp-line)] bg-[var(--rp-surface-2)] p-4 md:p-5">
                        <p className="text-[13px] font-semibold text-[var(--rp-ink-500)]">
                          الترتيب {result.rank} · صافي القيمة السنوية
                        </p>
                        <p
                          className={`mt-1 text-[44px] font-bold leading-none tabular-nums ${result.netValue != null && result.netValue < 0 ? "text-[var(--rp-red-600)]" : "text-[var(--rp-green-700)]"}`}
                        >
                          {result.card.milesProgram ? "خارج ترتيب الريالات" : result.netValue == null ? "غير معلن" : <CountUpSar value={result.netValue} />}
                        </p>
                        <dl className="mt-4 grid grid-cols-2 gap-px border border-[var(--rp-line)] bg-[var(--rp-line)] text-[15px]">
                          <div className="bg-white p-3">
                            <dt className="text-[13px] text-[var(--rp-ink-500)]">
                              المكافآت السنوية
                            </dt>
                            <dd className="font-bold tabular-nums">
                              {formatSAR(result.yearlyRewards)}
                            </dd>
                          </div>
                          <div className="bg-white p-3">
                            <dt className="text-[13px] text-[var(--rp-ink-500)]">
                              الرسوم السنوية
                            </dt>
                            <dd className="font-bold tabular-nums">
                              {result.annualFee == null
                                ? "غير معلن"
                                : result.annualFee === 0
                                  ? "بدون رسوم"
                                  : formatSAR(result.annualFee)}
                            </dd>
                          </div>
                        </dl>
                        {result.annualFee != null && <div
                          className="mt-3 flex h-1.5 overflow-hidden rounded-full bg-[var(--rp-line)]"
                          role="img"
                          aria-label={`المكافآت السنوية ${formatSAR(result.yearlyRewards)}، الرسوم السنوية ${formatSAR(result.annualFee)}`}
                        >
                          {(() => {
                            const rewards = Math.max(0, result.yearlyRewards);
                            const fees = Math.max(0, result.annualFee);
                            const sum = Math.max(1, rewards + fees);
                            return (
                              <>
                                <motion.span
                                  className="h-full bg-[var(--rp-green-700)]"
                                  style={{ width: `${(rewards / sum) * 100}%`, transformOrigin: "right center" }}
                                  initial={reducedMotion ? false : { scaleX: 0 }}
                                  animate={{ scaleX: 1 }}
                                  transition={{ duration: reducedMotion ? 0 : motionTiming.slow, ease: motionTiming.easeOut }}
                                />
                                <motion.span
                                  className="h-full bg-[var(--rp-amber-700)]"
                                  style={{ width: `${(fees / sum) * 100}%`, transformOrigin: "right center" }}
                                  initial={reducedMotion ? false : { scaleX: 0 }}
                                  animate={{ scaleX: 1 }}
                                  transition={{ duration: reducedMotion ? 0 : motionTiming.slow, ease: motionTiming.easeOut }}
                                />
                              </>
                            );
                          })()}
                        </div>}
                        {result.eligible != null && (
                          <p
                            className={`mt-3 text-[13px] font-semibold ${result.eligible ? "text-[var(--rp-green-700)]" : "text-[var(--rp-amber-700)]"}`}
                          >
                            {result.eligible
                              ? "راتبك يستوفي الحد الأدنى المنشور."
                              : "راتبك أقل من الحد الأدنى المنشور لهذه البطاقة."}
                          </p>
                        )}
                        {result.reasonsAr.length > 0 && (
                          <div className="mt-4">
                            <h3 className="text-[15px] font-bold">
                              ليش هذه البطاقة؟
                            </h3>
                            <ul className="mt-2 space-y-1 text-[14px] text-[var(--rp-ink-700)]">
                              {result.reasonsAr.map((reason) => (
                                <li key={reason} className="flex gap-2">
                                  <Check
                                    className="mt-1 h-4 w-4 shrink-0 text-[var(--rp-green-700)]"
                                    aria-hidden
                                  />
                                  <span>{reason}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                      <ProductRow
                        card={result.card}
                        variant="compact"
                        qualification={result.qualification}
                        isCompared={cardIds.includes(result.card.id)}
                        onCompareToggle={toggleCard}
                        valueOverride={result.netValue == null ? "غير معلن" : <span className="rp-card-value rp-value--row"><strong>{formatSAR(result.netValue)}</strong><small>سنوياً لهذا الإنفاق</small></span>}
                      />
                    </motion.article>
                  ))}
                </div>
                {!showAll && data.results.length > TOP && (
                  <button type="button" className="btn-outline mt-5 w-full" data-testid="button-show-more-results" onClick={() => setShowAll(true)}>
                    أظهر باقي البطاقات ({data.results.length - TOP})
                  </button>
                )}
                {qualify.showHidden && (
                  <HiddenCards items={data.hiddenResults} cardIds={cardIds} onCompareToggle={toggleCard} />
                )}
                <p className="mt-5 text-[13px] leading-6 text-[var(--rp-ink-500)]">
                  {data.disclaimerAr}
                </p>
              </>
            )}

            <nav className="mt-10 flex flex-wrap gap-5 border-t border-[var(--rp-line)] pt-5 text-[15px] font-semibold">
              <Link href={`/current-card?${linkQuery}`} data-testid="link-best-card-current-card">
                عندك بطاقة؟ اعرف كم تخسّرك مقارنة بالأولى
                <ChevronLeft className="inline h-4 w-4" aria-hidden />
              </Link>
              <Link href="/wallet" data-testid="link-best-card-wallet">
                هل تكفيك بطاقتان؟ صمّم محفظتك
                <ChevronLeft className="inline h-4 w-4" aria-hidden />
              </Link>
              <Link href="/cards">
                تصفح كل البطاقات
                <ChevronLeft className="inline h-4 w-4" aria-hidden />
              </Link>
              {cardIds.length >= 2 && (
                <Link href={`/cards/compare?ids=${cardIds.join(",")}`}>
                  قارن البطاقات المختارة
                  <ChevronLeft className="inline h-4 w-4" aria-hidden />
                </Link>
              )}
            </nav>
          </div>} />
        <ToolGuide kind="best-card" />
      </div>

      <CompareBar
        ids={cardIds}
        onClear={clearCards}
        onRemove={(id) => toggleCard(id, false)}
      />
    </div>
  );
}

function CountUpSar({ value }: { value: number }) {
  const reducedMotion = useReducedMotion();
  const [shown, setShown] = useState(reducedMotion ? value : 0);
  const previous = useRef(reducedMotion ? value : 0);

  useEffect(() => {
    if (reducedMotion) {
      previous.current = value;
      return;
    }
    const from = previous.current;
    const started = performance.now();
    let frame = 0;
    const tick = (time: number) => {
      const t = Math.min(1, (time - started) / (motionTiming.slow * 1000));
      setShown(Math.round(from + (value - from) * (1 - (1 - t) ** 3)));
      if (t < 1) frame = requestAnimationFrame(tick);
      else previous.current = value;
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      previous.current = value;
    };
  }, [value, reducedMotion]);

  return (
    <>
      <span className="sr-only">{formatSAR(value)}</span>
      <span aria-hidden="true">{formatSAR(reducedMotion ? value : shown)}</span>
    </>
  );
}
