import { useEffect, useState, type FormEvent } from "react";
import { Link } from "wouter";
import { Bell, BellRing, Check, ChevronLeft, Lock, LogOut, Mail, Phone, ShieldCheck, UserRound } from "lucide-react";

import "./account-view.css";

/**
 * «حسابي» (28 Nov 2026, the owner): his account on one page. His details (name, email, and a mobile number if he
 * wants to give one), then one switch: alerts for offers on the cards he has registered. Then the way out.
 *
 * This part only draws; pages/account/index.tsx brings the account and saves to it.
 */
export interface AccountViewProps {
  name: string;
  email: string;
  phone: string;
  /** «نوفمبر 2026»; empty when unknown. */
  since: string;
  /** Alerts for offers on his cards; null while it is being read. */
  notify: boolean | null;
  notifyBusy: boolean;
  notifyFailed: boolean;
  saving: boolean;
  saved: boolean;
  saveFailed: boolean;
  onSave(name: string, phone: string): void;
  onNotify(on: boolean): void;
  onSignOut(): void;
}

/** A Saudi mobile number, or any international one with its «+»; empty is fine, the number is optional. */
export function cleanPhone(raw: string): string | null {
  const digits = raw.replace(/[\s\-()]/g, "").replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
  if (digits === "") return "";
  if (/^05\d{8}$/.test(digits)) return digits;
  if (/^\+\d{8,15}$/.test(digits)) return digits;
  return null;
}

export function AccountView(p: AccountViewProps) {
  const [name, setName] = useState(p.name);
  const [phone, setPhone] = useState(p.phone);
  const [phoneBad, setPhoneBad] = useState(false);
  useEffect(() => setName(p.name), [p.name]);
  useEffect(() => setPhone(p.phone), [p.phone]);
  const changed = name.trim() !== p.name.trim() || phone.trim() !== p.phone.trim();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const tidy = cleanPhone(phone);
    if (tidy === null) return setPhoneBad(true);
    setPhoneBad(false);
    p.onSave(name.trim(), tidy);
  };
  const first = (p.name.trim() || p.email.trim() || "ر").slice(0, 1).toUpperCase();
  return (
    <div className="acct" data-testid="account-page">
      <section className="acct-plate" aria-label="حسابي">
        <span className="acct-avatar" aria-hidden>{first}</span>
        <div className="acct-who">
          <p className="acct-name" data-testid="account-name">{p.name.trim() || "عضو ريال+"}</p>
          <p className="acct-mail" dir="ltr" data-testid="account-email">{p.email}</p>
          {p.since ? <small>عضو من {p.since}</small> : null}
        </div>
      </section>

      <form className="acct-card" onSubmit={submit} noValidate data-testid="account-details">
        <header className="acct-card-head">
          <span className="acct-card-icon" aria-hidden><UserRound /></span>
          <div>
            <h2>معلومات الحساب</h2>
            <p>اسمك وبريدك، ورقم جوالك إذا حبيت.</p>
          </div>
        </header>
        <label className="acct-field">
          <span>الاسم</span>
          <span className="acct-input"><UserRound aria-hidden /><input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} autoComplete="name" placeholder="اسمك" data-testid="input-account-name" /></span>
        </label>
        <label className="acct-field">
          <span>البريد الإلكتروني</span>
          <span className="acct-input is-locked"><Mail aria-hidden /><input value={p.email} readOnly dir="ltr" data-testid="input-account-email" /><Lock aria-hidden /></span>
          <small>هذا بريد الدخول، ما يتغير من هنا.</small>
        </label>
        <label className="acct-field">
          <span>رقم الجوال <em>اختياري</em></span>
          <span className={`acct-input${phoneBad ? " is-bad" : ""}`}><Phone aria-hidden /><input value={phone} onChange={(e) => { setPhone(e.target.value); setPhoneBad(false); }} inputMode="tel" dir="ltr" autoComplete="tel" placeholder="05XXXXXXXX" maxLength={20} aria-invalid={phoneBad} data-testid="input-account-phone" /></span>
          {phoneBad ? <small className="acct-bad" role="alert">اكتب الرقم مثل 05XXXXXXXX، أو اتركه فاضي.</small> : null}
        </label>
        {/* 28 Nov 2026 (the owner): no line under the number; one plain promise for all his details instead. */}
        <p className="acct-promise" data-testid="account-promise">
          <ShieldCheck aria-hidden />
          <span>بياناتك لن تتم مشاركتها: ما نبيعها ولا نرسلها لأي بنك أو شركة. <Link href="/privacy">سياسة الخصوصية</Link></span>
        </p>
        <div className="acct-save">
          <button type="submit" className="acct-btn" disabled={!changed || p.saving} data-testid="button-account-save">{p.saving ? "نحفظ…" : "احفظ"}</button>
          {p.saved && !changed ? <span className="acct-ok" role="status"><Check aria-hidden /> انحفظ</span> : null}
          {p.saveFailed ? <span className="acct-bad" role="alert">ما قدرنا نحفظ، جرّب مرة ثانية.</span> : null}
        </div>
      </form>

      <section className="acct-card" data-testid="account-alerts">
        <header className="acct-card-head">
          <span className="acct-card-icon" aria-hidden><Bell /></span>
          <div>
            <h2>التنبيهات</h2>
            <p>تختار وش يوصلك.</p>
          </div>
        </header>
        <div className="acct-switch-row">
          <span className="acct-switch-icon" aria-hidden><BellRing /></span>
          <span className="acct-switch-text">
            <b id="acct-notify">عروض بطاقاتي</b>
            <small>ننبّهك لما ينزل عرض جديد على بطاقة من بطاقاتك المسجّلة.</small>
          </span>
          <button type="button" role="switch" aria-checked={!!p.notify} aria-labelledby="acct-notify" className={`acct-switch${p.notify ? " is-on" : ""}`} disabled={p.notify === null || p.notifyBusy} onClick={() => p.onNotify(!p.notify)} data-testid="switch-account-offers">
            <i aria-hidden />
          </button>
        </div>
        {p.notifyFailed ? <p className="acct-bad" role="alert">ما قدرنا نحفظ اختيارك، جرّب مرة ثانية.</p> : null}
        <Link href="/account/alerts" className="acct-link" data-testid="link-account-alerts">شوف تنبيهاتي <ChevronLeft aria-hidden /></Link>
      </section>

      <button type="button" className="acct-out" onClick={p.onSignOut} data-testid="button-account-sign-out"><LogOut aria-hidden /> تسجيل الخروج</button>
    </div>
  );
}
