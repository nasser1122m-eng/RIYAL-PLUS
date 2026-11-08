import { useEffect, useState, type ReactNode } from "react";
import type { CreditCard, Offer } from "@workspace/api-client-react";
import { Link } from "wouter";
import { formatPercent, formatRelativeExpiry, formatSAR } from "@/lib/format";
import { CountUp } from "./motion";
import { CardRender } from "./primitives";
import "./paper.css";

export type ReceiptProps = {
  heading?: string;
  subject: { name: string; issuer: string; art?: ReactNode };
  lines: { label: string; amount: number; sign: "+" | "-"; note?: string }[];
  total: { label: string; amount: number };
  caption?: string;
  footnote?: ReactNode;
  state?: "ready" | "loading" | "unvalued";
  testId?: string;
};

export function Receipt({ heading = "إيصال القيمة السنوية", subject, lines, total,
  caption = "محسوبة لإنفاقك", footnote, state = "ready", testId }: ReceiptProps) {
  return <article className={`rp-receipt rp-paper-object rp-receipt--${state}`} data-testid={testId} aria-busy={state === "loading"}>
    <header className="rp-receipt-header"><p className="rp-paper-kicker">{heading}</p><span>{caption}</span></header>
    <div className="rp-receipt-subject">{subject.art && <div className="rp-receipt-art">{subject.art}</div>}
      <div><h3>{subject.name || "غير معلن"}</h3><p>{subject.issuer || "غير معلن"}</p></div></div>
    {state === "loading" ? <div className="rp-receipt-loading" role="status"><p>جارٍ حساب القيمة السنوية…</p><i /><i /><i /><i /></div>
      : state === "unvalued" ? <div className="rp-receipt-unvalued"><strong>خارج ترتيب الريالات</strong><p>لا نحول الأميال إلى ريالات دون قيمة تحويل معلنة.</p></div>
      : <><dl className="rp-receipt-lines">{lines.map((line, index) => <div key={`${line.label}-${index}`}>
        <div className="rp-receipt-line"><dt>{line.label}</dt><span className="rp-paper-leader" aria-hidden /><dd dir="ltr">{Number.isFinite(line.amount) ? `${line.sign === "-" ? "−" : "+"} ${formatSAR(Math.abs(line.amount))}` : "غير معلن"}</dd></div>
        {line.note && <p className="rp-paper-note">{line.note}</p>}</div>)}</dl>
        <div className="rp-receipt-total"><p>{total.label}</p><strong className={total.amount < 0 ? "rp-paper-negative" : ""}><CountUp value={total.amount} format={(n) => formatSAR(n === total.amount ? n : Math.round(n))} /></strong></div></>}
    <div className="rp-paper-note">{footnote || "النتيجة تقديرية وليست توصية ائتمانية. تحقق من أحدث التفاصيل لدى الجهة المصدرة."}</div>
  </article>;
}

function useExpiry(expiresAt: string | null) {
  const [today, setToday] = useState(() => Date.now());
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const update = () => {
      const now = Date.now();
      setToday(now);
      // Saudi calendar midnight, not a ticking countdown.
      const day = 86_400_000;
      timer = setTimeout(update, day - ((now + 10_800_000) % day) + 100);
    };
    update();
    return () => clearTimeout(timer);
  }, []);
  const expiry = expiresAt ? Date.parse(expiresAt) : NaN;
  if (!Number.isFinite(expiry)) return { text: "بدون تاريخ انتهاء معلن", soon: false };
  const days = Math.floor((expiry + 10_800_000) / 86_400_000) - Math.floor((today + 10_800_000) / 86_400_000);
  return { text: formatRelativeExpiry(days), soon: days >= 0 && days <= 7 };
}

export function CouponStub({ offer, href, testId }: { offer: Offer; href?: string; testId?: string }) {
  const expiry = useExpiry(offer.expiresAt);
  const percent = offer.discountPercent ?? offer.cashbackPercent;
  const benefit = percent != null ? formatPercent(percent) : offer.discountValueAr || "غير معلن";
  return <article className="rp-coupon rp-paper-object" data-testid={testId}>
    <div className="rp-coupon-body">
      <div className="rp-coupon-brand">{offer.company.logoUrl && <img src={offer.company.logoUrl} alt="" loading="lazy" />}<span>{offer.company.nameAr}</span></div>
      <h3><Link href={href ?? `/offers/${offer.id}`}>{offer.titleAr}</Link></h3>
      <p className="rp-coupon-requirement">{offer.eligibilityAr || (offer.eligibleCards.length ? offer.eligibleCards.map(card => card.nameAr).join("، ") : offer.bankNameAr ? `بطاقات ${offer.bankNameAr}` : "متطلبات البطاقة: غير معلن")}</p>
      <p className="rp-paper-note">{offer.termsAr || "الشروط: غير معلن"}</p>
      <p className={`rp-coupon-expiry ${expiry.soon ? "rp-coupon-expiry--soon" : ""}`}>{expiry.text}</p>
    </div>
    <aside className="rp-coupon-stub"><span className="rp-paper-kicker">{offer.discountType === "cashback" ? "استرداد نقدي" : "العرض"}</span><strong className={percent == null ? "rp-coupon-benefit-text" : ""}>{benefit}</strong><span className="rp-paper-note">تحقق من الشروط لدى الجهة المصدرة</span></aside>
  </article>;
}

export type CardFanProps = { picks: { category: string; card: CreditCard; valueText?: string }[]; caption?: string };

export function CardFan({ picks, caption }: CardFanProps) {
  const visible = picks.slice(0, 4);
  return <figure className="rp-card-fan">
    <div className="rp-card-fan-stack">{visible.map(({ card, category }, index) => <div className="rp-card-fan-card" key={`${card.id}-${category}`}
      style={{ transform: `translateX(${(index - (visible.length - 1) / 2) * 13}%) rotate(${(index - (visible.length - 1) / 2) * 5}deg)`, bottom: `calc(var(--rp-sp-4) + ${index} * var(--rp-sp-5))` }}>
      {card.imageUrl ? <img src={card.imageUrl} alt={`${category}: ${card.nameAr}`} loading="lazy" /> : <CardRender color={card.cardArtColor} bankName={card.bank.nameAr} bank={card.bank} cardName={card.nameAr} network={card.network} tier={card.tier} size="md" />}
    </div>)}</div>
    <figcaption>{caption && <h3>{caption}</h3>}{visible.length ? <ul>{visible.map(({ category, card, valueText }) => <li key={`${card.id}-${category}`}><span>{category}</span><span aria-hidden>←</span><Link href={`/cards/${card.slug}`}>{card.nameAr}</Link>{card.milesProgram ? <small>خارج ترتيب الريالات</small> : valueText && <small>{valueText}</small>}</li>)}</ul> : <p>لا توجد بطاقات لعرضها.</p>}</figcaption>
  </figure>;
}
