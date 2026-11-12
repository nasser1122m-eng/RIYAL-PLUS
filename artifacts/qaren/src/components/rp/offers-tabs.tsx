import { Link } from "wouter";
import { CreditCard, Store } from "lucide-react";

/** The two halves of the offers page, as one switch at the top of the hero. */
export function OffersTabs({ current }: { current: "cards" | "cashback" }) {
  return (
    <nav className="ov-seg" aria-label="أقسام العروض">
      <Link href="/offers" aria-current={current === "cards" ? "page" : undefined} data-testid="tab-offers-cards">
        <CreditCard size={19} aria-hidden />عروض البطاقات
      </Link>
      <Link href="/offers/cashback" aria-current={current === "cashback" ? "page" : undefined} data-testid="tab-offers-cashback">
        <Store size={19} aria-hidden />كاش باك المحلات
      </Link>
    </nav>
  );
}
