import { Bike, Clapperboard, Coffee, Fuel, Gift, Hotel, Plane, ShoppingBag, Smartphone, Tv, UtensilsCrossed, Wifi, type LucideIcon } from "lucide-react";
import type { LoyaltyReward } from "@workspace/api-client-react";
import { formatNumber } from "@/lib/format";
import { Coin } from "./points";

/**
 * «نجوم ريال+» voucher face for rewards without an uploaded image: a printed
 * gift voucher in the site greens with the category glyph, the riyal value the
 * owner published (nothing when unpublished) and two punched notches.
 * Decorative only — the tile's own heading and figures carry the meaning.
 */
const FACE: Record<string, { icon: LucideIcon; kind: string }> = {
  shopping: { icon: ShoppingBag, kind: "قسيمة تسوق" },
  dining: { icon: UtensilsCrossed, kind: "قسيمة مطاعم" },
  travel: { icon: Plane, kind: "قسيمة سفر" },
  telecom: { icon: Smartphone, kind: "رصيد اتصالات" },
  fuel: { icon: Fuel, kind: "قسيمة بنزين" },
  other: { icon: Gift, kind: "مكافأة" },
};

/** A few names are more specific than their shelf (a café or a hotel night). */
function faceFor(reward: Pick<LoyaltyReward, "category" | "nameAr">) {
  const base = FACE[reward.category] ?? FACE.other!;
  if (/مقه|قهوة/.test(reward.nameAr)) return { ...base, icon: Coffee, kind: "قسيمة مقهى" };
  if (/فندق/.test(reward.nameAr)) return { ...base, icon: Hotel, kind: "ليلة فندقية" };
  if (/سينما/.test(reward.nameAr)) return { ...base, icon: Clapperboard, kind: "تذاكر سينما" };
  if (/بث/.test(reward.nameAr)) return { ...base, icon: Tv, kind: "اشتراك ترفيه" };
  if (/توصيل/.test(reward.nameAr)) return { ...base, icon: Bike, kind: "قسيمة توصيل" };
  if (/بيانات|إنترنت/.test(reward.nameAr)) return { ...base, icon: Wifi, kind: "باقة بيانات" };
  if (/ترقية/.test(reward.nameAr)) return { ...base, icon: Plane, kind: "ترقية مقعد" };
  return base;
}

export function VoucherArt({ reward, size = "md" }: { reward: Pick<LoyaltyReward, "category" | "nameAr" | "faceValueSar">; size?: "sm" | "md" }) {
  const { icon: Icon, kind } = faceFor(reward);
  return (
    <div className={`rp-voucher rp-voucher--${reward.category} rp-voucher--${size}`} aria-hidden>
      <Icon className="rp-voucher-watermark" strokeWidth={1.25} />
      <div className="rp-voucher-top">
        <span className="rp-voucher-brand"><Coin size={size === "sm" ? 14 : 16} />نجوم ريال+</span>
        <span className="rp-voucher-icon"><Icon size={size === "sm" ? 16 : 18} strokeWidth={2} /></span>
      </div>
      <div className="rp-voucher-bottom">
        <span className="rp-voucher-kind">{kind}</span>
        {reward.faceValueSar != null && (
          <span className="rp-voucher-value"><bdi>{formatNumber(reward.faceValueSar)}</bdi><small>ريال</small></span>
        )}
      </div>
    </div>
  );
}
