import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { Link } from "wouter";
import { Pencil, Plus } from "lucide-react";
import { useListCards, type CreditCard } from "@workspace/api-client-react";
import { WALLET_CATS, effectiveTotal, loadAsked, loadChoice, num, type HeldResult, type HoldingsReply } from "@/lib/my-wallet";
import { V4Foot, V4Nav, V4_START } from "./chrome";
import "./v4.css";

/**
 * V4 «البطاقات» (5 Dec 2026): the cards page of the design the owner picked, built as a new page on what the site
 * already knows. Nothing on it is typed in: his spend is what he answered (lib/my-wallet.ts), the cards are the
 * catalogue's (useListCards), and every riyal is the engine's answer to the same question the older page asks
 * (POST /api/advisor/holdings). A card's annual fee that is not published reads «غير معلن».
 */

const css = (vars: Record<string, string | number>) => vars as CSSProperties;
const SPLIT = ["var(--v4-ink)", "var(--v4-violet)", "var(--v4-amber)", "var(--v4-sky)", "#98A1AE", "#5E6875", "var(--v4-line-2)", "var(--v4-brand)"];

type State = { at: "loading" } | { at: "failed" } | { at: "done"; reply: HoldingsReply };

function Amount({ value, unit = "ر.س", className = "v4-strong" }: { value: string; unit?: string; className?: string }) {
  return (
    <span className="v4-amount">
      <b className={`v4-num ${className}`}>{value}</b>
      <span className="v4-unit">{unit}</span>
    </span>
  );
}

export default function V4Cards() {
  const asked = useMemo(() => loadAsked(), []);
  const choice = useMemo(() => loadChoice(), []);
  const { data: catalogue = [] } = useListCards({ limit: 250 });
  const byId = useMemo(() => new Map<number, CreditCard>(catalogue.map((c) => [c.id, c])), [catalogue]);
  const [state, setState] = useState<State>({ at: "loading" });
  const turn = useRef(0);

  const ask = useCallback(() => {
    const mine = ++turn.current;
    setState({ at: "loading" });
    fetch("/api/advisor/holdings", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ cardIds: choice.ids, monthlyTotal: effectiveTotal(choice), amounts: choice.amounts, preference: choice.pref, ...(choice.compare === "islamic" ? { islamicOnly: true } : {}), ...(choice.cards === "own" ? { ownMoneyOnly: true } : {}) }),
    })
      .then((r) => (r.ok ? (r.json() as Promise<HoldingsReply>) : Promise.reject(new Error(String(r.status)))))
      .then((reply) => { if (mine === turn.current) setState({ at: "done", reply }); })
      .catch(() => { if (mine === turn.current) setState({ at: "failed" }); });
  }, [choice]);
  useEffect(() => { if (asked) ask(); }, [asked, ask]);

  const name = (id: number) => byId.get(id)?.nameAr ?? "بطاقة";
  const bank = (id: number) => byId.get(id)?.bank?.shortNameAr ?? byId.get(id)?.bank?.nameAr ?? "";
  const art = (id: number) => css({ "--bank": byId.get(id)?.cardArtColor ?? "var(--v4-ink)" });

  const reply = state.at === "done" ? state.reply : null;
  const suggested = reply?.suggested ?? null;
  const wallet = suggested?.holdings ?? null;
  const heldIds = new Set(choice.ids);
  const parts = reply
    ? [...WALLET_CATS.map((c) => ({ label: c.label, value: reply.spend[c.key] ?? 0 })), { label: "باقي مصاريفك", value: Math.max(0, reply.spend.monthlyTotal - WALLET_CATS.reduce((t, c) => t + (reply.spend[c.key] ?? 0), 0)) }].filter((p) => p.value > 0)
    : [];
  const fee = (c: Pick<HeldResult, "fee" | "feeKnown">) => (c.feeKnown ? (c.fee > 0 ? `${num(c.fee)} ر.س` : "بدون رسوم") : "غير معلن");

  return (
    <div className="v4 v4-app" dir="rtl" data-testid="v4-cards">
      <V4Nav current="cards" />
      <main className="v4-on-canvas">
        <div className="v4-wrap v4-page">
          <header className="v4-page-head">
            <h1 className="v4-section">قارن البطاقات <span className="v4-tone">على صرفك.</span></h1>
            <p className="v4-lead">مرتّبة حسب اللي يرجع لك بالسنة بعد الرسوم، مو حسب مين يدفع لنا.</p>
          </header>

          {!asked ? (
            <div className="v4-mod v4-empty" data-testid="v4-cards-start">
              <h2 className="v4-title">جاوب عن صرفك</h2>
              <p className="v4-small">أربع ضغطات، بدون تسجيل.</p>
              <Link href={V4_START} className="v4-btn" data-testid="v4-cards-button-start"><Plus aria-hidden />ابدأ مجاناً</Link>
            </div>
          ) : state.at === "failed" ? (
            <div className="v4-mod v4-empty" data-testid="v4-cards-failed">
              <h2 className="v4-title">ما قدرنا نحسب الحين</h2>
              <button type="button" className="v4-btn" onClick={ask} data-testid="v4-cards-button-retry">جرّب مرة ثانية</button>
            </div>
          ) : !reply ? (
            <div className="v4-mod v4-wait" aria-busy="true" data-testid="v4-cards-wait"><i /><i /><i /></div>
          ) : (
            <>
              <section className="v4-mod" data-testid="v4-cards-spend" aria-label="صرفك الشهري بالبطاقة">
                <div className="v4-mod-head" style={{ borderBottom: 0 }}>
                  <div><p className="v4-small">صرفك الشهري بالبطاقة</p><Amount value={num(reply.spend.monthlyTotal)} className="v4-stat" /></div>
                  <Link href={V4_START} className="v4-btn v4-btn--second" data-testid="v4-cards-link-edit"><Pencil aria-hidden />عدّل صرفك</Link>
                </div>
                <div className="v4-spendsplit">
                  <div className="v4-split" aria-hidden>{parts.map((p, i) => <i key={p.label} style={css({ "--c": SPLIT[i % SPLIT.length], "--f": p.value })} />)}</div>
                  <ul className="v4-keys v4-small">{parts.map((p, i) => <li key={p.label}><i className="v4-dot" style={css({ "--c": SPLIT[i % SPLIT.length] })} aria-hidden />{p.label} <b className="v4-num v4-strong" style={{ color: "var(--v4-ink)" }}>{num(p.value)}</b></li>)}</ul>
                </div>
              </section>

              {suggested && (
                <ul className="v4-stats" data-testid="v4-cards-stats">
                  {suggested.heldNet != null && <li className="v4-mod"><p className="v4-small">محفظتك الحالية ترجع</p><Amount value={num(suggested.heldNet)} className="v4-stat" /><p className="v4-small">بالسنة، بعد الرسوم</p></li>}
                  <li className="v4-mod"><p className="v4-small">أفضل محفظة لصرفك ترجع</p><Amount value={num(suggested.net)} className="v4-stat v4-gain" /><p className="v4-small">بالسنة، بعد الرسوم · {suggested.cardIds.length} بطاقات</p></li>
                  {suggested.gap != null && suggested.gap > 0 && <li className="v4-mod v4-on-ink"><p className="v4-small">يضيع عليك كل سنة</p><Amount value={num(suggested.gap)} className="v4-stat" /><p className="v4-small">الفرق بين محفظتك وأفضل محفظة</p></li>}
                </ul>
              )}

              {wallet && wallet.guide.length > 0 && (
                <section className="v4-mod" data-testid="v4-cards-guide" aria-labelledby="v4-guide-title">
                  <div className="v4-mod-head"><h2 id="v4-guide-title" className="v4-title">أفضل بطاقة لكل فئة</h2><span className="v4-tag">حسب صرفك</span></div>
                  {wallet.guide.map((g) => (
                    <div className="v4-row" key={g.category} data-testid={`v4-guide-row-${g.category}`}>
                      <span className="v4-row-main" style={{ flex: "0 0 190px" }}><b className="v4-strong">{g.categoryAr}</b><span className="v4-small"><span className="v4-num">{num(g.monthly)}</span> ر.س في الشهر</span></span>
                      <span className="v4-spendbar" aria-hidden><i style={css({ "--w": `${Math.round((g.monthly / Math.max(...wallet.guide.map((x) => x.monthly))) * 100)}%` })} /></span>
                      <span className="v4-cardname" style={{ width: 300 }}><i className="v4-chip" style={art(g.cardId)} aria-hidden />{name(g.cardId)}</span>
                      <b className="v4-rate v4-num">{g.ratePct != null ? `${g.ratePct}%` : "غير معلن"}</b>
                    </div>
                  ))}
                </section>
              )}

              {wallet && (
                <section className="v4-mod" data-testid="v4-cards-wallet" aria-labelledby="v4-wallet-title">
                  <div className="v4-mod-head"><h2 id="v4-wallet-title" className="v4-title">المحفظة اللي نقترحها</h2><Amount value={num(suggested!.net)} unit="ر.س بالسنة" className="v4-strong v4-gain" /></div>
                  <div className="v4-row v4-cols v4-label" aria-hidden><span className="v4-row-main">البطاقة</span><span className="v4-col-cats">أفضل الفئات</span><span className="v4-col-fee">الرسوم السنوية</span><span className="v4-col-net">العائد السنوي</span></div>
                  {wallet.cards.map((c) => (
                    <div className="v4-row v4-cols" key={c.cardId} data-testid={`v4-wallet-row-${c.cardId}`}>
                      <span className="v4-bank v4-bank--row" style={art(c.cardId)} aria-hidden />
                      <span className="v4-row-main"><b className="v4-strong">{name(c.cardId)}</b><span className="v4-small">{bank(c.cardId)} <span className={`v4-tag ${heldIds.has(c.cardId) ? "" : "v4-tag--gain"}`}>{heldIds.has(c.cardId) ? "معك" : "نقترح"}</span></span></span>
                      <span className="v4-col-cats v4-small">{c.categoriesAr.join("، ")}</span>
                      <span className="v4-col-fee v4-small">{fee(c)}</span>
                      <span className="v4-col-net"><Amount value={c.net < 0 ? `−${num(-c.net)}` : num(c.net)} className={c.net > 0 ? "v4-strong v4-gain" : "v4-strong"} /><span className="v4-small">بعد الرسوم</span></span>
                    </div>
                  ))}
                  {suggested!.costly.map((c) => (
                    <p className="v4-note v4-note--warn" key={c.cardId} data-testid={`v4-wallet-costly-${c.cardId}`}><b className="v4-strong">{name(c.cardId)}</b><span className="v4-small" style={{ color: "var(--v4-ink)" }}>تكلّفك <span className="v4-num">{num(c.costs)}</span> ر.س بالسنة أكثر مما ترجع على صرفك.</span></p>
                  ))}
                </section>
              )}

              <p className="v4-small v4-disclaimer" data-testid="v4-cards-disclaimer">{reply.disclaimerAr} تحقق من أحدث التفاصيل لدى الجهة المصدرة.</p>
            </>
          )}
        </div>
      </main>
      <V4Foot />
    </div>
  );
}
