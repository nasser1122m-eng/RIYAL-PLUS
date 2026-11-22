import { useMemo, useState, type ReactNode } from "react";
import { Link } from "wouter";
import { Check, ChevronLeft } from "lucide-react";
import type { CreditCard } from "@workspace/api-client-react";

import { KBar, KButton, KLabel, KPageHeader, KSheet } from "@/components/kit";
import { CardArt } from "@/components/rp/wallet-phone";
import { Ring, SpendDetail, spendRows } from "@/components/rp/wallet-spending";
import { trackEvent } from "@/lib/analytics";
import { num, type Holdings, type SuggestedWallet } from "@/lib/my-wallet";
import { bankNameAr, shortCardName } from "@/lib/offer-words";
import { HARVEST, SUBS, WALLET } from "@/lib/site-tabs";
import { saveWalk, stepHref, type WalkStep } from "@/lib/walk";

import "./wallet-parts.css";

/**
 * «حصادي»: the number, then what to do (Nasser's builder prompt, 20 Nov 2026). The first tab, and home for a visitor
 * who has answered the questions.
 *
 *  1. The number. With a card: «ضاع عليك هالسنة». With no card: «يرجع لك بالسنة».
 *  2. «خطتك، بالترتيب»: numbered rows, the biggest riyal first. Each row opens one page.
 *  3. One filled button fixed at the bottom: «ابدأ بالخطوة 1».
 *  4. Three quiet links: «عدّل الأرقام», «كيف حسبناها؟», «شارك حصادك».
 *
 * The riyal rows add up to the number: on the live site there is one, the cards row, and its amount is the engine's
 * gap (rewards and fees together). A row with no riyal figure goes last, and a row worth nothing is not drawn.
 */
export interface PlanRow extends WalkStep {
  key: string;
  line: string;
  /** Riyals a year; null for a row counted in something other than riyals. */
  sar: number | null;
  /** What the row shows in place of riyals («44 عرض»). */
  count?: string;
}

/** The plan in its order: riyal rows from the biggest, then the rows with no riyal figure as they were given. */
export function orderPlan(rows: PlanRow[]): PlanRow[] {
  const worth = rows.filter((r) => r.sar == null || r.sar >= 1);
  return [...worth.filter((r) => r.sar != null).sort((a, b) => (b.sar ?? 0) - (a.sar ?? 0)), ...worth.filter((r) => r.sar == null)];
}

export function Harvest({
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
  offersCount,
  onShare,
  basisAr,
  ask,
}: {
  total: number;
  estimate: boolean;
  onEdit: () => void;
  heldIds: number[];
  heldH: Holdings | null;
  sug: SuggestedWallet | null;
  byId: Map<number, CreditCard>;
  busy: boolean;
  failed: boolean;
  onRetry?: () => void;
  /** Bank offers on his own cards. */
  offersCount: number | null;
  onShare?: () => void;
  basisAr?: string;
  /** «اسأل ريال+», beside the one filled button in the fixed bar. */
  ask?: ReactNode;
}) {
  const sugH = sug?.holdings ?? null;
  const own = heldIds.length > 0;
  const rows = useMemo(() => spendRows(heldH, sugH, byId), [heldH, sugH, byId]);
  const heldNet = own ? (sug?.heldNet ?? heldH?.net ?? null) : null;
  const sugNet = sug?.net ?? null;
  const gap = own ? (sug?.gap ?? null) : sugNet;
  const losing = gap != null && gap >= 1 && (!own || (sug?.added.length ?? 0) > 0 || (sug?.costly.length ?? 0) > 0);
  const ready = rows.length > 0;
  const [how, setHow] = useState(false);

  const plan = useMemo(
    () =>
      orderPlan([
        ...(losing
          ? [
              own
                ? { key: "cards", name: "بدّل بطاقتك", line: "مكافآت ورسوم تضيع عليك", sar: gap, href: WALLET }
                : { key: "cards", name: "خذ البطاقة الصح", line: "ترجع لك بالسنة بعد رسومها", sar: gap, href: WALLET },
            ]
          : []),
        ...(own && offersCount ? [{ key: "offers", name: own && heldIds.length > 1 ? "عروض بطاقاتك" : "عروض بطاقتك", line: heldIds.length > 1 ? "عروض على بطاقاتك" : "عروض على بطاقتك", sar: null, count: `${num(offersCount)} عرض`, href: "/offers?scope=mine" }] : []),
        { key: "bills", name: "خفّض فواتيرك", line: "بدائل أرخص لاشتراكاتك", sar: null, href: SUBS },
      ]),
    [losing, own, gap, offersCount, heldIds.length],
  );
  const start = () => {
    saveWalk({ steps: plan.map(({ name, href }) => ({ name, href })), home: HARVEST });
    trackEvent("harvest_start", { steps: plan.length });
  };

  // His cards in words: one card or several, and a wallet whose fees take more than it returns «costs», it never
  // «returns» a figure with a minus (found on the live site, 21 Nov 2026: «ترجع لك -399 ريال»).
  const mineAr = heldIds.length > 1 ? "بطاقاتك" : "بطاقتك";
  const net = heldNet ?? 0;
  const heldAr = net < 0 ? `${mineAr} تكلّفك ${num(-net)} ريال بالسنة` : `${mineAr} ترجع لك ${num(net)} ريال بالسنة`;
  const number: { label: ReactNode; figure: number | null; sub: string } = !ready
    ? { label: failed ? "ما قدرنا نحسب حصادك الحين" : "نحسب حصادك", figure: null, sub: "" }
    : !own
      ? { label: "يرجع لك بالسنة", figure: gap, sub: "بالبطاقات اللي نقترحها لك، بعد رسومها." }
      : losing
        ? { label: "ضاع عليك هالسنة", figure: gap, sub: `${heldAr}، وصرفك يقدر يرجع ${num(Math.max(0, sugNet ?? 0))}. بعد الرسوم.` }
        : net < 0
          ? { label: <><Check aria-hidden /> {mineAr} ماخذة حق صرفك</>, figure: -net, sub: "تكلّفك بالسنة بعد مكافآتها، وما لقينا بطاقة توفّر عليك 200 ريال أو أكثر." }
          : { label: <><Check aria-hidden /> {mineAr} ماخذة حق صرفك</>, figure: heldNet, sub: "ترجع لك بالسنة بعد رسومها، وما لقينا بطاقة تزيدها 200 ريال أو أكثر." };

  return (
    <div className={`k k-page k-page--wide ws hv-page${busy ? " is-busy" : ""}${ready && (heldIds.length > 0 || (sug?.added.length ?? 0) > 0) ? " has-side" : ""}`} data-testid="harvest" data-state={!ready ? "wait" : !own ? "none" : losing ? "gap" : "fine"}>
      <KPageHeader
        title="حصادي"
        line={
          <span data-testid="harvest-basis">
            على صرف {num(total)} ريال بالشهر{estimate ? "، وتقسيمه على الأنواع تقدير منّا" : ""}.
          </span>
        }
      />

      {/* On a phone the number and a small ring share one row, so the plan starts on the first screen. */}
      <section className="k k-panel ws-hero hv-hero" aria-labelledby="hv-number-t">
        <div className="ws-hero-words">
          <p id="hv-number-t" className="ws-hero-label">
            {number.label}
          </p>
          {number.figure != null ? (
            <p className="ws-hero-figure" data-testid="harvest-number">
              <b>{num(Math.max(0, number.figure))}</b>
              <span>ريال</span>
            </p>
          ) : null}
        </div>
        {ready ? <Ring rows={rows} total={total} /> : null}
        {number.sub ? <p className="ws-hero-sub hv-hero-sub">{number.sub}</p> : null}
        {failed && onRetry ? (
          <div className="k-row hv-hero-sub">
            <KButton variant="link" onPanel onClick={onRetry}>
              جرّب مرة ثانية
            </KButton>
          </div>
        ) : null}
      </section>

      {ready ? (
        <section className="k-stack" aria-labelledby="hv-plan-t">
          <h2 id="hv-plan-t" className="k-section-title">
            خطتك، بالترتيب
          </h2>
          <ol className="hv-plan" data-testid="harvest-plan">
            {plan.map((r, i) => (
              <li key={r.key}>
                <Link href={stepHref(r.href, i)} className="hv-step" onClick={start} data-testid={`link-plan-${r.key}`}>
                  <span className="hv-step-n" aria-hidden>
                    {i + 1}
                  </span>
                  <span className="hv-step-words">
                    <b>{r.name}</b>
                    <span>{r.line}</span>
                  </span>
                  {r.sar != null ? (
                    <span className="hv-step-amount" data-testid={`plan-amount-${r.key}`}>
                      <b>{num(r.sar)}</b> ريال
                    </span>
                  ) : r.count ? (
                    <span className="hv-step-amount is-count">{r.count}</span>
                  ) : null}
                  <ChevronLeft aria-hidden />
                </Link>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      {ready ? (
        <p className="hv-links" data-testid="harvest-links">
          <button type="button" className="k k-link" onClick={onEdit} data-testid="button-harvest-edit">
            عدّل الأرقام
          </button>
          <button type="button" className="k k-link" onClick={() => setHow(true)} data-testid="button-harvest-how">
            كيف حسبناها؟
          </button>
          {onShare ? (
            <button type="button" className="k k-link" onClick={onShare} data-testid="button-harvest-share">
              شارك حصادك
            </button>
          ) : null}
        </p>
      ) : null}

      {ready ? <HarvestWallet heldIds={heldIds} sug={sug} byId={byId} /> : null}

      {ready && plan[0] ? (
        <KBar>
          <div className="hv-bar-row">
            <KButton block href={stepHref(plan[0].href, 0)} onClick={start} testId="link-harvest-start">
              ابدأ بالخطوة 1
            </KButton>
            {ask}
          </div>
        </KBar>
      ) : null}

      <KSheet open={how} onOpenChange={setHow} title="كيف حسبناها؟" line={`كل نوع صرف: كم يرجع لك الحين، وكم يقدر يرجع.`}>
        <SpendDetail rows={rows} own={own} heldH={heldH} sug={sug} losing={losing} />
        {basisAr ? <p className="k-text">{basisAr}</p> : null}
        <p className="k-text">حسبناها ولو تسدد المبلغ كامل كل شهر. الأرقام من صفحات البنوك، وتتأكد منها عند البنك قبل التقديم.</p>
      </KSheet>
    </div>
  );
}

/**
 * «محفظتي» beside the number, on a computer only («صافي», 22 Nov 2026: a computer is a board of two columns, the
 * number and the plan on one side and the wallet on the other, not a stretched phone). His own cards and the ones
 * we suggest, as their real pictures, and one row that opens the page of the same name. On a phone it is not
 * drawn: the plan stays on the first screen, and the wallet is the next tab.
 */
function HarvestWallet({ heldIds, sug, byId }: { heldIds: number[]; sug: SuggestedWallet | null; byId: Map<number, CreditCard> }) {
  const cardsOf = (ids: number[]) => ids.map((id) => byId.get(id)).filter((c): c is CreditCard => !!c);
  const held = cardsOf(heldIds);
  const added = cardsOf((sug?.added ?? []).map((a) => a.cardId)).filter((c) => !heldIds.includes(c.id));
  const rows = [...added.map((card) => ({ card, tag: "نقترح" })), ...held.map((card) => ({ card, tag: "معك" }))];
  if (rows.length === 0) return null;
  return (
    <aside className="hv-side" aria-labelledby="hv-side-t" data-testid="harvest-wallet">
      <div className="hv-side-stack" data-n={Math.min(3, rows.length)} aria-hidden>
        {rows.slice(0, 3).map(({ card }) => (
          <span key={card.id}>
            <CardArt card={card} />
          </span>
        ))}
      </div>
      <Link href={WALLET} className="hv-side-head" data-testid="link-harvest-wallet">
        <h2 id="hv-side-t">محفظتي</h2>
        <ChevronLeft aria-hidden />
      </Link>
      <ul className="hv-side-rows">
        {rows.map(({ card, tag }) => (
          <li key={card.id}>
            <span className="hv-side-art">
              <CardArt card={card} />
            </span>
            <span className="hv-side-words">
              <b>{shortCardName(card.nameAr, card.bank.slug)}</b>
              <span>{bankNameAr(card.bank.slug, card.bank.nameAr)}</span>
            </span>
            <KLabel>{tag}</KLabel>
          </li>
        ))}
      </ul>
    </aside>
  );
}
