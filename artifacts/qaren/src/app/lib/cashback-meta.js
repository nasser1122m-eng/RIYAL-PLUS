import { Car, Home, Plane, TrendingUp, Coffee, Fuel, Pill, ShoppingBag, ShoppingBasket, UtensilsCrossed } from "lucide-react";

export const POTS = [
  { key: "travel", label: "سفر", target: 15000, Icon: Plane },
  { key: "home", label: "منزل", target: 60000, Icon: Home },
  { key: "car", label: "سيارة", target: 45000, Icon: Car },
  { key: "invest", label: "استثمار", target: 30000, Icon: TrendingUp },
];

export const POT_LABEL = Object.fromEntries(POTS.map((pot) => [pot.key, pot.label]));

export const CATEGORIES = [
  { key: "food", label: "مطاعم", Icon: UtensilsCrossed },
  { key: "coffee", label: "مقاهي", Icon: Coffee },
  { key: "groceries", label: "بقالة", Icon: ShoppingBasket },
  { key: "pharmacy", label: "صيدليات", Icon: Pill },
  { key: "fuel", label: "وقود", Icon: Fuel },
  { key: "retail", label: "تسوّق", Icon: ShoppingBag },
];

export const CATEGORY_LABEL = Object.fromEntries(CATEGORIES.map((entry) => [entry.key, entry.label]));

export const CATEGORY_COLOR = {
  food: "#6B3FA0",
  coffee: "#B4740A",
  groceries: "#0F7B4E",
  pharmacy: "#B32348",
  fuel: "#3B2FE0",
  retail: "#6E6580",
};