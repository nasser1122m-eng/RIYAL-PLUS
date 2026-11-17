import { useState } from "react";
import { Link, useParams } from "wouter";
import { Check, Copy } from "lucide-react";
import {
  useGetMarketIndex,
  useGetMarketIndexEdition,
  type MarketIndexCardChange,
  type MarketIndexChangeField,
  type MarketIndexChanges,
  type MarketIndexEdition,
  type MarketIndexSummary,
  type MarketItem,
  type MarketTile,
} from "@workspace/api-client-react";
import { PageBand } from "@/components/rp/shell";
import { BandArt } from "@/components/rp/band-art";
import { EmptyState, NoticeBox, SectionHeading } from "@/components/rp/primitives";
import { copyText } from "@/lib/clipboard";
import { formatDate, formatNumber } from "@/lib/format";
import "@/components/rp/value.css";
import "@/components/rp/market-index.css";
import { isNotFoundError, usePageMeta } from "@/lib/page-meta";

/** Published rates are shown as entered (0.155% is a real fee), so up to three decimals. */
function figure(value: number, unit: MarketTile["unit"] | MarketIndexChangeField["unit"]) {
  if (unit === "sar") return `${new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(value)} ريال`;
  if (unit === "percent") return `${new Intl.NumberFormat("en-US", { maximumFractionDigits: 3 }).format(value)}%`;
  return formatNumber(value);
}
const fieldValue = (value: number | null, unit: MarketIndexChangeField["unit"]) =>
  value == null ? "غير معلن" : <bdi>{figure(value, unit)}</bdi>;

const TIE_NOUNS = { card: ["بطاقة أخرى", "بطاقتان أخريان", "بطاقات أخرى", "بطاقة أخرى"], offer: ["عرض آخر", "عرضان آخران", "عروض أخرى", "عرضاً آخر"], platform: ["منصة أخرى", "منصتان أخريان", "منصات أخرى", "منصة أخرى"] } as const;
function tieLine(count: number, kind: MarketItem["kind"]) {
  const [one, two, few, many] = TIE_NOUNS[kind];
  return `وتشاركها ${count === 1 ? one : count === 2 ? two : `${formatNumber(count)} ${count <= 10 ? few : many}`} بالقيمة نفسها`;
}

function ItemName({ item, linked }: { item: MarketItem; linked: boolean }) {
  const body = <>{item.nameAr}{item.subtitleAr && <small> — {item.subtitleAr}</small>}</>;
  return linked ? <Link href={item.href}>{body}</Link> : <span>{body}</span>;
}

function ShareBlock({ edition }: { edition: MarketIndexEdition }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const url = `${window.location.origin}${import.meta.env.BASE_URL.replace(/\/$/, "")}/market-index/${edition.month}`;
  const text = [edition.titleAr, ...edition.content.summaryLinesAr.map((l) => `• ${l}`), edition.content.citationAr, url].join("\n");
  return <section className="rp-mi-share" aria-labelledby="mi-share-title">
    <div className="rp-mi-share-head">
      <h2 id="mi-share-title">الخلاصة</h2>
      <button type="button" className="rp-mi-copy" data-testid="button-copy-index-summary" onClick={async () => setState((await copyText(text)) ? "copied" : "failed")}>
        {state === "copied" ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />} {state === "copied" ? "نُسخ الملخص" : "انسخ الملخص"}
      </button>
    </div>
    <ul>{edition.content.summaryLinesAr.map((line) => <li key={line}>{line}</li>)}</ul>
    <p className="rp-mi-cite" data-testid="text-index-citation">{edition.content.citationAr}</p>
    <p className="sr-only" aria-live="polite">{state === "copied" ? "نُسخ الملخص مع سطر المصدر" : state === "failed" ? "تعذر النسخ؛ حدّد النص وانسخه يدوياً" : ""}</p>
    {state === "failed" && <p className="rp-mi-note">تعذر النسخ تلقائياً؛ حدّد النص أعلاه وانسخه يدوياً.</p>}
  </section>;
}

function Tiles({ edition }: { edition: MarketIndexEdition }) {
  const groups = edition.content.groups.filter((g) => g.tiles.length > 0);
  return <>{groups.map((group) => <section key={group.key} className="rp-mi-group" aria-labelledby={`mi-${group.key}`}>
    <SectionHeading id={`mi-${group.key}`} title={group.labelAr} rule />
    <div className="rp-market rp-market--hub"><div className="rp-market-tiles">{group.tiles.map((tile) => <article className="rp-market-tile" key={tile.key} data-testid={`tile-${tile.key}`}>
      <h3>{tile.labelAr}</h3>
      <strong className="rp-market-figure"><bdi>{figure(tile.best.value, tile.unit)}</bdi></strong>
      <Link href={tile.best.item.href} className="rp-market-item">{tile.best.item.imageUrl && <img src={tile.best.item.imageUrl} alt="" onError={(e) => { e.currentTarget.hidden = true; }} />}<span>{tile.best.item.nameAr}{tile.best.item.subtitleAr && <small>{tile.best.item.subtitleAr}</small>}</span></Link>
      {tile.best.tiedCount > 0 && <p className="rp-market-tie">{tieLine(tile.best.tiedCount, tile.best.item.kind)}</p>}
      {tile.average && <div className="rp-market-average"><span>{tile.averageLabelAr}: <b><bdi>{figure(tile.average.value, tile.unit)}</bdi></b></span><span>من {formatNumber(tile.average.sampleSize)} قيمة معلنة</span></div>}
    </article>)}</div></div>
  </section>)}</>;
}

function ChangeList({ title, items, linked }: { title: string; items: MarketItem[]; linked: boolean }) {
  if (!items.length) return null;
  return <div className="rp-mi-change"><h3>{title} <span>({formatNumber(items.length)})</span></h3>
    <ul>{items.map((item) => <li key={item.id}><ItemName item={item} linked={linked} /></li>)}</ul></div>;
}
function FieldChangeList({ title, items }: { title: string; items: MarketIndexCardChange[] }) {
  if (!items.length) return null;
  return <div className="rp-mi-change"><h3>{title} <span>({formatNumber(items.length)})</span></h3>
    <ul>{items.map((change) => <li key={change.item.id}><ItemName item={change.item} linked />
      <ul className="rp-mi-fields">{change.fields.map((f) => <li key={f.key}>{f.labelAr}: {fieldValue(f.before, f.unit)} ← {fieldValue(f.after, f.unit)}</li>)}</ul>
    </li>)}</ul></div>;
}

function Changes({ changes }: { changes: MarketIndexChanges | null }) {
  if (!changes) {
    return <section className="rp-mi-group" aria-labelledby="mi-changes"><SectionHeading id="mi-changes" title="ما الذي تغيّر" rule />
      <p className="rp-mi-note">هذا أول إصدار من المؤشر؛ تبدأ المقارنة الشهرية من الإصدار القادم.</p></section>;
  }
  const empty = !changes.cardsAdded.length && !changes.cardsRemoved.length && !changes.feeChanges.length &&
    !changes.cardsChanged.length && !changes.offersStarted.length && !changes.offersEnded.length;
  return <section className="rp-mi-group" aria-labelledby="mi-changes">
    <SectionHeading id="mi-changes" title={`ما الذي تغيّر منذ ${changes.previousMonthLabelAr}`} rule />
    {empty ? <p className="rp-mi-note">لم تتغير البطاقات أو رسومها أو العروض النشطة منذ الإصدار السابق.</p>
      : <div className="rp-mi-changes">
        <ChangeList title="بطاقات أضيفت" items={changes.cardsAdded} linked />
        <ChangeList title="بطاقات أزيلت" items={changes.cardsRemoved} linked={false} />
        <FieldChangeList title="تغيّرت رسومها" items={changes.feeChanges} />
        <FieldChangeList title="تغيّرت مكافآتها أو شروطها" items={changes.cardsChanged} />
        <ChangeList title="عروض بدأت" items={changes.offersStarted} linked />
        <ChangeList title="عروض انتهت" items={changes.offersEnded} linked={false} />
      </div>}
  </section>;
}

function Archive({ editions, current }: { editions: MarketIndexSummary[]; current: string }) {
  if (editions.length < 1) return null;
  return <section className="rp-mi-group" aria-labelledby="mi-archive"><SectionHeading id="mi-archive" title="الأرشيف" rule />
    <ul className="rp-mi-archive">{editions.map((e) => <li key={e.month}>
      {e.month === current ? <span aria-current="page">{e.titleAr}</span> : <Link href={`/market-index/${e.month}`}>{e.titleAr}</Link>}
      {e.publishedAt && <small>نُشر {formatDate(String(e.publishedAt))}</small>}
    </li>)}</ul></section>;
}

function Edition({ edition, editions }: { edition: MarketIndexEdition; editions: MarketIndexSummary[] }) {
  const { content } = edition;
  return <div className="rp-container rp-mi">
    <div className="rp-mi-meta">
      <span>نُشر {edition.publishedAt ? formatDate(String(edition.publishedAt)) : "غير معلن"}</span>
      <span>آخر تحديث للبيانات في الإصدار: {content.dataUpdatedAt ? formatDate(String(content.dataUpdatedAt)) : "غير معلن"}</span>
      <span>يشمل {formatNumber(content.totals.cards)} بطاقة من {formatNumber(content.totals.banks)} جهة و{formatNumber(content.totals.activeOffers)} عرضاً نشطاً</span>
    </div>
    {edition.introAr && <p className="rp-mi-intro" data-testid="text-index-intro">{edition.introAr}</p>}
    <ShareBlock edition={edition} />
    <Tiles edition={edition} />
    <details className="rp-mi-profile">
      <summary>الإنفاق النموذجي في سطر «صافي القيمة»</summary>
      <p>راتب <bdi>{figure(content.typicalSpending.monthlySalary, "sar")}</bdi> وإنفاق <bdi>{figure(content.typicalSpending.monthlySpend, "sar")}</bdi> شهرياً، موزعاً كالتالي:</p>
      <ul>{content.typicalSpending.lines.map((l) => <li key={l.labelAr}>{l.labelAr}: <bdi>{figure(l.monthly, "sar")}</bdi></li>)}</ul>
      <p>الصافي = المكافآت السنوية − الرسوم السنوية − رسوم المشتريات الدولية. لبطاقات الكاش باك بالريال فقط، ولمن يستوفي الحد الأدنى المعلن للراتب. احسب صافي القيمة لإنفاقك من <Link href="/best-card">أفضل بطاقة لك</Link>.</p>
    </details>
    <Changes changes={content.changes} />
    <Archive editions={editions} current={edition.month} />
    <NoticeBox>الأرقام مأخوذة من الشروط المنشورة كما سُجلت في ريال+ وقت إعداد الإصدار، ولا تتغير بعد نشره. ما لم يُعلن لا يدخل المقارنة. تحقق من أحدث التفاصيل لدى الجهة المصدرة. <Link href="/how-we-compare">منهجية المقارنة</Link></NoticeBox>
  </div>;
}

export default function MarketIndexPage() {
  const params = useParams<{ month?: string }>();
  const month = params.month;
  const archive = useGetMarketIndex();
  const single = useGetMarketIndexEdition(month ?? "", { query: { queryKey: ["/api/market-index", month], enabled: !!month, retry: false } });
  const edition = month ? single.data : archive.data?.latest ?? undefined;
  const loading = month ? single.isLoading : archive.isLoading;
  const failed = month ? single.isError : archive.isError;
  usePageMeta({
    title: edition?.titleAr ?? "مؤشر ريال+ الشهري",
    description: edition?.content.summaryLinesAr[0]
      ?? "تقرير شهري ثابت عن سوق البطاقات والعروض في السعودية: كل «أفضل» بمعياره ووحدته، وما تغيّر منذ الشهر السابق.",
    noindex: !!month && isNotFoundError(single.error),
  });
  return <div className="rp-hub">
    <PageBand art={<BandArt illus="compare" />} disclosure={false}
      title={edition?.titleAr ?? "مؤشر ريال+"}
      dek="تقرير شهري ثابت عن سوق البطاقات والعروض في السعودية: كل «أفضل» بمعياره ووحدته، وما تغيّر منذ الشهر السابق."
      crumbs={month ? [{ label: "مؤشر ريال+", href: "/market-index" }, { label: edition?.monthLabelAr ?? month }] : [{ label: "مؤشر ريال+" }]}
    />
    {loading ? <div className="rp-container rp-mi" role="status" aria-label="جارٍ تحميل المؤشر"><span className="rp-value-skeleton" /><span className="rp-value-skeleton" /></div>
      : edition ? <Edition edition={edition} editions={archive.data?.editions ?? []} />
      : <div className="rp-container rp-mi">
        {failed && month ? <EmptyState title="لا يوجد إصدار منشور لهذا الشهر" text="اختر شهراً من الأرشيف أو افتح أحدث إصدار." action={<Link href="/market-index" className="btn-primary">أحدث إصدار</Link>} />
          : failed ? <NoticeBox tone="error">تعذر تحميل المؤشر. <button type="button" onClick={() => void archive.refetch()}>إعادة المحاولة</button></NoticeBox>
          : <EmptyState title="لم يُنشر أول إصدار بعد" text="يصدر المؤشر مرة في الشهر بعد مراجعة فريق ريال+. حتى ذلك الحين تجد أرقام اليوم في «السوق اليوم»." action={<Link href="/" className="btn-primary">الصفحة الرئيسية</Link>} />}
        {month && <Archive editions={archive.data?.editions ?? []} current={month} />}
      </div>}
  </div>;
}
