import { Fuel, Globe, Plane, Shirt, ShoppingBag, ShoppingCart, Utensils, Wallet, type LucideIcon } from "lucide-react";

/**
 * One Lucide icon per spend category, the same on every loop-1 screen (Design addendum §3, 18 Nov 2026): the third
 * question's chips, the card labels, the chips under «ادفع فيها على» and the store page's kind line.
 */
export const CATEGORY_ICON: Record<string, LucideIcon> = {
  groceries: ShoppingCart,
  fuel: Fuel,
  dining: Utensils,
  online: ShoppingBag,
  shopping: Shirt,
  travel: Plane,
  international: Globe,
  other: Wallet,
};

/** The icon for a category, or none when the category isn't one of the wallet's eight. */
export const categoryIcon = (category: string | null | undefined): LucideIcon | undefined => (category ? CATEGORY_ICON[category] : undefined);
