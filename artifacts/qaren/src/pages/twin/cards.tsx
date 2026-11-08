import { useMemo, useState } from "react";
import { Link, useSearch } from "wouter";
import { Check, Search, X } from "lucide-react";
import { CardSort, getListCardsQueryKey, useListCards, type CreditCard, type ListCardsParams } from "@workspace/api-client-react";
import { cardApplyTarget, trackCardApplyClick } from "@/lib/apply-link";
import { usePageMeta } from "@/lib/page-meta";
import { TwinShell } from "./twin-shell";
import { cardFacts, feeLine } from "@/lib/card-facts";
import { CardRender } from "@/components/rp/primitives";

const PARAMS: ListCardsParams = { sort: CardSort.best, limit: 250 };
const CHIPS: { key: string; label: string; test: (c: CreditCard) => boolean }[] = [
  { key: "all", label: "الكل", test: () => true },
  { key: "cashback", label: "كاش باك", test: (c) => !!c.cashbackRate },
  { key: "travel", label: "سفر وأميال", test: (c) => !!c.milesProgram || c.loungeAccess },
  { key: "nofee", label: "بدون رسوم", test: (c) => c.annualFee === 0 },
  { key: "islamic", label: "متوافقة مع الشريعة", test: (c) => c.isIslamic },
];
const MAX_COMPARE = 4;

function TwinCard({ card, picked, onPick, full }: { card: CreditCard; picked: boolean; onPick: () => void; full: boolean }) {
  const apply = cardApplyTarget(card);
  const facts = cardFacts(card, full ? 6 : 3);
  return (
    <article className={`tw-cc${picked ? " is-picked" : ""}`} data-testid={`twin-card-${card.slug}`}>
      <div className="tw-cc-img">
        <CardRender color={card.cardArtColor} bankName={card.bank.nameAr} bank={card.bank} cardName={card.nameAr} imageUrl={card.imageUrl} network={card.network} tier={card.tier} size="sm" />
      </div>
      <h3>{card.nameAr}</h3>
      <p className="tw-cc-fee">{card.bank.shortNameAr || card.bank.nameAr} · {feeLine(card)}</p>
      <ul className="tw-cc-facts">
        {facts.map((f) => <li key={f}><Check size={16} strokeWidth={3} />{f}</li>)}
      </ul>
      <div className="tw-cc-actions">
        <button type="button" className={`tw-pick${picked ? " is-on" : ""}`} onClick={onPick} aria-pressed={picked}>{picked ? "✓ في المقارنة" : "أضف للمقارنة"}</button>
        <Link href={`/cards/${card.slug}`} className="tw-btn tw-btn--soft">تفاصيل البطاقة</Link>
        {apply ? (
          <a href={apply.href} target="_blank" rel="noopener noreferrer" className="tw-btn tw-btn--dark" onClick={() => trackCardApplyClick(card, "cards_list", "apply", apply.destination)}>قدّم الآن</a>
        ) : (
          <span className="tw-btn tw-btn--dark is-disabled">قدّم من البنك</span>
        )}
      </div>
    </article>
  );
}

export default function TwinCards() {
  usePageMeta({ title: "قارن البطاقات الائتمانية — ريال+", description: "كل البطاقات الائتمانية في السعودية جنب بعض: الرسوم، الكاش باك، الأميال.", noindex: true });
  const search = new URLSearchParams(useSearch());
  const [q, setQ] = useState(search.get("q") ?? "");
  const [chip, setChip] = useState("all");
  const [picked, setPicked] = useState<number[]>([]);
  const [comparing, setComparing] = useState(false);
  const { data: cards, isLoading } = useListCards(PARAMS, { query: { queryKey: getListCardsQueryKey(PARAMS), staleTime: 300_000 } });

  const list = useMemo(() => {
    const all = cards ?? [];
    if (comparing) return all.filter((c) => picked.includes(c.id));
    const test = CHIPS.find((c) => c.key === chip)?.test ?? (() => true);
    const needle = q.trim();
    return all.filter((c) => test(c) && (!needle || `${c.nameAr} ${c.nameEn ?? ""} ${c.bank.nameAr} ${c.bank.shortNameAr ?? ""}`.toLowerCase().includes(needle.toLowerCase())));
  }, [cards, chip, q, comparing, picked]);

  const toggle = (id: number) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length >= MAX_COMPARE ? p : [...p, id]));

  return (
    <TwinShell>
      <section className="tw-page-head">
        <div className="tw-wrap">
          <h1>{comparing ? "مقارنة البطاقات" : "قارن البطاقات"}</h1>
          <nav className="tw-crumb" aria-label="مسار الصفحة"><Link href="/v2">الرئيسية</Link> › <span>البطاقات الائتمانية</span>{comparing && <> › <span>المقارنة</span></>}</nav>
          {!comparing && (
            <div className="tw-filters">
              <label className="tw-search-field tw-search-field--sm"><Search size={18} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث باسم البطاقة أو البنك" aria-label="ابحث" /></label>
              <div className="tw-chips">{CHIPS.map((c) => <button key={c.key} type="button" className={chip === c.key ? "is-on" : ""} onClick={() => setChip(c.key)}>{c.label}</button>)}</div>
            </div>
          )}
          <p className="tw-count">{comparing ? `${list.length} بطاقات جنب بعض — كل الأرقام من موقع البنك` : isLoading ? "نجهّز البطاقات…" : `${list.length} بطاقة · اختر حتى ${MAX_COMPARE} للمقارنة`}</p>
        </div>
      </section>
      <section className="tw-wrap">
        <div className={`tw-grid${comparing ? " is-compare" : ""}`}>
          {list.map((c) => <TwinCard key={c.id} card={c} picked={picked.includes(c.id)} onPick={() => toggle(c.id)} full={comparing} />)}
        </div>
      </section>
      {picked.length > 0 && (
        <div className="tw-compare-bar" role="region" aria-label="المقارنة">
          <span>{picked.length} من {MAX_COMPARE} بطاقات</span>
          {comparing ? (
            <button type="button" className="tw-btn tw-btn--ghost-light" onClick={() => setComparing(false)}>رجوع للقائمة</button>
          ) : (
            <button type="button" className="tw-btn tw-btn--solid" disabled={picked.length < 2} onClick={() => { setComparing(true); window.scrollTo(0, 0); }}>قارن الآن</button>
          )}
          <button type="button" className="tw-icon-btn tw-icon-btn--light" aria-label="امسح" onClick={() => { setPicked([]); setComparing(false); }}><X size={20} /></button>
        </div>
      )}
    </TwinShell>
  );
}
