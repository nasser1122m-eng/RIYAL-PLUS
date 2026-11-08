import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "wouter";
import { useAuth } from "@clerk/react";
import {
  getListLoyaltyRewardsQueryKey,
  useListLoyaltyRewards,
  useRedeemLoyaltyReward,
  type LoyaltyReward,
} from "@workspace/api-client-react";
import { PageBand } from "@/components/rp/shell";
import { BandArt } from "@/components/rp/band-art";
import { EmptyState, StatusChip } from "@/components/rp/primitives";
import { Coin, pointsText } from "@/components/rp/points";
import { VoucherArt } from "@/components/rp/voucher-art";
import { useLoyaltyProgram, useMyPoints } from "@/hooks/use-points";
import { useToast } from "@/hooks/use-toast";
import { trackEvent } from "@/lib/analytics";
import { formatNumber } from "@/lib/format";
import { usePageMeta } from "@/lib/page-meta";
import "@/components/rp/points.css";

const reducedMotion = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Counts a number from its previous value to the new one (the drain when points leave for a reward). */
function useAnimatedNumber(value: number | undefined): number | undefined {
  const [shown, setShown] = useState(value);
  const prev = useRef(value);
  useEffect(() => {
    const from = prev.current;
    prev.current = value;
    if (value == null || from == null || from === value || reducedMotion()) {
      setShown(value);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / 1000);
      setShown(from + (value - from) * (1 - Math.pow(1 - t, 3)));
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return shown;
}

function RewardTile({ reward, balance, signedIn, draining, onRedeem, pending }: {
  reward: LoyaltyReward;
  balance: number | null;
  signedIn: boolean;
  draining: boolean;
  onRedeem: () => void;
  pending: boolean;
}) {
  const [confirming, setConfirming] = useState(false);
  const [location] = useLocation();
  const out = reward.stock <= 0;
  const progress = balance == null ? 0 : Math.min(1, balance / Math.max(1, reward.pointsCost));
  const enough = balance != null && balance >= reward.pointsCost;
  return (
    <article className={`rp-vault-tile${draining ? " is-draining" : ""}`} data-testid={`reward-${reward.id}`} aria-labelledby={`reward-title-${reward.id}`}>
      <div className="rp-vault-tile-media">
        {reward.imageUrl ? <img src={reward.imageUrl} alt="" loading="lazy" /> : <VoucherArt reward={reward} />}
      </div>
      <div className="rp-vault-tile-body">
        <div className="flex flex-wrap items-center gap-2">
          <h3 id={`reward-title-${reward.id}`}>{reward.nameAr}</h3>
          {reward.isExample && <StatusChip tone="neutral">مثال</StatusChip>}
        </div>
        {reward.descriptionAr && <p className="text-[15px] text-[var(--rp-ink-700)]">{reward.descriptionAr}</p>}
        <p className="rp-vault-cost"><Coin size={20} />{pointsText(reward.pointsCost)}</p>
        <p className="text-[14px] font-semibold text-[var(--rp-ink-500)]">{out ? "نفدت حالياً" : `متبقٍ ${formatNumber(reward.stock)}`}</p>
        {signedIn && balance != null && (
          <>
            <div className="rp-vault-bar" role="progressbar" aria-label={`رصيدك من تكلفة ${reward.nameAr}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}>
              <span style={{ width: `${Math.round(progress * 100)}%` }} />
            </div>
            <p className="text-[14px] text-[var(--rp-ink-500)]">{enough ? "رصيدك يكفي" : `ينقصك ${pointsText(reward.pointsCost - balance)}`}</p>
          </>
        )}
        <div className="mt-auto pt-2">
          {!signedIn ? (
            <Link href={`/sign-in?redirect_url=${encodeURIComponent(location)}`} className="btn-outline inline-flex min-h-11 w-full items-center justify-center">سجّل الدخول لتجمع النقاط</Link>
          ) : confirming ? (
            <div className="flex gap-2">
              <button type="button" className="btn-primary min-h-11 flex-1" disabled={pending} onClick={() => { onRedeem(); setConfirming(false); }} data-testid={`button-confirm-redeem-${reward.id}`}>
                {pending ? "جارٍ الطلب…" : `استبدل ${formatNumber(reward.pointsCost)} نقطة`}
              </button>
              <button type="button" className="btn-outline min-h-11 px-4" onClick={() => setConfirming(false)}>إلغاء</button>
            </div>
          ) : (
            <button type="button" className="btn-primary min-h-11 w-full" disabled={!enough || out} onClick={() => setConfirming(true)} data-testid={`button-redeem-${reward.id}`}>
              {out ? "نفدت" : enough ? "استبدل نقاطك" : "اجمع المزيد"}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

export default function PointsVault() {
  usePageMeta({
    title: "خزنة النقاط — نجوم ريال+",
    description: "اكسب نقاط «نجوم ريال+» عندما تفتح بطاقة أو تمويلاً أو تأميناً أو حساب استثمار عبر ريال+، واستبدلها بقسائم من الخزنة.",
  });
  const { isSignedIn } = useAuth();
  const program = useLoyaltyProgram();
  const rewards = useListLoyaltyRewards({ query: { queryKey: getListLoyaltyRewardsQueryKey() } });
  const mine = useMyPoints();
  const redeem = useRedeemLoyaltyReward();
  const { toast } = useToast();
  const [draining, setDraining] = useState<number | null>(null);
  const balance = mine.data?.enabled ? mine.data.balance : null;
  const shownBalance = useAnimatedNumber(balance ?? undefined);
  const rules = program.data?.rules;

  const doRedeem = (reward: LoyaltyReward) => {
    redeem.mutate({ data: { rewardId: reward.id } }, {
      onSuccess: () => {
        trackEvent("points_redemption_requested", { reward: reward.id });
        setDraining(reward.id);
        window.setTimeout(() => setDraining(null), 1200);
        toast({ title: "طلبنا مكافأتك", description: `حجزنا ${pointsText(reward.pointsCost)} لـ«${reward.nameAr}». نرسلها خلال أيام، ويظهر رمزها لك في «نقاطي».` });
      },
      onError: (err) => toast({ variant: "destructive", description: err instanceof Error ? err.message : "تعذر طلب المكافأة." }),
    });
  };

  const off = program.data && !program.data.enabled;
  return (
    <div className="rp-utility">
      <PageBand art={<BandArt illus="gift" />} disclosure={false} title="خزنة النقاط" dek="اكسب نقاط «نجوم ريال+» حين تفتح منتجاً مالياً عبر ريال+، واستبدلها بقسائم ومكافآت." crumbs={[{ label: "خزنة النقاط" }]} />
      <div className="rp-container py-8 pb-24">
        {off ? (
          <EmptyState title="برنامج النقاط متوقف حالياً" text="سجل نقاطك محفوظ في حسابك، وسنعلن هنا إن عاد البرنامج." />
        ) : (
          <>
            <section className="rp-vault-hero flex flex-wrap items-center justify-between gap-6 p-5 md:p-8" style={{ borderRadius: "var(--rp-r-3)" }} aria-label="رصيدك">
              {isSignedIn && mine.data ? (
                <div>
                  <p className="text-[15px] font-semibold text-[var(--rp-on-dark-2)]">رصيدك المتاح</p>
                  <p className={`rp-vault-balance rp-vault-drain tabular-nums${draining ? " is-draining" : ""}`} data-testid="text-vault-balance" aria-live="polite">
                    {formatNumber(Math.round(shownBalance ?? 0))} <span className="text-[20px]">نقطة</span>
                  </p>
                  <p className="mt-1 text-[15px] text-[var(--rp-on-dark-2)]">المستوى {mine.data.level.labelAr}{mine.data.pendingPoints > 0 ? ` · ${pointsText(mine.data.pendingPoints)} قيد المراجعة` : ""}</p>
                </div>
              ) : (
                <div>
                  <p className="text-[22px] font-bold text-[var(--rp-lime)]">كل منتج تفتحه عبرنا له نقاط</p>
                  <p className="mt-1 max-w-xl text-[15px] text-[var(--rp-on-dark-2)]">سجّل الدخول، واضغط «قدّم الآن» أو «زيارة…»، ثم أرسل إثبات فتح المنتج. نراجعه ونضيف نقاطك.</p>
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                {isSignedIn
                  ? <Link href="/account/points" className="btn-primary inline-flex min-h-12 items-center px-6" style={{ background: "var(--rp-lime)", borderColor: "var(--rp-lime)", color: "var(--rp-green-900)" }}>نقاطي ورموزي</Link>
                  : <Link href="/sign-up?redirect_url=%2Fpoints" className="btn-primary inline-flex min-h-12 items-center px-6" style={{ background: "var(--rp-lime)", borderColor: "var(--rp-lime)", color: "var(--rp-green-900)" }}>أنشئ حسابك</Link>}
              </div>
            </section>

            <div className="mt-10 flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="text-[24px] font-bold">المكافآت</h2>
                <p className="mt-1 text-[15px] text-[var(--rp-ink-500)]">نرسل المكافأة يدوياً خلال أيام، حسب المتوفر.</p>
              </div>
              <Link href="/points/market" className="btn-secondary inline-flex min-h-11 items-center" data-testid="link-points-market">سوق النقاط: العروض والتحويل إلى الفرسان</Link>
            </div>
            <div className="mt-5">
              {rewards.isLoading ? <div className="h-64 animate-pulse bg-[var(--rp-surface-2)]" />
                : rewards.data?.length ? (
                  <div className="rp-vault-grid">
                    {rewards.data.map((r) => (
                      <RewardTile key={r.id} reward={r} balance={isSignedIn ? balance : null} signedIn={!!isSignedIn}
                        draining={draining === r.id} pending={redeem.isPending && redeem.variables?.data.rewardId === r.id} onRedeem={() => doRedeem(r)} />
                    ))}
                  </div>
                ) : <EmptyState title="لا توجد مكافآت الآن" text="نضيف المكافآت قريباً؛ نقاطك محفوظة في حسابك إلى ذلك الحين." />}
            </div>

            {rules && (
              <section className="mt-12" aria-labelledby="how-points">
                <h2 id="how-points" className="text-[24px] font-bold">كم نقطة لكل منتج؟</h2>
                <p className="mt-1 text-[15px] text-[var(--rp-ink-500)]">يظهر رقم النقاط على كل منتج في الموقع. النقاط لا تغيّر ترتيب المنتجات ولا توصياتنا.</p>
                <dl className="mt-4 grid gap-3 md:grid-cols-2">
                  <div className="border border-[var(--rp-line)] bg-white p-4"><dt className="font-bold">البطاقات</dt><dd className="mt-1 text-[15px] text-[var(--rp-ink-700)]">{formatNumber(rules.card.pointsPerSar)} نقطة لكل ريال من قيمة البطاقة السنوية المقدّرة لإنفاق نموذجي، من {formatNumber(rules.card.floor)} إلى {formatNumber(rules.card.cap)} نقطة.</dd></div>
                  <div className="border border-[var(--rp-line)] bg-white p-4"><dt className="font-bold">التمويل</dt><dd className="mt-1 text-[15px] text-[var(--rp-ink-700)]">حسب مبلغ التمويل في الإثبات: {rules.loan.tiers.map((t) => `حتى ${formatNumber(t.upTo)} ر.س ${pointsText(t.points)}`).join("، ")}، وأكثر من ذلك {pointsText(rules.loan.above)}، بحد أقصى {formatNumber(rules.loan.cap)}.</dd></div>
                  <div className="border border-[var(--rp-line)] bg-white p-4"><dt className="font-bold">التأمين</dt><dd className="mt-1 text-[15px] text-[var(--rp-ink-700)]">{formatNumber(rules.insurance.pointsPer100)} {rules.insurance.pointsPer100 > 10 ? "نقطة" : "نقاط"} لكل 100 ر.س من القسط السنوي في الإثبات، من {formatNumber(rules.insurance.floor)} إلى {formatNumber(rules.insurance.cap)} نقطة.</dd></div>
                  <div className="border border-[var(--rp-line)] bg-white p-4"><dt className="font-bold">منصات الاستثمار</dt><dd className="mt-1 text-[15px] text-[var(--rp-ink-700)]">{pointsText(rules.platform.flat)} لكل حساب استثمار جديد.</dd></div>
                </dl>
                <p className="mt-4 text-[14px] text-[var(--rp-ink-500)]">يدير البرنامج ريال بلس وحده، لا البنوك ولا الشركات. المكافآت لا تكفي سبباً لاختيار منتج مالي؛ اختر ما يناسب وضعك أولاً. <Link href="/terms#points">شروط برنامج النقاط</Link></p>
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
}
