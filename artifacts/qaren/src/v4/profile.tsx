import { useMemo, type CSSProperties } from "react";
import { Link } from "wouter";
import { Check, Download, Lock, Plus, User, X } from "lucide-react";
import { useListCards } from "@workspace/api-client-react";
import { useHoldings } from "@/components/rp/wallet-phone";
import { SIGN_IN_OPEN, V4App } from "@/v4/chrome";
import { useAuth } from "@/lib/auth";
import { activeFirst, loadCommit } from "@/lib/commitments";
import { loadDaily } from "@/lib/daily";
import { heldMada, madaCards } from "@/lib/mada";
import { effectiveTotal, loadAsked, loadChoice, walletRoles } from "@/lib/my-wallet";
import { usePageMeta } from "@/lib/page-meta";
import "@/v4/v4.css";

/**
 * V4 «حسابي» (5 Dec 2026, the owner: «redesign all the remaining pages please exactly same as figma»): the profile
 * screen of the V4 page in Figma (frame 67:4880, phone 67:6785), block for block, saying only what is true of this
 * visitor. The drawing is of a member with a name, a phone, an email and notices; the site today keeps a visitor's
 * answers on his own device and asks for none of those, so:
 *  - the identity card says he is a visitor without an account, and counts what he keeps here (cards, commitments,
 *    purchases). Where sign-in is open it offers it; where it is not, it says «الحسابات قريباً» as the site does;
 *  - «بطاقاتي» are the cards he ticked, by name and picture, each with its part in his wallet (the engine's guide);
 *  - «معلوماتي» says that none of the four is kept without an account;
 *  - «التنبيهات» and «English» are drawn and not open yet;
 *  - «نزّل بياناتي» hands him what this browser keeps for the site, as a file. Nothing here deletes anything: the
 *    site's rules for when a visitor's try is cleared (lib/guest.ts) are not this page's to change.
 */
const css = (vars: Record<string, string | number>) => vars as CSSProperties;
/** What the site keeps in this browser for a visitor, by its own keys. */
const KEPT = ["rp-my-wallet", "rp-commitments", "rp-daily", "rp-deals"];

export default function V4Profile() {
  usePageMeta({ title: "حسابي", description: "بياناتك وبطاقاتك وتنبيهاتك في مكان واحد.", noindex: true });
  const { isSignedIn } = useAuth();
  const wallet = useMemo(loadChoice, []);
  const asked = useMemo(loadAsked, []);
  const commits = useMemo(() => activeFirst(loadCommit().items), []);
  const txs = useMemo(() => loadDaily().txs, []);
  const { data: catalogue = [] } = useListCards({ limit: 250 });
  const { reply } = useHoldings(asked ? wallet.ids : [], effectiveTotal(wallet), wallet.amounts, wallet.pref, false, false, wallet.compare === "islamic", wallet.cards === "own");
  const roles = useMemo(() => walletRoles(reply?.holdings?.guide ?? []), [reply]);
  const mine = useMemo(() => [
    ...wallet.ids.flatMap((id) => { const c = catalogue.find((x) => x.id === id); return c ? [{ key: String(id), card: c, line: roles.get(id)?.labelAr ?? (reply ? "بدون دور على صرفك" : "") }] : []; }),
    ...heldMada(wallet.mada, madaCards(catalogue)).map((c) => ({ key: `mada-${c.bank.slug}`, card: c, line: "مدى: بدون مكافآت" })),
  ], [wallet, catalogue, roles, reply]);

  const download = () => {
    const out: Record<string, unknown> = {};
    for (const k of KEPT) { try { const v = window.localStorage.getItem(k); if (v != null) out[k] = JSON.parse(v); } catch { /* an item that cannot be read is left out */ } }
    const url = URL.createObjectURL(new Blob([JSON.stringify(out, null, 2)], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url; a.download = "riyal-plus-my-data.json";
    document.body.appendChild(a); a.click(); a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 2000);
  };

  return (
    <V4App current="profile" title="حسابي" testId="v4-profile">
      <header className="v4-page-head">
        <div>
          <h1 className="v4-h1">حسابي</h1>
          <p className="v4-dek">بياناتك وبطاقاتك وتنبيهاتك في مكان واحد.</p>
        </div>
        {SIGN_IN_OPEN && isSignedIn && <Link href="/account?edit=1" className="v4-btn v4-btn--second" data-testid="v4-profile-link-account">إعدادات الحساب</Link>}
      </header>

      <section className="v4-mod v4-ident" data-testid="v4-profile-ident" aria-label="من أنت عندنا">
        <span className="v4-avatar v4-avatar--xl" aria-hidden><User /></span>
        <div className="v4-row-main">
          <b>{isSignedIn ? "عضو" : "زائر"}</b>
          <span className="v4-small">{isSignedIn ? "بطاقاتك في حسابك؛ التزاماتك وصرفك على هذا الجهاز." : "بدون حساب: إجاباتك محفوظة على هذا الجهاز فقط."}</span>
        </div>
        <dl className="v4-ident-stats">
          <div><dd className="v4-num">{mine.length}</dd><dt>بطاقات</dt></div>
          <div><dd className="v4-num">{commits.length}</dd><dt>التزامات</dt></div>
          <div><dd className="v4-num">{txs.length}</dd><dt>عمليات مسجّلة</dt></div>
        </dl>
        {SIGN_IN_OPEN ? (!isSignedIn && <Link href="/sign-in" className="v4-btn v4-btn--second" data-testid="v4-profile-link-signin">سجّل دخولك</Link>) : <span className="v4-tag" data-testid="v4-profile-soon">الحسابات قريباً</span>}
      </section>

      <div className="v4-prof">
        <div className="v4-prof-a">
          <section className="v4-mod v4-mycards" data-testid="v4-profile-cards" aria-labelledby="v4-mycards-title">
            <div className="v4-plan2-top"><h2 id="v4-mycards-title" className="v4-h3">بطاقاتي</h2><Link href="/v4/cards" className="v4-btn v4-btn--ghost" data-testid="v4-profile-link-add"><Plus aria-hidden />{mine.length ? "غيّر بطاقاتي" : "أضف بطاقة"}</Link></div>
            {mine.length === 0 ? (
              <p className="v4-small" data-testid="v4-profile-cards-none">ما أضفت بطاقة بعد.</p>
            ) : (
              <ul className="v4-mycards-list">
                {mine.map((m) => (
                  <li key={m.key} data-testid={`v4-profile-card-${m.key}`}>
                    {m.card.imageUrl ? <img src={m.card.imageUrl} alt="" loading="lazy" decoding="async" /> : <i style={css({ "--bank": m.card.cardArtColor || "var(--v4-ink)" })} aria-hidden />}
                    <span className="v4-row-main"><b>{m.card.nameAr}</b>{m.line && <span className="v4-small">{m.line}</span>}</span>
                  </li>
                ))}
              </ul>
            )}
            <p className="v4-small v4-lockline"><Lock aria-hidden />نحفظ اسم البطاقة فقط، بدون أرقام.</p>
          </section>

          <section className="v4-mod v4-fields" data-testid="v4-profile-info" aria-labelledby="v4-info-title">
            <h2 id="v4-info-title" className="v4-h3">معلوماتي</h2>
            <dl>
              {["الاسم", "الجوال", "البريد", "الحي"].map((k) => <div key={k}><dt>{k}</dt><dd>{isSignedIn ? "في إعدادات الحساب" : "ما نحفظه بدون حساب"}</dd></div>)}
            </dl>
          </section>

          <section className="v4-mod v4-fields" data-testid="v4-profile-alerts" aria-labelledby="v4-alerts-title">
            <h2 id="v4-alerts-title" className="v4-h3">التنبيهات</h2>
            <ul className="v4-alerts">
              {[["تقرير أول كل شهر", "كم ضاع عليك ووين"], ["قبل تجديد الاشتراكات", "بثلاث أيام"], ["بطاقة أو باقة أنسب", "إذا ظهر خيار أفضل لصرفك"], ["عروض المتاجر القريبة", "كاش باك جديد في حيّك"]].map(([t, s]) => (
                <li key={t}><span className="v4-row-main"><b>{t}</b><span className="v4-small">{s}</span></span><span className="v4-tag">قريباً</span></li>
              ))}
            </ul>
          </section>
        </div>

        <div className="v4-prof-b">
          <section className="v4-yourdata v4-on-ink v4-plus" data-testid="v4-profile-data" aria-labelledby="v4-data-title">
            <div><h2 id="v4-data-title" className="v4-h3">بياناتك عندنا</h2><p className="v4-small">نحتاج القليل عشان نحسب لك، والباقي ما نطلبه أصلاً.</p></div>
            <ul>
              {["أسماء بطاقاتك", "الالتزامات اللي أدخلتها", "مشترياتك اللي سجّلتها"].map((t) => <li key={t}><Check aria-hidden />{t}</li>)}
            </ul>
            <ul className="v4-yourdata-no">
              {["أرقام بطاقاتك", "راتبك", "دخول حسابك البنكي"].map((t) => <li key={t}><X aria-hidden /><span>{t}</span><span className="v4-label">لا نطلبه</span></li>)}
            </ul>
            <div className="v4-acts">
              <button type="button" className="v4-btn v4-btn--inverse" onClick={download} data-testid="v4-profile-button-download"><Download aria-hidden />نزّل بياناتي</button>
              <Link href="/privacy" className="v4-small" data-testid="v4-profile-link-privacy">سياسة الخصوصية</Link>
            </div>
          </section>

          <section className="v4-mod v4-fields" data-testid="v4-profile-region" aria-labelledby="v4-region-title">
            <h2 id="v4-region-title" className="v4-h3">اللغة والمنطقة</h2>
            <dl>
              <div><dt>اللغة</dt><dd><span className="v4-seg" role="group" aria-label="اللغة"><button type="button" aria-pressed="true">العربية</button><button type="button" aria-pressed="false" disabled title="قريباً">English</button></span></dd></div>
              <div><dt>العملة</dt><dd>ريال سعودي</dd></div>
              <div><dt>المدينة</dt><dd>ما نسألك عنها</dd></div>
            </dl>
          </section>
        </div>
      </div>
    </V4App>
  );
}
