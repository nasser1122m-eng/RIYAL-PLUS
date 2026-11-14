import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link } from "wouter";
import { Camera, Check, Clock, ImageUp, MapPin, Pencil, Plus, ReceiptText, TrendingUp, Wallet as WalletIcon, Zap } from "lucide-react";
import { OffersTabs } from "@/components/rp/offers-tabs";
import { useMyBank } from "@/hooks/use-my-bank";
import {
  CITIES, DISTRICTS, TYPES, TYPE_OF, billsWord, cb, daysWord, getAccount, guessType, messageOf, setAccount, shopsWord, timeLeft, votesWord,
  type CardAnswer, type ClaimResult, type Shop, type ShopType, type Wallet, type Wanted,
} from "@/lib/cashback-api";
import { readReceiptPhoto } from "@/lib/receipt-qr";
import { formatDate, formatPercent, formatSAR } from "@/lib/format";
import { trackEvent } from "@/lib/analytics";
import { usePageMeta } from "@/lib/page-meta";
import "@/components/rp/lists.css";
import "@/components/rp/offers-v2.css";
import "@/components/rp/cashback.css";

const PLACE_KEY = "rp-cashback-place";
const SHOP_KEY = "rp-cashback-shop-key";
function stored<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
function store(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // private mode: the page still works, nothing is remembered
  }
}

/** A bill the page is showing the answer for. */
interface Answer {
  seller: string;
  total: number;
  issuedAt: string | null;
  type: ShopType;
  vatNumber: string | null;
  /** null when the bill was typed: there is no code to earn cashback with. */
  claim: ClaimResult | null;
  /** The invoice was read but the claim was turned down (too old, already used, a limit); the reason is in the note above. */
  refused?: boolean;
  cards: CardAnswer | null;
}

const Pct = ({ n }: { n: number }) => <bdi dir="ltr">{formatPercent(n)}</bdi>;

export default function CashbackPage() {
  usePageMeta({
    title: "كاش باك من محلات حيّك — فعّل، ادفع، صوّر الفاتورة",
    description: "دوّر على محلات حيّك اللي ترجّع لك من فاتورتك، فعّل الكاش باك قبل ما تروح، وصوّر باركود الفاتورة. كل ما زرت المحل أكثر، كاش باكك أعلى.",
  });
  const { answer: myBank } = useMyBank();
  const myCardId = myBank && myBank.none !== true ? myBank.cardId ?? null : null;

  /* ---- place: remembered on the device ---- */
  const [city, setCity] = useState<string>(() => stored(PLACE_KEY, { city: "الرياض", district: "" }).city);
  const [district, setDistrict] = useState<string>(() => stored(PLACE_KEY, { city: "الرياض", district: "" }).district);
  useEffect(() => store(PLACE_KEY, { city, district }), [city, district]);

  /* ---- the device account: opened the first time it is needed, after the visitor agrees ---- */
  const [account, setAcc] = useState<string | null>(() => getAccount());
  const [consent, setConsent] = useState<{ answer: (ok: boolean) => void } | null>(null);
  /** The table code this page was opened with: the visitor is inside that shop. */
  const tableCode = useRef<string | null>(typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("t"));
  const ensureAccount = useCallback(async (): Promise<string | null> => {
    const have = getAccount();
    if (have) return have;
    const ok = await new Promise<boolean>((answer) => setConsent({ answer }));
    setConsent(null);
    if (!ok) return null;
    const { token } = await cb<{ token: string }>("session", { body: { consent: true }, account: null });
    setAccount(token);
    setAcc(token);
    trackEvent("cashback_account_opened");
    // The code was scanned before there was an account to record it on. It goes on first, so that activating
    // from inside the shop is never read as «ريال+ sent this customer».
    if (tableCode.current) await cb("table", { body: { code: tableCode.current } }).catch(() => undefined);
    return token;
  }, []);

  /* ---- directory, wallet, most wanted ---- */
  const [shops, setShops] = useState<Shop[] | null>(null);
  const [demo, setDemo] = useState(false);
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [wanted, setWanted] = useState<Wanted[]>([]);
  const [type, setType] = useState<ShopType | null>(null);
  const [q, setQ] = useState("");

  const refresh = useCallback(async () => {
    try {
      const dir = await cb<{ shops: Shop[]; demo: boolean }>("shops");
      setShops(dir.shops);
      setDemo(dir.demo);
    } catch {
      setShops((s) => s ?? []);
    }
    if (getAccount()) {
      try {
        setWallet(await cb<Wallet>("me"));
      } catch {
        setWallet(null);
      }
    } else setWallet(null);
    setAcc(getAccount());
  }, []);
  useEffect(() => void refresh(), [refresh]);

  const loadWanted = useCallback(() => {
    cb<{ wanted: Wanted[] }>(`wanted?city=${encodeURIComponent(city)}`).then((r) => setWanted(r.wanted)).catch(() => setWanted([]));
  }, [city]);
  useEffect(loadWanted, [loadWanted]);

  /* ---- the table code: the visitor is inside a shop ---- */
  const [tableShop, setTableShop] = useState<Shop | null>(null);
  const [tableNote, setTableNote] = useState<string | null>(null);
  useEffect(() => {
    const code = tableCode.current;
    if (!code) return;
    cb<{ shop: Shop }>("table", { body: { code } })
      .then((r) => {
        setTableShop(r.shop);
        trackEvent("cashback_table_opened", { demo: r.shop.demo ? "yes" : "no" });
      })
      .catch((e) => setTableNote(messageOf(e)));
  }, []);

  const inCity = useMemo(() => (shops ?? []).filter((s) => s.city === city), [shops, city]);
  const districtsHere = useMemo(() => [...new Set([...inCity.map((s) => s.district).filter((d): d is string => !!d), ...(DISTRICTS[city] ?? [])])], [inCity, city]);
  const typesHere = useMemo(() => new Set(inCity.map((x) => x.type)), [inCity]);
  const rateOf = (s: Shop) => s.mine?.percent ?? s.basePercent;
  const found = useMemo(() => {
    const needle = q.trim();
    return inCity
      .filter((s) => (!type || s.type === type) && (!district || s.district === district) && (!needle || s.nameAr.includes(needle)))
      .sort((a, b) => Number(!!b.mine?.activeUntil) - Number(!!a.mine?.activeUntil) || rateOf(b) - rateOf(a) || b.maxPercent - a.maxPercent);
  }, [inCity, type, district, q]);
  const [shown, setShown] = useState(6);
  useEffect(() => setShown(6), [city, district, type, q]);

  /* ---- «فعّل الكاش باك» ---- */
  const [working, setWorking] = useState<number | null>(null);
  const [shopNote, setShopNote] = useState<{ id: number; text: string } | null>(null);
  const activate = async (shop: Shop) => {
    setShopNote(null);
    try {
      if (!(await ensureAccount())) return;
      setWorking(shop.id);
      await cb("activate", { body: { shopId: shop.id } });
      trackEvent("cashback_activated", { type: shop.type, demo: shop.demo ? "yes" : "no" });
      await refresh();
    } catch (e) {
      setShopNote({ id: shop.id, text: messageOf(e) });
    } finally {
      setWorking(null);
    }
  };

  /* ---- the bill ---- */
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [manual, setManual] = useState(false);
  const [practice, setPractice] = useState<Shop | null>(null);
  const billRef = useRef<HTMLElement>(null);
  const answerRef = useRef<HTMLDivElement>(null);
  const toBill = () => requestAnimationFrame(() => billRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  const toAnswer = () => requestAnimationFrame(() => answerRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }));

  const cardsFor = useCallback(
    (total: number, t: ShopType) => cb<CardAnswer>("receipt", { body: { amount: total, type: t, ...(myCardId ? { cardIds: [myCardId] } : {}) }, account: null }).catch(() => null),
    [myCardId],
  );

  const onPhoto = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setNote(null);
    setAnswer(null);
    setPractice(null);
    try {
      const read = await readReceiptPhoto(file).catch(() => ({ ok: false as const, reason: "no_code" as const }));
      if (!read.ok) {
        setNote(
          read.reason === "not_invoice"
            ? "لقينا باركود، بس مو باركود فاتورة ضريبية. صوّر المربع اللي في آخر الفاتورة."
            : read.reason === "no_reader"
              ? "متصفحك ما قدر يقرأ الباركود. جرّب من متصفح ثاني."
              : "ما لقينا الباركود في الصورة. قرّب على المربع الأسود في آخر الفاتورة وصوّره لحاله.",
        );
        trackEvent("cashback_scan_failed", { reason: read.reason });
        return;
      }
      const f = read.fields;
      let claim: ClaimResult = { kind: "not_partner", sellerName: f.sellerName, vatNumber: f.vatNumber ?? "", total: f.total };
      // While only example shops are listed no real invoice can be a partner's, so no account is asked for.
      let refused = false;
      if (!demo && (await ensureAccount())) {
        try {
          claim = await cb<ClaimResult>("claims", { body: { qr: read.raw } });
        } catch (e) {
          setNote(messageOf(e));
          refused = true;
        }
      }
      const t = claim.kind === "claimed" ? claim.shop.type : guessType(f.sellerName);
      setAnswer({ seller: claim.kind === "claimed" ? claim.shop.nameAr : f.sellerName, total: f.total, issuedAt: f.issuedAt, type: t, vatNumber: f.vatNumber, claim, refused, cards: await cardsFor(f.total, t) });
      trackEvent("cashback_bill", { result: refused ? "refused" : claim.kind, source: "photo" });
      if (claim.kind === "claimed") await refresh();
      toAnswer();
    } finally {
      setBusy(false);
    }
  };

  const [mName, setMName] = useState("");
  const [mAmount, setMAmount] = useState("");
  const [mType, setMType] = useState<ShopType>("dining");
  const amountOf = (text: string) => Number(text.replace(/[^\d.]/g, ""));
  const submitManual = async (e: FormEvent) => {
    e.preventDefault();
    const total = amountOf(mAmount);
    if (!mName.trim() || !(total > 0)) {
      setNote("اكتب اسم المحل ومبلغ الفاتورة.");
      return;
    }
    setBusy(true);
    setNote(null);
    setAnswer({ seller: mName.trim(), total, issuedAt: null, type: mType, vatNumber: null, claim: null, cards: await cardsFor(total, mType) });
    setManual(false);
    setBusy(false);
    trackEvent("cashback_bill", { result: "cards_only", source: "typed" });
    toAnswer();
  };

  /** A practice bill at an example shop: the same rules, marked as practice. */
  const [pAmount, setPAmount] = useState("");
  const submitPractice = async (e: FormEvent) => {
    e.preventDefault();
    if (!practice) return;
    const total = amountOf(pAmount);
    if (!(total > 0)) {
      setNote("اكتب مبلغ الفاتورة.");
      return;
    }
    setNote(null);
    try {
      if (!(await ensureAccount())) return;
      setBusy(true);
      const claim = await cb<ClaimResult>("claims", { body: { shopId: practice.id, amount: total } });
      setAnswer({ seller: practice.nameAr, total, issuedAt: null, type: practice.type, vatNumber: null, claim, cards: await cardsFor(total, practice.type) });
      setPractice(null);
      setPAmount("");
      trackEvent("cashback_bill", { result: claim.kind, source: "practice" });
      await refresh();
      toAnswer();
    } catch (err) {
      setNote(messageOf(err));
    } finally {
      setBusy(false);
    }
  };

  const billAt = (shop: Shop) => {
    setNote(null);
    setAnswer(null);
    setManual(false);
    setPractice(shop.demo ? shop : null);
    toBill();
  };
  const retype = async (t: ShopType) => {
    if (!answer) return;
    setAnswer({ ...answer, type: t, cards: await cardsFor(answer.total, t) });
  };

  /* ---- nominate ---- */
  const [nomName, setNomName] = useState("");
  const [nomType, setNomType] = useState<ShopType>("dining");
  const [nomNote, setNomNote] = useState<string | null>(null);
  const nominate = useCallback(
    async (shopName: string, t: ShopType | null, extra?: { vatNumber?: string | null; district?: string | null }) => {
      try {
        const r = await cb<{ votes: number; counted: boolean }>("nominations", {
          account: null,
          body: { shopName, city, ...(t ? { type: t } : {}), ...((extra?.district ?? district) ? { district: extra?.district ?? district } : {}), ...(extra?.vatNumber ? { vatNumber: extra.vatNumber } : {}) },
        });
        trackEvent("cashback_shop_nominated", { city, type: t ?? "unknown" });
        loadWanted();
        return r.counted ? `سجّلنا طلبك لـ«${shopName}». صار عليه ${votesWord(r.votes)} في ${city}.` : `طلبك لـ«${shopName}» مسجّل من قبل.`;
      } catch (e) {
        return messageOf(e);
      }
    },
    [city, district, loadWanted],
  );
  const submitNomination = async (e: FormEvent) => {
    e.preventDefault();
    if (nomName.trim().length < 2) return;
    setNomNote(await nominate(nomName.trim(), nomType));
    setNomName("");
  };
  const [billNomNote, setBillNomNote] = useState<string | null>(null);
  useEffect(() => setBillNomNote(null), [answer]);
  const maxVotes = Math.max(1, ...wanted.map((w) => w.votes));

  /* ---- shop owners ---- */
  const [ownerOpen, setOwnerOpen] = useState(false);
  const [myShopKey, setMyShopKey] = useState<string | null>(() => stored<string | null>(SHOP_KEY, null));
  const [owner, setOwner] = useState({ nameAr: "", type: "cafes" as ShopType, vatNumber: "", basePercent: "5", maxPercent: "10", maxCashback: "", contactName: "", phone: "" });
  const [ownerNote, setOwnerNote] = useState<string | null>(null);
  const submitOwner = async (e: FormEvent) => {
    e.preventDefault();
    setOwnerNote(null);
    try {
      const r = await cb<{ shopKey: string }>("merchants", {
        account: null,
        body: {
          nameAr: owner.nameAr, type: owner.type, city, ...(district ? { district } : {}), vatNumber: owner.vatNumber.replace(/\D/g, ""),
          basePercent: Number(owner.basePercent), maxPercent: Number(owner.maxPercent), maxCashback: owner.maxCashback ? Number(owner.maxCashback) : null,
          contactName: owner.contactName, phone: owner.phone,
        },
      });
      store(SHOP_KEY, r.shopKey);
      setMyShopKey(r.shopKey);
      trackEvent("cashback_merchant_signup", { city, type: owner.type });
    } catch (err) {
      setOwnerNote(messageOf(err));
    }
  };

  /* ---- moving the account to another device ---- */
  const [restore, setRestore] = useState("");
  const [restoreNote, setRestoreNote] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const useCode = async (e: FormEvent) => {
    e.preventDefault();
    const code = restore.trim();
    try {
      await cb<Wallet>("me", { account: code });
      setAccount(code);
      setRestore("");
      setRestoreNote(null);
      await refresh();
    } catch {
      setRestoreNote("الرمز غير صحيح.");
    }
  };

  const top = answer?.cards?.best[0] ?? null;
  const mineCard = answer?.cards?.mine ?? null;
  const claimed = answer?.claim?.kind === "claimed" ? answer.claim : null;
  /** What comes after this bill: the next one already higher, or how many more until it is. */
  const nextUp = (() => {
    const m = claimed?.shop.mine;
    if (!claimed || !m || claimed.shop.maxPercent <= claimed.shop.basePercent) return "";
    if (m.level > claimed.claim.level) return ` فاتورتك الجاية كاش باكها ${formatPercent(m.percent)} (${m.levelNameAr}).`;
    if (m.toNext != null && m.nextPercent != null) return ` بعد ${billsWord(m.toNext)} يصير كاش باكك ${formatPercent(m.nextPercent)} (${m.nextLevelNameAr}).`;
    return " وصلت أعلى كاش باك عند هذا المحل.";
  })();
  const earned = wallet ? Math.round((wallet.totals.pendingSar + wallet.totals.confirmedSar) * 100) / 100 : 0;
  const soon = (iso: string | null) => (iso ? Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000) : null);

  const hintFor = (s: Shop): string | null => {
    if (s.maxPercent <= s.basePercent) return null;
    if (s.mine) return s.mine.toNext != null && s.mine.nextPercent != null ? `بعد ${billsWord(s.mine.toNext)} يصير كاش باكك ${formatPercent(s.mine.nextPercent)}` : "وصلت أعلى كاش باك عند هذا المحل";
    const next = s.levels[1];
    return next ? `بعد ${billsWord(next.from - 1)} يصير كاش باكك ${formatPercent(next.percent)}` : null;
  };

  const ticket = (s: Shop) => {
    const T = TYPE_OF[s.type];
    const active = timeLeft(s.mine?.activeUntil);
    const hint = hintFor(s);
    const falls = s.mine && s.mine.level > 1 ? soon(s.mine.dropsAt) : null;
    return (
      <li key={s.id} className={`tk tk--shop${active ? " is-mine" : ""}`} data-testid={`shop-${s.id}`}>
        <div className="tk-b">
          <div className="tk-top">
            <span className={`tk-mark is-tone cb-tone-${T.tone}`} aria-hidden><T.icon size={21} /></span>
            <h3 className="tk-name">{s.nameAr}<span>{T.label}</span></h3>
          </div>
          {hint && <p className="tk-line"><TrendingUp size={15} aria-hidden /> {hint}</p>}
          <div className="tk-tags">
            {s.mine && s.mine.bills > 0 && <span className="tk-tag tk-tag--ok">{s.mine.levelNameAr}، {billsWord(s.mine.bills)}</span>}
            {falls != null && falls <= 14 && <span className="tk-tag tk-tag--soon"><Clock size={14} aria-hidden />ينزل مستواك بعد {daysWord(Math.max(1, falls))}</span>}
            <span className="tk-tag"><MapPin size={14} aria-hidden />{s.district ? `${s.district}، ` : ""}{s.city}</span>
            {s.maxCashback != null && <span className="tk-tag">حد أعلى {formatSAR(s.maxCashback)}</span>}
          </div>
        </div>
        <div className="tk-s">
          <b><Pct n={rateOf(s)} /></b>
          <span>{s.mine && s.mine.bills > 0 ? "كاش باكك" : "كاش باك"}</span>
          {s.maxPercent > rateOf(s) && <small>يوصل <Pct n={s.maxPercent} /></small>}
        </div>
        <div className="tk-acts">
          {active ? (
            <span className="tk-on" data-testid={`active-${s.id}`}><Check size={17} aria-hidden />مفعّل، {active}</span>
          ) : (
            <button type="button" className="tk-act tk-act--main" disabled={working === s.id} onClick={() => void activate(s)} data-testid={`activate-${s.id}`}>
              <Zap size={17} aria-hidden />{working === s.id ? "نفعّل…" : "فعّل الكاش باك"}
            </button>
          )}
          <button type="button" className="tk-act" onClick={() => billAt(s)} data-testid={`bill-${s.id}`}><ReceiptText size={17} aria-hidden />{s.demo ? "فاتورة تجريبية" : "معي فاتورة"}</button>
        </div>
        {shopNote?.id === s.id && <p className="tk-note" role="alert">{shopNote.text}</p>}
      </li>
    );
  };

  return (
    <div className="rp-lists rp-offers-v2 rp-cashback">
      {/* ---------------- hero: where do you want cashback? ---------------- */}
      <section className="ov-hero" aria-labelledby="cb-title">
        <div className="rp-container ov-hero-in">
          <OffersTabs current="cashback" />
          <h1 id="cb-title">كاش باك من محلات حيّك</h1>
          <p className="ov-hero-sub">فعّل الكاش باك قبل ما تروح، ادفع، وصوّر الفاتورة. وكل ما زرت المحل أكثر، كاش باكك أعلى.</p>

          <div className="cb-search" role="search" aria-label="دوّر على محلات الكاش باك">
            <label><MapPin size={18} aria-hidden /><span>المدينة</span>
              <select value={city} onChange={(e) => { setCity(e.target.value); setDistrict(""); }} data-testid="select-cashback-city">{CITIES.map((c) => <option key={c}>{c}</option>)}</select>
            </label>
            <label><span>الحي</span>
              <input list="cb-districts" value={district} onChange={(e) => setDistrict(e.target.value)} placeholder="كل الأحياء" data-testid="input-cashback-district" />
              <datalist id="cb-districts">{districtsHere.map((d) => <option key={d} value={d} />)}</datalist>
            </label>
            <label className="cb-search-q"><span>اسم المحل</span>
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="أي محل" />
            </label>
          </div>

          <nav className="ov-chips" aria-label="نوع المحل">
            <button type="button" className="ov-chip" aria-current={type ? undefined : "page"} onClick={() => setType(null)}>الكل</button>
            {TYPES.filter((t) => t.key !== "other" && (typesHere.size === 0 || typesHere.has(t.key))).map((t) => (
              <button key={t.key} type="button" className="ov-chip" aria-current={type === t.key ? "page" : undefined} onClick={() => setType(type === t.key ? null : t.key)} data-testid={`chip-cashback-${t.key}`}>
                <t.icon size={17} aria-hidden strokeWidth={2.25} />{t.label}
              </button>
            ))}
          </nav>
        </div>
      </section>

      <div className="rp-container ov-body">
        {/* ---------------- inside a shop: the table code ---------------- */}
        {tableNote && <p className="cb-note cb-note--warn" role="alert">{tableNote}</p>}
        {tableShop && (
          <section className="cb-table" aria-label="أنت داخل المحل" data-testid="panel-cashback-table">
            <span>أنت في</span>
            <h2>{tableShop.nameAr}</h2>
            <p>كاش باكك هنا <b><Pct n={tableShop.mine?.percent ?? tableShop.basePercent} /></b>{tableShop.mine && tableShop.mine.bills > 0 ? `، مستواك ${tableShop.mine.levelNameAr}` : ""}. ادفع، وبعدها صوّر باركود الفاتورة من تحت.</p>
          </section>
        )}

        {/* ---------------- the bill ---------------- */}
        <section className="cb-bill" aria-labelledby="cb-bill-h" ref={billRef}>
          <div className="cb-bill-t">
            <span className="cb-bill-ico" aria-hidden><ReceiptText size={26} /></span>
            <div>
              <h2 id="cb-bill-h">دفعت؟ صوّر الفاتورة</h2>
              <p>صوّر الباركود اللي في آخر الفاتورة خلال 3 أيام. الصورة ما تطلع من جوالك، نقرأ منها المحل والمبلغ والوقت بس.</p>
            </div>
          </div>
          <div className="cb-bill-a">
            <label className="cb-btn cb-btn--dark" data-testid="button-cashback-camera">
              <Camera size={20} aria-hidden />صوّر الفاتورة
              <input type="file" accept="image/*" capture="environment" hidden onChange={(e) => { void onPhoto(e.target.files?.[0]); e.target.value = ""; }} />
            </label>
            <label className="cb-btn cb-btn--line" data-testid="button-cashback-upload">
              <ImageUp size={19} aria-hidden />ارفع صورة
              <input type="file" accept="image/*" hidden onChange={(e) => { void onPhoto(e.target.files?.[0]); e.target.value = ""; }} />
            </label>
            <button type="button" className="cb-btn cb-btn--line" onClick={() => { setManual((m) => !m); setPractice(null); }} aria-expanded={manual} data-testid="button-cashback-manual"><Pencil size={18} aria-hidden />بدون باركود</button>
          </div>

          {busy && <p className="cb-note" role="status">نقرأ الفاتورة…</p>}
          {note && <p className="cb-note cb-note--warn" role="alert">{note}</p>}

          {practice && (
            <form className="cb-form cb-manual" onSubmit={submitPractice} data-testid="form-cashback-practice">
              <p className="cb-form-h"><b>فاتورة تجريبية من «{practice.nameAr}»</b>المحل مثال تجريبي، فالفاتورة تجربة للنظام وما لها قيمة حقيقية.</p>
              <label>مبلغ الفاتورة (ر.س)<input value={pAmount} onChange={(e) => setPAmount(e.target.value)} inputMode="decimal" placeholder="42" autoFocus /></label>
              <button type="submit" className="cb-btn cb-btn--dark" disabled={busy}>سجّل الفاتورة</button>
            </form>
          )}

          {manual && (
            <form className="cb-form cb-manual" onSubmit={submitManual} data-testid="form-cashback-manual">
              <p className="cb-form-h"><b>بدون باركود</b>نحسب لك مكافأة بطاقتك على الفاتورة. كاش باك المحل يحتاج صورة الباركود.</p>
              <label>اسم المحل<input value={mName} onChange={(e) => setMName(e.target.value)} placeholder="مثال: مطعم البيت" maxLength={120} /></label>
              <label>مبلغ الفاتورة (ر.س)<input value={mAmount} onChange={(e) => setMAmount(e.target.value)} inputMode="decimal" placeholder="185" /></label>
              <label>نوع المحل
                <select value={mType} onChange={(e) => setMType(e.target.value as ShopType)}>{TYPES.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}</select>
              </label>
              <button type="submit" className="cb-btn cb-btn--dark" disabled={busy}>احسب</button>
            </form>
          )}

          {answer && (
            <div className="cb-ans" ref={answerRef} data-testid="panel-cashback-result">
              <header className="cb-ans-h">
                <span className={`tk-mark is-tone cb-tone-${TYPE_OF[answer.type].tone}`} aria-hidden>{(() => { const I = TYPE_OF[answer.type].icon; return <I size={21} />; })()}</span>
                <div>
                  <b>{answer.seller}</b>
                  <span>{answer.issuedAt ? `${formatDate(answer.issuedAt)}، ` : ""}{formatSAR(answer.total)}</span>
                </div>
                {!claimed && (
                  <select aria-label="نوع المحل" value={answer.type} onChange={(e) => void retype(e.target.value as ShopType)}>
                    {TYPES.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
                  </select>
                )}
              </header>

              <div className="cb-ans-two">
                <div className={`cb-ans-box${claimed ? " is-win" : ""}`} data-testid="box-cashback-shop">
                  <span>كاش باك المحل{claimed?.claim.demo ? " (تجريبي)" : ""}</span>
                  {claimed ? (
                    <>
                      <b>{formatSAR(claimed.claim.cashbackSar)}</b>
                      <small><Pct n={claimed.claim.cashbackPercent} /> من الفاتورة، مستوى {claimed.claim.levelNameAr}</small>
                    </>
                  ) : answer.refused ? (
                    <>
                      <b className="is-none">ما انحسب</b>
                      <small>السبب مكتوب فوق.</small>
                    </>
                  ) : answer.claim ? (
                    <>
                      <b className="is-none">مو شريك بعد</b>
                      {billNomNote ? <small role="status">{billNomNote}</small> : (
                        <button type="button" className="cb-link" onClick={async () => setBillNomNote(await nominate(answer.seller, answer.type, { vatNumber: answer.vatNumber }))} data-testid="button-cashback-nominate-bill">أبغى كاش باك من هذا المحل</button>
                      )}
                    </>
                  ) : (
                    <>
                      <b className="is-none">يحتاج باركود الفاتورة</b>
                      <small>صوّر الباركود عشان نتحقق من الفاتورة.</small>
                    </>
                  )}
                </div>
                <div className="cb-ans-box" data-testid="box-cashback-card">
                  <span>{mineCard ? "مكافأة بطاقتك" : "أعلى بطاقة مكافأة على هذي الفاتورة"}</span>
                  {mineCard ? (
                    <>
                      <b>{formatSAR(mineCard.rewardSar)}</b>
                      <small>{mineCard.nameAr}{top && top.rewardSar != null && mineCard.rewardSar != null && top.rewardSar > mineCard.rewardSar ? `. الأعلى «${top.nameAr}» ترجّع ${formatSAR(top.rewardSar)}` : ". وهي الأعلى"}</small>
                    </>
                  ) : top ? (
                    <>
                      <b>{formatSAR(top.rewardSar)}</b>
                      <small><Link href={`/cards/${top.slug}`}>{top.nameAr}</Link>{top.ratePercent != null && <>، <Pct n={top.ratePercent} /> على {TYPE_OF[answer.type].label}</>}</small>
                    </>
                  ) : (
                    <b className="is-none">ما عندنا معدل معلن</b>
                  )}
                </div>
              </div>

              {claimed && (
                <div className="cb-ans-level" data-testid="text-cashback-level">
                  <p>
                    {claimed.again ? "هذي الفاتورة مرفوعة من قبل، وهذا كاش باكها. " : ""}
                    هذي فاتورتك رقم {claimed.claim.visit} عند المحل خلال 90 يوم.
                    {nextUp}
                  </p>
                  <ol className="cb-steps" aria-label="مستويات الكاش باك عند المحل">
                    {claimed.shop.levels.map((l) => (
                      <li key={l.level} className={l.level === claimed.claim.level ? "is-now" : l.level < claimed.claim.level ? "is-done" : undefined}>
                        <b><Pct n={l.percent} /></b><span>{l.nameAr}</span><small>من الفاتورة {l.from}</small>
                      </li>
                    ))}
                  </ol>
                  <p className="cb-ans-foot">
                    {claimed.claim.demo ? "فاتورة تجريبية على محل تجريبي: ما لها قيمة حقيقية." : claimed.claim.status === "confirmed" ? "الكاش باك مؤكد." : `الكاش باك يتأكد ${formatDate(claimed.claim.confirmsAt)} إذا ما اعترض المحل على الفاتورة.`}
                  </p>
                </div>
              )}

              {top && (answer.cards?.best.length ?? 0) > 1 && (
                <details className="cb-ans-more">
                  <summary>أعلى {answer.cards!.best.length} بطاقات على هذي الفاتورة، حسب المكافأة بالريال من {answer.cards!.cardsCompared} بطاقة</summary>
                  <ol>
                    {answer.cards!.best.map((c, i) => (
                      <li key={c.cardId}>
                        <span className="cb-rank">{i + 1}</span>
                        <div><Link href={`/cards/${c.slug}`}>{c.nameAr}</Link>{c.bankNameAr && <span>{c.bankNameAr}</span>}</div>
                        <b>{formatSAR(c.rewardSar)}</b>
                      </li>
                    ))}
                  </ol>
                </details>
              )}
              {!mineCard && <p className="cb-ans-foot"><Link href="/offers">اختر بطاقتك</Link> عشان نحسب مكافأتها على فواتيرك، أو <Link href="/rayyan">خل ريال بلس يرشّح لك</Link>.</p>}
            </div>
          )}
        </section>

        {/* ---------------- my wallet ---------------- */}
        {wallet && (wallet.totals.bills > 0 || wallet.shops.length > 0) && (
          <section className="cb-wallet" aria-labelledby="cb-wallet-h" data-testid="panel-cashback-wallet">
            <div className="cb-wallet-t">
              <h2 id="cb-wallet-h"><WalletIcon size={22} aria-hidden />محفظتي{wallet.demo && <i>تجريبي</i>}</h2>
              <b data-testid="text-cashback-earned">{formatSAR(earned)}</b>
              <p>
                {billsWord(wallet.totals.bills)}. مؤكد {formatSAR(wallet.totals.confirmedSar)}، وينتظر التأكيد {formatSAR(wallet.totals.pendingSar)}.
                {wallet.demo ? " الأرقام من فواتير تجريبية وما لها قيمة حقيقية." : " الصرف ما بدأ بعد: نجمع لك كاش باكك هنا لين يبدأ."}
              </p>
            </div>
            {wallet.shops.length > 0 && (
              <ul className="cb-wallet-shops">
                {wallet.shops.map((s) => {
                  const active = timeLeft(s.mine?.activeUntil);
                  const falls = s.mine && s.mine.level > 1 ? soon(s.mine.dropsAt) : null;
                  return (
                    <li key={s.id}>
                      <b>{s.nameAr}</b>
                      <span>{s.mine!.bills > 0 ? `${s.mine!.levelNameAr}، ${billsWord(s.mine!.bills)}` : "ما رفعت فاتورة بعد"}</span>
                      <strong><Pct n={s.mine!.percent} /></strong>
                      {active && <small><Check size={14} aria-hidden />مفعّل، {active}</small>}
                      {falls != null && falls <= 14 && <small className="is-warn"><Clock size={14} aria-hidden />ينزل مستواك بعد {daysWord(Math.max(1, falls))}</small>}
                    </li>
                  );
                })}
              </ul>
            )}
            <details className="cb-wallet-more">
              <summary>فواتيري وحسابي</summary>
              {wallet.recent.length > 0 && (
                <ul className="cb-wallet-bills">
                  {wallet.recent.map((c) => (
                    <li key={c.id}>
                      <span>{c.shopNameAr}<small>{formatDate(c.createdAt)}، فاتورة {formatSAR(c.amount)}</small></span>
                      <b>{formatSAR(c.cashbackSar)}</b>
                      <i className={`is-${c.status}`}>{c.status === "confirmed" ? "مؤكد" : c.status === "rejected" ? "مرفوض من المحل" : "ينتظر التأكيد"}</i>
                    </li>
                  ))}
                </ul>
              )}
              <div className="cb-wallet-acct">
                <p>حسابك على هذا الجهاز بدون اسم ولا رقم جوال. عشان تنقله لجهاز ثاني، انسخ رمزه والصقه هناك.</p>
                <button type="button" className="cb-btn cb-btn--ghost cb-btn--small" onClick={() => { void navigator.clipboard?.writeText(account ?? "").then(() => setCopied(true)).catch(() => undefined); }}>{copied ? "انتسخ الرمز" : "انسخ رمز حسابي"}</button>
              </div>
            </details>
          </section>
        )}

        {/* ---------------- how it works ---------------- */}
        <section className="cb-how" aria-label="كيف يشتغل الكاش باك">
          <ol>
            <li><b>فعّل الكاش باك</b>قبل ما تروح المحل، من القائمة تحت</li>
            <li><b>ادفع</b>بأي بطاقة أو كاش</li>
            <li><b>صوّر الفاتورة</b>وخذ كاش باكك</li>
          </ol>
          <p><TrendingUp size={18} aria-hidden />كل ما كثرت فواتيرك عند نفس المحل خلال 90 يوم، كاش باكك أعلى: ضيف، ثم زبون من الفاتورة الرابعة، ثم زبون الدار من العاشرة.</p>
        </section>

        {/* ---------------- the shops ---------------- */}
        <section className="ov-sec" aria-labelledby="cb-dir-h">
          <div className="ov-h">
            <h2 id="cb-dir-h">
              {type ? TYPE_OF[type].label : "المحلات"} في {district ? `${district}، ` : ""}{city}
              <small>{shops === null ? "نحمّل المحلات" : found.length === 0 ? "ما فيه محل بهذا الاختيار للحين" : `${shopsWord(found.length)}، الأعلى كاش باك لك أول`}</small>
            </h2>
          </div>
          {demo && <p className="cb-demo" data-testid="text-cashback-demo"><b>أمثلة تجريبية</b>المحلات والنسب هنا توضّح كيف تشتغل الخدمة، مو محلات حقيقية. تقدر تجرّب عليها التفعيل والفواتير.</p>}

          {shops === null ? (
            <div className="ov-skeleton" role="status" aria-label="نحمّل المحلات">{[1, 2, 3].map((k) => <div key={k} />)}</div>
          ) : found.length > 0 ? (
            <>
              <ul className="tk-list" data-testid="list-cashback-shops">{found.slice(0, shown).map(ticket)}</ul>
              {found.length > shown && <button type="button" className="ov-more" onClick={() => setShown((n) => n + 12)}>أظهر باقي المحلات ({found.length - shown})</button>}
            </>
          ) : (
            <p className="cb-empty" data-testid="panel-cashback-empty">جرّب حي ثاني أو نوع ثاني، أو رشّح المحل اللي تبيه تحت.</p>
          )}
        </section>

        {/* ---------------- nominate + most wanted ---------------- */}
        <section className="cb-want" aria-labelledby="cb-want-h">
          <div>
            <h2 id="cb-want-h">محلّك مو موجود؟ رشّحه</h2>
            <p>الأكثر طلباً في كل حي نروح له أول.</p>
            <form className="cb-form cb-nominate" onSubmit={submitNomination} data-testid="form-cashback-nominate">
              <label>اسم المحل في {district || city}<input value={nomName} onChange={(e) => setNomName(e.target.value)} placeholder="اسم المحل" maxLength={120} /></label>
              <label>نوعه
                <select value={nomType} onChange={(e) => setNomType(e.target.value as ShopType)}>{TYPES.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}</select>
              </label>
              <button type="submit" className="cb-btn cb-btn--dark"><Plus size={18} aria-hidden />رشّح</button>
              {nomNote && <p className="cb-note cb-note--ok" role="status">{nomNote}</p>}
            </form>
          </div>
          {wanted.length > 0 && (
            <div className="cb-wanted" data-testid="list-cashback-wanted">
              <h3>الأكثر طلباً في {city}<small>حسب عدد اللي رشّحوه من زوار ريال+{wanted[0]?.demo ? " (أمثلة تجريبية)" : ""}</small></h3>
              <ol>
                {wanted.slice(0, 5).map((w, i) => (
                  <li key={`${w.shopName}-${w.city}`}>
                    <span className="cb-rank">{i + 1}</span>
                    <div>
                      <b>{w.shopName}</b>
                      <span>{w.type ? TYPE_OF[w.type].label : "محل"}{w.district ? `، ${w.district}` : ""}، {votesWord(w.votes)}</span>
                      <i className="cb-bar"><i style={{ width: `${Math.max(8, Math.round((w.votes / maxVotes) * 100))}%` }} /></i>
                    </div>
                    <button type="button" className="cb-btn cb-btn--line cb-btn--small" onClick={async () => setNomNote(await nominate(w.shopName, w.type, { district: w.district }))}><Plus size={16} aria-hidden />وأنا</button>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </section>

        {/* ---------------- shop owners ---------------- */}
        <section className="cb-owner" aria-labelledby="cb-owner-h">
          <div className="cb-owner-t">
            <h2 id="cb-owner-h">عندك محل؟ حدّد رقمين، والباقي علينا</h2>
            <p>نسبة الكاش باك اللي تبدأ منها، وأعلى نسبة يوصلها زبونك الدائم. تدفع بس على فاتورة مثبتة برقمك الضريبي، بدون أجهزة وبدون ربط بنظامك.</p>
            {myShopKey ? (
              <Link href={`/offers/cashback/shop/${myShopKey}`} className="cb-btn cb-btn--lime" data-testid="link-cashback-my-shop">افتح لوحة محلّك</Link>
            ) : !ownerOpen ? (
              <button type="button" className="cb-btn cb-btn--lime" onClick={() => setOwnerOpen(true)} aria-expanded={false} data-testid="button-cashback-owner">سجّل محلك</button>
            ) : null}
          </div>
          {ownerOpen && !myShopKey && (
            <form className="cb-form" onSubmit={submitOwner} data-testid="form-cashback-owner">
              <label>اسم المحل<input required minLength={2} maxLength={120} value={owner.nameAr} onChange={(e) => setOwner({ ...owner, nameAr: e.target.value })} /></label>
              <label>نوع النشاط
                <select value={owner.type} onChange={(e) => setOwner({ ...owner, type: e.target.value as ShopType })}>{TYPES.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}</select>
              </label>
              <label className="cb-wide">الرقم الضريبي للمحل (15 رقم، مثل اللي على فواتيرك)<input required inputMode="numeric" dir="ltr" maxLength={15} placeholder="3xxxxxxxxxxxxx3" value={owner.vatNumber} onChange={(e) => setOwner({ ...owner, vatNumber: e.target.value.replace(/\D/g, "") })} /></label>
              <label>كاش باك البداية %<input required inputMode="decimal" dir="ltr" value={owner.basePercent} onChange={(e) => setOwner({ ...owner, basePercent: e.target.value.replace(/[^\d.]/g, "") })} /></label>
              <label>أعلى كاش باك %<input required inputMode="decimal" dir="ltr" value={owner.maxPercent} onChange={(e) => setOwner({ ...owner, maxPercent: e.target.value.replace(/[^\d.]/g, "") })} /></label>
              <label className="cb-wide">أعلى كاش باك على الفاتورة الوحدة بالريال (اختياري)<input inputMode="decimal" dir="ltr" placeholder="بدون حد" value={owner.maxCashback} onChange={(e) => setOwner({ ...owner, maxCashback: e.target.value.replace(/[^\d.]/g, "") })} /></label>
              <label>اسمك<input required minLength={2} maxLength={80} value={owner.contactName} onChange={(e) => setOwner({ ...owner, contactName: e.target.value })} /></label>
              <label>جوالك<input required inputMode="tel" dir="ltr" placeholder="05xxxxxxxx" value={owner.phone} onChange={(e) => setOwner({ ...owner, phone: e.target.value.replace(/[^\d+]/g, "") })} /></label>
              <p className="cb-form-where">المحل في {district ? `${district}، ` : ""}{city}. غيّر المدينة والحي من البحث فوق. بعد التسجيل تفتح لك لوحة فيها أرقامك وباركود الطاولة، ونفعّل المحل بعد ما نراجعه.</p>
              <button type="submit" className="cb-btn cb-btn--lime">سجّل المحل</button>
              {ownerNote && <p className="cb-note cb-note--warn" role="alert">{ownerNote}</p>}
            </form>
          )}
        </section>

        {!account && (
          <form className="cb-restore" onSubmit={useCode}>
            <label>عندك حساب على جهاز ثاني؟ الصق رمزه هنا
              <input value={restore} onChange={(e) => setRestore(e.target.value)} dir="ltr" placeholder="رمز الحساب" />
            </label>
            <button type="submit" className="cb-btn cb-btn--line cb-btn--small" disabled={restore.trim().length < 30}>استرجع</button>
            {restoreNote && <p className="cb-note cb-note--warn" role="alert">{restoreNote}</p>}
          </form>
        )}

        <p className="ov-foot">
          كاش باك المحلات للفواتير من المحلات الشريكة فقط، ويتأكد بعد 7 أيام من رفع الفاتورة إذا ما اعترض المحل. مكافأة البطاقات محسوبة من المعدلات المعلنة لكل بطاقة على نوع المحل، وتقديرية: البنك هو اللي يصنّف المحل عنده.{" "}
          <Link href="/how-we-compare">كيف نحسب؟</Link>
        </p>
      </div>

      {/* ---------------- opening the account ---------------- */}
      {consent && (
        <div className="cb-sheet" role="dialog" aria-modal="true" aria-labelledby="cb-consent-h" data-testid="dialog-cashback-consent">
          <div className="cb-sheet-in">
            <h2 id="cb-consent-h">نفتح لك حساب كاش باك</h2>
            <p>الحساب على هذا الجهاز، بدون اسم ولا رقم جوال. نحفظ فيه:</p>
            <ul>
              <li>المحلات اللي فعّلت كاش باكها أو مسحت باركود طاولتها، ومتى</li>
              <li>فواتيرك من المحلات الشريكة: المحل والمبلغ والوقت</li>
            </ul>
            <p>نستخدمها عشان نحسب مستواك وكاش باكك. والمحل يشوف فاتورتك عنده بس، بدون ما يعرف مين أنت.</p>
            <div className="cb-sheet-a">
              <button type="button" className="cb-btn cb-btn--dark" onClick={() => consent.answer(true)} data-testid="button-cashback-consent">موافق، افتح حسابي</button>
              <button type="button" className="cb-btn cb-btn--line" onClick={() => consent.answer(false)}>مو الحين</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
