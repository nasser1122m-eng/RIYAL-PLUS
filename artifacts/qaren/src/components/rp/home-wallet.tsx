import { useEffect, useMemo, useState } from "react";
import { Link } from "wouter";
import { ArrowLeft, Check, ExternalLink } from "lucide-react";
import type { CreditCard } from "@workspace/api-client-react";
import { CardArt, WalletPhone, WalletStage, fetchBuiltWallet, useHoldings, type StageChip } from "@/components/rp/wallet-phone";
import { cardApplyTarget, trackCardApplyClick } from "@/lib/apply-link";
import { formatPercent } from "@/lib/format";
import { WALLET_DEFAULT_TOTAL, effectiveTotal, feeAr, loadChoice, num, rewardAr, sar, saveChoice } from "@/lib/my-wallet";

const HERO_TOTALS = [3000, 5000, 8000, 12000, 20000];

/**
 * «خلنا نهندس لك محفظتك» on the home page (owner, 14 Nov 2026): the wallet itself, on the phone.
 * A visitor who already built his wallet sees his own cards and what they return. Everyone else sees the
 * wallet Rayyan builds for a spend of 5,000 riyals a month, computed by the server like any other, and the
 * phone says «مثال» so nobody takes it for his own.
 *
 * `hero` (owner, 14 Nov 2026: the home page said the same thing three times): the section is the top of the home
 * page. The visitor presses what he spends a month and the phone answers at once; the amount he pressed is kept,
 * so «محفظتي» opens on it.
 */
export function HomeWallet({ cards, hero = false }: { cards: CreditCard[]; hero?: boolean }) {
  const [choice, setChoice] = useState(() => loadChoice());
  const own = choice.ids.length > 0;
  // A visitor who typed an amount per kind of spending keeps it: the buttons here would overwrite his detail.
  const detailed = Object.keys(choice.amounts).length > 0;
  const spend = hero ? effectiveTotal(choice) : WALLET_DEFAULT_TOTAL;
  const pick = (total: number) => {
    const next = { ...choice, total };
    setChoice(next);
    saveChoice(next);
  };
  const [built, setBuilt] = useState<number[]>([]);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (own) return;
    let alive = true;
    fetchBuiltWallet(spend, {})
      .then((ids) => {
        if (!alive) return;
        if (ids.length > 0) setBuilt(ids);
        else setFailed(true);
      })
      .catch(() => {
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, [own, spend]);

  const ids = own ? choice.ids : built;
  const total = own ? effectiveTotal(choice) : spend;
  const { state, reply } = useHoldings(ids, total, own ? choice.amounts : {}, own ? choice.pref : "best", false);
  const h = reply?.holdings ?? null;
  const byId = useMemo(() => new Map(cards.map((c) => [c.id, c])), [cards]);
  const byCard = useMemo(() => new Map((h?.cards ?? []).map((r) => [r.cardId, r])), [h]);
  const held = useMemo(() => {
    const place = new Map((h?.cards ?? []).map((r, i) => [r.cardId, i]));
    return ids
      .map((id, i) => ({ card: byId.get(id), at: place.get(id) ?? 1000 + i }))
      .filter((x): x is { card: CreditCard; at: number } => x.card != null)
      .sort((a, b) => a.at - b.at)
      .map((x) => x.card);
    // `ids` is a new array each render; its content is what matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids.join(","), byId, h]);
  const showPhone = !failed && state !== "error";
  // Beside the phone: the two best rates in the wallet, or what the visitor pays for cards he does not need.
  const chips: StageChip[] = [];
  if (h) {
    const rated = [...h.guide].filter((g) => g.ratePct != null && g.ratePct > 0).sort((a, b) => b.ratePct! - a.ratePct!);
    if (rated[0]) chips.push({ label: rated[0].categoryAr, value: formatPercent(rated[0].ratePct!) });
    if (own && h.idleFees > 0) chips.push({ label: "رسوم على الفاضي", value: sar(h.idleFees) });
    else if (rated[1]) chips.push({ label: rated[1].categoryAr, value: formatPercent(rated[1].ratePct!) });
  }

  const stage = showPhone ? (
    <WalletStage fan={held} chips={chips} tilt>
      <WalletPhone
        held={held}
        byCard={byCard}
        state={state}
        reply={reply}
        loadingCards={cards.length === 0 || (!own && built.length === 0)}
        titleAr={own ? "محفظتي" : "محفظة ريّان"}
        tagAr={own ? undefined : "مثال"}
        pref={own ? choice.pref : "best"}
        applySource={own ? undefined : "home"}
        linkTiles={false}
      />
    </WalletStage>
  ) : null;

  if (hero) {
    return (
      <section className="mw-home mw-hero" aria-labelledby="mw-home-title" data-testid="home-my-wallet">
        <div className="hf-wrap">
          <div className="mw-home-inner">
            <div className="mw-home-text">
              <h1 id="mw-home-title">
                ريالك ريالنا،
                <br />
                <em>ومكسبك مكسبنا.</em>
              </h1>
              {/* A phone shows the way in three words before anything else. */}
              {own ? null : (
                <ol className="mw-steps" aria-label="ثلاث خطوات">
                  <li>صرفك</li>
                  <li>بطاقتك</li>
                  <li>قدّم</li>
                </ol>
              )}
              {detailed ? null : (
                <>
                  <p className="mw-hero-q" id="mw-hero-q">
                    كم تصرف على بطاقاتك بالشهر؟
                  </p>
                  <div className="mw-chips" role="group" aria-labelledby="mw-hero-q">
                    {HERO_TOTALS.map((v) => (
                      <button type="button" key={v} className={`mw-chip${choice.total === v ? " is-on" : ""}`} aria-pressed={choice.total === v} onClick={() => pick(v)} data-testid={`button-hero-total-${v}`}>
                        {num(v)}
                      </button>
                    ))}
                  </div>
                </>
              )}
              <p className="mw-hero-says" aria-live="polite" data-testid="text-hero-says">
                {h
                  ? own
                    ? h.net < 0
                      ? `بطاقاتك تكلّفك ${sar(-h.net)} بالسنة: رسومها أعلى من مكافآتها.`
                      : `بطاقاتك ترجع لك ${sar(h.net)} بالسنة بعد الرسوم.`
                    : `${held.length === 1 ? "هذي أنسب بطاقة لصرفك" : "هذي أنسب بطاقات لصرفك"}: ترجع لك ${sar(h.net)} بالسنة بعد الرسوم.`
                  : "نحسب لك أنسب بطاقات لصرفك."}
              </p>
              {/* On a phone the answer is the cards themselves, each with the way to get it: nothing to look for. */}
              {!own && held.length > 0 ? (
                <ul className="mw-get-cards mw-hero-cards" data-testid="hero-cards">
                  {held.map((c) => {
                    const r = byCard.get(c.id);
                    const apply = cardApplyTarget(c);
                    return (
                      <li key={c.id}>
                        <span className="mw-get-art" aria-hidden>
                          <CardArt card={c} />
                        </span>
                        <div className="mw-get-text">
                          <b>{c.nameAr}</b>
                          {r && r.monthlySpend > 0 ? <i>{rewardAr(r)}</i> : null}
                          <span>
                            {c.bank.nameAr}
                            {r ? `، ${feeAr(r)}` : ""}
                          </span>
                        </div>
                        {apply ? (
                          <a className="btn-primary mw-apply" href={apply.href} target="_blank" rel="noreferrer" data-testid={`link-hero-apply-${c.slug}`} onClick={() => trackCardApplyClick(c, "home", "apply", apply.destination)}>
                            قدّم الآن <ExternalLink size={16} aria-hidden />
                          </a>
                        ) : (
                          <Link href={`/cards/${c.slug}`} className="btn-outline mw-apply">
                            صفحة البطاقة
                          </Link>
                        )}
                      </li>
                    );
                  })}
                </ul>
              ) : null}
              <Link href="/my-wallet" className="mw-home-go" data-testid="link-home-my-wallet">
                {own ? "افتح محفظتي" : "شوف البطاقات وقدّم"} <ArrowLeft size={18} aria-hidden />
              </Link>
              <p className="mw-hero-links">
                {own ? null : (
                  <Link href="/my-wallet?mine=1" data-testid="link-hero-mine">
                    معي بطاقات، قارنها
                  </Link>
                )}
                <Link href="/rayyan" data-testid="link-hero-ask-rayyan">
                  اسأل ريّان
                </Link>
              </p>
              <p className="mw-home-note" data-testid="text-hero-trust">
                {cards.length > 0 ? `${num(cards.length)} بطاقة من ${num(new Set(cards.map((c) => c.bank.slug)).size)} بنك، أرقامها من صفحات البنوك. ` : ""}بدون تسجيل وبدون رقم بطاقة.
              </p>
            </div>
            {stage}
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="hf-wrap mw-home" aria-labelledby="mw-home-title" data-testid="home-my-wallet">
      <div className="mw-home-inner">
        <div className="mw-home-text">
          <h2 id="mw-home-title">{own ? "محفظتك جاهزة" : "خلنا نهندس لك محفظتك"}</h2>
          <p>
            {own && h
              ? h.net < 0
                ? `بطاقاتك تكلّفك ${sar(-h.net)} بالسنة: رسومها أعلى من مكافآتها. افتحها وشوف رأي ريّان.`
                : `بطاقاتك ترجع لك ${sar(h.net)} بالسنة بعد الرسوم.`
              : "أضف بطاقاتك، وريّان يحسب لك كم ترجع."}
          </p>
          <ul className="mw-home-points">
            <li>
              <Check size={18} aria-hidden /> كم ترجع لك بالسنة
            </li>
            <li>
              <Check size={18} aria-hidden /> أي بطاقة تدفع فيها
            </li>
            <li>
              <Check size={18} aria-hidden /> العروض اللي على بطاقاتك
            </li>
          </ul>
          <Link href="/my-wallet" className="mw-home-go" data-testid="link-home-my-wallet">
            {own ? "افتح محفظتي" : "هندس محفظتي"} <ArrowLeft size={18} aria-hidden />
          </Link>
          {!own && showPhone && held.length > 0 ? <p className="mw-home-note">الجوال يعرض مثال على صرف {sar(WALLET_DEFAULT_TOTAL)} بالشهر. بدون تسجيل.</p> : null}
        </div>
        {stage}
      </div>
    </section>
  );
}
