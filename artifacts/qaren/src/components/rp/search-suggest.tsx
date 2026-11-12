import { useEffect, useId, useRef, useState } from "react";
import { useLocation } from "wouter";
import { useSearch, type CreditCard } from "@workspace/api-client-react";
import { CardRender } from "./primitives";
import { ArrowLeft, Search } from "lucide-react";
import { usePoints } from "@/hooks/use-points";
import { formatNumber } from "@/lib/format";
import { CARDS_ONLY, isClosed } from "@/lib/features";
import "./value.css";

function SuggestArt({ image, card }: { image?: string | null; card?: CreditCard }) {
  const [failed, setFailed] = useState(false);
  return image && !failed ? <img src={image} alt="" onError={() => setFailed(true)} /> : card ? <span className="rp-search-no-art"><CardRender color={card.cardArtColor} bankName={card.bank.nameAr} bank={card.bank} cardName={card.nameAr} network={card.network} tier={card.tier} size="sm" /></span> : null;
}
export function SearchSuggest({ variant = "header", autoFocus = false, onNavigate }: { variant?: "header" | "page" | "sheet"; autoFocus?: boolean; onNavigate?: () => void }) {
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [, navigate] = useLocation();
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => { const t = setTimeout(() => setDebounced(q.trim()), 200); return () => clearTimeout(t); }, [q]);
  const query = useSearch({ q: debounced, limit: 4 }, { query: { queryKey: ["rp-search-suggest", debounced], enabled: debounced.length >= 2, staleTime: 60_000 } });
  const current = debounced === q.trim();
  const data = current ? query.data : undefined;
  const allHref = `/search?q=${encodeURIComponent(q.trim())}`;
  const points = usePoints();
  // Plain text inside the option (a link would nest one control in another).
  const pts = (n: number | undefined) => (n != null ? ` · +${formatNumber(n)} نقطة` : "");
  const options: { label: string; href: string; group: string; image?: string | null; sub?: string; card?: CreditCard }[] = [];
  if (data?.intent) options.push({ label: data.intent.labelAr, href: data.intent.href, group: "بحث ذكي" });
  data?.cards.slice(0, 4).forEach(c => options.push({ label: c.nameAr, sub: `${c.bank.nameAr}${pts(points?.card(c.id).points)}`, image: c.imageUrl, href: `/cards/${c.slug}`, group: "البطاقات", card: c }));
  data?.offers.slice(0, 4).forEach(o => options.push({ label: o.titleAr, image: o.company.logoUrl, sub: o.company.nameAr, href: `/offers/${o.id}`, group: "العروض" }));
  data?.companies.slice(0, 4).forEach(c => options.push({ label: c.nameAr, image: c.logoUrl, href: `/companies/${c.slug}`, group: "الشركات" }));
  data?.platforms.slice(0, 4).forEach(p => options.push({ label: p.nameAr, sub: pts(points?.platform(p.id).points).replace(/^ · /, "") || undefined, image: p.logoUrl, href: `/investments/${p.slug}`, group: "المنصات" }));
  // Nothing from a section that is switched off (lib/features.ts) is suggested.
  for (let i = options.length - 1; i >= 0; i--) if (isClosed(options[i].href)) options.splice(i, 1);
  if (q.trim().length >= 2) options.push({ label: `كل النتائج لـ "${q.trim()}"`, href: allHref, group: "كل النتائج" });
  function go(href: string) { setOpen(false); navigate(href); onNavigate?.(); }
  useEffect(() => {
    const close = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, []);
  useEffect(() => { if (active >= 0) document.getElementById(`${id}-${active}`)?.scrollIntoView({ block: "nearest" }); }, [active, id]);
  const expanded = open && q.trim().length >= 2;
  return <div className={`rp-search-suggest rp-search-suggest--${variant}`} ref={root} onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOpen(false); }}>
    <form role="search" onSubmit={e => { e.preventDefault(); if (q.trim()) go((expanded && options[active]?.href) || data?.intent?.href || allHref); }}>
      <Search size={20} aria-hidden />
      <input autoFocus={autoFocus} aria-label={CARDS_ONLY ? "ابحث عن بطاقة أو بنك" : "ابحث عن بطاقة أو عرض أو منصة"} placeholder={CARDS_ONLY ? "اسم البطاقة أو البنك" : "وش تبحث عنه؟"} role="combobox" aria-autocomplete="list" aria-expanded={expanded} aria-controls={`${id}-list`} aria-activedescendant={expanded && active >= 0 && options[active] ? `${id}-${active}` : undefined} value={q} onFocus={() => setOpen(true)} onChange={e => { setQ(e.target.value); setActive(-1); setOpen(true); }} onKeyDown={e => {
        if (e.key === "Escape") { setOpen(false); setActive(-1); }
        else if (["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key) && (expanded || e.key.startsWith("Arrow"))) {
          e.preventDefault(); setOpen(true);
          setActive(a => e.key === "Home" ? 0 : e.key === "End" ? options.length - 1 : e.key === "ArrowDown" ? Math.min(a + 1, options.length - 1) : Math.max(a - 1, 0));
        }
      }} />
      <button type="submit" aria-label="بحث"><ArrowLeft size={20} aria-hidden /></button>
    </form>
    {expanded && <div className="rp-search-dropdown">
      {(!current || query.isLoading) && <p className="rp-value-note" role="status">جارٍ البحث…</p>}
      {current && query.isError && <div className="rp-value-notice" role="alert">تعذر تحميل الاقتراحات. <button onClick={() => void query.refetch()}>إعادة المحاولة</button></div>}
      <div role="listbox" id={`${id}-list`} aria-label="اقتراحات البحث">
        {options.map((o, i) => <div key={`${o.group}-${o.href}`}>
          {options[i - 1]?.group !== o.group && <div className="rp-search-group" role="presentation">{o.group}</div>}
          <div id={`${id}-${i}`} role="option" aria-selected={i === active} className="rp-search-option" onPointerMove={() => setActive(i)} onMouseDown={e => e.preventDefault()} onClick={() => go(o.href)}>
            <SuggestArt image={o.image} card={o.card} />
            <span>{o.label}{o.sub && <small>{o.sub}</small>}</span><ArrowLeft size={16} aria-hidden />
          </div>
        </div>)}
      </div>
    </div>}
  </div>;
}
