import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "wouter";
import { ChevronLeft, Search } from "lucide-react";
import type { CreditCard } from "@workspace/api-client-react";

import { categoryIcon } from "@/components/rp/category-icon";
import { storesUrl, type StoreTileData } from "@/components/rp/store-tile";
import { trackEvent } from "@/lib/analytics";
import { WALLET_CATS, type HeldLine } from "@/lib/my-wallet";
import { shortCardName } from "@/lib/offer-words";
import { PLACE_MIN, placeCategory, storeMatches } from "@/lib/pay-here";
import { storeFace } from "@/lib/store-order";

const rateAr = (pct: number): string => `${Number.isInteger(pct) ? pct : pct.toFixed(1)}%`;

/**
 * A store's one line, in the words of «المتاجر» (lib/store-order.ts): the number, and which of his cards gets it. At
 * the till the card's name is the answer, so it is always there; a number that leans on a bank's offer says so.
 */
function storeLine(s: StoreTileData): string {
  const face = s.mine?.per100 != null && s.mine.per100 > 0 ? storeFace(s, true) : null;
  if (!face) return "شوف أي بطاقة وأي عرض";
  return `${face.lead} ${face.figure} ${face.card}${s.mine?.offer ? "، مع عرض حسب شروط البنك" : ""}`;
}

/**
 * «وين بتدفع؟» (26 Nov 2026): the box above «وين تستخدم كل بطاقة؟». At the till he types the place and reads the
 * card. A kind of spending («بنده» is groceries) answers from the engine's own guide for his wallet; an online store
 * we hold answers with his best card there and opens its page. Nothing is worked out in the browser.
 *
 * The stores are asked for once, when he first touches the box; if they do not come the kinds still answer.
 */
export function PayHere({ guide, byId }: { guide: HeldLine[]; byId: Map<number, CreditCard> }) {
  const [query, setQuery] = useState("");
  const [stores, setStores] = useState<StoreTileData[] | null>(null);
  const asked = useRef(false);
  const told = useRef("");

  const askStores = () => {
    if (asked.current) return;
    asked.current = true;
    fetch(storesUrl())
      .then((r) => (r.ok ? (r.json() as Promise<{ stores?: StoreTileData[] }>) : Promise.reject(new Error(String(r.status)))))
      .then((d) => setStores(Array.isArray(d.stores) ? d.stores : []))
      .catch(() => setStores([]));
  };

  const typed = query.replace(/\s+/g, "").length >= PLACE_MIN;
  const cat = useMemo(() => (typed ? placeCategory(query) : null), [query, typed]);
  const line = cat ? (guide.find((g) => g.category === cat) ?? null) : null;
  const card = line ? (byId.get(line.cardId) ?? null) : null;
  const catLabel = cat ? (line?.categoryAr ?? WALLET_CATS.find((c) => c.key === cat)?.label ?? "") : "";
  const hits = useMemo(() => (typed && stores ? stores.filter((s) => storeMatches(query, s.nameAr, s.slug)).slice(0, 3) : []), [query, stores, typed]);
  const Icon = cat ? categoryIcon(cat) : null;
  const found = card != null || hits.length > 0;
  const waiting = typed && stores === null && !cat;

  // One event per settled answer, half a second after he stops typing: what kind of answer he got, never what he typed.
  useEffect(() => {
    if (!typed || waiting) return;
    const kind = card ? "kind" : hits.length > 0 ? "store" : "none";
    const key = `${kind}:${cat ?? ""}:${hits[0]?.slug ?? ""}`;
    const t = window.setTimeout(() => {
      if (told.current === key) return;
      told.current = key;
      trackEvent("pay_here", { answer: kind, ...(cat ? { category: cat } : {}) });
    }, 500);
    return () => window.clearTimeout(t);
  }, [typed, waiting, card, cat, hits]);

  return (
    <div className="ph" data-testid="pay-here">
      <label className="mw-search ph-search">
        <Search size={18} aria-hidden />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onFocus={askStores}
          placeholder="وين بتدفع؟ بنده، نون، مطعم…"
          aria-label="وين بتدفع؟ اكتب اسم المكان"
          enterKeyHint="search"
          autoComplete="off"
          data-testid="input-pay-here"
        />
      </label>
      {typed ? (
        <div className="ph-out" aria-live="polite">
          {/* A store we hold is the closer answer, so it comes first; the kind of spending follows. */}
          {hits.map((s) => (
            <Link key={s.slug} href={`/shops/${s.slug}`} className="ph-store" data-testid={`pay-here-store-${s.slug}`}>
              {s.imageUrl ? <img src={s.imageUrl} alt="" loading="lazy" /> : <span className="ph-store-none" aria-hidden />}
              <span className="ws-guide-words">
                <b>{s.nameAr}</b>
                <span>{storeLine(s)}</span>
              </span>
              <ChevronLeft size={18} aria-hidden />
            </Link>
          ))}
          {card && line ? (
            <div className="ph-answer" data-testid="pay-here-answer">
              <span className="ws-guide-icon">{Icon ? <Icon aria-hidden /> : null}</span>
              <span className="ws-guide-words">
                <b>ادفع بـ{shortCardName(card.nameAr, card.bank.slug)}</b>
                <span>{catLabel}، حسب تصنيف البنك للمكان</span>
              </span>
              {line.ratePct != null ? <span className="ws-guide-rate">{rateAr(line.ratePct)}</span> : null}
            </div>
          ) : null}
          {waiting ? <p className="k-text-2">لحظة، نجيب المتاجر.</p> : null}
          {!found && !waiting ? (
            <p className="k-text-2" data-testid="pay-here-none">
              {cat ? `ما عندك بطاقة مرتّبة على ${catLabel}. شوف القائمة تحت.` : "ما لقينا هالمكان. اختر نوع الصرف من القائمة تحت."}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
