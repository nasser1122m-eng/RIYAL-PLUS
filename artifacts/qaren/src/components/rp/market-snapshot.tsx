import { useState } from "react";
import * as Tabs from "@radix-ui/react-tabs";
import { Link } from "wouter";
import { useGetMarketSnapshot, type MarketGroupKey, type MarketTile } from "@workspace/api-client-react";
import { formatSAR, formatPercent, formatDate, formatNumber } from "@/lib/format";
import "./value.css";

function figure(value: number, unit: MarketTile["unit"]) {
  return unit === "sar" ? formatSAR(value) : unit === "percent" ? formatPercent(value) : formatNumber(value);
}
/** «و…» line for records that share the best value, with Arabic number agreement. */
const TIE_NOUNS = {
  card: ["وبطاقة أخرى", "وبطاقتان أخريان", "بطاقات أخرى", "بطاقة أخرى"],
  offer: ["وعرض آخر", "وعرضان آخران", "عروض أخرى", "عرضاً آخر"],
  platform: ["ومنصة أخرى", "ومنصتان أخريان", "منصات أخرى", "منصة أخرى"],
} as const;
function tieLine(count: number, kind: keyof typeof TIE_NOUNS) {
  const [one, two, few, many] = TIE_NOUNS[kind];
  const phrase = count === 1 ? one : count === 2 ? two : `و${formatNumber(count)} ${count <= 10 ? few : many}`;
  return `${phrase} بالقيمة نفسها`;
}
/** «محسوب من N بطاقة» — plain-language sample size with Arabic number agreement. */
const COUNT_NOUNS = {
  card: ["بطاقة واحدة", "بطاقتين", "بطاقات", "بطاقة"],
  offer: ["عرض واحد", "عرضين", "عروض", "عرضاً"],
  platform: ["منصة واحدة", "منصتين", "منصات", "منصة"],
} as const;
function sampleLine(count: number, kind: keyof typeof COUNT_NOUNS) {
  const [one, two, few, many] = COUNT_NOUNS[kind];
  return `محسوب من ${count === 1 ? one : count === 2 ? two : `${formatNumber(count)} ${count <= 10 ? few : many}`}`;
}
export function MarketSnapshot({ variant = "home", defaultTab = "cards" }: { variant?: "home" | "hub"; defaultTab?: MarketGroupKey }) {
  const query = useGetMarketSnapshot();
  const [tab, setTab] = useState<string>(defaultTab);
  const groups = query.data?.groups.filter(g => g.tiles.length > 0) ?? [];
  const active = groups.some(g => g.key === tab) ? tab : groups[0]?.key;
  return <section className={`rp-market rp-market--${variant}`} aria-label="السوق اليوم">
    <div className="rp-market-heading"><div><p className="rp-market-kicker">من البيانات المنشورة، لا الوعود</p><h2 className="rp-h2">السوق اليوم</h2></div><p className="rp-value-note">قارن الأرقام بمعيار واضح.</p></div>
    {query.isLoading ? <div className="rp-market-tiles" role="status" aria-label="جارٍ تحميل السوق">{[0, 1, 2].map(i => <div key={i} className="rp-market-tile"><span className="rp-value-skeleton" /><span className="rp-value-skeleton rp-value--detail" /><span className="rp-value-skeleton" /></div>)}</div>
      : query.isError ? <div className="rp-value-notice" role="alert">تعذر تحميل بيانات السوق. <button type="button" onClick={() => void query.refetch()}>إعادة المحاولة</button></div>
      : !groups.length ? <div className="rp-value-notice">لا تتوفر بيانات منشورة للمقارنة حالياً.</div>
      : <Tabs.Root dir="rtl" value={active} onValueChange={setTab}>
        <Tabs.List className="rp-market-tabs" aria-label="فئات السوق">{groups.map(g => <Tabs.Trigger key={g.key} value={g.key}>{g.key === "cards" ? "البطاقات" : g.key === "offers" ? "العروض" : "الاستثمار"}</Tabs.Trigger>)}</Tabs.List>
        {groups.map(g => <Tabs.Content key={g.key} value={g.key} className="rp-market-content"><div className="rp-market-tiles">{g.tiles.map(tile => <article className="rp-market-tile" key={tile.key}>
          <h3>{tile.labelAr}</h3><strong className="rp-market-figure">{figure(tile.best.value, tile.unit)}</strong>
          <Link href={tile.best.item.href} className="rp-market-item">{tile.best.item.imageUrl && <img src={tile.best.item.imageUrl} alt="" onError={e => { e.currentTarget.hidden = true; }} />}<span>{tile.best.item.nameAr}{tile.best.item.subtitleAr && <small>{tile.best.item.subtitleAr}</small>}</span></Link>
          {(tile.best.tiedCount ?? 0) > 0 && <p className="rp-market-tie">{tieLine(tile.best.tiedCount, tile.best.item.kind)}</p>}
          <div className="rp-market-average">{tile.average ? <><span>المتوسط: <b><bdi>{figure(tile.average.value, tile.unit)}</bdi></b></span><span>{sampleLine(tile.average.sampleSize, tile.best.item.kind)}</span></> : <span>المتوسط: غير معلن</span>}</div>
        </article>)}</div></Tabs.Content>)}
      </Tabs.Root>}
    {query.data && <p className="rp-value-note rp-market-date">آخر تحديث: {query.data.updatedAt ? formatDate(query.data.updatedAt) : "غير معلن"}</p>}
    {variant === "home" && <p className="rp-value-note"><Link href="/market-index" className="rp-market-index-link" data-testid="link-market-index">مؤشر ريال+ الشهري: الأرقام نفسها مجمّدة كل شهر مع ما تغيّر</Link></p>}
    <p className="rp-value-note">تحقق من أحدث التفاصيل لدى الجهة المصدرة.{active === "investments" && " الاستثمار ينطوي على مخاطر وقد يؤدي إلى خسارة رأس المال؛ العوائد السابقة لا تضمن عوائد مستقبلية."}</p>
  </section>;
}
