import { useEffect, useMemo, useState } from "react";
import { Link } from "wouter";
import { Camera, ChevronLeft, ExternalLink, LocateFixed } from "lucide-react";
import { useListCards } from "@workspace/api-client-react";
import { KButton, KChip, KPageHeader, KSheet } from "@/components/kit";
import { categoryIcon } from "@/components/rp/category-icon";
import { InvoiceSheet } from "@/components/rp/invoice-sheet";
import { storesUrl, type StoreTileData } from "@/components/rp/store-tile";
import { TileMap } from "@/components/rp/tile-map";
import { trackEvent } from "@/lib/analytics";
import { plainText } from "@/lib/bank-sms";
import { catLabel, moneyAr, riyadhNow } from "@/lib/daily";
import { DEMO_SHOPS, DEMO_STORES, RIYADH, balanceOf, confirmEntry, dealWith, distanceAr, distanceKm, loadDeals, per100Ar, saveDeals, simulatePurchase, type DealShop, type DealsState, type DemoStore, type ShopCat } from "@/lib/deals";
import { loadChoice } from "@/lib/my-wallet";
import { shortCardName } from "@/lib/offer-words";
import { usePageMeta } from "@/lib/page-meta";
import { Tour, TourButton, type TourStep } from "@/components/home/tour";
import { BROWSE, WALLET } from "@/lib/site-tabs";
import { mineTotal, storeFace } from "@/lib/store-order";
import "@/components/rp/daily.css";
import "@/components/rp/deals.css";

/**
 * «عروضي», a trial (26 Nov 2026, the owner's brief; lib/deals.ts has its rules). Two tabs: «في المحلات» with a map
 * and a list of the trial's shops and «صوّر فاتورتك», and «أونلاين» with the library's stores and the trial's.
 * One line stays above everything: «نسخة تجريبية: الرصيد وعروض ريال+ للتوضيح فقط».
 */

/** The walk through «عروضي» (components/home/tour.tsx). */
const DEALS_TOUR: TourStep[] = [
  { target: '[data-testid="deals-trial"]', title: "نسخة تجريبية", text: "«عروضي» للتجربة: الرصيد وعروض ريال+ هنا للتوضيح فقط، مو مبالغ حقيقية." },
  { target: '[data-testid="deals-balance"]', title: "رصيدك", text: "اللي رجع لك من مشترياتك. اضغطه وشوف المؤكد واللي ينتظر التأكيد." },
  { target: '[data-testid="deals-shops"]', title: "في المحلات", text: "المحلات القريبة منك، ومع كل محل أي بطاقة من بطاقاتك ترجّع لك أكثر فيه." },
  { target: '[data-testid="deals-online"]', title: "أونلاين", text: "المتاجر الإلكترونية، وكم يرجع لك من كل متجر ببطاقاتك." },
];

interface Face {
  cardId: number;
  sar: number | null;
  approx: boolean;
}
const SHOP_CATS: ShopCat[] = ["dining", "groceries", "fuel", "shopping", "other"];
const TEST_CODE = "rp-deals-test-code";
/** The address this document was first loaded on: read once, when the site's script starts (this file is part of it). */
const FIRST_PATH = typeof window === "undefined" ? "" : window.location.pathname.replace(/\/+$/, "") || "/";

const dateAr = (at: string): string => `${Number(at.slice(8, 10))}/${Number(at.slice(5, 7))}`;

/** What each of his cards returns on bills in kinds of spending: the engine's figures (api-server, /purchase-faces). */
function useFaces(ids: number[], items: { id: string; amount: number; category: string }[]): Record<string, Face[]> {
  const [faces, setFaces] = useState<Record<string, Face[]>>({});
  const key = JSON.stringify([ids, items]);
  useEffect(() => {
    if (ids.length === 0 || items.length === 0) return setFaces({});
    let alive = true;
    const t = window.setTimeout(() => {
      fetch("/api/purchase-faces", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ mine: ids.slice(0, 12), items }) })
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
        .then((d: { results?: { id: string; faces: Face[] }[] }) => alive && setFaces(Object.fromEntries((d.results ?? []).map((x) => [x.id, x.faces]))))
        .catch(() => alive && setFaces({}));
    }, 250);
    return () => {
      alive = false;
      window.clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return faces;
}

/** The best of his cards on a bill at a shop: the brief's sum for each, the highest kept. No cards: «ريال+ إضافي» alone. */
function bestAt(shop: Pick<DealShop, "extraPct">, amount: number, faces: Face[] | undefined) {
  const rows = (faces ?? []).filter((f) => f.sar != null).map((f) => ({ face: f, parts: dealWith(amount, null, f.sar as number, shop.extraPct) }));
  const top = rows.sort((a, b) => b.parts.total - a.parts.total)[0];
  return top ?? { face: null, parts: dealWith(amount, null, 0, shop.extraPct) };
}

export default function DealsPage() {
  usePageMeta({ title: "عروضي (نسخة تجريبية)", description: "نسخة تجريبية: اعرف كم يرجع لك قبل ما تدفع في المحلات وأونلاين. الرصيد وعروض ريال+ للتوضيح فقط." });
  const [state, setState] = useState<DealsState>(loadDeals);
  const [tab, setTab] = useState<"shops" | "online">("shops");
  const [cat, setCat] = useState<ShopCat | "all">("all");
  const [sort, setSort] = useState<"top" | "near">("top");
  const [me, setMe] = useState<{ lat: number; lng: number } | null>(null);
  const [whereNote, setWhereNote] = useState<string | null>(null);
  const [shop, setShop] = useState<DealShop | null>(null);
  const [scanning, setScanning] = useState(false);
  const [startCode, setStartCode] = useState<string | null>(null);
  const [balance, setBalance] = useState(false);
  const [stores, setStores] = useState<StoreTileData[]>([]);
  const [visited, setVisited] = useState<string | null>(null);
  const [sim, setSim] = useState<DemoStore | null>(null);
  const wallet = useMemo(loadChoice, []);
  const { data: catalog = [] } = useListCards({ limit: 250 });
  const cards = useMemo(() => wallet.ids.flatMap((id) => {
    const c = catalog.find((x) => x.id === id);
    return c ? [{ id: c.id, name: shortCardName(c.nameAr, c.bank?.slug) }] : [];
  }), [wallet.ids, catalog]);
  const cardName = (id: number | null | undefined): string | null => (id ? (cards.find((c) => c.id === id)?.name ?? null) : null);

  const update = (next: DealsState) => {
    setState(next);
    saveDeals(next);
  };
  const sums = balanceOf(state);

  // What each kind of shop returns on 100 riyals with his cards, for the marks and the list.
  const per100 = useFaces(wallet.ids, useMemo(() => SHOP_CATS.map((c) => ({ id: c, amount: 100, category: c })), []));

  // The admin's test button leaves a code here, to try the whole round without a real purchase.
  useEffect(() => {
    try {
      const code = window.sessionStorage.getItem(TEST_CODE);
      if (code) {
        window.sessionStorage.removeItem(TEST_CODE);
        setStartCode(code);
        setScanning(true);
      }
    } catch {
      /* no storage: nothing to try */
    }
  }, []);

  // Where he is, asked only when he presses «الأقرب». It stays in this page: never kept, never sent.
  const locate = () => {
    // The site lets only this address ask for a place, and a browser reads that rule when the page is first loaded.
    if (FIRST_PATH !== "/deals") return void (window.location.href = "/deals?near=1");
    if (!navigator.geolocation) return setWhereNote("متصفحك ما يدعم تحديد الموقع. نعرض المحلات على وسط الرياض.");
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setMe({ lat: p.coords.latitude, lng: p.coords.longitude });
        setSort("near");
        setWhereNote(null);
      },
      () => {
        setSort("top");
        setWhereNote("ما وصلنا موقعك، فالخريطة على وسط الرياض.");
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 60_000 },
    );
  };
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("near") !== "1") return;
    window.history.replaceState(null, "", "/deals");
    locate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (tab !== "online" || stores.length > 0) return;
    let alive = true;
    fetch(storesUrl())
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: { stores?: StoreTileData[] }) => alive && setStores(Array.isArray(d.stores) ? d.stores : []))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [tab, stores.length]);

  const shops = useMemo(() => {
    const rows = DEMO_SHOPS.filter((s) => cat === "all" || s.cat === cat).map((s) => ({ shop: s, best: bestAt(s, 100, per100[s.cat]), km: me ? distanceKm(me, s) : null }));
    return rows.sort((a, b) => (sort === "near" && a.km != null && b.km != null ? a.km - b.km : b.best.parts.total - a.best.parts.total));
  }, [cat, per100, me, sort]);

  const online = useMemo(() => {
    const real = stores.map((s) => ({ key: s.slug, per100: mineTotal(s) ?? s.bestPer100 ?? 0, real: s, demo: null as DemoStore | null }));
    const demo = DEMO_STORES.map((d) => ({ key: d.id, per100: d.extraPct, real: null as StoreTileData | null, demo: d }));
    // By what comes back alone: whether a store has a referral link never moves it.
    return [...real, ...demo].sort((a, b) => b.per100 - a.per100);
  }, [stores]);

  return (
    <div className="k k-page dl" dir="rtl" data-testid="deals-page">
      <TourButton id="deals" />
      <Tour id="deals" when steps={DEALS_TOUR} />
      <p className="dl-trial" role="note" data-testid="deals-trial">
        نسخة تجريبية: الرصيد وعروض ريال+ للتوضيح فقط
      </p>
      <KPageHeader title="عروضي" line="اعرف كم يرجع لك قبل ما تدفع." />

      <button type="button" className="dl-balance" onClick={() => setBalance(true)} data-testid="deals-balance">
        <span className="dl-balance-main">
          <span>رصيدك في ريال+ (تجريبي)</span>
          <b data-testid="balance-confirmed">{moneyAr(sums.confirmed)} ريال</b>
        </span>
        {sums.pending > 0 ? (
          <span className="dl-balance-pending" data-testid="balance-pending">
            معلّق {moneyAr(sums.pending)} ريال
          </span>
        ) : null}
        <ChevronLeft aria-hidden />
      </button>

      <div className="k-chips k-chips--row" role="radiogroup" aria-label="العرض">
        <KChip as="radio" chosen={tab === "shops"} onClick={() => setTab("shops")} testId="tab-deals-shops">
          في المحلات
        </KChip>
        <KChip as="radio" chosen={tab === "online"} onClick={() => setTab("online")} testId="tab-deals-online">
          أونلاين
        </KChip>
      </div>

      {tab === "shops" ? (
        <section className="dl-sec" data-testid="deals-shops">
          <KButton block onClick={() => (setStartCode(null), setScanning(true))} testId="button-deals-scan">
            <Camera aria-hidden />
            صوّر فاتورتك وخذ كاش باك
          </KButton>
          <div className="k-chips" role="radiogroup" aria-label="الفئة">
            <KChip as="radio" chosen={cat === "all"} onClick={() => setCat("all")} testId="chip-dcat-all">
              الكل
            </KChip>
            {SHOP_CATS.map((c) => (
              <KChip key={c} as="radio" chosen={cat === c} onClick={() => setCat(c)} testId={`chip-dcat-${c}`}>
                {catLabel(c)}
              </KChip>
            ))}
          </div>
          <TileMap center={me ?? RIYADH} me={me} picked={shop?.id ?? null} onPick={(id) => setShop(DEMO_SHOPS.find((s) => s.id === id) ?? null)} marks={shops.map((r) => ({ id: r.shop.id, lat: r.shop.lat, lng: r.shop.lng, label: per100Ar(r.best.parts.total), nameAr: r.shop.name, strong: r.shop.extraPct > 0 }))} />
          <div className="k-chips" role="radiogroup" aria-label="الترتيب">
            <KChip as="radio" chosen={sort === "top"} onClick={() => setSort("top")} testId="chip-sort-top">
              الأعلى رجوعاً
            </KChip>
            <KChip as="radio" chosen={sort === "near"} onClick={() => (me ? setSort("near") : locate())} testId="chip-sort-near">
              <LocateFixed aria-hidden />
              الأقرب
            </KChip>
          </div>
          {whereNote ? <p className="dy-note">{whereNote}</p> : null}
          {wallet.ids.length === 0 ? (
            <p className="dy-note">
              النسب الحين «ريال+ إضافي» فقط.{" "}
              <KButton variant="link" href={WALLET}>
                أضف بطاقاتك
              </KButton>{" "}
              ونحسب معها مكافأة بطاقتك.
            </p>
          ) : null}
          <ul className="dy-list" data-testid="deals-shop-list">
            {shops.map(({ shop: s, best, km }) => {
              const Icon = categoryIcon(s.cat);
              return (
                <li key={s.id}>
                  <button type="button" className="dl-shop" onClick={() => setShop(s)} data-testid={`shop-${s.id}`}>
                    <span className="dy-tx-icon">{Icon ? <Icon aria-hidden /> : null}</span>
                    <span className="dy-tx-words">
                      <b>{s.name}</b>
                      <span>{[catLabel(s.cat), km != null ? distanceAr(km) : null, s.extraPct > 0 ? `ريال+ إضافي ${per100Ar(s.extraPct)}` : null].filter(Boolean).join("، ")}</span>
                    </span>
                    <span className="dl-pct">
                      <b>{per100Ar(best.parts.total)}</b>
                      <span>يرجع</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ) : (
        <section className="dl-sec" data-testid="deals-online">
          <ul className="dy-list">
            {online.map(({ key, real, demo }) => {
              const face = real ? storeFace(real, wallet.ids.length > 0) : null;
              return (
                <li key={key} className="dl-store" data-testid={`store-${key}`}>
                  <p className="dl-store-head">
                    <b>{real ? real.nameAr : demo?.name}</b>
                    <span className="dl-pct">
                      <b>{real ? (face ? face.figure.replace(" ريال", "%") : "—") : per100Ar(demo!.extraPct)}</b>
                      <span>{real ? "من كل 100" : "ريال+ إضافي"}</span>
                    </span>
                  </p>
                  {real ? (
                    <p className="dl-store-line">
                      {face ? `${face.lead} ${face.figure} ${face.card}` : "ما عندنا رقم لهالمتجر."}
                      {real.mine?.offer ? "، مع عرض بنك نشط حسب شروط البنك" : ""}
                    </p>
                  ) : (
                    <p className="dl-store-line">{demo!.kindAr}. متجر تجريبي ما له موقع: جرّب «محاكاة شراء».</p>
                  )}
                  <div className="dl-store-acts">
                    {real ? (
                      <a
                        className="k k-btn k-btn--secondary k-btn--row"
                        href={`/api/go/${real.slug}`}
                        target="_blank"
                        rel="noopener noreferrer sponsored"
                        onClick={() => {
                          update({ ...state, visits: [...new Set([...state.visits, real.slug])] });
                          setVisited(key);
                          trackEvent("deals_store_open", { store: real.slug });
                        }}
                        data-testid={`button-go-${key}`}
                      >
                        اشترِ من هنا
                        <ExternalLink aria-hidden />
                      </a>
                    ) : (
                      <>
                        <KButton size="row" variant="secondary" onClick={() => setVisited(key)} testId={`button-go-${key}`}>
                          اشترِ من هنا
                        </KButton>
                        <KButton size="row" variant="secondary" onClick={() => setSim(demo)} testId={`button-sim-${key}`}>
                          محاكاة شراء
                        </KButton>
                      </>
                    )}
                    {real ? (
                      <KButton size="row" variant="link" href={`/shops/${real.slug}`}>
                        التفاصيل
                      </KButton>
                    ) : null}
                  </div>
                  <p className="dl-store-line">قد نحصل على عمولة من المتجر، وهذا لا يغيّر السعر عليك.</p>
                  {visited === key ? (
                    <p className="dy-note" data-testid={`visited-${key}`}>
                      سجّلنا زيارتك لهذا المتجر. إذا اشتريت يظهر الكاش باك هنا خلال أيام.
                    </p>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <p className="dl-foot">
        <Link href={BROWSE} className="k k-link" data-testid="link-deals-library">
          قاعدة البطاقات: تصفّح كل البطاقات
          <ChevronLeft aria-hidden />
        </Link>
      </p>

      <ShopSheet shop={shop} ids={wallet.ids} cardName={cardName} me={me} onClose={() => setShop(null)} />
      <InvoiceSheet open={scanning} onOpenChange={setScanning} cards={cards} hasWallet={wallet.ids.length > 0} startCode={startCode} onDone={() => setState(loadDeals())} />
      <SimSheet
        store={sim}
        onClose={() => setSim(null)}
        onBuy={(store, amount) => {
          update(simulatePurchase(state, store, amount, riyadhNow()).state);
          trackEvent("deals_sim");
        }}
      />
      <KSheet open={balance} onOpenChange={setBalance} title="رصيدك في ريال+" line="تجريبي: للتوضيح فقط، وما هو مبلغ ينسحب.">
        <div className="dl-sums" data-testid="balance-sheet">
          <p>
            <span>مؤكد</span>
            <b>{moneyAr(sums.confirmed)} ريال</b>
          </p>
          <p>
            <span>معلّق</span>
            <b>{moneyAr(sums.pending)} ريال</b>
          </p>
        </div>
        <KButton block disabled testId="button-withdraw">
          اسحب رصيدك
        </KButton>
        <p className="dy-form-lead">قريباً.</p>
        {state.entries.length === 0 ? (
          <p className="k-text-2">ما أضفت شي بعد. صوّر فاتورة من تبويب «في المحلات».</p>
        ) : (
          <ul className="dy-list" data-testid="balance-list">
            {[...state.entries].reverse().map((e) => (
              <li key={e.id} className={`dl-entry is-${e.state}`} data-testid={`entry-${e.id}`}>
                <p className="dl-store-head">
                  <b>{e.place}</b>
                  <span className="cm-amount">{moneyAr(e.sar)} ريال</span>
                </p>
                <p className="dl-store-line">
                  {[dateAr(e.at), e.source === "online" ? "أونلاين" : e.source === "bank" ? "رسالة بنك" : "فاتورة", e.state === "pending" ? "معلّق" : "مؤكد", e.trial ? "تجريبي" : null].filter(Boolean).join("، ")}
                </p>
                {e.state === "pending" ? (
                  <KButton size="row" variant="secondary" onClick={() => update(confirmEntry(state, e.id))} testId={`button-confirm-${e.id}`}>
                    محاكاة تأكيد
                  </KButton>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </KSheet>
    </div>
  );
}

/** One shop: the bill he types, and the lines that make what comes back. A line worth nothing is not shown. */
function ShopSheet({ shop, ids, cardName, me, onClose }: { shop: DealShop | null; ids: number[]; cardName: (id: number | null | undefined) => string | null; me: { lat: number; lng: number } | null; onClose: () => void }) {
  const [text, setText] = useState("100");
  useEffect(() => setText("100"), [shop?.id]);
  const n = Number(plainText(text).replace(/,/g, ""));
  const amount = Number.isFinite(n) && n > 0 && n <= 1_000_000 ? n : 0;
  const faces = useFaces(ids, useMemo(() => (shop && amount > 0 ? [{ id: "bill", amount, category: shop.cat }] : []), [shop, amount]));
  if (!shop) return null;
  const best = bestAt(shop, amount, faces.bill);
  const name = cardName(best.face?.cardId);
  const lines: [string, number, string][] = [
    ["عرض البنك", best.parts.offer, "offer"],
    ["مكافأة بطاقتك", best.parts.reward, "reward"],
    ["ريال+ إضافي (تجريبي)", best.parts.extra, "extra"],
  ];
  return (
    <KSheet open onOpenChange={(v) => !v && onClose()} title={shop.name} line={[catLabel(shop.cat), me ? distanceAr(distanceKm(me, shop)) : null].filter(Boolean).join("، ")}>
      <div className="dy-form" data-testid="shop-sheet">
        <label className="dy-field">
          <span>مبلغ الفاتورة</span>
          <span className="dy-input">
            <input inputMode="decimal" value={text} onChange={(e) => setText(e.target.value)} data-testid="input-shop-amount" />
            <small>ريال</small>
          </span>
        </label>
        <ul className="dl-lines">
          {lines
            .filter(([, sar]) => sar > 0)
            .map(([label, sar, id]) => (
              <li key={id} data-testid={`line-${id}`}>
                <span>{label}</span>
                <b>
                  {id === "reward" && best.face?.approx ? "≈ " : ""}
                  {moneyAr(sar)} ريال
                </b>
              </li>
            ))}
        </ul>
        <div className="dl-total" data-testid="shop-total">
          <span>يرجع لك</span>
          <b>{moneyAr(best.parts.total)} ريال</b>
          {name ? <span className="dl-total-card">ادفع بـ{name}</span> : null}
        </div>
        {best.parts.total === 0 ? <p className="dy-form-lead">ما يرجع شي هنا ببطاقاتك الحين.</p> : null}
        {ids.length === 0 ? (
          <p className="dy-form-lead">
            ما عندك بطاقات في محفظتك، فما حسبنا مكافأة البطاقة.{" "}
            <KButton variant="link" href={WALLET}>
              أضف بطاقاتك
            </KButton>
          </p>
        ) : null}
      </div>
    </KSheet>
  );
}

/** «محاكاة شراء»: the trial's stand-in for a purchase a commission network would report. */
function SimSheet({ store, onClose, onBuy }: { store: DemoStore | null; onClose: () => void; onBuy: (s: DemoStore, amount: number) => void }) {
  const [text, setText] = useState("");
  const [bad, setBad] = useState(false);
  useEffect(() => {
    setText("");
    setBad(false);
  }, [store?.id]);
  if (!store) return null;
  return (
    <KSheet
      open
      onOpenChange={(v) => !v && onClose()}
      title={`محاكاة شراء: ${store.name}`}
      line="للتجربة فقط: ما فيه شراء حقيقي."
      foot={
        <KButton
          block
          onClick={() => {
            const n = Number(plainText(text).replace(/,/g, ""));
            if (!(n > 0) || n > 1_000_000) return setBad(true);
            onBuy(store, n);
            onClose();
          }}
          testId="button-sim-save"
        >
          أضف كاش باك معلّق
        </KButton>
      }
    >
      <label className={`dy-field${bad ? " is-bad" : ""}`}>
        <span>مبلغ الشراء</span>
        <span className="dy-input">
          <input inputMode="decimal" value={text} onChange={(e) => setText(e.target.value)} placeholder="0" data-testid="input-sim-amount" />
          <small>ريال</small>
        </span>
        {bad ? <span className="dy-bad">اكتب المبلغ</span> : null}
      </label>
    </KSheet>
  );
}
