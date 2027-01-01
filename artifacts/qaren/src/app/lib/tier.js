// ريال+: the two versions of the app (1 Jan 2027, 21:44, the owner): «two versions one for free and for who paied».
// The free one shows how much he can save, what each card he holds returns and where to pay with it, and his
// commitments on their days; what ريال+ suggests (the cards, the cheaper plans) is drawn locked, with its figure.
// The full one opens all of it.
//
// Which one he is on is kept with his journey on his device (journey.full). The payment is not open: a press on
// the price is counted and opens the full version at no cost, as the journey's own button has done since 23 Dec
// (the owner's answer the same evening: «تنفتح الكاملة ونعدّ»). Anyone whose result was opened before today was
// told it is open to him at no cost, so he stays on the full version: only an explicit `full: false` is the free one.
// When a payment is taken, this is the one place that must learn of it from the server, not from the device.
import { useEffect, useState } from "react";
import { base44, currentUser, onUserChange } from "@/app/api/base44Client";
import { journeyOf } from "@/app/lib/journey";

export const isFull = (user) => journeyOf(user).full !== false;

/** The version he is on, followed as it changes. */
export function useTier() {
  const [user, setUser] = useState(() => currentUser());
  useEffect(() => onUserChange(() => setUser(currentUser())), []);
  return { full: isFull(user) };
}

/** Opens the full version on his device. */
export async function openFull() {
  await base44.auth.updateMe({ journey: { ...journeyOf(currentUser()), full: true, full_at: new Date().toISOString() } });
}

// One sheet offers the full version, from wherever a locked part is pressed.
const EVENT = "rp-upgrade";
export const askUpgrade = (from) => window.dispatchEvent(new CustomEvent(EVENT, { detail: from }));
export const onUpgradeAsked = (listener) => {
  const on = (event) => listener(event.detail);
  window.addEventListener(EVENT, on);
  return () => window.removeEventListener(EVENT, on);
};
