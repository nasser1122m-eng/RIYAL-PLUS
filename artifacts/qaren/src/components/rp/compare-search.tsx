import { useMemo, useState } from "react";
import { Plus, Search } from "lucide-react";
import type { CreditCard } from "@workspace/api-client-react";
import { foldName } from "@/lib/my-wallet";
import "./compare-search.css";

/**
 * «أضف بطاقة» on the compare page itself (15 Nov 2026): type a card or bank name, pick it, and it joins the table.
 * Up to four cards; the cards already in the table are not offered.
 */
export function CompareSearch({ cards, taken, onPick, label = "أضف بطاقة للمقارنة" }: { cards: CreditCard[]; taken: number[]; onPick: (id: number) => void; label?: string }) {
  const [text, setText] = useState("");
  const q = foldName(text);
  const matches = useMemo(() => {
    if (!q) return [];
    return cards
      .filter((c) => !taken.includes(c.id) && (foldName(c.nameAr).includes(q) || foldName(c.bank.nameAr).includes(q) || foldName(c.bank.shortNameAr ?? "").includes(q)))
      .slice(0, 6);
  }, [cards, q, taken]);
  return (
    <div className="cs-box">
      <label className="cs-field">
        <span className="cs-label">{label}</span>
        <span className="cs-input">
          <Search size={18} aria-hidden />
          <input
            type="search"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="اسم البطاقة أو البنك"
            aria-label={label}
            autoComplete="off"
            data-testid="input-compare-search"
          />
        </span>
      </label>
      {q ? (
        matches.length > 0 ? (
          <ul className="cs-list" data-testid="list-compare-search">
            {matches.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => {
                    onPick(c.id);
                    setText("");
                  }}
                  data-testid={`button-compare-pick-${c.id}`}
                >
                  <span>
                    <b>{c.nameAr}</b>
                    <span>{c.bank.shortNameAr || c.bank.nameAr}</span>
                  </span>
                  <Plus size={18} aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="cs-none">ما لقينا بطاقة بهذا الاسم.</p>
        )
      ) : null}
    </div>
  );
}
