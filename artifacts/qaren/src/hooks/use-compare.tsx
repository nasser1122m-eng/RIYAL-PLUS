import { useState, useCallback, useEffect, useMemo, createContext, useContext, ReactNode } from "react"
import { getListCardsQueryKey, useListCards } from "@workspace/api-client-react"
import { useToast } from "@/hooks/use-toast"
import { trackEvent } from "@/lib/analytics"

const CARD_SELECTION_KEY = "rp-compare-card-ids"

function readStoredCards(): number[] {
  try {
    const value: unknown = JSON.parse(sessionStorage.getItem(CARD_SELECTION_KEY) || "[]")
    if (!Array.isArray(value)) return []
    return Array.from(new Set(value.filter(
      (id): id is number => typeof id === "number" && Number.isSafeInteger(id) && id > 0,
    ))).slice(0, 4)
  } catch {
    // Storage can be unavailable (or contain data from an older version).
    return []
  }
}

function persistCards(ids: number[]) {
  try {
    if (ids.length) sessionStorage.setItem(CARD_SELECTION_KEY, JSON.stringify(ids))
    else sessionStorage.removeItem(CARD_SELECTION_KEY)
  } catch {
    // Keep in-memory comparison usable if browser storage is disabled.
  }
}

interface CompareState {
  cardIds: number[]
  platformIds: number[]
  toggleCard: (id: number, checked: boolean) => void
  replaceCards: (ids: number[]) => void
  togglePlatform: (id: number, checked: boolean) => void
  clearCards: () => void
  clearPlatforms: () => void
  insuranceIds: number[]
  loanIds: number[]
  toggleInsurance: (id: number, checked: boolean) => void
  toggleLoan: (id: number, checked: boolean) => void
  clearInsurance: () => void
  clearLoans: () => void
}

const CompareContext = createContext<CompareState | null>(null)

export function CompareProvider({ children }: { children: ReactNode }) {
  const [selection, setSelection] = useState(() => {
    const ids = readStoredCards()
    return { ids, restoring: ids.length > 0 }
  })
  const { data: availableCards } = useListCards(undefined, {
    query: {
      enabled: selection.ids.length > 0,
      queryKey: getListCardsQueryKey(),
    },
  })
  // A saved ID is not a valid selection until it is in the current public catalogue.
  const cardIds = selection.restoring ? [] : selection.ids
  const [platformIds, setPlatformIds] = useState<number[]>([])
  const { toast } = useToast()

  useEffect(() => {
    if (!availableCards) return
    const validIds = new Set(availableCards.map(card => card.id))
    setSelection(prev => {
      const ids = prev.ids.filter(id => validIds.has(id))
      return prev.restoring || ids.length !== prev.ids.length
        ? { ids, restoring: false }
        : prev
    })
  }, [availableCards])

  useEffect(() => {
    if (!selection.restoring) persistCards(selection.ids)
  }, [selection])

  const toggleCard = useCallback((id: number, checked: boolean) => {
    if (!Number.isSafeInteger(id) || id <= 0) return
    setSelection(selection => {
      const prev = selection.ids
      if (checked) {
        if (prev.includes(id)) return selection
        if (prev.length >= 4) {
          toast({ description: "يمكنك مقارنة 4 بطاقات كحد أقصى", variant: "destructive" })
          return selection
        }
        trackEvent("compare_item_changed", { entity: "card", action: "added" })
        return { ids: [...prev, id], restoring: false }
      }
      if (!prev.includes(id)) return selection
      trackEvent("compare_item_changed", { entity: "card", action: "removed" })
      return { ids: prev.filter(i => i !== id), restoring: false }
    })
  }, [toast])

  const replaceCards = useCallback((ids: number[]) => {
    const next = Array.from(new Set(ids.filter(
      id => Number.isSafeInteger(id) && id > 0,
    ))).slice(0, 4)
    setSelection(prev =>
      !prev.restoring && prev.ids.length === next.length && prev.ids.every((id, index) => id === next[index])
        ? prev
        : { ids: next, restoring: false },
    )
  }, [])

  const togglePlatform = useCallback((id: number, checked: boolean) => {
    setPlatformIds(prev => {
      if (checked) {
        if (prev.length >= 4) {
          toast({ description: "يمكنك مقارنة 4 منصات كحد أقصى", variant: "destructive" })
          return prev
        }
        trackEvent("compare_item_changed", { entity: "platform", action: "added" })
        return [...prev, id]
      }
      trackEvent("compare_item_changed", { entity: "platform", action: "removed" })
      return prev.filter(i => i !== id)
    })
  }, [toast])

  // Insurance plans and finance products: in-memory lists like platforms, max 4 each.
  const [insuranceIds, setInsuranceIds] = useState<number[]>([])
  const [loanIds, setLoanIds] = useState<number[]>([])
  const toggleIn = useCallback((
    set: (fn: (prev: number[]) => number[]) => void,
    entity: "insurance" | "loan",
    limitMessage: string,
  ) => (id: number, checked: boolean) => {
    set(prev => {
      if (checked) {
        if (prev.includes(id)) return prev
        if (prev.length >= 4) {
          toast({ description: limitMessage, variant: "destructive" })
          return prev
        }
        trackEvent("compare_item_changed", { entity, action: "added" })
        return [...prev, id]
      }
      if (!prev.includes(id)) return prev
      trackEvent("compare_item_changed", { entity, action: "removed" })
      return prev.filter(i => i !== id)
    })
  }, [toast])
  const toggleInsurance = useMemo(() => toggleIn(setInsuranceIds, "insurance", "يمكنك مقارنة 4 خطط تأمين كحد أقصى"), [toggleIn])
  const toggleLoan = useMemo(() => toggleIn(setLoanIds, "loan", "يمكنك مقارنة 4 منتجات تمويل كحد أقصى"), [toggleIn])
  const clearInsurance = useCallback(() => setInsuranceIds([]), [])
  const clearLoans = useCallback(() => setLoanIds([]), [])

  const clearCards = useCallback(() => setSelection({ ids: [], restoring: false }), [])
  const clearPlatforms = useCallback(() => setPlatformIds([]), [])

  return (
    <CompareContext.Provider value={{
      cardIds, platformIds, toggleCard, replaceCards, togglePlatform, clearCards, clearPlatforms,
      insuranceIds, loanIds, toggleInsurance, toggleLoan, clearInsurance, clearLoans,
    }}>
      {children}
    </CompareContext.Provider>
  )
}

export function useCompare() {
  const context = useContext(CompareContext)
  if (!context) throw new Error("useCompare must be used within CompareProvider")
  return context
}
