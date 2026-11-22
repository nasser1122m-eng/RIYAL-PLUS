import { useState, type CSSProperties } from "react";
import { ChevronLeft, Compass, Receipt, Store, Wallet, Wheat } from "lucide-react";

import { KButton, KChip, KLabel, KPageHeader, KSheet } from "@/components/kit";

/**
 * «صافي»: the system on one live page (22 Nov 2026, the Head of Design's prompt: white, and not boring). Design's
 * lists, drawn with the site's own parts and tokens, so what Nasser sees here is what the pages use: the colours,
 * the three layers, the one face and its six roles, spacing and corners, and each part the screens are made of.
 * Linked from nowhere; every figure and name on it is an example.
 */
const COLOURS: { name: string; token: string; hex: string; use: string; line?: boolean }[] = [
  { name: "الصفحة", token: "--sf-page", hex: "#FFFFFF", use: "خلفية كل الصفحات", line: true },
  { name: "الجزيرة", token: "--sf-island", hex: "#F4F7F5", use: "مجموعات الصفوف، بدون إطار" },
  { name: "الحبر", token: "--sf-ink", hex: "#0E1A16", use: "الكلام والأرقام العادية" },
  { name: "الحبر الثانوي", token: "--sf-ink-2", hex: "#55635C", use: "السطر تحت الاسم" },
  { name: "الأخضر", token: "--sf-green", hex: "#0F5A44", use: "الزر الرئيسي والتبويب النشط" },
  { name: "أخضر الفلوس", token: "--sf-money", hex: "#0A7A50", use: "أي مبلغ يرجع لك" },
  { name: "النعناعي", token: "--sf-mint", hex: "#E3F6EC", use: "لمسة اللون الوحدة في الشاشة" },
  { name: "الدافي", token: "--sf-warm", hex: "#B5471B", use: "فلوس ضاعت عليك فقط" },
  { name: "الذهبي", token: "--sf-gold", hex: "#F4B740", use: "نقاط ريال+ فقط" },
];
const ROLES: { name: string; px: number; weight: number; sample: string }[] = [
  { name: "رقم البطل 56", px: 56, weight: 700, sample: "3,168" },
  { name: "رقم ثانوي 32", px: 32, weight: 700, sample: "1,334" },
  { name: "عنوان الشاشة 24", px: 24, weight: 700, sample: "خفّض فواتيرك" },
  { name: "عنوان القسم 18", px: 18, weight: 700, sample: "خطتك، بالترتيب" },
  { name: "النص واسم الصف 16", px: 16, weight: 400, sample: "مكافآت ورسوم تضيع عليك" },
  { name: "السطر الصغير 13", px: 13, weight: 400, sample: "حسب شروط البنك" },
];
const TABS = [
  { name: "حصادي", Icon: Wheat, on: true },
  { name: "محفظتي", Icon: Wallet, on: false },
  { name: "تصفّح", Icon: Compass, on: false },
];

export default function StylePage() {
  const [chip, setChip] = useState("30");
  const [side, setSide] = useState<"a" | "b">("a");
  const [sheet, setSheet] = useState(false);
  const [range, setRange] = useState(8000);
  const fill = { "--sf-fill": `${((range - 1000) / 29000) * 100}%` } as CSSProperties;
  return (
    <div className="k k-page k-page--wide sf-style" data-testid="style-page">
      <KPageHeader title="صافي" line="نظام الشكل في صفحة وحدة: أبيض، بس مو ممل. كل رقم واسم هنا مثال." />

      <section className="sf-style-block" aria-labelledby="st-colour">
        <h2 id="st-colour" className="k-section-title">
          الألوان
        </h2>
        <ul className="sf-swatches">
          {COLOURS.map((c) => (
            <li key={c.token}>
              <span className={`sf-swatch${c.line ? " has-line" : ""}`} style={{ background: `var(${c.token})` }} />
              <b>{c.name}</b>
              <span>{c.use}</span>
              <code dir="ltr">{c.hex}</code>
            </li>
          ))}
        </ul>
        <p className="sf-style-note">الأخضر يرجع لك، الدافي ضاع عليك، والذهبي نقاط ريال+. والباقي أبيض وحبر.</p>
      </section>

      <section className="sf-style-block" aria-labelledby="st-layers">
        <h2 id="st-layers" className="k-section-title">
          ثلاث طبقات فقط
        </h2>
        <div className="sf-style-cards">
          <div className="sf-island is-padded">
            <p className="sf-fig-label">الجزيرة</p>
            <p className="sf-style-note">فوق الصفحة البيضاء، مسطّحة، بدون إطار وبدون ظل.</p>
          </div>
          <div className="sf-floating sf-island is-padded" style={{ background: "var(--sf-float)" }}>
            <p className="sf-fig-label">الطايف</p>
            <p className="sf-style-note">أبيض بظل ناعم: اللوحة السفلية، شريط التبويبات، والبطاقات الحقيقية.</p>
          </div>
        </div>
      </section>

      <section className="sf-style-block" aria-labelledby="st-type">
        <h2 id="st-type" className="k-section-title">
          الخط وأحجامه الستة
        </h2>
        <ul className="sf-type">
          {ROLES.map((r) => (
            <li key={r.name}>
              <span>{r.name}</span>
              <b style={{ fontSize: r.px, fontWeight: r.weight }}>{r.sample}</b>
            </li>
          ))}
        </ul>
        <p className="sf-style-note">
          الخط المعروض: IBM Plex Sans Arabic، مستضاف داخل الموقع. الخيار الثاني Readex Pro، والوزن الأوسط 600، ينضافون هنا للمقارنة بعد كلمتك بتحميل
          ملفاتهم.
        </p>
      </section>

      <section className="sf-style-block" aria-labelledby="st-figure">
        <h2 id="st-figure" className="k-section-title">
          رقم البطل
        </h2>
        <div className="sf-style-cards">
          <div className="sf-island is-padded">
            <p className="sf-fig-label">
              يرجع لك بالسنة <KLabel>مثال</KLabel>
            </p>
            <p className="sf-fig is-back">
              <b>3,168</b> <span>ريال</span>
            </p>
            <KButton variant="link" onClick={() => setSheet(true)} testId="button-style-sheet">
              كيف حسبناها؟
            </KButton>
          </div>
          <div className="sf-island is-padded">
            <p className="sf-fig-label">
              ضاع عليك هالسنة <KLabel>مثال</KLabel>
            </p>
            <p className="sf-fig is-lost">
              <b>294</b> <span>ريال</span>
            </p>
          </div>
        </div>
        <p className="sf-style-note">ولا رقم كبير بدون سطر صغير فوقه يقول وش هو. الرمز الرسمي للريال ينضاف خيار ثاني بعد تحميل ملفه ومراجعة دليل استخدامه.</p>
      </section>

      <section className="sf-style-block" aria-labelledby="st-row">
        <h2 id="st-row" className="k-section-title">
          الصف والجزيرة <KLabel>مثال</KLabel>
        </h2>
        <ul className="sf-rows">
          <li className="sf-row is-next">
            <span className="sf-row-pic">1</span>
            <span className="sf-row-words">
              <b>بدّل بطاقتك</b>
              <span>مكافآت ورسوم تضيع عليك</span>
            </span>
            <span className="sf-row-amount is-lost">294 ريال</span>
            <ChevronLeft aria-hidden />
          </li>
          <li className="sf-row">
            <span className="sf-row-pic">
              <Store aria-hidden />
            </span>
            <span className="sf-row-words">
              <b>اسم المتجر</b>
              <span>على بطاقتك · لين 31 ديسمبر · حسب شروط البنك</span>
            </span>
            <span className="sf-row-amount is-back">20%</span>
            <ChevronLeft aria-hidden />
          </li>
          <li className="sf-row">
            <span className="sf-row-pic">
              <Receipt aria-hidden />
            </span>
            <span className="sf-row-words">
              <b>فاتورة الجوال</b>
              <span>باقة أرخص عند مشغّل ثاني</span>
            </span>
            <span className="sf-row-amount is-back">111 ريال</span>
            <ChevronLeft aria-hidden />
          </li>
        </ul>
        <p className="sf-style-note">صف واحد لكل شي: صورة 44، اسم وتحته سطر، والمبلغ في الطرف. الصفوف تنجمع في جزيرة، والخطوة الجاية صفها نعناعي.</p>
      </section>

      <section className="sf-style-block" aria-labelledby="st-btn">
        <h2 id="st-btn" className="k-section-title">
          الأزرار
        </h2>
        <div className="sf-style-stack" style={{ maxWidth: 420, width: "100%" }}>
          <KButton block onClick={() => undefined}>
            احسب حصادي
          </KButton>
          <KButton block variant="secondary" onClick={() => undefined}>
            أضف أو شيل بطاقة
          </KButton>
          <KButton variant="link" onClick={() => undefined}>
            كيف حسبناها؟
          </KButton>
          <KButton block disabled onClick={() => undefined}>
            زر متوقف
          </KButton>
        </div>
        <p className="sf-style-note">زر رئيسي واحد في الشاشة: أخضر، ارتفاعه 52، وبعرض الشاشة على الجوال. الثاني نعناعي، والثالث نص فقط.</p>
      </section>

      <section className="sf-style-block" aria-labelledby="st-chip">
        <h2 id="st-chip" className="k-section-title">
          الشرائح والمفتاح المقسّم
        </h2>
        <div className="sf-style-chips" role="group" aria-label="مثال على الشرائح">
          {["10", "30", "55", "95"].map((g) => (
            <KChip key={g} chosen={chip === g} onClick={() => setChip(g)}>
              {g} جيجا
            </KChip>
          ))}
        </div>
        <nav className="sh-tabs" aria-label="مثال على المفتاح المقسّم" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", maxWidth: 420 }}>
          {(["a", "b"] as const).map((k) => (
            <a
              key={k}
              href="#st-chip"
              className={side === k ? "is-on" : undefined}
              onClick={(e) => {
                e.preventDefault();
                setSide(k);
              }}
              style={{ display: "grid", placeItems: "center", minHeight: 44, textDecoration: "none" }}
            >
              {k === "a" ? "العروض" : "المتاجر"}
            </a>
          ))}
        </nav>
      </section>

      <section className="sf-style-block" aria-labelledby="st-range">
        <h2 id="st-range" className="k-section-title">
          شريط السحب وشريط التقدّم
        </h2>
        <div className="sf-ask sf-style-ask" style={{ maxWidth: 420 }}>
          <label htmlFor="st-range-in">
            <span>كم تصرف بالبطاقة بالشهر تقريباً؟</span>
            <b>{range.toLocaleString("en-US")} ريال</b>
          </label>
          <input id="st-range-in" type="range" min={1000} max={30000} step={500} value={range} style={fill} onChange={(e) => setRange(Number(e.currentTarget.value))} />
        </div>
        <span className="sf-progress" style={{ maxWidth: 420 }} role="img" aria-label="مثال: خطوتين من أربع">
          <i style={{ width: "50%" }} />
        </span>
      </section>

      <section className="sf-style-block" aria-labelledby="st-sheet">
        <h2 id="st-sheet" className="k-section-title">
          اللوحة السفلية، شريط التبويبات، وهيكل التحميل
        </h2>
        <div className="sf-style-cards">
          <div className="sf-style-sheet" aria-hidden>
            <i />
            <b>كيف حسبناها؟</b>
            <span className="sf-style-note">تطلع من تحت في 360 ملّي ثانية. زاويتها 28.</span>
          </div>
          <div className="sf-floating sf-style-tabs" aria-hidden>
            {TABS.map(({ name, Icon, on }) => (
              <span key={name} className={on ? "is-on" : undefined}>
                <Icon />
                {name}
              </span>
            ))}
          </div>
          <div className="sf-skel-demo" aria-hidden>
            <span className="sf-skel" style={{ width: "44%", height: 14 }} />
            <span className="sf-skel" style={{ width: "62%", height: 44 }} />
            <span className="sf-skel" style={{ width: "88%", height: 14 }} />
          </div>
        </div>
      </section>

      <section className="sf-style-block" aria-labelledby="st-space">
        <h2 id="st-space" className="k-section-title">
          المسافات والزوايا والحركة
        </h2>
        <div className="sf-style-space">
          <ul className="sf-space" dir="ltr">
            {[4, 8, 12, 16, 20, 24, 32, 48, 64].map((n) => (
              <li key={n}>
                <i style={{ width: n, height: n }} />
                <span>{n}</span>
              </li>
            ))}
          </ul>
          <ul className="sf-radii" dir="ltr">
            {[12, 20, 28, 999].map((n) => (
              <li key={n}>
                <i style={{ borderRadius: n }} />
                <span>{n === 999 ? "دائري" : n}</span>
              </li>
            ))}
          </ul>
          <p className="sf-style-note">
            12 للصور والحقول، 20 للجزر، 28 للوحة السفلية، ودائري كامل للأزرار والشرائح. الحركة: 120 للضغطة، 220 للتغيّر، 360 للوحة السفلية، وتوقف كلها مع «حركة أقل».
          </p>
        </div>
      </section>

      <KSheet open={sheet} onOpenChange={setSheet} title="كيف حسبناها؟" line="مثال على لوحة الشرح.">
        <p className="k-text">نفس الأجزاء صفوف، وتحتها المجموع. الرقم نفسه في كل مكان يظهر فيه.</p>
      </KSheet>
    </div>
  );
}
