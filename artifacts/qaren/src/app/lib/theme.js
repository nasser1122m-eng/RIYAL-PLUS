// ريال+: the look of the app (1 Jan 2027).
// 20:24, the owner: «Make Dark Mode the default and retain Light Mode as an optional setting». 20:58, after seeing
// the two: «i want the light mode, its better, but apply the design to all pages». So the app is light, on every
// page, in the new design. The dark look is drawn for «الرئيسية» and «خطتي» only (index.css, .rp-dark), so it is
// not offered: a choice that darkened two pages of five would break the app in two. DARK_OFFERED is the one
// switch that brings it back, with «المظهر» in «حسابي», once the other pages are drawn for it.
import { useSyncExternalStore } from "react";

const KEY = "rp.theme";
const watchers = new Set();

/** What he chose on this device: "light", "dark", or null when he has chosen nothing. */
export function savedTheme() {
  try {
    const value = window.localStorage.getItem(KEY);
    return value === "light" || value === "dark" ? value : null;
  } catch {
    return null;
  }
}

export const DARK_OFFERED = false;

/** The look to draw: light, unless dark is offered and he chose it. */
export const getTheme = () => (DARK_OFFERED && savedTheme() === "dark" ? "dark" : "light");

export function setTheme(value) {
  try {
    window.localStorage.setItem(KEY, value === "light" ? "light" : "dark");
  } catch {
    // A browser that keeps nothing: the look holds for this page only.
  }
  watchers.forEach((tell) => tell());
}

const watch = (tell) => {
  watchers.add(tell);
  window.addEventListener("storage", tell);
  return () => {
    watchers.delete(tell);
    window.removeEventListener("storage", tell);
  };
};

export const useTheme = () => useSyncExternalStore(watch, getTheme, () => "light");
