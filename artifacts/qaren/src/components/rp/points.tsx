import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { useAuth } from "@clerk/react";
import type { InsurancePlan, LoanProduct, MyPoints } from "@workspace/api-client-react";
import { getGetMyPointsQueryKey, useIssueLoyaltyCode, useMarkLoyaltyCelebrated } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { levelFor } from "@workspace/loyalty-rules";
import { ToastAction } from "@/components/ui/toast";
import { toast } from "@/hooks/use-toast";
import { useMyPoints, usePoints, type PointsPreview } from "@/hooks/use-points";
import { setPointsOutboundListener, type PointsOutboundClick } from "@/lib/apply-link";
import { trackEvent } from "@/lib/analytics";
import { formatNumber } from "@/lib/format";
import "./points.css";

/* ------------------------------------------------------------------ */
/* Coin                                                                */
/* ------------------------------------------------------------------ */

/** The «نجوم ريال+» coin: green disc, lime rim and star. Decorative; text always carries the meaning. */
export function Coin({ size = 20, className = "" }: { size?: number; className?: string }) {
  return (
    <span className={`rp-coin ${className}`} style={{ width: size, height: size }} aria-hidden>
      <svg viewBox="0 0 24 24" width={size} height={size} focusable="false">
        <circle cx="12" cy="12" r="11" className="rp-coin-disc" />
        <circle cx="12" cy="12" r="8.4" className="rp-coin-rim" />
        <path className="rp-coin-star" d="M12 6.6l1.6 3.4 3.7.4-2.8 2.5.8 3.7L12 14.7l-3.3 1.9.8-3.7-2.8-2.5 3.7-.4z" />
      </svg>
    </span>
  );
}

const COIN_SVG = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="12" cy="12" r="11" class="rp-coin-disc"/><circle cx="12" cy="12" r="8.4" class="rp-coin-rim"/><path class="rp-coin-star" d="M12 6.6l1.6 3.4 3.7.4-2.8 2.5.8 3.7L12 14.7l-3.3 1.9.8-3.7-2.8-2.5 3.7-.4z"/></svg>';

export const pointsText = (n: number) => `${formatNumber(n)} نقطة`;

/* ------------------------------------------------------------------ */
/* Chip                                                                */
/* ------------------------------------------------------------------ */

function amountNote(p: PointsPreview): string | null {
  if (p.kind === "loan") return p.amount != null ? `لتمويل ${formatNumber(p.amount)} ريال` : null;
  if (p.kind === "insurance") return p.amount != null ? `لقسط ${formatNumber(p.amount)} ريال` : null;
  return null;
}

/**
 * «+1,200 نقطة» — the points a product earns when opened through Riyal Plus.
 * Loans and insurance show the example amount and the cap: «≈ 1,000 نقطة لتمويل 100,000 ريال · حتى 3,000».
 * Points never change rankings; the chip only links to the program page.
 */
export function PointsChip({ preview, size = "sm", testId, className = "" }: { preview: PointsPreview; size?: "sm" | "md"; testId?: string; className?: string }) {
  const note = amountNote(preview);
  const showCap = preview.approx && preview.cap > preview.points;
  const label = [
    `${preview.approx ? "تقريباً " : ""}${pointsText(preview.points)} من «نجوم ريال+» عند فتح هذا المنتج عبر ريال+`,
    note,
    showCap ? `وحتى ${pointsText(preview.cap)}` : null,
  ].filter(Boolean).join("، ");
  return (
    <Link href="/points" className={`rp-points-chip rp-points-chip--${size} ${className}`} data-testid={testId} aria-label={label} title={note ? `${note} — كيف تكسب النقاط؟` : "كيف تكسب النقاط؟"}>
      <Coin size={size === "md" ? 24 : 18} />
      <span className="rp-points-chip-num">{preview.approx ? <>≈ <bdi dir="ltr">{formatNumber(preview.points)}</bdi></> : <bdi dir="ltr">+{formatNumber(preview.points)}</bdi>} نقطة</span>
      {/* Small chips sit in narrow row columns: the amount basis stays in the label and title, the cap stays visible. */}
      {((note && size === "md") || showCap) && (
        <span className="rp-points-chip-note">
          {note && size === "md" && <span className="whitespace-nowrap">{note}</span>}
          {note && size === "md" && showCap && " · "}
          {showCap && <span className="whitespace-nowrap">حتى <bdi dir="ltr">{formatNumber(preview.cap)}</bdi> نقطة</span>}
        </span>
      )}
    </Link>
  );
}

type ChipProps = { size?: "sm" | "md"; className?: string };

export function CardPointsChip({ cardId, ...rest }: ChipProps & { cardId: number }) {
  const lookup = usePoints();
  if (!lookup) return null;
  return <PointsChip preview={lookup.card(cardId)} testId={`chip-points-card-${cardId}`} {...rest} />;
}

/** `amount` follows the person's own amount where they typed one; otherwise the site's example amount. */
export function LoanPointsChip({ product, amount, ...rest }: ChipProps & { product: Pick<LoanProduct, "id" | "type">; amount?: number | null }) {
  const lookup = usePoints();
  if (!lookup) return null;
  return <PointsChip preview={lookup.loan(product, amount)} testId={`chip-points-loan-${product.id}`} {...rest} />;
}

/** `premium` is the yearly estimate already shown on the page (undefined = the site's example profile). */
export function InsurancePointsChip({ plan, premium, ...rest }: ChipProps & { plan: Pick<InsurancePlan, "id" | "type" | "basePremium" | "ratePercent" | "deductible" | "coverageLimit">; premium?: number | null }) {
  const lookup = usePoints();
  if (!lookup) return null;
  return <PointsChip preview={lookup.insurance(plan, premium)} testId={`chip-points-insurance-${plan.id}`} {...rest} />;
}

export function PlatformPointsChip({ platformId, ...rest }: ChipProps & { platformId: number }) {
  const lookup = usePoints();
  if (!lookup) return null;
  return <PointsChip preview={lookup.platform(platformId)} testId={`chip-points-platform-${platformId}`} {...rest} />;
}

/** Plain (non-link) version for places already inside a link, such as the bank directory's card tiles. */
export function CardPointsInline({ cardId, className = "" }: { cardId: number; className?: string }) {
  const lookup = usePoints();
  if (!lookup) return null;
  const p = lookup.card(cardId);
  return (
    <span className={`rp-points-inline ${className}`} data-testid={`text-points-card-${cardId}`}>
      <Coin size={16} /><bdi dir="ltr">+{formatNumber(p.points)}</bdi> نقطة
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Header pill (balance, level ring, count-up)                         */
/* ------------------------------------------------------------------ */

type PillView = { balance: number; progress: number };
let pillOverride: PillView | null = null;
const pillListeners = new Set<() => void>();
function setPillOverride(v: PillView | null) {
  pillOverride = v;
  pillListeners.forEach((l) => l());
}
const subscribePill = (l: () => void) => {
  pillListeners.add(l);
  return () => pillListeners.delete(l);
};

const celebratingTotal = (d: MyPoints) => d.celebrate.reduce((s, c) => s + c.points, 0);
const reducedMotion = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function LevelRing({ progress, size = 30, children }: { progress: number; size?: number; children: ReactNode }) {
  const r = size / 2 - 2;
  const c = 2 * Math.PI * r;
  return (
    <span className="rp-level-ring" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden focusable="false">
        <circle cx={size / 2} cy={size / 2} r={r} className="rp-level-ring-track" />
        <circle cx={size / 2} cy={size / 2} r={r} className="rp-level-ring-fill" strokeDasharray={c} strokeDashoffset={c * (1 - Math.max(0, Math.min(1, progress)))} />
      </svg>
      <span className="rp-level-ring-inner">{children}</span>
    </span>
  );
}

export function PointsPill() {
  const { data } = useMyPoints();
  const override = useSyncExternalStore(subscribePill, () => pillOverride, () => null);
  if (!data?.enabled) return null;
  if (!(data.balance > 0 || data.pendingPoints > 0 || data.claims.length > 0 || data.lifetime > 0)) return null;
  const pending = celebratingTotal(data);
  const view = override ?? (pending > 0
    ? { balance: data.balance - pending, progress: levelFor(Math.max(0, data.lifetime - pending)).progress }
    : { balance: data.balance, progress: data.levelProgress });
  return (
    <Link
      href="/account/points"
      className="rp-points-pill"
      data-testid="link-points-pill"
      data-points-pill
      aria-label={`رصيد نقاطك ${pointsText(data.balance)}، المستوى ${data.level.labelAr}`}
    >
      <LevelRing progress={view.progress}><Coin size={20} /></LevelRing>
      <span className="rp-points-pill-num tabular-nums" aria-hidden>{formatNumber(Math.round(view.balance))}</span>
    </Link>
  );
}

/* ------------------------------------------------------------------ */
/* Host: claim codes on outbound clicks and the approval moment        */
/* ------------------------------------------------------------------ */

const SIGN_IN_HINT_KEY = "rp-points-sign-in-hint";

/** Mount once inside the router. The outbound link always opens; this only adds a code or a hint. */
export function PointsHost() {
  const { isLoaded, isSignedIn, userId } = useAuth();
  const lookup = usePoints();
  const queryClient = useQueryClient();
  // Drop every other account's cached points (claims, voucher codes) as soon as the signed-in person changes.
  useEffect(() => {
    if (!isLoaded) return;
    queryClient.removeQueries({
      queryKey: getGetMyPointsQueryKey(),
      predicate: (q) => q.queryKey[1] !== userId,
    });
  }, [isLoaded, userId, queryClient]);
  const issue = useIssueLoyaltyCode();
  const [, navigate] = useLocation();
  const state = useRef({ isLoaded, isSignedIn, enabled: !!lookup });
  state.current = { isLoaded, isSignedIn, enabled: !!lookup };

  useEffect(() => {
    setPointsOutboundListener((click: PointsOutboundClick) => {
      const s = state.current;
      if (!s.enabled || !s.isLoaded) return;
      if (!s.isSignedIn) {
        try {
          if (sessionStorage.getItem(SIGN_IN_HINT_KEY)) return;
          sessionStorage.setItem(SIGN_IN_HINT_KEY, "1");
        } catch {
          // Private browsing: show the hint every time rather than never.
        }
        const back = encodeURIComponent(window.location.pathname + window.location.search);
        toast({
          title: "سجّل الدخول لتكسب نقاط هذا المنتج",
          description: "مع حساب في ريال+ تحصل على رمز لكل منتج تفتحه عبرنا، ثم تستبدل النقاط بمكافآت من «خزنة النقاط».",
          action: <ToastAction altText="تسجيل الدخول" onClick={() => navigate(`/sign-in?redirect_url=${back}`)}>تسجيل الدخول</ToastAction>,
        });
        return;
      }
      issue.mutate(
        { data: { productType: click.productType, productId: click.productId, source: click.source } },
        {
          onSuccess: (code) => {
            trackEvent("points_code_issued", { type: code.productType, source: click.source });
            const approx = code.needsAmount ? "≈ " : "";
            toast({
              title: `رمز نقاطك: ${code.code}`,
              description: `بعد موافقة الجهة على «${code.productNameAr}»، ارفع الإثبات من «نقاطي» لتحصل على ${approx}${pointsText(code.expectedPoints)}. الرمز صالح ${formatNumber(Math.round((Date.parse(code.expiresAt) - Date.now()) / 86_400_000))} يوماً.`,
              action: <ToastAction altText="افتح نقاطي" onClick={() => navigate("/account/points")}>نقاطي</ToastAction>,
            });
          },
          onError: (err) => {
            const status = (err as { status?: number }).status;
            if (status === 429) toast({ title: "طلبت رموزاً كثيرة خلال ساعة", description: "رموزك السابقة محفوظة في «نقاطي»؛ حاول لاحقاً." });
          },
        },
      );
    });
    return () => setPointsOutboundListener(null);
    // `issue.mutate` and `navigate` are stable; current auth state is read from the ref.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <Celebration />;
}

/** Coins fly from the approval card into the header balance, which then counts up and fills its ring. */
function flyCoins(from: HTMLElement, to: HTMLElement): Promise<void> {
  const a = from.getBoundingClientRect();
  const b = to.getBoundingClientRect();
  const ax = a.left + a.width / 2, ay = a.top + a.height / 2;
  const bx = b.left + b.width / 2, by = b.top + b.height / 2;
  const coins = Array.from({ length: 7 }, (_, i) => {
    const el = document.createElement("span");
    el.className = "rp-public-portal rp-flying-coin";
    el.innerHTML = COIN_SVG;
    el.style.left = `${ax - 9}px`;
    el.style.top = `${ay - 9}px`;
    document.body.appendChild(el);
    const lift = 90 + (i % 3) * 30;
    const sway = (i - 3) * 14;
    const anim = el.animate(
      [
        { transform: "translate(0,0) scale(.6)", opacity: 0 },
        { transform: `translate(${(bx - ax) * 0.35 + sway}px, ${Math.min(0, by - ay) * 0.35 - lift}px) scale(1.1)`, opacity: 1, offset: 0.35 },
        { transform: `translate(${bx - ax}px, ${by - ay}px) scale(.5)`, opacity: 0.9 },
      ],
      { duration: 900, delay: i * 70, easing: "cubic-bezier(.45,0,.25,1)", fill: "forwards" },
    );
    return anim.finished.catch(() => undefined).finally(() => el.remove());
  });
  return Promise.all(coins).then(() => undefined);
}

function countUp(from: PillView, to: PillView, ms = 900): Promise<void> {
  return new Promise((resolve) => {
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / ms);
      const e = 1 - Math.pow(1 - t, 3);
      setPillOverride({ balance: from.balance + (to.balance - from.balance) * e, progress: from.progress + (to.progress - from.progress) * e });
      if (t < 1) requestAnimationFrame(step);
      else resolve();
    };
    requestAnimationFrame(step);
  });
}

function Celebration() {
  const { data } = useMyPoints();
  const mark = useMarkLoyaltyCelebrated();
  const coinRef = useRef<HTMLSpanElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const [shown, setShown] = useState<MyPoints | null>(null);
  const started = useRef<string>("");

  useEffect(() => {
    if (!data?.enabled || !data.celebrate.length || shown) return;
    const key = data.celebrate.map((c) => c.claimId).join(",");
    if (started.current === key) return;
    started.current = key;
    setShown(data);
  }, [data, shown]);

  useEffect(() => {
    if (!shown) return;
    const total = celebratingTotal(shown);
    const before = levelFor(Math.max(0, shown.lifetime - total));
    const from = { balance: shown.balance - total, progress: before.progress };
    const levelUp = before.level.key !== shown.level.key;
    const to = { balance: shown.balance, progress: levelUp ? 1 : shown.levelProgress };
    let cancelled = false;
    setPillOverride(from);
    closeRef.current?.focus({ preventScroll: true });
    const run = async () => {
      const pill = document.querySelector<HTMLElement>("[data-points-pill]");
      const visible = pill && pill.getBoundingClientRect().width > 0;
      if (reducedMotion() || !visible || !coinRef.current) {
        setPillOverride({ balance: shown.balance, progress: shown.levelProgress });
        return;
      }
      await new Promise((r) => setTimeout(r, 450));
      if (cancelled) return;
      await flyCoins(coinRef.current, pill!);
      if (cancelled) return;
      pill!.classList.add("is-bump");
      await countUp(from, to);
      pill!.classList.remove("is-bump");
      if (levelUp && !cancelled) {
        await countUp({ balance: shown.balance, progress: 0 }, { balance: shown.balance, progress: shown.levelProgress }, 600);
      }
    };
    void run();
    trackEvent("points_claim_approved_seen", { count: shown.celebrate.length });
    return () => { cancelled = true; };
  }, [shown]);

  if (!shown) return null;
  const total = celebratingTotal(shown);
  const before = levelFor(Math.max(0, shown.lifetime - total));
  const levelUp = before.level.key !== shown.level.key;
  const close = () => {
    mark.mutate(
      { data: { claimIds: shown.celebrate.map((c) => c.claimId) } },
      { onSettled: () => setPillOverride(null) },
    );
    setShown(null);
  };

  return (
    <div className="rp-public-portal rp-celebrate" role="dialog" aria-modal="false" aria-labelledby="rp-celebrate-title" data-testid="points-celebration">
      <div className="rp-celebrate-card">
        <span ref={coinRef} className="rp-celebrate-coin"><Coin size={44} /></span>
        <div className="rp-celebrate-body">
          <h2 id="rp-celebrate-title">قبلنا طلب نقاطك: <bdi dir="ltr">+{formatNumber(total)}</bdi> نقطة</h2>
          <ul>
            {shown.celebrate.map((c) => (
              <li key={c.claimId}>{c.productNameAr} <b><bdi dir="ltr">+{formatNumber(c.points)}</bdi></b></li>
            ))}
          </ul>
          {levelUp ? (
            <p className="rp-celebrate-level" data-testid="text-level-up">
              <LevelRing progress={1} size={26}><span className="rp-level-dot" /></LevelRing>
              <span>وصلت إلى المستوى <b>{shown.level.labelAr}</b>. المستوى يعكس مجموع نقاطك فقط، ولا يضيف مزايا.</span>
            </p>
          ) : (
            <p>رصيدك الآن {pointsText(shown.balance)}.</p>
          )}
          <div className="rp-celebrate-actions">
            <Link href="/points" className="btn-primary" onClick={close}>افتح خزنة النقاط</Link>
            <button ref={closeRef} type="button" className="btn-outline" onClick={close} data-testid="button-celebration-close">تم</button>
          </div>
        </div>
      </div>
    </div>
  );
}
