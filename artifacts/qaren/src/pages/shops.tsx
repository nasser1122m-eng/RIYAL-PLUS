import { Fragment, useEffect, useMemo, useState } from "react";
import { Link, useParams } from "wouter";
import { ArrowLeft, ExternalLink, Search } from "lucide-react";
import { PageBand } from "@/components/rp/shell";
import { OfferPicture } from "@/components/rp/offer-tile";
import { trackEvent } from "@/lib/analytics";
import { formatDate } from "@/lib/format";
import { foldName, loadChoice } from "@/lib/my-wallet";
import { usePageMeta } from "@/lib/page-meta";
import NotFound from "@/pages/not-found";
import "@/components/rp/my-wallet.css";
import "@/components/rp/shops.css";

interface StoreLite {
  slug: string;
  nameAr: string;
  nameEn: string;
  kindAr: string;
  category: "online" | "travel";
  url: string;
  affiliate: boolean;
  imageUrl: string | null;
}
interface StoreTile extends StoreLite {
  offerCount: number;
  bankCount: number;
  bestPer100: number | null;
}
interface CardRow {
  cardId: number;
  slug: string;
  nameAr: string;
  bankNameAr: string;
  imageUrl: string | null;
  cardArtColor: string | null;
  kind: "cash" | "miles" | "points";
  offer: { titleAr: string; pct: number | null; endsAt: string; url: string } | null;
  offerSar: number;
  units: number;
  unitAr: string;
  programAr: string | null;
  rewardSar: number | null;
  valueBasisAr: string | null;
  totalSar: number;
  known: boolean;
}
interface StoreReply {
  store: StoreLite;
  amount: number;
  offers: { bankSlug: string; titleAr: string; pct: number | null; endsAt: string; url: string; cardsAr: string }[];
  cards: CardRow[];
  mine: CardRow[];
  cardsCompared: number;
}

const num = (n: number) => (n < 10 && n % 1 !== 0 ? n.toFixed(1) : Math.round(n).toLocaleString("en-US"));
const sar = (n: number) => `${num(n)} ريال`;
const pct = (n: number) => `${num(n)}%`;

/** GET with one retry; `null` while loading, `"failed"` when it did not arrive, `"missing"` on a 404. */
function useJson<T>(url: string | null): { data: T | null | "failed" | "missing"; retry: () => void } {
  const [data, setData] = useState<T | null | "failed" | "missing">(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!url) return;
    let alive = true;
    setData(null);
    const ask = (): Promise<T | "missing"> =>
      fetch(url).then((r): Promise<T | "missing"> | "missing" => {
        if (r.status === 404) return "missing" as const;
        return r.ok ? (r.json() as Promise<T>) : Promise.reject(new Error(String(r.status)));
      });
    ask()
      .catch(() => new Promise<T | "missing">((resolve, reject) => window.setTimeout(() => ask().then(resolve, reject), 1500)))
      .then((d) => alive && setData(d))
      .catch(() => alive && setData("failed"));
    return () => {
      alive = false;
    };
  }, [url, attempt]);
  return { data, retry: () => setAttempt((n) => n + 1) };
}

function Failed({ retry, what }: { retry: () => void; what: string }) {
  return (
    <div className="sh-failed" role="alert">
      <p>ما قدرنا نجيب {what} الحين.</p>
      <button type="button" className="sh-btn" onClick={retry}>
        جرّب مرة ثانية
      </button>
    </div>
  );
}

/** «المتاجر» (/shops): pick a store; each tile says the most a card returns there per 100 riyals. */
export function ShopsPage() {
  usePageMeta({
    title: "وين بتتسوّق؟ أفضل بطاقة لكل متجر",
    description: "اختر المتجر، ونقول لك بأي بطاقة تدفع وكم ترجع لك: عرض البنك في المتجر ومكافأة البطاقة، بالريال.",
  });
  const { data, retry } = useJson<{ stores: StoreTile[] }>("/api/stores");
  const [query, setQuery] = useState("");
  const q = foldName(query);
  const stores = data && typeof data === "object" ? data.stores : [];
  const list = stores.filter((s) => !q || foldName(s.nameAr).includes(q) || s.nameEn.toLowerCase().includes(query.trim().toLowerCase()));
  const sorted = useMemo(() => [...list].sort((a, b) => (b.bestPer100 ?? 0) - (a.bestPer100 ?? 0) || b.offerCount - a.offerCount), [list]);

  return (
    <div className="sh-page" dir="rtl">
      <PageBand tone="band" title="وين بتتسوّق؟" dek="اختر المتجر، ونقول لك بأي بطاقة تدفع وكم ترجع لك." crumbs={[{ label: "المتاجر" }]} disclosure={false} />
      <div className="rp-container sh-wrap">
        <label className="mw-search sh-search">
          <Search size={18} aria-hidden />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="نون، أمازون، بوكينج..." aria-label="ابحث عن متجر" data-testid="input-shops-search" />
        </label>
        {data === "failed" ? (
          <Failed retry={retry} what="المتاجر" />
        ) : data === null ? (
          <div className="sh-grid" aria-busy>
            {Array.from({ length: 8 }, (_, i) => (
              <div key={i} className="sh-tile is-ghost" />
            ))}
          </div>
        ) : sorted.length === 0 ? (
          <p className="sh-empty">ما لقينا متجر بهذا الاسم.</p>
        ) : (
          <>
            <p className="sh-criterion">النسبة = أعلى ما ترجّعه بطاقة في المتجر: عرض البنك + مكافأة البطاقة.</p>
            <ul className="sh-grid">
              {sorted.map((s) => (
                <li key={s.slug}>
                  <Link href={`/shops/${s.slug}`} className="sh-tile" data-testid={`link-shop-${s.slug}`}>
                    <OfferPicture src={s.imageUrl} name={s.nameAr} />
                    <span className="sh-tile-text">
                      <b>{s.nameAr}</b>
                      <span>{s.kindAr}</span>
                      {s.offerCount > 0 ? <span className="sh-tag">عرض من {s.bankCount === 1 ? "بنك" : `${s.bankCount} بنوك`}</span> : null}
                    </span>
                    {s.bestPer100 != null ? (
                      <span className="sh-best">
                        <small>يرجع لك حتى</small>
                        <b dir="ltr">{pct(s.bestPer100)}</b>
                      </span>
                    ) : null}
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}

const AMOUNTS = [100, 500, 1000, 3000];

function rewardLine(r: CardRow): { label: string; value: string } {
  if (r.kind === "cash") return { label: "كاش باك البطاقة", value: sar(r.rewardSar ?? 0) };
  const label = `+ ${num(r.units)} ${r.unitAr}${r.programAr ? ` ${r.programAr}` : ""}`;
  if (r.rewardSar == null) return { label, value: "قيمتها غير معلنة" };
  return { label, value: `≈ ${sar(r.rewardSar)}` };
}

function CardRowView({ r, top, mine }: { r: CardRow; top: boolean; mine: boolean }) {
  const reward = rewardLine(r);
  return (
    <article className={`sh-card${top ? " is-top" : ""}`}>
      <div className="sh-card-head">
        <span className="sh-card-art" style={r.cardArtColor ? { background: r.cardArtColor } : undefined}>
          {r.imageUrl ? <img src={r.imageUrl} alt="" loading="lazy" decoding="async" /> : null}
        </span>
        <span className="sh-card-name">
          <b>{r.nameAr}</b>
          <span>{r.bankNameAr}</span>
        </span>
        {mine ? <span className="sh-mine">في محفظتك</span> : null}
      </div>
      <div className="sh-total">
        <span>ترجع لك</span>
        <b>{sar(r.totalSar)}</b>
        {!r.known ? <span>+ النقاط</span> : null}
      </div>
      <dl className="sh-split">
        {r.offer ? (
          <div>
            <dt>
              عرض البنك: {r.offer.titleAr}
              <a href={r.offer.url} target="_blank" rel="noopener noreferrer" className="sh-terms">
                الشروط
              </a>
            </dt>
            <dd>{sar(r.offerSar)}</dd>
          </div>
        ) : null}
        <div>
          <dt>{reward.label}</dt>
          <dd>{reward.value}</dd>
        </div>
      </dl>
      <Link href={`/cards/${r.slug}`} className="sh-card-link">
        شوف البطاقة <ArrowLeft size={16} aria-hidden />
      </Link>
    </article>
  );
}

/** One store (/shops/:slug): pick an amount, see which card returns most, then go to the store. */
export function ShopPage() {
  const { slug } = useParams<{ slug: string }>();
  const [amount, setAmount] = useState(100);
  const [typed, setTyped] = useState("");
  const [mineIds] = useState(() => {
    try {
      return loadChoice().ids;
    } catch {
      return [] as number[];
    }
  });
  const url = `/api/stores/${encodeURIComponent(slug ?? "")}?amount=${amount}${mineIds.length ? `&mine=${mineIds.join(",")}` : ""}`;
  const { data, retry } = useJson<StoreReply>(slug ? url : null);
  const [last, setLast] = useState<StoreReply | null>(null);
  useEffect(() => {
    if (data && typeof data === "object") setLast(data);
  }, [data]);
  const reply = data && typeof data === "object" ? data : last;
  const name = reply?.store.nameAr ?? "";
  usePageMeta({
    title: name ? `${name}: بأي بطاقة تدفع؟` : "المتاجر",
    description: name ? `أفضل بطاقة للدفع في ${name}، وكم ترجع لك من عرض البنك ومكافأة البطاقة.` : "أفضل بطاقة لكل متجر.",
  });

  if (data === "missing") return <NotFound />;
  if (data === "failed" && !reply) {
    return (
      <div className="sh-page" dir="rtl">
        <div className="rp-container sh-wrap">
          <Failed retry={retry} what="المتجر" />
        </div>
      </div>
    );
  }

  const per100 = amount === 100 && !typed;
  const mineSet = new Set(mineIds);
  const myBest = reply?.mine.find((r) => r.known) ?? reply?.mine[0] ?? null;
  const go = () => trackEvent("shop_go", { store: slug ?? "", amount });

  const goButton = reply ? (
          <div className="sh-go">
            <a href={reply.store.url} target="_blank" rel={reply.store.affiliate ? "noopener sponsored" : "noopener noreferrer"} className="sh-go-btn" onClick={go} data-testid="link-shop-go">
              روح لـ{name} <ExternalLink size={18} aria-hidden />
            </a>
            {reply.store.affiliate ? <p>ممكن ياخذ ريال+ عمولة من المتجر لو اشتريت من هذا الرابط. ما يتغيّر سعرك.</p> : null}
          </div>
  ) : null;

  return (
    <div className="sh-page" dir="rtl">
      <div className="rp-container sh-wrap sh-detail">
        <Link href="/shops" className="sh-back">
          → المتاجر
        </Link>
        <div className="sh-head">
          <OfferPicture src={reply?.store.imageUrl} name={name || "م"} />
          <div>
            <h1>{name || " "}</h1>
            <p>{reply?.store.kindAr}</p>
          </div>
        </div>

        <section className="sh-amount" aria-labelledby="sh-amount-q">
          <h2 id="sh-amount-q">كم بتصرف تقريباً؟</h2>
          <div className="sh-chips" role="group" aria-label="المبلغ">
            {AMOUNTS.map((v) => {
              const on = amount === v && !typed;
              return (
                <button
                  type="button"
                  key={v}
                  className={`mw-chip${on ? " is-on" : ""}`}
                  aria-pressed={on}
                  onClick={() => {
                    setTyped("");
                    setAmount(v);
                  }}
                >
                  {v === 100 ? "لكل 100 ريال" : sar(v)}
                </button>
              );
            })}
          </div>
          <label className="sh-typed">
            <span>أو اكتب المبلغ</span>
            <input
              type="text"
              inputMode="numeric"
              value={typed}
              placeholder="مثلاً 2,400"
              onChange={(e) => {
                const raw = e.target.value;
                const digits = raw.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/[^0-9]/g, "");
                const n = Math.min(Number(digits) || 0, 100_000);
                setTyped(raw);
                setAmount(n > 0 ? n : 100);
              }}
              data-testid="input-shop-amount"
            />
            <span>ريال</span>
          </label>
        </section>

        {myBest ? (
          <p className="sh-mybest">
            من بطاقاتك: ادفع بـ <b>{myBest.nameAr}</b>، ترجع لك <b>{sar(myBest.totalSar)}</b>
            {!myBest.known ? " + النقاط" : ""}.
          </p>
        ) : null}

        <div className="sh-list-head">
          <h2>{per100 ? `من كل 100 ريال تصرفها في ${name}` : `لو صرفت ${sar(amount)} في ${name}`}</h2>
          <p>مرتبة من الأعلى. الرقم = عرض البنك في المتجر + مكافأة البطاقة.</p>
        </div>

        <div className="sh-cards" aria-busy={data === null}>
          {reply
            ? reply.cards.map((r, i) => (
                <Fragment key={r.cardId}>
                  <CardRowView r={r} top={i === 0} mine={mineSet.has(r.cardId)} />
                  {i === 0 ? goButton : null}
                </Fragment>
              ))
            : Array.from({ length: 3 }, (_, i) => <div key={i} className="sh-card is-ghost" />)}
        </div>

        {reply && reply.offers.length > 0 ? (
          <section className="sh-offers">
            <h2>عروض البنوك في {name}</h2>
            <ul>
              {reply.offers.map((o) => (
                <li key={o.url}>
                  <a href={o.url} target="_blank" rel="noopener noreferrer">
                    <b>{o.titleAr}</b>
                    <span>{o.cardsAr}</span>
                    <span>ينتهي {formatDate(o.endsAt)}</span>
                    <ExternalLink size={16} aria-hidden />
                  </a>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

      </div>
    </div>
  );
}
