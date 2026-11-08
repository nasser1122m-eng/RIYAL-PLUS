import type { CardEligibility, CreditCard } from "@workspace/api-client-react";
import { ProductRow } from "./product-row";
import { CardLine, CardTable } from "./card-line";

/**
 * «أظهرها»: the cards «أتأهل لها» left out, in their own section after the
 * results. They are never mixed into a ranking or given a «الأفضل» label.
 */
export function HiddenCards({
  items,
  cardIds,
  onCompareToggle,
  table = false,
}: {
  items: { card: CreditCard; qualification?: CardEligibility | null }[];
  cardIds: number[];
  onCompareToggle: (id: number, checked: boolean) => void;
  /** The cards list shows them as compact table lines, like its results; other pages keep the large rows. */
  table?: boolean;
}) {
  if (!items.length) return null;
  return (
    <section className="mt-8 border-t border-[var(--rp-line)] pt-6" data-testid="hidden-cards" aria-labelledby="hidden-cards-title">
      <h2 id="hidden-cards-title" className="text-[18px] font-bold">بطاقات لا تنطبق شروطها عليك</h2>
      <p className="mt-1 text-[15px] leading-7 text-[var(--rp-ink-700)]">
        خارج الترتيب: أظهرناها كما طلبت مع سبب استبعادها. القرار النهائي للبنك.
      </p>
      {table ? (
      <div className="mt-4">
        <CardTable label="بطاقات لا تنطبق شروطها عليك">
          {items.map(({ card, qualification }) => (
            <CardLine
              key={card.id}
              card={card}
              qualification={qualification}
              isCompared={cardIds.includes(card.id)}
              onCompareToggle={onCompareToggle}
            />
          ))}
        </CardTable>
      </div>
      ) : (
      <div className="mt-4 space-y-4">
        {items.map(({ card, qualification }) => (
          <ProductRow
            key={card.id}
            card={card}
            variant="compact"
            headingLevel={3}
            qualification={qualification}
            isCompared={cardIds.includes(card.id)}
            onCompareToggle={onCompareToggle}
          />
        ))}
      </div>
      )}
    </section>
  );
}
