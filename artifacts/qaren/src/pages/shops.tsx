import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "wouter";
import { useAuth } from "@/lib/auth";
import { ACCOUNTS_OPEN } from "@/lib/features";
import { ChevronLeft, ExternalLink, Search } from "lucide-react";
import { getListCardsQueryKey, useListCards } from "@workspace/api-client-react";
import { PageBand } from "@/components/rp/shell";
import { OfferTile, riyadhToday } from "@/components/rp/offer-tile";
import { bankNameAr, shortCardName } from "@/lib/offer-words";
import { KButton, KCard, KCardPicture, KCardRow, KChip, KLabel, KMoney, KPageHeader, KPic, KSheet } from "@/components/kit";
import { StoreTileLink, storeTotal, type StoreGroup, type StorePoints, type StoreTileData } from "@/components/rp/store-tile";
import { cameFrom, trackEvent } from "@/lib/analytics";
import { effectiveTotal, foldName, loadAsked, loadChoice, saveChoice, walletUpgrade, type BankOffer } from "@/lib/my-wallet";
import { useHoldings } from "@/components/rp/wallet-phone";
import { categoryIcon } from "@/components/rp/category-icon";
import { CardsPicker, HeldLine } from "@/components/rp/wallet-quick";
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

/** «المتاجر» (/shops), under «العروض»: online stores by shelf; each tile says the most that comes back there per 100 riyals. */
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

/** «نقاط ريال+» on this purchase, the same with any card: points per riyal × amount; 100 points = 1 riyal. */
interface PointsLine {
  count: number;
  sar: number;
  example: boolean;
}

/** The money line of a card at this store: what comes back on the amount, green. */
function backLine(r: CardRow, pts: PointsLine | null, per100: boolean, amount: number) {
  return (
    <>
      ترجع لك <KMoney sar={r.totalSar + (pts?.sar ?? 0)} per={per100 ? "per100" : undefined} />
      {per100 ? "" : ` لو صرفت ${sar(amount)}`}
      {!r.known ? " + النقاط" : ""}
    </>
  );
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

/** One card in the store's ranking: a compact card row; «معك» on his own cards (Design, 18 Nov 2026). */
function RankRow({ r, mine, pts, per100, amount }: { r: CardRow; mine: boolean; pts: PointsLine | null; per100: boolean; amount: number }) {
  return (
    <KCardRow
      size="compact"
      art={storeCardArt(r)}
      name={shortCardName(r.nameAr)}
      bank={bankNameAr(r.bankSlug, r.bankNameAr)}
      role={mine ? { label: "معك" } : null}
      money={
        <>
          {backLine(r, pts, per100, amount)}
          {r.offer ? <span className="k-cardrow-use">فيها عرض البنك: {r.offer.titleAr}</span> : null}
        </>
      }
      action={
        <KButton variant="link" href={`/cards/${r.slug}`}>
          البطاقة
        </KButton>
      }
      testId={`store-rank-${r.slug}`}
    />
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
  const { reply: hold } = useHoldings(answered ? mineIds : [], effectiveTotal(choice), choice.amounts, choice.pref, false);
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
  const storePts = reply?.store.points ?? null;
  const pts: PointsLine | null = storePts ? { count: amount * storePts.rate, sar: (amount * storePts.rate) / 100, example: storePts.example } : null;
  const myBest = reply?.mine.find((r) => r.known) ?? reply?.mine[0] ?? null;
  // The bank's offer on his best card here, as the whole offer (its card line, last day and conditions).
  const bestOffer: BankOffer | null = (myBest?.offer && reply?.offers.find((o) => o.id === myBest.offer!.id)) || null;
  const others = (reply?.mine ?? []).filter((r) => r.cardId !== myBest?.cardId);
  const go = () => {
    trackEvent("shop_go", { store: slug ?? "", amount });
    trackEvent("store_click", { store: slug ?? "", amount, mine: mineIds.length > 0, from: cameFrom(`/shops/${slug ?? ""}`) });
  };

  const goButton = reply ? (
    <div className="k-stack">
      <KButton block href={reply.store.url} external rel={reply.store.affiliate ? "noopener sponsored" : "noopener noreferrer"} onClick={go} testId="link-shop-go">
        {pts ? `روح لـ${name} واكسب النقاط` : `روح لـ${name}`} <ExternalLink aria-hidden />
      </KButton>
      {pts && !signedIn && ACCOUNTS_OPEN ? (
        <p className="k-text-2">
          <Link href={`/sign-in?redirect_url=${encodeURIComponent(`/shops/${slug ?? ""}`)}`}>سجّل دخولك</Link> قبل ما تروح، عشان تنحسب نقاطك.
        </p>
      ) : null}
      {reply.store.affiliate ? <p className="k-text-2">ريال+ ياخذ عمولة من المتجر لو اشتريت من هذا الرابط، ونعطيك نصها نقاط. سعرك ما يتغيّر.</p> : null}
    </div>
  ) : null;

  return (
    <div className="k k-page" dir="rtl" data-testid="store-page">
      <KPageHeader
        back={{ label: "المتاجر", href: "/shops" }}
        pic={<KPic src={reply?.store.imageUrl} name={name || "م"} />}
        title={name || " "}
        line={reply ? <StoreKind category={reply.store.category} kindAr={reply.store.kindAr} /> : undefined}
        spend={answered && mineIds.length > 0 ? { total: effectiveTotal(choice), href: "/my-wallet", testId: "store-spend-strip" } : null}
      />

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
        </>
      ) : myBest ? (
        <>
          <section className="k-stack" aria-labelledby="sh-yours-t" data-testid="store-your-best">
            <h2 id="sh-yours-t" className="k-section-title">
              {mineIds.length > 1 ? "بطاقتك الأفضل هنا" : "بطاقتك هنا"}
            </h2>
            <KCardRow
              as="div"
              size="standard"
              framed
              art={storeCardArt(myBest)}
              name={shortCardName(myBest.nameAr)}
              bank={bankNameAr(myBest.bankSlug, myBest.bankNameAr)}
              money={
                <>
                  {backLine(myBest, pts, per100, amount)}
                  {mineIds.length > 1 && myBest.known ? "، الأعلى بين بطاقاتك" : ""}
                </>
              }
            />
            {bestOffer ? (
              <ul className="ot-tiles">
                <OfferTile offer={bestOffer} today={riyadhToday()} held={heldCards.filter((c) => c.id === myBest.cardId)} where="store_best" />
              </ul>
            ) : null}
          </section>
          {goButton}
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
                نقترح تضيف {shortCardName(upCard.nameAr)}: يرجع لك زيادة <KMoney sar={up.gap} per="year" plus />
              </span>
              <ChevronLeft aria-hidden />
            </Link>
          ) : null}
          {others.length > 0 ? (
            <section className="k-stack" aria-labelledby="sh-others-t" data-testid="store-your-others">
              <h2 id="sh-others-t" className="k-section-title">
                بطاقاتك الثانية هنا
              </h2>
              <ul className="k-cardrows">
                {others.map((r) => (
                  <KCardRow key={r.cardId} size="compact" art={storeCardArt(r)} name={shortCardName(r.nameAr)} bank={bankNameAr(r.bankSlug, r.bankNameAr)} money={backLine(r, pts, per100, amount)} />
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

      <section className="k-stack" aria-labelledby="sh-list-t">
        <h2 id="sh-list-t" className="k-section-title">
          {mineIds.length > 0 && myBest ? `كل البطاقات في ${name}` : "لكل البطاقات"}
        </h2>
        <p className="k-text-2">
          {per100 ? `من كل 100 ريال تصرفها في ${name}` : `لو صرفت ${sar(amount)} في ${name}`}، مرتبة من الأعلى. الرقم عرض البنك في المتجر ومكافأة البطاقة{pts ? " ونقاط ريال+" : ""}.
        </p>
        <ul className="k-cardrows" aria-busy={data === null}>
          {reply ? reply.cards.map((r) => <RankRow key={r.cardId} r={r} mine={mineSet.has(r.cardId)} pts={pts} per100={per100} amount={amount} />) : <li className="k-text-2">نجيب البطاقات…</li>}
        </ul>
      </section>

      {pts ? (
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
            عروض البنوك في {name}
          </h2>
          {/* 18 Nov 2026 (release A2): the same one-link tile as /offers. */}
          <ul className="ot-tiles" data-testid="list-store-offers">
            {reply.offers.map((o) => (
              <OfferTile key={o.id} offer={o} today={riyadhToday()} held={heldCards} where="store_page" />
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
