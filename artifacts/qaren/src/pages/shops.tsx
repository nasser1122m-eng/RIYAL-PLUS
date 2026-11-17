import { Fragment, useEffect, useMemo, useState } from "react";
import { Link, useParams } from "wouter";
import { useAuth } from "@clerk/react";
import { ACCOUNTS_OPEN } from "@/lib/features";
import { ArrowLeft, ExternalLink, Search, Tag } from "lucide-react";
import { getListCardsQueryKey, useListCards } from "@workspace/api-client-react";
import { PageBand } from "@/components/rp/shell";
import { OfferPicture } from "@/components/rp/offer-tile";
import { StoreTileLink, storeTotal, type StoreGroup, type StorePoints, type StoreTileData } from "@/components/rp/store-tile";
import { cameFrom, trackEvent } from "@/lib/analytics";
import { formatDate } from "@/lib/format";
import { effectiveTotal, foldName, loadAsked, loadChoice, saveChoice, upgradeWorth } from "@/lib/my-wallet";
import { useHoldings } from "@/components/rp/wallet-phone";
import { CardsPicker } from "@/components/rp/wallet-quick";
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
  points: StorePoints | null;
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

/** «تسوّق» (/shops): online stores by shelf; each tile says the most that comes back there per 100 riyals. */
export function ShopsPage() {
  usePageMeta({
    title: "وين بتتسوّق؟ أفضل بطاقة لكل متجر",
    description: "اختر المتجر، ونقول لك بأي بطاقة تدفع وكم ترجع لك: عرض البنك في المتجر ومكافأة البطاقة، بالريال.",
  });
  const { data, retry } = useJson<{ stores: StoreTileData[]; groups: StoreGroup[] }>("/api/stores");
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState<string>(() => {
    try {
      return new URLSearchParams(window.location.search).get("group") ?? "all";
    } catch {
      return "all";
    }
  });
  const pickGroup = (key: string) => {
    setGroup(key);
    try {
      const url = new URL(window.location.href);
      if (key === "all") url.searchParams.delete("group");
      else url.searchParams.set("group", key);
      window.history.replaceState(window.history.state, "", url.pathname + url.search);
    } catch {
      /* the chip still works without the address */
    }
  };
  const q = foldName(query);
  const reply = data && typeof data === "object" ? data : null;
  const stores = reply?.stores ?? [];
  const groups = (reply?.groups ?? []).filter((g) => stores.some((s) => s.group === g.key));
  const list = stores.filter(
    (s) => (group === "all" || s.group === group) && (!q || foldName(s.nameAr).includes(q) || s.slug.includes(query.trim().toLowerCase())),
  );
  const sorted = useMemo(() => [...list].sort((a, b) => storeTotal(b) - storeTotal(a) || b.offerCount - a.offerCount), [list]);
  const withPoints = stores.some((s) => s.points);

  return (
    <div className="sh-page" dir="rtl">
      <PageBand tone="band" title="وين بتتسوّق؟" dek="اختر المتجر: نقول لك أفضل بطاقة، وكم يرجع لك." crumbs={[{ label: "العروض", href: "/offers" }, { label: "المتاجر" }]} disclosure={false} />
      <div className="rp-container sh-wrap">
        <ShopTabs active="online" />
        <label className="mw-search sh-search">
          <Search size={18} aria-hidden />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="نون، نمشي، بوكينج..." aria-label="ابحث عن متجر" data-testid="input-shops-search" />
        </label>
        {groups.length > 0 ? (
          <div className="sh-chips" role="group" aria-label="الفئة">
            {[{ key: "all", labelAr: "الكل" }, ...groups].map((g) => (
              <button key={g.key} type="button" className={`mw-chip${group === g.key ? " is-on" : ""}`} aria-pressed={group === g.key} onClick={() => pickGroup(g.key)} data-testid={`chip-group-${g.key}`}>
                {g.labelAr}
              </button>
            ))}
          </div>
        ) : null}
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
            <p className="sh-criterion">
              النسبة = عرض البنك + مكافأة أفضل بطاقة{withPoints ? <> + <span className="rp-points">نقاط ريال+</span></> : null}. مرتبة من الأعلى.
            </p>
            <ul className="sh-grid">
              {sorted.map((s) => (
                <li key={s.slug}>
                  <StoreTileLink s={s} />
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}

/** «العروض» (the header's door, 17 Nov 2026) has two tabs: the banks' own offers (/offers) first, then the online
 * stores (/shops). */
export function ShopTabs({ active }: { active: "online" | "bank" }) {
  return (
    <nav className="sh-tabs" aria-label="العروض">
      <Link href="/offers" className={active === "bank" ? "is-on" : undefined} aria-current={active === "bank" ? "page" : undefined} data-testid="tab-shops-bank">
        عروض البنوك
      </Link>
      <Link href="/shops" className={active === "online" ? "is-on" : undefined} aria-current={active === "online" ? "page" : undefined} data-testid="tab-shops-online">
        المتاجر
      </Link>
    </nav>
  );
}

const AMOUNTS = [100, 500, 1000, 3000];

function rewardLine(r: CardRow): { label: string; value: string } {
  if (r.kind === "cash") return { label: "كاش باك", value: sar(r.rewardSar ?? 0) };
  const label = `${num(r.units)} ${r.unitAr}${r.programAr ? ` «${r.programAr}»` : ""}`;
  if (r.rewardSar == null) return { label, value: "قيمتها غير معلنة" };
  return { label, value: `≈ ${sar(r.rewardSar)}` };
}

/** «نقاط ريال+» on this purchase, the same with any card: points per riyal × amount; 100 points = 1 riyal. */
interface PointsLine {
  count: number;
  sar: number;
  example: boolean;
}

function CardRowView({ r, top, mine, pts }: { r: CardRow; top: boolean; mine: boolean; pts: PointsLine | null }) {
  const reward = rewardLine(r);
  const total = r.totalSar + (pts?.sar ?? 0);
  const cardSar = r.rewardSar ?? 0;
  const share = (n: number) => `${Math.max(0, (n / (total || 1)) * 100).toFixed(1)}%`;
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
        <b className="rp-money">{sar(total)}</b>
        {!r.known ? <span>+ النقاط</span> : null}
      </div>
      {top && pts && total > 0 ? (
        <div className="sh-stack" aria-hidden>
          {r.offerSar > 0 ? <span className="is-bank" style={{ flexBasis: share(r.offerSar) }} /> : null}
          {cardSar > 0 ? <span className="is-card" style={{ flexBasis: share(cardSar) }} /> : null}
          <span className="is-pts" style={{ flexBasis: share(pts.sar) }} />
        </div>
      ) : null}
      <dl className="sh-split">
        {r.offer ? (
          <div>
            <dt>
              <i className="sh-dot is-bank" aria-hidden />
              من البنك: {r.offer.titleAr}
              <a href={r.offer.url} target="_blank" rel="noopener noreferrer" className="sh-terms">
                الشروط
              </a>
            </dt>
            <dd className="rp-money">{sar(r.offerSar)}</dd>
          </div>
        ) : null}
        <div>
          <dt>
            <i className="sh-dot is-card" aria-hidden />
            من بطاقتك: {reward.label}
          </dt>
          <dd className={r.rewardSar == null ? undefined : "rp-money"}>{reward.value}</dd>
        </div>
        {pts ? (
          <div>
            <dt>
              <i className="sh-dot is-pts" aria-hidden />
              من ريال+: <b className="rp-points">{num(pts.count)} نقطة</b>
              {pts.example ? " (مثال)" : ""}
            </dt>
            <dd className="rp-money">≈ {sar(pts.sar)}</dd>
          </div>
        ) : null}
      </dl>
      <Link href={`/cards/${r.slug}`} className="sh-card-link">
        شوف البطاقة <ArrowLeft size={16} aria-hidden />
      </Link>
    </article>
  );
}

/** A visitor without a wallet: «وش البطاقات اللي معك؟», the same picker as the wallet's first step, right here. */
function StoreWalletPicker({ onDone }: { onDone: (ids: number[]) => void }) {
  const [open, setOpen] = useState(false);
  const [ids, setIds] = useState<number[]>([]);
  const { data: all = [] } = useListCards({ limit: 250 }, { query: { enabled: open, queryKey: getListCardsQueryKey({ limit: 250 }) } });
  const cards = useMemo(() => all.filter((c) => !c.slug.endsWith("-business")), [all]);
  return (
    <section className="sh-picker" aria-labelledby="sh-picker-t" data-testid="store-wallet-picker">
      <h2 id="sh-picker-t">وش البطاقات اللي معك؟</h2>
      <p>اختر بطاقتك، ونقول لك أي وحدة تدفع فيها هنا.</p>
      {open ? (
        <>
          <CardsPicker cards={cards} ids={ids} onToggle={(id) => setIds((now) => (now.includes(id) ? now.filter((x) => x !== id) : [...now, id]))} />
          <button type="button" className="btn-primary sh-picker-done" disabled={ids.length === 0} onClick={() => onDone(ids)} data-testid="button-store-picker-done">
            ورني بطاقتي الأفضل هنا
          </button>
        </>
      ) : (
        <button type="button" className="btn-outline sh-picker-open" onClick={() => setOpen(true)} data-testid="button-store-picker-open">
          اختر بطاقاتك
        </button>
      )}
    </section>
  );
}

/** One store (/shops/:slug): pick an amount, see which card returns most, then go to the store. */
export function ShopPage() {
  const { slug } = useParams<{ slug: string }>();
  const { isSignedIn: signedIn } = useAuth();
  const [amount, setAmount] = useState(100);
  const [typed, setTyped] = useState("");
  // 17 Nov 2026 (loop 1): the store page knows the visitor's wallet (this browser's «محفظتي»).
  const [choice, setChoice] = useState(() => loadChoice());
  const mineIds = choice.ids;
  // The upgrade line speaks about «صرفك كله», so it needs his answers: cards picked here alone are not enough.
  const [answered] = useState(() => loadAsked());
  const { reply: hold } = useHoldings(answered ? mineIds : [], effectiveTotal(choice), choice.amounts, choice.pref, false);
  // Rule 4: a card is suggested only when it adds 200 riyals a year or more to the whole wallet, after fees.
  const up = upgradeWorth(hold?.addition);
  // The suggested card may rank low at this one store, so its name comes from the catalogue (loaded only when needed).
  const { data: catalogue = [] } = useListCards({ limit: 250 }, { query: { enabled: up != null, queryKey: getListCardsQueryKey({ limit: 250 }) } });
  const upCard = up ? (catalogue.find((c) => c.id === up.cardId) ?? null) : null;
  const url = `/api/stores/${encodeURIComponent(slug ?? "")}?amount=${amount}${mineIds.length ? `&mine=${mineIds.join(",")}` : ""}`;
  const { data, retry } = useJson<StoreReply>(slug ? url : null);
  useEffect(() => {
    if (slug) trackEvent("store_open", { store: slug, from: cameFrom(`/shops/${slug}`), mine: loadChoice().ids.length > 0 });
  }, [slug]);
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
  const storePts = reply?.store.points ?? null;
  const pts: PointsLine | null = storePts ? { count: amount * storePts.rate, sar: (amount * storePts.rate) / 100, example: storePts.example } : null;
  const myBest = reply?.mine.find((r) => r.known) ?? reply?.mine[0] ?? null;
  const go = () => {
    trackEvent("shop_go", { store: slug ?? "", amount });
    trackEvent("store_click", { store: slug ?? "", amount, mine: mineIds.length > 0, from: cameFrom(`/shops/${slug ?? ""}`) });
  };

  const goButton = reply ? (
    <div className="sh-go">
      <a href={reply.store.url} target="_blank" rel={reply.store.affiliate ? "noopener sponsored" : "noopener noreferrer"} className="sh-go-btn" onClick={go} data-testid="link-shop-go">
        {pts ? `روح لـ${name} واكسب النقاط` : `روح لـ${name}`} <ExternalLink size={18} aria-hidden />
      </a>
      {pts && !signedIn && ACCOUNTS_OPEN ? (
        <p>
          <Link href={`/sign-in?redirect_url=${encodeURIComponent(`/shops/${slug ?? ""}`)}`}>سجّل دخولك</Link> قبل ما تروح، عشان تنحسب نقاطك.
        </p>
      ) : null}
      {reply.store.affiliate ? <p>ريال+ ياخذ عمولة من المتجر لو اشتريت من هذا الرابط، ونعطيك نصها نقاط. سعرك ما يتغيّر.</p> : null}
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

        {mineIds.length === 0 ? (
          <StoreWalletPicker
            onDone={(ids) => {
              const next = { ...loadChoice(), ids };
              saveChoice(next);
              setChoice(next);
              trackEvent("store_wallet_cards", { store: slug ?? "", cards: ids.length });
            }}
          />
        ) : myBest ? (
          <>
            <section className="sh-yours" aria-labelledby="sh-yours-t" data-testid="store-your-best">
              <h2 id="sh-yours-t">{mineIds.length > 1 ? "بطاقتك الأفضل هنا" : "بطاقتك هنا"}</h2>
              <div className="sh-card-head">
                <span className="sh-card-art" style={myBest.cardArtColor ? { background: myBest.cardArtColor } : undefined}>
                  {myBest.imageUrl ? <img src={myBest.imageUrl} alt="" loading="lazy" decoding="async" /> : null}
                </span>
                <span className="sh-card-name">
                  <b>{myBest.nameAr}</b>
                  <span>{myBest.bankNameAr}</span>
                </span>
              </div>
              <p className="sh-yours-fig">
                ترجع لك <b className="rp-money">{sar(myBest.totalSar + (pts?.sar ?? 0))}</b> {per100 ? "من كل 100 ريال" : `لو صرفت ${sar(amount)}`}
                {!myBest.known ? " + النقاط" : ""}
                {mineIds.length > 1 && myBest.known ? "، الأعلى بين بطاقاتك" : ""}
              </p>
              {myBest.offer ? (
                <p className="sh-yours-offer">
                  <Tag size={20} aria-hidden />
                  <span>
                    <b>{myBest.offer.titleAr}</b>
                    <span>لين {formatDate(myBest.offer.endsAt)}، حسب شروط البنك</span>
                  </span>
                </p>
              ) : null}
            </section>
            {goButton}
            {up && upCard ? (
              <section className="sh-upgrade" aria-labelledby="sh-upgrade-t" data-testid="store-upgrade">
                <h2 id="sh-upgrade-t">
                  بطاقة تزيد محفظتك <span className="rp-money">{sar(up.gain)}</span> بالسنة
                </h2>
                <p>
                  {upCard.nameAr}، على صرفك كله بعد الرسوم. حسب شروط البنك.
                </p>
                <Link href={`/cards/${upCard.slug}`} onClick={() => trackEvent("upgrade_click", { store: slug ?? "", card: upCard.slug, gain: up.gain })} data-testid="link-store-upgrade">
                  شوف البطاقة <ArrowLeft size={16} aria-hidden />
                </Link>
              </section>
            ) : null}
          </>
        ) : null}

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

        <div className="sh-list-head">
          <h2>{mineIds.length > 0 && myBest ? `كل البطاقات في ${name}` : per100 ? `من كل 100 ريال تصرفها في ${name}` : `لو صرفت ${sar(amount)} في ${name}`}</h2>
          <p>مرتبة من الأعلى. الرقم = عرض البنك في المتجر + مكافأة البطاقة{pts ? " + نقاط ريال+" : ""}.</p>
        </div>

        <div className="sh-cards" aria-busy={data === null}>
          {reply
            ? reply.cards.map((r, i) => (
                <Fragment key={r.cardId}>
                  <CardRowView r={r} top={i === 0} mine={mineSet.has(r.cardId)} pts={pts} />
                  {i === 0 && !(mineIds.length > 0 && myBest) ? goButton : null}
                </Fragment>
              ))
            : Array.from({ length: 3 }, (_, i) => <div key={i} className="sh-card is-ghost" />)}
        </div>

        {pts ? (
          <section className="sh-earn" aria-labelledby="sh-earn-t">
            <h2 id="sh-earn-t">عشان تنحسب نقاطك</h2>
            <ol>
              <li>سجّل دخولك في ريال+.</li>
              <li>روح للمتجر من الزر اللي فوق، وكمّل الشراء بنفس الزيارة.</li>
              <li>تظهر النقاط «معلّقة» في <Link href="/points">نقاطي</Link>، وتصير «مؤكدة» لما يعتمد المتجر طلبك بعد مدة الإرجاع.</li>
            </ol>
          </section>
        ) : null}

        {reply && reply.offers.length > 0 ? (
          <section className="sh-offers">
            <h2>عروض البنوك في {name}</h2>
            <ul>
              {reply.offers.map((o) => (
                <li key={o.url}>
                  <a href={o.url} target="_blank" rel="noopener noreferrer">
                    <b>{o.titleAr}</b>
                    <span>{o.cardsAr}</span>
                    <span>ينتهي {formatDate(o.endsAt)}، حسب شروط البنك</span>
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
