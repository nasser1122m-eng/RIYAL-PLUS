import { useCallback, useEffect, useState } from "react";
import { useServerFn } from "@/app/shim/start";
import { ArrowLeft, CheckCircle2, ExternalLink, Loader2, Sparkles, MapPin } from "lucide-react";
import { toast } from "sonner";
import Explain from "@/app/components/Explain";
import GotBack from "@/app/components/GotBack";
import { Button } from "@/app/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/app/components/ui/dialog";
import { fmtDate, money } from "@/app/lib/format";
import { readGotBackQuietly } from "@/app/lib/got-back";
import { suggestAlternatives, switchToAlternative } from "@/app/lib/server-fns";
import { GYMS_NEARBY, HELP_TIPS, MOBILE_PLANS, MOBILE_TIPS, SERVICES, STREAM_TIPS, planLineOf } from "@/lib/subs-catalog";
import { cycleAdverb } from "@/lib/cycle";

/**
 * The other ways of paying less that we hold for a payment's kind, each with the page it comes from: a phone
 * line, help at home, what he watches and what he listens to. The page uses it too, to offer them on a payment
 * we found nothing cheaper for (23 Dec 2026: they could only be reached from a payment that had a suggestion,
 * so 24 of the 45 phone plans never showed them).
 */
export function tipsFor(subscription) {
  const phoneLine = subscription?.picked_kind === "mobile" || subscription?.commit?.ref?.type === "mobile";
  const gym = subscription?.picked_kind === "gym" || subscription?.commit?.ref?.bill === "gym";
  const streamKind = ["video", "music"].includes(subscription?.picked_kind) ? subscription.picked_kind : SERVICES.find((service) => service.id === subscription?.commit?.ref?.service)?.kind;
  const help = subscription?.picked_kind === "help" || subscription?.commit?.ref?.bill === "help";
  const tips = phoneLine ? MOBILE_TIPS : help ? HELP_TIPS : STREAM_TIPS.filter((tip) => tip.kinds.includes(streamKind));
  return { phoneLine, gym, tips, tipsId: phoneLine ? "phone-tips" : help ? "help-tips" : "stream-tips" };
}

export default function AlternativesDialog({ subscription, open, onOpenChange, onSwitched }) {
  const suggest = useServerFn(suggestAlternatives);
  const switchFn = useServerFn(switchToAlternative);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [alternatives, setAlternatives] = useState([]);
  const [selected, setSelected] = useState(null);
  const [step, setStep] = useState("list");
  const [busy, setBusy] = useState(false);
  // «رجع لك» before and after «بدّلتها», so its bar fills in front of him (29 Dec 2026).
  const [back, setBack] = useState(null);

  const load = useCallback(async () => {
    if (!subscription) return;
    setLoading(true);
    setError(null);
    try {
      const res = await suggest({ data: { subscriptionId: subscription.id } });
      setAlternatives(res?.alternatives ?? []);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [suggest, subscription?.id]);

  useEffect(() => {
    if (!open || !subscription) return;
    setStep("list");
    setSelected(null);
    setAlternatives([]);
    load();
  }, [open, subscription?.id, load]);

  const confirmSwitch = async () => {
    if (!selected) return;
    setBusy(true);
    try {
      const was = await readGotBackQuietly();
      await switchFn({ data: { alternativeId: selected.id } });
      const now = await readGotBackQuietly();
      setBack(now ? { from: was?.year ?? 0, to: now.year, whole: now.whole } : null);
      setStep("done");
      toast.success("حدّثنا قائمتك", { description: `صرنا نتابع ${selected.name} بدل ${subscription.name}.` });
      onSwitched?.();
    } catch (err) {
      toast.error("تعذّر تحديث القائمة", { description: err?.message });
    } finally {
      setBusy(false);
    }
  };

  const currentPrice = Number(subscription?.amount || 0);
  // A phone line carries the other ways of paying less for it, each with the page it comes from (23 Dec 2026).
  const { phoneLine, gym, tips, tipsId } = tipsFor(subscription);
  // His own plan as its company's page states it, so each suggestion can be read against it.
  const hisPlan = subscription?.commit?.ref?.type === "mobile" ? MOBILE_PLANS.find((plan) => plan.id === subscription.commit.ref.plan) : null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto rounded-[26px] sm:max-w-[520px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-[20px] font-extrabold tracking-tight">
            <span className="grid h-8 w-8 place-items-center rounded-full bg-brand-soft">
              <Sparkles className="h-4 w-4 text-brand" />
            </span>
            أرخص من {subscription?.name}
          </DialogTitle>
          <DialogDescription className="text-[13px] leading-relaxed">
            تدفع {money(currentPrice, { decimals: 2 })} {cycleAdverb(subscription)}. هذي اقتراحاتنا من أسعار
            الشركات المنشورة، والتبديل تسويه أنت.
          </DialogDescription>
        </DialogHeader>
        {hisPlan && step === "list" && (
          <p className="rounded-2xl bg-canvas px-4 py-2.5 text-[13px] leading-[1.8] text-ink-soft" data-testid="his-plan">
            <span className="font-bold text-ink">باقتك الحين:</span> {planLineOf(hisPlan)}.
          </p>
        )}

        {step === "list" && (
          <div className="mt-1">
            {loading && (
              <div className="flex flex-col items-center gap-2 py-10 text-ink-soft">
                <Loader2 className="h-5 w-5 animate-spin text-brand" />
                <p className="text-[13px]">نقارن بالأسعار المنشورة…</p>
              </div>
            )}

            {!loading && error && (
              <div className="rounded-2xl bg-rose-soft px-4 py-3 text-[13px] text-rose">
                تعذّر تحميل البدائل.{" "}
                <button type="button" onClick={load} className="font-semibold underline">
                  حاول مرة أخرى
                </button>
              </div>
            )}

            {!loading && !error && alternatives.length === 0 && (
              <div className="rounded-2xl bg-canvas px-4 py-6 text-center">
                <p className="text-[13px] font-semibold text-ink">لم نجد بديلاً أرخص</p>
                <p className="mt-1 text-[13px] text-ink-soft">
                  ما عندنا سعر منشور أقل لهذي الخدمة.
                </p>
                <Button variant="outline" onClick={load} className="mt-3 rounded-full">
                  افحص مجدداً
                </Button>
              </div>
            )}

            <div className="space-y-2">
              {alternatives.map((alt) => (
                <div key={alt.id} className="rounded-2xl border border-ink/[0.07] p-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[15px] font-bold text-ink">{alt.name}</p>
                      {alt.tier_label && (
                        <p className="mt-1">
                          <span className={`chip ${alt.tier === "close" || alt.tier === "less" ? "border border-ink/15 bg-white text-ink-soft" : "bg-ink/[0.07] text-ink"}`}>{alt.tier_label}</span>
                        </p>
                      )}
                      {alt.differs && <p className="mt-1 text-[13px] font-bold leading-relaxed text-ink">الفرق: {alt.differs}.</p>}
                    </div>
                    <div className="shrink-0 text-end">
                      <p className="num text-[15px] font-bold text-ink">
                        {alt.from_price ? "من " : ""}
                        {money(alt.price, { decimals: 2 })}
                      </p>
                      <p className="text-[13px] text-ink-faint">شهرياً</p>
                    </div>
                  </div>
                  <div className="mt-2.5 flex items-center justify-between">
                    <span className="chip bg-mint-soft text-mint">
                      {alt.from_price ? "يوفّر لغاية" : "يوفّر"} {money(alt.savings_per_year)}/سنة
                    </span>
                    <Button
                      size="sm"
                      className="min-h-[40px] rounded-full px-3.5 text-[13px]"
                      onClick={() => {
                        setSelected(alt);
                        setStep("confirm");
                      }}
                    >
                      كيف أسويها
                    </Button>
                  </div>
                  {/* The direct links, then the explanation folded under its button (23 Dec 2026). */}
                  <div className="mt-2 flex flex-wrap gap-x-4">
                    {/^https:\/\//.test(alt.source || "") && (
                      <a href={alt.source} target="_blank" rel="noreferrer" className="inline-flex min-h-[44px] items-center gap-1 text-[13px] font-bold text-brand-deep underline underline-offset-4" data-testid="alt-link">
                        صفحة العرض <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      </a>
                    )}
                    {alt.maps_url && (
                      <a href={alt.maps_url} target="_blank" rel="noreferrer" className="inline-flex min-h-[44px] items-center gap-1 text-[13px] font-bold text-brand-deep underline underline-offset-4">
                        <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                        أقرب فرع لك
                      </a>
                    )}
                  </div>
                  <Explain>
                    {alt.reason && <p>{alt.reason}</p>}
                    {alt.pays_year != null && (
                      <p>
                        <span className="font-bold text-ink">كيف حسبنا التوفير:</span> تدفع الحين <span className="num">{money(alt.pays_year)}</span> بالسنة، والاقتراح يكلّف <span className="num">{money(alt.costs_year)}</span>. الفرق{" "}
                        <span className="num font-bold text-ink">{money(alt.savings_per_year)}</span> بالسنة.
                      </p>
                    )}
                    {alt.read_on && <p>قرأنا السعر من صفحة الشركة {fmtDate(alt.read_on, { year: "numeric" })}.</p>}
                  </Explain>
                </div>
              ))}
            </div>

            {gym && !loading && (
              <a href={GYMS_NEARBY} target="_blank" rel="noreferrer" data-testid="gyms-nearby" className="mt-4 flex items-center gap-3 rounded-2xl bg-[#FFF4EC] p-4">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand-soft text-brand-deep">
                  <MapPin className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="block text-[15px] font-extrabold text-ink">كل النوادي القريبة منك</span>
                  <span className="mt-0.5 block text-[13px] leading-[1.8] text-ink-soft">تفتح خرائط قوقل على موقعك. السعر يختلف من فرع لفرع، فاسأل الفرع قبل ما تدفع.</span>
                </span>
              </a>
            )}

            {tips.length > 0 && !loading && (
              <section className="mt-4 rounded-2xl bg-[#FFF4EC] p-4" data-testid={tipsId}>
                <h3 className="text-[15px] font-extrabold text-ink">{phoneLine ? "طرق توفّر فيها أكثر في فاتورة الجوال" : "طرق ثانية توفّر فيها"}</h3>
                <ul className="mt-2.5 space-y-3">
                  {tips.map((tip) => (
                    <li key={tip.titleAr}>
                      <p className="text-[13px] font-bold text-ink">{tip.titleAr}</p>
                      <p className="mt-0.5 text-[13px] leading-[1.9] text-ink-soft">
                        {tip.sources.map((source, i) => (
                          <span key={source.url}>
                            {i > 0 && "، "}
                            <a href={source.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-bold text-brand-deep underline underline-offset-4">
                              {source.labelAr} <ExternalLink className="h-3 w-3" aria-hidden="true" />
                            </a>
                          </span>
                        ))}
                      </p>
                      <Explain>
                        <p>{tip.bodyAr}</p>
                        <p>قرأناه {fmtDate(tip.readOn, { year: "numeric" })}.</p>
                      </Explain>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        )}

        {step === "confirm" && selected && (
          <div className="mt-1">
            <div className="rounded-2xl bg-canvas p-4">
              <div className="flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-bold text-ink-faint">تدفع الحين</p>
                  <p className="truncate text-[15px] font-semibold text-ink">{subscription?.name}</p>
                  <p className="num text-[13px] text-ink-soft">{money(currentPrice, { decimals: 2 })} / شهر</p>
                </div>
                <ArrowLeft className="h-4 w-4 shrink-0 text-ink-faint" />
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-bold text-mint">نقترح</p>
                  <p className="truncate text-[15px] font-semibold text-ink">{selected.name}</p>
                  <p className="num text-[13px] text-ink-soft">{money(selected.price, { decimals: 2 })} / شهر</p>
                </div>
              </div>
            </div>

            <ol className="mt-3 space-y-2 text-[13px] text-ink-soft">
              <li className="flex gap-2">
                <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-brand" />
                افتح تطبيق الشركة أو موقعها، واطلب «{selected.name}» بالاسم.
              </li>
              <li className="flex gap-2">
                <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-brand" />
                تأكد من السعر والشروط عندهم قبل ما تأكد: الأسعار تتغير.
                {/^https:\/\//.test(selected.source || "") && (
                  <>
                    {" "}
                    <a href={selected.source} target="_blank" rel="noreferrer" className="font-bold text-brand-deep underline underline-offset-4">
                      صفحة الشركة
                    </a>
                  </>
                )}
              </li>
              <li className="flex gap-2">
                <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-brand" />
                بعد ما تبدّلها، ارجع واضغط «بدّلتها» ونحدّث قائمتك. احنا ما نبدّل ولا نلغي شي عنك.
              </li>
            </ol>

            <div className="mt-4 flex justify-between gap-2">
              <Button variant="ghost" onClick={() => setStep("list")} disabled={busy}>
                رجوع
              </Button>
              <Button onClick={confirmSwitch} disabled={busy} className="rounded-full px-5">
                {busy ? <Loader2 className="me-2 h-4 w-4 animate-spin" /> : null} بدّلتها
              </Button>
            </div>
          </div>
        )}

        {/* 29 Dec 2026: «تم» closes the dialog, and for the moment it takes to close there is no commitment in hand.
            Reading its name then stopped the whole page («الصفحة ما اشتغلت») for everyone who pressed «بدّلتها» then «تم». */}
        {step === "done" && (
          <div className="mt-2 flex flex-col items-center py-6 text-center">
            <CheckCircle2 className="h-10 w-10 text-mint" />
            <p className="mt-3 text-[17px] font-bold text-ink">حدّثنا قائمتك</p>
            <p className="mt-1 max-w-[34ch] text-[13px] leading-relaxed text-ink-soft">
              صارت {selected?.name} في قائمتك بدل {subscription?.name}، بتوفير تقريبي{" "}
              {money(selected?.savings_per_year || 0)} بالسنة.
            </p>
            {back && back.to > 0 ? <GotBack from={back.from} to={back.to} whole={back.whole} className="mt-4 w-full" /> : null}
            <Button onClick={() => onOpenChange(false)} className="mt-4 rounded-full px-5">
              تم
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}