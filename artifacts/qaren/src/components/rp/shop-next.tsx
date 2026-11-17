import { useEffect, useMemo, useState } from "react";
import { Link } from "wouter";
import { Search } from "lucide-react";
import { storeTotal, type StoreTileData } from "@/components/rp/store-tile";
import { trackEvent } from "@/lib/analytics";

/**
 * «وش بتشتري هالأسبوع؟» (17 Nov 2026, loop 1): from the wallet result (and the member's home) straight to a store
 * page, where the visitor's own cards are ranked. Four stores to tap, or a search; one tap reaches the store.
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

export function ShopNext({ from, title = "وش بتشتري هالأسبوع؟", bare = false }: { from: string; title?: string; bare?: boolean }) {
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
  if (stores && stores.length === 0) return null;
  return (
    <section className={bare ? "shop-next" : "rp-container shop-next"} aria-labelledby={`shop-next-${from}`} data-testid={`shop-next-${from}`}>
      <h2 id={`shop-next-${from}`}>{title}</h2>
      <p>اختر المتجر، ونقول لك أي بطاقة من محفظتك تدفع فيها.</p>
      <label className="mw-search shop-next-search">
        <Search size={18} aria-hidden />
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="اكتب اسم المتجر: نون، جرير…" aria-label="ابحث عن متجر" data-testid={`input-shop-next-${from}`} />
      </label>
      {stores === null ? (
        <div className="shop-next-chips" aria-busy>
          {[0, 1, 2, 3].map((i) => (
            <span key={i} className="mw-chip is-ghost" />
          ))}
        </div>
      ) : shown.length === 0 ? (
        <p className="shop-next-none">ما لقينا متجر بهذا الاسم.</p>
      ) : (
        <div className="shop-next-chips">
          {shown.map((s) => (
            <Link key={s.slug} href={`/shops/${s.slug}`} className="mw-chip shop-next-chip" onClick={() => trackEvent("shop_next_pick", { store: s.slug, from })} data-testid={`link-shop-next-${s.slug}`}>
              {s.nameAr}
            </Link>
          ))}
          <Link href="/shops" className="shop-next-all" data-testid={`link-shop-next-all-${from}`}>
            كل المتاجر
          </Link>
        </div>
      )}
    </section>
  );
}
