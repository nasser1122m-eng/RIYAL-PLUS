import { useState } from "react";
import {
  ArrowLeft, ArrowUpLeft, BadgeCheck, Check, CreditCard, Search, Tag, TrendingUp,
} from "lucide-react";
import "./_group.css";
import "./home.css";
import { Page } from "./_shared/Shell";
import { CardArt } from "./_shared/CardArt";
import { ARTICLES } from "./_shared/articles";
import {
  CARDS, HOME, MARKET, PICKS, RECO, annualFeeText, formatDate, formatPercent, formatSAR,
  img, recoFor, rewardHeadline, type Card,
} from "./_shared/data";

const TRAY: [string, string, string | null][] = [
  ["البطاقات", "قارن الرسوم والمكافآت", null],
  ["العروض", "عروض وشروط واضحة", "tag"],
  ["المحفظة", "رتّب بطاقاتك اليومية", "wallet"],
  ["الاستثمار", "رسوم وسيولة وحد أدنى", "growth"],
  ["السفر", "رسوم العملات والصالات", "travel"],
  ["الحاسبات", "احسب قبل ما تختار", "calc"],
  ["المعرفة", "أدلة بلغة بسيطة", "book"],
  ["المقارنة", "بطاقتان جنباً لجنب", "compare"],
  ["المفضلة", "احتفظ بما يهمك", "heart"],
  ["البنوك", "بطاقات كل بنك", "bank"],
];

const bySlug = (s: string) => CARDS.find((c) => c.slug === s)!;
const TABS: { key: string; label: string; pick: string; cards: Card[] }[] = [
  {
    key: "value",
    label: "الأعلى قيمة",
    pick: "أعلى صافي قيمة لإنفاق نموذجي",
    cards: RECO.results.slice(0, 3).map((r) => bySlug(r.slug)),
  },
  {
    key: "free",
    label: "بدون رسوم سنوية",
    pick: "بدون رسوم سنوية",
    cards: CARDS.filter((c) => c.annualFee === 0).slice(0, 3),
  },
  {
    key: "travel",
    label: "السفر والصالات",
    pick: "صالات مطارات ومزايا سفر",
    cards: CARDS.filter((c) => c.categories.includes("travel") && c.loungeAccess && !c.milesProgram).slice(0, 3),
  },
  {
    key: "miles",
    label: "الأميال",
    pick: "تجمع أميال طيران",
    cards: CARDS.filter((c) => c.milesProgram).slice(0, 3),
  },
];

const ARTICLE_IMAGES: Record<string, string> = {
  "travel-card-guide": "finish-editorial-0.jpg",
  "choose-cashback-card": "crafted-groceries.webp",
  "annual-fee-worth-it": "finish-editorial-2.jpg",
  "points-vs-cashback": "finish-editorial-3.jpg",
  "real-return": "crafted-planning.webp",
  "stack-offers": "finish-editorial-1.jpg",
};

function marketValue(key: string, unit: string, v: number) {
  if (v === 0 && key === "annual_fee") return "بدون رسوم";
  if (v === 0 && key === "minimum_investment") return "بدون حد أدنى";
  return unit === "percent" ? formatPercent(Math.round(v * 100) / 100) : formatSAR(Math.round(v));
}

export function Home() {
  const [tab, setTab] = useState(TABS[0].key);
  const active = TABS.find((t) => t.key === tab)!;
  const stats = HOME.stats;
  const top = bySlug(RECO.results[0].slug);
  const topReco = RECO.results[0];
  const marketTiles = MARKET.groups.flatMap((g: any) => g.tiles.map((t: any) => ({ ...t, group: g.labelAr, groupKey: g.key })));
  const lead = ARTICLES.find((a) => a.slug === "choose-cashback-card")!;
  const rest = ARTICLES.filter((a) => a.slug !== lead.slug && ARTICLE_IMAGES[a.slug]).slice(0, 4);

  return (
    <Page>
      <div className="v2-home">
        {/* 1. Hero — photo, H1, real search. No numbers, no bank strip, no date. */}
        <section className="v2-hero on-dark">
          <img className="v2-hero-photo" src={img("finish-hero.jpg")} alt="" />
          <div className="v2-container v2-hero-in">
            <div className="v2-hero-copy">
              <h1>قرارات مالية أذكى<br />تبدأ من <span>ريال+</span></h1>
              <p>قارن البطاقات والعروض ومنصات الاستثمار في السعودية بأرقامها المنشورة، واعرف كم تساوي لإنفاقك أنت.</p>
              <form className="v2-hero-search" role="search" onSubmit={(e) => e.preventDefault()}>
                <Search size={22} aria-hidden />
                <label className="sr-only" htmlFor="v2-q">ابحث في ريال+</label>
                <input id="v2-q" placeholder="جرّب: بطاقة سفر بدون رسوم" />
                <button type="submit" className="v2-btn v2-btn-primary">ابحث</button>
              </form>
            </div>
          </div>
        </section>

        {/* 2. Category tray overlapping the hero */}
        <nav className="v2-container v2-tray-wrap" aria-label="استكشف ريال+">
          <div className="v2-tray">
            {TRAY.map(([label, desc, art]) => (
              <a key={label} href="#" className="v2-tile">
                <ArrowUpLeft className="v2-tile-arrow" size={18} aria-hidden />
                <span className="v2-tile-media">
                  {art ? <img src={img(`${art}.webp`)} alt="" /> : <CardArt card={HOME.topCashbackCard} size="sm" className="v2-tile-card" />}
                </span>
                <b>{label}</b>
                <small>{desc}</small>
              </a>
            ))}
          </div>
        </nav>

        {/* 3. Trust strip — real catalogue coverage only */}
        <section className="v2-container v2-trust" aria-labelledby="v2-trust-h">
          <div className="v2-trust-photo"><img src={img("finish-trust.jpg")} alt="صورة توضيحية: زوجان يراجعان أوراقهما المالية على طاولة البيت" /></div>
          <div className="v2-trust-copy">
            <h2 id="v2-trust-h" className="v2-h2">لماذا تعتمد على أرقام ريال+؟</h2>
            <dl className="v2-trust-figs">
              <div><dt>{stats.cardsCount}</dt><dd>بطاقة ائتمانية من {stats.banksCount} بنوك سعودية</dd></div>
              <div><dt>{stats.offersCount}</dt><dd>عرضاً فعّالاً لدى {stats.companiesCount} شركة</dd></div>
              <div><dt>{stats.platformsCount}</dt><dd>منصات استثمار بأرقامها المنشورة</dd></div>
            </dl>
            <ul className="v2-trust-points">
              <li><Check size={20} aria-hidden />الأرقام من صفحات البنوك والشركات المنشورة، ولا نكتب رقماً غير معلن.</li>
              <li><Check size={20} aria-hidden />الترتيب محسوب من الرسوم والمكافآت بنفس المحرك في كل الصفحات.</li>
              <li><Check size={20} aria-hidden />آخر تحديث للبيانات: {formatDate(stats.lastUpdatedAt)}</li>
            </ul>
          </div>
        </section>

        {/* 4. Product module */}
        <section className="v2-section v2-products" aria-labelledby="v2-products-h">
          <div className="v2-container">
            <div className="v2-section-head">
              <div>
                <h2 id="v2-products-h" className="v2-h2">أفضل البطاقات هذا الشهر</h2>
                <p className="v2-dek">مرتّبة بمحرك ريال+ على إنفاق نموذجي ({RECO.profileSummaryAr.match(/بإجمالي ([\d,]+ ر\.س شهرياً)/)?.[1]}). عدّل إنفاقك لترى ترتيبك.</p>
              </div>
              <a href="#" className="v2-link v2-viewall">كل البطاقات <ArrowLeft size={16} aria-hidden /></a>
            </div>
            <div className="v2-tabs" role="tablist" aria-label="فئات البطاقات">
              {TABS.map((t) => (
                <button key={t.key} type="button" role="tab" aria-selected={t.key === tab} className="v2-tab" onClick={() => setTab(t.key)}>
                  {t.label}
                </button>
              ))}
            </div>
            <div className="v2-pcards" role="tabpanel">
              {active.cards.map((c) => {
                const reco = recoFor(c.slug);
                const fee = annualFeeText(c);
                const rw = rewardHeadline(c);
                return (
                  <article key={c.id} className="v2-pcard">
                    <span className="v2-pick"><BadgeCheck size={16} aria-hidden />{PICKS.get(c.id) ?? active.pick}</span>
                    <a href="#" className="v2-pcard-art" aria-label={c.nameAr}><CardArt card={c} size="md" /></a>
                    <h3><a href="#">{c.nameAr}</a></h3>
                    <p className="v2-pcard-bank">{c.bank.nameAr}</p>
                    <dl className="v2-pcard-facts">
                      <div><dt>الرسوم السنوية</dt><dd>{fee.value}</dd>{fee.sub && <small>{fee.sub}</small>}</div>
                      <div><dt>المكافآت</dt><dd dir="ltr">{rw.value}</dd>{rw.sub && <small>{rw.sub}</small>}</div>
                    </dl>
                    <p className="v2-pcard-value">
                      {c.milesProgram
                        ? <>قيمتها لك: <b>خارج ترتيب الريالات</b></>
                        : reco
                          ? <>صافي قيمتها لإنفاق نموذجي: <b>{formatSAR(reco.netValue)} / سنة</b></>
                          : <>صافي القيمة: <b>احسبها لإنفاقك</b></>}
                    </p>
                    <div className="v2-pcard-actions">
                      <a href="#" className="v2-btn v2-btn-primary">التفاصيل</a>
                      <label className="v2-compare"><input type="checkbox" /> أضف للمقارنة</label>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {/* 5. السوق اليوم */}
        <section className="v2-container v2-market-wrap" aria-labelledby="v2-market-h">
          <div className="v2-market">
            <h2 id="v2-market-h" className="v2-h2">السوق اليوم</h2>
            <p className="v2-dek">أفضل رقم منشور في كل فئة مقابل متوسط ما في ريال+ — بنفس الوحدة، والمجهول لا يدخل الحساب.</p>
            <div className="v2-market-grid">
              {marketTiles.map((t: any) => (
                <article key={t.key} className={`v2-mtile v2-mtile--${t.groupKey}`}>
                  <span className="v2-mtile-group">
                    {t.groupKey === "cards" ? <CreditCard size={16} aria-hidden /> : t.groupKey === "offers" ? <Tag size={16} aria-hidden /> : <TrendingUp size={16} aria-hidden />}
                    {t.group}
                  </span>
                  <h3>{t.labelAr}</h3>
                  <div className="v2-mtile-best">
                    <span className="v2-mtile-fig">{marketValue(t.key, t.unit, t.best.value)}</span>
                    <a href="#">{t.best.item.nameAr}</a>
                    {t.best.item.subtitleAr && <small>{t.best.item.subtitleAr}</small>}
                    {t.best.tiedCount > 0 && <small>و{t.best.tiedCount} {t.best.tiedCount === 1 ? "أخرى" : "أخرى"} بنفس الرقم</small>}
                  </div>
                  <div className="v2-mtile-avg">
                    <span>{marketValue(t.key, t.unit, t.average.value)}</span>
                    <small>{t.averageLabelAr} ({t.average.sampleSize})</small>
                  </div>
                </article>
              ))}
            </div>
            <p className="v2-market-foot">آخر تحديث: {formatDate(MARKET.updatedAt)} · تحقق من أحدث التفاصيل لدى الجهة المصدرة.</p>
          </div>
        </section>

        {/* 6. Articles */}
        <section className="v2-section v2-articles" aria-labelledby="v2-articles-h">
          <div className="v2-container">
            <div className="v2-section-head">
              <h2 id="v2-articles-h" className="v2-h2">اقرأ قبل أن تختار</h2>
              <a href="#" className="v2-link v2-viewall">كل الأدلة <ArrowLeft size={16} aria-hidden /></a>
            </div>
            <div className="v2-art-grid">
              <a href="#" className="v2-art-lead">
                <img src={img(ARTICLE_IMAGES[lead.slug])} alt="" />
                <span className="v2-art-cat">{lead.category} · {lead.minutes} دقائق</span>
                <h3>{lead.title}</h3>
                <p>{lead.summary}</p>
              </a>
              <ul className="v2-art-list">
                {rest.map((a) => (
                  <li key={a.slug}>
                    <a href="#">
                      <img src={img(ARTICLE_IMAGES[a.slug])} alt="" />
                      <span>
                        <span className="v2-art-cat">{a.category} · {a.minutes} دقائق</span>
                        <b>{a.title}</b>
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* 7. Calculator promo — engine figures for the stated default profile */}
        <section className="v2-container v2-promo-wrap" aria-labelledby="v2-promo-h">
          <div className="v2-promo">
            <div className="v2-promo-copy">
              <h2 id="v2-promo-h" className="v2-h2">أي بطاقة تربّحك أكثر؟ احسبها بإنفاقك</h2>
              <p className="v2-dek">أدخل مصاريفك الشهرية، ويحسب ريال+ لكل بطاقة: المكافآت ناقص الرسوم السنوية ورسوم العملات — ثم يرتّبها لك.</p>
              <ol className="v2-steps">
                <li><b>1</b><span>أدخل إنفاقك<small>مطاعم، بقالة، سفر…</small></span></li>
                <li><b>2</b><span>نحسب صافي القيمة<small>لكل بطاقة في الكتالوج</small></span></li>
                <li><b>3</b><span>تختار بثقة<small>أو تصمّم محفظة من بطاقتين</small></span></li>
              </ol>
              <div className="v2-promo-actions">
                <a href="#" className="v2-btn v2-btn-primary">احسب أفضل بطاقة لك</a>
                <a href="#" className="v2-btn v2-btn-outline">صمّم محفظتك</a>
              </div>
            </div>
            <div className="v2-receipt" aria-label="مثال محسوب">
              <p className="v2-receipt-k">مثال محسوب لإنفاق نموذجي</p>
              <div className="v2-receipt-card"><CardArt card={top} size="md" /></div>
              <p className="v2-receipt-name">{top.nameAr}</p>
              <dl>
                <div><dt>المكافآت المتوقعة</dt><dd>{formatSAR(topReco.yearlyRewards)}</dd></div>
                <div><dt>الرسوم السنوية</dt><dd>− {formatSAR(topReco.annualFee)}</dd></div>
                <div><dt>رسوم العملات</dt><dd>− {formatSAR(topReco.fxCost)}</dd></div>
                <div className="v2-receipt-total"><dt>صافي القيمة سنوياً</dt><dd>{formatSAR(topReco.netValue)}</dd></div>
              </dl>
            </div>
          </div>
        </section>
      </div>
    </Page>
  );
}

export default Home;
