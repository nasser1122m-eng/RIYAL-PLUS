import { Link } from "wouter";
import { ReceiptText, Repeat, Wallet } from "lucide-react";

import type { Brand } from "@/lib/subs-catalog";

import "./wallet-parts.css";

/**
 * «محفظتي» is one place with three parts (Nasser, 20 Nov 2026, 18:12: «integrate my wallet with your spending and
 * your subscriptions»): his cards, his spending read against those cards, and his subscriptions. Each part has its
 * own address, so the menus and a shared link open the right one.
 */
export type WalletPart = "cards" | "spend" | "subs";
export const PART_PATH: Record<WalletPart, string> = { cards: "/my-wallet", spend: "/my-wallet/spending", subs: "/my-wallet/subscriptions" };
export const partOf = (segment: string | undefined): WalletPart => (segment === "spending" ? "spend" : segment === "subscriptions" ? "subs" : "cards");

const PARTS: { part: WalletPart; label: string; Icon: typeof Wallet }[] = [
  { part: "cards", label: "بطاقاتي", Icon: Wallet },
  { part: "spend", label: "صرفي", Icon: ReceiptText },
  { part: "subs", label: "اشتراكاتي", Icon: Repeat },
];

export function WalletParts({ part }: { part: WalletPart }) {
  return (
    <nav className="wp-tabs" aria-label="أقسام محفظتي" data-testid="wallet-parts">
      <div className="wp-tabs-in">
        {PARTS.map(({ part: p, label, Icon }) => (
          <Link key={p} href={PART_PATH[p]} className={`wp-tab${p === part ? " is-on" : ""}`} aria-current={p === part ? "page" : undefined} data-testid={`link-wallet-part-${p}`}>
            <Icon aria-hidden />
            <span>{label}</span>
          </Link>
        ))}
      </div>
    </nav>
  );
}

/**
 * A company's own logo on a white mark. A company whose logo we don't hold shows its short name (`tile`); one with
 * no short name shows the first letter of its name, since the name itself is always written beside the mark
 * (22 Nov 2026: «موبايلي» read twice, on the mark and under it).
 */
export function BrandLogo({ brand, size = 48 }: { brand: Pick<Brand, "nameAr" | "logo" | "tile">; size?: number }) {
  if (brand.logo) {
    return (
      <span className="wp-logo" style={{ width: size, height: size }} aria-hidden>
        <img src={brand.logo} alt="" width={size} height={size} loading="lazy" decoding="async" />
      </span>
    );
  }
  return brand.tile ? (
    <span className="wp-logo wp-logo--name" style={{ width: size, height: size }} aria-hidden>
      {brand.tile}
    </span>
  ) : (
    <span className="wp-logo wp-logo--name wp-logo--letter" style={{ width: size, height: size }} aria-hidden>
      {firstLetter(brand.nameAr)}
    </span>
  );
}

/** The first letter of a name, whole (a letter with its marks is one letter). */
function firstLetter(name: string): string {
  const first = Array.from(name.trim().replace(/^ال(?=\S{2})/, ""))[0];
  return first ?? "";
}
