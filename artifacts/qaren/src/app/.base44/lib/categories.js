import {
  Car,
  Clapperboard,
  HelpCircle,
  Plane,
  ReceiptText,
  Shapes,
  ShoppingBag,
  ShoppingBasket,
  UtensilsCrossed,
  Wallet,
} from "lucide-react";

/** Spending categories shared by budgets, transactions and the card advisor. */
export const CATEGORIES = [
  { key: "groceries", label: "بقالة", Icon: ShoppingBasket, ink: "#0F7B4E", tint: "#E9F7EF" },
  { key: "dining", label: "مطاعم", Icon: UtensilsCrossed, ink: "#B4470F", tint: "#FDEFE7" },
  { key: "transport", label: "مواصلات", Icon: Car, ink: "#1F5FBF", tint: "#EAF1FD" },
  { key: "entertainment", label: "ترفيه", Icon: Clapperboard, ink: "#7A3BC0", tint: "#F3ECFD" },
  { key: "bills", label: "فواتير", Icon: ReceiptText, ink: "#8A6100", tint: "#FBF3E2" },
  { key: "shopping", label: "تسوق", Icon: ShoppingBag, ink: "#B0335C", tint: "#FCEDF2" },
  { key: "travel", label: "سفر", Icon: Plane, ink: "#0B7A82", tint: "#E6F6F7" },
  { key: "other", label: "أخرى", Icon: Shapes, ink: "#4C5A55", tint: "#EEF1F0" },
];

const FALLBACK = { key: "other", label: "أخرى", Icon: Shapes, ink: "#4C5A55", tint: "#EEF1F0" };

export const CATEGORY_MAP = CATEGORIES.reduce((acc, c) => ({ ...acc, [c.key]: c }), {
  income: { key: "income", label: "دخل", Icon: Wallet, ink: "#0F7B4E", tint: "#E9F7EF" },
  uncategorized: { key: "uncategorized", label: "غير مصنّف", Icon: HelpCircle, ink: "#6B7570", tint: "#F0F1F0" },
});

export function categoryMeta(key) {
  return CATEGORY_MAP[key] || FALLBACK;
}

/** Ordered list used by budget editors and filters. */
export const BUDGETABLE = CATEGORIES;

export const CARD_RATE_KEYS = CATEGORIES.map((c) => c.key);