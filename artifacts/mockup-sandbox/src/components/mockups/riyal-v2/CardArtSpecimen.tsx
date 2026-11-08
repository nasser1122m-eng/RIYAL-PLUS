import "./_group.css";
import { CardArt } from "./_shared/CardArt";
import { CARDS } from "./_shared/data";

/** Specimen sheet for the card-art fallback at its three sizes, beside a saved photo. */
const pick = (s: string) => CARDS.find((c) => c.slug === s)!;
const SAMPLES = ["snb-cashback-platinum", "alrajhi-travel-signature", "albilad-free-classic", "anb-travel-signature"].map(pick);
const PHOTO = pick("sab-cashback-platinum");

export function CardArtSpecimen() {
  return (
    <div className="rp-v2" dir="rtl" lang="ar" style={{ padding: 32, background: "var(--rp-canvas)", minHeight: "100vh" }}>
      <h1 style={{ margin: 0, fontSize: 28, fontWeight: 700 }}>شكل البطاقة عند غياب صورتها</h1>
      <p style={{ margin: "8px 0 24px", fontSize: 16, color: "var(--rp-ink-700)", maxWidth: 760 }}>
        وجه محايد بلون داكن من عندنا مع لمسة من لون البنك المحفوظ، واسم البنك (أو شعاره عند رفعه من لوحة الإدارة)، واسم البطاقة والشبكة. لا يقلّد تصميم البطاقة الحقيقي، ويُعلَن لقارئ الشاشة أنه تصميم توضيحي.
      </p>
      <section style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 32 }}>
        <div>
          <h2 style={{ fontSize: 16, fontWeight: 700, margin: "0 0 12px" }}>كبير (lg) — صفحة البطاقة والإجابة</h2>
          <div style={{ width: 340 }}><CardArt card={SAMPLES[0]} size="lg" /></div>
        </div>
        <div>
          <h2 style={{ fontSize: 16, fontWeight: 700, margin: "0 0 12px" }}>صورة محفوظة تظهر كما هي</h2>
          <div style={{ width: 340 }}><CardArt card={PHOTO} size="lg" /></div>
        </div>
      </section>
      <h2 style={{ fontSize: 16, fontWeight: 700, margin: "32px 0 12px" }}>متوسط (md) — صفوف القوائم</h2>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 24 }}>
        {SAMPLES.map((c) => <div key={c.id} style={{ width: 200 }}><CardArt card={c} size="md" /></div>)}
      </div>
      <h2 style={{ fontSize: 16, fontWeight: 700, margin: "32px 0 12px" }}>صغير (sm) — الجوال وجدول المقارنة</h2>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 16 }}>
        {CARDS.filter((c) => !c.imageUrl).slice(0, 8).map((c) => <div key={c.id} style={{ width: 104 }}><CardArt card={c} size="sm" /></div>)}
      </div>
    </div>
  );
}

export default CardArtSpecimen;
