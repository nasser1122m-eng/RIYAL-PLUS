import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useSearch } from "wouter";
import { ArrowLeft, Car, Check, HandCoins, Home as HomeIcon, ShieldCheck, type LucideIcon } from "lucide-react";
import { SoonRibbon } from "@/components/rp/soon";
import { trackEvent } from "@/lib/analytics";
import { usePageMeta } from "@/lib/page-meta";
import "@/components/rp/business-page.css";

/**
 * «ريال+ الأعمال» (Nov 2026): two big sections — التأمين (قريباً, does not open) and التمويل. التمويل asks the kind
 * (سيارات / عقاري), then the company name, then opens /loans for that kind with the company filled in as
 * «جهة العمل». No small grey text.
 */
type Kind = "auto" | "home";
const KINDS: { value: Kind; label: string; icon: LucideIcon }[] = [
  { value: "auto", label: "تمويل سيارات", icon: Car },
  { value: "home", label: "تمويل عقاري", icon: HomeIcon },
];

export default function BusinessPage() {
  usePageMeta({ title: "ريال+ الأعمال — التمويل والتأمين", description: "اختر نوع التمويل: سيارات أو عقاري، واكتب اسم شركتك، ونعرض لك عروض البنوك. التأمين قريباً." });
  const [, setLocation] = useLocation();
  const search = useSearch();
  const preset = useMemo(() => { const t = new URLSearchParams(search).get("type"); return t === "auto" || t === "home" ? t : null; }, [search]);
  const [kind, setKind] = useState<Kind | null>(preset);
  const [company, setCompany] = useState("");
  const nameRef = useRef<HTMLInputElement>(null);
  useEffect(() => { setKind(preset); }, [preset]);
  useEffect(() => { if (kind) nameRef.current?.focus({ preventScroll: false }); }, [kind]);

  const go = () => {
    if (!kind || !company.trim()) return;
    trackEvent("calculator_submitted", { calculator: "business_finance", type: kind });
    setLocation(`/loans?type=${kind}&employer=${encodeURIComponent(company.trim())}`);
  };

  return (
    <div className="rp-lists rp-business-page">
      <section className="bh" aria-labelledby="bh-title">
        <div className="rp-container bh-in">
          <nav className="bh-crumb" aria-label="مسار الصفحة"><Link href="/">الرئيسية</Link> › ريال+ الأعمال</nav>
          <h1 id="bh-title">ريال+ <b>الأعمال</b></h1>
          <p>اختر نوع التمويل واكتب اسم شركتك، ونعرض لك عروض البنوك.</p>
        </div>
      </section>

      <div className="rp-container rp-list-page">
        <div className="bz-big">
          <a href="#bz-finance" className="bz-tile is-on" data-testid="tile-business-finance">
            <span className="bz-ic" aria-hidden><HandCoins size={30} strokeWidth={2} /></span>
            <b>التمويل</b>
            <span>سيارات أو عقاري</span>
          </a>
          <div className="bz-tile is-soon" aria-disabled="true" data-testid="tile-business-insurance">
            <SoonRibbon corner />
            <span className="bz-ic" aria-hidden><ShieldCheck size={30} strokeWidth={2} /></span>
            <b>التأمين</b>
            <span>قريباً على ريال+</span>
          </div>
        </div>

        <section id="bz-finance" className="bz-step scroll-mt-24" aria-labelledby="bz-kind-h">
          <h2 id="bz-kind-h">وش نوع التمويل؟</h2>
          <div className="bz-kinds" role="radiogroup" aria-labelledby="bz-kind-h">
            {KINDS.map((k) => {
              const Icon = k.icon;
              const on = kind === k.value;
              return (
                <button key={k.value} type="button" role="radio" aria-checked={on} className={`bz-kind${on ? " is-on" : ""}`} onClick={() => setKind(k.value)} data-testid={`choice-business-${k.value}`}>
                  <span className="bz-kind-ic" aria-hidden><Icon size={26} strokeWidth={2} /></span>
                  <b>{k.label}</b>
                  {on && <Check size={20} className="bz-kind-ok" aria-hidden />}
                </button>
              );
            })}
          </div>

          {kind && (
            <form className="bz-name" onSubmit={(e) => { e.preventDefault(); go(); }}>
              <label htmlFor="bz-company">اسم الشركة</label>
              <input id="bz-company" ref={nameRef} value={company} onChange={(e) => setCompany(e.target.value)} placeholder="مثال: أرامكو السعودية" autoComplete="organization" data-testid="input-business-company" />
              <button type="submit" disabled={!company.trim()} data-testid="button-business-go">اعرض العروض <ArrowLeft size={18} aria-hidden /></button>
            </form>
          )}
        </section>
      </div>
    </div>
  );
}
