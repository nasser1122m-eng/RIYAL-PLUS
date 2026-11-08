import { useState } from "react";
import {
  Award, BadgeCheck, Calculator, Check, ChevronDown, CircleOff, CreditCard, ExternalLink, Gem, Gift,
  Heart, MessageSquareText, Percent, Plane, ShieldCheck, ShoppingBag, SlidersHorizontal, Sprout,
  Ticket, UtensilsCrossed, X,
} from "lucide-react";
import "./_group.css";
import "./cards-list.css";
import { Page } from "./_shared/Shell";
import { CardArt } from "./_shared/CardArt";
import {
  BANKS, CARDS, CARDS_UPDATED_AT, CARD_CATEGORY_LABELS, NA, NETWORK_LABELS, PICKS, SORT_LABELS, SPEND_LABELS,
  TIER_LABELS, annualFeeText, earnList, formatDate, formatPercent, formatSAR, fxText, loungeText,
  rewardHeadline, salaryText, type Card,
} from "./_shared/data";

const STRIP: [string, string, typeof Award][] = [
  ["all", "الأفضل", Award],
  ["cashback", "كاش باك", Percent],
  ["travel", "سفر", Plane],
  ["miles", "أميال", Ticket],
  ["no_fee", "بدون رسوم", CircleOff],
  ["dining", "مطاعم", UtensilsCrossed],
  ["shopping", "تسوق", ShoppingBag],
  ["premium", "بريميوم", Gem],
  ["islamic", "متوافقة مع الشريعة", ShieldCheck],
  ["starter", "للمبتدئين", Sprout],
];

function Fact({ label, value, sub, ltr }: { label: string; value: string; sub?: string; ltr?: boolean }) {
  return (
    <div className="v2-fact">
      <dt>{label}</dt>
      <dd className={value === NA ? "is-na" : undefined}>{ltr ? <span dir="ltr">{value}</span> : value}</dd>
      {sub && <small>{sub}</small>}
    </div>
  );
}

function Row({ card, rank }: { card: Card; rank: number }) {
  const pick = PICKS.get(card.id);
  const fee = annualFeeText(card);
  const rw = rewardHeadline(card);
  const earn = earnList(card);
  const featured = rank === 0;
  return (
    <article className={`v2-row${featured ? " is-featured" : ""}`} aria-labelledby={`v2-row-${card.id}`}>
      {pick && <span className="v2-pick"><BadgeCheck size={16} aria-hidden />{pick}</span>}
      <div className="v2-row-head">
        <a href="#" className="v2-row-art" aria-label={card.nameAr} tabIndex={-1}><CardArt card={card} size="md" /></a>
        <div className="v2-row-id">
          <h2 id={`v2-row-${card.id}`}><a href="#">{card.nameAr}</a></h2>
          <p>{card.bank.nameAr}</p>
          <div className="v2-row-tools">
            <label className="v2-compare"><input type="checkbox" /> أضف للمقارنة</label>
            <button type="button" className="v2-fav" aria-label={`أضف ${card.nameAr} إلى المفضلة`}><Heart size={18} aria-hidden /></button>
          </div>
        </div>
        <div className="v2-row-cta">
          <a href="#" className="v2-btn v2-btn-primary">قدّم الآن <ExternalLink size={16} aria-hidden /></a>
          <span>على موقع {card.bank.nameAr}</span>
          <a href="#" className="v2-link">التفاصيل الكاملة</a>
        </div>
      </div>
      <dl className="v2-facts">
        <div className="v2-facts-r1">
          <Fact label="الرسوم السنوية" value={fee.value} sub={fee.sub} />
          <Fact label="المكافآت" value={rw.value} sub={rw.sub} ltr />
          <Fact label="المكافأة الترحيبية" value={card.welcomeBonusAr ?? NA} />
          <Fact label="الحد الأدنى للراتب" value={salaryText(card)} />
        </div>
        <div className="v2-facts-r2">
          <Fact label="رسوم المشتريات الدولية" value={fxText(card)} />
          <Fact label="صالات المطارات" value={loungeText(card)} />
          <div className="v2-fact">
            <dt>قيمتها لك</dt>
            <dd>
              {card.milesProgram
                ? "خارج ترتيب الريالات"
                : <button type="button" className="v2-value-chip"><Calculator size={16} aria-hidden />احسبها لإنفاقك</button>}
            </dd>
          </div>
        </div>
      </dl>
      <div className="v2-acc">
        <details>
          <summary><Gift size={20} aria-hidden /><span>تفاصيل المكافآت</span><ChevronDown className="v2-acc-chev" size={20} aria-hidden /></summary>
          <div className="v2-acc-body">
            {earn.length ? (
              <ul className="v2-earn">
                {earn.map(([cat, r]) => (
                  <li key={cat}><span>{SPEND_LABELS[cat]}</span><b>{card.cashbackRate !== null ? formatPercent(r) : `${r} / ر.س`}</b></li>
                ))}
              </ul>
            ) : <p>لا تتوفر تفاصيل معدلات الكسب لهذه البطاقة.</p>}
            {card.cashbackMaxMonthly != null && <p>الحد الأقصى الشهري للكاش باك: <b>{formatSAR(card.cashbackMaxMonthly)}</b></p>}
            {card.currentOfferAr && <p>العرض الحالي: {card.currentOfferAr}</p>}
          </div>
        </details>
        <details>
          <summary><CreditCard size={20} aria-hidden /><span>تفاصيل البطاقة</span><ChevronDown className="v2-acc-chev" size={20} aria-hidden /></summary>
          <div className="v2-acc-body">
            <dl className="v2-kv">
              <div><dt>الشبكة</dt><dd>{card.network ? NETWORK_LABELS[card.network] : NA}</dd></div>
              <div><dt>الفئة</dt><dd>{card.tier ? TIER_LABELS[card.tier] : NA}</dd></div>
              <div><dt>مناسبة لـ</dt><dd>{card.categories.map((c) => CARD_CATEGORY_LABELS[c]).join("، ") || NA}</dd></div>
              <div><dt>متوافقة مع الشريعة</dt><dd>{card.isIslamic ? "نعم" : "لا"}</dd></div>
            </dl>
            {card.benefitsAr.length > 0 && <ul className="v2-bullets">{card.benefitsAr.map((b) => <li key={b}>{b}</li>)}</ul>}
            {card.insuranceBenefitsAr.length > 0 && <p>التأمين والحماية: {card.insuranceBenefitsAr.join("، ")}</p>}
          </div>
        </details>
        <details>
          <summary><MessageSquareText size={20} aria-hidden /><span>رأي ريال+</span><ChevronDown className="v2-acc-chev" size={20} aria-hidden /></summary>
          <div className="v2-acc-body">
            {card.summaryAr && <p>{card.summaryAr}</p>}
            <div className="v2-proscons">
              <div><b>المميزات</b><ul>{card.prosAr.map((x) => <li key={x}><Check size={16} aria-hidden />{x}</li>)}</ul></div>
              <div><b>العيوب</b><ul>{card.consAr.map((x) => <li key={x}><X size={16} aria-hidden />{x}</li>)}</ul></div>
            </div>
          </div>
        </details>
      </div>
    </article>
  );
}

export function CardsList() {
  const [howOpen, setHowOpen] = useState(false);
  const firstMiles = CARDS.findIndex((c) => c.milesProgram);
  return (
    <Page current="البطاقات">
      <div className="v2-list">
        <nav className="v2-strip" aria-label="فئات البطاقات">
          <div className="v2-strip-in">
            {STRIP.map(([key, label, Icon]) => (
              <a key={key} href="#" className="v2-strip-item" aria-current={key === "all" ? "page" : undefined}>
                <span className="v2-strip-icon"><Icon size={20} aria-hidden /></span>
                {label}
              </a>
            ))}
          </div>
        </nav>

        <header className="v2-band on-dark">
          <div className="v2-container">
            <nav className="v2-crumbs" aria-label="مسار الصفحة"><a href="#">الرئيسية</a><span aria-hidden>›</span><span>البطاقات</span></nav>
            <h1>أفضل البطاقات الائتمانية في السعودية</h1>
            <p className="v2-band-meta">آخر تحديث: {formatDate(CARDS_UPDATED_AT)}</p>
            <p className="v2-band-dek">
              أفضل بطاقة هي التي تناسب إنفاقك. رتّبنا {CARDS.length} بطاقة من {BANKS.length} بنوك حسب صافي قيمتها بعد الرسوم لإنفاق نموذجي، وتقدر تعيد الترتيب على مصاريفك.{" "}
              <button type="button" className="v2-band-more" aria-expanded={howOpen} aria-controls="v2-how" onClick={() => setHowOpen((o) => !o)}>
                كيف اخترنا؟ <ChevronDown size={16} aria-hidden />
              </button>
            </p>
            <div id="v2-how" className="v2-band-how" hidden={!howOpen}>
              نحسب لكل بطاقة المكافآت المتوقعة على إنفاق نموذجي ناقص الرسوم السنوية ورسوم المشتريات الدولية، بنفس المحرك المستخدم في حاسبة أفضل بطاقة. بطاقات الأميال لا تُحوَّل إلى ريالات فتظهر في نهاية القائمة. <a href="#">منهجية المقارنة</a>
            </div>
          </div>
        </header>

        <div className="v2-container">
          <div className="v2-toolbar">
            <p className="v2-count"><b>{CARDS.length}</b> بطاقة</p>
            <div className="v2-toolbar-actions">
              <button type="button" className="v2-value-chip"><Calculator size={16} aria-hidden />رتّبها على إنفاقك</button>
              <button type="button" className="v2-tool-btn"><SlidersHorizontal size={18} aria-hidden />الفلاتر</button>
              <label className="v2-sort">
                <span>ترتيب:</span>
                <select defaultValue="best">
                  {Object.entries(SORT_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
                <ChevronDown size={18} aria-hidden />
              </label>
            </div>
          </div>

          <div className="v2-rows">
            {CARDS.map((c, i) => (
              <div key={c.id}>
                {i === firstMiles && (
                  <div className="v2-divider">
                    <h2>بطاقات الأميال — خارج ترتيب الريالات</h2>
                    <p>قيمة الميل تعتمد على الوجهة وتوفر المقاعد، لذلك لا نحوّلها إلى ريالات ولا نرتّبها مع البطاقات أعلاه.</p>
                  </div>
                )}
                <Row card={c} rank={i} />
              </div>
            ))}
          </div>

          <section className="v2-method" aria-labelledby="v2-method-h">
            <h2 id="v2-method-h">كيف اخترنا</h2>
            <ul>
              <li><b>صافي القيمة أولاً.</b> المكافآت المتوقعة لإنفاق نموذجي (5,000 ر.س شهرياً) ناقص الرسوم السنوية ورسوم العملات.</li>
              <li><b>أرقام منشورة فقط.</b> ما لم يعلنه البنك يظهر «{NA}» ولا يدخل الحساب.</li>
              <li><b>لا نخلط الوحدات.</b> بطاقات الأميال تُعرض بأرقامها دون قيمة بالريال.</li>
            </ul>
            <p className="v2-method-note">تحقق من أحدث التفاصيل لدى الجهة المصدرة قبل التقديم.</p>
          </section>
        </div>
      </div>
    </Page>
  );
}

export default CardsList;
