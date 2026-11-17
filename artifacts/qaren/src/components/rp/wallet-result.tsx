import type { ReactNode, RefObject } from "react";
import { ExternalLink, Plus } from "lucide-react";
import type { CreditCard } from "@workspace/api-client-react";
import { KButton, KCardRow, KChip, KLabel, KMoney, KPageHeader, KTotal } from "@/components/kit";
import { CardArt, ROLE_ICON } from "@/components/rp/wallet-phone";
import { cardApplyTarget, trackCardApplyClick } from "@/lib/apply-link";
import { ACCOUNTS_OPEN } from "@/lib/features";
import { WALLET_MAX_CARDS, cardsAr, num, sar, type CardRole, type HeldResult, type Holdings, type KindTotal } from "@/lib/my-wallet";

/**
 * The wallet result on a phone (17 Nov 2026, loop 1; Head of Design's brief §2): no drawn phone. «محفظتك جاهزة», the
 * spend in ink, the total on the dark panel (40 px), one full card row per card (each proposed card's «قدّم الآن»
 * is its row's action), «احفظها» as a secondary button and «ارسلها لربعك» as a text link. Wide screens keep the
 * design pass's phone (pages/my-wallet.tsx).
 */
export interface ResultTabs {
  rayyan: boolean;
  onMine: () => void;
  onRayyan: () => void;
}

export function WalletResult({
  title,
  total,
  prefAr,
  ownCount,
  onEditAnswers,
  estimate,
  onEditEstimate,
  cards,
  byCard,
  roles,
  h,
  kind,
  busy,
  failed,
  empty,
  preview,
  tabs,
  haveIds,
  onAdd,
  addRef,
  onRemove,
  onOwn,
  keep,
  onBack,
  onShare,
  basisAr,
  gainSar,
  kindWorthAr,
}: {
  title: string;
  total: number;
  /** «، وتبي أميال» when he asked for a kind of reward. */
  prefAr: string;
  /** Cards of his own (not the proposed ones). */
  ownCount: number;
  onEditAnswers: () => void;
  estimate: boolean;
  onEditEstimate: () => void;
  cards: CreditCard[];
  byCard: Map<number, HeldResult>;
  roles: Map<number, CardRole>;
  h: Holdings | null;
  /** Miles or points asked for: the figure is in their unit. */
  kind: KindTotal | null;
  busy: boolean;
  failed: boolean;
  empty: boolean;
  /** The wallet on screen is the one Riyal+ proposes, not his own. */
  preview: boolean;
  tabs?: ResultTabs;
  haveIds: number[];
  onAdd?: () => void;
  addRef?: RefObject<HTMLButtonElement | null>;
  onRemove?: (id: number) => void;
  /** A newcomer looking at the proposed wallet: «معك بطاقات؟». */
  onOwn?: () => void;
  keep?: { label: string; onKeep: () => void };
  onBack?: () => void;
  onShare?: () => void;
  basisAr?: string;
  /** How much more the proposed wallet returns than his own, when it does. */
  gainSar?: number | null;
  /** Miles or points: what they are worth («تعادل …»), worded by the page. */
  kindWorthAr?: string;
}) {
  const net = h?.net ?? null;
  const minus = net != null && net < 0 && !kind;
  const label = empty ? (busy ? "نجهّز المحفظة" : "محفظتك فاضية") : !h ? (failed ? "ما قدرنا نحسب الحين" : "نحسب المحفظة") : kind ? "تجمع لك بالسنة" : minus ? "تكلّفك بالسنة" : "ترجع لك بالسنة بعد الرسوم";
  const sub = !h ? null : kind ? (
    <>
      تعادل {kindWorthAr}. صافي المحفظة {net != null && net < 0 ? `ناقص ${sar(-net)}` : sar(net ?? 0)} بعد الرسوم
    </>
  ) : (
    <>
      <KMoney sar={h.rewards} /> مكافآت، ناقص <KMoney sar={h.fees + h.fxCost} back={false} /> رسوم
    </>
  );
  return (
    <div className="k k-page" data-testid="wallet-result">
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

      {tabs ? (
        <div className="k-chips" role="group" aria-label="أي محفظة">
          <KChip chosen={!tabs.rayyan} onClick={tabs.onMine} testId="tab-wallet-mine">
            محفظتي
          </KChip>
          <KChip chosen={tabs.rayyan} onClick={tabs.onRayyan} testId="tab-wallet-rayyan">
            محفظة ريال+
          </KChip>
        </div>
      ) : null}

      <KTotal label={label} sar={empty ? null : kind ? kind.units : net} minus={minus || kind != null} unit={kind ? kind.unitAr : "ريال"} size="total" sub={sub} testId="text-wallet-net" busy={busy}>
        {preview && gainSar != null && gainSar > 0 ? (
          <p className="k-total-sub">
            <KMoney sar={gainSar} /> أكثر من محفظتك الحالية.
          </p>
        ) : null}
        {estimate ? (
          <div className="k-row">
            <KButton variant="link" onPanel onClick={onEditEstimate} testId="button-wallet-estimate-edit">
              حسبناها على صرف تقديري. عدّل الأرقام
            </KButton>
          </div>
        ) : null}
      </KTotal>

      {cards.length > 0 ? (
        <ul className="k-cardrows" data-wallet-lineup aria-label={preview ? "بطاقات المحفظة المقترحة" : "بطاقات محفظتي"}>
          {cards.map((card) => {
            const r = byCard.get(card.id);
            const role = roles.get(card.id);
            const Icon = role ? ROLE_ICON[role.key as keyof typeof ROLE_ICON] : undefined;
            return (
              <KCardRow
                key={card.id}
                size="full"
                art={<CardArt card={card} />}
                name={card.nameAr}
                bank={card.bank.nameAr}
                role={role && cards.length > 1 ? { icon: Icon ? <Icon aria-hidden /> : undefined, label: role.labelAr, use: role.useAr } : null}
                money={rowMoney(r)}
                action={rowAction(card, { preview, have: haveIds.includes(card.id), onRemove })}
                testId={`wallet-row-${card.slug}`}
              />
            );
          })}
        </ul>
      ) : null}

      {onAdd && cards.length < WALLET_MAX_CARDS ? (
        <KButton variant="secondary" block onClick={onAdd} buttonRef={addRef} testId="button-wallet-add">
          <Plus aria-hidden /> أضف بطاقة
        </KButton>
      ) : null}
      {onOwn ? (
        <div className="k-row">
          <KButton variant="link" onClick={onOwn} testId="button-wallet-own">
            معك بطاقات؟ أضفها وشوف كم ترجع
          </KButton>
        </div>
      ) : null}

      {preview ? (
        <div className="k-stack">
          <p className="k-text-2">«قدّم الآن» يفتح موقع البنك. ما نطلب بياناتك، والموافقة عند البنك.</p>
          {keep ? (
            <KButton variant="secondary" block onClick={keep.onKeep} testId="button-wallet-keep-built">
              {keep.label}
            </KButton>
          ) : null}
          {onBack ? (
            <KButton variant="secondary" block onClick={onBack} testId="button-wallet-back">
              رجّع محفظتي
            </KButton>
          ) : null}
          {/* §6 Accounts: «احفظها بحسابي», hidden while sign-in is off. */}
          {ACCOUNTS_OPEN ? (
            <KButton variant="secondary" block href={`/sign-in?redirect_url=${encodeURIComponent("/my-wallet")}`} testId="link-wallet-save-account">
              احفظها بحسابي
            </KButton>
          ) : null}
          <div className="k-row">
            {onShare ? (
              <KButton variant="link" onClick={onShare} testId="button-wallet-share">
                ارسلها لربعك
              </KButton>
            ) : null}
          </div>
          {basisAr ? (
            <details className="k-text-2">
              <summary className="k-link">كيف اختارها؟</summary>
              <p className="k-text-2">{basisAr}</p>
            </details>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/** One money line per card: what it returns a year (green), or why there is no figure. */
function rowMoney(r: HeldResult | undefined): ReactNode {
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

/** One action per card: «قدّم الآن» on a proposed card, «معك» on one he holds, «شيلها» on his own wallet. */
function rowAction(card: CreditCard, { preview, have, onRemove }: { preview: boolean; have: boolean; onRemove?: (id: number) => void }): ReactNode {
  if (preview) {
    if (have) return <KLabel>معك</KLabel>;
    const apply = cardApplyTarget(card);
    if (!apply) {
      return (
        <KButton variant="secondary" size="row" href={`/cards/${card.slug}`}>
          صفحة البطاقة
        </KButton>
      );
    }
    return (
      <KButton size="row" href={apply.href} external rel="noreferrer" onClick={() => trackCardApplyClick(card, "my_wallet", "apply", apply.destination)} testId={`link-wallet-apply-${card.slug}`} ariaLabel={`قدّم الآن على ${card.nameAr}`}>
        قدّم الآن <ExternalLink aria-hidden />
      </KButton>
    );
  }
  if (onRemove) {
    return (
      <KButton variant="link" onClick={() => onRemove(card.id)} ariaLabel={`شيل ${card.nameAr} من محفظتي`}>
        شيلها من محفظتي
      </KButton>
    );
  }
  return null;
}
