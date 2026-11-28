import { useEffect, useState, type FormEvent } from "react";
import { Link } from "wouter";
import { Bell, BellRing, Check, ChevronLeft, Eye, EyeOff, KeyRound, Lock, LogOut, Mail, Phone, ShieldCheck, UserRound } from "lucide-react";

import "./account-view.css";

/**
 * «حسابي» (28 Nov 2026, the owner): his account on one page. His details (name, email, and a mobile number if he
 * wants to give one), then one switch: alerts for offers on the cards he has registered. Then the way out.
 *
 * This part only draws; pages/account/index.tsx brings the account and saves to it.
 */
/** One step of his path, for «اكتمال ملفك». */
export interface AccountStep {
  key: string;
  label: string;
  /** What is there once it is done, or what it asks of him while it is not. */
  line: string;
  done: boolean;
  href: string;
}

export interface AccountViewProps {
  /** His path, in order; empty hides «اكتمال ملفك». */
  steps: AccountStep[];
  /** Whether the account has a password (one made through Google has none until he sets it). */
  hasPassword: boolean;
  passwordBusy: boolean;
  passwordDone: boolean;
  /** What went wrong with the last try, in his words; null when nothing did. */
  passwordError: string | null;
  onPassword(current: string, next: string): void;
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
  deleting: boolean;
  /** Why the last try to delete failed, in his words; null when it did not. */
  deleteError: string | null;
  onDelete(): void;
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

      <PasswordCard has={p.hasPassword} busy={p.passwordBusy} done={p.passwordDone} error={p.passwordError} onSave={p.onPassword} />

      {/* 28 Nov 2026 (the owner): under his details and his password, and before the way out. */}
      {p.steps.length > 0 ? <Progress steps={p.steps} /> : null}

      <button type="button" className="acct-out" onClick={p.onSignOut} data-testid="button-account-sign-out"><LogOut aria-hidden /> تسجيل الخروج</button>

      <DeleteCard busy={p.deleting} error={p.deleteError} onDelete={p.onDelete} />
    </div>
  );
}

/** «اكتمال ملفك»: where he is on his path, and one button to the first step he has not done. */
/**
 * «احذف حسابي» (28 Nov 2026, the owner). Quiet, under the way out: one line that opens what will go, and the button
 * works only after he types the word himself, so a slip of the thumb deletes nothing.
 */
const DELETE_WORD = "احذف";
function DeleteCard({ busy, error, onDelete }: { busy: boolean; error: string | null; onDelete(): void }) {
  const [open, setOpen] = useState(false);
  const [word, setWord] = useState("");
  if (!open)
    return (
      <button type="button" className="acct-del-open" onClick={() => setOpen(true)} data-testid="button-account-delete-open">
        احذف حسابي وبياناتي
      </button>
    );
  return (
    <section className="acct-card acct-del" aria-labelledby="acct-del-t" data-testid="account-delete">
      <h2 id="acct-del-t">حذف الحساب نهائياً</h2>
      <p>ينحذف من عندنا، وما نقدر نرجّعه:</p>
      <ul>
        <li>بطاقاتك وأجوبة صرفك</li>
        <li>التزاماتك ومواعيدها</li>
        <li>ميزانيتك وعملياتك في «صرفي»</li>
        <li>اسمك وبريدك وتنبيهاتك وتسجيل دخولك</li>
      </ul>
      <label className="acct-field">
        <span>للتأكيد اكتب: {DELETE_WORD}</span>
        <input className="acct-input" value={word} onChange={(e) => setWord(e.target.value)} autoComplete="off" data-testid="input-account-delete-word" />
      </label>
      {error ? <p className="acct-bad" role="alert">{error}</p> : null}
      <div className="acct-del-actions">
        <button type="button" className="acct-del-go" disabled={busy || word.trim() !== DELETE_WORD} onClick={onDelete} data-testid="button-account-delete">
          {busy ? "نحذف…" : "احذف حسابي نهائياً"}
        </button>
        <button type="button" className="acct-ghost" disabled={busy} onClick={() => (setOpen(false), setWord(""))} data-testid="button-account-delete-cancel">
          تراجع
        </button>
      </div>
    </section>
  );
}

function Progress({ steps }: { steps: AccountStep[] }) {
  const done = steps.filter((x) => x.done).length;
  const next = steps.find((x) => !x.done) ?? null;
  const share = Math.round((done / steps.length) * 100);
  const R = 26;
  const around = 2 * Math.PI * R;
  return (
    <section className="acct-card" data-testid="account-progress">
      <header className="acct-progress-head">
        <span className="acct-ring" role="img" aria-label={`اكتمل ${done} من ${steps.length}`}>
          <svg viewBox="0 0 64 64" aria-hidden>
            <circle cx="32" cy="32" r={R} className="acct-ring-track" />
            <circle cx="32" cy="32" r={R} className="acct-ring-fill" strokeDasharray={`${((done / steps.length) * around).toFixed(1)} ${around.toFixed(1)}`} transform="rotate(-90 32 32)" />
          </svg>
          <b>{share}%</b>
        </span>
        <div>
          <h2>اكتمال ملفك</h2>
          <p>{next ? `كمّلت ${done} من ${steps.length}. باقي لك «${next.label}».` : "ملفك كامل. كل شي في مكانه."}</p>
        </div>
      </header>
      <ol className="acct-steps">
        {steps.map((x, i) => (
          <li key={x.key} className={x.done ? "is-done" : x === next ? "is-next" : undefined}>
            <span className="acct-step-mark" aria-hidden>{x.done ? <Check /> : i + 1}</span>
            <span className="acct-step-text">
              <b>{x.label}</b>
              <small>{x.line}</small>
            </span>
            <Link href={x.href} className="acct-step-go" data-testid={`link-account-step-${x.key}`}>{x.done ? "افتح" : "كمّل"} <ChevronLeft aria-hidden /></Link>
          </li>
        ))}
      </ol>
      {next ? <Link href={next.href} className="acct-btn acct-btn-wide" data-testid="link-account-next">كمّل «{next.label}»</Link> : null}
    </section>
  );
}

/** «كلمة المرور»: closed until he asks; then the one he has, the new one twice, and what a good one needs. */
function PasswordCard({ has, busy, done, error, onSave }: { has: boolean; busy: boolean; done: boolean; error: string | null; onSave(current: string, next: string): void }) {
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [show, setShow] = useState(false);
  const [tried, setTried] = useState(false);
  useEffect(() => {
    if (!done) return;
    setOpen(false);
    setCurrent("");
    setNext("");
    setAgain("");
    setTried(false);
  }, [done]);
  const long = next.length >= 8;
  const same = next !== "" && next === again;
  const ok = long && same && (!has || current !== "");
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (ok) onSave(current, next);
  };
  const kind = show ? "text" : "password";
  return (
    <section className="acct-card" data-testid="account-password">
      <header className="acct-card-head acct-card-head--action">
        <span className="acct-card-icon" aria-hidden><KeyRound /></span>
        <div>
          <h2>كلمة المرور</h2>
          <p>{has ? "غيّرها متى ما حبيت." : "حسابك بدون كلمة مرور. تقدر تضيف وحدة."}</p>
        </div>
        {!open ? <button type="button" className="acct-ghost" onClick={() => setOpen(true)} data-testid="button-account-password-open">{has ? "غيّرها" : "أضف"}</button> : null}
      </header>
      {done && !open ? <p className="acct-ok" role="status"><Check aria-hidden /> تغيّرت كلمة المرور</p> : null}
      {open ? (
        <form className="acct-pw" onSubmit={submit} noValidate>
          {has ? (
            <label className="acct-field">
              <span>كلمة المرور الحالية</span>
              <span className="acct-input"><Lock aria-hidden /><input type={kind} value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" dir="ltr" data-testid="input-account-password-current" /></span>
            </label>
          ) : null}
          <label className="acct-field">
            <span>كلمة المرور الجديدة</span>
            <span className="acct-input"><KeyRound aria-hidden /><input type={kind} value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" dir="ltr" data-testid="input-account-password-new" />
              <button type="button" className="acct-eye" onClick={() => setShow((v) => !v)} aria-label={show ? "أخفِ كلمة المرور" : "أظهر كلمة المرور"} aria-pressed={show}>{show ? <EyeOff aria-hidden /> : <Eye aria-hidden />}</button>
            </span>
          </label>
          <label className="acct-field">
            <span>اكتبها مرة ثانية</span>
            <span className="acct-input"><KeyRound aria-hidden /><input type={kind} value={again} onChange={(e) => setAgain(e.target.value)} autoComplete="new-password" dir="ltr" data-testid="input-account-password-again" /></span>
          </label>
          <ul className="acct-rules" aria-label="شروط كلمة المرور">
            <li className={long ? "is-met" : undefined}><Check aria-hidden /> 8 خانات أو أكثر</li>
            <li className={same ? "is-met" : undefined}><Check aria-hidden /> الكلمتين متطابقتين</li>
          </ul>
          {tried && !ok ? <p className="acct-bad" role="alert">{has && current === "" ? "اكتب كلمة المرور الحالية." : !long ? "كلمة المرور الجديدة أقصر من 8 خانات." : "الكلمتين مو متطابقتين."}</p> : null}
          {error ? <p className="acct-bad" role="alert">{error}</p> : null}
          <div className="acct-save">
            <button type="submit" className="acct-btn" disabled={busy} data-testid="button-account-password-save">{busy ? "نحفظ…" : "احفظ كلمة المرور"}</button>
            <button type="button" className="acct-ghost" onClick={() => setOpen(false)}>إلغاء</button>
          </div>
        </form>
      ) : null}
    </section>
  );
}
