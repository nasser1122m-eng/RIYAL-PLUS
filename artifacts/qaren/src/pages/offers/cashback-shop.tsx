import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useParams } from "wouter";
import { Check, Copy, Printer } from "lucide-react";
import { TYPE_OF, billsWord, cb, messageOf, timeOfDay, type LevelStep, type ShopType } from "@/lib/cashback-api";
import { qrSvg } from "@/lib/qr-code";
import { formatNumber, formatPercent, formatSAR } from "@/lib/format";
import { usePageMeta } from "@/lib/page-meta";
import "@/components/rp/lists.css";
import "@/components/rp/offers-v2.css";
import "@/components/rp/cashback.css";

type Status = "pending" | "active" | "paused" | "rejected";
interface Line {
  id: number; customer: string; invoiceAt: string; uploadedAt: string; amount: number; visit: number; levelNameAr: string; cashbackPercent: number;
  cashbackSar: number; commissionPercent: number; commissionSar: number; firstAtShop: boolean; source: "riyal" | "shop"; activationAt: string | null;
  status: "pending" | "confirmed" | "rejected"; canDispute: boolean;
}
interface View {
  shop: { id: number; nameAr: string; type: ShopType; city: string; district: string | null; vatNumber: string | null; basePercent: number; maxPercent: number; maxCashback: number | null; status: Status; tableCode: string | null };
  levels: LevelStep[];
  terms: { commission: { acquired: number; standard: number }; confirmDays: number; windowDays: number; leadMinutes: number; activationHours: number };
  stats: { bills: number; salesSar: number; cashbackSar: number; commissionSar: number; customers: number; acquired: number; own: number; returning: number; costPerAcquiredSar: number | null; rejected: number };
  statement: Line[];
}

const STATUS: Record<Status, { label: string; text: string }> = {
  pending: { label: "بانتظار التفعيل", text: "طلبك وصلنا. نراجعه ونفعّل المحل، وبعدها يطلع للعملاء ويشتغل باركود الطاولة. تقدر تعدّل أرقامك وتطبع الباركود من الحين." },
  active: { label: "شغّال", text: "" },
  paused: { label: "موقوف مؤقتاً", text: "المحل موقوف: ما يطلع للعملاء ولا تنقبل فواتير جديدة. فواتيرك السابقة محفوظة." },
  rejected: { label: "ما تفعّل", text: "ما قدرنا نفعّل المحل. كلّمنا لو فيه خطأ في البيانات." },
};
const Pct = ({ n }: { n: number }) => <bdi dir="ltr">{formatPercent(n)}</bdi>;
/** The same climb the server applies: the middle level sits 40% of the way from the start to the top. */
const preview = (base: number, max: number) => {
  const top = Math.max(base, max);
  const mid = top === base ? base : Math.round((base + (top - base) * 0.4) * 10) / 10;
  return [base, mid, top];
};

export default function CashbackShopPage() {
  const { key = "" } = useParams<{ key: string }>();
  usePageMeta({ title: "لوحة محلّك في ريال+", description: "أرقام الكاش باك، باركود الطاولة، وكشف الفواتير.", noindex: true });
  const [view, setView] = useState<View | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({ base: "", max: "", cap: "" });
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [asking, setAsking] = useState<number | null>(null);

  const take = useCallback((v: View) => {
    setView(v);
    setForm({ base: String(v.shop.basePercent), max: String(v.shop.maxPercent), cap: v.shop.maxCashback == null ? "" : String(v.shop.maxCashback) });
  }, []);
  useEffect(() => {
    cb<View>(`merchant/${encodeURIComponent(key)}`, { account: null }).then(take).catch((e) => setError(messageOf(e)));
  }, [key, take]);

  const link = view?.shop.tableCode ? `${window.location.origin}/offers/cashback?t=${view.shop.tableCode}` : null;
  const qr = useMemo(() => {
    try {
      return link ? qrSvg(link) : null;
    } catch {
      return null;
    }
  }, [link]);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setNote(null);
    try {
      take(await cb<View>(`merchant/${encodeURIComponent(key)}`, { method: "PATCH", account: null, body: { basePercent: Number(form.base), maxPercent: Number(form.max), maxCashback: form.cap ? Number(form.cap) : null } }));
      setNote({ ok: true, text: "انحفظت أرقامك. تنطبق على الفواتير الجاية." });
    } catch (err) {
      setNote({ ok: false, text: messageOf(err) });
    }
  };
  const pause = async (paused: boolean) => {
    setNote(null);
    try {
      take(await cb<View>(`merchant/${encodeURIComponent(key)}`, { method: "PATCH", account: null, body: { paused } }));
    } catch (err) {
      setNote({ ok: false, text: messageOf(err) });
    }
  };
  const dispute = async (id: number) => {
    try {
      take(await cb<View>(`merchant/${encodeURIComponent(key)}/claims/${id}/dispute`, { method: "POST", account: null, body: {} }));
    } catch (err) {
      setNote({ ok: false, text: messageOf(err) });
    } finally {
      setAsking(null);
    }
  };

  if (error)
    return (
      <div className="rp-lists rp-offers-v2 rp-cashback">
        <div className="rp-container ov-body">
          <p className="cb-note cb-note--warn" role="alert">{error}</p>
          <Link href="/offers/cashback" className="cb-link">كاش باك المحلات</Link>
        </div>
      </div>
    );
  if (!view) return <div className="rp-lists rp-offers-v2 rp-cashback"><div className="rp-container ov-body"><div className="ov-skeleton" role="status" aria-label="نحمّل لوحتك"><div /><div /></div></div></div>;

  const { shop, stats, terms } = view;
  const T = TYPE_OF[shop.type];
  const steps = preview(Number(form.base) || 0, Number(form.max) || 0);
  const owed = Math.round((stats.cashbackSar + stats.commissionSar) * 100) / 100;

  return (
    <div className="rp-lists rp-offers-v2 rp-cashback rp-cashback-shop">
      <section className="ov-hero" aria-labelledby="cs-title">
        <div className="rp-container ov-hero-in">
          <nav className="cs-crumb" aria-label="مسار الصفحة"><Link href="/offers/cashback">كاش باك المحلات</Link> › لوحة المحل</nav>
          <h1 id="cs-title">{shop.nameAr}</h1>
          <p className="ov-hero-sub">{T.label}، {shop.district ? `${shop.district}، ` : ""}{shop.city}. <b className={`cs-status is-${shop.status}`} data-testid="text-shop-status">{STATUS[shop.status].label}</b></p>
        </div>
      </section>

      <div className="rp-container ov-body">
        {STATUS[shop.status].text && <p className="cb-note cb-note--warn" role="status">{STATUS[shop.status].text}</p>}
        <p className="cb-note" role="note">هذا الرابط هو مفتاح لوحتك: احفظه وما تشاركه إلا مع اللي يدير المحل معك.</p>

        {/* ---------------- the two numbers ---------------- */}
        <section className="cs-card" aria-labelledby="cs-num-h">
          <h2 id="cs-num-h">أرقامك</h2>
          <p>كل العملاء ياخذون نفس الكاش باك، ويزيد مع عدد فواتيرهم عندك خلال {terms.windowDays} يوم.</p>
          <form className="cb-form cs-numbers" onSubmit={save} data-testid="form-shop-numbers">
            <label>كاش باك البداية %<input required inputMode="decimal" dir="ltr" value={form.base} onChange={(e) => setForm({ ...form, base: e.target.value.replace(/[^\d.]/g, "") })} /></label>
            <label>أعلى كاش باك %<input required inputMode="decimal" dir="ltr" value={form.max} onChange={(e) => setForm({ ...form, max: e.target.value.replace(/[^\d.]/g, "") })} /></label>
            <label>أعلى كاش باك على الفاتورة (ريال)<input inputMode="decimal" dir="ltr" placeholder="بدون حد" value={form.cap} onChange={(e) => setForm({ ...form, cap: e.target.value.replace(/[^\d.]/g, "") })} /></label>
            <ol className="cb-steps cs-steps" aria-label="الكاش باك في كل مستوى">
              {view.levels.map((l, i) => (
                <li key={l.level}><b><Pct n={steps[i]} /></b><span>{l.nameAr}</span><small>من الفاتورة {l.from}</small></li>
              ))}
            </ol>
            <div className="cs-row">
              <button type="submit" className="cb-btn cb-btn--dark">احفظ الأرقام</button>
              {shop.status === "active" && <button type="button" className="cb-btn cb-btn--line" onClick={() => void pause(true)}>أوقف المحل مؤقتاً</button>}
              {shop.status === "paused" && <button type="button" className="cb-btn cb-btn--line" onClick={() => void pause(false)}>شغّل المحل</button>}
            </div>
            {note && <p className={`cb-note ${note.ok ? "cb-note--ok" : "cb-note--warn"}`} role="status">{note.text}</p>}
          </form>
        </section>

        {/* ---------------- the table code ---------------- */}
        {link && qr && (
          <section className="cs-card cs-qr" aria-labelledby="cs-qr-h">
            <div>
              <h2 id="cs-qr-h">باركود الطاولة</h2>
              <p>اطبعه وحطّه على الطاولات أو عند الكاشير. العميل يمسحه بجواله، يدفع، ويصوّر فاتورته. كذا نعرف إنه زبونك اللي جا من نفسه، وتدفع عليه العمولة العادية.</p>
              <div className="cs-row">
                <button type="button" className="cb-btn cb-btn--dark" onClick={() => window.print()}><Printer size={18} aria-hidden />اطبع الباركود</button>
                <button type="button" className="cb-btn cb-btn--line" onClick={() => { void navigator.clipboard?.writeText(link).then(() => setCopied(true)).catch(() => undefined); }}>
                  {copied ? <Check size={18} aria-hidden /> : <Copy size={18} aria-hidden />}{copied ? "انتسخ الرابط" : "انسخ الرابط"}
                </button>
              </div>
            </div>
            <div className="cs-print" data-testid="panel-shop-qr">
              <b>{shop.nameAr}</b>
              <svg viewBox={`0 0 ${qr.size} ${qr.size}`} role="img" aria-label={`باركود ${shop.nameAr} في ريال+`} shapeRendering="crispEdges"><rect width={qr.size} height={qr.size} fill="#fff" /><path d={qr.path} fill="#000" /></svg>
              <span>امسح، ادفع، وصوّر فاتورتك</span>
              <strong>كاش باك من <Pct n={shop.basePercent} />{shop.maxPercent > shop.basePercent && <> إلى <Pct n={shop.maxPercent} /></>} مع ريال+</strong>
            </div>
          </section>
        )}

        {/* ---------------- what came of it ---------------- */}
        <section className="cs-card" aria-labelledby="cs-stats-h">
          <h2 id="cs-stats-h">النتيجة</h2>
          <ul className="cs-stats" data-testid="list-shop-stats">
            <li className="is-main"><span>عملاء جبناهم لك</span><b>{formatNumber(stats.acquired)}</b><small>فعّلوا الكاش باك في ريال+ قبل ما يجونك</small></li>
            <li><span>زبائنك اللي سجّلوا</span><b>{formatNumber(stats.own)}</b><small>أول فاتورة لهم بدون تفعيل مسبق</small></li>
            <li><span>رجعوا مرة ثانية</span><b>{formatNumber(stats.returning)}</b><small>من {formatNumber(stats.customers)} عميل</small></li>
            <li><span>مبيعاتك عبر ريال+</span><b>{formatSAR(stats.salesSar)}</b><small>{stats.bills > 0 ? billsWord(stats.bills) : "ما فيه فواتير بعد"}</small></li>
            <li><span>كاش باك لعملائك</span><b>{formatSAR(stats.cashbackSar)}</b><small>يرجع لهم من فواتيرهم</small></li>
            <li><span>عمولة ريال+</span><b>{formatSAR(stats.commissionSar)}</b><small><Pct n={terms.commission.acquired} /> على أول فاتورة لعميل جبناه، و<Pct n={terms.commission.standard} /> على الباقي</small></li>
            <li><span>المجموع عليك</span><b>{formatSAR(owed)}</b><small>كاش باك وعمولة</small></li>
            <li><span>تكلفة العميل الجديد</span><b>{stats.costPerAcquiredSar == null ? "—" : formatSAR(stats.costPerAcquiredSar)}</b><small>كاش باك وعمولة أول فاتورة، لكل عميل جبناه</small></li>
          </ul>
          <p className="cs-fine">التحصيل والصرف ما بدأ بعد: هذي الأرقام كشف حساب، وما ينسحب منك شي الحين.</p>
        </section>

        {/* ---------------- every bill, with its evidence ---------------- */}
        <section className="cs-card" aria-labelledby="cs-bills-h">
          <h2 id="cs-bills-h">كشف الفواتير</h2>
          <p>كل فاتورة تتأكد لحالها بعد {terms.confirmDays} أيام. لو فاتورة مو من محلّك، اعترض عليها قبل كذا وتنشال.</p>
          {view.statement.length === 0 ? (
            <p className="cb-empty">ما فيه فواتير للحين. أول ما عميل يرفع فاتورة من محلّك تطلع هنا.</p>
          ) : (
            <ul className="cs-bills" data-testid="list-shop-bills">
              {view.statement.map((l) => (
                <li key={l.id} className={`is-${l.status}`}>
                  <div className="cs-bill-t">
                    <b>{formatSAR(l.amount)}</b>
                    <span>{timeOfDay(l.invoiceAt)}، عميل {l.customer}</span>
                  </div>
                  <div className="cs-bill-n">
                    <span>كاش باك <b>{formatSAR(l.cashbackSar)}</b> (<Pct n={l.cashbackPercent} />، {l.levelNameAr})</span>
                    <span>عمولة <b>{formatSAR(l.commissionSar)}</b> (<Pct n={l.commissionPercent} />)</span>
                  </div>
                  <p className="cs-bill-why">
                    {l.firstAtShop && l.source === "riyal" && l.activationAt
                      ? <>عميل جبناه لك: فعّل الكاش باك <span className="cs-nw">{timeOfDay(l.activationAt)}</span>، وفاتورته <span className="cs-nw">{timeOfDay(l.invoiceAt)}</span>.</>
                      : l.firstAtShop
                        ? "زبونك: أول فاتورة له عندك، بدون تفعيل قبل الزيارة."
                        : `فاتورته رقم ${l.visit} عندك خلال ${terms.windowDays} يوم.`}
                  </p>
                  <div className="cs-bill-s">
                    <i>{l.status === "confirmed" ? "مؤكدة" : l.status === "rejected" ? "مرفوضة، ما تنحسب" : "تنتظر التأكيد"}</i>
                    {l.canDispute && (asking === l.id ? (
                      <span className="cs-row">
                        <button type="button" className="cb-btn cb-btn--dark cb-btn--small" onClick={() => void dispute(l.id)}>أكّد: مو من فواتيري</button>
                        <button type="button" className="cb-btn cb-btn--line cb-btn--small" onClick={() => setAsking(null)}>تراجع</button>
                      </span>
                    ) : (
                      <button type="button" className="cb-link" onClick={() => setAsking(l.id)} data-testid={`dispute-${l.id}`}>مو من فواتيري</button>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="cs-card cs-terms" aria-labelledby="cs-terms-h">
          <h2 id="cs-terms-h">كيف نحسب</h2>
          <ul>
            <li>العميل اللي فعّل الكاش باك في ريال+ قبل فاتورته بـ{terms.leadMinutes} دقيقة أو أكثر، وما مسح باركود الطاولة قبل التفعيل، نحسبه عميل جبناه لك. عمولتنا على أول فاتورة له <Pct n={terms.commission.acquired} />.</li>
            <li>غيره زبونك، وعمولتنا <Pct n={terms.commission.standard} />. وكل الفواتير بعد الأولى عمولتها <Pct n={terms.commission.standard} />.</li>
            <li>كاش باك العميل واحد في الحالتين. يزيد بس مع عدد فواتيره عندك خلال {terms.windowDays} يوم.</li>
            <li>الفاتورة تنقبل مرة وحدة، وخلال 3 أيام من تاريخها، وبرقمك الضريبي {shop.vatNumber ? <bdi dir="ltr">{shop.vatNumber}</bdi> : ""} فقط.</li>
          </ul>
        </section>
      </div>
    </div>
  );
}
