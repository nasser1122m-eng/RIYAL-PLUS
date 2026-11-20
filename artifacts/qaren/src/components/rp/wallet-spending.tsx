import { useMemo, useState } from "react";
import { Link } from "wouter";
import { Check, ChevronDown, ExternalLink, FileText } from "lucide-react";
import type { CreditCard } from "@workspace/api-client-react";

import { KButton, KLabel, KPageHeader } from "@/components/kit";
import { categoryIcon } from "@/components/rp/category-icon";
import { CardArt } from "@/components/rp/wallet-phone";
import { cardApplyTarget, trackCardApplyClick } from "@/lib/apply-link";
import { trackEvent } from "@/lib/analytics";
import { num, type Holdings, type SuggestedWallet } from "@/lib/my-wallet";
import { shortCardName } from "@/lib/offer-words";

/**
 * «صرفي»: his spending read against his cards (Nasser, 20 Nov 2026, 18:12: «the interpretation of your spending and
 * the solutions are bad, be creative»).
 *
 * Every figure is the engine's own. A category's riyals are its monthly spend, in twelve months, at the rate the
 * engine found for the card that carries it (`ratePct` is the engine's yearly reward for that category over the
 * spend, so the product is the engine's reward again). The totals, the fees and the gap are read from the reply and
 * never re-added here.
 *
 * Three things in order: where the riyal goes (the ring), what each kind of spend returns now and what it could (the
 * strips), and what to do (the cards to add, and which card to pay with where).
 */
const TONES = ["#E6C66E", "#9BE7C4", "#F6F1DF", "#C9A24A", "#5FC79C", "#F0DFA6", "#BFEFD9", "#8FA89B"];

interface Row {
  key: string;
  nameAr: string;
  monthly: number;
  mine: { card: CreditCard | undefined; rate: number | null } | null;
  best: { card: CreditCard | undefined; rate: number | null } | null;
  now: number;
  could: number;
  lost: number;
}

export function WalletSpending({
  total,
  estimate,
  onEdit,
  heldIds,
  heldH,
  sug,
  byId,
  busy,
  failed,
  onRetry,
}: {
  total: number;
  /** The split between kinds of spend is our estimate (the 30-second entry), not his own figures. */
  estimate: boolean;
  onEdit: () => void;
  heldIds: number[];
  heldH: Holdings | null;
  sug: SuggestedWallet | null;
  byId: Map<number, CreditCard>;
  busy: boolean;
  failed: boolean;
  onRetry?: () => void;
}) {
  const sugH = sug?.holdings ?? null;
  const own = heldIds.length > 0;
  const rows = useMemo<Row[]>(() => {
    const yearly = (monthly: number, rate: number | null | undefined) => (rate == null ? 0 : (monthly * 12 * rate) / 100);
    const keys = [...new Set([...(heldH?.guide ?? []), ...(sugH?.guide ?? [])].map((g) => g.category))];
    return keys
      .map((key) => {
        const m = heldH?.guide.find((g) => g.category === key) ?? null;
        const b = sugH?.guide.find((g) => g.category === key) ?? null;
        const monthly = (m ?? b)?.monthly ?? 0;
        const now = yearly(monthly, m?.ratePct);
        const could = Math.max(now, yearly(monthly, b?.ratePct));
        return {
          key,
          nameAr: (m ?? b)?.categoryAr ?? key,
          monthly,
          mine: m ? { card: byId.get(m.cardId), rate: m.ratePct } : null,
          best: b ? { card: byId.get(b.cardId), rate: b.ratePct } : null,
          now,
          could,
          lost: Math.max(0, could - now),
        };
      })
      .filter((r) => r.monthly > 0)
      .sort((a, b) => b.monthly - a.monthly);
  }, [heldH, sugH, byId]);

  const [open, setOpen] = useState<string | null>(null);
  const heldNet = own ? (sug?.heldNet ?? heldH?.net ?? null) : null;
  const sugNet = sug?.net ?? null;
  const gap = own ? (sug?.gap ?? null) : sugNet;
  const losing = gap != null && gap >= 1 && (!own || (sug?.added.length ?? 0) > 0 || (sug?.costly.length ?? 0) > 0);
  const byLoss = [...rows].sort((a, b) => b.lost - a.lost || b.monthly - a.monthly);
  const added = (sug?.added ?? []).map((a) => ({ ...a, card: byId.get(a.cardId) })).filter((a): a is typeof a & { card: CreditCard } => a.card != null);
  const costly = (sug?.costly ?? []).map((c) => ({ ...c, card: byId.get(c.cardId) })).filter((c): c is typeof c & { card: CreditCard } => c.card != null);
  // «أي بطاقة تطلّع» is a question only for a wallet of two cards or more.
  const guideAll = (own ? heldH : sugH)?.guide.filter((g) => g.monthly > 0) ?? [];
  const guide = new Set(guideAll.map((g) => g.cardId)).size > 1 ? guideAll : [];
  const cardName = (c: CreditCard | undefined) => (c ? shortCardName(c.nameAr, c.bank.slug) : "بطاقة");

  const header = (
    <KPageHeader
      crumbs={[{ label: "الرئيسية", href: "/" }, { label: "محفظتي", href: "/my-wallet" }, { label: "صرفي" }]}
      crumbsWide
      title="صرفي"
      line={
        <span data-testid="spend-basis">
          على صرف {num(total)} ريال بالشهر{estimate ? "، وتقسيمه على الأنواع تقدير منّا" : ""}.{" "}
          <button type="button" className="k k-link k-link--inline" onClick={onEdit} data-testid="button-spend-edit">
            عدّل الأرقام
          </button>
        </span>
      }
    />
  );

  if (failed || (!busy && rows.length === 0)) {
    return (
      <div className="k k-page k-page--wide ws" data-testid="wallet-spending">
        {header}
        <div className="k k-panel">
          <p className="k-total-label">ما قدرنا نقرأ صرفك الحين</p>
          {onRetry ? (
            <div className="k-row">
              <KButton variant="link" onPanel onClick={onRetry}>
                جرّب مرة ثانية
              </KButton>
            </div>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <div className={`k k-page k-page--wide ws${busy ? " is-busy" : ""}`} data-testid="wallet-spending" data-state={!own ? "none" : losing ? "gap" : "fine"}>
      {header}

      {/* 1. Where the riyal goes, and the one number. */}
      <section className="k k-panel ws-hero" aria-labelledby="ws-hero-t">
        <div className="ws-hero-words">
          <p id="ws-hero-t" className="ws-hero-label">
            {rows.length === 0 ? "نقرأ صرفك" : !own ? "صرفك يقدر يرجع لك" : losing ? "يضيع عليك" : <><Check aria-hidden /> بطاقاتك ماخذة حق صرفك</>}
          </p>
          {rows.length > 0 ? (
            <p className="ws-hero-figure" data-testid="spend-headline">
              <b>{num(Math.max(0, (losing || !own ? gap : heldNet) ?? 0))}</b>
              <span>ريال بالسنة</span>
            </p>
          ) : null}
          {rows.length > 0 ? (
            <p className="ws-hero-sub">
              {!own
                ? "بالبطاقات اللي نقترحها لك، بعد رسومها. والحين ما معك بطاقة على هالصرف."
                : losing
                  ? `بطاقاتك ترجع لك ${num(heldNet ?? 0)} ريال، وصرفك يقدر يرجع ${num(sugNet ?? 0)}. بعد الرسوم.`
                  : "ترجع لك بعد رسومها، وما لقينا بطاقة تزيدها 200 ريال بالسنة أو أكثر."}
            </p>
          ) : null}
        </div>
        <Ring rows={rows} total={total} />
      </section>

      {/* 2. Each kind of spend: what it returns now, and what it could. */}
      {rows.length > 0 ? (
        <section className="k-stack" aria-labelledby="ws-rows-t">
          <h2 id="ws-rows-t" className="k-section-title">
            وين يروح ريالك، وكم يرجع
          </h2>
          <ul className="ws-rows" data-testid="spend-rows">
            {byLoss.map((r) => {
              const Icon = categoryIcon(r.key);
              const isOpen = open === r.key;
              const fine = r.lost < 1;
              return (
                <li key={r.key} className={`ws-row${fine ? " is-fine" : ""}${isOpen ? " is-open" : ""}`} data-testid={`spend-row-${r.key}`}>
                  <button
                    type="button"
                    className="ws-row-main"
                    aria-expanded={isOpen}
                    onClick={() => {
                      setOpen(isOpen ? null : r.key);
                      if (!isOpen) trackEvent("wallet_spend_row", { category: r.key });
                    }}
                  >
                    <span className="ws-row-icon">{Icon ? <Icon aria-hidden /> : null}</span>
                    <span className="ws-row-words">
                      <span className="ws-row-top">
                        <b>{r.nameAr}</b>
                        <span>{num(r.monthly)} ريال بالشهر</span>
                      </span>
                      <span className="ws-meter" aria-hidden>
                        <span className="ws-meter-now" style={{ width: `${r.could > 0 ? (r.now / r.could) * 100 : 0}%` }} />
                      </span>
                      <span className="ws-row-line">
                        {own ? <>يرجع لك الحين {num(r.now)} ريال بالسنة</> : <>بدون بطاقة عليه الحين</>}
                        {!fine ? <>، ويقدر يرجع {num(r.could)}</> : null}
                      </span>
                    </span>
                    <span className="ws-row-stub">
                      {fine ? (
                        <>
                          <Check aria-hidden />
                          <span>تمام</span>
                        </>
                      ) : (
                        <>
                          <span>{own ? "يضيع" : "يرجع"}</span>
                          <b>{num(r.lost)}</b>
                          <span>ريال بالسنة</span>
                        </>
                      )}
                    </span>
                    <ChevronDown className="ws-row-more" aria-hidden />
                  </button>
                  {isOpen ? (
                    <div className="ws-row-open">
                      {r.mine ? (
                        <p className="ws-pair">
                          {r.mine.card ? <CardArt card={r.mine.card} className="ws-art" /> : null}
                          <span>
                            <KLabel>معك</KLabel> <b>{cardName(r.mine.card)}</b>
                            <br />
                            {r.mine.rate != null ? `ترجع ${pct(r.mine.rate)} على ${r.nameAr}` : "غير محسوبة على هالنوع"}
                          </span>
                        </p>
                      ) : null}
                      {r.best && !fine ? (
                        <p className="ws-pair">
                          {r.best.card ? <CardArt card={r.best.card} className="ws-art" /> : null}
                          <span>
                            <KLabel>نقترح</KLabel> <b>{cardName(r.best.card)}</b>
                            <br />
                            {r.best.rate != null ? `ترجع ${pct(r.best.rate)} على ${r.nameAr}` : ""}
                          </span>
                        </p>
                      ) : null}
                      {fine ? <p className="k-text">هذي أفضل بطاقة لقيناها لهالنوع من صرفك.</p> : null}
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {/* 3. The two wallets side by side: what comes back, and what the fees take. */}
      {own && heldH && sugH && losing ? (
        <section className="k-stack" aria-labelledby="ws-ledger-t" data-testid="spend-ledger">
          <h2 id="ws-ledger-t" className="k-section-title">
            الحساب كله
          </h2>
          <div className="ws-ledger">
            <Ledger label="بطاقاتك الحين" h={heldH} max={Math.max(heldH.rewards, sugH.rewards)} />
            <Ledger label="اللي نقترحها" h={sugH} max={Math.max(heldH.rewards, sugH.rewards)} gold />
            <p className="ws-ledger-gap">
              الفرق <b>+{num(gap ?? 0)}</b> ريال بالسنة
              {sug && !sug.checked ? (
                <>
                  {" "}
                  <KLabel>تقدير</KLabel>
                </>
              ) : null}
            </p>
          </div>
        </section>
      ) : null}

      {/* 4. What to do. */}
      {added.length > 0 || costly.length > 0 ? (
        <section className="k-stack" aria-labelledby="ws-fix-t" data-testid="spend-fix">
          <h2 id="ws-fix-t" className="k-section-title">
            الحل
          </h2>
          <ul className="ws-fixes">
            {added.map(({ card, gain, categoriesAr }) => {
              const apply = cardApplyTarget(card);
              return (
                <li key={card.id} className="ws-fix">
                  <CardArt card={card} className="ws-fix-art" />
                  <div className="ws-fix-words">
                    <p className="ws-fix-title">
                      <KLabel>نقترح</KLabel> <b>{cardName(card)}</b>
                    </p>
                    <p className="k-text">
                      {own ? "تزيد لك" : "ترجع لك"} <b className="ws-money">{num(gain)} ريال بالسنة</b> بعد رسومها{categoriesAr.length > 0 ? `، على ${categoriesAr.join(" و")}` : ""}.
                    </p>
                    {apply ? (
                      <KButton size="row" href={apply.href} external rel="noopener" onClick={() => trackCardApplyClick(card, "my_wallet", "apply", apply.destination)} testId={`link-spend-apply-${card.slug}`} ariaLabel={`قدّم الآن على ${card.nameAr}`}>
                        قدّم الآن <ExternalLink aria-hidden />
                      </KButton>
                    ) : (
                      <KButton variant="secondary" size="row" href={`/cards/${card.slug}`}>
                        صفحة البطاقة
                      </KButton>
                    )}
                  </div>
                </li>
              );
            })}
            {costly.map(({ card, costs }) => (
              <li key={card.id} className="ws-fix ws-fix--costly">
                <CardArt card={card} className="ws-fix-art" />
                <div className="ws-fix-words">
                  <p className="ws-fix-title">
                    <KLabel>معك</KLabel> <b>{cardName(card)}</b>
                  </p>
                  <p className="k-text">
                    رسومها أعلى من اللي تضيفه على صرفك: تكلّفك <b>{num(costs)} ريال بالسنة</b>. اسأل بنكك عن إعفاء من الرسوم قبل تجديدها.
                  </p>
                </div>
              </li>
            ))}
          </ul>
          {added.length > 0 ? <p className="k-text">«قدّم الآن» يفتح موقع البنك. ما نطلب بياناتك، والموافقة عند البنك.</p> : null}
        </section>
      ) : null}

      {guide.length > 0 ? (
        <section className="k-stack" aria-labelledby="ws-guide-t" data-testid="spend-guide">
          <h2 id="ws-guide-t" className="k-section-title">
            {own ? "عند الدفع: أي بطاقة تطلّع" : "عند الدفع بالبطاقات اللي نقترحها"}
          </h2>
          <ul className="ws-guide">
            {guide.map((g) => {
              const Icon = categoryIcon(g.category);
              const card = byId.get(g.cardId);
              return (
                <li key={g.category}>
                  <span className="ws-guide-icon">{Icon ? <Icon aria-hidden /> : null}</span>
                  <span className="ws-guide-words">
                    <b>{g.categoryAr}</b>
                    <span>{cardName(card)}</span>
                  </span>
                  {g.ratePct != null ? <span className="ws-guide-rate">{pct(g.ratePct)}</span> : null}
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {/* 5. His real statement: said as it is. */}
      <section className="ws-statement" aria-labelledby="ws-st-t" data-testid="spend-statement">
        <span className="ws-statement-icon">
          <FileText aria-hidden />
        </span>
        <div className="ws-statement-words">
          <h2 id="ws-st-t">
            كشف حسابك لآخر 3 شهور <KLabel>نجهّزها</KLabel>
          </h2>
          <p>{estimate ? "اللي فوق محسوب على تقدير لصرفك." : "اللي فوق محسوب على الأرقام اللي كتبتها."} قريب ترفع كشف حسابك ونقرأ عملياتك وحدة وحدة. الحين تقدر تشوف شكلها على كشف نموذجي.</p>
          <Link href="/demo" className="k k-link" onClick={() => trackEvent("wallet_spend_sample", {})} data-testid="link-spend-sample">
            شوف المثال على كشف نموذجي
          </Link>
        </div>
      </section>
    </div>
  );
}

const pct = (rate: number): string => `${Number.isInteger(rate) ? rate : rate.toFixed(rate < 1 ? 2 : 1).replace(/\.?0+$/, "")}%`;

/** The ring: one arc per kind of spend, sized by its share of the month. */
function Ring({ rows, total }: { rows: Row[]; total: number }) {
  const R = 54;
  const C = 2 * Math.PI * R;
  const sum = rows.reduce((t, r) => t + r.monthly, 0) || 1;
  let at = 0;
  return (
    <div className="ws-ring" data-testid="spend-ring">
      <div className="ws-ring-chart">
        <svg viewBox="0 0 140 140" role="img" aria-label={`صرفك ${num(total)} ريال بالشهر، مقسّم على ${rows.length} أنواع`}>
          <circle cx="70" cy="70" r={R} fill="none" stroke="rgba(246,241,223,.12)" strokeWidth="15" />
          <circle cx="70" cy="70" r="66" fill="none" stroke="rgba(230,198,110,.55)" strokeWidth="0.8" />
          <circle cx="70" cy="70" r="42" fill="none" stroke="rgba(230,198,110,.55)" strokeWidth="0.8" strokeDasharray="1.4 2.6" />
          <g transform="rotate(-90 70 70)">
            {rows.map((r, i) => {
              const len = (r.monthly / sum) * C;
              const arc = <circle key={r.key} cx="70" cy="70" r={R} fill="none" stroke={TONES[i % TONES.length]} strokeWidth="15" strokeDasharray={`${Math.max(0, len - 1.6)} ${C}`} strokeDashoffset={-at} />;
              at += len;
              return arc;
            })}
          </g>
        </svg>
        <p className="ws-ring-mid">
          <b>{num(total)}</b>
          <span>ريال بالشهر</span>
        </p>
      </div>
      <ul className="ws-ring-key">
        {rows.slice(0, 6).map((r, i) => (
          <li key={r.key}>
            <i style={{ background: TONES[i % TONES.length] }} aria-hidden />
            <span>{r.nameAr}</span>
            <b>{Math.round((r.monthly / sum) * 100)}%</b>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** One wallet as a bar: what it returns, and the part its fees take back. */
function Ledger({ label, h, max, gold = false }: { label: string; h: Holdings; max: number; gold?: boolean }) {
  const fees = h.fees + h.fxCost;
  const w = max > 0 ? (h.rewards / max) * 100 : 0;
  const feeShare = h.rewards > 0 ? Math.min(100, (fees / h.rewards) * 100) : 0;
  return (
    <div className={`ws-ledger-row${gold ? " is-gold" : ""}`}>
      <p className="ws-ledger-label">
        <b>{label}</b>
        <span>
          الصافي <b>{h.net < 0 ? `ناقص ${num(-h.net)}` : num(h.net)}</b> ريال
        </span>
      </p>
      <div className="ws-ledger-bar" aria-hidden>
        <span style={{ width: `${Math.max(4, w)}%` }}>
          <i style={{ width: `${feeShare}%` }} />
        </span>
      </div>
      <p className="ws-ledger-line">
        مكافآت {num(h.rewards)} ريال{fees > 0 ? `، تاخذ منها الرسوم ${num(fees)}` : "، بدون رسوم"}
      </p>
    </div>
  );
}
