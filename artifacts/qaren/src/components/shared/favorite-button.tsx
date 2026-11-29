import * as React from "react"
import { ACCOUNTS_OPEN } from "@/lib/features"
import { useAuth } from "@/lib/auth"
import { useAddFavorite, useRemoveFavorite, useListFavorites, FavoriteEntityType , getListFavoritesQueryKey} from "@workspace/api-client-react"
import { Heart } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useToast } from "@/hooks/use-toast"
import { useLocation } from "wouter"
import { cn } from "@/lib/utils"

interface FavoriteButtonProps {
  entityType: FavoriteEntityType
  entityId: number
  className?: string
}

/** The heart needs an account. Where sign-in is not set up (the demo link) it is not drawn: it led to a closed page. */
const FAVORITES_OPEN: boolean = false

export function FavoriteButton(props: FavoriteButtonProps) {
  // 28 Nov 2026 (the owner): the favourites page is retired with the old account pages, so the heart is not drawn.
  return FAVORITES_OPEN && ACCOUNTS_OPEN ? <FavoriteHeart {...props} /> : null
}

function FavoriteHeart({ entityType, entityId, className }: FavoriteButtonProps) {
  const { isSignedIn } = useAuth()
  const [, setLocation] = useLocation()
  const { toast } = useToast()

  const { data: favoritesRes } = useListFavorites({ query: { enabled: !!isSignedIn , queryKey: getListFavoritesQueryKey() } })
  
  const addFav = useAddFavorite()
  const removeFav = useRemoveFavorite()

  const isFavorited = React.useMemo(() => {
    if (!favoritesRes?.items) return false
    return favoritesRes.items.some(f => f.entityType === entityType && f.entityId === entityId)
  }, [favoritesRes, entityType, entityId])

  const toggleFavorite = React.useCallback((e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()

    if (!isSignedIn) {
      toast({
        title: "تسجيل الدخول مطلوب",
        description: "يرجى تسجيل الدخول لحفظ المفضلة.",
        action: (
          <Button variant="outline" size="sm" onClick={() => setLocation('/sign-in')}>
            تسجيل الدخول
          </Button>
        )
      })
      return
    }

    if (isFavorited) {
      removeFav.mutate({ entityType, entityId }, {
        onSuccess: () => {
          toast({ description: "تم الإزالة من المفضلة" })
        }
      })
    } else {
      addFav.mutate({ data: { entityType, entityId } }, {
        onSuccess: () => {
          toast({ description: "تمت الإضافة إلى المفضلة" })
        }
      })
    }
  }, [isSignedIn, isFavorited, entityType, entityId, addFav, removeFav, toast, setLocation])

  return (
    <Button
      variant="ghost"
      size="icon"
      className={cn("h-10 w-10 rounded-md hover:bg-[var(--rp-surface-2)]", className)}
      onClick={toggleFavorite}
      disabled={addFav.isPending || removeFav.isPending}
      aria-label={isFavorited ? "إزالة من المفضلة" : "إضافة إلى المفضلة"}
    >
      <Heart 
        className={cn("h-5 w-5", isFavorited ? "fill-[var(--rp-red-600)] text-[var(--rp-red-600)]" : "text-[var(--rp-ink-500)]")} 
      />
    </Button>
  )
}
