import { useCallback, useSyncExternalStore } from "react";
import { myBankStore, type MyBankAnswer } from "@/lib/my-bank";

/** The visitor's «وش بطاقتك؟» answer from the device store, and the two ways to change it. */
export function useMyBank() {
  const answer = useSyncExternalStore(myBankStore.subscribe, myBankStore.getSnapshot, myBankStore.getSnapshot);
  const set = useCallback((next: MyBankAnswer | null) => myBankStore.set(next), []);
  const clear = useCallback(() => myBankStore.set(null), []);
  return { answer, set, clear };
}
