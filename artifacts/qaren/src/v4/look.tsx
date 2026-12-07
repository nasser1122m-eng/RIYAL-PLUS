import type { CSSProperties } from "react";
import { Fuel, Globe, Package, Plane, PlaneTakeoff, ShoppingBag, ShoppingCart, Utensils, type LucideIcon } from "lucide-react";
import type { CreditCard } from "@workspace/api-client-react";
import { CardRender } from "@/components/rp/primitives";
import { keptCardPic } from "@/v4/card-pics";

/**
 * The look the four app pages share, 6 Dec 2026 (the owner: «تصقل كل الصفحات الاساسيه … بطريقة روكيت ماني اهم شيء
 * تتسم بالبساطه و تلوين كويس … و ايضا صور الشركات مطلوبه»): each kind of spending keeps one colour and one mark on every
 * page (its bar, its dot, its tile), a card is shown by its own picture, and a company without a logo on the site is a
 * letter on a tile of its own colour. No kind is green: green is for riyals that come back.
 */
const css = (vars: Record<string, string | number>) => vars as CSSProperties;

export const CAT_LOOK: Record<string, { c: string; soft: string; Icon: LucideIcon }> = {
  groceries: { c: "#7A5AF8", soft: "#F4F3FF", Icon: ShoppingCart },
  dining: { c: "#F79009", soft: "#FFFAEB", Icon: Utensils },
  online: { c: "#2E90FA", soft: "#EFF8FF", Icon: Globe },
  shopping: { c: "#EE46BC", soft: "#FDF2FA", Icon: ShoppingBag },
  fuel: { c: "#E04F16", soft: "#FEF6EE", Icon: Fuel },
  travel: { c: "#06AED4", soft: "#ECFDFF", Icon: PlaneTakeoff },
  international: { c: "#6172F3", soft: "#EEF4FF", Icon: Plane },
  other: { c: "#667085", soft: "#F2F4F7", Icon: Package },
};
export const catLook = (key: string) => CAT_LOOK[key] ?? CAT_LOOK.other!;

/** A kind's mark: its icon in its colour, on its soft tile. */
export function CatTile({ cat, size = 40 }: { cat: string; size?: number }) {
  const { c, soft, Icon } = catLook(cat);
  return <span className="v4-cattile" style={css({ "--c": c, "--soft": soft, "--s": `${size}px` })} aria-hidden><Icon /></span>;
}

/** A letter's tile colour for a company the site has no logo of: the same name always gets the same colour. */
const TINTS = [["#6941C6", "#F4EBFF"], ["#175CD3", "#EFF8FF"], ["#C11574", "#FDF2FA"], ["#B54708", "#FFFAEB"], ["#0E7090", "#ECFDFF"], ["#3538CD", "#EEF4FF"], ["#C4320A", "#FEF6EE"]] as const;
export function tintOf(name: string): { c: string; soft: string } {
  let h = 0;
  for (const ch of name.trim().toLowerCase()) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const [c, soft] = TINTS[h % TINTS.length]!;
  return { c, soft };
}

/** A card by its own picture where the site keeps one, its drawing otherwise (as the home draws them). */
export function CardFace({ card, size = 64 }: { card: CreditCard | undefined; size?: number }) {
  if (!card) return <span className="v4-face v4-face--s" style={{ width: size }}><i className="v4-art v4-art--s" aria-hidden /></span>;
  return (
    <span className="v4-face v4-face--s" style={{ width: size }}>
      <CardRender size="sm" color={card.cardArtColor} bankName={card.bank.nameAr} bank={card.bank} cardName={card.nameAr} imageUrl={card.imageUrl || keptCardPic(card.slug)} network={card.network} tier={card.tier} />
    </span>
  );
}
