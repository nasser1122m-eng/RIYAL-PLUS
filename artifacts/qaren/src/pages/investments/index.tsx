import { useMemo, useState, type CSSProperties, type SyntheticEvent } from "react";
import { useListPlatforms, type InvestmentPlatform, type InvestmentType } from "@workspace/api-client-react";
import { Link, useSearch } from "wouter";
import { Building2, ChartCandlestick, Check, ChevronLeft, Clock3, Crosshair, FileText, HandCoins, LayoutList, Shield, TimerReset, type LucideIcon } from "lucide-react";
import { NoticeBox } from "@/components/rp/primitives";
import { brandIsLight } from "@/components/rp/offer-box";
import { getBrandLogo } from "@/lib/brand-assets";
import { formatNumber, formatSAR } from "@/lib/format";
import { INVESTMENT_TYPE_LABELS } from "@/lib/labels";
import { usePageMeta } from "@/lib/page-meta";
import { trackEvent } from "@/lib/analytics";
import { trackProductVisit } from "@/lib/apply-link";
import "@/components/rp/investments-page.css";

/**
 * The investments page (Nov 2026 v6) — the «best brokers» anatomy every big comparison site uses, on the Riyal+ layout:
 * the /offers hero with the kinds as chips · a small growth calculator · «ترتيبنا» (picks from the published figures only,
 * every row the same shape) · one comparison table
 * per kind (platform · minimum · fees · licence · open / details) · «قبل ما تستثمر» · «مو جاهز؟ وفّر أول».
 * No small grey notes: every fact is dark, 14px or larger, and a figure the platform does not publish reads «غير معلن».
 */

type Cat = { id: string; title: string; in: string; who: string; icon: LucideIcon; types: InvestmentType[] };
const CATS: Cat[] = [
  { id: "trade", title: "تداول أسهم", in: "تداول الأسهم", who: "تشتري وتبيع بنفسك. أسهم سعودية وأمريكية وصناديق.", icon: ChartCandlestick, types: ["saudi_stocks", "us_stocks"] },
  { id: "robo", title: "استثمار تلقائي", in: "الاستثمار التلقائي", who: "تحوّل مبلغ شهري والتطبيق يستثمره لك في محفظة جاهزة.", icon: TimerReset, types: ["robo_advisor"] },
  { id: "crowd", title: "تمويل جماعي", in: "التمويل الجماعي", who: "تقرض شركات سعودية وترجع لك فلوسك بربح. فلوسك محجوزة للمدة.", icon: HandCoins, types: ["crowdfunding"] },
  { id: "property", title: "عقار", in: "العقار", who: "حصة من عقار أو صندوق عقاري بدون ما تشتري عقار كامل.", icon: Building2, types: ["real_estate"] },
  { id: "sukuk", title: "صكوك", in: "الصكوك", who: "تشتري صك شركة وتاخذ عائده حتى استحقاقه.", icon: FileText, types: ["sukuk"] },
];
/** A platform sits in one table only: the first kind in CATS it offers. */
const catOf = (p: InvestmentPlatform): Cat | undefined => CATS.find((c) => p.types.some((t) => c.types.includes(t)));
const catForType = (t: InvestmentType): Cat | undefined => CATS.find((c) => c.types.includes(t)) ?? (t === "funds" || t === "savings" ? CATS[0] : undefined);

/* ------------------------------------------------------------------ */
/* The cells. Each one is a published figure or «غير معلن» — never a guess. */
const NA = "غير معلن";
const minCell = (p: InvestmentPlatform) => (p.minInvestment == null ? NA : p.minInvestment === 0 ? "بدون حد أدنى" : formatSAR(p.minInvestment));
function feeCell(p: InvestmentPlatform): string {
  const t = p.feesAr || "";
  if (!t || t.startsWith(NA)) return p.feePercent != null ? `${p.feePercent}% بالسنة` : NA;
  if (t.includes("عمولة التداول")) return "عمولة لكل صفقة";
  if (t.startsWith("أتعاب")) return "أتعاب على كل مشروع";
  const monthly = t.match(/^(\d[\d,.]*)\s*ريال\s*(?:شهرياً|بالشهر)/);
  if (monthly) return `${monthly[1]} ريال بالشهر`;
  const yearly = t.match(/(?:حوالي\s*)?(\d[\d.]*)\s*%\s*(?:سنوياً|بالسنة|من الأصول)/);
  if (yearly) return `${yearly[1]}% بالسنة`;
  if (p.feePercent != null) return `${p.feePercent}% بالسنة`;
  const first = t.split(/[.،(]/)[0].trim();
  return first.length <= 26 ? first : NA;
}
function licenceCell(p: InvestmentPlatform): string {
  if (!p.isLicensed) return "غير مرخّصة";
  if (p.licenseAr.startsWith("تصريح تجريبي")) return "تصريح تجريبي من الهيئة";
  if (p.regulator === "CMA") return "هيئة السوق المالية";
  if (p.regulator === "SAMA") return "البنك المركزي السعودي";
  return "جهة رسمية";
}

/* ------------------------------------------------------------------ */
/* «ترتيبنا»: a pick exists only where one platform is alone on a published figure. Ties and unpublished figures give none. */
type Pick = { platform: InvestmentPlatform; label: string };
function uniqueMin(list: InvestmentPlatform[], get: (p: InvestmentPlatform) => number | null, lowest = true): InvestmentPlatform | null {
  const have = list.filter((p) => get(p) != null);
  if (have.length < 2) return null;
  const sorted = [...have].sort((a, b) => (lowest ? 1 : -1) * ((get(a) as number) - (get(b) as number)));
  return get(sorted[0]) === get(sorted[1]) ? null : sorted[0];
}
function picksFor(cat: Cat, list: InvestmentPlatform[]): Pick[] {
  const out: Pick[] = [];
  const add = (p: InvestmentPlatform | null, label: string) => {
    if (!p) return;
    const hit = out.find((o) => o.platform.id === p.id);
    if (hit) hit.label = `${hit.label} و${label}`; else out.push({ platform: p, label });
  };
  add(uniqueMin(list, (p) => p.minInvestment), "أقل حد أدنى");
  add(uniqueMin(list, (p) => p.feePercent), "أقل رسوم معلنة");
  add(uniqueMin(list, (p) => p.publishedReturnMax, false), "أعلى عائد معلن");
  const rates = list.filter((p) => p.defaultRatePercent != null);
  if (rates.length === 1) add(rates[0], "الوحيد اللي ينشر نسبة التعثر");
  return out;
}
/** «منصة واحدة / منصتان / 3 منصات / 11 منصة». */
const countPlatforms = (n: number) => (n === 1 ? "منصة واحدة" : n === 2 ? "منصتان" : n <= 10 ? `${n} منصات` : `${n} منصة`);

/* ------------------------------------------------------------------ */
/* Order inside a table: the platforms that publish more of their figures first, then by name. No popularity, no paid order. */
const published = (p: InvestmentPlatform) => [p.minInvestment, p.feePercent, p.defaultRatePercent, p.publishedReturnMax].filter((v) => v != null).length;
const sortForShow = (list: InvestmentPlatform[]) => [...list].sort((a, b) => published(b) - published(a) || a.nameAr.localeCompare(b.nameAr, "ar"));

/* ------------------------------------------------------------------ */
export default function InvestmentsPage() {
  usePageMeta({
    title: "أفضل منصات الاستثمار في السعودية — مرخّصة ومقارنة بالأرقام",
    description: "منصات الاستثمار السعودية المرخّصة في جدول واحد: تداول أسهم، استثمار تلقائي، تمويل جماعي، عقار، وصكوك — الحد الأدنى والرسوم والترخيص لكل منصة.",
  });
  const search = useSearch();
  const params = useMemo(() => new URLSearchParams(search), [search]);
  const requestedType = params.get("type") as InvestmentType | null;
  const onlyCat = requestedType && requestedType in INVESTMENT_TYPE_LABELS ? catForType(requestedType) ?? null : null;

  const { data: platforms, isLoading, error, refetch } = useListPlatforms({ limit: 200 });
  const all = useMemo(() => (platforms ?? []).filter((p) => !p.archivedAt), [platforms]);

  const tables = useMemo(() => {
    const groups = CATS.map((cat) => ({ cat, list: sortForShow(all.filter((p) => catOf(p)?.id === cat.id)) })).filter((g) => g.list.length > 0);
    // The picks in «ترتيبنا» lead their kind's row (first card on a phone, first rows of the table), then the usual order.
    return groups.map((g) => {
      const picks = picksFor(g.cat, g.list);
      const picked = new Set(picks.map((pk) => pk.platform.id));
      return { ...g, picks, list: [...g.list.filter((p) => picked.has(p.id)), ...g.list.filter((p) => !picked.has(p.id))] };
    });
  }, [all]);
  const shown = onlyCat ? tables.filter((t) => t.cat.id === onlyCat.id) : tables;

  return (
    <div className="rp-lists rp-investments-page">
      <section className="ih" aria-labelledby="ih-title">
        <div className="rp-container ih-in">
          <nav className="ih-crumb" aria-label="مسار الصفحة"><Link href="/">الرئيسية</Link> › {onlyCat ? <><Link href="/investments">الاستثمار</Link> › {onlyCat.title}</> : "الاستثمار"}</nav>
          <h1 id="ih-title">أفضل منصات <b>الاستثمار</b> في السعودية</h1>
          <p>مرخّصة من هيئة السوق المالية أو البنك المركزي. قارن الحد الأدنى والرسوم وافتح الحساب من المنصة نفسها.</p>
          <nav className="ih-cats" aria-label="أنواع الاستثمار">
            <Link href="/investments" className="ih-cat" aria-current={onlyCat ? undefined : "page"} data-testid="chip-type-all">الكل</Link>
            {CATS.map((c) => (
              <a key={c.id} href={onlyCat ? `/investments?type=${c.types[0]}` : `#cat-${c.id}`} className="ih-cat" aria-current={onlyCat?.id === c.id ? "page" : undefined} onClick={() => trackEvent("list_filter_changed", { entity: "platform", filter: "kind", value: c.id })} data-testid={`chip-type-${c.id}`}>{c.title}</a>
            ))}
          </nav>
        </div>
      </section>

      <div className="rp-container rp-list-page">
        {!onlyCat && <GrowthCalc />}
        {isLoading ? (
          <div className="iv-skeleton" role="status" aria-label="جارٍ تحميل المنصات">{[1, 2, 3].map((i) => <div key={i} />)}</div>
        ) : error ? (
          <div className="iv-msg">
            <NoticeBox tone="error">
              <div className="space-y-2">
                <p>تعذر تحميل المنصات مؤقتاً. هذا لا يعني أنها حُذفت.</p>
                <button type="button" className="btn-outline" onClick={() => void refetch()}>إعادة المحاولة</button>
              </div>
            </NoticeBox>
          </div>
        ) : shown.length === 0 ? (
          <div className="iv-msg"><NoticeBox>ما عندنا منصات بهذا النوع بعد. <Link href="/investments">كل الأنواع</Link></NoticeBox></div>
        ) : (
          <>
            {!onlyCat && <Ranking tables={tables} />}
            {shown.map((t) => <CatTable key={t.cat.id} cat={t.cat} list={t.list} picks={t.picks} />)}
          </>
        )}

        {onlyCat && <p className="iv-back"><Link href="/investments">← كل الأنواع</Link></p>}

        <section className="pre" aria-labelledby="pre-h">
          <h2 id="pre-h">قبل ما تستثمر</h2>
          <p>أربع أسئلة تجاوب عليها أول، وبعدها تختار المنصة.</p>
          <div className="pre-grid">
            <div className="pre-c"><span className="pre-ic" aria-hidden><Crosshair size={22} strokeWidth={2} /></span><b>هدفك</b><span>بيت؟ تقاعد؟ مبلغ للطوارئ؟ الهدف يحدد النوع.</span></div>
            <div className="pre-c"><span className="pre-ic" aria-hidden><Shield size={22} strokeWidth={2} /></span><b>تحمّلك للخسارة</b><span>الأعلى عائداً ممكن ينزل. اختر اللي تنام معه مرتاح.</span></div>
            <div className="pre-c"><span className="pre-ic" aria-hidden><LayoutList size={22} strokeWidth={2} /></span><b>وقتك</b><span>تبي تتابع بنفسك، أو تطبيق يدير لك؟</span></div>
            <div className="pre-c"><span className="pre-ic" aria-hidden><Clock3 size={22} strokeWidth={2} /></span><b>مدّتك</b><span>الاستثمار لـ 5 سنوات فأكثر. تحتاج الفلوس قريب؟ وفّرها.</span></div>
          </div>
        </section>

        <section className="save" aria-labelledby="save-h">
          <div className="save-t"><b id="save-h">مو جاهز تستثمر؟ وفّر أول.</b><span>سدّد ديون البطاقات، وخلّ عندك مصاريف 6 أشهر محفوظة، وبعدها ابدأ.</span></div>
          <Link href="/cards?category=no_fee" className="save-go" data-testid="link-save-first">شوف بطاقات بدون رسوم</Link>
        </section>

        <p className="iv-last">ريال+ ما يعطي نصيحة استثمارية. الأرقام من صفحات المنصات، والمنصة اللي ما تنشر رقم نكتب «غير معلن». <Link href="/how-we-compare">كيف نرتّب؟</Link></p>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
type Table = { cat: Cat; list: InvestmentPlatform[]; picks: Pick[] };

/**
 * «ترتيبنا»: only real picks, every row the same shape — the kind's icon · the platform · why (and in which kind) · ←.
 * The whole row opens that kind's table. A kind with no pick (a tie, or nothing published) is not listed here;
 * with no pick at all the box is not shown.
 */
function Ranking({ tables }: { tables: Table[] }) {
  const rows = tables.flatMap(({ cat, picks }) => picks.map((pk) => ({ cat, pk })));
  if (rows.length === 0) return null;
  const year = new Date().getFullYear();
  return (
    <section className="rank" aria-labelledby="rank-h" data-testid="section-ranking">
      <h2 id="rank-h">ترتيبنا لعام {year}</h2>
      <ul>
        {rows.map(({ cat, pk }) => {
          const Icon = cat.icon;
          return (
            <li key={`${cat.id}-${pk.platform.id}`}>
              <a href={`#cat-${cat.id}`} className="rank-row" data-testid={`rank-${pk.platform.slug}`}>
                <span className="rank-ic" aria-hidden><Icon size={22} strokeWidth={2} /></span>
                <span className="rank-t"><b>{pk.platform.nameAr}</b><span>{pk.label} في {cat.in}</span></span>
                <ChevronLeft size={22} className="rank-go" aria-hidden />
              </a>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* The growth example (small): monthly deposits for N years at a flat rate the visitor picks. Arithmetic only. */
const RATES = [{ pct: 4, label: "هادي" }, { pct: 7, label: "متوازن" }, { pct: 10, label: "نمو" }];
function growth(monthly: number, years: number, ratePct: number) {
  const months = Math.max(1, Math.round(years * 12));
  const r = ratePct / 100 / 12;
  const step = Math.max(1, Math.floor(months / 24));
  const series: number[] = [0];
  const flat: number[] = [0];
  let bal = 0;
  for (let m = 1; m <= months; m++) {
    bal = bal * (1 + r) + monthly;
    if (m % step === 0 || m === months) {
      series.push(bal);
      flat.push(monthly * m);
    }
  }
  return { saved: monthly * months, invested: bal, series, flat };
}
const yearsWord = (n: number) => (n === 1 ? "سنة" : n === 2 ? "سنتين" : n <= 10 ? "سنين" : "سنة");

function GrowthCalc() {
  const [monthly, setMonthly] = useState(1000);
  const [years, setYears] = useState(10);
  const [rate, setRate] = useState(4);
  const g = useMemo(() => growth(monthly, years, rate), [monthly, years, rate]);
  const max = Math.max(g.invested, g.saved, 1);
  const W = 240, H = 64, pad = 4;
  const path = (arr: number[]) => arr.map((v, i) => `${i === 0 ? "M" : "L"}${((i / Math.max(1, arr.length - 1)) * W).toFixed(1)} ${(H - pad - (v / max) * (H - 2 * pad)).toFixed(1)}`).join(" ");
  return (
    <section className="gc" aria-labelledby="gc-h" data-testid="growth-calculator">
      <div className="gc-ask">
        <h2 id="gc-h">كم تصير فلوسك؟</h2>
        <p className="gc-q">
          لو حطيت{" "}
          <input aria-label="كم تحط كل شهر بالريال" type="number" inputMode="numeric" dir="ltr" min={0} max={100000} step={100} value={monthly} onChange={(e) => setMonthly(Math.max(0, Math.min(100000, Math.round(Number(e.target.value)) || 0)))} data-testid="input-growth-monthly" style={{ width: `${Math.max(3, String(monthly).length + 1)}ch` }} />
          {" "}ريال كل شهر لمدة{" "}
          <input aria-label="كم سنة" type="number" inputMode="numeric" dir="ltr" min={1} max={40} step={1} value={years} onChange={(e) => setYears(Math.max(1, Math.min(40, Math.round(Number(e.target.value)) || 1)))} data-testid="input-growth-years" style={{ width: `${Math.max(2, String(years).length + 1)}ch` }} />
          {" "}{yearsWord(years)}
        </p>
        <div className="gc-pills" role="group" aria-label="العائد السنوي في المثال">
          {RATES.map((r) => (
            <button key={r.pct} type="button" className={`gc-pill${rate === r.pct ? " is-on" : ""}`} aria-pressed={rate === r.pct} onClick={() => { setRate(r.pct); trackEvent("calculator_submitted", { calculator: "growth_example", rate: r.pct }); }} data-testid={`chip-rate-${r.pct}`}>
              {r.label} {r.pct}%
            </button>
          ))}
        </div>
      </div>
      <div className="gc-out">
        <svg className="gc-chart" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden>
          <path d={`${path(g.series)} L${W} ${H} L0 ${H} Z`} className="gc-fill" />
          <path d={path(g.flat)} className="gc-flat" />
          <path d={path(g.series)} className="gc-line" />
        </svg>
        <b data-testid="text-growth-invested">تصير {formatSAR(Math.round(g.invested))}</b>
        <span>بدل {formatSAR(g.saved)} لو خليتها بالحساب. مثال بعائد ثابت {rate}% بالسنة، مو وعد.</span>
      </div>
    </section>
  );
}

const VISIBLE = 4;

function CatTable({ cat, list, picks }: Table) {
  const [open, setOpen] = useState(false);
  const Icon = cat.icon;
  // Every platform is rendered: a phone swipes through all of them; a wider screen shows VISIBLE until «شوف الباقية».
  const rest = open ? 0 : Math.max(0, list.length - VISIBLE);
  return (
    <section id={`cat-${cat.id}`} className="iv-sec" aria-labelledby={`cat-${cat.id}-h`} data-testid={`section-${cat.id}`}>
      <div className="iv-sec-h">
        <h2 id={`cat-${cat.id}-h`}><span className="iv-sec-ic" aria-hidden><Icon size={22} strokeWidth={2} /></span>{cat.title}</h2>
        <span className="iv-sec-n">{countPlatforms(list.length)}</span>
      </div>
      <p className="iv-who">{cat.who}</p>
      <div className={`tbl rp-swipe${open ? " is-open" : ""}`}>
        <div className="tbl-head" aria-hidden><span>المنصة</span><span>الحد الأدنى</span><span>الرسوم</span><span>الترخيص</span><span /></div>
        {list.map((p, i) => <Row key={p.id} platform={p} pick={picks.find((pk) => pk.platform.id === p.id) ?? null} extra={i >= VISIBLE} />)}
        {rest > 0 && (
          <button type="button" className="tbl-more" onClick={() => setOpen(true)} data-testid={`button-more-${cat.id}`}>
            {rest === 1 ? "شوف المنصة الباقية" : rest === 2 ? "شوف المنصتين الباقيتين" : `شوف الـ ${rest} الباقية`}
          </button>
        )}
      </div>
    </section>
  );
}

function Row({ platform: p, pick, extra }: { platform: InvestmentPlatform; pick: Pick | null; extra: boolean }) {
  const href = `/investments/${p.slug}`;
  return (
    <div className={`tr${extra ? " is-extra" : ""}`} data-testid={`platform-row-${p.id}`}>
      {pick && <span className="tr-best"><Check size={16} aria-hidden />{pick.label}</span>}
      <div className="tr-co">
        <Logo platform={p} />
        <div className="tr-nm"><Link href={href} className="tr-name">{p.nameAr}</Link>{p.summaryAr && <span>{p.summaryAr}</span>}</div>
      </div>
      <dl className="tr-fx">
        <div><dt>الحد الأدنى</dt><dd>{minCell(p)}</dd></div>
        <div><dt>الرسوم</dt><dd>{feeCell(p)}</dd></div>
        <div><dt>الترخيص</dt><dd>{licenceCell(p)}</dd></div>
      </dl>
      <div className="tr-acts">
        {p.website && <a href={p.website} target="_blank" rel="noreferrer" className="tr-open" onClick={() => trackProductVisit("platform", p, "platforms_list")} data-testid={`link-open-${p.id}`}>افتح حساب</a>}
        <Link href={href} className="tr-det" data-testid={`link-details-${p.id}`}>التفاصيل</Link>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/** A logo that is mostly light vanishes on the light tile: the tile goes dark for it. */
function logoIsLight(e: SyntheticEvent<HTMLImageElement>): boolean {
  const img = e.currentTarget;
  try {
    const w = 24, h = 24;
    const canvas = document.createElement("canvas");
    canvas.width = w; canvas.height = h;
    const g = canvas.getContext("2d", { willReadFrequently: true });
    if (!g) return false;
    g.drawImage(img, 0, 0, w, h);
    const px = g.getImageData(0, 0, w, h).data;
    let lum = 0, n = 0;
    for (let i = 0; i < px.length; i += 4) {
      if (px[i + 3] < 96) continue;
      lum += 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2];
      n++;
    }
    return n > 0 && lum / n > 190;
  } catch {
    return false;
  }
}

function Logo({ platform: p, size }: { platform: InvestmentPlatform; size?: "s" }) {
  const logo = p.logoUrl || getBrandLogo(p.nameAr) || getBrandLogo(p.nameEn);
  const [failed, setFailed] = useState(false);
  const [light, setLight] = useState(false);
  const letter = !logo || failed;
  const style = { ["--lg-brand" as string]: p.brandColor || "var(--rp-green-900)" } as CSSProperties;
  return (
    <span className={`lg${size === "s" ? " lg--s" : ""}${letter ? " is-letter" : ""}${letter && brandIsLight(p.brandColor) ? " is-light" : ""}${light ? " is-dark" : ""}`} style={style} aria-hidden>
      {letter ? <b>{Array.from(p.nameAr.trim().replace(/^ال(?=.{2,})/, ""))[0] ?? "؟"}</b> : <img src={logo} alt="" loading="lazy" onError={() => setFailed(true)} onLoad={(e) => { if (logoIsLight(e)) setLight(true); }} />}
    </span>
  );
}
