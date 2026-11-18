import type { ReactNode, RefObject } from "react";
import { Check, ExternalLink, Plus } from "lucide-react";
import type { CreditCard } from "@workspace/api-client-react";
import { KButton, KCard, KCardRow, KLabel, KMoney, KPageHeader, KTotal } from "@/components/kit";
import { OfferTile } from "@/components/rp/offer-tile";
import { shortCardName } from "@/lib/offer-words";
import { CardArt, ROLE_ICON } from "@/components/rp/wallet-phone";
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
 * - Otherwise (any card not checked): his total first, his cards, then the gap lower in a white card marked «تقدير».
 *
 * His own cards say «معك» and have no button; a card he holds that costs more than it adds says «تكلّفك X ريال
 * بالسنة» in ink (never red, never «cancel»). A card the suggested wallet adds says «نقترح» and carries «قدّم الآن»,
 * before and after «احفظها»: saving keeps the plan and never marks a card as his.
 */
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

  return (
    <div className="k k-page" data-testid="wallet-result" data-state={view ? `${view.state}${view.gapFirst ? "" : "-estimate"}` : "wait"}>
      <KPageHeader
        crumbs={[{ label: "الرئيسية", href: "/" }, { label: "محفظتي" }]}
        title={title}
        line={
          <span data-testid="wallet-answers">
            على صرف <KMoney sar={total} back={false} /> بالشهر{prefAr}
            {ownCount > 0 ? `، ومعك ${cardsAr(ownCount)}` : ""}.
          </span>
        }
      >
        <div className="k-row">
          <KButton variant="link" onClick={onEditAnswers} testId="button-wallet-edit-answers">
            عدّل إجاباتك
          </KButton>
        </div>
      </KPageHeader>

      <Panel lead={lead} view={view} kind={kind} kindWorthAr={kindWorthAr} busy={busy} failed={failed} onRetry={onRetry} empty={held.length === 0 && plan.length === 0}>
        {/* Head of Product's words §2: one line under every panel, and the way to change the numbers. */}
        <p className="k-total-sub" data-testid="text-wallet-basis">
          {estimate ? "حسبناها على صرف تقديري، ولو تسدد المبلغ كامل كل شهر." : "حسبناها على صرفك اللي كتبته، ولو تسدد المبلغ كامل كل شهر."}
        </p>
        <div className="k-row">
          <KButton variant="link" onPanel onClick={estimate ? onEditEstimate : onEditAnswers} testId="button-wallet-estimate-edit">
            عدّل الأرقام
          </KButton>
        </div>
      </Panel>

      {lead === "none" && plan.length > 0 ? <PlanRows cards={plan} label="بطاقات المحفظة اللي نقترحها" /> : null}

      {lead === "gap" ? (
        <>
          {plan.length > 0 ? <PlanRows cards={plan} label="البطاقات اللي نقترحها" /> : null}
          <HeldRows cards={held} size="compact" title="بطاقاتك الحين" />
        </>
      ) : null}

      {lead === "fine" ? (
        <>
          <OfferRows offers={offers} />
          <HeldRows cards={held} size="compact" title="بطاقاتك الحين" />
        </>
      ) : null}

      {lead === "total" && view ? (
        <>
          <HeldRows cards={held} size="full" />
          {view.state === "gap" && view.gap != null ? (
            <>
              <KCard labelledBy="wr-gap-t" testId="wallet-gap">
                <KLabel>تقدير</KLabel>
                <h2 id="wr-gap-t" className="k-card-title">
                  يرجع لك زيادة <KMoney sar={view.gap} per="year" plus /> عن بطاقاتك الحين
                </h2>
                <Compare heldNet={view.heldNet} sugNet={view.sugNet} onPanel={false} />
                <p className="k-text-2">بعض أرقام البطاقات ما تحققنا منها بعد.</p>
              </KCard>
              {plan.length > 0 ? <PlanRows cards={plan} label="البطاقات اللي نقترحها" /> : null}
            </>
          ) : view.state === "fine" ? (
            <OfferRows offers={offers} />
          ) : null}
        </>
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
      <KTotal label="يرجع لك زيادة" sar={view.gap} plus unit="ريال بالسنة" size="total" testId="text-wallet-gap" busy={busy} sub={<Compare heldNet={view.heldNet} sugNet={view.sugNet} onPanel />}>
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
            <Check aria-hidden /> بطاقاتك ممتازة لصرفك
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
      >
        {children}
      </KTotal>
    );
  }
  // «none» leads with the suggested wallet's total; «total» with his own.
  const h = lead === "none" ? view.sugH : view.heldH;
  const net = lead === "none" ? view.sugNet : view.heldNet;
  const minus = net != null && net < 0 && !kind;
  // Head of Product's words §2: «صرفك يقدر يرجع لك … بالبطاقات اللي نقترحها لك» with no cards; his own total
  // («بطاقاتك ترجع لك», or «تكلّفك» in white with no mint when they cost more than they return) otherwise.
  const label = empty ? "محفظتك فاضية" : kind ? (lead === "none" ? "صرفك يقدر يجمع لك بالسنة" : "بطاقاتك تجمع لك بالسنة") : lead === "none" ? "صرفك يقدر يرجع لك" : minus ? "تكلّفك" : "بطاقاتك ترجع لك";
  const sub = !h ? null : kind ? (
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
    <KTotal label={label} sar={empty ? null : kind ? kind.units : net} minus={minus || kind != null} unit={kind ? kind.unitAr : "ريال بالسنة"} size="total" sub={sub} testId="text-wallet-net" busy={busy}>
      {children}
    </KTotal>
  );
}

/** «بطاقاتك الحين: …» and «اللي نقترحها: …». On the panel: mint for money back, white for a wallet that costs. */
function Compare({ heldNet, sugNet, onPanel }: { heldNet: number | null; sugNet: number | null; onPanel: boolean }) {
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
      <span>بطاقاتك الحين: {line(heldNet)}</span>
      <span>اللي نقترحها: {line(sugNet)}</span>
    </span>
  );
}

/** The cards to apply for: «نقترح», their yearly return in green, and «قدّم الآن». */
function PlanRows({ cards, label }: { cards: ResultCard[]; label: string }) {
  return (
    <ul className="k-cardrows" data-wallet-lineup aria-label={label} data-testid="wallet-plan">
      {cards.map(({ card, r, role }) => {
        const Icon = role ? ROLE_ICON[role.key as keyof typeof ROLE_ICON] : undefined;
        return (
          <KCardRow
            key={card.id}
            size="full"
            art={<CardArt card={card} />}
            tag="نقترح"
            name={shortCardName(card.nameAr)}
            bank={card.bank.nameAr}
            role={role && cards.length > 1 ? { icon: Icon ? <Icon aria-hidden /> : undefined, label: role.labelAr, use: role.useAr } : null}
            money={planMoney(r)}
            action={<ApplyAction card={card} />}
            testId={`wallet-row-${card.slug}`}
          />
        );
      })}
    </ul>
  );
}

/** His own cards: «معك», no button; the figure is what each leaves him on this spend, or what it costs. */
function HeldRows({ cards, size, title }: { cards: ResultCard[]; size: "compact" | "full"; title?: string }) {
  if (cards.length === 0) return null;
  const list = (
    <ul className="k-cardrows" aria-label={title ?? "بطاقاتك"} data-testid="wallet-held">
      {cards.map(({ card, r, costs, role }) => {
        const Icon = role ? ROLE_ICON[role.key as keyof typeof ROLE_ICON] : undefined;
        return (
          <KCardRow
            key={card.id}
            size={size}
            art={<CardArt card={card} />}
            tag="معك"
            name={shortCardName(card.nameAr)}
            bank={size === "full" ? card.bank.nameAr : undefined}
            role={size === "full" && role && cards.length > 1 ? { icon: Icon ? <Icon aria-hidden /> : undefined, label: role.labelAr, use: role.useAr } : null}
            money={heldMoney(r, costs)}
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

/** A suggested card's line: what it returns a year (green), in its own unit for miles and points. */
function planMoney(r: HeldResult | undefined): ReactNode {
  if (!r) return " ";
  if (r.monthlySpend === 0) return <span className="k-text-2">ما تحتاجها على صرفك</span>;
  if (!r.priced) return <span className="k-text-2">غير محسوبة</span>;
  if ((r.kind === "miles" || r.kind === "points") && r.unitAr) {
    return (
      <>
        {num(r.yearlyUnits)} {r.unitAr} بالسنة، تعادل <KMoney sar={r.rewardsSar} />
      </>
    );
  }
  return (
    <>
      ترجع لك <KMoney sar={r.rewardsSar} per="year" />
    </>
  );
}

/** A held card's line: what it leaves him after its fee (green), or «تكلّفك X ريال بالسنة» in ink. */
function heldMoney(r: HeldResult | undefined, costs: number | null | undefined): ReactNode {
  if (costs != null && costs > 0) return <span className="k-money k-money--ink">تكلّفك {num(costs)} ريال بالسنة</span>;
  if (!r) return " ";
  if (r.monthlySpend === 0) return <span className="k-text-2">ما تحتاجها على صرفك</span>;
  if (!r.priced) return <span className="k-text-2">غير محسوبة</span>;
  if ((r.kind === "miles" || r.kind === "points") && r.unitAr) {
    return (
      <>
        {num(r.yearlyUnits)} {r.unitAr} بالسنة، تعادل <KMoney sar={r.rewardsSar} />
      </>
    );
  }
  return (
    <>
      ترجع لك <KMoney sar={Math.max(0, r.net)} per="year" /> بعد رسومها
    </>
  );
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
