import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type Ref } from "react";
import { Seal, SealSpend } from "@/components/seal/seal";
import { Link } from "wouter";
import { ArrowRight, Check, ChevronLeft, ExternalLink, Search } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { trackEvent } from "@/lib/analytics";
import { formatDate, formatPercent } from "@/lib/format";
import { daysLeft, type BankOffer } from "@/lib/my-wallet";
import "./kit.css";

/**
 * Riyal+ kit (loop 1, 17 Nov 2026): the 9 shared parts of the Head of Design's brief
 * (claude/riyal-plus-design-brief-loop-1-2026-11-17.md, section 3). Loop-1 screens are built from these and add
 * no styles of their own. Values live in tokens.css; the look lives in kit.css.
 */

const cx = (...parts: (string | false | null | undefined)[]): string => parts.filter(Boolean).join(" ");

/** Latin digits with commas; one decimal only when the figure has one (0.5 ريال من كل 100). */
export function kNum(n: number): string {
  const r = Math.round(n * 10) / 10;
  return r.toLocaleString("en-US", { maximumFractionDigits: Number.isInteger(r) ? 0 : 1 });
}

// ------------------------------------------------------------------ 1. Button

export function KButton({
  variant = "primary",
  size = "page",
  block = false,
  onPanel = false,
  href,
  external = false,
  rel,
  onClick,
  type = "button",
  disabled,
  children,
  testId,
  ariaLabel,
  buttonRef,
}: {
  /** primary: filled, one per screen; secondary: white with a border; link: text in the action colour. */
  variant?: "primary" | "secondary" | "link";
  /** page: 52 px; row: 44 px, for the one action of a card or offer row. */
  size?: "page" | "row";
  block?: boolean;
  /** A text link on the dark panel. */
  onPanel?: boolean;
  href?: string;
  external?: boolean;
  rel?: string;
  onClick?: () => void;
  type?: "button" | "submit";
  disabled?: boolean;
  children: ReactNode;
  testId?: string;
  ariaLabel?: string;
  buttonRef?: Ref<HTMLButtonElement>;
}) {
  const className =
    variant === "link"
      ? cx("k k-link", onPanel && "k-link--on-panel")
      : cx("k k-btn", `k-btn--${variant}`, size === "row" && "k-btn--row", block && "k-btn--block");
  if (href && external) {
    return (
      <a className={className} href={href} target="_blank" rel={rel ?? "noopener noreferrer"} onClick={onClick} data-testid={testId} aria-label={ariaLabel}>
        {children}
      </a>
    );
  }
  if (href) {
    return (
      <Link href={href} className={className} onClick={onClick} data-testid={testId} aria-label={ariaLabel}>
        {children}
      </Link>
    );
  }
  return (
    <button ref={buttonRef} type={type} className={className} onClick={onClick} disabled={disabled} data-testid={testId} aria-label={ariaLabel}>
      {children}
    </button>
  );
}

// ------------------------------------------------------------------ 2. Choice: tile and chip

/** A choice tile (banks, spend amounts): 56 px, 14 corners; chosen = action border on a soft green. */
export function KTile({
  chosen = false,
  as = "pressed",
  check = false,
  onClick,
  children,
  testId,
  ariaLabel,
}: {
  chosen?: boolean;
  /** pressed: a toggle; radio: one of a group; expand: opens what is under it (a bank's cards). */
  as?: "pressed" | "radio" | "expand";
  /** A check icon on a chosen tile (multi-select). */
  check?: boolean;
  onClick: () => void;
  children: ReactNode;
  testId?: string;
  ariaLabel?: string;
}) {
  return (
    <button
      type="button"
      className="k k-tile"
      role={as === "radio" ? "radio" : undefined}
      aria-checked={as === "radio" ? chosen : undefined}
      aria-pressed={as === "pressed" ? chosen : undefined}
      aria-expanded={as === "expand" ? chosen : undefined}
      onClick={onClick}
      data-testid={testId}
      aria-label={ariaLabel}
    >
      {check ? <Check className="k-tile-check" aria-hidden /> : null}
      {children}
    </button>
  );
}

/** A chip (kinds, filters, amounts): a pill, 44 px; chosen = action fill with white text, a check when multi. */
export function KChip({
  chosen = false,
  multi = false,
  as = "pressed",
  onClick,
  children,
  testId,
}: {
  chosen?: boolean;
  multi?: boolean;
  as?: "pressed" | "radio";
  onClick: () => void;
  children: ReactNode;
  testId?: string;
}) {
  return (
    <button
      type="button"
      className="k k-chip"
      role={as === "radio" ? "radio" : undefined}
      aria-checked={as === "radio" ? chosen : undefined}
      aria-pressed={as === "pressed" ? chosen : undefined}
      onClick={onClick}
      data-testid={testId}
    >
      {multi && chosen ? <Check aria-hidden /> : null}
      {children}
    </button>
  );
}

// ------------------------------------------------------------------ 3. Money line

const PER: Record<"year" | "month" | "per100", string> = { year: "بالسنة", month: "بالشهر", per100: "من كل 100" };

/**
 * One figure in riyals: green when it comes back to the visitor, ink when it is spend, a fee or a price. The unit
 * («بالسنة», «بالشهر», «من كل 100») follows in the line's own colour. Never «ر.س» or «/سنة».
 */
export function KMoney({ sar, per, back = true, plus = false, testId }: { sar: number; per?: "year" | "month" | "per100"; back?: boolean; plus?: boolean; testId?: string }) {
  return (
    <>
      <span className={cx("k-money", back ? "k-money--back" : "k-money--ink")} data-testid={testId}>
        {/* 18 Nov 2026 (Head of Product's «+» rule): «+» only on a difference against what he has now. */}
        {plus ? <bdi dir="ltr">+{kNum(sar)}</bdi> : kNum(sar)} ريال
      </span>
      {per ? ` ${PER[per]}` : null}
    </>
  );
}

/** A line that carries one money figure, in body text. */
export function KMoneyLine({ children, testId }: { children: ReactNode; testId?: string }) {
  return (
    <p className="k k-moneyline" data-testid={testId}>
      {children}
    </p>
  );
}

// ------------------------------------------------------------------ surfaces: card, soft tile, dark panel, total

export function KCard({
  children,
  framed = false,
  soft = false,
  as = "section",
  labelledBy,
  testId,
}: {
  children: ReactNode;
  framed?: boolean;
  soft?: boolean;
  as?: "section" | "div";
  labelledBy?: string;
  testId?: string;
}) {
  const Tag = as;
  return (
    <Tag className={cx("k k-card", framed && "k-card--framed", soft && "k-card--soft")} aria-labelledby={labelledBy} data-testid={testId}>
      {children}
    </Tag>
  );
}

/** The wallet total on the dark panel: green-on-panel riyals back (or white when the wallet costs). */
/**
 * A figure that counts up once from zero, after a pause (Design board 7, 18 Nov 2026). No counting for visitors who ask
 * for less motion, nor on a page that isn't on screen; whatever happens to the frames, the true figure ends on screen.
 * The money itself never depends on this.
 */
function useKCount(target: number | null, afterMs: number | undefined, ms = 700): { value: number | null; counting: boolean; waiting: boolean } {
  // Inside a KReveal, the pause starts only once the hand has its photos and starts to land.
  const handReady = useContext(KRevealReady) ?? true;
  const counted = useRef(false);
  const [shown, setShown] = useState<{ value: number | null; counting: boolean; waiting: boolean }>({ value: target, counting: false, waiting: false });
  // A layout effect, so the final figure is never painted for a frame before the count hides it.
  useLayoutEffect(() => {
    const still =
      counted.current ||
      target == null ||
      afterMs == null ||
      typeof window === "undefined" ||
      document.visibilityState !== "visible" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (still) {
      setShown({ value: target, counting: false, waiting: false });
      return;
    }
    // Until it starts, the figure keeps its place but isn't drawn, so a big «0» never sits on the panel.
    setShown({ value: 0, counting: true, waiting: true });
    if (!handReady) return;
    let raf = 0;
    const settle = () => {
      counted.current = true;
      setShown({ value: target, counting: false, waiting: false });
    };
    const begin = window.setTimeout(() => {
      const t0 = performance.now();
      const step = (now: number) => {
        const p = Math.min(1, (now - t0) / ms);
        if (p < 1) {
          setShown({ value: Math.round(target * (1 - Math.pow(1 - p, 3))), counting: true, waiting: false });
          raf = requestAnimationFrame(step);
        } else settle();
      };
      raf = requestAnimationFrame(step);
    }, afterMs);
    const sure = window.setTimeout(() => {
      cancelAnimationFrame(raf);
      settle();
    }, afterMs + ms + 200);
    return () => {
      window.clearTimeout(begin);
      window.clearTimeout(sure);
      cancelAnimationFrame(raf);
    };
  }, [target, afterMs, ms, handReady]);
  return shown;
}

export function KTotal({
  headline,
  label,
  sar,
  minus = false,
  plus = false,
  unit = "ريال",
  size = "figure",
  sub,
  children,
  testId,
  busy = false,
  countAfterMs,
}: {
  /** 18 Nov 2026 (Design addendum §1, state B): a sentence above the figure, 26 px white, with its icon. */
  headline?: ReactNode;
  label: string;
  sar: number | null;
  minus?: boolean;
  /** 18 Nov 2026 (Head of Product's «+» rule): a difference against what he has now carries «+»; a total never does. */
  plus?: boolean;
  unit?: string;
  /** figure: 32 px (the member home); total: 40 px (the result only). */
  size?: "figure" | "total";
  sub?: ReactNode;
  children?: ReactNode;
  testId?: string;
  busy?: boolean;
  /** 18 Nov 2026 (Design board 7): the figure counts up once, starting this long after the panel appears (when the
   * hand's last card has landed). Still for visitors who ask for less motion. */
  countAfterMs?: number;
}) {
  const count = useKCount(sar, countAfterMs);
  // «النقش» (the redesign, 19 Nov 2026): inside a result, the total's panel carries the seal his own numbers cut.
  const sealSpend = useContext(SealSpend);
  const sealed = size === "total" && sar != null && sealSpend != null;
  return (
    <div className={cx("k k-panel", sealed && "k-panel--sealed")} aria-live="polite" aria-busy={busy || count.counting}>
      {sealed ? <Seal className="k-panel-seal" monthly={sealSpend} back={Math.abs(sar)} shimmer={false} drift={false} /> : null}
      {headline ? <p className="k-total-headline">{headline}</p> : null}
      {label ? <p className="k-total-label">{label}</p> : null}
      <p className={cx("k-total-figure", size === "total" && "is-total", minus && "is-minus")}>
        <span data-testid={testId} dir={plus && sar != null ? "ltr" : undefined} className={count.waiting ? "k-total-wait" : undefined}>
          {count.value == null ? "…" : `${plus ? "+" : ""}${kNum(Math.abs(count.value))}`}
        </span>
        <small>{unit}</small>
      </p>
      {sub ? <p className="k-total-sub">{sub}</p> : null}
      {children}
    </div>
  );
}

// ------------------------------------------------------------------ 4. Card row

/** A card's picture when there is no catalogue card at hand: the image, or a bank-colour block with its name. */
export function KCardPicture({ imageUrl, color, name }: { imageUrl?: string | null; color?: string | null; name: string }) {
  const [failed, setFailed] = useState(false);
  if (imageUrl && !failed) return <img src={imageUrl} alt="" loading="lazy" decoding="async" onError={() => setFailed(true)} />;
  return (
    <span className="k-cardpic-block" style={{ "--k-cardpic": color ?? "var(--k-panel)" } as CSSProperties}>
      {name}
    </span>
  );
}

export interface KRole {
  icon?: ReactNode;
  label: string;
  /** Where to pay with it: «البقالة والمطاعم». */
  use?: string;
}

/**
 * One card, one layout in three sizes: compact (lists, the home, «بطاقاتك الثانية هنا»), standard («بطاقتك الأفضل
 * هنا»), full (the result). The picture, the name and the bank, the role when it is in the wallet, one money line,
 * one action.
 */
export function KCardRow({
  art,
  name,
  tag,
  bank,
  role,
  money,
  action,
  size = "compact",
  framed = false,
  as = "li",
  testId,
}: {
  art: ReactNode;
  name: string;
  /** 18 Nov 2026 (Design addendum §2): «معك» on a card he holds, «نقترح» on one the suggested wallet adds. */
  tag?: string;
  bank?: string;
  role?: KRole | null;
  money?: ReactNode;
  action?: ReactNode;
  /** short (18 Nov 2026, Design board 7): the result's rows. The picture, the label, the name, «<bank> · <job>» on one
   * line, then the figure and the action on one line. */
  size?: "compact" | "standard" | "full" | "short";
  framed?: boolean;
  /** label: the whole row picks its checkbox (the cards he holds). */
  as?: "li" | "div" | "label";
  testId?: string;
}) {
  const Tag = as;
  if (size === "short") {
    const meta = [bank, role?.label].filter(Boolean).join(" · ");
    return (
      <Tag className={cx("k k-cardrow", "k-cardrow--short", framed && "k-cardrow--framed")} data-testid={testId}>
        <span className="k-cardrow-art" aria-hidden>
          {art}
        </span>
        <div className="k-cardrow-main">
          {tag ? <KLabel>{tag}</KLabel> : null}
          <b className="k-cardrow-name">{name}</b>
          {meta ? (
            <span className="k-cardrow-meta">
              {role?.icon}
              <span>{meta}</span>
            </span>
          ) : null}
        </div>
        {money || action ? (
          <div className="k-cardrow-foot">
            {money ? <p className="k-moneyline">{money}</p> : null}
            {action}
          </div>
        ) : null}
      </Tag>
    );
  }
  return (
    <Tag className={cx("k k-cardrow", `k-cardrow--${size}`, framed && "k-cardrow--framed")} data-testid={testId}>
      <span className="k-cardrow-art" aria-hidden>
        {art}
      </span>
      <div className="k-cardrow-main">
        {tag ? <KLabel>{tag}</KLabel> : null}
        <b className="k-cardrow-name">{name}</b>
        {bank ? <span className="k-cardrow-bank">{bank}</span> : null}
        {role ? (
          <span className="k-cardrow-role">
            {role.icon}
            {role.label}
          </span>
        ) : null}
        {role?.use ? <span className="k-cardrow-use">استخدمها في: {role.use}</span> : null}
        {money ? <p className="k-moneyline">{money}</p> : null}
      </div>
      {action ? <div className="k-cardrow-action">{action}</div> : null}
    </Tag>
  );
}

// ------------------------------------------------------------------ 4b. The hand (the result opens on the cards)

/** One card in the hand: its picture, and «معك» or «نقترح» only when the hand mixes the two. */
export interface KHandCard {
  key: string | number;
  art: ReactNode;
  tag?: string;
}

/** The time the hand takes to land, so the panel's figure can count up after it. */
export const handLandsMs = (cards: number): number => (cards > 0 ? 350 + 150 * (Math.min(cards, 3) - 1) : 0);

/** The longest the hand waits for its cards' photos before it lands anyway, on its drawn faces. */
const HAND_PHOTOS_MS = 900;

/** Whether the hand has its photos and is landing: null outside a KReveal. The panel's count-up waits for it. */
const KRevealReady = createContext<boolean | null>(null);

/**
 * Design board 7 (18 Nov 2026), Nasser's yes: the result opens on the cards. Up to three cards fanned like a hand, the
 * top of it above the panel's edge; they arrive one by one, then the figure counts up. Screen readers skip the hand,
 * because the rows carry the same cards. Nothing moves for visitors who ask for less motion.
 *
 * The cards land only once their photos are in (at most HAND_PHOTOS_MS), so the hand never flies in on the drawn
 * stand-in faces and then swaps to the photos mid-moment.
 */
export function KReveal({ cards, reserve = false, children }: { cards: KHandCard[]; reserve?: boolean; children: ReactNode }) {
  const shown = cards.slice(0, 3);
  const handRef = useRef<HTMLDivElement>(null);
  const handKey = shown.map((c) => c.key).join("|");
  // Ready for these cards, so a new hand is never shown for a frame before it starts waiting.
  const [readyKey, setReadyKey] = useState<string | null>(null);
  const ready = readyKey === handKey;
  useEffect(() => {
    const hand = handRef.current;
    if (!hand) return;
    let done = false;
    let raf = 0;
    const go = () => {
      if (done) return;
      done = true;
      // Two frames: the card's own onLoad has swapped the stand-in face for the photo before the hand shows.
      raf = requestAnimationFrame(() => {
        raf = requestAnimationFrame(() => setReadyKey(handKey));
      });
    };
    const photos = Array.from(hand.querySelectorAll("img"));
    const loaded = photos.map((img) =>
      img.complete
        ? Promise.resolve()
        : new Promise<void>((resolve) => {
            img.addEventListener("load", () => resolve(), { once: true });
            img.addEventListener("error", () => resolve(), { once: true });
          }),
    );
    const cap = window.setTimeout(go, HAND_PHOTOS_MS);
    void Promise.all(loaded).then(go);
    return () => {
      done = true;
      window.clearTimeout(cap);
      cancelAnimationFrame(raf);
    };
  }, [handKey]);
  // While the result loads, the hand's place is kept empty, so the panel doesn't jump when the cards arrive.
  if (shown.length === 0 && !reserve) return <>{children}</>;
  const tags = shown.some((c) => c.tag);
  return (
    <div className={cx("k k-reveal", tags && "k-reveal--tags")} data-testid={shown.length > 0 ? "wallet-reveal" : undefined} data-hand-ready={ready && shown.length > 0 ? "" : undefined}>
      <div ref={handRef} className={cx("k-hand", !ready && "k-hand--wait")} data-n={Math.max(1, shown.length)} aria-hidden>
        {shown.map((c, i) => (
          <span key={c.key} className="k-hand-card" style={{ "--k-i": i } as CSSProperties}>
            <span className="k-hand-pic">{c.art}</span>
            {c.tag ? <span className="k-hand-tag">{c.tag}</span> : null}
          </span>
        ))}
      </div>
      <KRevealReady.Provider value={ready}>{children}</KRevealReady.Provider>
    </div>
  );
}

// ------------------------------------------------------------------ 5. Offer row

/** A shop's or merchant's picture, or its first letter on a square tile (never an empty tile). */
export function KPic({ src, name, small = false }: { src?: string | null; name: string; small?: boolean }) {
  const [failed, setFailed] = useState(false);
  const letter = Array.from(name.trim().replace(/^ال(?=.{2,})/, ""))[0] ?? "";
  return (
    <span className={cx("k-pic", small && "k-pic--small")} aria-hidden>
      {src && !failed ? <img src={src} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setFailed(true)} /> : letter}
    </span>
  );
}

/** The offer's words with its figure (a percent or riyals) in green; the percent goes first when the words have none. */
function offerWords(title: string, pct: number | null): ReactNode {
  const m = title.match(/\d[\d,.]*\s?(%|٪|ريال)/);
  if (m && m.index != null) {
    return (
      <>
        {title.slice(0, m.index)}
        <span className="k-money k-money--back">{m[0]}</span>
        {title.slice(m.index + m[0].length)}
      </>
    );
  }
  return pct != null ? (
    <>
      <span className="k-money k-money--back">{formatPercent(pct)}</span> {title}
    </>
  ) : (
    title
  );
}

/**
 * One bank offer: the logo or a letter tile, the merchant, the offer with its figure in green, one line with the
 * card or bank, «لين <date>» and «حسب شروط البنك», and «افتح العرض» written out on every screen.
 */
export function KOfferRow({
  offer: o,
  today,
  who,
  where,
  soft = false,
  extra,
  onOpen,
}: {
  offer: Pick<BankOffer, "id" | "merchantAr" | "titleAr" | "pct" | "endsAt" | "url" | "imageUrl" | "bankSlug">;
  today: string;
  /** The card or the bank the offer runs on. */
  who?: string | null;
  where: string;
  soft?: boolean;
  /** More terms on the same line: the country, «بالبطاقة نفسها», the code. */
  extra?: ReactNode;
  /** A page's own count of the open, beside «offer_click». */
  onOpen?: () => void;
}) {
  const left = daysLeft(o.endsAt, today);
  return (
    <li className={cx("k k-offer", soft && "k-offer--soft")} data-testid={`offer-${o.id}`}>
      <KPic src={o.imageUrl} name={o.merchantAr} />
      <div className="k-offer-main">
        <b className="k-offer-merchant">{o.merchantAr}</b>
        <p className="k-offer-title">{offerWords(o.titleAr, o.pct)}</p>
        <p className="k-offer-meta">
          {who ? <span>{who}</span> : null}
          {left <= 0 ? <KLabel warning>ينتهي اليوم</KLabel> : <span>لين {formatDate(o.endsAt)}</span>}
          {extra}
          <span>حسب شروط البنك</span>
        </p>
      </div>
      <a
        className="k k-btn k-btn--secondary k-btn--row k-offer-go"
        href={o.url}
        target="_blank"
        rel="noopener"
        aria-label={`افتح العرض: ${o.merchantAr}، عند البنك`}
        onClick={() => {
          onOpen?.();
          trackEvent("offer_click", { offer: o.id, bank: o.bankSlug, where });
        }}
      >
        افتح العرض <ExternalLink aria-hidden />
      </a>
    </li>
  );
}

// ------------------------------------------------------------------ 6. Store chip

/** The card to pay with at a store, as a store chip shows it: its small picture and short name. */
export interface KStoreCard {
  nameAr: string;
  imageUrl?: string | null;
  color?: string | null;
}

/**
 * A store: the logo or a letter tile and the name; with a wallet, the card to pay with there, on one line: its small
 * picture and short name, cut with «…» (Design, 18 Nov 2026). One tap to its page.
 */
export function KStoreChip({ slug, nameAr, imageUrl, card, onClick, testId }: { slug: string; nameAr: string; imageUrl?: string | null; card?: KStoreCard | null; onClick?: () => void; testId?: string }) {
  return (
    <li>
      <Link href={`/shops/${slug}`} className="k k-store" onClick={onClick} data-testid={testId}>
        <KPic src={imageUrl} name={nameAr} small />
        <span className="k-store-text">
          <span className="k-store-name">{nameAr}</span>
          {card ? (
            <span className="k-store-card">
              <span className="k-store-cardpic" aria-hidden>
                <KCardPicture imageUrl={card.imageUrl} color={card.color} name="" />
              </span>
              <span className="sr-only">ادفع بـ</span>
              <span className="k-store-cardname">{card.nameAr}</span>
            </span>
          ) : null}
        </span>
      </Link>
    </li>
  );
}

/** The search box beside the store chips: 50 px, 14 corners. */
export function KSearch({ value, onChange, placeholder, label, testId }: { value: string; onChange: (v: string) => void; placeholder: string; label: string; testId?: string }) {
  return (
    <label className="k k-input">
      <Search aria-hidden />
      <input type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={label} data-testid={testId} />
    </label>
  );
}

// ------------------------------------------------------------------ 7. Page header

export interface KCrumb {
  label: string;
  href?: string;
}

/**
 * Breadcrumb, title (26), one line, and the personal strip («حسب صرفك: 8,000 ريال بالشهر») wherever the figures on the
 * page depend on spend.
 */
export function KPageHeader({
  crumbs = [],
  back,
  title,
  titleId,
  pic,
  line,
  spend,
  children,
  crumbsWide = false,
}: {
  crumbs?: KCrumb[];
  /** Menu pages (the result, /offers, /cards): the trail shows on computers only; on phones the menu bar says where you are. */
  crumbsWide?: boolean;
  /** One way back instead of a trail: «المتاجر». */
  back?: KCrumb;
  title: ReactNode;
  titleId?: string;
  /** A picture before the title: a store's logo or letter tile. */
  pic?: ReactNode;
  line?: ReactNode;
  spend?: { total: number; edit?: () => void; href?: string; testId?: string } | null;
  children?: ReactNode;
}) {
  return (
    <div className="k k-head">
      {back?.href ? (
        <nav className="k-crumbs" aria-label="رجوع">
          <Link href={back.href}>
            <ArrowRight aria-hidden />
            {back.label}
          </Link>
        </nav>
      ) : crumbs.length > 0 ? (
        <nav className={crumbsWide ? "k-crumbs k-crumbs--wide" : "k-crumbs"} aria-label="مسار الصفحة">
          {crumbs.map((c, i) => (
            <span key={c.label} className="k-row">
              {i > 0 ? <ChevronLeft aria-hidden /> : null}
              {c.href ? <Link href={c.href}>{c.label}</Link> : <span aria-current="page">{c.label}</span>}
            </span>
          ))}
        </nav>
      ) : null}
      {pic ? (
        <div className="k-head-title">
          {pic}
          <h1 className="k-title" id={titleId}>
            {title}
          </h1>
        </div>
      ) : (
        <h1 className="k-title" id={titleId}>
          {title}
        </h1>
      )}
      {line ? <p className="k-head-line">{line}</p> : null}
      {spend ? (
        <p className="k-strip" data-testid={spend.testId}>
          <span>
            حسب صرفك: <KMoney sar={spend.total} per="month" back={false} />
          </span>
          <KButton variant="link" onClick={spend.edit} href={spend.href}>
            عدّل
          </KButton>
        </p>
      ) : null}
      {children}
    </div>
  );
}

// ------------------------------------------------------------------ 8. Label

/** «تقدير», «مثال», «قريباً», «مُموّل»: one neutral pill. Red only for a real warning («ينتهي اليوم», errors). */
export function KLabel({ children, warning = false }: { children: ReactNode; warning?: boolean }) {
  return <span className={cx("k k-label", warning && "k-label--warning")}>{children}</span>;
}

/** The step count with «رجوع», and a 3-part progress bar in the action colour. */
export function KSteps({ step, of = 3, onBack, backTestId }: { step: number; of?: number; onBack?: () => void; backTestId?: string }) {
  return (
    <div className="k k-stack">
      <div className="k-steps">
        <span>
          {step + 1} من {of}
        </span>
        {onBack ? (
          <KButton variant="link" onClick={onBack} testId={backTestId}>
            رجوع
          </KButton>
        ) : null}
      </div>
      <ol className="k-progress" aria-hidden>
        {Array.from({ length: of }, (_, i) => (
          <li key={i} className={i <= step ? "is-on" : undefined} />
        ))}
      </ol>
    </div>
  );
}

/** A bottom sheet: a title, one line, a scrolling body, and its action at the foot. */
export function KSheet({ open, onOpenChange, title, line, children, foot }: { open: boolean; onOpenChange: (v: boolean) => void; title: string; line?: string; children: ReactNode; foot?: ReactNode }) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="k k-sheet" dir="rtl">
        <SheetTitle className="k-section-title">{title}</SheetTitle>
        {line ? <SheetDescription className="k-text-2">{line}</SheetDescription> : null}
        <div className="k-sheet-body">{children}</div>
        {foot ? <div className="k-sheet-foot">{foot}</div> : null}
      </SheetContent>
    </Sheet>
  );
}

// ------------------------------------------------------------------ 9. Fixed bars

/**
 * A page's one action fixed at the bottom (focus mode, where the menu bar is hidden). The page then ends above it
 * (kit.css: the fixed-bar rule), so it never covers what is under it.
 */
export function KBar({ children }: { children: ReactNode }) {
  return <div className="k k-bar">{children}</div>;
}
