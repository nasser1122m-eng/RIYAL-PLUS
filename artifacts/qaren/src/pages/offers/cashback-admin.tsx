import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link } from "wouter";
import { TYPE_OF, cb, messageOf, timeOfDay, type ShopType } from "@/lib/cashback-api";
import { formatPercent, formatSAR } from "@/lib/format";
import { usePageMeta } from "@/lib/page-meta";
import "@/components/rp/lists.css";
import "@/components/rp/offers-v2.css";
import "@/components/rp/cashback.css";

type Status = "pending" | "active" | "paused" | "rejected";
interface AdminShop {
  id: number; nameAr: string; type: ShopType; city: string; district: string | null; vatNumber: string | null; basePercent: number; maxPercent: number;
  maxCashback: number | null; status: Status; contactName: string | null; phone: string | null; shopKey: string | null; tableCode: string | null; createdAt: string;
}
interface AdminRequest { kind: string; shopName: string; type: string | null; city: string | null; district: string | null; contactName: string | null; phone: string | null; createdAt: string }
interface AdminView { shops: AdminShop[]; requests: AdminRequest[] }

const KEY = "rp-cashback-admin";
const STATUS_AR: Record<Status, string> = { pending: "بانتظار التفعيل", active: "شغّال", paused: "موقوف", rejected: "مرفوض" };
const readKey = () => {
  try {
    return sessionStorage.getItem(KEY) ?? "";
  } catch {
    return "";
  }
};

/** Riyal+'s own page: approve the shops that signed up, and see what visitors and owners asked for. */
export default function CashbackAdminPage() {
  usePageMeta({ title: "إدارة كاش باك المحلات", description: "تفعيل المحلات ومتابعة الطلبات.", noindex: true });
  const [key, setKey] = useState(readKey);
  const [typed, setTyped] = useState("");
  const [view, setView] = useState<AdminView | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const load = useCallback(async (k: string) => {
    try {
      setView(await cb<AdminView>("admin", { account: null, admin: k }));
      setNote(null);
      try {
        sessionStorage.setItem(KEY, k);
      } catch {
        // the key then lasts for this page only
      }
      setKey(k);
    } catch (e) {
      setView(null);
      setNote(messageOf(e));
    }
  }, []);
  useEffect(() => {
    if (key) void load(key);
  }, [key, load]);

  const enter = (e: FormEvent) => {
    e.preventDefault();
    void load(typed.trim());
  };
  const setStatus = async (id: number, status: Status) => {
    try {
      setView(await cb<AdminView>(`admin/shops/${id}`, { account: null, admin: key, body: { status } }));
    } catch (e) {
      setNote(messageOf(e));
    }
  };

  return (
    <div className="rp-lists rp-offers-v2 rp-cashback rp-cashback-shop">
      <section className="ov-hero" aria-labelledby="ca-title">
        <div className="rp-container ov-hero-in">
          <nav className="cs-crumb" aria-label="مسار الصفحة"><Link href="/offers/cashback">كاش باك المحلات</Link> › الإدارة</nav>
          <h1 id="ca-title">إدارة كاش باك المحلات</h1>
        </div>
      </section>
      <div className="rp-container ov-body">
        {note && <p className="cb-note cb-note--warn" role="alert">{note}</p>}
        {!view ? (
          <form className="cb-form cs-card" onSubmit={enter} data-testid="form-admin-key">
            <label>مفتاح الإدارة<input type="password" value={typed} onChange={(e) => setTyped(e.target.value)} dir="ltr" autoComplete="off" /></label>
            <p className="cs-fine">المفتاح هو قيمة CASHBACK_ADMIN_KEY في إعدادات الاستضافة. بدونه ما أحد يدخل هذي الصفحة.</p>
            <button type="submit" className="cb-btn cb-btn--dark" disabled={typed.trim().length < 16}>ادخل</button>
          </form>
        ) : (
          <>
            <section className="cs-card" aria-labelledby="ca-shops-h">
              <h2 id="ca-shops-h">المحلات ({view.shops.length})</h2>
              {view.shops.length === 0 ? (
                <p className="cb-empty">ما سجّل أي محل للحين.</p>
              ) : (
                <ul className="cs-bills" data-testid="list-admin-shops">
                  {view.shops.map((s) => (
                    <li key={s.id} className={`is-${s.status === "active" ? "confirmed" : s.status}`}>
                      <div className="cs-bill-t">
                        <b>{s.nameAr}</b>
                        <span>{TYPE_OF[s.type]?.label ?? s.type}، {s.district ? `${s.district}، ` : ""}{s.city}، سجّل {timeOfDay(s.createdAt)}</span>
                      </div>
                      <div className="cs-bill-n">
                        <span>كاش باك <b><bdi dir="ltr">{formatPercent(s.basePercent)}</bdi></b> إلى <b><bdi dir="ltr">{formatPercent(s.maxPercent)}</bdi></b>{s.maxCashback != null ? `، حد الفاتورة ${formatSAR(s.maxCashback)}` : ""}</span>
                        <span>الرقم الضريبي <bdi dir="ltr">{s.vatNumber ?? "—"}</bdi></span>
                        <span>{s.contactName ?? "—"}، <bdi dir="ltr">{s.phone ?? "—"}</bdi></span>
                      </div>
                      <div className="cs-bill-s">
                        <i>{STATUS_AR[s.status]}</i>
                        <span className="cs-row">
                          {s.status !== "active" && <button type="button" className="cb-btn cb-btn--dark cb-btn--small" onClick={() => void setStatus(s.id, "active")} data-testid={`approve-${s.id}`}>فعّل</button>}
                          {s.status === "active" && <button type="button" className="cb-btn cb-btn--line cb-btn--small" onClick={() => void setStatus(s.id, "paused")}>أوقف</button>}
                          {s.status === "pending" && <button type="button" className="cb-btn cb-btn--line cb-btn--small" onClick={() => void setStatus(s.id, "rejected")}>ارفض</button>}
                          {s.shopKey && <Link href={`/offers/cashback/shop/${s.shopKey}`} className="cb-link">لوحة المحل</Link>}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="cs-card" aria-labelledby="ca-req-h">
              <h2 id="ca-req-h">ترشيحات الزوار وطلبات أصحاب المحلات ({view.requests.length})</h2>
              {view.requests.length === 0 ? (
                <p className="cb-empty">ما فيه طلبات للحين.</p>
              ) : (
                <ul className="cs-bills">
                  {view.requests.map((r, i) => (
                    <li key={i}>
                      <div className="cs-bill-t">
                        <b>{r.shopName}</b>
                        <span>{r.kind === "nomination" ? "ترشيح زائر" : "طلب صاحب محل"}، {r.district ? `${r.district}، ` : ""}{r.city ?? ""}، {timeOfDay(r.createdAt)}</span>
                      </div>
                      {(r.contactName || r.phone) && <div className="cs-bill-n"><span>{r.contactName ?? ""} <bdi dir="ltr">{r.phone ?? ""}</bdi></span></div>}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  );
}
