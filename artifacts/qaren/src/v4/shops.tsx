import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { Link } from "wouter";
import { CreditCard, ListFilter, MapPin, Search, Upload } from "lucide-react";
import { useListCards } from "@workspace/api-client-react";
import { storesUrl, type StoreTileData } from "@/components/rp/store-tile";
import { V4App } from "@/v4/chrome";
import { catLabel, moneyAr } from "@/lib/daily";
import { DEMO_SHOPS, RIYADH, balanceOf, dealWith, distanceAr, distanceKm, loadDeals, type DealShop, type ShopCat } from "@/lib/deals";
import { loadChoice } from "@/lib/my-wallet";
import { shortCardName } from "@/lib/offer-words";
import { usePageMeta } from "@/lib/page-meta";
import { bestTotal, mineTotal, orderStores, per100Ar, storeFace } from "@/lib/store-order";
import "@/v4/v4.css";

/**
 * V4 «المتاجر» (5 Dec 2026, the owner: «redesign all the remaining pages please exactly same as figma»): the
 * marketplace screen of the V4 page in Figma (frame 67:3579, phone 67:5769), block for block, on what the site has:
 *  - «قريب منك» and the balance are the older page's trial («عروضي», lib/deals.ts): twenty made-up shops whose names
 *    say «تجريبي», and a balance that is for showing how it would work. The page says so, as the older one does. What
 *    comes back at a shop is the brief's own sum (dealWith): the best of his cards there, as the engine values a bill
 *    of 100 riyals in that kind of spending (/api/purchase-faces), plus the shop's «ريال+ إضافي»;
 *  - «متاجر أونلاين» are the library's real stores (/api/stores) with their one number and its card (storeFace);
 *  - the map is a drawing of where those made-up points sit around the middle of Riyadh, and says «خريطة توضيحية».
 *    Where he is is not asked here.
 * Uploading an invoice was a trial on an older page («عروضي»), off the site since 5 Dec 2026: drawn here, and said to be coming.
 */
const css = (vars: Record<string, string | number>) => vars as CSSProperties;
const CATS: ShopCat[] = ["dining", "groceries", "fuel", "shopping", "other"];
const NEAR = 4;
const ONLINE = 8;
interface Face { cardId: number; sar: number | null; approx: boolean }

/** What each of his cards returns on a bill of 100 riyals in each kind of spending: the engine's figures. */
type FacesState = "idle" | "loading" | "done" | "failed";
function useFaces(ids: number[]): { faces: Record<string, Face[]>; state: FacesState } {
  const [got, setGot] = useState<{ faces: Record<string, Face[]>; state: FacesState }>({ faces: {}, state: "idle" });
  const key = ids.join(",");
  useEffect(() => {
    if (ids.length === 0) return setGot({ faces: {}, state: "idle" });
    let alive = true;
    setGot({ faces: {}, state: "loading" });
    fetch("/api/purchase-faces", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ mine: ids.slice(0, 12), items: CATS.map((c) => ({ id: c, amount: 100, category: c })) }) })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: { results?: { id: string; faces: Face[] }[] }) => alive && setGot({ faces: Object.fromEntries((d.results ?? []).map((x) => [x.id, x.faces])), state: "done" }))
      // No answer is not «his cards return nothing»: the page says it could not work it out (5 Dec 2026).
      .catch(() => alive && setGot({ faces: {}, state: "failed" }));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return got;
}

export default function V4Shops() {
  usePageMeta({ title: "المتاجر والكاش باك", description: "اختر المتجر، ونقول لك كم يرجع وبأي بطاقة تدفع.", noindex: true });
  const wallet = useMemo(loadChoice, []);
  const deals = useMemo(loadDeals, []);
  const balance = balanceOf(deals);
  const last = useMemo(() => [...deals.entries].sort((a, b) => (a.at < b.at ? 1 : -1))[0] ?? null, [deals]);
  const { data: catalogue = [] } = useListCards({ limit: 250 });
  const cardName = (id: number): string => { const c = catalogue.find((x) => x.id === id); return c ? shortCardName(c.nameAr, c.bank?.slug) : "بطاقتك"; };
  const { faces, state: facesState } = useFaces(wallet.ids);
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<ShopCat | "all">("all");
  const [tab, setTab] = useState<"near" | "online">("near");
  const [stores, setStores] = useState<StoreTileData[] | null>(null);
  useEffect(() => {
    let alive = true;
    fetch(storesUrl())
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: { stores?: StoreTileData[] }) => alive && setStores(Array.isArray(d.stores) ? d.stores : []))
      .catch(() => alive && setStores([]));
    return () => { alive = false; };
  }, []);

  /** The best of his cards on 100 riyals at a shop, with the shop's own rate: the brief's sum. */
  const at = (shop: DealShop) => {
    const rows = (faces[shop.cat] ?? []).filter((f) => f.sar != null).map((f) => ({ face: f, total: dealWith(100, null, f.sar as number, shop.extraPct).total }));
    const top = rows.sort((a, b) => b.total - a.total)[0];
    return top ?? { face: null, total: dealWith(100, null, 0, shop.extraPct).total };
  };
  const match = (name: string) => q.trim() === "" || name.includes(q.trim());
  const near = useMemo(() => DEMO_SHOPS.filter((s) => (cat === "all" || s.cat === cat) && match(s.name)).map((s) => ({ shop: s, km: distanceKm(RIYADH, s), ...at(s) })).sort((a, b) => a.km - b.km).slice(0, NEAR),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cat, q, faces]);
  const [picked, setPicked] = useState<string | null>(null);
  const pick = near.find((r) => r.shop.id === picked) ?? near[0] ?? null;
  // The drawing: each point by its distance east and north of the middle, the farthest of the four at the edge.
  const reach = Math.max(0.02, ...near.map((r) => Math.max(Math.abs(r.shop.lat - RIYADH.lat), Math.abs(r.shop.lng - RIYADH.lng)))) * 1.25;
  const spot = (s: DealShop) => ({ "--x": `${50 + ((s.lng - RIYADH.lng) / reach) * 50}%`, "--y": `${50 - ((s.lat - RIYADH.lat) / reach) * 50}%` });
  const withWallet = wallet.ids.length > 0;
  const online = useMemo(() => orderStores((stores ?? []).filter((s) => match(s.nameAr)), withWallet).list.slice(0, ONLINE),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [stores, q, withWallet]);
  const go = (to: "near" | "online") => { setTab(to); document.getElementById(to === "near" ? "v4-near" : "v4-online")?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" }); };
  // The example receipt: the first trial shop with a rate, and what its rate brings on this bill (the brief's sum).
  const demo = DEMO_SHOPS.find((s) => s.extraPct > 0)!;
  const bill = 73.6;
  const back = dealWith(bill, null, 0, demo.extraPct).extra;

  return (
    <V4App current="shops" title="المتاجر" testId="v4-shops">
      <header className="v4-page-head">
        <div>
          <h1 className="v4-h1">المتاجر والكاش باك</h1>
          <p className="v4-dek">اختر المتجر، ونقول لك كم يرجع وبأي بطاقة تدفع.</p>
        </div>
        <div className="v4-acts v4-shop-acts">
          <p className="v4-balance" data-testid="v4-shops-balance"><span className="v4-small">رصيدك في ريال+ (تجريبي)</span><b className="v4-gain"><span className="v4-num">{moneyAr(balance.confirmed)}</span> ر.س</b></p>
          <span className="v4-btn v4-btn--second" aria-disabled="true" data-testid="v4-shops-link-upload"><Upload aria-hidden />ارفع فاتورة<span className="v4-tag">قريباً</span></span>
        </div>
      </header>

      <div className="v4-shopbar">
        <label className="v4-find"><Search aria-hidden /><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث عن متجر أو مطعم" aria-label="ابحث عن متجر أو مطعم" data-testid="v4-shops-input-search" /></label>
        <div className="v4-seg" role="group" aria-label="وين">
          <button type="button" aria-pressed={tab === "near"} onClick={() => go("near")} data-testid="v4-shops-tab-near">قريب منك</button>
          <button type="button" aria-pressed={tab === "online"} onClick={() => go("online")} data-testid="v4-shops-tab-online">أونلاين</button>
        </div>
        <label className="v4-btn v4-btn--second v4-pickcat"><ListFilter aria-hidden /><span>{cat === "all" ? "الفئات" : catLabel(cat)}</span>
          <select value={cat} onChange={(e) => setCat(e.target.value as ShopCat | "all")} aria-label="الفئات" data-testid="v4-shops-select-cat"><option value="all">كل الفئات</option>{CATS.map((c) => <option key={c} value={c}>{catLabel(c)}</option>)}</select>
        </label>
      </div>

      <div className="v4-near" id="v4-near">
        <section className="v4-map" data-testid="v4-shops-map" aria-label="خريطة توضيحية للمحلات القريبة">
          <i className="v4-map-me" aria-hidden />
          {near.map((r) => (
            <button type="button" key={r.shop.id} className="v4-pin" style={css(spot(r.shop))} aria-pressed={pick?.shop.id === r.shop.id} onClick={() => setPicked(r.shop.id)} data-testid={`v4-shops-pin-${r.shop.id}`}>
              {pick?.shop.id === r.shop.id ? `${r.shop.name.replace(" (تجريبي)", "")} · ${per100Ar(r.total)}٪` : `${per100Ar(r.total)}٪`}
            </button>
          ))}
          <span className="v4-map-note v4-label">خريطة توضيحية</span>
        </section>

        <section className="v4-mod v4-nearlist" data-testid="v4-shops-near" aria-labelledby="v4-near-title">
          <div className="v4-nearlist-top"><h2 id="v4-near-title" className="v4-h3">قريب منك</h2><span className="v4-small"><MapPin aria-hidden />وسط الرياض</span></div>
          {near.length === 0 ? (
            <p className="v4-rank-note" data-testid="v4-shops-near-none">ما لقينا محل بهذا الاسم أو الفئة.</p>
          ) : (
            <ul>
              {near.map((r) => (
                <li key={r.shop.id}>
                  <button type="button" className="v4-shoprow" aria-pressed={pick?.shop.id === r.shop.id} onClick={() => setPicked(r.shop.id)} data-testid={`v4-shops-row-${r.shop.id}`}>
                    <span className="v4-mark" aria-hidden>{r.shop.name.trim()[0]}</span>
                    <span className="v4-row-main">
                      <b>{r.shop.name}</b>
                      <span className="v4-small">{catLabel(r.shop.cat)} · {distanceAr(r.km)}</span>
                      <span className="v4-small v4-payby"><CreditCard aria-hidden />{r.face ? `ادفع بـ ${cardName(r.face.cardId)}` : !withWallet ? "أضف بطاقاتك وشوف بأي وحدة تدفع" : facesState === "done" ? "بطاقاتك ما ترجع شي هنا" : facesState === "failed" ? "ما قدرنا نحسب بطاقاتك الحين" : "نحسب بطاقاتك…"}</span>
                    </span>
                    <span className="v4-shoprow-rate"><b className="v4-gain v4-num">{per100Ar(r.total)}٪</b><span className="v4-label">يرجع لك</span></span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="v4-inv v4-on-ink v4-plus" data-testid="v4-shops-invoice" aria-labelledby="v4-inv-title">
        <div className="v4-inv-copy">
          <span className="v4-tag v4-tag--gain-ink">ارفع فاتورتك · تجريبي</span>
          <h2 id="v4-inv-title" className="v4-inv-title">كاش باك على مشترياتك من المتاجر الشريكة</h2>
          <ol className="v4-inv-steps">
            <li><i className="v4-num" aria-hidden>1</i>اشترِ من متجر شريك وادفع بأي طريقة</li>
            <li><i className="v4-num" aria-hidden>2</i>صوّر الفاتورة وارفعها من جوالك</li>
            <li><i className="v4-num" aria-hidden>3</i>يزيد رصيدك في ريال+ (تجريبي: للتوضيح فقط، وما هو مبلغ ينسحب)</li>
          </ol>
          <div className="v4-acts">
            <span className="v4-btn v4-btn--inverse" aria-disabled="true" data-testid="v4-shops-link-upload-2"><Upload aria-hidden />ارفع فاتورة<span className="v4-tag">قريباً</span></span>
            {last && <span className="v4-small" data-testid="v4-shops-last">آخر فاتورة رجّعت لك <span className="v4-num">{moneyAr(last.sar)}</span> ر.س</span>}
          </div>
        </div>
        <div className="v4-inv-receipt" data-testid="v4-shops-receipt">
          <p className="v4-inv-row"><b>{demo.name}</b><span className="v4-tag">مثال</span></p>
          <i className="v4-inv-dash" aria-hidden />
          <p className="v4-inv-row"><span className="v4-small">الإجمالي</span><b className="v4-num">{bill.toFixed(2)}</b></p>
          <p className="v4-inv-row v4-inv-back"><span>ريال+ إضافي {demo.extraPct}٪</span><b className="v4-num">+{back.toFixed(2)}</b></p>
        </div>
      </section>

      <section className="v4-online" id="v4-online" data-testid="v4-shops-online" aria-labelledby="v4-online-title">
        <div className="v4-online-top"><h2 id="v4-online-title" className="v4-h2">متاجر أونلاين</h2><Link href="/shops" className="v4-btn v4-btn--ghost" data-testid="v4-shops-link-all">كل المتاجر</Link></div>
        {stores == null ? (
          <div className="v4-mod v4-wait" aria-busy="true"><i /><i /><i /></div>
        ) : online.length === 0 ? (
          <p className="v4-mod v4-rank-note" data-testid="v4-shops-online-none">{q.trim() ? "ما لقينا متجراً بهذا الاسم." : "ما قدرنا نجيب المتاجر الحين."}</p>
        ) : (
          <ul className="v4-stores">
            {online.map((s) => {
              const face = storeFace(s, withWallet);
              const n = withWallet && s.mine ? mineTotal(s) : bestTotal(s);
              return (
                <li key={s.slug}>
                  <Link href={`/shops/${s.slug}`} className="v4-mod v4-store" data-testid={`v4-shops-store-${s.slug}`}>
                    <span className="v4-store-top">
                      {s.imageUrl ? <img className="v4-mark v4-mark--img" src={s.imageUrl} alt="" loading="lazy" decoding="async" /> : <span className="v4-mark" aria-hidden>{s.nameAr.trim()[0]}</span>}
                      {n != null && <span className="v4-tag v4-tag--gain">{`${face?.lead === "يرجع لك حتى" ? "حتى " : ""}${per100Ar(n)}٪`}</span>}
                    </span>
                    <span className="v4-row-main"><b>{s.nameAr}</b><span className="v4-small">{s.kindAr}</span></span>
                    <span className="v4-small v4-payby"><CreditCard aria-hidden />{face ? face.card.replace("من كل 100، ", "") : "بدون عرض الحين"}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <p className="v4-small v4-disclaimer" data-testid="v4-shops-note">نسخة تجريبية: المحلات القريبة والرصيد وعروض ريال+ للتوضيح فقط. المتاجر أونلاين وعروض البنوك ومكافآت البطاقات من بيانات الموقع، حسب شروط البنك.</p>
    </V4App>
  );
}
