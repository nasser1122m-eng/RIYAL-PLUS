import { useEffect, useState } from "react";
import { Link } from "wouter";
import { useAuth } from "@clerk/react";
import { CheckCircle2, Clock, Crown, Target } from "lucide-react";
import { PageBand } from "@/components/rp/shell";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { ACCOUNTS_OPEN } from "@/lib/features";
import { formatDate } from "@/lib/format";
import { usePageMeta } from "@/lib/page-meta";
import { fmtPoints, pointsToSar, rewardLook, useRewards, useRewardsProgram, type RewardItem, type RewardsProgram } from "@/lib/rewards";
import "@/components/rp/rewards.css";

/** What «نقاطي» shows a signed-in member (api-server: lib/shop-points.ts → myShopPoints). */
interface MyShopPoints {
  balance: number;
  lifetime: number;
  level: { key: string; labelAr: string; min: number; bonusPct: number };
  nextLevel: { key: string; labelAr: string; min: number; bonusPct: number } | null;
  levelProgress: number;
  pendingPoints: number;
  challenge: { month: string; target: number; bonus: number; done: boolean; stores: string[] };
  purchases: { id: number; storeNameAr: string; orderSar: number | null; points: number; status: "pending" | "approved" | "rejected"; createdAt: string }[];
}
interface MyRedemption {
  id: number;
  rewardNameAr: string;
  points: number;
  status: "requested" | "sent" | "rejected";
  voucherCode: string | null;
  createdAt: string;
}

const sar = (n: number) => `${n.toLocaleString("en-US", { maximumFractionDigits: 1 })} ريال`;

/** The signed-in member's points; null while loading or signed out, "failed" when it did not arrive. */
function useMine(enabled: boolean, attempt = 0): MyShopPoints | null | "failed" {
  const [v, setV] = useState<MyShopPoints | null | "failed">(null);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    fetch("/api/me/shop-points", { credentials: "include" })
      .then((r) => (r.ok ? (r.json() as Promise<MyShopPoints>) : Promise.reject(new Error(String(r.status)))))
      .then((d) => alive && setV(d))
      .catch(() => alive && setV("failed"));
    return () => {
      alive = false;
    };
  }, [enabled, attempt]);
  return v;
}

function Soon({ program }: { program: RewardsProgram | null }) {
  return (
    <section className="rw-soon" aria-labelledby="rw-soon-t">
      <span className="rw-coin" aria-hidden>+</span>
      <div>
        <h2 id="rw-soon-t">نقاط ريال+ تبدأ قريباً</h2>
        <p>
          تسوّق من متاجرك عن طريق ريال+، والمتجر يدفع لنا عمولة. نعطيك {program ? `${program.sharePct}%` : "نص"} منها نقاط، فوق خصم البنك ومكافأة
          بطاقتك، وتبدّلها بهدايا من هنا.
        </p>
      </div>
    </section>
  );
}

function Rules({ program }: { program: RewardsProgram }) {
  return (
    <section className="rw-rules" aria-labelledby="rw-rules-t">
      <h2 id="rw-rules-t">كيف تشتغل النقاط؟</h2>
      <ul>
        <li>
          <Clock size={20} aria-hidden />
          <span>
            بعد الشراء تظهر النقاط <b>معلّقة</b>، وتصير <b>مؤكدة</b> لما يعتمد المتجر طلبك بعد مدة الإرجاع.
          </span>
        </li>
        <li>
          <CheckCircle2 size={20} aria-hidden />
          <span>
            تبدّل النقاط المؤكدة بس. كل {fmtPoints(program.pointsPerSar)} نقطة = 1 ريال، وأقل تبديل {fmtPoints(program.minRedeem)} نقطة.
          </span>
        </li>
        <li>
          <Target size={20} aria-hidden />
          <span>
            أول شراء مؤكد: <b className="rp-points">{fmtPoints(program.welcomeBonus)} نقطة</b> ترحيب. تسوّق من {program.challenge.stores} متاجر مختلفة في
            الشهر: <b className="rp-points">{fmtPoints(program.challenge.bonus)} نقطة</b>.
          </span>
        </li>
        <li>
          <Crown size={20} aria-hidden />
          <span>
            المستويات حسب نقاطك كلها:{" "}
            {program.levels
              .filter((l) => l.bonusPct > 0)
              .map((l) => `${l.labelAr} من ${fmtPoints(l.min)} نقطة (+${l.bonusPct}% على كل شراء)`)
              .join("، ")}
            .
          </span>
        </li>
      </ul>
      <p className="rw-fine">ما فيه سحوبات ولا عجلة حظ. النقاط ما تنصرف كاش.</p>
    </section>
  );
}

/** «متجر المكافآت» (/rewards): gift cards for «نقاط ريال+», 100 points to the riyal. */
export function RewardsPage() {
  usePageMeta({
    title: "متجر المكافآت: بدّل نقاط ريال+",
    description: "بدّل نقاط ريال+ ببطاقات هدايا. كل 100 نقطة = 1 ريال. تكسبها لما تتسوّق من المتاجر عن طريق ريال+.",
  });
  const program = useRewardsProgram();
  const rewards = useRewards();
  const { isSignedIn } = useAuth();
  const p = program && program !== "failed" ? program : null;
  const live = p != null && p.mode !== "off";
  const [attempt, setAttempt] = useState(0);
  const mine = useMine(Boolean(live && isSignedIn && ACCOUNTS_OPEN), attempt);
  const me = mine && mine !== "failed" ? mine : null;
  const [picked, setPicked] = useState<RewardItem | null>(null);
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">("idle");
  const [error, setError] = useState("");

  const list = rewards && rewards !== "failed" ? rewards : [];
  const goal = me ? list.filter((r) => !r.isExample && r.pointsCost > me.balance).sort((a, b) => a.pointsCost - b.pointsCost)[0] ?? null : null;

  const redeem = async () => {
    if (!picked) return;
    setState("busy");
    setError("");
    try {
      const r = await fetch("/api/me/points/redemptions", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rewardId: picked.id }),
      });
      if (!r.ok) {
        const body = (await r.json().catch(() => null)) as { error?: string; messageAr?: string } | null;
        throw new Error(body?.messageAr || body?.error || "ما قدرنا نكمّل الطلب.");
      }
      setState("done");
      setAttempt((n) => n + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : "ما قدرنا نكمّل الطلب.");
      setState("error");
    }
  };

  return (
    <div className="rw-page" dir="rtl">
      <PageBand tone="band" title="متجر المكافآت" dek="بدّل نقاط ريال+ ببطاقات هدايا. كل 100 نقطة = 1 ريال." crumbs={[{ label: "المكافآت" }]} disclosure={false} />
      <div className="rp-container rw-wrap">
        {!live ? <Soon program={p} /> : null}

        {live && me ? (
          <section className="rw-balance" aria-label="رصيدك">
            <div className="rw-balance-top">
              <div>
                <span>رصيدك</span>
                <b className="rp-points">{fmtPoints(me.balance)} نقطة</b>
                <span className="rp-money">≈ {sar(pointsToSar(me.balance))}</span>
              </div>
              <Link href="/points" className="rw-ghost">
                نقاطي
              </Link>
            </div>
            {me.pendingPoints > 0 ? <p className="rw-pending">ومعلّقة {fmtPoints(me.pendingPoints)} نقطة، تتأكد لما يعتمد المتجر.</p> : null}
            {goal ? (
              <div className="rw-goal">
                <div>
                  <span>الهدف الجاي: {goal.nameAr}</span>
                  <b className="rp-points">باقي {fmtPoints(goal.pointsCost - me.balance)}</b>
                </div>
                <div className="rw-bar" role="progressbar" aria-label="التقدّم للهدف" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((me.balance / goal.pointsCost) * 100)}>
                  <span style={{ width: `${Math.min(100, (me.balance / goal.pointsCost) * 100).toFixed(1)}%` }} />
                </div>
              </div>
            ) : null}
          </section>
        ) : null}

        {live && !isSignedIn && ACCOUNTS_OPEN ? (
          <section className="rw-signin">
            <p>سجّل دخولك عشان تكسب النقاط وتشوف رصيدك.</p>
            <Link href="/sign-in?redirect_url=%2Frewards" className="rw-btn">
              سجّل دخولك
            </Link>
          </section>
        ) : null}

        {rewards === null ? (
          <ul className="rw-grid" aria-busy>
            {Array.from({ length: 6 }, (_, i) => (
              <li key={i} className="rw-item is-ghost" />
            ))}
          </ul>
        ) : list.length === 0 ? (
          <p className="rw-empty">ما فيه مكافآت الحين.</p>
        ) : (
          <ul className="rw-grid">
            {list.map((r) => {
              const look = rewardLook(r.nameAr);
              const can = live && me != null && !r.isExample && r.stock > 0 && me.balance >= r.pointsCost && r.pointsCost >= (p?.minRedeem ?? 0);
              const why = !live
                ? "قريباً"
                : r.isExample
                  ? "يتوفّر قريباً"
                  : r.stock <= 0
                    ? "خلصت"
                    : !isSignedIn
                      ? "سجّل دخولك"
                      : me && me.balance < r.pointsCost
                        ? `باقي ${fmtPoints(r.pointsCost - me.balance)}`
                        : "";
              return (
                <li key={r.id} className="rw-item">
                  <span className="rw-card" style={{ background: look.bg, color: look.fg }} aria-hidden>
                    <b>{look.brand}</b>
                    <span>{r.faceValueSar != null ? `${r.faceValueSar.toLocaleString("en-US")} ريال` : ""}</span>
                  </span>
                  {r.isExample ? <span className="rw-tag">مثال</span> : null}
                  <b className="rw-name">{r.nameAr}</b>
                  <span className="rw-cost rp-points">{fmtPoints(r.pointsCost)} نقطة</span>
                  {can ? (
                    <button
                      type="button"
                      className="rw-btn"
                      onClick={() => {
                        setPicked(r);
                        setState("idle");
                      }}
                      data-testid={`button-redeem-${r.id}`}
                    >
                      بدّل
                    </button>
                  ) : (
                    <span className="rw-why">{why || "—"}</span>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        {p ? <Rules program={p} /> : null}
      </div>

      <Dialog open={picked != null} onOpenChange={(open) => !open && setPicked(null)}>
        <DialogContent className="rw-dialog" dir="rtl">
          {state === "done" ? (
            <>
              <DialogTitle>وصلنا طلبك</DialogTitle>
              <DialogDescription>
                {picked?.nameAr}: نرسل لك الرمز في «نقاطي» وعلى إيميلك.
              </DialogDescription>
              <button type="button" className="rw-btn" onClick={() => setPicked(null)}>
                تمام
              </button>
            </>
          ) : (
            <>
              <DialogTitle>تبدّل {picked ? fmtPoints(picked.pointsCost) : ""} نقطة؟</DialogTitle>
              <DialogDescription>
                {picked?.nameAr}. يبقى لك {me && picked ? fmtPoints(me.balance - picked.pointsCost) : ""} نقطة.
              </DialogDescription>
              {state === "error" ? <p className="rw-error" role="alert">{error}</p> : null}
              <button type="button" className="rw-btn" disabled={state === "busy"} onClick={redeem} data-testid="button-redeem-confirm">
                {state === "busy" ? "لحظة…" : "بدّل الحين"}
              </button>
              <button type="button" className="rw-ghost" onClick={() => setPicked(null)}>
                إلغاء
              </button>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

const STATUS_AR = { pending: "معلّقة", approved: "مؤكدة", rejected: "ملغية" } as const;
const REDEEM_AR = { requested: "نجهّزها", sent: "أرسلناها", rejected: "ما تمّت" } as const;

/** «نقاطي» (/points): balance, pending, level, the month's challenge and the history. */
export function MyPointsPage() {
  usePageMeta({ title: "نقاطي", description: "رصيد نقاط ريال+، المعلّقة والمؤكدة، ومستواك." });
  const program = useRewardsProgram();
  const { isSignedIn, isLoaded } = useAuth();
  const p = program && program !== "failed" ? program : null;
  const live = p != null && p.mode !== "off";
  const mine = useMine(Boolean(live && isSignedIn && ACCOUNTS_OPEN));
  const me = mine && mine !== "failed" ? mine : null;
  const [redemptions, setRedemptions] = useState<MyRedemption[]>([]);
  useEffect(() => {
    if (!live || !isSignedIn || !ACCOUNTS_OPEN) return;
    let alive = true;
    fetch("/api/me/points", { credentials: "include" })
      .then((r) => (r.ok ? (r.json() as Promise<{ redemptions: MyRedemption[] }>) : Promise.reject(new Error(String(r.status)))))
      .then((d) => alive && setRedemptions(d.redemptions ?? []))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [live, isSignedIn]);

  return (
    <div className="rw-page" dir="rtl">
      <PageBand tone="band" title="نقاطي" dek="نقاط ريال+ اللي كسبتها من المتاجر." crumbs={[{ label: "المكافآت", href: "/rewards" }, { label: "نقاطي" }]} disclosure={false} />
      <div className="rp-container rw-wrap rw-narrow">
        {!live || !ACCOUNTS_OPEN ? (
          <>
            <Soon program={p} />
            <Link href="/rewards" className="rw-btn rw-btn-wide">
              شوف متجر المكافآت
            </Link>
          </>
        ) : !isLoaded ? null : !isSignedIn ? (
          <section className="rw-signin">
            <p>سجّل دخولك عشان تشوف نقاطك.</p>
            <Link href="/sign-in?redirect_url=%2Fpoints" className="rw-btn">
              سجّل دخولك
            </Link>
          </section>
        ) : mine === "failed" ? (
          <p className="rw-empty" role="alert">ما قدرنا نجيب نقاطك الحين. حدّث الصفحة.</p>
        ) : !me ? (
          <div className="rw-item is-ghost" style={{ minHeight: 180 }} />
        ) : (
          <>
            <section className="rw-two" aria-label="الرصيد">
              <div className="rw-tile is-gold">
                <span>
                  <CheckCircle2 size={16} aria-hidden /> مؤكدة، تقدر تبدّلها
                </span>
                <b className="rp-points">{fmtPoints(me.balance)}</b>
                <span className="rp-money">≈ {sar(pointsToSar(me.balance))}</span>
              </div>
              <div className="rw-tile">
                <span>
                  <Clock size={16} aria-hidden /> معلّقة
                </span>
                <b>{fmtPoints(me.pendingPoints)}</b>
                <span>تتأكد لما يعتمد المتجر</span>
              </div>
            </section>
            <Link href="/rewards" className="rw-btn rw-btn-wide">
              بدّل نقاطك
            </Link>

            <section className="rw-box" aria-labelledby="rw-lvl-t">
              <h2 id="rw-lvl-t">
                <Crown size={20} aria-hidden /> مستواك: {me.level.labelAr}
              </h2>
              <p className="rw-sub">مجموع نقاطك: {fmtPoints(me.lifetime)} نقطة{me.level.bonusPct ? `، وتاخذ +${me.level.bonusPct}% على كل شراء` : ""}.</p>
              {me.nextLevel ? (
                <>
                  <div className="rw-bar" role="progressbar" aria-label={`التقدّم إلى ${me.nextLevel.labelAr}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(me.levelProgress * 100)}>
                    <span style={{ width: `${(me.levelProgress * 100).toFixed(1)}%` }} />
                  </div>
                  <p className="rw-sub">
                    باقي <b className="rp-points">{fmtPoints(Math.max(0, me.nextLevel.min - me.lifetime))} نقطة</b> وتصير {me.nextLevel.labelAr}: +{me.nextLevel.bonusPct}% على كل شراء.
                  </p>
                </>
              ) : null}
            </section>

            <section className="rw-box" aria-labelledby="rw-ch-t">
              <div className="rw-row">
                <h2 id="rw-ch-t">
                  <Target size={20} aria-hidden /> تحدي الشهر
                </h2>
                <b className="rp-points">+{fmtPoints(me.challenge.bonus)} نقطة</b>
              </div>
              <p className="rw-sub">تسوّق من {me.challenge.target} متاجر مختلفة هذا الشهر.</p>
              <div className="rw-steps" aria-label={`${Math.min(me.challenge.stores.length, me.challenge.target)} من ${me.challenge.target}`}>
                {Array.from({ length: me.challenge.target }, (_, i) => (
                  <span key={i} className={i < me.challenge.stores.length ? "is-on" : undefined} />
                ))}
              </div>
              <p className="rw-sub">{me.challenge.done ? "خلّصته، والنقاط في رصيدك." : me.challenge.stores.length ? `${me.challenge.stores.length} من ${me.challenge.target}: ${me.challenge.stores.join("، ")}` : "ما بدأت للحين."}</p>
            </section>

            <section className="rw-box" aria-labelledby="rw-his-t">
              <h2 id="rw-his-t">السجل</h2>
              {me.purchases.length === 0 && redemptions.length === 0 ? (
                <p className="rw-sub">
                  ما فيه شي للحين. <Link href="/shops">اختر متجر</Link> وروح له من ريال+.
                </p>
              ) : (
                <ul className="rw-history">
                  {redemptions.map((r) => (
                    <li key={`r${r.id}`}>
                      <span>
                        <b>بدّلت: {r.rewardNameAr}</b>
                        <span>
                          {formatDate(r.createdAt)}، {REDEEM_AR[r.status]}
                          {r.voucherCode ? `، الرمز: ${r.voucherCode}` : ""}
                        </span>
                      </span>
                      <b dir="ltr">−{fmtPoints(r.points)}</b>
                    </li>
                  ))}
                  {me.purchases.map((x) => (
                    <li key={`p${x.id}`}>
                      <span>
                        <b>{x.storeNameAr}</b>
                        <span>
                          {x.orderSar != null ? `شراء ${sar(x.orderSar)}، ` : ""}
                          {formatDate(x.createdAt)}
                        </span>
                      </span>
                      <span className="rw-his-pts">
                        <b className={x.status === "approved" ? "rp-points" : undefined} dir="ltr">
                          {x.status === "rejected" ? "0" : `+${fmtPoints(x.points)}`}
                        </b>
                        <span>{STATUS_AR[x.status]}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  );
}
