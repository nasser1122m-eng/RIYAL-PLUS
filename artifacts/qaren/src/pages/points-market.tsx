import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useLocation } from "wouter";
import { useAuth } from "@clerk/react";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeftRight, CheckCircle2, Clock, Plane, Store } from "lucide-react";
import {
  getGetMyPointsQueryKey,
  getListLoyaltyRewardsQueryKey,
  useListLoyaltyRewards,
  useRedeemLoyaltyReward,
  type LoyaltyReward,
  type LoyaltyRewardCategory,
} from "@workspace/api-client-react";
import { PageBand } from "@/components/rp/shell";
import { BandArt } from "@/components/rp/band-art";
import { EmptyState, NoticeBox } from "@/components/rp/primitives";
import { Coin, pointsText } from "@/components/rp/points";
import { useLoyaltyProgram, useMyPoints } from "@/hooks/use-points";
import { useToast } from "@/hooks/use-toast";
import { trackEvent } from "@/lib/analytics";
import { formatCountAr, formatDate, formatNumber, formatSAR } from "@/lib/format";
import { usePageMeta } from "@/lib/page-meta";
import {
  OFFER_CATEGORIES,
  OFFER_SORTS,
  TRANSFER_PROGRAMS,
  categoryLabel,
  dealSaving,
  daysLeft,
  marketOffers,
  maskMember,
  memberNumberError,
  programById,
  rateText,
  sarPer100,
  transferQuote,
  type OfferSort,
} from "@/lib/points-market";
import { VoucherArt } from "@/components/rp/voucher-art";
import "@/components/rp/points.css";
import "@/components/rp/points-market.css";


function endsText(endsAt: string): string {
  const d = daysLeft(endsAt);
  if (d == null) return "";
  return d === 0 ? "ينتهي اليوم" : d === 1 ? "ينتهي غداً" : d <= 10 ? `ينتهي خلال ${formatCountAr(d, ["يوم", "يومين", "أيام", "يوماً"])}` : `حتى ${formatDate(endsAt)}`;
}

function OfferTile({ offer, balance, signedIn, onTake, pending }: {
  offer: LoyaltyReward;
  balance: number | null;
  signedIn: boolean;
  onTake: () => void;
  pending: boolean;
}) {
  const [confirming, setConfirming] = useState(false);
  const [location] = useLocation();
  const out = offer.stock <= 0;
  const enough = balance != null && balance >= offer.pointsCost;
  const saving = dealSaving(offer);
  const per100 = sarPer100(offer);
  return (
    <article className={`pm-offer${offer.endsAt ? " is-deal" : ""}`} data-testid={`offer-${offer.id}`} aria-labelledby={`offer-title-${offer.id}`}>
      {offer.endsAt && (
        <p className="pm-offer-deal" data-testid={`text-offer-ends-${offer.id}`}>
          <Clock size={16} aria-hidden />عرض لفترة محدودة · {endsText(offer.endsAt)}
        </p>
      )}
      <div className="pm-offer-media">
        {offer.imageUrl ? <img src={offer.imageUrl} alt="" loading="lazy" className="pm-offer-img" /> : <VoucherArt reward={offer} size="sm" />}
      </div>
      <div className="pm-offer-body">
        <div className="pm-offer-tags">
          <span className="pm-tag">{categoryLabel(offer.category)}</span>
          {offer.isExample && <span className="pm-tag is-test" data-testid={`text-offer-test-${offer.id}`}>عرض تجريبي</span>}
        </div>
        <h3 id={`offer-title-${offer.id}`}>{offer.nameAr}</h3>
        {offer.descriptionAr && <p className="pm-offer-desc">{offer.descriptionAr}</p>}

        <div className="pm-offer-price">
          <p className="pm-offer-cost"><Coin size={22} /><span><bdi>{formatNumber(offer.pointsCost)}</bdi> نقطة</span></p>
          {saving > 0 && (
            <p className="pm-offer-was" data-testid={`text-offer-saving-${offer.id}`}>
              <s aria-label={`السعر المعتاد ${pointsText(offer.regularPointsCost!)}`}><bdi>{formatNumber(offer.regularPointsCost!)}</bdi></s>
              <span>توفّر <bdi>{formatNumber(saving)}</bdi> نقطة</span>
            </p>
          )}
        </div>
        <dl className="pm-offer-facts">
          <div><dt>قيمتها</dt><dd className={offer.faceValueSar == null ? "is-na" : undefined}><bdi>{offer.faceValueSar == null ? "غير معلن" : formatSAR(offer.faceValueSar)}</bdi></dd></div>
          <div><dt>كل 100 نقطة</dt><dd className={per100 == null ? "is-na" : undefined} data-testid={`text-offer-rate-${offer.id}`}><bdi>{per100 == null ? "غير معلن" : formatSAR(per100)}</bdi></dd></div>
        </dl>

        <p className="pm-offer-need" data-testid={`text-offer-stock-${offer.id}`}>
          {out ? "نفد هذا العرض" : `متبقٍ ${formatNumber(offer.stock)}`}
          {signedIn && balance != null && !out && <span className={enough ? "is-ok" : undefined}> · {enough ? "رصيدك يكفي" : `ينقصك ${pointsText(offer.pointsCost - balance)}`}</span>}
        </p>
        <div className="pm-offer-cta">
          {!signedIn ? (
            <Link href={`/sign-in?redirect_url=${encodeURIComponent(location)}`} className="btn-outline inline-flex min-h-11 w-full items-center justify-center" data-testid={`link-offer-sign-in-${offer.id}`}>سجّل الدخول لتستبدل</Link>
          ) : confirming ? (
            <div className="flex gap-2">
              <button type="button" className="btn-primary min-h-11 flex-1" disabled={pending} onClick={() => { onTake(); setConfirming(false); }} data-testid={`button-confirm-offer-${offer.id}`}>
                {pending ? "جارٍ الطلب…" : `استبدل ${formatNumber(offer.pointsCost)} نقطة`}
              </button>
              <button type="button" className="btn-outline min-h-11 px-4" onClick={() => setConfirming(false)}>إلغاء</button>
            </div>
          ) : (
            <button type="button" className="btn-primary min-h-11 w-full" disabled={!enough || out} onClick={() => setConfirming(true)} data-testid={`button-take-offer-${offer.id}`}>
              {out ? "نفد" : enough ? "استبدل بهذا العرض" : "اجمع المزيد"}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

function OffersSection({ balance, signedIn }: { balance: number | null; signedIn: boolean }) {
  const rewards = useListLoyaltyRewards({ query: { queryKey: getListLoyaltyRewardsQueryKey() } });
  const redeem = useRedeemLoyaltyReward();
  const qc = useQueryClient();
  const { toast } = useToast();
  const [category, setCategory] = useState<LoyaltyRewardCategory | null>(null);
  const [sort, setSort] = useState<OfferSort>("cost");
  const all = rewards.data ?? [];
  const shelves = OFFER_CATEGORIES.filter((c) => all.some((o) => o.category === c.key));
  const shown = useMemo(() => marketOffers(all, { category, sort }), [all, category, sort]);

  const take = (offer: LoyaltyReward) => {
    redeem.mutate({ data: { rewardId: offer.id } }, {
      onSuccess: () => {
        trackEvent("points_redemption_requested", { reward: offer.id, source: "points_market" });
        void qc.invalidateQueries({ queryKey: getGetMyPointsQueryKey() });
        void qc.invalidateQueries({ queryKey: getListLoyaltyRewardsQueryKey() });
        toast({ title: "طلبنا عرضك", description: `حجزنا ${pointsText(offer.pointsCost)} لـ«${offer.nameAr}». نرسله خلال أيام، ويظهر رمزه لك في «نقاطي».` });
      },
      onError: (err) => toast({ variant: "destructive", description: err instanceof Error ? err.message : "تعذر طلب العرض." }),
    });
  };

  return (
    <section id="offers" className="pm-section" aria-labelledby="offers-title">
      <div className="pm-section-head">
        <span className="pm-section-icon" aria-hidden><Store size={22} /></span>
        <div>
          <h2 id="offers-title">عروض التبادل</h2>
          <p>ينشرها ريال بلس: تختار العرض فنحجز نقاطه ونرسله خلال أيام. إن تعذّر إرساله تعود نقاطك كاملة.</p>
        </div>
      </div>

      {all.length > 0 && (
        <div className="pm-toolbar">
          <div className="pm-chips" role="group" aria-label="نوع العرض">
            <button type="button" className={`pm-chip${category == null ? " is-on" : ""}`} aria-pressed={category == null} onClick={() => setCategory(null)} data-testid="chip-offers-all">الكل</button>
            {shelves.map((c) => (
              <button key={c.key} type="button" className={`pm-chip${category === c.key ? " is-on" : ""}`} aria-pressed={category === c.key} onClick={() => setCategory(c.key)} data-testid={`chip-offers-${c.key}`}>{c.labelAr}</button>
            ))}
          </div>
          <label className="pm-sort">
            <span>الترتيب</span>
            <select value={sort} onChange={(e) => setSort(e.target.value as OfferSort)} data-testid="select-offers-sort">
              {OFFER_SORTS.map((s) => <option key={s.key} value={s.key}>{s.labelAr}</option>)}
            </select>
          </label>
        </div>
      )}

      {rewards.isLoading ? (
        <div className="pm-grid" role="status" aria-label="جارٍ تحميل العروض">{[1, 2, 3].map((i) => <div key={i} className="h-72 animate-pulse rounded-[var(--rp-r-3)] bg-[var(--rp-surface-2)]" />)}</div>
      ) : rewards.error ? (
        <NoticeBox tone="error">تعذر تحميل العروض مؤقتاً. <button type="button" className="font-bold underline" onClick={() => void rewards.refetch()}>إعادة المحاولة</button></NoticeBox>
      ) : shown.length ? (
        <div className="pm-grid" data-testid="grid-offers">
          {shown.map((o) => (
            <OfferTile key={o.id} offer={o} balance={signedIn ? balance : null} signedIn={signedIn}
              pending={redeem.isPending && redeem.variables?.data.rewardId === o.id} onTake={() => take(o)} />
          ))}
        </div>
      ) : (
        <EmptyState title="لا توجد عروض الآن" text="ننشر عروضاً جديدة باستمرار؛ نقاطك محفوظة في حسابك إلى ذلك الحين." />
      )}
    </section>
  );
}

type TransferResult = { programId: string; points: number; units: number; member: string; at: Date };

function TransferSection({ balance, signedIn }: { balance: number | null; signedIn: boolean }) {
  const [programId, setProgramId] = useState(TRANSFER_PROGRAMS[0]!.id);
  const program = programById(programId)!;
  const [member, setMember] = useState("");
  const [amount, setAmount] = useState(String(program.minPoints));
  const [touched, setTouched] = useState(false);
  const [result, setResult] = useState<TransferResult | null>(null);
  const [location] = useLocation();
  const points = Number(amount.replace(/[,\s]/g, ""));
  const quote = transferQuote(program, points, balance);
  const memberError = memberNumberError(program, member);

  const pick = (id: string) => {
    const p = programById(id)!;
    setProgramId(id);
    setAmount(String(p.minPoints));
    setTouched(false);
    setResult(null);
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (quote.errorAr || memberError) return;
    trackEvent("points_transfer_demo", { program: program.id, points });
    // Demo: nothing is sent and no points move. The membership number stays in this page only.
    setResult({ programId: program.id, points, units: quote.units, member: maskMember(member), at: new Date() });
  };
  const again = () => {
    setResult(null);
    setTouched(false);
    setMember("");
  };
  const quick = [program.minPoints, program.minPoints * 2, program.minPoints * 5].filter((n, i, a) => a.indexOf(n) === i);

  return (
    <section id="transfer" className="pm-section" aria-labelledby="transfer-title">
      <div className="pm-section-head">
        <span className="pm-section-icon" aria-hidden><Plane size={22} /></span>
        <div>
          <h2 id="transfer-title">حوّل نقاطك إلى برنامج ولاء آخر</h2>
          <p>اختر البرنامج، واكتب رقم عضويتك وعدد النقاط، وشاهد كم ميلاً أو نقطة تصلك.</p>
        </div>
      </div>
      <NoticeBox>
        <span data-testid="text-transfer-demo-note">
          <b>تجربة فقط.</b> لا توجد شراكة بين ريال بلس وهذه البرامج حتى الآن، والأسعار أمثلة للتجربة. لن تُخصم أي نقطة من رصيدك، ولن نرسل شيئاً إلى أي برنامج، ولا نحفظ رقم عضويتك.
        </span>
      </NoticeBox>

      <div className="pm-transfer">
        <fieldset className="pm-programs">
          <legend>البرنامج</legend>
          {TRANSFER_PROGRAMS.map((p) => (
            <label key={p.id} className={`pm-program${p.id === programId ? " is-on" : ""}`} data-testid={`option-program-${p.id}`}>
              <input type="radio" name="program" value={p.id} checked={p.id === programId} onChange={() => pick(p.id)} />
              <span className="pm-program-mark" aria-hidden>{p.markAr}</span>
              <span className="pm-program-text">
                <b>{p.nameAr}</b>
                <small><bdi dir="ltr">{p.nameEn}</bdi> · {p.operatorAr}</small>
                <small className="pm-program-rate">{rateText(p)}</small>
              </span>
            </label>
          ))}
        </fieldset>

        <div className="pm-transfer-panel" aria-live="polite">
          {result ? (
            <div className="pm-done" role="status" data-testid="panel-transfer-result">
              <CheckCircle2 size={40} aria-hidden className="pm-done-icon" />
              <h3>تمت التجربة</h3>
              <p className="pm-done-big">
                <bdi>{formatNumber(result.points)}</bdi> نقطة <ArrowLeftRight size={18} aria-hidden className="inline align-middle" /> <bdi>{formatNumber(result.units)}</bdi> {programById(result.programId)!.unitAr} {programById(result.programId)!.nameAr}
              </p>
              <dl className="pm-done-facts">
                <div><dt>رقم العضوية</dt><dd><bdi dir="ltr">{result.member}</bdi></dd></div>
                <div><dt>الوقت</dt><dd><bdi>{result.at.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}</bdi></dd></div>
              </dl>
              <p className="pm-done-note" data-testid="text-transfer-nothing-moved">هذه تجربة: لم تُخصم أي نقطة من رصيدك، ولم يُرسل شيء إلى {programById(result.programId)!.nameAr}.</p>
              <button type="button" className="btn-outline min-h-11" onClick={again} data-testid="button-transfer-again">تجربة أخرى</button>
            </div>
          ) : (
            <form onSubmit={submit} noValidate data-testid="form-transfer">
              <h3>إلى {program.nameAr}</h3>
              <div className="pm-field">
                <label htmlFor="pm-member">{program.memberLabelAr}</label>
                <input
                  id="pm-member"
                  inputMode="numeric"
                  autoComplete="off"
                  dir="ltr"
                  value={member}
                  onChange={(e) => setMember(e.target.value)}
                  aria-invalid={touched && !!memberError}
                  aria-describedby="pm-member-hint"
                  data-testid="input-transfer-member"
                />
                <p id="pm-member-hint" className={touched && memberError ? "pm-error" : "pm-hint"}>{touched && memberError ? memberError : program.memberHintAr}</p>
              </div>
              <div className="pm-field">
                <label htmlFor="pm-amount">عدد النقاط</label>
                <input
                  id="pm-amount"
                  inputMode="numeric"
                  dir="ltr"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  aria-invalid={touched && !!quote.errorAr}
                  aria-describedby="pm-amount-hint"
                  data-testid="input-transfer-points"
                />
                <div className="pm-quick" role="group" aria-label="مبالغ سريعة">
                  {quick.map((n) => (
                    <button key={n} type="button" className={`pm-chip${points === n ? " is-on" : ""}`} onClick={() => setAmount(String(n))}><bdi>{formatNumber(n)}</bdi></button>
                  ))}
                </div>
                <p id="pm-amount-hint" className={quote.errorAr && (touched || points > 0) ? "pm-error" : "pm-hint"}>
                  {quote.errorAr && (touched || points > 0) ? quote.errorAr : `من ${formatNumber(program.minPoints)} نقطة، بمضاعفات ${formatNumber(program.step)}.`}
                </p>
              </div>
              <div className="pm-quote" data-testid="text-transfer-quote">
                <span>يصلك في {program.nameAr}</span>
                <b><bdi>{formatNumber(quote.units)}</bdi> {program.unitAr}</b>
                <small>بسعر تجريبي: {rateText(program)}</small>
              </div>
              {signedIn && balance != null ? (
                <p className="pm-hint">رصيدك المتاح: <bdi>{formatNumber(balance)}</bdi> نقطة</p>
              ) : (
                <p className="pm-hint"><Link href={`/sign-in?redirect_url=${encodeURIComponent(location)}`}>سجّل الدخول</Link> لنقارن المبلغ برصيدك.</p>
              )}
              <button type="submit" className="btn-primary min-h-12 w-full" data-testid="button-transfer-try">جرّب التحويل</button>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}

export default function PointsMarket() {
  usePageMeta({
    title: "سوق النقاط — نجوم ريال+",
    description: "استبدل نقاط «نجوم ريال+» بعروض ينشرها ريال بلس، وجرّب تحويلها إلى برامج ولاء مثل الفرسان.",
  });
  const { isSignedIn } = useAuth();
  const program = useLoyaltyProgram();
  const mine = useMyPoints();
  const balance = mine.data?.enabled ? mine.data.balance : null;
  const off = program.data && !program.data.enabled;
  const signedIn = !!isSignedIn;
  // A link to #transfer or #offers lands before the offers load and push the section down; scroll again once they are in.
  const offersReady = !useListLoyaltyRewards({ query: { queryKey: getListLoyaltyRewardsQueryKey() } }).isLoading;
  useEffect(() => {
    if (!offersReady || off) return;
    const id = window.location.hash.slice(1);
    if (id === "transfer" || id === "offers") requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView());
  }, [offersReady, off]);

  return (
    <div className="rp-utility">
      <PageBand
        art={<BandArt illus="gift" />}
        disclosure={false}
        title="سوق النقاط"
        dek="استبدل نقاط «نجوم ريال+» بعروض ينشرها ريال بلس، أو جرّب تحويلها إلى برنامج ولاء آخر."
        crumbs={[{ label: "خزنة النقاط", href: "/points" }, { label: "سوق النقاط" }]}
      />
      <div className="rp-container py-8 pb-24">
        {off ? (
          <EmptyState title="برنامج النقاط متوقف حالياً" text="سجل نقاطك محفوظ في حسابك، وسنعلن هنا إن عاد البرنامج." />
        ) : (
          <>
            <section className="rp-vault-hero pm-hero" aria-label="رصيدك">
              <div>
                {signedIn && mine.data ? (
                  <>
                    <p className="pm-hero-label">رصيدك المتاح</p>
                    <p className="rp-vault-balance tabular-nums" data-testid="text-market-balance"><bdi>{formatNumber(balance ?? 0)}</bdi> <span className="text-[20px]">نقطة</span></p>
                  </>
                ) : (
                  <>
                    <p className="pm-hero-title">نقاطك لها أكثر من استخدام</p>
                    <p className="pm-hero-label">سجّل الدخول لترى رصيدك وتستبدل العروض. تجربة التحويل متاحة للجميع.</p>
                  </>
                )}
              </div>
              <nav className="pm-jump" aria-label="أقسام السوق">
                <a href="#offers" data-testid="link-market-offers"><Store size={18} aria-hidden />عروض التبادل</a>
                <a href="#transfer" data-testid="link-market-transfer"><Plane size={18} aria-hidden />التحويل إلى برامج أخرى</a>
              </nav>
            </section>
            <OffersSection balance={balance} signedIn={signedIn} />
            <TransferSection balance={signedIn ? balance : null} signedIn={signedIn} />
            <p className="pm-foot">يدير البرنامج ريال بلس وحده. النقاط لا تغيّر ترتيب المنتجات ولا توصياتنا. <Link href="/terms#points">شروط برنامج النقاط</Link></p>
          </>
        )}
      </div>
    </div>
  );
}
