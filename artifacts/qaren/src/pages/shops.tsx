import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "wouter";
import { useAuth } from "@/lib/auth";
import { ACCOUNTS_OPEN, POINTS_SHOWN } from "@/lib/features";
import { ArrowLeft, ChevronLeft, ExternalLink, Search } from "lucide-react";
import { getListCardsQueryKey, useListCards } from "@workspace/api-client-react";
import { PageBand } from "@/components/rp/shell";
import { OfferTile, riyadhToday } from "@/components/rp/offer-tile";
import { bankNameAr, dayMonthAr, shortCardName } from "@/lib/offer-words";
import { KButton, KCard, KCardPicture, KChip, KLabel, KMoney, KPageHeader, KPic, KSheet } from "@/components/kit";
import { StoreTileLink, storesUrl, type StoreGroup, type StorePoints, type StoreTileData } from "@/components/rp/store-tile";
import { DoorTop } from "@/components/rp/door";
import { PointsStores } from "@/components/rp/wallet-hub";
import { orderStores } from "@/lib/store-order";
import { cameFrom, trackEvent } from "@/lib/analytics";
import { effectiveTotal, foldName, loadAsked, loadChoice, saveChoice, walletUpgrade, type BankOffer } from "@/lib/my-wallet";
import { useHoldings } from "@/components/rp/wallet-phone";
import { categoryIcon } from "@/components/rp/category-icon";
import { CardsPicker, HeldLine } from "@/components/rp/wallet-quick";
import { usePageMeta } from "@/lib/page-meta";
import NotFound from "@/pages/not-found";
import "@/components/rp/my-wallet.css";
import "@/components/rp/shops.css";
import { NAMES } from "@/lib/names";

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
  bankSlug: string;
  bankNameAr: string;
  imageUrl: string | null;
  cardArtColor: string | null;
  kind: "cash" | "miles" | "points";
  offer: { id: string; bankSlug: string; titleAr: string; pct: number | null; endsAt: string; url: string } | null;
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
  /** The bank offers at this store, as on /offers (18 Nov 2026: the whole offer, without the bank's picture). */
  offers: BankOffer[];
  cards: CardRow[];
  mine: CardRow[];
  cardsCompared: number;
}

/** One decimal at most, and only when there is one (decision 6, 18 Nov 2026): «11.6», «12», «1,234.5». */
const num = (n: number) => (Math.round(n * 10) / 10).toLocaleString("en-US", { maximumFractionDigits: 1 });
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

/** The points section sits after this many stores (Innovation Scout's brief C1, 19 Nov 2026). */
const POINTS_AFTER = 6;

/**
 * «المتاجر» (/shops), under «العروض»: online stores by shelf; each tile says, in one number, what comes back there per
 * 100 riyals (19 Nov 2026, Innovation Scout's brief C: the shared top, one row of chips, one number per store, an
 * order that means something, the gold points section after the first six, and «كيف نحسب؟» under the list).
 */
export function ShopsPage() {
  usePageMeta({
    title: "وين بتتسوّق؟ أفضل بطاقة لكل متجر",
    description: "اختر المتجر، ونقول لك بأي بطاقة تدفع وكم ترجع لك: عرض البنك في المتجر ومكافأة البطاقة، بالريال.",
  });
  const [listUrl] = useState(() => storesUrl());
  const { data, retry } = useJson<{ stores: StoreTileData[]; groups: StoreGroup[] }>(listUrl);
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
  const [walletCount] = useState(() => loadChoice().ids.length);
  const withWallet = walletCount > 0;
  const { list: sorted, same } = useMemo(() => orderStores(list, withWallet), [list, withWallet]);
  // Only real points join the figure; example rates («مثال») live in the gold section, never in a tile's number.
  const withPoints = stores.some((s) => s.points && !s.points.example);

  return (
    <div className="sh-page" dir="rtl">
      <DoorTop active="online" />
      <div className="rp-container sh-wrap">
        <label className="mw-search sh-search">
          <Search size={18} aria-hidden />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="وين بتتسوّق؟ نون، نمشي، بوكينج…" aria-label="ابحث عن متجر" data-testid="input-shops-search" />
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
            {same ? (
              <p className="sh-same" data-testid="text-shops-same">
                {walletCount === 1 ? "بطاقتك ترجع" : "بطاقاتك ترجع"} نفس الشي في كل المتاجر.{" "}
                <Link href="/my-wallet" onClick={() => trackEvent("shops_same_open_wallet", {})}>
                  شوف البطاقة اللي تزيدها ←
                </Link>
              </p>
            ) : null}
            <ul className="sh-grid" data-testid="list-shops">
              {sorted.slice(0, POINTS_AFTER).map((s) => (
                <li key={s.slug}>
                  <StoreTileLink s={s} />
                </li>
              ))}
            </ul>
            {/* Nasser's gold points (18 Nov 2026, 21:05), moved here from «العروض»: they are earned at these stores. */}
            {query === "" ? <PointsStores from="shops" /> : null}
            {sorted.length > POINTS_AFTER ? (
              <ul className="sh-grid">
                {sorted.slice(POINTS_AFTER).map((s) => (
                  <li key={s.slug}>
                    <StoreTileLink s={s} />
                  </li>
                ))}
              </ul>
            ) : null}
            <details className="sh-how" data-testid="shops-how">
              <summary>كيف نحسب؟</summary>
              <p>
                الرقم = خصم البنك في المتجر + مكافأة البطاقة{withPoints ? <> + <span className="rp-points">نقاط ريال+</span></> : null}، بالريال من كل 100 ريال تصرفها.
                {withWallet ? " مع بطاقاتك: رقم أفضل بطاقة معك هنا." : " بدون بطاقاتك: أعلى رقم لأي بطاقة هنا، ونسمّي بنكها."} «≈» يعني مكافأة بالنقاط أو الأميال حسبناها بالريال.
                نقاط ريال+ مثال، قريباً، وما تدخل في الرقم.
              </p>
            </details>
          </>
        )}
      </div>
    </div>
  );
}

/** The two tabs live with the shared top now (components/rp/door.tsx). */
export { ShopTabs } from "@/components/rp/door";

const AMOUNTS = [100, 500, 1000, 3000];

/** «نقاط ريال+» on this purchase, the same with any card: points per riyal × amount; 100 points = 1 riyal. */
interface PointsLine {
  count: number;
  sar: number;
  example: boolean;
}

/** «روح لـنون» read badly (Copywriter, 18 Nov 2026): Arabic joins «ل» to the name, and «ال» becomes «لل». */
export const toStoreAr = (name: string): string => (name.startsWith("ال") ? `لل${name.slice(2)}` : `ل${name}`);

/**
 * A card's money at this store in parts (loop 1.1, Nasser 18 Nov 2026: «the discount of the bank, discount of the
 * cards… arrange them based on the money back»; decision 6: the total is the sum of the lines as shown):
 * the bank's discount, the card's own reward, Riyal+ points when they are real, and the total. Example points
 * («مثال») are never part of a row: they are the same with any card and are shown once, in gold, above the list.
 */
interface RowParts {
  bank: { label: string; sar: number | null; offer: NonNullable<CardRow["offer"]>; needsCode: boolean } | null;
  card: { label: string; sar: number | null; approx: boolean };
  points: { count: number; sar: number } | null;
  total: number;
  approx: boolean;
}

function rowParts(r: CardRow, pts: PointsLine | null, offers: BankOffer[]): RowParts {
  const bank = r.offer
    ? {
        label: r.offer.pct != null ? `خصم البنك ${pct(r.offer.pct)}` : r.offer.titleAr,
        sar: r.offerSar > 0 ? r.offerSar : null,
        offer: r.offer,
        needsCode: offers.find((o) => o.id === r.offer!.id)?.needsCode === true,
      }
    : null;
  const card =
    r.kind === "cash"
      ? { label: "مكافأة البطاقة (كاش باك)", sar: r.rewardSar ?? 0, approx: false }
      : { label: `مكافأة البطاقة (${num(r.units)} ${r.unitAr}${r.programAr ? ` «${r.programAr}»` : ""})`, sar: r.rewardSar, approx: r.rewardSar != null && r.rewardSar > 0 };
  const points = pts && !pts.example ? { count: Math.round(pts.count), sar: Math.round(pts.sar * 10) / 10 } : null;
  return { bank, card, points, total: Math.round((r.totalSar + (points?.sar ?? 0)) * 10) / 10, approx: card.approx };
}
const storeCardArt = (r: CardRow) => <KCardPicture imageUrl={r.imageUrl} color={r.cardArtColor} name={r.nameAr} />;

/** The store's kind with its category's icon, the same icon as on the wallet's screens (Design addendum §3). */
function StoreKind({ category, kindAr }: { category: string; kindAr: string }) {
  const Icon = categoryIcon(category);
  return (
    <span className="k-row k-kind" data-testid="store-kind">
      {Icon ? <Icon aria-hidden /> : null}
      {kindAr}
    </span>
  );
}

/**
 * One card at this store: its picture, short name, bank and «معك»; then the parts in riyals and the total
 * (Design's «money in parts», 18 Nov 2026). The bank line keeps the offer's last day, «حسب شروط البنك» and its link.
 */
function StoreRow({ r, parts, mine, top, amount, today, store, as: Tag = "li" }: { r: CardRow; parts: RowParts; mine: boolean; top?: boolean; amount: number; today: string; store: string; as?: "li" | "div" }) {
  const share = (n: number) => `${Math.max(0, (n / (parts.total || 1)) * 100).toFixed(1)}%`;
  const pieces = [parts.bank?.sar ?? 0, parts.card.sar ?? 0, parts.points?.sar ?? 0].filter((n) => n > 0).length;
  return (
    <Tag className={`k sh-row${top ? " is-top" : ""}`} data-testid={`store-rank-${r.slug}`}>
      <div className="sh-row-head">
        <span className="sh-row-art" aria-hidden>
          {storeCardArt(r)}
        </span>
        <span className="sh-row-name">
          {/* The best card keeps «روح لـ…» on a phone's first screen: its name is the link to the card (Design §3). */}
          {top ? (
            <Link href={`/cards/${r.slug}`} className="sh-row-namelink">
              {shortCardName(r.nameAr, r.bankSlug)}
            </Link>
          ) : (
            <b>{shortCardName(r.nameAr, r.bankSlug)}</b>
          )}
          <span>{bankNameAr(r.bankSlug, r.bankNameAr)}</span>
          {top && !parts.bank ? <span>ما عليها عرض بنك هنا</span> : null}
        </span>
        {mine ? <KLabel>معك</KLabel> : null}
      </div>
      {top && pieces >= 2 && parts.total > 0 ? (
        <div className="sh-stack" aria-hidden>
          {parts.bank?.sar ? <span className="is-bank" style={{ flexBasis: share(parts.bank.sar) }} /> : null}
          {parts.card.sar ? <span className="is-card" style={{ flexBasis: share(parts.card.sar) }} /> : null}
          {parts.points ? <span className="is-pts" style={{ flexBasis: share(parts.points.sar) }} /> : null}
        </div>
      ) : null}
      <dl className="sh-row-parts">
        {parts.bank ? (
          <div className="is-bank">
            <dt>
              <span className="sh-row-label">
                <i className="sh-dot is-bank" aria-hidden />
                {parts.bank.label}
              </span>
              <span className="sh-row-meta">
                لين {dayMonthAr(parts.bank.offer.endsAt, today)} · حسب شروط البنك{parts.bank.needsCode ? " · برمز من صفحة العرض" : ""} ·{" "}
                <a
                  href={parts.bank.offer.url}
                  target="_blank"
                  rel="noopener"
                  className="sh-row-offer"
                  onClick={() => trackEvent("offer_click", { offer: parts.bank!.offer.id, bank: parts.bank!.offer.bankSlug, card: r.slug, held: mine, where: "store_row", store })}
                >
                  افتح العرض <ExternalLink aria-hidden />
                </a>
              </span>
            </dt>
            <dd>{parts.bank.sar != null ? sar(parts.bank.sar) : "حسب شروط العرض"}</dd>
          </div>
        ) : null}
        <div className="is-card">
          <dt>
            <span className="sh-row-label">
              <i className="sh-dot is-card" aria-hidden />
              {parts.card.label}
            </span>
          </dt>
          <dd>{parts.card.sar == null ? "قيمتها غير معلنة" : `${parts.card.approx ? "≈ " : ""}${sar(parts.card.sar)}`}</dd>
        </div>
        {parts.points ? (
          <div className="is-pts">
            <dt>
              <span className="sh-row-label">
                <i className="sh-dot is-pts" aria-hidden />
                نقاط ريال+ ({num(parts.points.count)} نقطة)
              </span>
            </dt>
            <dd className="rp-points">{sar(parts.points.sar)}</dd>
          </div>
        ) : null}
        <div className="is-total">
          <dt>المجموع على {sar(amount)}</dt>
          <dd>
            <span className="k-money k-money--back">
              {parts.approx ? "≈ " : ""}
              {sar(parts.total)}
            </span>
            {!r.known ? " + النقاط" : ""}
          </dd>
        </div>
      </dl>
      {top ? null : (
        <Link href={`/cards/${r.slug}`} className="sh-row-link">
          شوف البطاقة <ArrowLeft aria-hidden />
        </Link>
      )}
    </Tag>
  );
}

/**
 * A visitor without a wallet: «وش البطاقات اللي معك؟» with four bank chips and «بنوك ثانية». It opens the wallet's
 * first question in a bottom sheet, and he comes back to the same store page with his best card on top.
 */
function StoreWalletPicker({ onDone }: { onDone: (ids: number[]) => void }) {
  const [open, setOpen] = useState(false);
  const [startBank, setStartBank] = useState<string | null>(null);
  const [ids, setIds] = useState<number[]>([]);
  const { data: all = [] } = useListCards({ limit: 250 }, { query: { queryKey: getListCardsQueryKey({ limit: 250 }) } });
  const cards = useMemo(() => all.filter((c) => !c.slug.endsWith("-business")), [all]);
  const banks = useMemo(() => {
    const by = new Map<string, { slug: string; name: string; count: number }>();
    for (const c of cards) {
      const b = by.get(c.bank.slug) ?? { slug: c.bank.slug, name: bankNameAr(c.bank.slug, c.bank.nameAr), count: 0 };
      b.count++;
      by.set(c.bank.slug, b);
    }
    return [...by.values()].sort((a, b) => b.count - a.count).slice(0, 4);
  }, [cards]);
  const openAt = (bank: string | null) => {
    setStartBank(bank);
    setOpen(true);
  };
  return (
    <KCard labelledBy="sh-picker-t" testId="store-wallet-picker">
      <h2 id="sh-picker-t" className="k-card-title">
        وش البطاقات اللي معك؟
      </h2>
      <p className="k-card-text">اختر بطاقتك، ونقول لك أي وحدة تدفع فيها هنا.</p>
      <div className="k-chips" role="group" aria-label="البنوك">
        {banks.map((b) => (
          <KChip key={b.slug} onClick={() => openAt(b.slug)} testId={`button-store-picker-bank-${b.slug}`}>
            {b.name}
          </KChip>
        ))}
        <KChip onClick={() => openAt(null)} testId="button-store-picker-open">
          بنوك ثانية
        </KChip>
      </div>
      <KSheet
        open={open}
        onOpenChange={setOpen}
        title="وش البطاقات اللي معك؟"
        line="اضغط بنكك واختر بطاقتك. البنوك الرقمية موجودة."
        foot={
          <>
            <HeldLine cards={cards} ids={ids} />
            <KButton
              block
              disabled={ids.length === 0}
              onClick={() => {
                setOpen(false);
                onDone(ids);
              }}
              testId="button-store-picker-done"
            >
              ورني بطاقتي الأفضل هنا
            </KButton>
          </>
        }
      >
        <CardsPicker key={startBank ?? "all"} cards={cards} ids={ids} onToggle={(id) => setIds((now) => (now.includes(id) ? now.filter((x) => x !== id) : [...now, id]))} startBank={startBank} />
      </KSheet>
    </KCard>
  );
}

/** One store (/shops/:slug): his best card here first, then the store's link, then every card for any amount. */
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
  const { reply: hold } = useHoldings(answered ? mineIds : [], effectiveTotal(choice), choice.amounts, choice.pref, false, false, choice.compare === "islamic", choice.cards === "own");
  // 18 Nov 2026 (Architect's update §1): the upgrade line names a card of the result's suggested wallet, with the
  // result's gap, only at 200 riyals a year or more; «تقدير» while any card in the two wallets is not checked.
  const up = walletUpgrade(hold?.suggested);
  // The suggested card may rank low at this one store, so its name comes from the catalogue (loaded only when needed).
  const { data: catalogue = [] } = useListCards({ limit: 250 }, { query: { enabled: up != null || mineIds.length > 0, queryKey: getListCardsQueryKey({ limit: 250 }) } });
  // His cards as catalogue cards, for the offer tiles' «على بطاقتك» (release A2).
  const heldCards = useMemo(() => mineIds.map((id) => catalogue.find((c) => c.id === id)).filter((c): c is NonNullable<typeof c> => c != null), [catalogue, mineIds]);
  const upCard = up ? (catalogue.find((c) => c.id === up.cardIds[0]) ?? null) : null;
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
      <div className="k k-page" dir="rtl">
        <Failed retry={retry} what="المتجر" />
      </div>
    );
  }

  const per100 = amount === 100 && !typed;
  const mineSet = new Set(mineIds);
  const storePts = POINTS_SHOWN ? (reply?.store.points ?? null) : null;
  const pts: PointsLine | null = storePts ? { count: amount * storePts.rate, sar: (amount * storePts.rate) / 100, example: storePts.example } : null;
  // Points the visitor can really earn here (a store with a signed commission); example rates are shown but not counted.
  const realPts = pts && !pts.example ? pts : null;
  const myBest = reply?.mine.find((r) => r.known) ?? reply?.mine[0] ?? null;
  const others = (reply?.mine ?? []).filter((r) => r.cardId !== myBest?.cardId);
  const offers = reply?.offers ?? [];
  const today = riyadhToday();
  const go = () => {
    trackEvent("shop_go", { store: slug ?? "", amount });
    trackEvent("store_click", { store: slug ?? "", amount, mine: mineIds.length > 0, from: cameFrom(`/shops/${slug ?? ""}`) });
  };

  const goButton = reply ? (
    <div className="k-stack">
      <KButton block href={reply.store.url} external rel={reply.store.affiliate ? "noopener sponsored" : "noopener noreferrer"} onClick={go} testId="link-shop-go">
        {realPts ? `روح ${toStoreAr(name)} واكسب النقاط` : `روح ${toStoreAr(name)}`} <ExternalLink aria-hidden />
      </KButton>
      {realPts && !signedIn && ACCOUNTS_OPEN ? (
        <p className="k-text-2">
          <Link href={`/sign-in?redirect_url=${encodeURIComponent(`/shops/${slug ?? ""}`)}`}>سجّل دخولك</Link> قبل ما تروح، عشان تنحسب نقاطك.
        </p>
      ) : null}
      {reply.store.affiliate ? <p className="k-text-2">ريال+ ياخذ عمولة من المتجر لو اشتريت من هذا الرابط، ونعطيك 80% منها نقاط. سعرك ما يتغيّر.</p> : null}
    </div>
  ) : null;

  // Loop 1.1 (Nasser, 18 Nov 2026: «show how much we give them points per purchase»): Riyal+ points on this
  // purchase, the same with any card, in gold. «مثال» until a store signs with us; then they join every row's total.
  const pointsLine = pts ? (
    <p className="k sh-pts-line rp-points" data-testid="store-points-line">
      <span className="sh-pts-coin" aria-hidden />
      <span>
        نقاط ريال+ على هالشراء: <b>{num(Math.round(pts.count))} نقطة</b> = {sar(Math.round(pts.sar * 10) / 10)}، بأي بطاقة{pts.example ? " (مثال، قريباً)" : ""}
      </span>
    </p>
  ) : null;

  return (
    <div className="k k-page k-page--wide" dir="rtl" data-testid="store-page">
      <KPageHeader
        back={{ label: "المتاجر", href: "/shops" }}
        pic={<KPic src={reply?.store.imageUrl} name={name || "م"} />}
        title={name || " "}
        line={reply ? <StoreKind category={reply.store.category} kindAr={reply.store.kindAr} /> : undefined}
        spend={answered && mineIds.length > 0 ? { total: effectiveTotal(choice), href: "/my-wallet", testId: "store-spend-strip" } : null}
      />

      {/* On a computer: his cards, the way to the store and the amount on one side, every card on the other. */}
      <div className="k-cols">
        <div className="k-col k-col--side">
          {mineIds.length === 0 ? (
            <>
              <StoreWalletPicker
                onDone={(ids) => {
                  const next = { ...loadChoice(), ids };
                  saveChoice(next);
                  setChoice(next);
                  trackEvent("store_wallet_cards", { store: slug ?? "", cards: ids.length });
                }}
              />
              {goButton}
              {pointsLine}
            </>
          ) : myBest ? (
            <>
              <section className="k-stack" aria-labelledby="sh-yours-t" data-testid="store-your-best">
                <h2 id="sh-yours-t" className="k-section-title">
                  {mineIds.length > 1 ? "بطاقتك الأفضل هنا" : "بطاقتك هنا"}
                </h2>
                <StoreRow as="div" r={myBest} parts={rowParts(myBest, pts, offers)} mine top amount={amount} today={today} store={slug ?? ""} />
              </section>
              {goButton}
              {pointsLine}
              {up && upCard ? (
                // 18 Nov 2026 (Design sign-off, fix 3): one row under «روح لـ…», the full card stays on the result and home.
                <Link
                  href={`/cards/${upCard.slug}`}
                  className="k k-uprow"
                  onClick={() => trackEvent("upgrade_click", { store: slug ?? "", card: upCard.slug, gain: up.gap })}
                  data-testid="store-upgrade"
                >
                  {up.estimate ? <KLabel>تقدير</KLabel> : null}
                  <span className="k-uprow-text">
                    نقترح تضيف {shortCardName(upCard.nameAr, upCard.bank.slug)}: يرجع لك زيادة <KMoney sar={up.gap} per="year" plus />
                  </span>
                  <ChevronLeft aria-hidden />
                </Link>
              ) : null}
              {others.length > 0 ? (
                <section className="k-stack" aria-labelledby="sh-others-t" data-testid="store-your-others">
                  <h2 id="sh-others-t" className="k-section-title">
                    بطاقاتك الثانية هنا
                  </h2>
                  <ul className="sh-rows">
                    {others.map((r) => (
                      <StoreRow key={r.cardId} r={r} parts={rowParts(r, pts, offers)} mine amount={amount} today={today} store={slug ?? ""} />
                    ))}
                  </ul>
                </section>
              ) : null}
            </>
          ) : null}

          <section className="k-stack" aria-labelledby="sh-amount-q">
            <h2 id="sh-amount-q" className="k-section-title">
              كم بتصرف تقريباً، بالريال؟
            </h2>
            {/* 18 Nov 2026 (Design sign-off, fix 4): four amounts in one row, the unit in the question. */}
            <div className="k-chips k-chips--row" role="radiogroup" aria-labelledby="sh-amount-q">
              {AMOUNTS.map((v) => (
                <KChip
                  key={v}
                  as="radio"
                  chosen={amount === v && !typed}
                  onClick={() => {
                    setTyped("");
                    setAmount(v);
                  }}
                >
                  {num(v)}
                </KChip>
              ))}
            </div>
            <label className="k k-input">
              <span className="k-text-2">أو اكتب المبلغ</span>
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
              <span className="k-text-2">ريال</span>
            </label>
          </section>
        </div>

        <div className="k-col">
          <section className="k-stack" aria-labelledby="sh-list-t">
            <h2 id="sh-list-t" className="k-section-title">
              {mineIds.length > 0 && myBest ? `كل البطاقات في ${name}` : "لكل البطاقات"}
            </h2>
            <p className="k-text-2">
              {per100 ? `من كل 100 ريال تصرفها في ${name}` : `لو صرفت ${sar(amount)} في ${name}`}، مرتبة من اللي يرجع لك أكثر: خصم البنك في المتجر ومكافأة البطاقة{realPts ? " ونقاط ريال+" : ""}.
            </p>
            <ul className="sh-rows" aria-busy={data === null}>
              {reply ? (
                reply.cards.map((r, i) => <StoreRow key={r.cardId} r={r} parts={rowParts(r, pts, offers)} mine={mineSet.has(r.cardId)} top={i === 0 && mineIds.length === 0} amount={amount} today={today} store={slug ?? ""} />)
              ) : (
                <li className="k-text-2">نجيب البطاقات…</li>
              )}
            </ul>
          </section>

          {realPts ? (
            <KCard labelledBy="sh-earn-t">
              <h2 id="sh-earn-t" className="k-card-title">
                عشان تنحسب نقاطك
              </h2>
              <ol className="k-card-text">
                <li>سجّل دخولك في ريال+.</li>
                <li>روح للمتجر من الزر اللي فوق، وكمّل الشراء بنفس الزيارة.</li>
                <li>
                  تظهر النقاط «معلّقة» في <Link href="/points">نقاطي</Link>، وتصير «مؤكدة» لما يعتمد المتجر طلبك بعد مدة الإرجاع.
                </li>
              </ol>
            </KCard>
          ) : null}

          {reply && reply.offers.length > 0 ? (
            <section className="k-stack" aria-labelledby="sh-offers-t">
              <h2 id="sh-offers-t" className="k-section-title">
                العروض في {name}
              </h2>
              {/* 18 Nov 2026 (release A2): the same one-link tile as /offers. */}
              <ul className="ot-tiles" data-testid="list-store-offers">
                {reply.offers.map((o) => (
                  <OfferTile key={o.id} offer={o} today={today} held={heldCards} where="store_page" />
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      </div>
    </div>
  );
}
