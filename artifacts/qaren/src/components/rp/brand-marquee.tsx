import { useState, type CSSProperties } from "react";
import { Pause, Play } from "lucide-react";
import { FINANCIAL_BRANDS, brandFileUrl, type FinancialBrand } from "@/lib/financial-brands";
import "./brand-marquee.css";

/**
 * A continuous logo strip of institutions whose products we compare.
 * Two identical lists sit side by side and the track slides by exactly one
 * list width, so the loop has no seam. CSS only; pauses on hover, has
 * a visible pause button, and stops entirely under prefers-reduced-motion.
 */
export function BrandMarquee({
  brands = FINANCIAL_BRANDS,
  title = "البنوك والمنصات التي نقارن منتجاتها",
  note = "شعارات للتعريف بالجهات التي تظهر منتجاتها في ريال بلس، ولا تعني شراكة تجارية معها.",
  quiet = false,
}: {
  brands?: readonly FinancialBrand[];
  title?: string;
  note?: string;
  /** Logos only — no heading, note or pause button (the home page); the section keeps its accessible name. */
  quiet?: boolean;
}) {
  const [paused, setPaused] = useState(false);
  if (!brands.length) return null;
  // Constant speed whatever the number of logos (about 3.2s per logo).
  const style = { "--rp-marquee-duration": `${brands.length * 3.2}s` } as CSSProperties;

  return (
    <section className={`rp-brands${quiet ? " rp-brands--quiet" : ""}`} aria-labelledby={quiet ? undefined : "rp-brands-title"} aria-label={quiet ? title : undefined} data-testid="section-brand-marquee">
      {!quiet && <div className="rp-brands-head">
        <div>
          <h2 id="rp-brands-title" className="rp-brands-title">{title}</h2>
          <p className="rp-brands-note">{note}</p>
        </div>
        <button
          type="button"
          className="rp-brands-toggle"
          aria-pressed={paused}
          onClick={() => setPaused((p) => !p)}
          data-testid="button-brand-marquee-pause"
        >
          {paused ? <Play size={16} aria-hidden /> : <Pause size={16} aria-hidden />}
          <span>{paused ? "تشغيل الحركة" : "إيقاف الحركة"}</span>
        </button>
      </div>}
      <div className="rp-marquee" data-paused={paused ? "true" : "false"} style={style}>
        <div className="rp-marquee-track" data-testid="brand-marquee-track">
          <BrandList brands={brands} />
          <BrandList brands={brands} duplicate />
        </div>
      </div>
    </section>
  );
}

function BrandList({ brands, duplicate = false }: { brands: readonly FinancialBrand[]; duplicate?: boolean }) {
  return (
    <ul className="rp-marquee-list" aria-hidden={duplicate || undefined} aria-label={duplicate ? undefined : "البنوك والمنصات"}>
      {brands.map((brand) => (
        <li key={brand.key} className="rp-marquee-item" data-testid={duplicate ? undefined : `brand-logo-${brand.key}`}>
          <BrandLogo brand={brand} />
        </li>
      ))}
    </ul>
  );
}

function BrandLogo({ brand }: { brand: FinancialBrand }) {
  const [broken, setBroken] = useState(false);
  // A missing file falls back to the institution's name, never to an invented mark.
  if (broken) return <span className="rp-marquee-fallback">{brand.nameAr}</span>;
  return (
    <span className="rp-marquee-logo" data-square={brand.width / brand.height < 1.4 ? "true" : undefined}>
      <img
        src={brandFileUrl(brand.file)}
        alt={brand.showName ? "" : brand.nameAr}
        width={brand.width}
        height={brand.height}
        // Eager on purpose: lazy images clipped by the strip would load only as
        // they slide in, so logos would pop in mid-motion. Low priority keeps
        // them behind the page's own content.
        loading="eager"
        fetchPriority="low"
        decoding="async"
        draggable={false}
        onError={() => setBroken(true)}
      />
      {brand.showName && <span className="rp-marquee-name">{brand.nameAr}</span>}
    </span>
  );
}
