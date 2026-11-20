import type { ReactNode, RefObject } from "react";
import { Check, ExternalLink, Plus } from "lucide-react";
import type { CreditCard } from "@workspace/api-client-react";
import { SealSpend } from "@/components/seal/seal";
import { KButton, KCard, KCardRow, KLabel, KMoney, KPageHeader, KReveal, KTotal, handLandsMs, type KHandCard } from "@/components/kit";
import { OfferTile } from "@/components/rp/offer-tile";
import { bankNameAr, shortCardName } from "@/lib/offer-words";
import { CardArt } from "@/components/rp/wallet-phone";
import { categoryIcon } from "@/components/rp/category-icon";
import { cardApplyTarget, trackCardApplyClick } from "@/lib/apply-link";
import { ACCOUNTS_OPEN } from "@/lib/features";
import { WALLET_MAX_CARDS, cardsAr, num, type CardRole, type HeldResult, type Holdings, type KindTotal, type ResultState, type WalletOffer } from "@/lib/my-wallet";

/**
 * The wallet result (17 Nov 2026, loop 1; Head of Design's brief §2; 18 Nov 2026: the three states and held vs plan,
 * Design addendum §1–§2). One column on every screen: «محفظتك جاهزة», the spend in ink, the dark panel, then the cards.
 *
 * - No cards (C): «صرفك يقدر يرجع لك» and the suggested wallet's total; under it the cards to apply for.
 * - Gap of 200 riyals or more, every card checked (A): «يفوتك» and the gap; under it the cards to apply for, then
 *   «بطاقاتك الحين».
 * - Gap under 200, every card checked (B): «بطاقاتك ممتازة لصرفك» and his total; under it the offers on his cards.
 * - Otherwise (any card not checked): a total first, and the gap lower in a white card marked «تقدير». When the
 *   suggested wallet adds a card, that total is the suggested wallet's («المحفظة اللي نقترحها ترجع لك», Head of
 *   Product's words §2), because the hand above it shows the suggested cards; otherwise it is his own.
 *
 * 18 Nov 2026 (Design board 7, Nasser's yes): the result opens on the cards. The cards the panel's figure is about are
 * fanned like a hand above its edge, arriving one by one; then the figure counts up. Under it, shorter rows.
 *
 * His own cards say «معك» and have no button; a card he holds that costs more than it adds says «تكلّفك X ريال
 * بالسنة» in ink (never red, never «cancel»). A card the suggested wallet adds says «نقترح» and carries «قدّم الآن»,
 * before and after «احفظها»: saving keeps the plan and never marks a card as his.
 */
/** «بطاقتك» for one card, «بطاقاتك» for more (the Copywriter's counting rule). */
const yours = (n: number): string => (n === 1 ? "بطاقتك" : "بطاقاتك");

/**
 * Head of Design (round 4, R1; launch list, option a), 19 Nov 2026: whenever the panel names the suggested wallet and he
 * holds a card (the gap, cost and dropped states), the panel's small line is his own figure, and the rewards-and-fees
 * line moves into the «تقدير» card. Miles and points keep their own small line.
 */
function ownOnPanel(lead: string, view: ResultView | null, kind: KindTotal | null): view is ResultView & { heldNet: number } {
  return lead === "total" && view != null && view.state === "gap" && view.held.length > 0 && view.heldNet != null && !kind;
}

export interface ResultCard {
  card: CreditCard;
  /** Its figures on this spend, from the wallet it sits in. */
  r?: HeldResult;
  /** A held card the suggested wallet leaves out: what keeping it costs a year. */
  costs?: number | null;
  role?: CardRole;
}

export interface ResultView {
  state: ResultState;
  /** Every card in both wallets is checked by the Data Analyst: the panel may lead with the gap. */
  gapFirst: boolean;
  held: ResultCard[];
  /** The cards to apply for: what the suggested wallet adds (with no cards held, all of it). */
  plan: ResultCard[];
  heldH: Holdings | null;
  sugH: Holdings | null;
  heldNet: number | null;
  sugNet: number | null;
  gap: number | null;
}

export function WalletResult({
  title,
  total,
  prefAr,
  ownCount,
  onEditAnswers,
  estimate,
  onEditEstimate,
  view,
  kind,
  kindWorthAr,
  busy,
  failed,
  onRetry,
  offers,
  onAdd,
  addRef,
  onOwn,
  save,
  onShare,
  basisAr,
}: {
  title: string;
  total: number;
  /** «، وتبي أميال» when he asked for a kind of reward. */
  prefAr: string;
  /** Cards of his own. */
  ownCount: number;
  onEditAnswers: () => void;
  estimate: boolean;
  onEditEstimate: () => void;
  view: ResultView | null;
  /** Miles or points asked for: the leading total is in their unit. */
  kind: KindTotal | null;
  /** Miles or points: what they are worth («تعادل …»), worded by the page. */
  kindWorthAr?: string;
  busy: boolean;
  failed: boolean;
  onRetry?: () => void;
  /** The offers on his own cards (state B). */
  offers?: { list: WalletOffer[]; today: string; heldOf: (o: WalletOffer) => CreditCard[] } | null;
  onAdd?: () => void;
  addRef?: RefObject<HTMLButtonElement | null>;
  /** No cards of his own: «معك بطاقات؟». */
  onOwn?: () => void;
  /** «احفظها»: keeps the suggested wallet as his plan; `savedAr` says where it is kept. */
  save?: { saved: boolean; onSave: () => void; savedAr: string } | null;
  onShare?: () => void;
  basisAr?: string;
}) {
  const lead: "wait" | "none" | "gap" | "fine" | "total" = !view || (busy && !view) ? "wait" : view.state === "none" ? "none" : view.gapFirst ? view.state : "total";
  const plan = view?.plan ?? [];
  const held = view?.held ?? [];
  // The panel's figure is about the suggested wallet unless it leaves his cards as they are.
  const ownTotal = lead === "fine" || (lead === "total" && view?.state !== "gap");
  const kept = held.filter((c) => c.costs == null);
  const handOf = (list: ResultCard[], tag?: string): KHandCard[] => list.map((c) => ({ key: c.card.id, art: <CardArt card={c.card} />, tag }));
  // Architect, 18 Nov 2026 (R1): whenever he holds a card and the hand is the wallet we suggest, every card in it says
  // whose it is: «معك» or «نقترح». With no card of his, or with his own wallet on the panel, the hand needs no tags.
  const tagged = !ownTotal && held.length > 0;
  const hand: KHandCard[] =
    lead === "wait" || !view ? [] : ownTotal ? handOf(held) : [...handOf(kept, tagged ? "معك" : undefined), ...handOf(plan, tagged ? "نقترح" : undefined)];

  return (
    <div className="k k-page k-page--result k-page--wide" data-testid="wallet-result" data-state={view ? `${view.state}${view.gapFirst ? "" : "-estimate"}` : "wait"}>
      <KPageHeader
        crumbs={[{ label: "الرئيسية", href: "/" }, { label: "محفظتي" }]}
        crumbsWide
        title={title}
        line={
          <span data-testid="wallet-answers">
            على صرف <KMoney sar={total} back={false} /> بالشهر{prefAr}
            {ownCount > 0 ? `، ومعك ${cardsAr(ownCount)}` : ""}.
          </span>
        }
      />

      {/* 18 Nov 2026 (loop 1.1, «the computer view»): on a computer the cards and the total sit on one side and the
          rows on the other; on a phone the columns are not there and the order is the same. */}
      <div className="k-cols">
      <div className="k-col k-col--side">
      <SealSpend.Provider value={total}>
      <KReveal cards={hand} reserve={lead === "wait" && !failed}>
        <Panel lead={lead} view={view} kind={kind} kindWorthAr={kindWorthAr} busy={busy} failed={failed} onRetry={onRetry} empty={held.length === 0 && plan.length === 0} countAfterMs={hand.length > 0 ? handLandsMs(hand.length) : undefined} />
      </KReveal>
      </SealSpend.Provider>
      {/* Head of Product's words §2: one line under every panel, and the way to change the numbers. Design, 18 Nov 2026:
          under the panel, not in it, so the first card shows on the first screen; and «عدّل الأرقام» is the only edit link. */}
      <p className="k-basis" data-testid="text-wallet-basis">
        {estimate ? "حسبناها على صرف تقديري، ولو تسدد المبلغ كامل كل شهر." : "حسبناها على صرفك اللي كتبته، ولو تسدد المبلغ كامل كل شهر."}{" "}
        {/* In the line, as on Design's board 7; its tap area still reaches 44 px. */}
        <button type="button" className="k k-link k-link--inline" onClick={estimate ? onEditEstimate : onEditAnswers} data-testid="button-wallet-estimate-edit">
          عدّل الأرقام
        </button>
      </p>
      </div>
      <div className="k-col">

      {lead === "none" && plan.length > 0 ? <PlanRows cards={plan} label="بطاقات المحفظة اللي نقترحها" inUnits={kind != null} /> : null}

      {/* 20 Nov 2026 (Nasser, 17:30: «the wallet shows your cards organized»): whoever holds cards sees them first, each
          with the bank and where it is used; the cards we suggest follow under their own title. */}
      {lead === "gap" ? (
        <>
          <HeldRows cards={held} size="short" title={yours(held.length)} inUnits={kind != null} />
          {plan.length > 0 ? <PlanRows cards={plan} label="البطاقات اللي نقترحها" title="نقترح تضيف" inUnits={kind != null} /> : null}
        </>
      ) : null}

      {lead === "fine" ? (
        <>
          <OfferRows offers={offers} />
          <HeldRows cards={held} size="compact" title={`${yours(held.length)} الحين`} inUnits={kind != null} />
        </>
      ) : null}

      {lead === "total" && view ? (
        view.state === "gap" && view.gap != null ? (
          // His cards lead (20 Nov 2026), then the cards to apply for, then the gap against his cards, marked «تقدير».
          <>
            <HeldRows cards={held} size="short" title={yours(held.length)} inUnits={kind != null} />
            {plan.length > 0 ? <PlanRows cards={plan} label="البطاقات اللي نقترحها" title="نقترح تضيف" inUnits={kind != null} /> : null}
            <KCard labelledBy="wr-gap-t" testId="wallet-gap">
              <KLabel>تقدير</KLabel>
              <h2 id="wr-gap-t" className="k-card-title">
                يرجع لك زيادة <KMoney sar={view.gap} per="year" plus /> عن {yours(held.length)} الحين
              </h2>
              <Compare
                heldNet={view.heldNet}
                sugNet={view.sugNet}
                heldCount={held.length}
                onPanel={false}
                sugDetail={
                  ownOnPanel(lead, view, kind) && view.sugH ? (
                    <>
                      <KMoney sar={view.sugH.rewards} /> مكافآت، ناقص <KMoney sar={view.sugH.fees + view.sugH.fxCost} back={false} /> رسوم
                    </>
                  ) : null
                }
              />
              <p className="k-text-2">بعض أرقام البطاقات ما تحققنا منها بعد.</p>
            </KCard>
          </>
        ) : (
          <>
            <HeldRows cards={held} size="short" inUnits={kind != null} />
            {view.state === "fine" ? <OfferRows offers={offers} /> : null}
          </>
        )
      ) : null}

      {onAdd && held.length < WALLET_MAX_CARDS ? (
        <KButton variant="secondary" block onClick={onAdd} buttonRef={addRef} testId="button-wallet-add">
          <Plus aria-hidden /> {held.length > 0 ? "أضف أو شيل بطاقة" : "أضف بطاقة"}
        </KButton>
      ) : null}
      {onOwn ? (
        <div className="k-row">
          <KButton variant="link" onClick={onOwn} testId="button-wallet-own">
            معك بطاقات؟ أضفها وشوف كم ترجع
          </KButton>
        </div>
      ) : null}

      {plan.length > 0 && lead !== "fine" && lead !== "wait" ? (
        <div className="k-stack">
          <p className="k-text-2">«قدّم الآن» يفتح موقع البنك. ما نطلب بياناتك، والموافقة عند البنك.</p>
          {save ? (
            <KButton variant="secondary" block onClick={save.saved ? undefined : save.onSave} disabled={save.saved} testId="button-wallet-keep-built">
              {save.saved ? (
                <>
                  <Check aria-hidden /> {save.savedAr}
                </>
              ) : (
                "احفظها"
              )}
            </KButton>
          ) : null}
          {/* §6 Accounts: «احفظها بحسابي», hidden while sign-in is off. */}
          {ACCOUNTS_OPEN ? (
            <KButton variant="secondary" block href={`/sign-in?redirect_url=${encodeURIComponent("/my-wallet")}`} testId="link-wallet-save-account">
              احفظها بحسابي
            </KButton>
          ) : null}
          {onShare ? (
            <div className="k-row">
              <KButton variant="link" onClick={onShare} testId="button-wallet-share">
                ارسلها لربعك
              </KButton>
            </div>
          ) : null}
          {basisAr ? (
            <details className="k-text-2">
              <summary className="k-link">كيف اخترناها؟</summary>
              <p className="k-text-2">{basisAr}</p>
            </details>
          ) : null}
        </div>
      ) : null}
      </div>
      </div>
    </div>
  );
}

/** The dark panel: what leads depends on the state (see above). */
function Panel({
  lead,
  view,
  kind,
  kindWorthAr,
  busy,
  failed,
  onRetry,
  empty,
  children,
  countAfterMs,
}: {
  lead: "wait" | "none" | "gap" | "fine" | "total";
  view: ResultView | null;
  kind: KindTotal | null;
  kindWorthAr?: string;
  busy: boolean;
  failed: boolean;
  onRetry?: () => void;
  empty: boolean;
  children?: ReactNode;
  countAfterMs?: number;
}) {
  if (lead === "wait" || !view) {
    return (
      <KTotal label={failed ? "ما قدرنا نحسب الحين" : "نحسب المحفظة"} sar={null} size="total" testId="text-wallet-net" busy={!failed}>
        {failed && onRetry ? (
          <div className="k-row">
            <KButton variant="link" onPanel onClick={onRetry} testId="button-wallet-retry">
              جرّب مرة ثانية
            </KButton>
          </div>
        ) : null}
        {children}
      </KTotal>
    );
  }
  if (lead === "gap" && view.gap != null) {
    return (
      <KTotal label="يرجع لك زيادة" sar={view.gap} plus unit="ريال بالسنة" size="total" testId="text-wallet-gap" busy={busy} countAfterMs={countAfterMs} sub={<Compare heldNet={view.heldNet} sugNet={view.sugNet} heldCount={view.held.length} onPanel />}>
        {children}
      </KTotal>
    );
  }
  if (lead === "fine") {
    const net = view.heldNet ?? 0;
    return (
      <KTotal
        headline={
          <>
            <Check aria-hidden /> {yours(view.held.length)} ممتازة لصرفك
          </>
        }
        label={net < 0 ? "تكلّفك" : "ترجع لك"}
        sar={net}
        minus={net < 0}
        unit="ريال بالسنة"
        size="figure"
        sub="ما لقينا بطاقة تزيدها 200 ريال بالسنة أو أكثر."
        testId="text-wallet-net"
        busy={busy}
        countAfterMs={countAfterMs}
      >
        {children}
      </KTotal>
    );
  }
  // «none» leads with the suggested wallet's total; «total» with the suggested wallet's when it adds a card (the hand
  // shows those cards), and with his own when it doesn't.
  const sug = lead === "none" || view.state === "gap";
  const h = sug ? view.sugH : view.heldH;
  const net = sug ? view.sugNet : view.heldNet;
  const minus = net != null && net < 0 && !kind;
  // Head of Product's words §2: «صرفك يقدر يرجع لك … بالبطاقات اللي نقترحها لك» with no cards; «المحفظة اللي نقترحها
  // ترجع لك» when a card isn't checked; his own total («بطاقاتك ترجع لك», or «تكلّفك» in white with no mint when they
  // cost more than they return) when nothing is added.
  const label = empty
    ? "محفظتك فاضية"
    : kind
      ? lead === "none"
        ? "صرفك يقدر يجمع لك بالسنة"
        : sug
          ? "المحفظة اللي نقترحها تجمع لك بالسنة"
          : `${yours(view.held.length)} تجمع لك بالسنة`
      : lead === "none"
        ? "صرفك يقدر يرجع لك"
        : sug
          ? "المحفظة اللي نقترحها ترجع لك"
          : minus
            ? "تكلّفك"
            : `${yours(view.held.length)} ترجع لك`;
  const sub = !h ? null : ownOnPanel(lead, view, kind) ? (
    <OwnLine heldNet={view.heldNet} count={view.held.length} />
  ) : kind ? (
    <>
      تعادل {kindWorthAr}. صافي المحفظة {net != null && net < 0 ? `ناقص ${num(-net)} ريال` : `${num(net ?? 0)} ريال`} بعد الرسوم
    </>
  ) : lead === "none" ? (
    "بالبطاقات اللي نقترحها لك"
  ) : minus ? (
    `${num(h.rewards)} ريال مكافآت، ناقص ${num(h.fees + h.fxCost)} ريال رسوم`
  ) : (
    <>
      <KMoney sar={h.rewards} /> مكافآت، ناقص <KMoney sar={h.fees + h.fxCost} back={false} /> رسوم
    </>
  );
  return (
    <KTotal label={label} sar={empty ? null : kind ? kind.units : net} minus={minus || kind != null} unit={kind ? kind.unitAr : "ريال بالسنة"} size="total" sub={sub} testId="text-wallet-net" busy={busy} countAfterMs={countAfterMs}>
      {children}
    </KTotal>
  );
}

/** «بطاقاتك الحين: …» and «اللي نقترحها: …». On the panel: mint for money back, white for a wallet that costs. */
function Compare({ heldNet, sugNet, heldCount, onPanel, sugDetail }: { heldNet: number | null; sugNet: number | null; heldCount: number; onPanel: boolean; sugDetail?: ReactNode }) {
  const line = (n: number | null) =>
    n == null ? null : n < 0 ? (
      <span className={onPanel ? "is-cost" : "k-money k-money--ink"}>تكلّفك {num(-n)} ريال بالسنة</span>
    ) : onPanel ? (
      <>
        ترجع لك <span className="is-back">{num(n)} ريال بالسنة</span>
      </>
    ) : (
      <>
        ترجع لك <KMoney sar={n} per="year" />
      </>
    );
  return (
    <span className={onPanel ? "k-total-compare" : "k-stack"} data-testid="wallet-compare">
      <span>
        {yours(heldCount)} الحين: {line(heldNet)}
      </span>
      {sugDetail ? (
        <span className="k-moneyline-two">
          <span>اللي نقترحها: {line(sugNet)}</span>
          <span className="k-moneyline-fee" data-testid="wallet-sug-breakdown">
            {sugDetail}
          </span>
        </span>
      ) : (
        <span>اللي نقترحها: {line(sugNet)}</span>
      )}
    </span>
  );
}

/**
 * Option a (Head of Design): the panel's small line when it names the suggested wallet and he holds a card. White at
 * 13 px; his cost at weight 700 with no minus, no mint and no red; money back in mint.
 */
function OwnLine({ heldNet, count }: { heldNet: number; count: number }) {
  return (
    <span className="k-total-own" data-testid="wallet-own-line">
      {yours(count)} الحين:{" "}
      {heldNet < 0 ? (
        <span className="is-cost">تكلّفك {num(-heldNet)} ريال بالسنة</span>
      ) : (
        <>
          ترجع لك <span className="is-back">{num(heldNet)} ريال بالسنة</span>
        </>
      )}
    </span>
  );
}

/** The cards to apply for: «نقترح», their yearly return in green, and «قدّم الآن». */
function PlanRows({ cards, label, title, inUnits }: { cards: ResultCard[]; label: string; title?: string; inUnits: boolean }) {
  const list = (
    <ul className="k-cardrows" data-wallet-lineup aria-label={label} data-testid="wallet-plan">
      {cards.map(({ card, r, role }) => {
        const Icon = categoryIcon(role?.key);
        return (
          <KCardRow
            key={card.id}
            size="short"
            art={<CardArt card={card} />}
            tag="نقترح"
            name={shortCardName(card.nameAr, card.bank.slug)}
            bank={bankNameAr(card.bank.slug, card.bank.nameAr)}
            role={role ? { icon: Icon ? <Icon aria-hidden /> : undefined, label: role.labelAr } : null}
            money={planMoney(r, inUnits)}
            action={<ApplyAction card={card} />}
            testId={`wallet-row-${card.slug}`}
          />
        );
      })}
    </ul>
  );
  if (!title) return list;
  return (
    <section className="k-stack" aria-labelledby="wr-plan-t">
      <h2 id="wr-plan-t" className="k-section-title">
        {title}
      </h2>
      {list}
    </section>
  );
}

/** His own cards: «معك», no button; the figure is what each leaves him on this spend, or what it costs. */
function HeldRows({ cards, size, title, inUnits }: { cards: ResultCard[]; size: "compact" | "short"; title?: string; inUnits: boolean }) {
  if (cards.length === 0) return null;
  const list = (
    <ul className="k-cardrows" aria-label={title ?? "بطاقاتك"} data-testid="wallet-held">
      {cards.map(({ card, r, costs, role }) => {
        const Icon = categoryIcon(role?.key);
        return (
          <KCardRow
            key={card.id}
            size={size}
            art={<CardArt card={card} />}
            tag="معك"
            name={shortCardName(card.nameAr, card.bank.slug)}
            bank={size === "short" ? bankNameAr(card.bank.slug, card.bank.nameAr) : undefined}
            role={size === "short" && role && costs == null ? { icon: Icon ? <Icon aria-hidden /> : undefined, label: role.labelAr } : null}
            money={heldMoney(r, costs, inUnits)}
            testId={`wallet-row-${card.slug}`}
          />
        );
      })}
    </ul>
  );
  if (!title) return list;
  return (
    <section className="k-stack" aria-labelledby="wr-held-t">
      <h2 id="wr-held-t" className="k-section-title">
        {title}
      </h2>
      {list}
    </section>
  );
}

function OfferRows({ offers }: { offers?: { list: WalletOffer[]; today: string; heldOf: (o: WalletOffer) => CreditCard[] } | null }) {
  if (!offers || offers.list.length === 0) return null;
  return (
    <section className="k-stack" aria-labelledby="wr-offers-t" data-testid="wallet-fine-offers">
      <h2 id="wr-offers-t" className="k-section-title">
        عروض على بطاقاتك
      </h2>
      <ul className="ot-tiles">
        {offers.list.map((o) => (
          <OfferTile key={o.id} offer={o} today={offers.today} held={offers.heldOf(o)} where="my_wallet_result" />
        ))}
      </ul>
    </section>
  );
}

/**
 * R4 (Head of Product; Design round 4, 18 Nov 2026): every row's figure is after its own fees, so the rows add up to the
 * panel. Two lines beside the button: «ترجع لك 2,680 ريال بالسنة», and under it «بعد رسومها 200 ريال» at 13 px in the
 * secondary ink (fees are ink, never red). A card with no fee keeps one line. When the panel counts miles or points,
 * those cards keep their own unit and the fee line says what the card costs a year; under a panel in riyals they show
 * their riyals after fees, marked «≈».
 */
function feeLine(r: HeldResult): ReactNode {
  const fees = Math.round(r.fee + r.fxCost);
  if (fees <= 0) return null;
  return <span className="k-moneyline-fee">{r.kind === "miles" || r.kind === "points" ? `رسومها ${num(fees)} ريال بالسنة` : `بعد رسومها ${num(fees)} ريال`}</span>;
}

function afterFees(r: HeldResult, inUnits: boolean): ReactNode {
  const fee = feeLine(r);
  const units = (r.kind === "miles" || r.kind === "points") && r.unitAr;
  if (units && !inUnits) {
    // A miles or points card under a panel in riyals: its riyals after fees first, so the rows still add up to the
    // panel, marked «≈» (miles and points are valued, not paid); its unit and its fees under them.
    const fees = Math.round(r.fee + r.fxCost);
    return (
      <span className="k-moneyline-two">
        {r.net < 0 ? (
          <span className="k-money k-money--ink">تكلّفك ≈ {num(-r.net)} ريال بالسنة</span>
        ) : (
          <span>
            ترجع لك ≈ <KMoney sar={r.net} per="year" />
          </span>
        )}
        <span className="k-moneyline-fee">
          {num(r.yearlyUnits)} {r.unitAr}
          {fees > 0 ? `، بعد رسومها ${num(fees)} ريال` : ""}
        </span>
      </span>
    );
  }
  if (units) {
    return (
      <span className="k-moneyline-two">
        <span>
          {num(r.yearlyUnits)} {r.unitAr} بالسنة، تعادل <KMoney sar={r.rewardsSar} />
        </span>
        {fee}
      </span>
    );
  }
  if (r.net < 0) return <span className="k-money k-money--ink">تكلّفك {num(-r.net)} ريال بالسنة</span>;
  return (
    <span className="k-moneyline-two">
      <span>
        ترجع لك <KMoney sar={r.net} per="year" />
      </span>
      {fee}
    </span>
  );
}

/** A suggested card's line: what it leaves him a year after its fees (green). */
function planMoney(r: HeldResult | undefined, inUnits: boolean): ReactNode {
  if (!r) return " ";
  if (r.monthlySpend === 0) return <span className="k-text-2">ما تحتاجها على صرفك</span>;
  if (!r.priced) return <span className="k-text-2">غير محسوبة</span>;
  return afterFees(r, inUnits);
}

/** A held card's line: what it leaves him after its fees (green), or «تكلّفك X ريال بالسنة» in ink. */
function heldMoney(r: HeldResult | undefined, costs: number | null | undefined, inUnits: boolean): ReactNode {
  if (costs != null && costs > 0) return <span className="k-money k-money--ink">تكلّفك {num(costs)} ريال بالسنة</span>;
  if (!r) return " ";
  if (r.monthlySpend === 0) return <span className="k-text-2">ما تحتاجها على صرفك</span>;
  if (!r.priced) return <span className="k-text-2">غير محسوبة</span>;
  return afterFees(r, inUnits);
}

/** «قدّم الآن» on a suggested card (the bank's page), or its card page when we have no bank link. */
function ApplyAction({ card }: { card: CreditCard }) {
  const apply = cardApplyTarget(card);
  if (!apply) {
    return (
      <KButton variant="secondary" size="row" href={`/cards/${card.slug}`}>
        صفحة البطاقة
      </KButton>
    );
  }
  return (
    <KButton size="row" href={apply.href} external rel="noopener" onClick={() => trackCardApplyClick(card, "my_wallet", "apply", apply.destination)} testId={`link-wallet-apply-${card.slug}`} ariaLabel={`قدّم الآن على ${card.nameAr}`}>
      قدّم الآن <ExternalLink aria-hidden />
    </KButton>
  );
}
