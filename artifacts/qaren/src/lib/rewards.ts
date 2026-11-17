import { useEffect, useState } from "react";

/**
 * «نقاط ريال+» and «متجر المكافآت» on the web (17 Nov 2026). The server decides the program's state
 * (api-server/src/lib/shop-points.ts): «off» until ArabClicks approves Riyal+ and a rewards supplier is signed (the
 * pages then say «قريباً» and promise nothing), «on» when live, «demo» in a local preview with example rates.
 */
export interface RewardsProgram {
  mode: "off" | "demo" | "on";
  sharePct: number;
  pointsPerSar: number;
  minRedeem: number;
  welcomeBonus: number;
  challenge: { stores: number; bonus: number };
  levels: { key: string; labelAr: string; min: number; bonusPct: number }[];
  storesWithPoints: number;
}

export interface RewardItem {
  id: number;
  nameAr: string;
  descriptionAr: string;
  imageUrl: string | null;
  pointsCost: number;
  stock: number;
  isExample: boolean;
  category: string;
  faceValueSar: number | null;
}

const cache = new Map<string, Promise<unknown>>();
function getOnce<T>(url: string): Promise<T> {
  let p = cache.get(url) as Promise<T> | undefined;
  if (!p) {
    p = fetch(url).then((r) => (r.ok ? (r.json() as Promise<T>) : Promise.reject(new Error(String(r.status)))));
    p.catch(() => cache.delete(url));
    cache.set(url, p);
  }
  return p;
}

function useOnce<T>(url: string): T | null | "failed" {
  const [v, setV] = useState<T | null | "failed">(null);
  useEffect(() => {
    let alive = true;
    getOnce<T>(url).then(
      (d) => alive && setV(d),
      () => alive && setV("failed"),
    );
    return () => {
      alive = false;
    };
  }, [url]);
  return v;
}

export const useRewardsProgram = () => useOnce<RewardsProgram>("/api/rewards/program");
export const useRewards = () => useOnce<RewardItem[]>("/api/loyalty/rewards");

/** A gift card's face colour and short brand name, drawn as a card (no logos). */
export function rewardLook(nameAr: string): { brand: string; bg: string; fg: string } {
  const has = (w: string) => nameAr.includes(w);
  if (has("نون")) return { brand: "نون", bg: "#feee00", fg: "#1a1a1a" };
  if (has("أمازون")) return { brand: "أمازون", bg: "#232f3e", fg: "#ffffff" };
  if (has("جرير")) return { brand: "جرير", bg: "#c8102e", fg: "#ffffff" };
  if (has("إكسترا")) return { brand: "إكسترا", bg: "#0b3b75", fg: "#ffffff" };
  if (has("إحسان") || has("تبرّع")) return { brand: "تبرّع", bg: "#14503d", fg: "#ffffff" };
  if (has("سينما")) return { brand: "سينما", bg: "#2d313a", fg: "#f5f6f8" };
  return { brand: "ريال+", bg: "#24272f", fg: "#f5f6f8" };
}

export const fmtPoints = (n: number) => Math.round(n).toLocaleString("en-US");
export const pointsToSar = (points: number, perSar = 100) => Math.round((points / perSar) * 10) / 10;
