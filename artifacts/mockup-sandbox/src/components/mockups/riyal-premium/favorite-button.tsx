import * as React from "react"
import { Heart } from "lucide-react"

interface FavoriteButtonProps {
  entityType: "card" | "offer" | "platform"
  entityId: number
  className?: string
}

export function FavoriteButton({ entityType, entityId, className }: FavoriteButtonProps) {
  const [isFavorited, setIsFavorited] = React.useState(false)
  const toggleFavorite = React.useCallback((e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setIsFavorited((value) => !value)
  }, [])

  return (
    <button
      type="button"
      className={`h-10 w-10 rounded-md hover:bg-[var(--rp-surface-2)] ${className ?? ""}`}
      onClick={toggleFavorite}
      aria-label={isFavorited ? "إزالة من المفضلة" : "إضافة إلى المفضلة"}
    >
      <Heart
        className={`h-5 w-5 ${isFavorited ? "fill-[var(--rp-red-600)] text-[var(--rp-red-600)]" : "text-[var(--rp-ink-500)]"}`}
      />
    </button>
  )
}
