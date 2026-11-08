import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"
import {
  AlertCircle,
  ArrowLeft,
  Briefcase,
  CheckCircle2,
  Clock,
  CreditCard as CreditCardIcon,
  Heart,
  Home as HomeIcon,
  Menu,
  PieChart,
  Scale,
  Search,
  ShieldAlert,
  ShieldCheck,
  Star,
  Tag,
  TrendingUp,
  User,
  Wallet,
} from "lucide-react"
import { cn } from "@/lib/utils"
import "./_group.css"

type VerificationStatus = "demo" | "verified" | "pending_review"
type CardNetwork = "visa" | "mastercard" | "amex" | "mada"
type CardTier = "classic" | "gold" | "platinum" | "signature" | "infinite" | "world" | "world_elite"
type CardCategory =
  | "cashback"
  | "travel"
  | "miles"
  | "no_fee"
  | "dining"
  | "shopping"
  | "premium"
  | "islamic"
  | "starter"
type OfferCategory =
  | "travel"
  | "hotels"
  | "flights"
  | "dining"
  | "shopping"
  | "fashion"
  | "electronics"
  | "entertainment"
  | "cars"
  | "delivery"
  | "health_beauty"
type OfferBadge = "new" | "exclusive" | "ending_soon" | "top_discount" | "popular"
type DiscountType = "percent" | "fixed" | "cashback" | "points" | "other"
type InvestmentType =
  | "saudi_stocks"
  | "us_stocks"
  | "sukuk"
  | "crowdfunding"
  | "real_estate"
  | "robo_advisor"
  | "funds"
  | "savings"
type RiskLevel = "low" | "medium" | "high"
type Regulator = "CMA" | "SAMA" | "other" | "none"

interface Bank {
  nameAr: string
}

interface CreditCard {
  id: number
  slug: string
  bank: Bank
  nameAr: string
  network: CardNetwork
  tier: CardTier
  cardArtColor: string
  annualFee: number
  firstYearFree: boolean
  minSalary: number
  cashbackRate: number | null
  pointsProgram: string | null
  milesProgram: string | null
  currentOfferAr: string | null
  categories: CardCategory[]
  offersCount: number
  verificationStatus: VerificationStatus
}

interface Company {
  id: number
  slug: string
  nameAr: string
  brandColor: string
  logoUrl: string | null
  offersCount: number
}

interface Offer {
  id: number
  company: Company
  titleAr: string
  category: OfferCategory
  discountType: DiscountType
  discountValueAr: string
  eligibilityAr: string
  daysLeft: number | null
  badges: OfferBadge[]
  verificationStatus: VerificationStatus
}

interface InvestmentPlatform {
  id: number
  slug: string
  nameAr: string
  brandColor: string
  logoUrl: string | null
  types: InvestmentType[]
  minInvestment: number | null
  publishedReturnAr: string
  riskLevel: RiskLevel
  regulator: Regulator
  isShariaCompliant: boolean | null
  verificationStatus: VerificationStatus
}

interface HomeData {
  topCashbackCard: CreditCard
  bestTravelCard: CreditCard
  bestOffer: Offer
  featuredPlatform: InvestmentPlatform
  endingSoon: Offer[]
  topCompanies: Company[]
  popularSearches: Array<{ term: string; count: number }>
  stats: {
    cardsCount: number
    offersCount: number
    companiesCount: number
    platformsCount: number
    banksCount: number
  }
}

interface HomeQuery {
  data?: HomeData
  isLoading: boolean
  error: Error | null
}

/**
 * The original page gets this data from its generated query client.
 * The mockup keeps the same API boundary, but fetches directly from the local
 * API so this snapshot never imports application code or auth providers.
 */
function useGetHome(): HomeQuery {
  const [query, setQuery] = React.useState<HomeQuery>({
    data: undefined,
    isLoading: true,
    error: null,
  })

  React.useEffect(() => {
    let disposed = false

    fetch("/api/home", {
      headers: { Accept: "application/json" },
    })
      .then(async (response) => {
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}: تعذر تحميل الكتالوج`)
        }
        return (await response.json()) as HomeData
      })
      .then((data) => {
        if (!disposed) setQuery({ data, isLoading: false, error: null })
      })
      .catch((cause: unknown) => {
        if (disposed) return
        const error = cause instanceof Error ? cause : new Error("تعذر تحميل الكتالوج")
        setQuery({ data: undefined, isLoading: false, error })
      })

    return () => {
      disposed = true
    }
  }, [])

  return query
}

/**
 * Routing and auth are intentionally no-op in an isolated before snapshot.
 * Keeping the hook shape makes the extracted source easy to compare with
 * the original while preventing a preview iframe from leaving the canvas.
 */
function useLocation(): [string, (path: string) => void] {
  return ["/", () => undefined]
}

type LinkProps = React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }

function Link({ href, onClick, ...props }: LinkProps) {
  return (
    <a
      {...props}
      href={href}
      onClick={(event) => {
        event.preventDefault()
        onClick?.(event)
      }}
    />
  )
}

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0 cursor-pointer",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-primary/90",
        destructive: "bg-destructive text-destructive-foreground hover:bg-destructive/90",
        outline: "border border-input bg-background hover:bg-accent hover:text-accent-foreground",
        secondary: "bg-secondary text-secondary-foreground hover:bg-secondary/80",
        ghost: "hover:bg-accent hover:text-accent-foreground",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "h-10 px-4 py-2",
        sm: "h-9 rounded-md px-3",
        lg: "h-11 px-8",
        icon: "h-10 w-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
)

interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button"
    return <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />
  },
)
Button.displayName = "Button"

type BadgeVariant = "default" | "secondary" | "destructive" | "outline" | "success" | "warning"

interface BadgeProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: BadgeVariant
}

const badgeVariants: Record<BadgeVariant, string> = {
  default: "border-transparent bg-primary text-primary-foreground hover:bg-primary/80",
  secondary: "border-transparent bg-secondary text-secondary-foreground hover:bg-secondary/80",
  destructive: "border-transparent bg-destructive text-destructive-foreground hover:bg-destructive/80",
  outline: "text-foreground",
  success: "border-transparent bg-chart-1 text-white hover:bg-chart-1/80",
  warning: "border-transparent bg-chart-3 text-white hover:bg-chart-3/80",
}

function Badge({ className, variant = "default", ...props }: BadgeProps) {
  return (
    <div
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2",
        badgeVariants[variant],
        className,
      )}
      {...props}
    />
  )
}

function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("animate-pulse rounded-md bg-muted", className)} {...props} />
}

const CARD_CATEGORY_LABELS: Record<CardCategory, string> = {
  cashback: "كاش باك",
  travel: "سفر",
  miles: "أميال",
  no_fee: "بدون رسوم سنوية",
  dining: "مطاعم",
  shopping: "تسوق",
  premium: "بريميوم",
  islamic: "متوافقة مع الشريعة",
  starter: "للمبتدئين",
}

const CARD_NETWORK_LABELS: Record<CardNetwork, string> = {
  visa: "Visa",
  mastercard: "Mastercard",
  amex: "American Express",
  mada: "مدى",
}

const CARD_TIER_LABELS: Record<CardTier, string> = {
  classic: "كلاسيك",
  gold: "ذهبية",
  platinum: "بلاتينية",
  signature: "سيجنتشر",
  infinite: "إنفينيت",
  world: "وورلد",
  world_elite: "وورلد إيليت",
}

const OFFER_BADGE_LABELS: Record<OfferBadge, string> = {
  new: "جديد",
  exclusive: "حصري",
  ending_soon: "ينتهي قريباً",
  top_discount: "أعلى خصم",
  popular: "شائع",
}

const INVESTMENT_TYPE_LABELS: Record<InvestmentType, string> = {
  saudi_stocks: "أسهم سعودية",
  us_stocks: "أسهم أمريكية",
  sukuk: "صكوك",
  crowdfunding: "تمويل جماعي",
  real_estate: "عقار",
  robo_advisor: "مستشار آلي",
  funds: "صناديق استثمارية",
  savings: "ادخار",
}

const RISK_LEVEL_LABELS: Record<RiskLevel, string> = {
  low: "منخفضة",
  medium: "متوسطة",
  high: "مرتفعة",
}

const REGULATOR_LABELS: Record<Regulator, string> = {
  CMA: "هيئة السوق المالية",
  SAMA: "البنك المركزي السعودي",
  other: "جهة تنظيمية أخرى",
  none: "غير مرخصة",
}

const VERIFICATION_STATUS_LABELS: Record<VerificationStatus, string> = {
  demo: "بيانات تجريبية",
  verified: "تم التحقق",
  pending_review: "قيد المراجعة",
}

function formatSAR(n: number | null | undefined): string {
  if (n === null || n === undefined) return ""
  return `${new Intl.NumberFormat("en-US", {
    maximumFractionDigits: n % 1 === 0 ? 0 : 2,
    minimumFractionDigits: 0,
  }).format(n)} ر.س`
}

function formatPercent(n: number | null | undefined): string {
  if (n === null || n === undefined) return ""
  return `${new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 }).format(n)}%`
}

function formatNumber(n: number | null | undefined): string {
  if (n === null || n === undefined) return ""
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(n)
}

function formatRelativeExpiry(daysLeft: number | null | undefined): string {
  if (daysLeft === null || daysLeft === undefined) return ""
  if (daysLeft < 0) return "انتهى"
  if (daysLeft === 0) return "ينتهي اليوم"
  if (daysLeft === 1) return "ينتهي غداً"
  return `ينتهي خلال ${daysLeft} أيام`
}

function formatMinInvestment(n: number | null | undefined): string {
  if (n === null || n === undefined) return "غير معلن"
  if (n === 0) return "بدون حد أدنى"
  return formatSAR(n)
}

interface BrandMarkProps {
  name: string
  color: string
  logoUrl?: string | null
  className?: string
}

function BrandMark({ name, color, logoUrl, className }: BrandMarkProps) {
  const initials = React.useMemo(() => {
    if (/^[A-Za-z]/.test(name)) return name.substring(0, 2).toUpperCase()
    const words = name.split(" ")
    if (words.length > 1) return (words[0][0] + words[1][0]).substring(0, 2)
    return name.substring(0, 2)
  }, [name])

  if (logoUrl) {
    return (
      <div className={cn("w-12 h-12 rounded-lg border bg-white flex items-center justify-center p-1 shrink-0 overflow-hidden shadow-sm", className)}>
        <img src={logoUrl} alt={name} className="w-full h-full object-contain" />
      </div>
    )
  }

  return (
    <div
      className={cn("w-12 h-12 rounded-lg flex items-center justify-center font-bold text-white shadow-sm shrink-0", className)}
      style={{ backgroundColor: color }}
      title={name}
    >
      {initials}
    </div>
  )
}

interface CardArtProps {
  color: string
  bankName: string
  cardName: string
  network: CardNetwork
  tier: CardTier
  className?: string
  size?: "sm" | "md" | "lg"
}

function CardArt({ color, bankName, cardName, network, tier, className, size = "md" }: CardArtProps) {
  const isLight = React.useMemo(() => {
    const hex = color.replace("#", "")
    if (hex.length === 6) {
      const r = parseInt(hex.substring(0, 2), 16)
      const g = parseInt(hex.substring(2, 4), 16)
      const b = parseInt(hex.substring(4, 6), 16)
      return (r * 299 + g * 587 + b * 114) / 1000 >= 128
    }
    return false
  }, [color])

  const sizeClasses = {
    sm: "w-32 h-20 rounded-md p-2 text-[10px]",
    md: "w-56 h-36 rounded-xl p-4 text-sm",
    lg: "w-80 h-48 rounded-2xl p-6 text-base",
  }

  return (
    <div
      className={cn(
        "relative overflow-hidden flex flex-col justify-between shadow-md isolate font-sans",
        sizeClasses[size],
        isLight ? "text-slate-900" : "text-white",
        className,
      )}
      style={{ backgroundColor: color }}
    >
      <div className="absolute inset-0 bg-gradient-to-br from-white/20 to-black/20 z-0 pointer-events-none" />
      <div className="absolute -top-1/2 -right-1/4 w-full h-full bg-white/10 rounded-full blur-2xl z-0 pointer-events-none" />
      <div className="z-10 flex justify-between items-start">
        <span className="font-semibold opacity-90 truncate max-w-[70%]">{bankName}</span>
        <span className="opacity-75 tracking-wider uppercase text-[0.8em] font-medium">{CARD_TIER_LABELS[tier]}</span>
      </div>
      <div className="z-10 mt-auto">
        <div className="font-bold truncate opacity-95">{cardName}</div>
        <div className="flex justify-between items-end mt-1">
          <div className="font-medium opacity-80 tracking-widest flex gap-1">**** ****</div>
          <div className="font-bold italic text-lg tracking-tighter opacity-90 drop-shadow-sm">
            {CARD_NETWORK_LABELS[network]}
          </div>
        </div>
      </div>
    </div>
  )
}

interface FavoriteButtonProps {
  entityType: "card" | "offer" | "platform"
  entityId: number
  className?: string
}

function FavoriteButton({ className }: FavoriteButtonProps) {
  const [isFavorited, setIsFavorited] = React.useState(false)

  return (
    <Button
      variant="ghost"
      size="icon"
      className={cn("rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors", className)}
      onClick={(event) => {
        event.preventDefault()
        event.stopPropagation()
        setIsFavorited((value) => !value)
      }}
      aria-label={isFavorited ? "إزالة من المفضلة" : "إضافة إلى المفضلة"}
    >
      <Heart className={cn("w-5 h-5 transition-all", isFavorited ? "fill-red-500 text-red-500" : "text-slate-400 hover:text-red-500")} />
    </Button>
  )
}

interface TrustBadgeProps {
  status: VerificationStatus
  className?: string
}

function TrustBadge({ status, className }: TrustBadgeProps) {
  if (status === "demo") {
    return (
      <Badge variant="warning" className={cn("gap-1 text-[10px] py-0", className)}>
        <AlertCircle className="w-3 h-3" />
        {VERIFICATION_STATUS_LABELS[status]}
      </Badge>
    )
  }

  if (status === "pending_review") {
    return (
      <Badge variant="secondary" className={cn("gap-1 text-[10px] py-0 text-muted-foreground", className)}>
        <Clock className="w-3 h-3" />
        {VERIFICATION_STATUS_LABELS[status]}
      </Badge>
    )
  }

  return (
    <Badge variant="success" className={cn("gap-1 text-[10px] py-0", className)}>
      <ShieldCheck className="w-3 h-3" />
      {VERIFICATION_STATUS_LABELS[status]}
    </Badge>
  )
}

interface CreditCardTileProps {
  card: CreditCard
  onCompareToggle?: (id: number, checked: boolean) => void
  isCompared?: boolean
}

function CreditCardTile({ card, onCompareToggle, isCompared }: CreditCardTileProps) {
  return (
    <div className="group flex flex-col bg-card border rounded-xl overflow-hidden hover:shadow-lg transition-all hover:border-primary/20">
      <Link href={`/cards/${card.slug}`} className="block relative bg-slate-50 p-6 flex justify-center items-center overflow-hidden">
        <div className="absolute inset-0 opacity-30" style={{ backgroundImage: "radial-gradient(#cbd5e1 1px, transparent 1px)", backgroundSize: "16px 16px" }} />
        <div className="absolute top-3 end-3 z-10 flex gap-2">
          <TrustBadge status={card.verificationStatus} />
        </div>
        <div className="absolute top-3 start-3 z-10">
          <FavoriteButton entityType="card" entityId={card.id} />
        </div>
        <div className="group-hover:scale-105 transition-transform duration-500 ease-out z-0">
          <CardArt color={card.cardArtColor} bankName={card.bank.nameAr} cardName={card.nameAr} network={card.network} tier={card.tier} size="md" />
        </div>
      </Link>

      <div className="p-5 flex-1 flex flex-col">
        <div className="mb-4">
          <Link href={`/cards/${card.slug}`} className="text-lg font-bold hover:text-primary transition-colors line-clamp-1 mb-1">
            {card.nameAr}
          </Link>
          <div className="text-sm text-muted-foreground">{card.bank.nameAr}</div>
        </div>

        <div className="grid grid-cols-2 gap-y-4 gap-x-2 text-sm mb-5 mt-auto">
          <div>
            <div className="text-muted-foreground text-xs mb-1">الرسوم السنوية</div>
            <div className="font-semibold">{card.annualFee === 0 ? "مجاناً" : formatSAR(card.annualFee)}</div>
            {card.firstYearFree && card.annualFee > 0 && (
              <div className="text-[10px] text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded inline-block mt-0.5">السنة الأولى مجاناً</div>
            )}
          </div>
          <div>
            <div className="text-muted-foreground text-xs mb-1">الحد الأدنى للراتب</div>
            <div className="font-semibold">{formatSAR(card.minSalary)}</div>
          </div>

          {card.cashbackRate !== null ? (
            <div className="col-span-2 bg-slate-50 p-2 rounded-lg border border-slate-100 flex items-center justify-between">
              <span className="text-xs text-muted-foreground">كاش باك</span>
              <span className="font-bold text-primary">{formatPercent(card.cashbackRate)}</span>
            </div>
          ) : card.pointsProgram ? (
            <div className="col-span-2 bg-slate-50 p-2 rounded-lg border border-slate-100 flex items-center justify-between">
              <span className="text-xs text-muted-foreground">برنامج المكافآت</span>
              <span className="font-bold text-primary truncate max-w-[60%]">{card.pointsProgram}</span>
            </div>
          ) : card.milesProgram ? (
            <div className="col-span-2 bg-slate-50 p-2 rounded-lg border border-slate-100 flex items-center justify-between">
              <span className="text-xs text-muted-foreground">أميال</span>
              <span className="font-bold text-primary truncate max-w-[60%]">{card.milesProgram}</span>
            </div>
          ) : null}
        </div>

        {card.currentOfferAr && (
          <div className="text-xs bg-amber-50 text-amber-800 p-2 rounded border border-amber-100 mb-4 line-clamp-1">
            <span className="font-semibold me-1">عرض:</span>
            {card.currentOfferAr}
          </div>
        )}

        <div className="flex items-center justify-between pt-4 border-t mt-auto">
          <div className="flex gap-1 overflow-hidden">
            {card.categories.slice(0, 2).map((category) => (
              <Badge variant="secondary" key={category} className="text-[10px] py-0 font-medium whitespace-nowrap bg-slate-100 text-slate-600">
                {CARD_CATEGORY_LABELS[category]}
              </Badge>
            ))}
          </div>

          {onCompareToggle && (
            <div className="flex items-center gap-2">
              <input
                id={`compare-${card.id}`}
                type="checkbox"
                checked={isCompared}
                onChange={(event) => onCompareToggle(card.id, event.target.checked)}
              />
              <label htmlFor={`compare-${card.id}`} className="text-xs font-medium cursor-pointer">قارن</label>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

interface OfferCardProps {
  offer: Offer
  className?: string
}

function OfferCard({ offer, className }: OfferCardProps) {
  const isEndingSoon = offer.daysLeft !== null && offer.daysLeft <= 7 && offer.daysLeft >= 0

  return (
    <Link href={`/offers/${offer.id}`} className={cn("block group bg-card border rounded-xl overflow-hidden hover:shadow-md transition-shadow relative", className)}>
      <div className="absolute top-3 end-3 z-10">
        <FavoriteButton entityType="offer" entityId={offer.id} />
      </div>

      <div className="p-5 flex flex-col h-full">
        <div className="flex items-start gap-4 mb-4">
          <BrandMark name={offer.company.nameAr} color={offer.company.brandColor} logoUrl={offer.company.logoUrl} className="w-14 h-14 group-hover:scale-105 transition-transform" />
          <div className="pt-1 pe-6 flex-1">
            <h3 className="font-bold text-lg text-primary mb-1">{offer.discountValueAr}</h3>
            <p className="text-sm font-medium line-clamp-1">{offer.company.nameAr}</p>
          </div>
        </div>

        <p className="text-sm text-muted-foreground line-clamp-2 mb-4 flex-1">{offer.titleAr}</p>

        <div className="flex flex-wrap gap-2 mb-4">
          {offer.badges.map((badge) => (
            <Badge key={badge} variant="secondary" className="text-[10px] py-0 font-medium">
              {OFFER_BADGE_LABELS[badge]}
            </Badge>
          ))}
          {offer.eligibilityAr && (
            <Badge variant="outline" className="text-[10px] py-0 font-medium bg-slate-50 text-slate-600 border-slate-200">
              {offer.eligibilityAr}
            </Badge>
          )}
        </div>

        <div className="flex items-center justify-between pt-4 border-t mt-auto text-xs">
          <div className="flex items-center gap-1.5 font-medium text-slate-500">
            {offer.daysLeft !== null ? (
              <>
                <Clock className={cn("w-3.5 h-3.5", isEndingSoon && "text-amber-500")} />
                <span className={cn(isEndingSoon && "text-amber-600")}>{formatRelativeExpiry(offer.daysLeft)}</span>
              </>
            ) : (
              <>
                <Tag className="w-3.5 h-3.5" />
                <span>متاح دائماً</span>
              </>
            )}
          </div>
          <TrustBadge status={offer.verificationStatus} />
        </div>
      </div>
    </Link>
  )
}

interface PlatformTileProps {
  platform: InvestmentPlatform
  onCompareToggle?: (id: number, checked: boolean) => void
  isCompared?: boolean
}

function PlatformTile({ platform, onCompareToggle, isCompared }: PlatformTileProps) {
  return (
    <div className="flex flex-col bg-card border rounded-xl hover:shadow-md transition-shadow">
      <div className="p-5 border-b bg-slate-50/50 flex gap-4 items-start relative">
        <div className="absolute top-3 end-3">
          <FavoriteButton entityType="platform" entityId={platform.id} />
        </div>

        <Link href={`/investments/${platform.slug}`} className="shrink-0">
          <BrandMark name={platform.nameAr} color={platform.brandColor} logoUrl={platform.logoUrl} className="w-16 h-16 shadow-sm" />
        </Link>
        <div className="pt-1 pe-6">
          <Link href={`/investments/${platform.slug}`} className="text-lg font-bold hover:text-primary transition-colors block mb-1">
            {platform.nameAr}
          </Link>
          <div className="flex flex-wrap gap-1">
            {platform.types.slice(0, 2).map((type) => (
              <span key={type} className="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 font-medium">
                {INVESTMENT_TYPE_LABELS[type]}
              </span>
            ))}
            {platform.types.length > 2 && (
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 font-medium">
                +{platform.types.length - 2}
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="p-5 flex-1 flex flex-col">
        <div className="grid grid-cols-2 gap-4 mb-5">
          <div>
            <div className="text-xs text-muted-foreground mb-1">الحد الأدنى</div>
            <div className="font-semibold text-sm">{formatMinInvestment(platform.minInvestment)}</div>
          </div>
          <div>
            <div className="text-xs text-muted-foreground mb-1">العائد المعلن</div>
            <div className="font-semibold text-sm flex items-center gap-1 text-emerald-600">
              <TrendingUp className="w-3.5 h-3.5" />
              {platform.publishedReturnAr}
            </div>
          </div>
        </div>

        <div className="space-y-2 mb-5 mt-auto">
          <div className="flex justify-between items-center text-sm border-b pb-2 border-slate-100">
            <span className="text-muted-foreground flex items-center gap-1">
              <ShieldAlert className="w-4 h-4 text-slate-400" /> مستوى المخاطر
            </span>
            <span className="font-medium">{RISK_LEVEL_LABELS[platform.riskLevel]}</span>
          </div>
          <div className="flex justify-between items-center text-sm border-b pb-2 border-slate-100">
            <span className="text-muted-foreground flex items-center gap-1">
              <Scale className="w-4 h-4 text-slate-400" /> الترخيص
            </span>
            <span className="font-medium text-xs">{REGULATOR_LABELS[platform.regulator]}</span>
          </div>
          <div className="flex justify-between items-center text-sm pt-1">
            <span className="text-muted-foreground flex items-center gap-1">
              <CheckCircle2 className="w-4 h-4 text-slate-400" /> التوافق
            </span>
            <span className="font-medium text-xs">{platform.isShariaCompliant ? "متوافق مع الشريعة" : "غير محدد"}</span>
          </div>
        </div>

        <div className="flex items-center justify-between pt-4 border-t mt-auto">
          <TrustBadge status={platform.verificationStatus} />
          {onCompareToggle && (
            <div className="flex items-center gap-2">
              <input
                id={`compare-platform-${platform.id}`}
                type="checkbox"
                checked={isCompared}
                onChange={(event) => onCompareToggle(platform.id, event.target.checked)}
              />
              <label htmlFor={`compare-platform-${platform.id}`} className="text-xs font-medium cursor-pointer">قارن</label>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function Navbar() {
  const [, setLocation] = useLocation()
  const navLinks = [
    { label: "البطاقات", href: "/cards" },
    { label: "الاستثمار", href: "/investments" },
    { label: "العروض", href: "/offers" },
    { label: "الشركات", href: "/companies" },
    { label: "الحاسبات", href: "/calculators" },
    { label: "المقارنات", href: "/compare" },
  ]

  return (
    <header className="sticky top-0 z-50 w-full border-b bg-white/80 backdrop-blur-md">
      <div className="container mx-auto px-4 h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-8">
          <Link href="/" className="font-bold text-2xl text-primary tracking-tight">
            قارن
          </Link>
          <nav className="hidden md:flex items-center gap-6">
            {navLinks.map((link) => (
              <Link key={link.href} href={link.href} className="text-sm font-medium text-slate-600 hover:text-primary transition-colors">
                {link.label}
              </Link>
            ))}
          </nav>
        </div>

        <div className="flex items-center gap-2 sm:gap-4">
          <form
            onSubmit={(event) => {
              event.preventDefault()
              const q = new FormData(event.currentTarget).get("q")
              if (q) setLocation(`/search?q=${encodeURIComponent(q.toString())}`)
            }}
            className="hidden md:flex relative group"
          >
            <Search className="w-4 h-4 absolute start-3 top-1/2 -translate-y-1/2 text-muted-foreground group-focus-within:text-primary transition-colors" />
            <input name="q" type="search" placeholder="ابحث عن بطاقة، منصة..." className="h-9 w-64 rounded-full border bg-slate-50 px-9 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all" />
          </form>

          <Button variant="ghost" size="icon" className="md:hidden" onClick={() => setLocation("/search")}>
            <Search className="w-5 h-5" />
          </Button>
          <Button variant="ghost" size="icon" onClick={() => setLocation("/favorites")} className="text-slate-600">
            <Heart className="w-5 h-5" />
          </Button>
          <Button size="sm" onClick={() => setLocation("/sign-in")} className="rounded-full px-5 hidden sm:inline-flex">
            تسجيل الدخول
          </Button>
          <Button variant="ghost" size="icon" className="md:hidden">
            <Menu className="w-5 h-5" />
          </Button>
        </div>
      </div>
    </header>
  )
}

function Footer() {
  return (
    <footer className="bg-slate-50 border-t mt-16 pt-12 pb-8">
      <div className="container mx-auto px-4">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8 mb-12">
          <div className="col-span-1 md:col-span-1">
            <Link href="/" className="font-bold text-2xl text-primary tracking-tight mb-4 inline-block">قارن</Link>
            <p className="text-sm text-slate-600 mb-6 leading-relaxed">منصة المقارنة المالية الأولى في السعودية. نساعدك في اتخاذ قرارات مالية أذكى.</p>
            <div className="text-xs text-amber-600 bg-amber-100/50 p-3 rounded-lg border border-amber-200 inline-block">
              بيانات تجريبية — هذه النسخة تعرض بيانات توضيحية للمراجعة
            </div>
          </div>

          <div>
            <h4 className="font-semibold mb-4 text-slate-900">المنتجات</h4>
            <ul className="space-y-3 text-sm text-slate-600">
              <li><Link href="/cards" className="hover:text-primary transition-colors">البطاقات الائتمانية</Link></li>
              <li><Link href="/investments" className="hover:text-primary transition-colors">منصات الاستثمار</Link></li>
              <li><Link href="/offers" className="hover:text-primary transition-colors">عروض البطاقات</Link></li>
              <li><Link href="/companies" className="hover:text-primary transition-colors">الشركات والماركات</Link></li>
            </ul>
          </div>

          <div>
            <h4 className="font-semibold mb-4 text-slate-900">الأدوات</h4>
            <ul className="space-y-3 text-sm text-slate-600">
              <li><Link href="/best-card" className="hover:text-primary transition-colors">حاسبة أفضل بطاقة لك</Link></li>
              <li><Link href="/calculators/cashback" className="hover:text-primary transition-colors">حاسبة الكاش باك</Link></li>
              <li><Link href="/calculators/compound" className="hover:text-primary transition-colors">حاسبة العائد المركب</Link></li>
              <li><Link href="/compare" className="hover:text-primary transition-colors">المقارنات المحفوظة</Link></li>
            </ul>
          </div>

          <div>
            <h4 className="font-semibold mb-4 text-slate-900">الحساب</h4>
            <ul className="space-y-3 text-sm text-slate-600">
              <li><Link href="/account" className="hover:text-primary transition-colors">حسابي</Link></li>
              <li><Link href="/favorites" className="hover:text-primary transition-colors">المفضلة</Link></li>
              <li><Link href="/sign-in" className="hover:text-primary transition-colors">تسجيل الدخول</Link></li>
            </ul>
          </div>
        </div>

        <div className="pt-8 border-t border-slate-200">
          <p className="text-xs text-slate-500 text-center max-w-3xl mx-auto leading-relaxed">
            قارن منصة مقارنة مستقلة ولا تقدم استشارات مالية أو استثمارية. جميع البيانات مبنية على المعلومات المعلنة من قبل الجهات المصدرة وقد تتغير. تحقق دائماً من الشروط لدى الجهة المصدرة قبل اتخاذ أي قرار.
          </p>
          <div className="mt-6 flex justify-center text-xs text-slate-400">
            &copy; {new Date().getFullYear()} قارن. جميع الحقوق محفوظة.
          </div>
        </div>
      </div>
    </footer>
  )
}

function MobileNav() {
  const [location] = useLocation()
  const navItems = [
    { icon: HomeIcon, label: "الرئيسية", href: "/" },
    { icon: CreditCardIcon, label: "البطاقات", href: "/cards" },
    { icon: Tag, label: "العروض", href: "/offers" },
    { icon: PieChart, label: "الاستثمار", href: "/investments" },
    { icon: User, label: "حسابي", href: "/account" },
  ]

  return (
    <div className="md:hidden fixed bottom-0 left-0 right-0 bg-white border-t pb-safe z-50 px-2 h-16 flex items-center justify-around">
      {navItems.map((item) => {
        const isActive = location === item.href || (item.href !== "/" && location.startsWith(item.href))
        const Icon = item.icon
        return (
          <Link key={item.href} href={item.href} className="flex-1">
            <div className={cn("flex flex-col items-center justify-center h-full space-y-1 transition-colors", isActive ? "text-primary" : "text-slate-500 hover:text-slate-900")}>
              <Icon className={cn("w-5 h-5", isActive && "fill-primary/10")} strokeWidth={isActive ? 2.5 : 2} />
              <span className="text-[10px] font-medium">{item.label}</span>
            </div>
          </Link>
        )
      })}
    </div>
  )
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-[100dvh] flex flex-col bg-background">
      <Navbar />
      <main className="flex-1 flex flex-col">{children}</main>
      <Footer />
      <MobileNav />
    </div>
  )
}

function Home() {
  const [, setLocation] = useLocation()
  const { data: home, isLoading, error } = useGetHome()

  if (isLoading) return <HomeSkeleton />
  if (error || !home) return <div className="p-8 text-center text-destructive">حدث خطأ أثناء تحميل البيانات</div>

  return (
    <div className="flex flex-col gap-16 pb-24">
      <section className="relative overflow-hidden bg-slate-900 text-white pt-20 pb-28 md:pt-32 md:pb-40">
        <div
          className="absolute inset-0 opacity-10"
          style={{
            backgroundImage: "linear-gradient(to right, #4f4f4f2e 1px, transparent 1px), linear-gradient(to bottom, #4f4f4f2e 1px, transparent 1px)",
            backgroundSize: "40px 40px",
          }}
        />

        <div className="container mx-auto px-4 relative z-10 text-center max-w-4xl">
          <h1 className="text-4xl md:text-6xl font-bold tracking-tight mb-6 leading-tight">
            كل عروضك المالية<br className="hidden md:block" /> في مكان واحد
          </h1>
          <p className="text-lg md:text-xl text-slate-300 mb-10 max-w-2xl mx-auto leading-relaxed">
            قارن البطاقات الائتمانية، اكتشف العروض، واستكشف منصات الاستثمار المرخصة بسهولة وأمان.
          </p>

          <form
            onSubmit={(event) => {
              event.preventDefault()
              const q = new FormData(event.currentTarget).get("q")
              if (q) setLocation(`/search?q=${encodeURIComponent(q.toString())}`)
            }}
            className="max-w-2xl mx-auto relative mb-8 group"
          >
            <Search className="absolute start-4 top-1/2 -translate-y-1/2 w-6 h-6 text-slate-400 group-focus-within:text-primary" />
            <input
              name="q"
              type="search"
              className="w-full h-16 rounded-2xl bg-white text-slate-900 px-14 text-lg shadow-xl focus:outline-none focus:ring-4 focus:ring-primary/30"
              placeholder="ابحث عن بطاقة، منصة استثمار، أو عرض..."
            />
            <Button type="submit" className="absolute end-2 top-2 bottom-2 rounded-xl px-8 h-auto hidden sm:flex text-base">
              بحث
            </Button>
          </form>

          <div className="flex flex-wrap justify-center gap-2 md:gap-3">
            <Link href="/cards?category=cashback"><BadgeButton icon={CreditCardIcon} label="بطاقات كاش باك" /></Link>
            <Link href="/cards?category=travel"><BadgeButton icon={CreditCardIcon} label="بطاقات سفر" /></Link>
            <Link href="/offers?category=dining"><BadgeButton icon={Tag} label="عروض مطاعم" /></Link>
            <Link href="/investments"><BadgeButton icon={TrendingUp} label="منصات استثمار مرخصة" /></Link>
            <Link href="/cards?category=no_fee"><BadgeButton icon={Wallet} label="بطاقات بدون رسوم" /></Link>
          </div>
        </div>
      </section>

      <div className="container mx-auto px-4 space-y-20 -mt-12 relative z-20">
        <section>
          <SectionHeader title="أفضل الفرص اليوم" icon={Star} />
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            <div className="flex flex-col h-full">
              <div className="text-sm font-bold text-primary mb-3 ps-2 border-s-2 border-primary">أفضل بطاقة كاش باك</div>
              <div className="flex-1"><CreditCardTile card={home.topCashbackCard} /></div>
            </div>
            <div className="flex flex-col h-full">
              <div className="text-sm font-bold text-primary mb-3 ps-2 border-s-2 border-primary">أفضل بطاقة سفر</div>
              <div className="flex-1"><CreditCardTile card={home.bestTravelCard} /></div>
            </div>
            <div className="flex flex-col h-full">
              <div className="text-sm font-bold text-emerald-600 mb-3 ps-2 border-s-2 border-emerald-600">منصة استثمار مميزة</div>
              <div className="flex-1"><PlatformTile platform={home.featuredPlatform} /></div>
            </div>
            <div className="flex flex-col h-full">
              <div className="text-sm font-bold text-amber-600 mb-3 ps-2 border-s-2 border-amber-600">أفضل عرض حالياً</div>
              <div className="flex-1"><OfferCard offer={home.bestOffer} className="h-full" /></div>
            </div>
          </div>
        </section>

        <section>
          <div className="bg-gradient-to-r from-primary to-slate-800 rounded-3xl p-8 md:p-12 text-white flex flex-col md:flex-row items-center justify-between gap-8 shadow-xl">
            <div className="max-w-xl">
              <h2 className="text-2xl md:text-3xl font-bold mb-4">محتار أي بطاقة تختار؟</h2>
              <p className="text-slate-300 md:text-lg leading-relaxed">
                استخدم حاسبة قارن الذكية. أدخل نمط إنفاقك الشهري وسنقوم بحساب أفضل بطاقة توفر لك أعلى قيمة صافية من الكاش باك أو المكافآت مخصوماً منها الرسوم.
              </p>
            </div>
            <Button
              size="lg"
              className="shrink-0 bg-white text-primary hover:bg-slate-50 h-14 px-8 text-lg rounded-xl whitespace-nowrap w-full md:w-auto"
              onClick={() => setLocation("/best-card")}
            >
              جرب الحاسبة الآن <ArrowLeft className="ms-2 w-5 h-5" />
            </Button>
          </div>
        </section>

        <section>
          <SectionHeader title="اكتشف حسب احتياجك" />
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
            <NeedCard title="أريد كاش باك أعلى" href="/cards?category=cashback" color="bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border-emerald-100" />
            <NeedCard title="أسافر كثيراً" href="/cards?category=travel" color="bg-blue-50 text-blue-700 hover:bg-blue-100 border-blue-100" />
            <NeedCard title="أبحث عن عروض مطاعم" href="/offers?category=dining" color="bg-orange-50 text-orange-700 hover:bg-orange-100 border-orange-100" />
            <NeedCard title="أريد استثمار منخفض المخاطر" href="/investments?risk=low" color="bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border-indigo-100" />
            <NeedCard title="أريد بطاقة بدون رسوم" href="/cards?category=no_fee" color="bg-purple-50 text-purple-700 hover:bg-purple-100 border-purple-100" />
            <NeedCard title="أول بطاقة لي" href="/cards?category=starter" color="bg-rose-50 text-rose-700 hover:bg-rose-100 border-rose-100" />
          </div>
        </section>

        {home.endingSoon.length > 0 && (
          <section>
            <SectionHeader title="عروض تنتهي قريباً" icon={Clock} action={{ label: "عرض الكل", href: "/offers?sort=expiring_soon" }} />
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              {home.endingSoon.slice(0, 4).map((offer) => <OfferCard key={offer.id} offer={offer} />)}
            </div>
          </section>
        )}

        <section>
          <SectionHeader title="شركات لديها عروض" action={{ label: "تصفح الشركات", href: "/companies" }} />
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
            {home.topCompanies.map((company) => (
              <Link key={company.id} href={`/companies/${company.slug}`} className="flex flex-col items-center gap-3 p-4 rounded-xl border bg-card hover:shadow-md transition-all text-center group">
                <BrandMark name={company.nameAr} color={company.brandColor} logoUrl={company.logoUrl} className="w-16 h-16 group-hover:scale-105 transition-transform" />
                <div>
                  <div className="font-semibold text-sm mb-1">{company.nameAr}</div>
                  <div className="text-xs text-muted-foreground">{company.offersCount} عروض</div>
                </div>
              </Link>
            ))}
          </div>
        </section>

        <section>
          <SectionHeader title="الأكثر بحثاً" />
          <div className="flex flex-wrap gap-3">
            {home.popularSearches.map((search) => (
              <Link key={search.term} href={`/search?q=${encodeURIComponent(search.term)}`} className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-sm font-medium transition-colors border border-slate-200">
                {search.term}
              </Link>
            ))}
          </div>
        </section>

        <section className="bg-slate-50 border rounded-3xl p-8 md:p-12">
          <div className="grid grid-cols-2 md:grid-cols-5 gap-8 text-center">
            <StatBox value={home.stats.cardsCount} label="بطاقة ائتمانية" />
            <StatBox value={home.stats.offersCount} label="عرض نشط" />
            <StatBox value={home.stats.companiesCount} label="علامة تجارية" />
            <StatBox value={home.stats.platformsCount} label="منصة استثمار" />
            <StatBox value={home.stats.banksCount} label="بنك سعودي" />
          </div>
        </section>
      </div>
    </div>
  )
}

function BadgeButton({ icon: Icon, label }: { icon: React.ComponentType<{ className?: string }>; label: string }) {
  return (
    <div className="bg-white/10 hover:bg-white/20 backdrop-blur-sm border border-white/20 text-white px-4 py-2 rounded-full text-sm font-medium transition-colors flex items-center gap-2 cursor-pointer">
      <Icon className="w-4 h-4" /> {label}
    </div>
  )
}

function SectionHeader({
  title,
  icon: Icon,
  action,
}: {
  title: string
  icon?: React.ComponentType<{ className?: string }>
  action?: { label: string; href: string }
}) {
  return (
    <div className="flex items-end justify-between mb-8">
      <h2 className="text-2xl font-bold flex items-center gap-3">
        {Icon && <Icon className="w-6 h-6 text-primary" />}
        {title}
      </h2>
      {action && (
        <Link href={action.href} className="text-sm font-bold text-primary hover:text-primary/80 flex items-center gap-1 group">
          {action.label} <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" />
        </Link>
      )}
    </div>
  )
}

function NeedCard({ title, href, color }: { title: string; href: string; color: string }) {
  return (
    <Link href={href} className={`p-6 rounded-2xl border transition-all flex items-center justify-between group ${color}`}>
      <span className="font-bold text-lg">{title}</span>
      <ArrowLeft className="w-5 h-5 opacity-50 group-hover:opacity-100 group-hover:-translate-x-1 transition-all" />
    </Link>
  )
}

function StatBox({ value, label }: { value: number; label: string }) {
  return (
    <div className="flex flex-col gap-2">
      <div className="text-4xl md:text-5xl font-extrabold text-slate-900">{formatNumber(value)}</div>
      <div className="text-slate-500 font-medium">{label}</div>
    </div>
  )
}

function HomeSkeleton() {
  return (
    <div className="animate-pulse flex flex-col gap-16 pb-24">
      <div className="h-[50vh] bg-slate-200" />
      <div className="container mx-auto px-4 space-y-20">
        <div>
          <div className="h-8 w-48 bg-slate-200 rounded mb-8" />
          <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
            <Skeleton className="h-80 bg-slate-200 rounded-xl" />
            <Skeleton className="h-80 bg-slate-200 rounded-xl" />
            <Skeleton className="h-80 bg-slate-200 rounded-xl" />
            <Skeleton className="h-80 bg-slate-200 rounded-xl" />
          </div>
        </div>
      </div>
    </div>
  )
}

export function Current() {
  return (
    <div className="riyal-before-root min-h-screen" dir="rtl">
      <Shell>
        <Home />
      </Shell>
    </div>
  )
}