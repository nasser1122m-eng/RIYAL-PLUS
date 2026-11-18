import { useEffect, useMemo, useState } from "react";
import { KButton, KSearch, KStoreChip, type KStoreCard } from "@/components/kit";
import { storeTotal, type StoreTileData } from "@/components/rp/store-tile";
import { trackEvent } from "@/lib/analytics";
import { shortCardName } from "@/lib/offer-words";

/**
 * «وش بتشتري هالأسبوع؟» (17 Nov 2026, loop 1): from the wallet result (and the member's home) straight to a store
 * page, where the visitor's own cards are ranked. A search (50 px) and four store chips; one tap reaches the store.
 * With a wallet, each chip says which of his cards to pay with there, from the same ranking as the store page.
 */
let storesOnce: Promise<StoreTileData[]> | null = null;
function loadStores(): Promise<StoreTileData[]> {
  if (!storesOnce) {
    storesOnce = fetch("/api/stores")
      .then((r) => (r.ok ? (r.json() as Promise<{ stores: StoreTileData[] }>) : Promise.reject(new Error(String(r.status)))))
      .then((d) => d.stores ?? []);
    storesOnce.catch(() => {
      storesOnce = null;
    });
  }
  return storesOnce;
}

/** His best card at a store (the store page's own ranking of his cards), asked once per store and wallet. */
const bestOnce = new Map<string, Promise<KStoreCard | null>>();
function bestCardAt(slug: string, ids: number[]): Promise<KStoreCard | null> {
  const key = `${slug}|${ids.join(",")}`;
  let got = bestOnce.get(key);
  if (!got) {
    got = fetch(`/api/stores/${encodeURIComponent(slug)}?amount=100&mine=${ids.join(",")}`)
      .then((r) => (r.ok ? (r.json() as Promise<{ mine?: { nameAr: string; bankSlug?: string; known: boolean; imageUrl: string | null; cardArtColor: string | null }[] }>) : null))
      .then((d) => {
        const mine = d?.mine ?? [];
        const best = mine.find((m) => m.known) ?? mine[0];
        // Short names in every row (Design's sign-off fix 2), and the card's small picture (Design, 18 Nov 2026).
        return best ? { nameAr: shortCardName(best.nameAr, best.bankSlug), imageUrl: best.imageUrl, color: best.cardArtColor } : null;
      })
      .catch(() => null);
    bestOnce.set(key, got);
  }
  return got;
}

export function ShopNext({ from, title = "وش بتشتري هالأسبوع؟", mine = [] }: { from: string; title?: string; bare?: boolean; mine?: number[] }) {
  const [stores, setStores] = useState<StoreTileData[] | null>(null);
  const [query, setQuery] = useState("");
  useEffect(() => {
    let alive = true;
    loadStores().then(
      (s) => alive && setStores(s),
      () => alive && setStores([]),
    );
    return () => {
      alive = false;
    };
  }, []);
  const shown = useMemo(() => {
    if (!stores) return [];
    const q = query.trim();
    const list = q ? stores.filter((s) => s.nameAr.includes(q) || s.slug.includes(q.toLowerCase())) : [...stores].sort((a, b) => storeTotal(b) - storeTotal(a));
    return list.slice(0, q ? 6 : 4);
  }, [stores, query]);
  const idsKey = mine.join(",");
  const [cardAt, setCardAt] = useState<Record<string, KStoreCard | null>>({});
  const slugs = shown.map((s) => s.slug).join(",");
  useEffect(() => {
    if (!idsKey || !slugs) return;
    let alive = true;
    for (const slug of slugs.split(",")) {
      void bestCardAt(slug, idsKey.split(",").map(Number)).then((card) => alive && setCardAt((now) => (now[`${slug}|${idsKey}`] === card ? now : { ...now, [`${slug}|${idsKey}`]: card })));
    }
    return () => {
      alive = false;
    };
  }, [slugs, idsKey]);
  if (stores && stores.length === 0) return null;
  return (
    <section className="k k-stack" aria-labelledby={`shop-next-${from}`} data-testid={`shop-next-${from}`}>
      <h2 id={`shop-next-${from}`} className="k-section-title">
        {title}
      </h2>
      <p className="k-text-2">اختر المتجر، ونقول لك أي بطاقة من محفظتك تدفع فيها.</p>
      <KSearch value={query} onChange={setQuery} placeholder="اكتب اسم المتجر: نون، جرير…" label="ابحث عن متجر" testId={`input-shop-next-${from}`} />
      {stores === null ? (
        <p className="k-text-2" aria-busy>
          نجيب المتاجر…
        </p>
      ) : shown.length === 0 ? (
        <p className="k-text-2">ما لقينا متجر بهذا الاسم.</p>
      ) : (
        <ul className="k-stores">
          {shown.map((s) => (
            <KStoreChip
              key={s.slug}
              slug={s.slug}
              nameAr={s.nameAr}
              imageUrl={s.imageUrl}
              card={idsKey ? cardAt[`${s.slug}|${idsKey}`] : null}
              onClick={() => trackEvent("shop_next_pick", { store: s.slug, from })}
              testId={`link-shop-next-${s.slug}`}
            />
          ))}
        </ul>
      )}
      <div className="k-row">
        <KButton variant="link" href="/shops" testId={`link-shop-next-all-${from}`}>
          كل المتاجر
        </KButton>
      </div>
    </section>
  );
}
