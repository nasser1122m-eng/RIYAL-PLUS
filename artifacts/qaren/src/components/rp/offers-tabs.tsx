import { Link } from "wouter";
import { CreditCard, ReceiptText } from "lucide-react";

/** The two halves of the offers page: what the bank gives on your card, and what the shop gives on your bill. */
export function OffersTabs({ current }: { current: "cards" | "cashback" }) {
  return (
    <nav className="of-tabs" aria-label="أقسام العروض">
      <Link href="/offers" className="of-tab" aria-current={current === "cards" ? "page" : undefined} data-testid="tab-offers-cards">
        <CreditCard size={20} aria-hidden />
        <span><b>عروض بطاقاتك</b><small>خصومات البنوك عند المتاجر</small></span>
      </Link>
      <Link href="/offers/cashback" className="of-tab" aria-current={current === "cashback" ? "page" : undefined} data-testid="tab-offers-cashback">
        <ReceiptText size={20} aria-hidden />
        <span><b>كاش باك فاتورتك <i>جديد</i></b><small>صوّر الفاتورة ورجّع فلوسك</small></span>
      </Link>
    </nav>
  );
}
