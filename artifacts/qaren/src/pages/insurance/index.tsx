import { useMemo, useState } from "react";
import { InsuranceType, useListInsurancePlans } from "@workspace/api-client-react";
import { Link, useLocation, useSearch } from "wouter";
import { Car, ChevronDown, HeartPulse, Home as HomeIcon, Plane, ShieldCheck, type LucideIcon } from "lucide-react";
import { IconStrip } from "@/components/rp/listing";
import { InsuranceBox, InsuranceBoxGrid, type InsuranceReason } from "@/components/rp/insurance-box";
import { InsuranceAnswers, InsuranceJumpBar } from "@/components/rp/insurance-answers";
import { EmptyState, NoticeBox } from "@/components/rp/primitives";
import { PageBand } from "@/components/rp/shell";
import {
  AmountField,
  FinanceCompareTray,
  IndicativeLine,
  Segments,
  premiumUnit,
} from "@/components/rp/finance-ui";
import { useCompare } from "@/hooks/use-compare";
import {
  AGE_BAND_LABELS,
  DEFAULT_INSURANCE_INPUTS,
  INSURANCE_SORT_LABELS,
  REGION_LABELS,
  bestInsurance,
  estimatePremium,
  insuranceAnswerReason,
  sortInsurance,
  uniqueLeaderId,
  type AgeBand,
  type InsuranceInputs,
  type InsuranceSort,
  type TravelRegion,
} from "@/lib/finance-estimates";
import { formatDate, formatSAR } from "@/lib/format";
import { INSURANCE_TYPE_LABELS } from "@/lib/labels";
import "@/components/rp/lists.css";
import "@/components/rp/finance.css";
import { BandArt } from "@/components/rp/band-art";
import { usePageMeta } from "@/lib/page-meta";


const TYPE_ICONS: Record<InsuranceType, LucideIcon> = {
  motor_comprehensive: Car,
  motor_tpl: ShieldCheck,
  medical: HeartPulse,
  travel: Plane,
  home: HomeIcon,
};

/** The type tabs answer «وش تبي تأمّن؟» in the visitor's words. */
const TYPE_CHOICE: Record<InsuranceType, string> = {
  motor_comprehensive: "سيارتي شامل",
  motor_tpl: "ضد الغير",
  medical: "صحتي",
  travel: "سفرتي",
  home: "بيتي",
};

const TYPES = Object.keys(INSURANCE_TYPE_LABELS) as InsuranceType[];
const DEFAULT_TYPE: InsuranceType = InsuranceType.motor_comprehensive;
const WINNER_ID = "insurance-answer";

export default function InsurancePage() {
  usePageMeta({ title: "قارن خطط التأمين في السعودية", description: "قارن خطط التأمين: التغطيات والاستثناءات والسعر التقديري، ثم اطلب عرض السعر من الشركة المرخصة." });
  const [, setLocation] = useLocation();
  const search = useSearch();
  const params = useMemo(() => new URLSearchParams(search), [search]);
  const requested = params.get("type");
  const type: InsuranceType = requested && requested in INSURANCE_TYPE_LABELS ? (requested as InsuranceType) : DEFAULT_TYPE;
  const sort: InsuranceSort = (() => {
    const s = params.get("sort");
    return s && s in INSURANCE_SORT_LABELS ? (s as InsuranceSort) : "premium";
  })();
  const [inputs, setInputs] = useState<InsuranceInputs>(DEFAULT_INSURANCE_INPUTS);
  const set = <K extends keyof InsuranceInputs>(key: K, value: InsuranceInputs[K]) => setInputs((prev) => ({ ...prev, [key]: value }));
  const { insuranceIds, toggleInsurance, clearInsurance } = useCompare();
  const { data: plans, isLoading, error, refetch } = useListInsurancePlans({ limit: 100 });

  const ofType = useMemo(() => (plans ?? []).filter((p) => p.type === type), [plans, type]);
  const rows = useMemo(
    () => sortInsurance(ofType.map((plan) => ({ plan, id: plan.id, estimate: estimatePremium(plan, inputs) })), sort),
    [ofType, inputs, sort],
  );
  const best = useMemo(() => bestInsurance(rows), [rows]);
  const cheapestId = best && (best.tied === 1 || best.tieBrokenByDeductible) && rows.length > 1 ? best.item.id : null;
  const lowestDeductibleId = uniqueLeaderId(rows, (r) => r.plan.deductible, "min");
  const widestCoverId = uniqueLeaderId(rows, (r) => r.plan.coverageLimit, "max");
  const newest = rows.reduce<string | null>((m, r) => (!m || r.plan.updatedAt > m ? r.plan.updatedAt : m), null);

  const updateParam = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    next.set(key, value);
    setLocation(`/insurance?${next}`, { replace: true });
  };

  const pickFor = (id: number): string | undefined => {
    if (id === cheapestId) return "الأقل تكلفة لإجاباتك";
    if (id === lowestDeductibleId) return "الأقل تحمّلاً في القائمة";
    if (id === widestCoverId) return "الأعلى حد تغطية في القائمة";
    return undefined;
  };
  // «ليش هذي؟» — only what the data shows: cost rank, deductible, the first coverages, the first exclusion.
  const winner = best?.item ?? null;
  // The next-cheapest plan by estimate (ties: lower deductible), whatever sort the list is shown in.
  const runnerUp = winner
    ? rows
        .filter((r) => r.id !== winner.id && r.estimate != null)
        .sort((a, b) => (a.estimate as number) - (b.estimate as number) || (a.plan.deductible ?? Infinity) - (b.plan.deductible ?? Infinity))[0] ?? null
    : null;
  // A coverage line this plan has and at least one other plan of the type lacks — a real difference, not a brochure line.
  const distinctCover = winner
    ? winner.plan.coverageAr.find((c) => ofType.some((p) => p.id !== winner.id && !p.coverageAr.includes(c))) ?? null
    : null;
  const reasons: InsuranceReason[] = [];
  if (best && winner) {
    reasons.push({ text: insuranceAnswerReason(best) });
    const d = winner.plan.deductible;
    if (d != null) {
      if (winner.id === lowestDeductibleId) {
        reasons.push({ text: <>تحمّلها عند المطالبة <b>{formatSAR(d)}</b>، الأقل في القائمة.</> });
      } else if (runnerUp && runnerUp.estimate != null && best.value != null && runnerUp.plan.deductible != null) {
        const gap = runnerUp.estimate - best.value;
        const rd = runnerUp.plan.deductible;
        reasons.push({
          text: (
            <>
              الأرخص بعدها ({runnerUp.plan.providerNameAr}) {gap > 0 ? <>أغلى بـ <b>{formatSAR(gap)}</b></> : "بنفس التكلفة"}
              {rd < d ? <>، وتحمّلها أقل: {formatSAR(rd)} مقابل {formatSAR(d)} هنا.</> : rd > d ? <>، وتحمّلها أعلى: {formatSAR(rd)} مقابل {formatSAR(d)} هنا.</> : <> وبنفس التحمّل ({formatSAR(d)}).</>}
            </>
          ),
          tone: rd < d ? "note" : "good",
        });
      }
    }
    if (distinctCover) {
      reasons.push({ text: <>فيها <b>{distinctCover}</b>، وهذي مو موجودة في كل الخطط.</> });
    } else if (winner.plan.coverageAr.length) {
      reasons.push({ text: <>تغطي <b>{winner.plan.coverageAr.length}</b> {winner.plan.coverageAr.length === 1 ? "بند" : "بنود"}، تلقاها كاملة تحت «التغطية والشروط».</> });
    }
    // The first exclusion is already a fact row; here only the rest, so nothing is said twice.
    const moreExcl = winner.plan.exclusionsAr.length - 1;
    if (moreExcl > 0) reasons.push({ tone: "note", text: <>فيه {moreExcl === 1 ? "استثناء ثاني" : moreExcl === 2 ? "استثناءين ثانيين" : `${moreExcl} استثناءات ثانية`}، شوفها تحت «التغطية والشروط» قبل تشتري.</> });
  }
  const moneyFor = (row: (typeof rows)[number]) => {
    if (row.estimate == null) return undefined;
    if (best && row.id === best.item.id) return { label: "تكلفتك التقديرية", sub: `${premiumUnit(type)} · تقديري حتى عرض السعر`, value: formatSAR(row.estimate) };
    if (best && best.value != null && row.estimate >= best.value) {
      const diff = row.estimate - best.value;
      return diff === 0
        ? { label: "نفس تكلفة الأنسب", sub: premiumUnit(type), value: formatSAR(row.estimate) }
        : { label: "الفرق عن الأنسب", sub: premiumUnit(type), value: `+${formatSAR(diff)}` };
    }
    return { label: "التكلفة التقديرية", sub: premiumUnit(type), value: formatSAR(row.estimate) };
  };
  const trayItems = insuranceIds
    .map((id) => plans?.find((p) => p.id === id))
    .filter((p): p is NonNullable<typeof p> => !!p)
    .map((p) => ({ id: p.id, name: p.nameAr }));
  const otherTypes = TYPES.filter((t) => t !== type);

  return (
    <div className="rp-lists rp-finance">
      <IconStrip
        label="وش تبي تأمّن؟"
        active={`/insurance?type=${type}`}
        items={TYPES.map((t) => ({
          label: TYPE_CHOICE[t],
          href: `/insurance?type=${t}`,
          icon: TYPE_ICONS[t],
        }))}
      />

      <PageBand art={<BandArt illus="insurance" />}
        tone="band"
        updated={newest ? formatDate(newest) : null}
        title={`قارن ${INSURANCE_TYPE_LABELS[type]}`}
        dek="الأنسب لك، مو بس الأرخص. كم سؤال بسيط، ونرتّب لك الخطط بالتكلفة والتحمّل وإيش تغطي."
        crumbs={[{ label: "التأمين", href: "/insurance" }, { label: INSURANCE_TYPE_LABELS[type] }]}
      />

      <div className="rp-container rp-list-page py-6 md:py-10">
        <div className="min-w-0 space-y-5">
          <InsuranceAnswers>
            <InsuranceFields type={type} inputs={inputs} set={set} />
          </InsuranceAnswers>

          {isLoading ? (
            <div className="space-y-5" role="status" aria-label="جارٍ تحميل الخطط">
              {[1, 2, 3].map((i) => <div key={i} className="h-56 animate-pulse rounded-[22px] bg-[var(--rp-surface-2)]" />)}
            </div>
          ) : error ? (
            <NoticeBox tone="error">
              <div className="space-y-2">
                <p>ما قدرنا نحمّل خطط التأمين الحين.</p>
                <button type="button" className="btn-outline" onClick={() => void refetch()}>جرّب مرة ثانية</button>
              </div>
            </NoticeBox>
          ) : rows.length ? (
            <div className="space-y-5">
              {best && winner && (
                <div id={WINNER_ID} tabIndex={-1} className="ib-winner scroll-mt-24" data-testid="answer-best-insurance">
                  <InsuranceBox
                    plan={winner.plan}
                    estimate={winner.estimate}
                    badge="الأنسب لإجاباتك"
                    featured
                    headingLevel={2}
                    reasons={reasons}
                    money={moneyFor(winner)}
                    peers={ofType}
                    isCompared={insuranceIds.includes(winner.id)}
                    onCompareToggle={toggleInsurance}
                    testIdPrefix="insurance-winner"
                  />
                </div>
              )}
              <div id="plans" className="ib-sec scroll-mt-24">
                <h2 data-testid="text-insurance-count">{winner ? "الباقي، بالترتيب" : "الخطط"} <small>({winner ? rows.length - 1 : rows.length})</small></h2>
                <label className="rp-list-sort">
                  <span>رتّب:</span>
                  <select data-testid="select-insurance-sort" value={sort} onChange={(e) => updateParam("sort", e.target.value)}>
                    {Object.entries(INSURANCE_SORT_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                  <ChevronDown className="h-[18px] w-[18px]" aria-hidden />
                </label>
              </div>
              <InsuranceBoxGrid testId="table-insurance" label={`${winner ? "باقي الخطط" : "الخطط"}: ${winner ? rows.length - 1 : rows.length}`}>
                {rows.filter((row) => !winner || row.id !== winner.id).map((row) => (
                  <InsuranceBox
                    key={row.plan.id}
                    plan={row.plan}
                    estimate={row.estimate}
                    badge={pickFor(row.plan.id)}
                    money={moneyFor(row)}
                    peers={ofType}
                    isCompared={insuranceIds.includes(row.plan.id)}
                    onCompareToggle={toggleInsurance}
                  />
                ))}
              </InsuranceBoxGrid>
              <IndicativeLine kind="insurance" />
            </div>
          ) : (
            <EmptyState
              art="search"
              title={`ما عندنا خطط ${INSURANCE_TYPE_LABELS[type]} للحين`}
              text="وش تبي تأمّن غيرها؟"
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  {otherTypes.map((t) => (
                    <Link key={t} href={`/insurance?type=${t}`} className="btn-outline no-underline" data-testid={`link-insurance-empty-${t}`}>{TYPE_CHOICE[t]}</Link>
                  ))}
                </div>
              }
            />
          )}

        </div>
      </div>

      {best && winner && (
        <InsuranceJumpBar
          targetId={WINNER_ID}
          name={winner.plan.providerNameAr}
          value={winner.estimate == null ? null : formatSAR(winner.estimate)}
          hidden={trayItems.length > 0}
        />
      )}
      <FinanceCompareTray section="insurance" items={trayItems} onRemove={(id) => toggleInsurance(id, false)} onClear={clearInsurance} />
    </div>
  );
}

function InsuranceFields({
  type,
  inputs,
  set,
}: {
  type: InsuranceType;
  inputs: InsuranceInputs;
  set: <K extends keyof InsuranceInputs>(key: K, value: InsuranceInputs[K]) => void;
}) {
  const claimYears = (
    <Segments
      legend="كم سنة بدون مطالبات؟"
      name="claim-free"
      value={String(Math.min(5, inputs.claimFreeYears))}
      options={["0", "1", "2", "3", "4", "5"].map((v) => ({ value: v, label: v === "5" ? "5+" : v }))}
      onChange={(v) => set("claimFreeYears", Number(v))}
    />
  );
  const driverAge = <AmountField label="عمر السائق" testId="input-driver-age" unit="سنة" value={inputs.driverAge} min={18} max={80} step={1} onChange={(v) => set("driverAge", v)} />;
  switch (type) {
    case "motor_comprehensive":
      return (
        <>
          <AmountField label="كم قيمة سيارتك؟" testId="input-car-value" value={inputs.carValue} min={20_000} max={500_000} step={5_000} onChange={(v) => set("carValue", v)} />
          {driverAge}
          {claimYears}
        </>
      );
    case "motor_tpl":
      return (
        <>
          {driverAge}
          {claimYears}
        </>
      );
    case "medical":
      return (
        <>
          <Segments
            legend="كم عمرك؟"
            name="age-band"
            value={inputs.ageBand}
            options={(Object.keys(AGE_BAND_LABELS) as AgeBand[]).map((v) => ({ value: v, label: AGE_BAND_LABELS[v] }))}
            onChange={(v) => set("ageBand", v)}
          />
          <AmountField label="كم تابع معك؟" testId="input-dependants" unit="" value={inputs.dependants} min={0} max={8} step={1} onChange={(v) => set("dependants", v)} hint="الزوج أو الزوجة والعيال" />
        </>
      );
    case "travel":
      return (
        <>
          <Segments
            legend="وين مسافر؟"
            name="region"
            value={inputs.region}
            options={(Object.keys(REGION_LABELS) as TravelRegion[]).map((v) => ({ value: v, label: REGION_LABELS[v] }))}
            onChange={(v) => set("region", v)}
          />
          <AmountField label="كم يوم الرحلة؟" testId="input-trip-days" unit="يوم" value={inputs.tripDays} min={1} max={90} step={1} onChange={(v) => set("tripDays", v)} />
        </>
      );
    case "home":
      return <AmountField label="كم قيمة بيتك ومحتوياته؟" testId="input-property-value" value={inputs.propertyValue} min={100_000} max={5_000_000} step={50_000} onChange={(v) => set("propertyValue", v)} />;
  }
}
