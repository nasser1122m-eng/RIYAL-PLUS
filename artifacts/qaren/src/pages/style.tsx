import { useState, type CSSProperties } from "react";
import { BookOpen, Compass, Store, Wallet, Wheat } from "lucide-react";

import { KButton, KChip, KLabel, KPageHeader, KSheet } from "@/components/kit";

/**
 * «صافي»: the system on one live page (the builder prompt's first step, 22 Nov 2026). Colours, the one face and
 * its sizes, spacing, corners, and every part the screens are made of, drawn with the site's own parts and tokens,
 * so what Nasser sees here is what the pages use. Linked from nowhere; every figure and name on it is an example.
 */
const COLOURS: { name: string; token: string; hex: string; use: string; dark?: boolean; line?: boolean }[] = [
  { name: "الأخضر", token: "--sf-green", hex: "#0A7A50", use: "العلامة، الزر، وفلوس ترجع لك", dark: true },
  { name: "الدافي", token: "--sf-warm", hex: "#BF4310", use: "فلوس ضاعت عليك، ولا شي ثاني", dark: true },
  { name: "الحبر", token: "--sf-ink", hex: "#0E1613", use: "الكلام والأسعار", dark: true },
  { name: "الحبر الهادي", token: "--sf-ink-2", hex: "#55615B", use: "السطر اللي تحت الاسم", dark: true },
  { name: "الصفحة", token: "--sf-bg", hex: "#F4F6F5", use: "الخلفية", line: true },
  { name: "السطح", token: "--sf-surface", hex: "#FFFFFF", use: "البطاقة فوق الخلفية", line: true },
  { name: "الهادي", token: "--sf-soft", hex: "#EDF1EF", use: "شريحة، مسار، هيكل تحميل", line: true },
  { name: "الأخضر الهادي", token: "--sf-green-soft", hex: "#E4F3EB", use: "الشي المختار", line: true },
];
const SIZES = [
  { px: 13, name: "صغير", sample: "حسب شروط البنك" },
  { px: 15, name: "عادي", sample: "مكافآت ورسوم تضيع عليك" },
  { px: 17, name: "قوي", sample: "بدّل بطاقتك" },
  { px: 24, name: "عنوان", sample: "خطتك، بالترتيب" },
];
const TABS = [
  { name: "حصادي", Icon: Wheat, on: true },
  { name: "محفظتي", Icon: Wallet, on: false },
  { name: "تصفّح", Icon: Compass, on: false },
];

export default function StylePage() {
  const [chip, setChip] = useState("30");
  const [sheet, setSheet] = useState(false);
  const [range, setRange] = useState(8000);
  const fill = { "--sf-fill": `${((range - 1000) / 29000) * 100}%` } as CSSProperties;
  return (
    <div className="k k-page k-page--wide sf-style" data-testid="style-page">
      <KPageHeader title="صافي" line="نظام الشكل الجديد في صفحة وحدة. كل رقم واسم هنا مثال." />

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
        <p className="sf-style-note">لون تأكيد واحد في الشاشة. الذهبي لنقاط ريال+ فقط، وما له مكان غيرها.</p>
      </section>

      <section className="sf-style-block" aria-labelledby="st-figure">
        <h2 id="st-figure" className="k-section-title">
          الرقم هو البطل
        </h2>
        <div className="sf-style-cards">
          <div className="sf-card">
            <p className="sf-fig-label">يرجع لك بالسنة</p>
            <p className="sf-fig is-back">
              <b>3,168</b> <span>ريال</span>
            </p>
          </div>
          <div className="sf-card">
            <p className="sf-fig-label">ضاع عليك هالسنة</p>
            <p className="sf-fig is-lost">
              <b>294</b> <span>ريال</span>
            </p>
          </div>
          <div className="sf-card">
            <p className="sf-fig-label">فواتيرك تكلّفك بالسنة</p>
            <p className="sf-fig">
              <b>2,700</b> <span>ريال</span>
            </p>
          </div>
        </div>
        <p className="sf-style-note">الرقم 56 على الجوال و64 على الكمبيوتر. أخضر لما الفلوس ترجع، دافي لما تضيع، وحبر عادي للتكلفة.</p>
      </section>

      <section className="sf-style-block" aria-labelledby="st-riyal">
        <h2 id="st-riyal" className="k-section-title">
          كلمة «ريال» أو الرمز؟
        </h2>
        <div className="sf-style-cards">
          <div className="sf-card">
            <p className="sf-fig-label">
              الخيار 1 <KLabel>المستخدم الحين</KLabel>
            </p>
            <p className="sf-fig is-back">
              <b>3,168</b> <span>ريال</span>
            </p>
          </div>
          <div className="sf-card">
            <p className="sf-fig-label">الخيار 2: الرمز الرسمي</p>
            <p className="sf-style-note">ملف الرمز من البنك المركزي السعودي ما هو عندنا، والخط ما يحتويه. ما نرسمه من عندنا. ينضاف بعد تحميل الملف الرسمي ومراجعة دليل استخدامه.</p>
          </div>
        </div>
      </section>

      <section className="sf-style-block" aria-labelledby="st-type">
        <h2 id="st-type" className="k-section-title">
          الخط
        </h2>
        <div className="sf-card sf-type">
          <p className="sf-type-name">IBM Plex Sans Arabic</p>
          <ul>
            {SIZES.map((s) => (
              <li key={s.px}>
                <span>
                  {s.name} {s.px}
                </span>
                <b style={{ fontSize: s.px, fontWeight: s.px >= 17 ? 700 : 400 }}>{s.sample}</b>
              </li>
            ))}
          </ul>
          <p className="sf-type-digits" dir="ltr">
            0123456789
          </p>
          <p className="sf-style-note">خط واحد، وزنين (عادي وعريض)، أربع أحجام والرقم الكبير. على الكمبيوتر عنوان الشاشة 32 وعنوان القسم 24، والباقي نفسه. الأرقام كلها بعرض واحد، فما تتحرك لما الرقم يعدّ.</p>
        </div>
      </section>

      <section className="sf-style-block" aria-labelledby="st-btn">
        <h2 id="st-btn" className="k-section-title">
          الأزرار
        </h2>
        <div className="sf-card sf-style-stack">
          <KButton block onClick={() => undefined}>
            احسب حصادي
          </KButton>
          <KButton block variant="secondary" onClick={() => undefined}>
            أضف أو شيل بطاقة
          </KButton>
          <KButton block disabled onClick={() => undefined}>
            زر متوقف
          </KButton>
          <KButton variant="link" onClick={() => undefined}>
            كيف حسبناها؟
          </KButton>
        </div>
        <p className="sf-style-note">زر رئيسي واحد في الشاشة، بعرضها وارتفاعه 52. يرد على الضغطة فوراً.</p>
      </section>

      <section className="sf-style-block" aria-labelledby="st-chip">
        <h2 id="st-chip" className="k-section-title">
          الشرائح
        </h2>
        <div className="sf-card">
          <div className="sf-style-chips" role="group" aria-label="مثال على الشرائح">
            {["10", "30", "55", "95"].map((g) => (
              <KChip key={g} chosen={chip === g} onClick={() => setChip(g)}>
                {g} جيجا
              </KChip>
            ))}
          </div>
        </div>
      </section>

      <section className="sf-style-block" aria-labelledby="st-row">
        <h2 id="st-row" className="k-section-title">
          الصف <KLabel>مثال</KLabel>
        </h2>
        <ul className="sf-rows">
          <li className="sf-row">
            <span className="sf-row-pic">
              <Store aria-hidden />
            </span>
            <span className="sf-row-words">
              <b>اسم المتجر</b>
              <span>على بطاقتك · لين 31 ديسمبر</span>
            </span>
            <span className="sf-row-amount is-back">
              <b>20%</b>
              <span>خصم</span>
            </span>
          </li>
          <li className="sf-row">
            <span className="sf-row-pic">
              <BookOpen aria-hidden />
            </span>
            <span className="sf-row-words">
              <b>فاتورة الجوال</b>
              <span>باقة أرخص عند مشغّل ثاني</span>
            </span>
            <span className="sf-row-amount is-back">
              <b>111</b>
              <span>ريال بالشهر</span>
            </span>
          </li>
          <li className="sf-row">
            <span className="sf-row-pic is-n">1</span>
            <span className="sf-row-words">
              <b>بدّل بطاقتك</b>
              <span>مكافآت ورسوم تضيع عليك</span>
            </span>
            <span className="sf-row-amount is-lost">
              <b>294</b>
              <span>ريال</span>
            </span>
          </li>
        </ul>
        <p className="sf-style-note">صف واحد لكل شي: صورة دائرية، اسم وسطر تحته، والمبلغ في الطرف. مثل صف العمليات في تطبيق البنك.</p>
      </section>

      <section className="sf-style-block" aria-labelledby="st-range">
        <h2 id="st-range" className="k-section-title">
          شريط السحب
        </h2>
        <div className="sf-ask sf-style-ask">
          <label htmlFor="st-range-in">
            <span>كم تصرف بالبطاقة بالشهر تقريباً؟</span>
            <b>{range.toLocaleString("en-US")} ريال</b>
          </label>
          <input id="st-range-in" type="range" min={1000} max={30000} step={500} value={range} style={fill} onChange={(e) => setRange(Number(e.currentTarget.value))} />
        </div>
      </section>

      <section className="sf-style-block" aria-labelledby="st-sheet">
        <h2 id="st-sheet" className="k-section-title">
          اللوحة السفلية وهيكل التحميل
        </h2>
        <div className="sf-card sf-style-stack">
          <KButton block variant="secondary" onClick={() => setSheet(true)} testId="button-style-sheet">
            افتح اللوحة
          </KButton>
          <div className="sf-skel-demo" aria-hidden>
            <span className="sf-skel" style={{ width: "44%", height: 14 }} />
            <span className="sf-skel" style={{ width: "62%", height: 44 }} />
            <span className="sf-skel" style={{ width: "88%", height: 14 }} />
          </div>
        </div>
        <p className="sf-style-note">الشرح يطلع من تحت. وقت التحميل يظهر هيكل بدل الدوّارة.</p>
      </section>

      <section className="sf-style-block" aria-labelledby="st-tabs">
        <h2 id="st-tabs" className="k-section-title">
          شريط التبويبات
        </h2>
        <div className="sf-card sf-style-tabs" aria-hidden>
          {TABS.map(({ name, Icon, on }) => (
            <span key={name} className={on ? "is-on" : undefined}>
              <Icon />
              {name}
            </span>
          ))}
        </div>
      </section>

      <section className="sf-style-block" aria-labelledby="st-space">
        <h2 id="st-space" className="k-section-title">
          المسافات والزوايا
        </h2>
        <div className="sf-card sf-style-space">
          <ul className="sf-space" dir="ltr">
            {[4, 8, 12, 16, 24, 32].map((n) => (
              <li key={n}>
                <i style={{ width: n, height: n }} />
                <span>{n}</span>
              </li>
            ))}
          </ul>
          <ul className="sf-radii" dir="ltr">
            {[14, 16, 20, 24].map((n) => (
              <li key={n}>
                <i style={{ borderRadius: n }} />
                <span>{n}</span>
              </li>
            ))}
          </ul>
          <p className="sf-style-note">زر 14، مربع 16، بطاقة 20، وبطاقة الكمبيوتر الكبيرة 24. مستوى واحد: بطاقة فوق خلفية.</p>
        </div>
      </section>

      <KSheet open={sheet} onOpenChange={setSheet} title="كيف حسبناها؟" line="مثال على لوحة الشرح.">
        <p className="k-text">اللوحة تطلع من تحت في 200 ملّي ثانية، وتنسكر بالسحب أو بزر الإغلاق.</p>
      </KSheet>
    </div>
  );
}
