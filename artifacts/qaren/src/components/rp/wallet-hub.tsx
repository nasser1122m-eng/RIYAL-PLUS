import { useEffect, useMemo, useState } from "react";
import { POINTS_SHOWN } from "@/lib/features";
import { ChevronLeft } from "lucide-react";
import { Link } from "wouter";
import type { CreditCard } from "@workspace/api-client-react";
import { KButton, KLabel, KPic, KSearch } from "@/components/kit";
import { OfferTile, riyadhToday } from "@/components/rp/offer-tile";
import { StoreTileLink, mineTotal, pctText, storeTotal, storesUrl, type StoreTileData } from "@/components/rp/store-tile";
import { trackEvent } from "@/lib/analytics";
import { foldName, type WalletOffer } from "@/lib/my-wallet";
import { PointsCoin } from "@/components/rp/points-coin";
import "./points-band.css";

/**
 * «محفظتي» for a visitor who has a wallet (Nasser, 18 Nov 2026: «صفحة ثانية فيها محفظتي… بطاقاتك… نقاطك… ويكون
 * في شوب»): under his cards come his Riyal+ points and the shops. Both read the stores list once.
 */
let listOnce: { url: string; got: Promise<StoreTileData[]> } | null = null;
export function useStores(): StoreTileData[] | null {
  const [stores, setStores] = useState<StoreTileData[] | null>(null);
  useEffect(() => {
    let alive = true;
    const url = storesUrl();
    if (!listOnce || listOnce.url !== url) {
      const got = fetch(url)
        .then((r) => (r.ok ? (r.json() as Promise<{ stores: StoreTileData[] }>) : Promise.reject(new Error(String(r.status)))))
        .then((d) => (d.stores ?? []).map((s) => (POINTS_SHOWN ? s : { ...s, points: null })));
      got.catch(() => {
        listOnce = null;
      });
      listOnce = { url, got };
    }
    listOnce.got.then(
      (s) => alive && setStores(s),
      () => alive && setStores([]),
    );
    return () => {
      alive = false;
    };
  }, []);
  return stores;
}

const POINTS_STORES = 3;
const fmt = (n: number) => Math.round(n).toLocaleString("en-US");

/**
 * Nasser's line (18 Nov 2026, 21:05: «حتى عمولتنا نعطيكم إياها، وجودكم يكفينا»), with the share written in: he gives
 * 80% of the commission, not all of it. Wording to be confirmed by Nasser; the share: verify with a professional.
 */
export const SHARE_LINE = "حتى عمولتنا نعطيك 80% منها نقاط، وجودك يكفينا.";

/**
 * «نقاطك»: Riyal+ points, gold. Nobody can earn them yet (no store has signed, accounts are closed), so the balance is
 * 0 and the section says «قريباً». Where stores have example rates, three of them show what 100 riyals would earn,
 * marked «مثال». No welcome bonus or levels here (Architect, 18 Nov 2026). The 80% share and «بدّل نقاطك» (/rewards):
 * Nasser, 18 Nov 2026, 21:05; the share published on the site is to be verified with a professional.
 */
export function WalletPoints() {
  if (!POINTS_SHOWN) return null;
  return <WalletPointsOn />;
}
function WalletPointsOn() {
  const stores = useStores();
  const withPts = useMemo(() => (stores ?? []).filter((s) => s.points).sort((a, b) => (b.points?.rate ?? 0) - (a.points?.rate ?? 0)), [stores]);
  const example = withPts.some((s) => s.points?.example);
  const real = withPts.some((s) => s.points && !s.points.example);
  return (
    <section className="k k-points" aria-labelledby="wh-points-t" data-testid="wallet-points">
      <div className="k-points-head">
        <h2 id="wh-points-t" className="k-section-title">
          نقاطك
        </h2>
        {/* «اللمسة»: «مثال» once, in the heading (Design, 18 Nov 2026). */}
        {real ? null : <KLabel>{example ? "مثال، قريباً" : "قريباً"}</KLabel>}
      </div>
      <p className="k-points-balance">
        <span className="k-points-coin" aria-hidden />
        <b>0</b> نقطة ريال+
      </p>
      <p className="k-text">تجمعها لما تشتري من المتاجر عن طريق ريال+، فوق اللي يرجع لك من البنك والبطاقة. كل 100 نقطة = 1 ريال.</p>
      <p className="k-points-line">{SHARE_LINE}</p>
      {withPts.length > 0 ? (
        <ul className="k-points-list" aria-label={example ? "أمثلة على النقاط" : "النقاط في المتاجر"}>
          {withPts.slice(0, POINTS_STORES).map((s) => (
            <li key={s.slug}>
              <span>
                {s.nameAr}: 100 ريال = <b>{fmt(100 * (s.points?.rate ?? 0))} نقطة</b>
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="k-row">
        <KButton variant="link" href="/rewards" testId="link-wallet-rewards">
          شوف المكافآت
        </KButton>
      </div>
    </section>
  );
}

const SHOPS_SHOWN = 6;

/** «المتاجر»: where to shop with the right card; with his cards, sorted by what his own best card returns. */
export function WalletShops({ from, held }: { from: string; held: number }) {
  const stores = useStores();
  const [query, setQuery] = useState("");
  const shown = useMemo(() => {
    if (!stores) return [];
    const q = foldName(query.trim());
    const list = q ? stores.filter((s) => foldName(s.nameAr).includes(q) || s.slug.includes(query.trim().toLowerCase())) : stores;
    // Money back to him first: his own best card when he holds cards, otherwise the best card's figure.
    return [...list].sort((a, b) => (held > 0 ? (mineTotal(b) ?? 0) - (mineTotal(a) ?? 0) : 0) || storeTotal(b) - storeTotal(a) || b.offerCount - a.offerCount).slice(0, q ? 9 : SHOPS_SHOWN);
  }, [stores, query, held]);
  if (stores && stores.length === 0) return null;
  const best = shown[0];
  return (
    <section className="k k-stack k-shops" aria-labelledby={`wh-shops-${from}`} data-testid={`wallet-shops-${from}`}>
      <h2 id={`wh-shops-${from}`} className="k-section-title">
        المتاجر
      </h2>
      <p className="k-text-2">
        اختر المتجر، ونقول لك بأي بطاقة تدفع وكم يرجع لك. {held > 0 && best && mineTotal(best) != null ? `مرتبة باللي يرجع لك ببطاقتك، من الأعلى (${pctText(mineTotal(best)!)} في ${best.nameAr}).` : "مرتبة من الأعلى."}
        {shown.some((s) => s.points?.example) ? " نقاط ريال+ بالذهبي مثال، قريباً." : ""}
      </p>
      <KSearch value={query} onChange={setQuery} placeholder="اكتب اسم المتجر: نون، جرير…" label="ابحث عن متجر" testId={`input-wallet-shops-${from}`} />
      {stores === null ? (
        <ul className="sh-grid" aria-busy>
          {Array.from({ length: SHOPS_SHOWN }, (_, i) => (
            <li key={i}>
              <div className="sh-tile is-ghost" />
            </li>
          ))}
        </ul>
      ) : shown.length === 0 ? (
        <p className="k-text-2">ما لقينا متجر بهذا الاسم.</p>
      ) : (
        <ul className="sh-grid">
          {shown.map((s) => (
            <li key={s.slug}>
              <StoreTileLink s={s} onClick={() => trackEvent("shop_next_pick", { store: s.slug, from })} testId={`link-wallet-shop-${s.slug}`} />
            </li>
          ))}
        </ul>
      )}
      <div className="k-row">
        <KButton variant="link" href="/shops" testId={`link-wallet-shops-all-${from}`}>
          كل المتاجر
        </KButton>
      </div>
    </section>
  );
}

const POINT_STORES = 8;

/**
 * «نقاط ريال+» on the offers page (Nasser, 18 Nov 2026, 20:39: the points aren't tied to a card, people just shop):
 * the stores where Riyal+ gives points on a purchase, the most points first, each one tap from its store page. The
 * same with any card. Example rates are marked «مثال» and the section says «قريباً» until a store signs.
 */
export function PointsStores({ from }: { from: string }) {
  if (!POINTS_SHOWN) return null;
  return <PointsStoresOn from={from} />;
}
function PointsStoresOn({ from }: { from: string }) {
  const stores = useStores();
  const list = useMemo(
    () => (stores ?? []).filter((s) => s.points).sort((a, b) => (b.points?.rate ?? 0) - (a.points?.rate ?? 0) || storeTotal(b) - storeTotal(a)).slice(0, POINT_STORES),
    [stores],
  );
  if (list.length === 0) return null;
  const example = list.some((s) => s.points?.example);
  const label = example ? "مثال، قريباً" : null;
  // «اللمسة» (Design boards 13 and 14, 18 Nov 2026): on the offers page, one cream band: the coin, the title, Nasser's
  // line, the stores' logos in one row, one figure and «كل المتاجر». Half the room of the list, the same message.
  // 19 Nov 2026 (Innovation Scout's brief C1): the same band on «المتاجر», after the first six stores, where the points
  // are earned. There its links lead on to the rewards instead of back to the page it sits on.
  if (from === "offers" || from === "shops") {
    const top = list[0]!.points!.rate;
    const onShops = from === "shops";
    return (
      <section className="k pts-band" aria-labelledby={`pts-${from}`} data-testid={`points-stores-${from}`}>
        <div className="pts-band-head">
          <PointsCoin size={24} />
          <h2 id={`pts-${from}`}>نقاط ريال+ على مشترياتك</h2>
          {label ? <span className="pts-band-label">{label}</span> : null}
        </div>
        <p className="pts-band-line">{SHARE_LINE}</p>
        <p className="pts-band-text">تسوّق من هالمتاجر عن طريق ريال+ بأي بطاقة، فوق خصم البنك ومكافأة بطاقتك. كل 100 نقطة = 1 ريال.</p>
        <div className="pts-band-row">
          {onShops ? (
            <span className="pts-band-logos" aria-hidden>
              {list.slice(0, 5).map((s) => (
                <KPic key={s.slug} src={s.imageUrl} name={s.nameAr} small />
              ))}
            </span>
          ) : (
            <Link href="/shops" className="pts-band-logos" aria-label="كل المتاجر" onClick={() => trackEvent("points_store_pick", { store: "all", from })} data-testid={`link-points-stores-logos-${from}`}>
              {list.slice(0, 5).map((s) => (
                <KPic key={s.slug} src={s.imageUrl} name={s.nameAr} small />
              ))}
            </Link>
          )}
          <b className="pts-band-figure">حتى {fmt(100 * top)} نقطة على كل 100 ريال</b>
          {/* On a phone the two links fold into one arrow, as on board 13: to the stores, or on «المتاجر» to the rewards. */}
          <Link href={onShops ? "/rewards" : "/shops"} className="pts-band-go" aria-label={onShops ? "المكافآت" : "كل المتاجر"} data-testid={`link-points-stores-go-${from}`}>
            <ChevronLeft size={20} aria-hidden />
          </Link>
          <span className="pts-band-links">
            {onShops ? null : (
              <KButton variant="link" href="/shops" testId={`link-points-stores-all-${from}`}>
                كل المتاجر
              </KButton>
            )}
            <KButton variant="link" href="/rewards" testId={`link-points-rewards-${from}`}>
              المكافآت
            </KButton>
          </span>
        </div>
      </section>
    );
  }
  return (
    <section className="k k-points k-points--stores" aria-labelledby={`pts-${from}`} data-testid={`points-stores-${from}`}>
      <div className="k-points-head">
        <h2 id={`pts-${from}`} className="k-section-title">
          <span className="k-points-coin" aria-hidden /> نقاط ريال+ على مشترياتك
        </h2>
        {label ? <KLabel>{label}</KLabel> : null}
      </div>
      <p className="k-text">تسوّق من هالمتاجر عن طريق ريال+ بأي بطاقة، ونعطيك نقاط فوق خصم البنك ومكافأة بطاقتك. كل 100 نقطة = 1 ريال.</p>
      {from === "rewards" ? null : <p className="k-points-line">{SHARE_LINE}</p>}
      <ul className="k-points-stores">
        {list.map((s) => (
          <li key={s.slug}>
            <Link href={`/shops/${s.slug}`} className="k-points-store" onClick={() => trackEvent("points_store_pick", { store: s.slug, from })} data-testid={`link-points-store-${s.slug}`}>
              <KPic src={s.imageUrl} name={s.nameAr} small />
              <span className="k-points-store-text">
                <b>{s.nameAr}</b>
                <span>
                  <b className="k-points-figure">{fmt(100 * (s.points?.rate ?? 0))} نقطة</b> على 100 ريال
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <div className="k-row">
        <KButton variant="link" href="/shops" testId={`link-points-stores-all-${from}`}>
          كل المتاجر
        </KButton>
        {from === "rewards" ? null : (
          <KButton variant="link" href="/rewards" testId={`link-points-rewards-${from}`}>
            شوف المكافآت
          </KButton>
        )}
      </div>
    </section>
  );
}

const WALLET_OFFERS = 4;

/**
 * «عروض بطاقاتك» on «محفظتي» (Nasser, 18 Nov 2026, 20:39: «حط عروض خاصة بمحفظتك… ثم نحط باقي المتاجر»): the bank
 * offers on his wallet's cards, the soonest last day first, right under his cards. With no card of his they are the
 * suggested wallet's, and the tiles name the bank's cards, never «على بطاقتك».
 */
export function WalletOffers({ offers, cards, own }: { offers: WalletOffer[] | null; cards: readonly CreditCard[]; own: boolean }) {
  if (!offers || offers.length === 0) return null;
  const today = riyadhToday();
  const shown = [...offers].sort((a, b) => a.endsAt.localeCompare(b.endsAt)).slice(0, WALLET_OFFERS);
  const byId = new Map(cards.map((c) => [c.id, c]));
  return (
    <section className="k k-stack k-wallet-offers" aria-labelledby="wh-offers-t" data-testid="wallet-offers-top">
      <h2 id="wh-offers-t" className="k-section-title">
        {own ? "عروض بطاقاتك" : "عروض على البطاقات اللي نقترحها"}
      </h2>
      <ul className="ot-tiles">
        {shown.map((o) => (
          <OfferTile key={o.id} offer={o} today={today} held={own ? o.cardIds.map((id) => byId.get(id)).filter((c): c is CreditCard => c != null) : []} where="wallet_top" />
        ))}
      </ul>
      {offers.length > shown.length ? (
        <div className="k-row">
          <KButton variant="link" href={own ? "/offers" : "/offers?scope=all"} testId="link-wallet-offers-all">
            {own ? `كل عروض بطاقاتك (${offers.length})` : `كل العروض (${offers.length})`}
          </KButton>
        </div>
      ) : null}
    </section>
  );
}
