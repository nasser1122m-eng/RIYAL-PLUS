// ريال+: the look he chose, kept on his device (1 Jan 2027, the owner: «Make Dark Mode the default and retain Light
// Mode as an optional setting»). With nothing kept the board opens dark; «فاتح» is his own choice, made in «حسابي».
// It is a setting of the device, not one of his figures: clearing his figures leaves it as it is.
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

/** The look to draw: his choice, or dark when he has made none. */
export const getTheme = () => savedTheme() ?? "dark";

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

export const useTheme = () => useSyncExternalStore(watch, getTheme, () => "dark");
