import { useCallback, useEffect, useMemo, useState, type ChangeEvent, type ReactNode } from "react";
import { useAuth } from "@clerk/react";
import {
  CardSort,
  getListCardsQueryKey,
  getListMyCardsQueryKey,
  getListMyOffersQueryKey,
  useAddMyCard,
  useListBanks,
  useListCards,
  useListMyCards,
  useListMyOffers,
  usePlanWallet,
  useRemoveMyCard,
  type ListCardsParams,
  type Offer,
  type SpendingProfile,
  type UserCard,
  type WalletPlanResponse,
} from "@workspace/api-client-react";
import { Link } from "wouter";
import { Bell, ChevronLeft, Heart, Plus, Settings, Star, Tag, Wallet, type LucideIcon } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { CardRender } from "@/components/rp/primitives";
import { OfferLine } from "@/components/rp/offer-line";
import { OfferSheet, useOfferOpener } from "@/components/rp/offer-sheet";
import { openProfileSheet } from "@/components/rp/profile-sheet";
import { useToast } from "@/hooks/use-toast";
import { useMySpending } from "@/hooks/use-my-spending";
import { useMyPoints } from "@/hooks/use-points";
import { POINTS_ENABLED } from "@/lib/features";
import { honestOrder } from "@/lib/my-bank";
import { formatCountAr, formatNumber, formatSAR } from "@/lib/format";
import { DEFAULT_BUCKET, profileFromBucket } from "@/lib/wallet-designer";
import { notifyCardSaved } from "@/lib/weekly-email";
import AccountGuard from "./account-gate";
import "@/components/rp/card-groups.css";
import "@/components/rp/account-cards.css";
import { OFFERS_ENABLED, isClosed } from "@/lib/features";

/** The published catalogue for the picker: the same request the cards page caches. */
const PICKER_PARAMS: ListCardsParams = { sort: CardSort.best, limit: 250 };
const OFFERS_SHOWN = 5;
const offersCount = (n: number) => formatCountAr(n, ["عرض واحد", "عرضين", "عروض", "عرض"]);
const cardsCount = (n: number) => formatCountAr(n, ["بطاقة وحدة", "بطاقتان", "بطاقات", "بطاقة"]);
const starsCount = (n: number) => formatCountAr(n, ["نجمة واحدة", "نجمتان", "نجوم", "نجمة"]);
/** «8,000 ريال/شهر»: the reference profile the planner reads when the visitor has not saved spending. */
const TYPICAL_MONTHLY = `${formatNumber(DEFAULT_BUCKET)} ريال/شهر`;

export default function AccountCards() {
  return (
    <AccountGuard dek="العروض اللي تفوتك على بطاقاتك، والبديل اللي يزيد قيمة محفظتك.">
      <CardsContent />
    </AccountGuard>
  );
}

function CardsContent() {
  const { isLoaded, isSignedIn, userId } = useAuth();
  const signedIn = isLoaded && !!isSignedIn && !!userId;
  // Account-scoped reads carry the user id in their keys so a different sign-in on the same tab never sees cached rows.
  const myCards = useListMyCards({
    query: { enabled: signedIn, queryKey: [...getListMyCardsQueryKey(), userId ?? "signed-out"], retry: false },
  });
  const myOffers = useListMyOffers({
    query: { enabled: signedIn, queryKey: [...getListMyOffersQueryKey(), userId ?? "signed-out"], retry: false },
  });
  const { data: banks } = useListBanks();
  const remove = useRemoveMyCard();
  const { toast } = useToast();
  const opener = useOfferOpener();

  const cards = myCards.data;
  const ownedIds = useMemo(() => new Set((cards ?? []).map((c) => c.cardId)), [cards]);

  const removeCard = (item: UserCard) => {
    if (!confirm(`تبي تحذف ${item.card.nameAr} من بطاقاتك؟`)) return;
    remove.mutate(
      { id: item.id },
      {
        onSuccess: () => toast({ description: "حذفناها من بطاقاتك" }),
        onError: () => toast({ variant: "destructive", description: "ما قدرنا نحذف البطاقة؛ حاول مرة ثانية." }),
      },
    );
  };

  /* ---- «وش يفوتك هالأسبوع»: the account's own matches, the one ending soonest first ---- */
  const offers = useMemo<Offer[]>(() => honestOrder(signedIn ? myOffers.data ?? [] : [], () => true), [signedIn, myOffers.data]);
  const bankById = useMemo(() => new Map((banks ?? []).map((b) => [b.id, b] as const)), [banks]);
  const bankShort = useCallback(
    (bankId: number | null, fallback: string | null): string | null => {
      const bank = bankId != null ? bankById.get(bankId) : undefined;
      return bank?.shortNameAr || bank?.nameAr || fallback;
    },
    [bankById],
  );

  /* ---- «هل محفظتك مثالية؟»: the planner values the saved cards as the current wallet ---- */
  const { profile: saved, isSet, monthlyTotal } = useMySpending();
  // Keyed by content, not identity: the account sync may hand back an equal profile object and must not re-plan.
  const profileKey = useMemo(() => JSON.stringify(saved ?? profileFromBucket(DEFAULT_BUCKET)), [saved]);
  const profile = useMemo(() => JSON.parse(profileKey) as SpendingProfile, [profileKey]);
  const cardsKey = useMemo(() => (cards ?? []).map((c) => c.cardId).sort((a, b) => a - b).join(","), [cards]);
  const plan = usePlanWallet();
  const mutate = plan.mutate;
  const planNow = useCallback(() => {
    if (!signedIn || !cardsKey) return;
    mutate({ data: { profile, size: "auto", includeOwnedCards: true } });
  }, [signedIn, cardsKey, profile, mutate]);
  useEffect(() => {
    planNow();
  }, [planNow]);

  const spendNote = isSet ? `لإنفاقك ${formatSAR(monthlyTotal)}/شهر` : `لإنفاق ${TYPICAL_MONTHLY} بتوزيع نموذجي`;

  return (
    <div className="rp-container ac-page">
      {/* ---- my cards ---- */}
      <div className="ac-strips" data-testid="my-cards">
        {myCards.isLoading ? (
          <>
            <div className="ac-skeleton" role="status" aria-label="جارٍ تحميل بطاقاتك" />
            <div className="ac-skeleton" aria-hidden />
          </>
        ) : myCards.isError ? (
          <p className="ac-empty">
            ما قدرنا نجيب بطاقاتك الحين.{" "}
            <button type="button" className="ac-retry" onClick={() => void myCards.refetch()}>أعد المحاولة</button>
          </p>
        ) : (
          (cards ?? []).map((item) => (
            <Strip key={item.id} item={item} onRemove={() => removeCard(item)} removing={remove.isPending && remove.variables?.id === item.id} />
          ))
        )}
        <AddCardDialog ownedIds={ownedIds} />
      </div>
      <p className="ac-fine">
        {cards?.length ? `${cardsCount(cards.length)} · ` : ""}بطاقاتك تُستخدم بس لترتيب العروض وحساب قيمة محفظتك. تقدر تحذفها بأي وقت.
      </p>

      {/* ---- what you are missing this week ---- */}
      {OFFERS_ENABLED && (
      <Section
        id="ac-offers"
        tint="sky"
        icon={Tag}
        title="وش يفوتك هالأسبوع"
        sub={offers.length ? `${offersCount(offers.length)} على بطاقاتك · الأقرب انتهاءً أول` : "عروض التجار المرتبطة ببطاقاتك"}
        action={{ href: "/offers", label: "كل العروض ←", testId: "link-my-cards-all-offers" }}
      >
        {myOffers.isLoading ? (
          <div className="ac-list" role="status" aria-label="جارٍ تحميل العروض">
            <div className="ac-skeleton" style={{ height: 104 }} />
            <div className="ac-skeleton" style={{ height: 104 }} aria-hidden />
          </div>
        ) : myOffers.isError ? (
          <p className="ac-empty">
            ما قدرنا نجيب عروض بطاقاتك الحين.{" "}
            <button type="button" className="ac-retry" onClick={() => void myOffers.refetch()}>أعد المحاولة</button>
          </p>
        ) : offers.length ? (
          <div className="ac-list" data-testid="list-my-offers">
            {offers.slice(0, OFFERS_SHOWN).map((offer) => (
              <OfferLine key={offer.id} offer={offer} onMyCard bankShort={bankShort} onOpen={opener.open} linkClick={opener.linkClick} />
            ))}
            {offers.length > OFFERS_SHOWN && (
              <p className="ac-fine" style={{ margin: 0 }}>و{offersCount(offers.length - OFFERS_SHOWN)} غيرها · <Link href="/offers">كل العروض ←</Link></p>
            )}
          </div>
        ) : (
          <p className="ac-empty" data-testid="text-my-offers-empty">
            {cards?.length ? "ما فيه عروض على بطاقاتك هالأسبوع." : <>أضف بطاقاتك فوق عشان نرتّب لك عروضها. <Link href="/offers">كل العروض ←</Link></>}
          </p>
        )}
      </Section>
      )}

      {/* ---- is your wallet optimal ---- */}
      <Section id="ac-wallet" tint="lime" icon={Wallet} title="هل محفظتك مثالية؟" sub="نقارن بطاقاتك بأعلى بديل لنفس إنفاقك">
        <WalletBox
          hasCards={!!cards?.length}
          data={plan.data}
          pending={plan.isPending}
          error={plan.isError}
          onRetry={planNow}
          spendNote={spendNote}
          personal={isSet}
        />
      </Section>

      {/* ---- stars ---- */}
      <StarsSection />

      {/* ---- links ---- */}
      <nav className="ac-links" aria-label="أقسام الحساب">
        <AccountLink href="/favorites" icon={Heart} label="المفضلة" sub="البطاقات والعروض اللي حفظتها" testId="link-account-favorites" />
        <AccountLink href="/account/alerts" icon={Bell} label="التنبيهات" sub="عرض جديد على بطاقتك، أو عرض يقارب ينتهي" testId="link-account-alerts" />
        <AccountLink href="/account/settings" icon={Settings} label="الإعدادات" sub="إنفاقك الشهري، البنوك، الحساب" testId="link-account-settings" />
      </nav>

      <p className="ac-foot">
        ما ندفع لأحد يطلع فوق. إذا قدّمت على بطاقة من هنا قد نأخذ عمولة من البنك، وما تغيّر الترتيب ولا الأرقام. <Link href="/how-we-compare">كيف نرتّب؟</Link>
      </p>

      <OfferSheet
        offer={opener.offer}
        open={!!opener.offer}
        onOpenChange={(o) => { if (!o) opener.close(); }}
        onMyCard
        bankShort={bankShort}
        offers={offers}
      />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Pieces                                                              */
/* ------------------------------------------------------------------ */

/** One saved card: 64×40 art · name (to its page) · bank and fee · «احذف». */
function Strip({ item, onRemove, removing }: { item: UserCard; onRemove: () => void; removing: boolean }) {
  const card = item.card;
  const fee = card.annualFee == null ? "الرسوم غير معلنة" : card.annualFee === 0 ? "بدون رسوم سنوية" : `رسوم ${formatSAR(card.annualFee)}/سنة`;
  return (
    <div className="ac-strip" data-testid={`my-card-${item.id}`}>
      <span className="ac-cardimg" aria-hidden>
        <CardRender size="sm" color={card.cardArtColor} bankName={card.bank.nameAr} bank={card.bank} cardName={card.nameAr} imageUrl={card.imageUrl} network={card.network} tier={card.tier} className="rp-card-art" />
      </span>
      <div className="ac-strip-t">
        <Link href={`/cards/${card.slug}`} data-testid={`link-my-card-${item.id}`}>{item.nickname || card.nameAr}</Link>
        <span>{card.bank.nameAr} · {fee}</span>
      </div>
      <button type="button" className="ac-del" data-testid={`button-remove-card-${item.id}`} onClick={onRemove} disabled={removing} aria-label={`احذف ${card.nameAr} من بطاقاتك`}>
        احذف
      </button>
    </div>
  );
}

/** The catalogue picker behind «+ أضف بطاقة»: search by card or bank name, one tap adds. */
function AddCardDialog({ ownedIds }: { ownedIds: ReadonlySet<number> }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const { data, isLoading, isError } = useListCards(PICKER_PARAMS, { query: { queryKey: getListCardsQueryKey(PICKER_PARAMS), staleTime: 5 * 60 * 1000 } });
  const add = useAddMyCard();
  const { toast } = useToast();
  const needle = q.trim();
  const shown = useMemo(() => {
    const all = data ?? [];
    if (!needle) return all;
    const lower = needle.toLowerCase();
    return all.filter((c) => c.nameAr.includes(needle) || c.bank.nameAr.includes(needle) || (c.bank.shortNameAr ?? "").includes(needle) || (c.nameEn ?? "").toLowerCase().includes(lower));
  }, [data, needle]);
  const close = () => {
    setOpen(false);
    setQ("");
  };
  return (
    <Dialog open={open} onOpenChange={(next: boolean) => (next ? setOpen(true) : close())}>
      <DialogTrigger asChild>
        <button type="button" data-testid="button-add-card" className="ac-add">
          <Plus size={18} aria-hidden /> أضف بطاقة
        </button>
      </DialogTrigger>
      <DialogContent className="rounded-[18px] border-[var(--rp-line)] sm:max-w-lg" dir="rtl">
        <DialogHeader>
          <DialogTitle>أضف بطاقة</DialogTitle>
        </DialogHeader>
        <input
          type="search"
          className="ac-pick-search"
          value={q}
          onChange={(e: ChangeEvent<HTMLInputElement>) => setQ(e.target.value)}
          placeholder="ابحث باسم البطاقة أو البنك"
          aria-label="ابحث باسم البطاقة أو البنك"
          data-testid="input-add-card-search"
        />
        <div className="ac-pick-list">
          {isLoading ? (
            <p className="ac-pick-empty" role="status">جاري التحميل…</p>
          ) : isError ? (
            <p className="ac-pick-empty">ما قدرنا نجيب البطاقات الحين.</p>
          ) : shown.length === 0 ? (
            <p className="ac-pick-empty">ما لقينا بطاقة بهذا الاسم.</p>
          ) : (
            shown.map((card) => {
              const owned = ownedIds.has(card.id);
              return (
                <button
                  key={card.id}
                  type="button"
                  className="ac-pick"
                  data-testid={`button-select-card-${card.id}`}
                  disabled={owned || add.isPending}
                  onClick={() =>
                    add.mutate(
                      { data: { cardId: card.id } },
                      {
                        onSuccess: () => {
                          toast({ description: "أضفناها إلى بطاقاتك" });
                          close();
                          notifyCardSaved();
                        },
                        onError: () => toast({ variant: "destructive", description: "ما قدرنا نضيف البطاقة؛ حاول مرة ثانية." }),
                      },
                    )
                  }
                >
                  <span className="ac-pick-t">
                    <b>{card.nameAr}</b>
                    <span>{card.bank.nameAr}</span>
                  </span>
                  {owned ? <span className="ac-pick-tag">مضافة ✓</span> : <Plus size={18} aria-hidden />}
                </button>
              );
            })
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Section({
  id,
  tint,
  icon: Icon,
  title,
  sub,
  action,
  children,
}: {
  id: string;
  tint: "sky" | "lime" | "amber";
  icon: LucideIcon;
  title: string;
  sub?: string;
  action?: { href: string; label: string; testId?: string };
  children: ReactNode;
}) {
  return (
    <section className="ac-sec" id={id} aria-labelledby={`${id}-h`}>
      <div className="cg-head">
        <h2 id={`${id}-h`} className={`cg-title ac-tint--${tint}`}>
          <span className="cg-tag"><Icon size={18} aria-hidden strokeWidth={2.25} />{title}</span>
          {sub && <small>{sub}</small>}
        </h2>
        {action && <Link href={action.href} className="cg-all" data-testid={action.testId}>{action.label}</Link>}
      </div>
      {children}
    </section>
  );
}

/**
 * «هل محفظتك مثالية؟» from the planner's `current` block: the saved cards' net value for the visitor's spending
 * (or the reference profile), and the one addition that would raise it. Nothing here is computed on the client.
 */
function WalletBox({
  hasCards,
  data,
  pending,
  error,
  onRetry,
  spendNote,
  personal,
}: {
  hasCards: boolean;
  data: WalletPlanResponse | undefined;
  pending: boolean;
  error: boolean;
  onRetry: () => void;
  spendNote: string;
  personal: boolean;
}) {
  if (!hasCards) {
    return (
      <div className="ac-box" data-testid="wallet-check">
        <p className="ac-verdict">أضف بطاقاتك فوق عشان نقارن محفظتك بأعلى بديل لنفس إنفاقك.</p>
        <Link href="/cards" className="ac-cta" data-testid="link-wallet-design">صمّم محفظتك</Link>
      </div>
    );
  }
  if (error) {
    return (
      <div className="ac-box" data-testid="wallet-check">
        <p className="ac-verdict">ما قدرنا نقيّم محفظتك الحين.</p>
        <button type="button" className="ac-cta" onClick={onRetry}>أعد المحاولة</button>
      </div>
    );
  }
  if (!data) {
    return (
      <div className="ac-box" data-testid="wallet-check" role="status" aria-label="جارٍ تقييم محفظتك" aria-busy={pending}>
        <div className="ac-skeleton" style={{ height: 22, width: "70%" }} />
        <div className="ac-skeleton" style={{ height: 56 }} />
      </div>
    );
  }
  const current = data.current;
  const wallet = current?.wallet ?? null;
  const addition = current?.bestAddition ?? null;
  const unvalued = current?.unvaluedCards ?? [];
  if (!wallet) {
    return (
      <div className="ac-box" data-testid="wallet-check">
        <p className="ac-verdict">
          ما قدرنا نقيّم بطاقاتك بالريال
          {unvalued.length ? <> ({unvalued.map((c) => c.nameAr).join("، ")}: أميال أو أرقام غير معلنة)</> : null}.
        </p>
        <Link href="/cards" className="ac-cta" data-testid="link-wallet-design">صمّم محفظتك</Link>
        <p className="ac-sub">الأرقام {spendNote} · <button type="button" onClick={openProfileSheet}>عدّل إنفاقك</button></p>
      </div>
    );
  }
  return (
    <div className={`ac-box${pending ? " opacity-60" : ""}`} data-testid="wallet-check" aria-busy={pending}>
      <p className="ac-verdict" data-testid="text-wallet-check">
        محفظتك تجيب <b>{formatSAR(wallet.netValue)}/سنة</b> {personal ? "لإنفاقك" : `لإنفاق نموذجي ${TYPICAL_MONTHLY}`}.{" "}
        {addition ? (
          <>إضافة <b>{addition.card.nameAr}</b> تزيد <b>{formatSAR(addition.gain)}/سنة</b>.</>
        ) : (
          <span className="is-ok">محفظتك ممتازة لإنفاقك: ما فيه بطاقة تزيد الصافي بما يستاهل رسومها.</span>
        )}
      </p>
      <dl className="ac-money">
        <div>
          <dt>محفظتك الحين</dt>
          <dd>{formatSAR(wallet.netValue)}<small>بالسنة · صافي بعد الرسوم</small></dd>
        </div>
        {addition && (
          <div>
            <dt>مع الإضافة</dt>
            <dd>{formatSAR(addition.wallet.netValue)}<small>بالسنة · زيادة {formatSAR(addition.gain)}</small></dd>
          </div>
        )}
      </dl>
      {addition && <Link href={isClosed("/wallet") ? "/rayyan" : "/wallet"} className="ac-cta" data-testid="link-wallet-alternative">شوف البديل</Link>}
      {unvalued.length > 0 && (
        <p className="ac-fine" style={{ margin: 0 }}>ما قيّمنا: {unvalued.map((c) => c.nameAr).join("، ")} (أميال أو أرقام غير معلنة).</p>
      )}
      <p className="ac-sub">الأرقام {spendNote} · <button type="button" onClick={openProfileSheet} data-testid="button-wallet-edit-spending">عدّل إنفاقك</button></p>
    </div>
  );
}

/** «نجوم ريال+»: the member's real balance; hidden when the owner has switched the program off. */
function StarsSection() {
  const { data, isLoading, isError, signedIn } = useMyPoints();
  if (!POINTS_ENABLED) return null;
  if (signedIn && data && !data.enabled) return null;
  const balance = data?.balance ?? null;
  return (
    <Section id="ac-stars" tint="amber" icon={Star} title="نجوم ريال+" action={{ href: "/points", label: "كيف تشتغل؟ ←", testId: "link-points-how" }}>
      <div className="ac-box" data-testid="stars-box">
        <div className="ac-idrow">
          <span className="ac-star" aria-hidden><Star size={26} fill="currentColor" /></span>
          <div className="ac-nm">
            <b data-testid="text-stars-balance">{isLoading ? "…" : balance == null ? (isError ? "الرصيد غير متاح الحين" : "0 نجمة") : starsCount(balance)}</b>
            <span>{balance != null && balance > 0 ? "رصيدك من نجوم ريال+ · تصرفها على مزايا من خزنة النقاط" : "تكسب نجوم لما تقدّم على بطاقة من هنا"}</span>
          </div>
        </div>
      </div>
    </Section>
  );
}

function AccountLink({ href, icon: Icon, label, sub, testId }: { href: string; icon: LucideIcon; label: string; sub: string; testId: string }) {
  return (
    <Link href={href} data-testid={testId}>
      <span className="ac-ico"><Icon size={18} aria-hidden /></span>
      <span className="ac-lbl">{label}<small>{sub}</small></span>
      <ChevronLeft className="ac-chev" size={22} aria-hidden />
    </Link>
  );
}
