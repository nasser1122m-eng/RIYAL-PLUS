import { Link } from "wouter";
import { ArrowRight, BadgePercent, Bell, BellOff, ChevronLeft, Clock, Mail, Megaphone, ReceiptText } from "lucide-react";
import type { LucideIcon } from "lucide-react";

import "./account-view.css";

/**
 * «التنبيهات» (28 Nov 2026, the owner: «يظهر لي كذا، عدّله»): his alerts in the new look, in place of the old account
 * frame with its tabs and its table. The way back to «حسابي», his alerts as a list (newest first, as the account
 * gives them), then the one switch for the weekly email. This part only draws; pages/account/alerts.tsx brings them.
 */
export interface AlertItem {
  id: string;
  kind: "offer" | "ending" | "fee" | "note";
  kindLabel: string;
  title: string;
  body: string;
  /** «28 نوفمبر 2026». */
  date: string;
  href: string | null;
}

const ICON: Record<AlertItem["kind"], LucideIcon> = { offer: BadgePercent, ending: Clock, fee: ReceiptText, note: Megaphone };

export interface AlertsViewProps {
  /** null while they are being read. */
  alerts: AlertItem[] | null;
  failed: boolean;
  /** The server's reply number for the failed read (401, 500…), shown small so the cause can be told; null when unknown. */
  failCode: number | null;
  onRetry(): void;
  /** The weekly email: null while it is being read. */
  weekly: boolean | null;
  weeklyEmail: string;
  weeklyBusy: boolean;
  weeklyFailed: boolean;
  onWeekly(on: boolean): void;
}

export function AlertsView(p: AlertsViewProps) {
  return (
    <div className="acct" data-testid="alerts-page">
      <Link href="/account" className="acct-back" data-testid="link-alerts-back"><ArrowRight aria-hidden /> حسابي</Link>

      <section className="acct-card" data-testid="alerts-list">
        <header className="acct-card-head">
          <span className="acct-card-icon" aria-hidden><Bell /></span>
          <div>
            <h2>تنبيهاتي</h2>
            <p>اللي تغيّر على بطاقاتك وعروضك.</p>
          </div>
        </header>
        {p.failed ? (
          <div className="acct-empty" role="alert">
            <BellOff aria-hidden />
            <b>ما قدرنا نجيب تنبيهاتك</b>
            <span>جرّب مرة ثانية بعد شوي.</span>
            {p.failCode ? <small className="acct-code" data-testid="alerts-fail-code">رمز الخطأ: <bdi dir="ltr">{p.failCode}</bdi></small> : null}
            <button type="button" className="acct-ghost" onClick={p.onRetry} data-testid="button-alerts-retry">جرّب مرة ثانية</button>
          </div>
        ) : p.alerts === null ? (
          <div className="acct-loading" role="status" aria-label="نجيب تنبيهاتك"><i /><i /><i /></div>
        ) : p.alerts.length === 0 ? (
          <div className="acct-empty">
            <Bell aria-hidden />
            <b>ما عندك تنبيهات الحين</b>
            <span>لما ينزل عرض على بطاقة من بطاقاتك، أو تتغير رسومها، تلقاه هنا.</span>
            <Link href="/my-wallet" className="acct-ghost">افتح محفظتي</Link>
          </div>
        ) : (
          <ul className="acct-alerts">
            {p.alerts.map((a) => {
              const Icon = ICON[a.kind];
              return (
                <li key={a.id} data-testid={`alert-${a.id}`}>
                  <span className={`acct-alert-icon is-${a.kind}`} aria-hidden><Icon /></span>
                  <span className="acct-alert-text">
                    <small>{a.kindLabel} · {a.date}</small>
                    <b>{a.title}</b>
                    {a.body ? <span>{a.body}</span> : null}
                  </span>
                  {a.href ? <Link href={a.href} className="acct-step-go">افتح <ChevronLeft aria-hidden /></Link> : null}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="acct-card" data-testid="alerts-weekly">
        <header className="acct-card-head">
          <span className="acct-card-icon" aria-hidden><Mail /></span>
          <div>
            <h2>الملخص الأسبوعي</h2>
            <p>رسالة واحدة بالبريد كل خميس.</p>
          </div>
        </header>
        <div className="acct-switch-row">
          <span className="acct-switch-icon" aria-hidden><Mail /></span>
          <span className="acct-switch-text">
            <b id="acct-weekly">أرسل لي عروض بطاقاتي كل أسبوع</b>
            <small>العروض الجديدة على بطاقاتك، واللي ينتهي خلال 7 أيام، وتغيّر الرسوم. ما نرسلها في أسبوع بدون جديد، وتلغيها بضغطة من أي رسالة.{p.weeklyEmail ? <> توصل على <bdi dir="ltr">{p.weeklyEmail}</bdi>.</> : null}</small>
          </span>
          <button type="button" role="switch" aria-checked={!!p.weekly} aria-labelledby="acct-weekly" className={`acct-switch${p.weekly ? " is-on" : ""}`} disabled={p.weekly === null || p.weeklyBusy} onClick={() => p.onWeekly(!p.weekly)} data-testid="switch-alerts-weekly">
            <i aria-hidden />
          </button>
        </div>
        {p.weeklyFailed ? <p className="acct-bad" role="alert">ما قدرنا نحفظ اختيارك، جرّب مرة ثانية.</p> : null}
        <Link href="/privacy#email" className="acct-link">وش نحفظ عشان الرسالة <ChevronLeft aria-hidden /></Link>
      </section>
    </div>
  );
}
