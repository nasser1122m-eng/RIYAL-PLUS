import { useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import type { CreditCard } from "@workspace/api-client-react";

import { KLabel } from "@/components/kit";
import { categoryIcon } from "@/components/rp/category-icon";
import { CardArt } from "@/components/rp/wallet-phone";
import { trackEvent } from "@/lib/analytics";
import { num, type Holdings, type SuggestedWallet } from "@/lib/my-wallet";
import { shortCardName } from "@/lib/offer-words";

/**
 * The working behind «حصادي»: his spending read against his cards. First built as the page «صرفي» (20 Nov 2026,
 * 18:12); since Nasser's builder prompt the same evening the number and the plan lead, and these pieces serve them:
 * the ring sits in the number's panel, and the strips and the two-wallet bars open behind «كيف حسبناها؟».
 *
 * Every figure is the engine's own. A category's riyals are its monthly spend, in twelve months, at the rate the
 * engine found for the card that carries it (`ratePct` is the engine's yearly reward for that category over the
 * spend, so the product is the engine's reward again). Totals, fees and the gap are read from the reply, never
 * re-added here.
 */
// «صافي» (22 Nov 2026): the ring reads on a white card, in the one green and quiet greys.
const TONES = ["#0A7A50", "#55B08A", "#A3D7BF", "#7F8C86", "#D3EBDF", "#B6C0BB", "#3F9670", "#DCE2DF"];

export interface Row {
  key: string;
  nameAr: string;
  monthly: number;
  mine: { card: CreditCard | undefined; rate: number | null } | null;
  best: { card: CreditCard | undefined; rate: number | null } | null;
  now: number;
  could: number;
  lost: number;
}

/** One row per kind of spend, largest month first: what it returns now, what it could, what is lost. */
export function spendRows(heldH: Holdings | null, sugH: Holdings | null, byId: Map<number, CreditCard>): Row[] {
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
}

const cardName = (c: CreditCard | undefined) => (c ? shortCardName(c.nameAr, c.bank.slug) : "بطاقة");

/**
 * «كيف حسبناها؟» on «حصادي» (20 Nov 2026, Nasser's builder prompt: the number first, the working behind one link):
 * one strip per kind of spend, then the two wallets side by side. The same strips and bars «صرفي» showed.
 */
export function SpendDetail({ rows, own, heldH, sug, losing }: { rows: Row[]; own: boolean; heldH: Holdings | null; sug: SuggestedWallet | null; losing: boolean }) {
  const [open, setOpen] = useState<string | null>(null);
  const sugH = sug?.holdings ?? null;
  const byLoss = [...rows].sort((a, b) => b.lost - a.lost || b.monthly - a.monthly);
  const gap = own ? (sug?.gap ?? null) : (sug?.net ?? null);
  return (
    <div className={`k-stack ws`} data-state={!own ? "none" : losing ? "gap" : "fine"} data-testid="spend-detail">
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
      {/* «محفظتك بالأرقام»: what each wallet returns and what its fees take. Both when we suggest a change; his own
          alone when his cards already have the best of his spend; the suggested one alone when he holds no card. */}
      {(own && heldH) || sugH ? (
        <div className="ws-ledger" data-testid="spend-ledger">
          {own && heldH ? <Ledger label={heldH.cards.length > 1 ? "بطاقاتك الحين" : "بطاقتك الحين"} h={heldH} max={Math.max(heldH.rewards, losing && sugH ? sugH.rewards : 0)} /> : null}
          {sugH && (losing || !own) ? <Ledger label="اللي نقترحها" h={sugH} max={Math.max(own && heldH ? heldH.rewards : 0, sugH.rewards)} gold /> : null}
          {own && heldH && sugH && losing ? (
            <p className="ws-ledger-gap">
              الفرق <b>+{num(gap ?? 0)}</b> ريال بالسنة
              {sug && !sug.checked ? (
                <>
                  {" "}
                  <KLabel>تقدير</KLabel>
                </>
              ) : null}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

const pct = (rate: number): string => `${Number.isInteger(rate) ? rate : rate.toFixed(rate < 1 ? 2 : 1).replace(/\.?0+$/, "")}%`;

/** The ring: one arc per kind of spend, sized by its share of the month. */
export function Ring({ rows, total }: { rows: Row[]; total: number }) {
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
