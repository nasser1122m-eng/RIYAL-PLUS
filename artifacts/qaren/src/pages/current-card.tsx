import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { useAuth } from "@clerk/react";
import {
  getListMyCardsQueryKey,
  useAddMyCard,
  useCheckCurrentCard,
  useListCards,
  useListMyCards,
  type CreditCard,
  type CurrentCardCheck,
  type CurrentCardCompared,
  type CurrentCardGapReason,
} from "@workspace/api-client-react";
import { Check, ChevronLeft, ExternalLink, Link2, Plus, X } from "lucide-react";
import { PageBand } from "@/components/rp/shell";
import { BandArt } from "@/components/rp/band-art";
import { ToolLayout } from "@/components/rp/template";
import { Details } from "@/components/rp/decision";
import { CardRender, NoticeBox } from "@/components/rp/primitives";
import { SpendingFields, useSpendingProfile } from "@/components/rp/spending-form";
import "@/components/rp/tools.css";
import "@/components/rp/pay.css";
import "@/components/rp/current-card.css";
import { useCompare } from "@/hooks/use-compare";
import { useToast } from "@/hooks/use-toast";
import { trackEvent } from "@/lib/analytics";
import { copyText } from "@/lib/clipboard";
import { formatPercent, formatSAR } from "@/lib/format";
import { serializeWalletLink } from "@/lib/wallet-link";
import { gapBucket, parseCurrentCardLink, serializeCurrentCardLink } from "@/lib/current-card";
import { notifyCardSaved } from "@/lib/weekly-email";
import { usePageMeta } from "@/lib/page-meta";
import { cardApplyTarget, trackCardApplyClick } from "@/lib/apply-link";
import { CardPointsChip } from "@/components/rp/points";

const Pct = ({ value }: { value: number | null }) => (value == null ? <>—</> : <bdi dir="ltr">{formatPercent(value)}</bdi>);
const net = (value: number | null, card: CreditCard) => (card.milesProgram ? "أميال" : value == null ? "غير معلن" : formatSAR(value));

type NextAction = "details" | "compare" | "apply" | "save" | "share" | "no_card" | "switch_to_best";
const track = (action: NextAction) => trackEvent("current_card_next_action", { action });

export default function CurrentCardCheckPage() {
  usePageMeta({ title: "هل بطاقتك الحالية تخسّرك؟", description: "قارن بطاقتك الحالية بالبدائل لنفس إنفاقك، واعرف الفرق السنوي قبل أن تقرر التغيير." });
  const [restored] = useState(() => parseCurrentCardLink(window.location.search));
  const spending = useSpendingProfile(restored.spend, restored.salary);
  const catalogue = useListCards();
  const { isSignedIn, userId } = useAuth();
  const mine = useListMyCards({ query: { enabled: !!isSignedIn && !!userId, queryKey: [...getListMyCardsQueryKey(), userId] } });
  const [cardSlug, setCardSlug] = useState<string | null>(restored.cardSlug);
  const [vsSlug, setVsSlug] = useState<string | null>(restored.vsSlug);
  const [query, setQuery] = useState("");

  const bySlug = useMemo(() => new Map((catalogue.data ?? []).map((c) => [c.slug, c])), [catalogue.data]);
  const card = cardSlug ? bySlug.get(cardSlug) ?? null : null;
  const vsCard = vsSlug ? bySlug.get(vsSlug) ?? null : null;
  const byId = useMemo(() => new Map((catalogue.data ?? []).map((c) => [c.id, c])), [catalogue.data]);
  const savedCards = (mine.data ?? []).map((m) => byId.get(m.cardId)).filter((c): c is CreditCard => Boolean(c));

  const check = useCheckCurrentCard();
  const mutate = check.mutate;
  const profile = spending.profile;
  const request = useMemo(
    () => (card ? { profile, cardId: card.id, compareCardId: vsCard && vsCard.id !== card.id ? vsCard.id : null } : null),
    [card, vsCard, profile],
  );
  const requestKey = JSON.stringify(request);
  const linkQuery = serializeCurrentCardLink({ cardSlug, vsSlug, salary: spending.salary, spend: spending.spend });
  const untouched = useRef(serializeCurrentCardLink(restored));
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      if (request) mutate({ data: request });
      if (window.location.search || linkQuery !== untouched.current) window.history.replaceState(null, "", `/current-card?${linkQuery}`);
    }, 350);
    return () => window.clearTimeout(timer.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestKey, linkQuery]);

  // The answer shown always belongs to the inputs on screen; an edit hides it until the new one arrives.
  const answered = request != null && check.variables != null && JSON.stringify(check.variables.data) === requestKey;
  const result = answered && check.isSuccess ? check.data : undefined;

  const started = useRef(false);
  const startCheck = (source: "search" | "saved" | "link") => {
    if (started.current) return;
    started.current = true;
    trackEvent("current_card_check_started", { source, from_card_page: restored.vsSlug != null });
  };
  const restoredCardFound = card != null && card.slug === restored.cardSlug;
  useEffect(() => {
    if (restoredCardFound) startCheck("link");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restoredCardFound]);
  const tracked = useRef<unknown>(undefined);
  useEffect(() => {
    if (!result || tracked.current === result) return;
    tracked.current = result;
    trackEvent("current_card_result_shown", {
      verdict: result.verdict,
      gap_bucket: gapBucket(result.verdict, result.gap),
      mode: result.mode,
      card_status: result.current.status,
    });
  }, [result]);

  const choose = (c: CreditCard, source: "search" | "saved") => {
    setCardSlug(c.slug);
    if (vsSlug === c.slug) setVsSlug(null);
    setQuery("");
    startCheck(source);
  };

  const matches = query.trim()
    ? (catalogue.data ?? []).filter((c) => c.slug !== cardSlug && `${c.nameAr} ${c.nameEn ?? ""} ${c.bank.nameAr}`.toLowerCase().includes(query.trim().toLowerCase())).slice(0, 6)
    : [];
  const noCardHref = `/best-card?${serializeWalletLink({ salary: spending.salary, spend: spending.spend, size: "auto" })}`;

  const inputs = (
    <div className="rp-pay-inputs">
      <fieldset className="rp-pay-step">
        <legend><span className="rp-pay-num">1</span> بطاقتك الحالية</legend>
        {card ? (
          <div className="rp-pay-picked" data-testid="cc-picked-card">
            <div className="rp-pay-picked-text"><b>{card.nameAr}</b><small>{card.bank.nameAr}</small></div>
            <button type="button" aria-label="غيّر البطاقة" onClick={() => setCardSlug(null)} data-testid="button-cc-change-card"><X size={16} aria-hidden /></button>
          </div>
        ) : (
          <>
            {savedCards.length > 0 && (
              <div className="rp-cc-saved">
                <p className="rp-pay-hint">من بطاقاتك المحفوظة:</p>
                <div className="rp-pay-cats">
                  {savedCards.map((c) => (
                    <button key={c.id} type="button" onClick={() => choose(c, "saved")} data-testid={`button-cc-saved-${c.id}`}>{c.nameAr}</button>
                  ))}
                </div>
              </div>
            )}
            <label className="rp-pay-search">
              <Plus size={18} aria-hidden />
              <span className="sr-only">ابحث عن بطاقتك</span>
              <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="اكتب اسم بطاقتك أو البنك" data-testid="input-cc-card-search" />
            </label>
            {matches.length > 0 && (
              <ul className="rp-pay-options" aria-label="بطاقات مطابقة">
                {matches.map((c) => (
                  <li key={c.id}>
                    <button type="button" onClick={() => choose(c, "search")} data-testid={`button-cc-pick-${c.id}`}>
                      <span>{c.nameAr}</span><small>{c.bank.nameAr}</small>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {query.trim() && matches.length === 0 && catalogue.data && <p className="rp-pay-hint">لا توجد بطاقة بهذا الاسم في دليلنا.</p>}
            <Link href={noCardHref} className="rp-cc-nocard" onClick={() => track("no_card")} data-testid="link-cc-no-card">
              لا أملك بطاقة — اعرض أفضل بطاقة لإنفاقي <ChevronLeft className="inline h-4 w-4" aria-hidden />
            </Link>
          </>
        )}
        {vsCard && (
          <div className="rp-cc-vs" data-testid="cc-vs-card">
            <span>تقارنها بـ<b>{vsCard.nameAr}</b></span>
            <button type="button" onClick={() => { setVsSlug(null); track("switch_to_best"); }} data-testid="button-cc-vs-clear">قارن بالأفضل لإنفاقك بدلاً منها</button>
          </div>
        )}
      </fieldset>
      <fieldset className="rp-pay-step">
        <legend><span className="rp-pay-num">2</span> راتبك وإنفاقك الشهري</legend>
        <SpendingFields state={spending} />
      </fieldset>
    </div>
  );

  let body: ReactNode;
  if (catalogue.isError) body = <NoticeBox tone="error">تعذر تحميل البطاقات. حدّث الصفحة وحاول مرة أخرى.</NoticeBox>;
  else if (!catalogue.data) body = <p className="rp-pay-hint" aria-busy="true">جارٍ تحميل البطاقات…</p>;
  else if (cardSlug && !card) body = <NoticeBox>هذه البطاقة لم تعد في دليلنا؛ اختر بطاقتك من القائمة.</NoticeBox>;
  else if (!card) body = <NoticeBox>اختر البطاقة التي تستخدمها اليوم، ونحسب كم تعطيك سنوياً مقارنة بالأفضل لإنفاقك.</NoticeBox>;
  else if (answered && check.isError) body = <NoticeBox tone="error">تعذر الحساب الآن. حاول مرة أخرى بعد قليل.</NoticeBox>;
  else if (!result) body = <p className="rp-pay-hint" aria-busy="true">جارٍ الحساب…</p>;
  else body = <CheckResult result={result} owned={!!mine.data?.some((m) => m.cardId === result.current.card.id)} linkQuery={linkQuery} onUseBest={() => { setVsSlug(null); track("switch_to_best"); }} />;

  return (
    <div className="rp-tool rp-pay rp-cc">
      <PageBand
        art={<BandArt illus="calc" />}
        title="هل بطاقتك الحالية تخسّرك؟"
        dek="اختر البطاقة التي تستخدمها وإنفاقك الشهري، ونقارن صافي قيمتها السنوية بأفضل بطاقة لنفس الإنفاق."
        crumbs={[{ label: "الأدوات", href: "/calculators" }, { label: "هل بطاقتك الحالية تخسّرك؟" }]}
      />
      <div className="rp-container py-8">
        <ToolLayout inputsTitle="بطاقتك وإنفاقك" resultTitle="النتيجة" inputs={inputs} result={body} resultId="cc-result" />
      </div>
    </div>
  );
}

function headline(r: CurrentCardCheck): { question: string; title: ReactNode; reason: ReactNode } {
  const mine = r.current.card.nameAr;
  const other = r.compared;
  const otherName = other?.card.nameAr ?? "";
  const otherRole = r.mode === "best" ? "الأفضل لإنفاقك وفق ترتيبنا" : "البطاقة التي اخترت المقارنة بها";
  const question = r.mode === "chosen" ? `${mine} أم ${otherName}؟` : `هل ${mine} تخسّرك؟`;
  switch (r.verdict) {
    case "gap":
      return { question, title: <>تخسر نحو <span data-testid="text-cc-gap">{formatSAR(Math.round(r.gap!))}</span> سنوياً مقارنة بـ{otherName}</>, reason: <>{otherName} هي {otherRole}، وتعطيك صافي قيمة سنوية أعلى لنفس الإنفاق.</> };
    case "close":
      return { question, title: <>بطاقتك خيار موفّق لإنفاقك</>, reason: <>الفرق عن {otherName} نحو <span data-testid="text-cc-gap">{formatSAR(Math.round(r.gap!))}</span> سنوياً فقط، أقل من {formatSAR(r.marginSar)}؛ التبديل لا يستحق العناء غالباً.</> };
    case "best":
      if (r.mode === "chosen") {
        const ahead = (r.current.netValue ?? 0) - (other?.netValue ?? 0);
        return { question, title: <>بطاقتك تتفوق على {otherName}</>, reason: ahead > 0 ? <>تعطيك نحو {formatSAR(Math.round(ahead))} أكثر سنوياً لهذا الإنفاق؛ لا داعي للتبديل إليها.</> : <>تعطيك صافي القيمة نفسها لهذا الإنفاق؛ لا داعي للتبديل إليها.</> };
      }
      return {
        question,
        title: <>بطاقتك هي الأفضل لإنفاقك</>,
        reason: r.isCurrentBest
          ? <>لا توجد في دليلنا بطاقة تعطيك صافي قيمة سنوية أعلى لهذا الإنفاق. اختيار موفّق.</>
          : <>تعطيك صافي قيمة سنوية أعلى من {otherName}، الأولى في ترتيبنا لهذا الإنفاق. اختيار موفّق.</>,
      };
    case "unvalued":
      return { question, title: <>لا نستطيع حساب ما تخسره {mine}</>, reason: <span data-testid="text-cc-missing">{r.current.missingAr.join("، ")}.</span> };
    case "compared_unvalued":
      return { question, title: <>لا نستطيع حساب قيمة {otherName} بالريال</>, reason: other?.card.milesProgram ? "بطاقة أميال، ولا نحوّل الأميال إلى ريالات." : "بعض رسومها أو مكافآتها غير معلن، فلا نقارن بها." };
    default:
      return { question, title: <>لا توجد بطاقة يمكن ترتيبها لهذا الإنفاق</>, reason: "جرّب تعديل الراتب أو الإنفاق." };
  }
}

function reasonLine(reason: CurrentCardGapReason, otherName: string): ReactNode {
  const amount = formatSAR(Math.round(Math.abs(reason.impact)));
  const side = reason.impact > 0 ? `لصالح ${otherName}` : "لصالح بطاقتك";
  if (reason.kind === "category") {
    return <><b>{reason.labelAr}:</b> <Pct value={reason.currentRatePercent} /> على بطاقتك مقابل <Pct value={reason.bestRatePercent} /> — {amount} سنوياً {side}</>;
  }
  if (reason.kind === "annual_fee") {
    return <><b>الرسوم السنوية:</b> {formatSAR(reason.current)} على بطاقتك مقابل {formatSAR(reason.best)} — {amount} {side}</>;
  }
  return <><b>رسوم المشتريات الدولية:</b> نحو {formatSAR(reason.current)} سنوياً على بطاقتك مقابل {formatSAR(reason.best)} — {amount} {side}</>;
}

function CheckResult({ result, owned, linkQuery, onUseBest }: { result: CurrentCardCheck; owned: boolean; linkQuery: string; onUseBest: () => void }) {
  const [, navigate] = useLocation();
  const { replaceCards } = useCompare();
  const { toast } = useToast();
  const { isSignedIn } = useAuth();
  const addMyCard = useAddMyCard();
  const [saved, setSaved] = useState(false);
  const { question, title, reason } = headline(result);
  const current = result.current;
  const other: CurrentCardCompared | null = result.compared;
  const otherIsDifferent = other != null && other.card.id !== current.card.id;
  const forOther = result.reasons.filter((r) => r.impact > 0).slice(0, 3);
  const forMine = result.reasons.filter((r) => r.impact < 0);
  const suggestSwitch = result.verdict === "gap";
  const otherApply = other ? cardApplyTarget(other.card) : null;
  const detailsCard = otherIsDifferent && result.verdict !== "best" && result.verdict !== "unvalued" ? other!.card : current.card;

  const compareBoth = () => {
    if (!otherIsDifferent) return;
    const ids = [current.card.id, other!.card.id];
    replaceCards(ids);
    track("compare");
    navigate(`/cards/compare?ids=${ids.join(",")}`);
  };
  const save = () => {
    track("save");
    addMyCard.mutate(
      { data: { cardId: current.card.id } },
      {
        onSuccess: () => { setSaved(true); toast({ description: `أُضيفت ${current.card.nameAr} إلى بطاقاتي` }); notifyCardSaved(); },
        onError: (error) => {
          if ((error as { status?: unknown } | null)?.status === 409) { setSaved(true); return; }
          toast({ variant: "destructive", description: "تعذر الحفظ؛ حاول مرة أخرى." });
        },
      },
    );
  };
  const share = async () => {
    track("share");
    const url = new URL(window.location.href);
    url.search = linkQuery;
    url.hash = "";
    const ok = await copyText(url.toString());
    toast(ok ? { description: "تم نسخ رابط النتيجة؛ يفتح بالبطاقة والإنفاق نفسيهما." } : { variant: "destructive", description: "تعذر النسخ تلقائياً؛ انسخ الرابط من شريط العنوان." });
  };

  const facts = [
    { label: "بطاقتك سنوياً", value: <span data-testid="text-cc-current-net">{net(current.netValue, current.card)}</span> },
    ...(other && otherIsDifferent ? [{ label: result.mode === "best" ? `الأفضل: ${other.card.nameAr}` : other.card.nameAr, value: <span data-testid="text-cc-best-net">{net(other.netValue, other.card)}</span> }] : []),
    ...(result.gap != null && result.gap > 0 ? [{ label: "الفرق سنوياً", value: formatSAR(Math.round(result.gap)) }] : []),
  ];

  return (
    <div className="rp-pay-result rp-cc-result" data-testid="cc-result" data-verdict={result.verdict}>
      <section className={`rp-answer rp-answer-light rp-cc-answer is-${result.verdict}`} aria-label={question} data-testid="cc-answer">
        <div className="rp-answer-body">
          <p className="rp-answer-q">{question}</p>
          <h2 className="rp-answer-title text-balance">{title}</h2>
          <p className="rp-answer-reason">{reason}</p>
          <dl className="rp-answer-facts">
            {facts.map((f) => <div key={f.label}><dt>{f.label}</dt><dd>{f.value}</dd></div>)}
          </dl>
          <div className="rp-answer-actions rp-cc-actions">
            <Link href={`/cards/${detailsCard.slug}`} className="btn-primary no-underline" onClick={() => track("details")} data-testid="link-cc-details">
              تفاصيل {detailsCard.nameAr}
            </Link>
            {otherIsDifferent && (
              <button type="button" className="btn-outline" onClick={compareBoth} data-testid="button-cc-compare">قارن البطاقتين</button>
            )}
            {suggestSwitch && otherApply && (
              <a href={otherApply.href} target="_blank" rel="noreferrer" className="btn-outline no-underline" onClick={() => { track("apply"); trackCardApplyClick(other!.card, "current_card", "apply", otherApply.destination); }} data-testid="link-cc-apply">
                قدّم الآن <ExternalLink size={16} aria-hidden />
              </a>
            )}
            {suggestSwitch && otherApply && <CardPointsChip cardId={other!.card.id} className="self-center" />}
          </div>
        </div>
        <div className="rp-answer-media">
          <CardRender size="sm" color={current.card.cardArtColor} bankName={current.card.bank.nameAr} bank={current.card.bank} cardName={current.card.nameAr} imageUrl={current.card.imageUrl} network={current.card.network} tier={current.card.tier} />
        </div>
      </section>

      <p className="rp-pay-criterion" data-testid="text-cc-criterion">
        المقياس: {result.criterionAr}، لإنفاقك المدخل. {result.verdict === "close" && <>نعتبر فرقاً حتى {formatSAR(result.marginSar)} سنوياً غير كافٍ للتبديل.</>}
      </p>
      {suggestSwitch && otherApply && <p className="rp-pay-hint">التقديم على موقع <bdi>{otherApply.siteLabel}</bdi>.</p>}
      {other && other.eligible === false && otherIsDifferent && (
        <NoticeBox>راتبك المدخل أقل من الحد الأدنى المنشور لـ{other.card.nameAr}.</NoticeBox>
      )}

      {forOther.length > 0 && (
        <section className="rp-cc-reasons" data-testid="cc-reasons">
          <h3>أهم أسباب الفرق</h3>
          <ul>{forOther.map((r) => <li key={`${r.kind}-${r.category}`}>{reasonLine(r, other!.card.nameAr)}</li>)}</ul>
          {forMine.length > 0 && <p className="rp-pay-hint">وتتفوق بطاقتك في: {forMine.map((r) => r.labelAr).join("، ")}.</p>}
        </section>
      )}
      {forOther.length === 0 && forMine.length > 0 && (
        <section className="rp-cc-reasons" data-testid="cc-reasons">
          <h3>أين تتفوق بطاقتك</h3>
          <ul>{forMine.slice(0, 3).map((r) => <li key={`${r.kind}-${r.category}`}>{reasonLine(r, other!.card.nameAr)}</li>)}</ul>
        </section>
      )}

      {result.mode === "chosen" && result.best && result.best.card.id !== other?.card.id && result.best.card.id !== current.card.id && (
        <p className="rp-pay-hint" data-testid="text-cc-best-overall">
          الأفضل لإنفاقك في ترتيبنا: <b>{result.best.card.nameAr}</b> ({net(result.best.netValue, result.best.card)} سنوياً).{" "}
          <button type="button" className="rp-cc-linkbtn" onClick={onUseBest}>قارن بها</button>
        </p>
      )}
      {result.verdict === "unvalued" && result.best && (
        <p className="rp-pay-hint">الأفضل لإنفاقك في ترتيبنا: <Link href={`/cards/${result.best.card.slug}`}>{result.best.card.nameAr}</Link> بصافي {formatSAR(result.best.netValue)} سنوياً.</p>
      )}

      <div className="rp-cc-keep">
        {isSignedIn && (owned || saved ? (
          <p className="rp-pay-hint" data-testid="text-cc-owned"><Check className="inline h-4 w-4 text-[var(--rp-green-700)]" aria-hidden /> {current.card.nameAr} في بطاقاتي. <Link href="/account/cards">افتح بطاقاتي</Link></p>
        ) : (
          <button type="button" className="btn-outline btn-sm" onClick={save} disabled={addMyCard.isPending} data-testid="button-cc-save">
            {addMyCard.isPending ? "جاري الحفظ…" : `احفظ ${current.card.nameAr} في بطاقاتي`}
          </button>
        ))}
        <button type="button" className="btn-outline btn-sm inline-flex items-center gap-2" onClick={share} data-testid="button-cc-share">
          <Link2 className="h-4 w-4" aria-hidden /> انسخ رابط النتيجة
        </button>
      </div>

      <Details summary="التفاصيل: الحساب بنداً بنداً" testId="cc-details">
        <ComparisonTable result={result} />
        {current.reasonsAr.length > 0 && <ul className="rp-cc-notes">{current.reasonsAr.map((r) => <li key={r}>{r}</li>)}</ul>}
        <p>{result.profileSummaryAr}</p>
        <p>{result.disclaimerAr}</p>
      </Details>
    </div>
  );
}

function ComparisonTable({ result }: { result: CurrentCardCheck }) {
  const current = result.current;
  const other = result.compared && result.compared.card.id !== current.card.id ? result.compared : null;
  const categories = [...new Set([...current.breakdown, ...(other?.breakdown ?? [])].map((b) => b.category))];
  const cell = (items: typeof current.breakdown, category: string) => {
    const item = items.find((b) => b.category === category);
    return item ? <>{formatSAR(item.yearlyValue)} <small>(<Pct value={item.ratePercent} />)</small></> : "—";
  };
  return (
    <div className="rp-cc-table-wrap">
      <table className="rp-cc-table">
        <thead>
          <tr><th scope="col">البند (سنوياً)</th><th scope="col">{current.card.nameAr}</th>{other && <th scope="col">{other.card.nameAr}</th>}</tr>
        </thead>
        <tbody>
          {categories.map((c) => {
            const label = [...current.breakdown, ...(other?.breakdown ?? [])].find((b) => b.category === c)!.labelAr;
            return <tr key={c}><th scope="row">{label}</th><td>{cell(current.breakdown, c)}</td>{other && <td>{cell(other.breakdown, c)}</td>}</tr>;
          })}
          <tr><th scope="row">الرسوم السنوية</th><td>{current.annualFee == null ? "غير معلن" : `− ${formatSAR(current.annualFee)}`}</td>{other && <td>{other.annualFee == null ? "غير معلن" : `− ${formatSAR(other.annualFee)}`}</td>}</tr>
          <tr><th scope="row">رسوم العملات الأجنبية</th><td>{current.fxCost == null ? "غير معلن" : `− ${formatSAR(current.fxCost)}`}</td>{other && <td>{other.fxCost == null ? "غير معلن" : `− ${formatSAR(other.fxCost)}`}</td>}</tr>
          <tr className="is-total"><th scope="row">صافي القيمة السنوية</th><td>{net(current.netValue, current.card)}</td>{other && <td>{net(other.netValue, other.card)}</td>}</tr>
        </tbody>
      </table>
    </div>
  );
}
