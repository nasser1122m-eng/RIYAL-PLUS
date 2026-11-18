import { useEffect, useMemo, useState } from "react";
import { KButton, KLabel, KSearch } from "@/components/kit";
import { StoreTileLink, mineTotal, pctText, storeTotal, storesUrl, type StoreTileData } from "@/components/rp/store-tile";
import { trackEvent } from "@/lib/analytics";
import { foldName } from "@/lib/my-wallet";

/**
 * «محفظتي» for a visitor who has a wallet (Nasser, 18 Nov 2026: «صفحة ثانية فيها محفظتي… بطاقاتك… نقاطك… ويكون
 * في شوب»): under his cards come his Riyal+ points and the shops. Both read the stores list once.
 */
let listOnce: { url: string; got: Promise<StoreTileData[]> } | null = null;
function useStores(): StoreTileData[] | null {
  const [stores, setStores] = useState<StoreTileData[] | null>(null);
  useEffect(() => {
    let alive = true;
    const url = storesUrl();
    if (!listOnce || listOnce.url !== url) {
      const got = fetch(url)
        .then((r) => (r.ok ? (r.json() as Promise<{ stores: StoreTileData[] }>) : Promise.reject(new Error(String(r.status)))))
        .then((d) => d.stores ?? []);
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

const POINTS_SHOWN = 3;
const fmt = (n: number) => Math.round(n).toLocaleString("en-US");

/**
 * «نقاطك»: Riyal+ points, gold. Nobody can earn them yet (no store has signed, accounts are closed), so the balance is
 * 0 and the section says «قريباً». Where stores have example rates, three of them show what 100 riyals would earn,
 * marked «مثال». No commission share, welcome bonus or levels here (Architect, 18 Nov 2026: those wait for the lawyer).
 */
export function WalletPoints() {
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
        {real ? null : <KLabel>قريباً</KLabel>}
      </div>
      <p className="k-points-balance">
        <span className="k-points-coin" aria-hidden />
        <b>0</b> نقطة ريال+
      </p>
      <p className="k-text">تجمعها لما تشتري من المتاجر عن طريق ريال+، فوق اللي يرجع لك من البنك والبطاقة. كل 100 نقطة = 1 ريال.</p>
      {withPts.length > 0 ? (
        <ul className="k-points-list" aria-label={example ? "أمثلة على النقاط" : "النقاط في المتاجر"}>
          {withPts.slice(0, POINTS_SHOWN).map((s) => (
            <li key={s.slug}>
              <span>
                {s.nameAr}: 100 ريال = <b>{fmt(100 * (s.points?.rate ?? 0))} نقطة</b>
              </span>
              {s.points?.example ? <KLabel>مثال</KLabel> : null}
            </li>
          ))}
        </ul>
      ) : null}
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
