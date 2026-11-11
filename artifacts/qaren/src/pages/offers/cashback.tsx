import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link } from "wouter";
import {
  Camera, Check, Clapperboard, Coffee, Fuel, ImageUp, MapPin, Pill, Plus, ReceiptText, Search, Shirt, ShoppingCart,
  Smartphone, Sparkles, Store, Utensils, Wrench, type LucideIcon,
} from "lucide-react";
import { OffersTabs } from "@/components/rp/offers-tabs";
import { useMyBank } from "@/hooks/use-my-bank";
import { readReceiptPhoto, type ReceiptFields } from "@/lib/receipt-qr";
import { formatDate, formatPercent, formatSAR } from "@/lib/format";
import { trackEvent } from "@/lib/analytics";
import { usePageMeta } from "@/lib/page-meta";
import "@/components/rp/lists.css";
import "@/components/rp/offers-page.css";
import "@/components/rp/cashback.css";

/* ------------------------------------------------------------------ vocabulary */
type ShopType = "dining" | "cafes" | "groceries" | "fuel" | "pharmacy" | "fashion" | "electronics" | "beauty" | "car_services" | "entertainment" | "other";
const TYPES: { key: ShopType; label: string; icon: LucideIcon; tone?: string }[] = [
  { key: "dining", label: "مطاعم", icon: Utensils, tone: "amber" },
  { key: "cafes", label: "كافيهات", icon: Coffee, tone: "amber" },
  { key: "groceries", label: "سوبرماركت وبقالات", icon: ShoppingCart, tone: "green" },
  { key: "fuel", label: "محطات بنزين", icon: Fuel, tone: "sky" },
  { key: "pharmacy", label: "صيدليات", icon: Pill, tone: "red" },
  { key: "fashion", label: "ملابس وأزياء", icon: Shirt, tone: "indigo" },
  { key: "electronics", label: "إلكترونيات", icon: Smartphone, tone: "sky" },
  { key: "beauty", label: "عناية وصالونات", icon: Sparkles, tone: "indigo" },
  { key: "car_services", label: "خدمات السيارات", icon: Wrench, tone: "green" },
  { key: "entertainment", label: "ترفيه", icon: Clapperboard, tone: "red" },
  { key: "other", label: "غيرها", icon: Store, tone: "green" },
];
const TYPE_OF = Object.fromEntries(TYPES.map((t) => [t.key, t])) as Record<ShopType, (typeof TYPES)[number]>;
const TYPE_LABEL = Object.fromEntries(TYPES.map((t) => [t.key, t.label])) as Record<ShopType, string>;

const CITIES = ["الرياض", "جدة", "مكة المكرمة", "المدينة المنورة", "الدمام", "الخبر", "الظهران", "الطائف", "أبها", "خميس مشيط", "تبوك", "بريدة", "حائل", "جازان", "نجران", "الأحساء", "الجبيل", "ينبع"];
/** Well-known districts offered as suggestions; any district can be typed. */
const DISTRICTS: Record<string, string[]> = {
  "الرياض": ["العليا", "الملقا", "الياسمين", "النرجس", "حطين", "الصحافة", "العقيق", "الروضة", "السليمانية", "الملز", "قرطبة", "اليرموك", "النخيل", "الربيع", "الندى", "العارض", "القيروان", "ظهرة لبن", "السويدي", "العزيزية", "الشفا", "طويق", "الحمراء", "المروج"],
  "جدة": ["الروضة", "الزهراء", "السلامة", "الشاطئ", "النعيم", "المحمدية", "أبحر الشمالية", "أبحر الجنوبية", "الحمراء", "الأندلس", "الصفا", "المروة", "البوادي", "الفيصلية", "النزهة", "الخالدية"],
  "الدمام": ["الشاطئ", "الفيصلية", "النور", "الروضة", "المزروعية", "الجلوية", "أحد", "الفيحاء"],
  "الخبر": ["العقربية", "الحزام الذهبي", "اليرموك", "الراكة", "الثقبة", "العليا", "الخزامى"],
  "مكة المكرمة": ["العزيزية", "الشوقية", "النسيم", "العوالي", "الزاهر", "الرصيفة"],
  "المدينة المنورة": ["العزيزية", "قباء", "العوالي", "الخالدية", "شوران", "الدفاع"],
};

/** A first guess at the shop's type from its name on the invoice; the visitor can change it. */
function guessType(name: string): ShopType {
  const n = name.toLowerCase();
  const has = (...w: string[]) => w.some((x) => n.includes(x));
  if (has("كافي", "قهوة", "كوفي", "coffee", "cafe", "محمصة", "roaster")) return "cafes";
  if (has("مطعم", "مطاعم", "مطبخ", "برجر", "بيتزا", "شاورما", "مشويات", "restaurant", "kitchen", "burger", "pizza", "grill")) return "dining";
  if (has("أسواق", "اسواق", "هايبر", "سوبر", "بقالة", "تموينات", "market", "hyper", "العثيم", "بنده", "الدانوب", "التميمي", "لولو", "كارفور")) return "groceries";
  if (has("محطة", "محطات", "وقود", "بترول", "petrol", "fuel", "الدريس", "ساسكو", "نفط")) return "fuel";
  if (has("صيدلي", "pharmacy", "النهدي", "الدواء")) return "pharmacy";
  if (has("أزياء", "ازياء", "ملابس", "fashion", "apparel", "عبايات")) return "fashion";
  if (has("إلكترون", "الكترون", "جوالات", "electronics", "اكسترا", "جرير")) return "electronics";
  if (has("صالون", "حلاق", "salon", "spa", "تجميل", "عطور")) return "beauty";
  if (has("مغسلة سيارات", "زيوت", "إطارات", "اطارات", "صيانة سيارات", "car wash")) return "car_services";
  if (has("سينما", "ترفيه", "cinema", "ملاهي")) return "entertainment";
  return "other";
}

/* ------------------------------------------------------------------ data */
interface Shop { id: number; nameAr: string; type: ShopType; city: string; district: string | null; cashbackPercent: number; maxCashback: number | null; addressAr: string | null; mapUrl: string | null; demo?: boolean }
interface Wanted { shopName: string; type: ShopType | null; city: string | null; district: string | null; votes: number; demo?: boolean }
interface CardLine { cardId: number; slug: string; nameAr: string; bankNameAr: string | null; rewardKind: string; ratePercent: number | null; rewardSar: number | null; capApplied: boolean }
interface ReceiptAnswer { amount: number; type: ShopType; partner: Shop | null; cashbackSar: number | null; demo?: boolean; best: CardLine[]; mine: CardLine | null; cardsCompared: number }

async function api<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(`/api/cashback/${path}`, body === undefined ? undefined : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  if (!res.ok) {
    const info = (await res.json().catch(() => null)) as { messageAr?: string } | null;
    throw new Error(info?.messageAr ?? "تعذر الاتصال، جرّب مرة ثانية.");
  }
  return (await res.json()) as T;
}

/* The visitor's scanned bills stay on this device only. */
interface SavedBill { id: string; seller: string; total: number; at: string; type: ShopType; bestSar: number; bestCard: string; mineSar: number | null; cashbackSar: number | null }
const BILLS_KEY = "rp-cashback-bills";
const PLACE_KEY = "rp-cashback-place";
function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
function saveJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // private mode: the page still works, nothing is remembered
  }
}

/* ------------------------------------------------------------------ page */
export default function CashbackPage() {
  usePageMeta({
    title: "كاش باك فاتورتك — صوّر الفاتورة واعرف كم كان يرجع لك",
    description: "صوّر باركود أي فاتورة سعودية: نقرأ المحل والمبلغ ونحسب لك كم ترجّع أعلى بطاقة مكافأة على هذي الفاتورة، ودوّر على محلات الكاش باك في مدينتك وحيّك.",
  });
  const { answer } = useMyBank();
  const myCardId = answer && answer.none !== true ? answer.cardId ?? null : null;

  /* ---- place: remembered on the device ---- */
  const [city, setCity] = useState<string>(() => loadJson<{ city: string; district: string }>(PLACE_KEY, { city: "الرياض", district: "" }).city);
  const [district, setDistrict] = useState<string>(() => loadJson<{ city: string; district: string }>(PLACE_KEY, { city: "الرياض", district: "" }).district);
  useEffect(() => saveJson(PLACE_KEY, { city, district }), [city, district]);

  /* ---- directory ---- */
  const [shops, setShops] = useState<Shop[] | null>(null);
  const [demo, setDemo] = useState(false);
  const [wanted, setWanted] = useState<Wanted[]>([]);
  const [type, setType] = useState<ShopType | null>(null);
  const [q, setQ] = useState("");
  useEffect(() => {
    api<{ shops: Shop[]; demo?: boolean }>("shops").then((r) => { setShops(r.shops); setDemo(!!r.demo); }).catch(() => setShops([]));
  }, []);
  const loadWanted = useCallback(() => {
    api<{ wanted: Wanted[] }>(`wanted?city=${encodeURIComponent(city)}`).then((r) => setWanted(r.wanted)).catch(() => setWanted([]));
  }, [city]);
  useEffect(loadWanted, [loadWanted]);

  const inCity = useMemo(() => (shops ?? []).filter((s) => s.city === city), [shops, city]);
  const districtsHere = useMemo(() => [...new Set([...inCity.map((s) => s.district).filter((d): d is string => !!d), ...(DISTRICTS[city] ?? [])])], [inCity, city]);
  const found = useMemo(() => {
    const needle = q.trim();
    return inCity
      .filter((s) => (!type || s.type === type) && (!district || s.district === district) && (!needle || s.nameAr.includes(needle)))
      .sort((a, b) => b.cashbackPercent - a.cashbackPercent);
  }, [inCity, type, district, q]);

  /* ---- the receipt ---- */
  const [busy, setBusy] = useState(false);
  const [scanNote, setScanNote] = useState<string | null>(null);
  const [fields, setFields] = useState<ReceiptFields | null>(null);
  const [manual, setManual] = useState(false);
  const [billType, setBillType] = useState<ShopType>("other");
  const [result, setResult] = useState<ReceiptAnswer | null>(null);
  const [bills, setBills] = useState<SavedBill[]>(() => loadJson<SavedBill[]>(BILLS_KEY, []));
  const resultRef = useRef<HTMLDivElement>(null);

  const check = useCallback(
    async (f: ReceiptFields, t: ShopType) => {
      setBusy(true);
      setScanNote(null);
      try {
        const r = await api<ReceiptAnswer>("receipt", {
          amount: f.total,
          type: t,
          sellerName: f.sellerName.slice(0, 160),
          ...(f.vatNumber ? { vatNumber: f.vatNumber } : {}),
          ...(myCardId ? { cardIds: [myCardId] } : {}),
        });
        setResult(r);
        const top = r.best[0];
        if (top?.rewardSar != null) {
          const id = `${f.vatNumber ?? f.sellerName}|${f.issuedAt ?? ""}|${f.total}`;
          setBills((prev) => {
            const next = [
              { id, seller: f.sellerName, total: f.total, at: f.issuedAt ?? new Date().toISOString(), type: t, bestSar: top.rewardSar!, bestCard: top.nameAr, mineSar: r.mine?.rewardSar ?? null, cashbackSar: r.cashbackSar },
              ...prev.filter((b) => b.id !== id),
            ].slice(0, 60);
            saveJson(BILLS_KEY, next);
            return next;
          });
        }
        trackEvent("cashback_receipt_checked", { type: t, partner: r.partner ? "yes" : "no", source: f.vatNumber ? "qr" : "manual" });
        requestAnimationFrame(() => resultRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }));
      } catch (e) {
        setScanNote(e instanceof Error ? e.message : "تعذر الحساب، جرّب مرة ثانية.");
      } finally {
        setBusy(false);
      }
    },
    [myCardId],
  );

  const onPhoto = useCallback(
    async (file: File | undefined) => {
      if (!file) return;
      setBusy(true);
      setScanNote(null);
      setResult(null);
      const read = await readReceiptPhoto(file).catch(() => ({ ok: false as const, reason: "no_code" as const }));
      if (!read.ok) {
        setBusy(false);
        setManual(true);
        setScanNote(
          read.reason === "not_invoice"
            ? "لقينا باركود، بس مو باركود فاتورة ضريبية. اكتب المحل والمبلغ تحت."
            : read.reason === "no_reader"
              ? "متصفحك ما قدر يقرأ الباركود. اكتب المحل والمبلغ تحت."
              : "ما لقينا الباركود في الصورة. قرّب على المربع الأسود في آخر الفاتورة وجرّب، أو اكتب المحل والمبلغ تحت.",
        );
        trackEvent("cashback_scan_failed", { reason: read.reason });
        return;
      }
      const t = guessType(read.fields.sellerName);
      setFields(read.fields);
      setBillType(t);
      setManual(false);
      await check(read.fields, t);
    },
    [check],
  );

  const [mName, setMName] = useState("");
  const [mAmount, setMAmount] = useState("");
  const submitManual = (e: FormEvent) => {
    e.preventDefault();
    const total = Number(mAmount.replace(/[^\d.]/g, ""));
    if (!mName.trim() || !Number.isFinite(total) || total <= 0) {
      setScanNote("اكتب اسم المحل ومبلغ الفاتورة.");
      return;
    }
    const f: ReceiptFields = { sellerName: mName.trim(), vatNumber: null, issuedAt: null, total };
    setFields(f);
    void check(f, billType);
  };

  /* ---- «فاتك هالشهر»: from the bills on this device ---- */
  const month = new Date().toISOString().slice(0, 7);
  const thisMonth = bills.filter((b) => b.at.slice(0, 7) === month);
  const missed = Math.round(thisMonth.reduce((s, b) => s + Math.max(0, b.bestSar - (b.mineSar ?? 0)), 0) * 100) / 100;

  /* ---- nominate ---- */
  const [nomName, setNomName] = useState("");
  const [nomType, setNomType] = useState<ShopType>("dining");
  const [nomNote, setNomNote] = useState<string | null>(null);
  const nominate = useCallback(
    async (shopName: string, t: ShopType | null, extra?: { vatNumber?: string | null; district?: string | null }) => {
      try {
        const r = await api<{ votes: number; counted: boolean }>("nominations", {
          shopName,
          city,
          ...(t ? { type: t } : {}),
          ...((extra?.district ?? district) ? { district: extra?.district ?? district } : {}),
          ...(extra?.vatNumber ? { vatNumber: extra.vatNumber } : {}),
        });
        trackEvent("cashback_shop_nominated", { city, type: t ?? "unknown" });
        loadWanted();
        return r.counted ? `سجّلنا طلبك لـ«${shopName}». صار عليه ${r.votes === 1 ? "طلب واحد" : `${r.votes} طلبات`} في ${city}.` : `طلبك لـ«${shopName}» مسجّل من قبل.`;
      } catch (e) {
        return e instanceof Error ? e.message : "تعذر التسجيل، جرّب مرة ثانية.";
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
  useEffect(() => setBillNomNote(null), [result]);

  /* ---- shop owners ---- */
  const [lead, setLead] = useState({ shopName: "", type: "dining" as ShopType, contactName: "", phone: "" });
  const [leadNote, setLeadNote] = useState<{ ok: boolean; text: string } | null>(null);
  const submitLead = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await api("merchant-leads", { ...lead, city, ...(district ? { district } : {}) });
      trackEvent("cashback_merchant_lead", { city, type: lead.type });
      setLeadNote({ ok: true, text: "وصلنا طلبك. نتواصل معك على الجوال اللي كتبته." });
      setLead({ shopName: "", type: "dining", contactName: "", phone: "" });
    } catch (err) {
      setLeadNote({ ok: false, text: err instanceof Error ? err.message : "تعذر الإرسال، جرّب مرة ثانية." });
    }
  };

  const top = result?.best[0] ?? null;
  const topShops = useMemo(() => [...inCity].sort((a, b) => b.cashbackPercent - a.cashbackPercent).slice(0, 6), [inCity]);
  const [shown, setShown] = useState(6);
  useEffect(() => setShown(6), [city, district, type, q]);
  const maxVotes = Math.max(1, ...wanted.map((w) => w.votes));
  const formRef = useRef<HTMLFormElement>(null);
  /** «عندي فاتورة منه»: opens the typed bill with the shop filled in. */
  const billFrom = (shop: Shop) => {
    setManual(true);
    setMName(shop.nameAr);
    setBillType(shop.type);
    setScanNote(null);
    requestAnimationFrame(() => formRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }));
  };
  const billsLabel = (n: number) => (n === 1 ? "فاتورة واحدة" : n === 2 ? "فاتورتين" : `${n} فواتير`);
  const votesLabel = (n: number) => (n === 1 ? "طلب واحد" : n === 2 ? "طلبين" : `${n} طلب`);


  return (
    <div className="rp-lists rp-offers-page rp-cashback">
      {/* ---------------- hero: the scan is the page ---------------- */}
      <section className="cbh" aria-labelledby="cb-title">
        <div className="rp-container cbh-in">
          <div className="cbh-t">
            <nav className="oh-crumb" aria-label="مسار الصفحة"><Link href="/">الرئيسية</Link> › <Link href="/offers">العروض</Link> › كاش باك فاتورتك</nav>
            <h1 id="cb-title">صوّر فاتورتك<br /><b>ورجّع فلوسك</b></h1>
            <p>أي فاتورة من أي محل في السعودية. نقرأ الباركود ونقول لك كم كاش باك المحل، وأي بطاقة كانت ترجّع لك أكثر.</p>
            <div className="cbh-cta">
              <label className="cb-btn cb-btn--lime cb-btn--big" data-testid="button-cashback-camera">
                <Camera size={22} aria-hidden /> صوّر الباركود
                <input type="file" accept="image/*" capture="environment" hidden onChange={(e) => { void onPhoto(e.target.files?.[0]); e.target.value = ""; }} />
              </label>
              <label className="cb-btn cb-btn--ghost" data-testid="button-cashback-upload">
                <ImageUp size={20} aria-hidden /> ارفع صورة
                <input type="file" accept="image/*" hidden onChange={(e) => { void onPhoto(e.target.files?.[0]); e.target.value = ""; }} />
              </label>
            </div>
            <button type="button" className="cbh-manual" onClick={() => setManual((m) => !m)} data-testid="button-cashback-manual">ما عندي صورة، أكتب المحل والمبلغ</button>
            <ul className="cbh-trust">
              <li><Check size={16} aria-hidden />بدون تسجيل</li>
              <li><Check size={16} aria-hidden />الصورة ما تطلع من جوالك</li>
            </ul>
          </div>

          {/* A drawn receipt: paper, lines, the code, and the coin that comes back. */}
          <div className="cbh-art" aria-hidden>
            <div className="cbh-paper">
              <i className="cbh-l cbh-l--h" /><i className="cbh-l" /><i className="cbh-l cbh-l--s" /><i className="cbh-l" /><i className="cbh-l cbh-l--s" />
              <div className="cbh-total"><i /><i /></div>
              <div className="cbh-qr">{Array.from({ length: 49 }, (_, k) => <i key={k} data-on={[0, 1, 2, 4, 6, 7, 9, 12, 13, 14, 16, 18, 21, 23, 24, 26, 28, 30, 31, 34, 35, 36, 38, 40, 42, 44, 46, 47, 48].includes(k) || undefined} />)}</div>
              <span className="cbh-scanline" />
            </div>
            <div className="cbh-coin"><b>+</b><span>ر.س</span></div>
            <div className="cbh-chip cbh-chip--a"><Utensils size={16} />مطاعم</div>
            <div className="cbh-chip cbh-chip--b"><Fuel size={16} />بنزين</div>
            <div className="cbh-chip cbh-chip--c"><ShoppingCart size={16} />بقالة</div>
          </div>
        </div>
      </section>

      <div className="rp-container rp-list-page">
        <OffersTabs current="cashback" />

        {busy && <p className="cb-note" role="status">نقرأ الفاتورة…</p>}
        {scanNote && <p className="cb-note cb-note--warn" role="alert">{scanNote}</p>}

        {manual && (
          <form className="cb-form cb-manual" ref={formRef} onSubmit={submitManual} data-testid="form-cashback-manual">
            <label>اسم المحل<input value={mName} onChange={(e) => setMName(e.target.value)} placeholder="مثال: مطعم سفرة الدار" maxLength={120} /></label>
            <label>مبلغ الفاتورة (ر.س)<input value={mAmount} onChange={(e) => setMAmount(e.target.value)} inputMode="decimal" placeholder="185" /></label>
            <label>نوع المحل
              <select value={billType} onChange={(e) => setBillType(e.target.value as ShopType)}>{TYPES.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}</select>
            </label>
            <button type="submit" className="cb-btn cb-btn--primary" disabled={busy}>احسب</button>
          </form>
        )}

        {/* ---------------- the answer: a ticket ---------------- */}
        {fields && result && (
          <section className="cb-ticket" ref={resultRef} aria-label="نتيجة فاتورتك" data-testid="panel-cashback-result">
            <header className="cb-ticket-h">
              <span className={`cb-ico cb-tone-${TYPE_OF[billType].tone}`}>{(() => { const I = TYPE_OF[billType].icon; return <I size={22} aria-hidden />; })()}</span>
              <div>
                <b>{fields.sellerName}</b>
                <span>{fields.issuedAt ? formatDate(fields.issuedAt) : "فاتورة مكتوبة"}</span>
              </div>
              <strong>{formatSAR(fields.total)}</strong>
              <label className="cb-bill-type">نوع المحل
                <select value={billType} onChange={(e) => { const t = e.target.value as ShopType; setBillType(t); void check(fields, t); }}>
                  {TYPES.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
                </select>
              </label>
            </header>

            {result.partner ? (
              <div className="cb-win" data-testid="text-cashback-partner">
                <div>
                  <span>كاش باك المحل{result.demo ? " (مثال تجريبي)" : ""}</span>
                  <b>{formatSAR(result.cashbackSar)}</b>
                </div>
                <p><bdi dir="ltr">{formatPercent(result.partner.cashbackPercent)}</bdi> من الفاتورة{result.partner.maxCashback != null ? `، بحد أعلى ${formatSAR(result.partner.maxCashback)}` : ""}</p>
              </div>
            ) : (
              <div className="cb-nopartner">
                <p>«{fields.sellerName}» مو من محلات الكاش باك للحين.</p>
                {billNomNote ? (
                  <p className="cb-note cb-note--ok" role="status">{billNomNote}</p>
                ) : (
                  <button type="button" className="cb-btn cb-btn--small" onClick={async () => setBillNomNote(await nominate(fields.sellerName, billType, { vatNumber: fields.vatNumber }))} data-testid="button-cashback-nominate-bill">
                    <Plus size={18} aria-hidden /> أبغى كاش باك من هذا المحل
                  </button>
                )}
              </div>
            )}

            <div className="cb-ticket-cut" aria-hidden />

            {top ? (
              <div className="cb-cards">
                <h3>أعلى بطاقة مكافأة على هذي الفاتورة<small>حسب قيمة المكافأة بالريال على {TYPE_LABEL[billType]}، من {result.cardsCompared} بطاقة</small></h3>
                <ol>
                  {result.best.map((c, i) => (
                    <li key={c.cardId} className={i === 0 ? "is-top" : undefined}>
                      <span className="cb-rank">{i + 1}</span>
                      <div>
                        <Link href={`/cards/${c.slug}`}>{c.nameAr}</Link>
                        {c.bankNameAr && <span>{c.bankNameAr}</span>}
                      </div>
                      <div className="cb-cards-v">
                        <b>{formatSAR(c.rewardSar)}</b>
                        {c.ratePercent != null && <span><bdi dir="ltr">{formatPercent(c.ratePercent)}</bdi>{c.rewardKind === "points" ? " نقاط" : " استرداد"}{c.capApplied ? " · وصل السقف" : ""}</span>}
                      </div>
                    </li>
                  ))}
                </ol>
                {result.mine ? (
                  <p className="cb-mine">بطاقتك «{result.mine.nameAr}» ترجّع <b>{formatSAR(result.mine.rewardSar)}</b> على نفس الفاتورة{top.rewardSar != null && result.mine.rewardSar != null && top.rewardSar > result.mine.rewardSar ? <>، يعني فاتك <b>{formatSAR(Math.round((top.rewardSar - result.mine.rewardSar) * 100) / 100)}</b>.</> : "، وهي الأعلى."}</p>
                ) : (
                  <p className="cb-mine"><Link href="/offers">اختر بطاقتك</Link> عشان نقارنها بهذي الفاتورة، أو <Link href="/rayyan">خل ريّان يرشّح لك</Link>.</p>
                )}
              </div>
            ) : (
              <p className="cb-note">ما عندنا معدل مكافأة معلن لهذا النوع من المحلات.</p>
            )}
          </section>
        )}

        {thisMonth.length > 0 && (
          <aside className="cb-meter" aria-label="فواتيرك هذا الشهر" data-testid="panel-cashback-meter">
            <div className="cb-meter-big">
              <span>{myCardId ? "فاتك هالشهر مقارنة ببطاقتك" : "كان يرجع لك هالشهر بأعلى بطاقة لكل فاتورة"}</span>
              <b>{formatSAR(missed)}</b>
              <small>من {billsLabel(thisMonth.length)}</small>
            </div>
            <ul>
              {thisMonth.slice(0, 3).map((b) => (
                <li key={b.id}><span>{b.seller}</span><span>{formatSAR(b.total)}</span><b>{formatSAR(b.bestSar)}</b></li>
              ))}
            </ul>
            <button type="button" className="cb-link" onClick={() => { setBills([]); saveJson(BILLS_KEY, []); }}>امسح فواتيري من هذا الجهاز</button>
          </aside>
        )}

        {/* ---------------- the directory ---------------- */}
        <section className="op-sec cb-dir" aria-labelledby="cb-dir-h">
          <div className="op-sec-h">
            <h2 id="cb-dir-h">محلات الكاش باك في حيّك<small>مرتبة بنسبة الكاش باك، الأعلى أول</small></h2>
          </div>
          {demo && <p className="cb-demo" data-testid="text-cashback-demo"><b>أمثلة تجريبية</b>المحلات والنسب هنا أمثلة توضّح شكل الخدمة، مو محلات حقيقية. أول المحلات الشريكة قريباً.</p>}

          <div className="cb-place">
            <label><MapPin size={18} aria-hidden /><span>المدينة</span>
              <select value={city} onChange={(e) => { setCity(e.target.value); setDistrict(""); }} data-testid="select-cashback-city">{CITIES.map((c) => <option key={c}>{c}</option>)}</select>
            </label>
            <label><span>الحي</span>
              <input list="cb-districts" value={district} onChange={(e) => setDistrict(e.target.value)} placeholder="كل الأحياء" data-testid="input-cashback-district" />
              <datalist id="cb-districts">{districtsHere.map((d) => <option key={d} value={d} />)}</datalist>
            </label>
            <label className="cb-place-q"><Search size={18} aria-hidden /><span>اسم المحل</span>
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="دوّر باسم المحل" />
            </label>
          </div>

          <nav className="cb-tiles" aria-label="نوع المحل">
            <button type="button" className="cb-tile" aria-current={type ? undefined : "page"} onClick={() => setType(null)}><span className="cb-ico cb-tone-green"><Store size={22} aria-hidden /></span>الكل</button>
            {TYPES.filter((t) => t.key !== "other").map((t) => (
              <button key={t.key} type="button" className="cb-tile" aria-current={type === t.key ? "page" : undefined} onClick={() => setType(type === t.key ? null : t.key)} data-testid={`chip-cashback-${t.key}`}>
                <span className={`cb-ico cb-tone-${t.tone}`}><t.icon size={22} aria-hidden /></span>{t.label}
              </button>
            ))}
          </nav>

          {!type && !district && !q && topShops.length >= 3 && (
            <div className="cb-top">
              <h3>الأعلى كاش باك في {city}<small>حسب نسبة الكاش باك من الفاتورة</small></h3>
              <div className="cb-top-row">
                {topShops.map((s) => {
                  const T = TYPE_OF[s.type];
                  return (
                    <button key={s.id} type="button" className={`cb-hot cb-tone-${T.tone}`} onClick={() => billFrom(s)}>
                      <T.icon size={26} aria-hidden />
                      <b><bdi dir="ltr">{formatPercent(s.cashbackPercent)}</bdi></b>
                      <strong>{s.nameAr}</strong>
                      <span>{s.district ?? s.city}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {shops === null ? (
            <p className="cb-note" role="status">نحمّل المحلات…</p>
          ) : found.length > 0 ? (
            <>
              <p className="cb-count">{found.length === 1 ? "محل واحد" : found.length === 2 ? "محلين" : `${found.length} محل`} في {district ? `${district}، ` : ""}{city}{type ? ` · ${TYPE_LABEL[type]}` : ""}</p>
              <ul className="cb-shops" data-testid="list-cashback-shops">
                {found.slice(0, shown).map((s) => {
                  const T = TYPE_OF[s.type];
                  return (
                    <li key={s.id}>
                      <span className={`cb-ico cb-ico--lg cb-tone-${T.tone}`}><T.icon size={24} aria-hidden /></span>
                      <div className="cb-shop-t">
                        <b>{s.nameAr}</b>
                        <span><MapPin size={14} aria-hidden />{s.district ? `${s.district}، ` : ""}{s.city}</span>
                        <span>{T.label}{s.maxCashback != null ? ` · حد أعلى ${formatSAR(s.maxCashback)} للفاتورة` : ""}</span>
                      </div>
                      <div className="cb-shop-pct"><b><bdi dir="ltr">{formatPercent(s.cashbackPercent)}</bdi></b><span>كاش باك</span></div>
                      <button type="button" className="cb-shop-go" onClick={() => billFrom(s)}><ReceiptText size={16} aria-hidden />عندي فاتورة منه</button>
                    </li>
                  );
                })}
              </ul>
              {found.length > shown && <button type="button" className="op-more" onClick={() => setShown((n) => n + 12)}>أظهر باقي المحلات ({found.length - shown})</button>}
            </>
          ) : (
            <div className="cb-empty" data-testid="panel-cashback-empty">
              <Store size={28} aria-hidden />
              <p>ما فيه محل كاش باك بهذا الاختيار في {district ? `${district}، ` : ""}{city} للحين. رشّح المحل اللي تبيه، والأكثر طلباً نروح له أول.</p>
            </div>
          )}
        </section>

        {/* ---------------- nominate + most wanted ---------------- */}
        <section className="cb-want" aria-labelledby="cb-want-h">
          <div className="cb-want-t">
            <h2 id="cb-want-h">محلّك المفضل مو موجود؟</h2>
            <p>رشّحه، والأكثر طلباً في كل حي نروح له أول.</p>
            <form className="cb-form cb-nominate" onSubmit={submitNomination} data-testid="form-cashback-nominate">
              <label>اسم المحل في {district || city}<input value={nomName} onChange={(e) => setNomName(e.target.value)} placeholder="اسم المحل" maxLength={120} /></label>
              <label>نوعه
                <select value={nomType} onChange={(e) => setNomType(e.target.value as ShopType)}>{TYPES.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}</select>
              </label>
              <button type="submit" className="cb-btn cb-btn--primary"><Plus size={18} aria-hidden /> رشّح</button>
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
                      <span>{w.type ? TYPE_LABEL[w.type] : "محل"}{w.district ? ` · ${w.district}` : ""} · {votesLabel(w.votes)}</span>
                      <i className="cb-bar"><i style={{ width: `${Math.max(8, Math.round((w.votes / maxVotes) * 100))}%` }} /></i>
                    </div>
                    <button type="button" className="cb-btn cb-btn--small" onClick={async () => setNomNote(await nominate(w.shopName, w.type, { district: w.district }))}><Plus size={16} aria-hidden />وأنا</button>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </section>

        {/* ---------------- shop owners ---------------- */}
        <section className="cb-owner" aria-labelledby="cb-owner-h">
          <div className="cb-owner-t">
            <span className="cb-owner-tag">لأصحاب المحلات</span>
            <h2 id="cb-owner-h">تدفع بس لما العميل يشتري</h2>
            <p>نجيب لك عملاء حيّك. بدون اشتراك وبدون أجهزة: العميل يصوّر فاتورتك الضريبية ونتحقق منها برقمك الضريبي.</p>
            <ul>
              <li><Check size={18} aria-hidden />أنت تحدد نسبة الكاش باك والحد الأعلى للفاتورة</li>
              <li><Check size={18} aria-hidden />يطلع محلك لكل اللي يدوّر في حيّك ونوع نشاطك</li>
              <li><Check size={18} aria-hidden />تشوف كم فاتورة جتك من ريال+ وكم دفعت</li>
            </ul>
          </div>
          <form className="cb-form" onSubmit={submitLead} data-testid="form-cashback-owner">
            <label>اسم المحل<input required minLength={2} maxLength={120} value={lead.shopName} onChange={(e) => setLead({ ...lead, shopName: e.target.value })} /></label>
            <label>نوع النشاط
              <select value={lead.type} onChange={(e) => setLead({ ...lead, type: e.target.value as ShopType })}>{TYPES.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}</select>
            </label>
            <label>اسمك<input required minLength={2} maxLength={80} value={lead.contactName} onChange={(e) => setLead({ ...lead, contactName: e.target.value })} /></label>
            <label>جوالك<input required inputMode="tel" dir="ltr" placeholder="05xxxxxxxx" value={lead.phone} onChange={(e) => setLead({ ...lead, phone: e.target.value.replace(/[^\d+]/g, "") })} /></label>
            <p className="cb-form-where">المحل في {district ? `${district}، ` : ""}{city}. غيّر المدينة والحي من البحث فوق.</p>
            <button type="submit" className="cb-btn cb-btn--lime">سجّل محلك</button>
            {leadNote && <p className={`cb-note ${leadNote.ok ? "cb-note--ok" : "cb-note--warn"}`} role="status">{leadNote.text}</p>}
          </form>
        </section>

        <p className="op-foot">
          أرقام البطاقات محسوبة من معدلات المكافأة المعلنة لكل بطاقة على نوع المحل، وتقديرية: البنك هو اللي يصنّف المحل عنده. كاش باك المحلات للفواتير من المحلات الشريكة فقط. فواتيرك محفوظة على جهازك وما نخزّنها عندنا.{" "}
          <Link href="/how-we-compare">كيف نحسب؟</Link>
        </p>
      </div>
    </div>
  );
}
