import { useEffect, useId, useRef, useState, type MutableRefObject, type ReactNode } from "react";
import { Link } from "wouter";
import { ArrowDown, ArrowUp, ArrowUpDown, Award, BadgeCheck, ChevronDown, ExternalLink } from "lucide-react";
import type { CardEligibility, CreditCard } from "@workspace/api-client-react";
import { formatSAR } from "@/lib/format";
import { rewardSummary } from "@/lib/card-reward";
import { cardApplyTarget, trackCardApplyClick, type ApplySource } from "@/lib/apply-link";
import { FavoriteButton } from "@/components/shared/favorite-button";
import { CardRender, TrustLine } from "./primitives";
import { CardPointsChip } from "./points";
import { QualifyMark } from "./qualify";
import { CardValue } from "./value";
import { EarnDetails, OpinionDetails, SpecDetails, annualFeeFact, fxFeeText, hasOpinion, loungeText } from "./product-row";
import "./product-row.css";
import "./card-line.css";
import { liveWelcome } from "@/lib/welcome-bonus";

const NA = "غير معلن";

/** Column names, shared by the desktop header row and each cell's own label (phones, screen readers). */
const COLS = {
  card: "البطاقة",
  best: "الأفضل لـ…",
  fee: "الرسوم السنوية",
  reward: "المكافآت",
  offer: "العرض الترحيبي",
} as const;

/** Header columns that reorder the list, and the existing `sort` value each one sets (one direction each). */
const SORT_COLS = {
  fee: { sort: "lowest_fee", dir: "ascending", hint: "الأقل رسوماً أولاً" },
  reward: { sort: "cashback", dir: "descending", hint: "الأعلى كاش باك أولاً" },
} as const;

export type CardTableSort = {
  /** The list's current `sort` query value. */
  value: string;
  /** The list's default sort: clicking the active column header returns to it. */
  fallback: string;
  onChange: (sort: string) => void;
  /**
   * The header column last used to sort. The table unmounts while the new order loads, so that header takes focus
   * back once it renders again (then the ref clears, so later reloads never steal focus).
   */
  focusRef?: MutableRefObject<string | null>;
};

function SortHeader({ col, sort }: { col: keyof typeof SORT_COLS; sort: CardTableSort }) {
  const { sort: key, dir, hint } = SORT_COLS[col];
  const active = sort.value === key;
  const Icon = active ? (dir === "ascending" ? ArrowUp : ArrowDown) : ArrowUpDown;
  const buttonRef = useRef<HTMLButtonElement>(null);
  const { focusRef } = sort;
  useEffect(() => {
    if (focusRef?.current !== col) return;
    focusRef.current = null;
    buttonRef.current?.focus();
  }, [focusRef, col, sort.value]);
  return (
    <span role="columnheader" aria-sort={active ? dir : "none"}>
      <button
        ref={buttonRef}
        type="button"
        className={`cl-sort${active ? " is-active" : ""}`}
        data-testid={`button-sort-${col}`}
        aria-label={active ? `${COLS[col]}: مرتّبة ${hint}. اضغط للعودة إلى الترتيب الافتراضي` : `${COLS[col]}: رتّب ${hint}`}
        title={active ? "العودة إلى الترتيب الافتراضي" : `رتّب: ${hint}`}
        onClick={() => {
          if (focusRef) focusRef.current = col;
          sort.onChange(active ? sort.fallback : key);
        }}
      >
        <span>{COLS[col]}</span>
        <Icon size={16} aria-hidden />
      </button>
    </span>
  );
}

/**
 * Compact cards table (DESIGN.md §3.3b): a desktop header row over compact lines. On narrow containers the
 * header hides and every line becomes a stacked mini-card whose cells carry their own labels.
 * With `sort`, the fee and reward headers are sort buttons on the list's `sort` value (phones keep the toolbar select).
 */
export function CardTable({ children, testId, label, sort }: { children: ReactNode; testId?: string; label: string; sort?: CardTableSort }) {
  return (
    <div className="cl-table" data-testid={testId} role="group" aria-label={label}>
      {sort ? (
        // A one-row header table so the sort buttons can carry aria-sort; the lines below keep their own cell labels.
        <div className="cl-headrow" role="table" aria-label="رتّب الجدول حسب العمود">
          <div className="cl-headcells" role="row">
            <span role="columnheader">{COLS.card}</span>
            <span role="columnheader">{COLS.best}</span>
            <SortHeader col="fee" sort={sort} />
            <SortHeader col="reward" sort={sort} />
            <span role="columnheader">{COLS.offer}</span>
            <span role="columnheader"><span className="sr-only">التقديم</span></span>
            <span role="columnheader"><span className="sr-only">كل التفاصيل</span></span>
          </div>
        </div>
      ) : (
        <div className="cl-headrow" aria-hidden>
          <div className="cl-headcells">
            <span>{COLS.card}</span>
            <span>{COLS.best}</span>
            <span>{COLS.fee}</span>
            <span>{COLS.reward}</span>
            <span>{COLS.offer}</span>
            <span />
            <span />
          </div>
        </div>
      )}
      {children}
    </div>
  );
}

/**
 * One compact card line: art + name, «الأفضل لـ…», annual fee, reward range, welcome offer and «قدّم الآن».
 * «التفاصيل» opens everything the large product row shows, in place. An award winner gets a ribbon row on top.
 */
export function CardLine({
  card,
  ribbon,
  bestFor,
  pick,
  lead,
  featured = false,
  artTestId,
  qualification,
  isCompared,
  onCompareToggle,
  headingLevel = 3,
  applySource = "cards_list",
}: {
  card: CreditCard;
  /** «أفضل بطاقة للمطاعم — أكتوبر 2026»: only for «اختيارات ريال+» winners on the unfiltered «الأفضل» list. */
  ribbon?: string;
  /** Short «الأفضل لـ…» line of the card's award. */
  bestFor?: string;
  /** Leader label of a scoped list («الأعلى قيمة في هذه النتائج — …»). */
  pick?: string;
  /** One sentence under the leader label (why it leads, with the calculator link). */
  lead?: ReactNode;
  featured?: boolean;
  artTestId?: string;
  qualification?: CardEligibility | null;
  isCompared?: boolean;
  onCompareToggle?: (id: number, checked: boolean) => void;
  headingLevel?: 2 | 3;
  applySource?: ApplySource;
}) {
  const [open, setOpen] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const uid = useId();
  const panelId = `cl-panel-${card.id}${uid.replace(/:/g, "")}`;
  const titleId = `cl-title-${card.id}${uid.replace(/:/g, "")}`;
  const href = `/cards/${card.slug}`;
  const apply = cardApplyTarget(card);
  const fee = annualFeeFact(card);
  const reward = rewardSummary(card);
  const Heading = headingLevel === 2 ? "h2" : "h3";
  const value = card.milesProgram ? "خارج ترتيب الريالات" : <CardValue cardId={card.id} />;
  const close = () => {
    setOpen(false);
    // The bottom «أخفِ التفاصيل» disappears with the panel, so focus goes back to the line's own toggle.
    toggleRef.current?.focus();
  };

  return (
    <div className={`cl-item${ribbon ? " has-ribbon" : ""}`}>
      {ribbon && (
        <p className="cl-ribbon" data-testid={`text-row-ribbon-${card.id}`}>
          <span className="cl-flag" aria-hidden><Award size={16} /></span>
          <span>{ribbon}</span>
        </p>
      )}
      <article
        data-testid={`card-row-${card.id}`}
        className={`cl${featured ? " is-featured" : ""}${open ? " is-open" : ""}`}
        aria-labelledby={titleId}
      >
        {(pick || lead) && (
          <div className="cl-pickrow">
            {pick && <span className="pr-pick"><BadgeCheck size={16} aria-hidden />{pick}</span>}
            {lead && <p className="cl-lead">{lead}</p>}
          </div>
        )}
        <div className="cl-main">
          <div className="cl-card">
            <Link href={href} aria-label={card.nameAr} tabIndex={-1} className="cl-art pr-art" data-testid={artTestId}>
              <CardRender
                size="sm"
                color={card.cardArtColor}
                bankName={card.bank.nameAr} bank={card.bank}
                cardName={card.nameAr}
                imageUrl={card.imageUrl}
                network={card.network}
                tier={card.tier}
                className="rp-card-art"
              />
            </Link>
            <div className="cl-id">
              <Heading id={titleId}>
                <Link href={href} data-testid={`link-card-${card.id}`}>{card.nameAr}</Link>
              </Heading>
              <p>{card.bank.nameAr}</p>
              <QualifyMark q={qualification} />
            </div>
          </div>

          <div className="cl-cell cl-best">
            <span className="cl-label">{COLS.best}</span>
            {bestFor ? (
              <p className="cl-bestfor" data-testid={`text-best-for-${card.id}`}><BadgeCheck size={16} aria-hidden />{bestFor}</p>
            ) : (
              <p className={reward.type ? "cl-kind" : "cl-kind is-na"}>{reward.type || NA}</p>
            )}
            <CardPointsChip cardId={card.id} className="cl-points" />
          </div>

          <div className="cl-cell cl-fee">
            <span className="cl-label">{COLS.fee}</span>
            <b className={fee.value === NA ? "is-na" : undefined}><bdi>{fee.value}</bdi></b>
            {fee.sub && <small>{fee.sub}</small>}
          </div>

          <div className="cl-cell cl-reward" data-testid={`text-reward-${card.id}`}>
            <span className="cl-label">{COLS.reward}</span>
            <b className={reward.value ? undefined : "is-na"}>{reward.value ? <bdi dir="auto">{reward.value}</bdi> : NA}</b>
            {reward.type && <small>{reward.type}</small>}
          </div>

          <div className="cl-cell cl-offer">
            <span className="cl-label">{COLS.offer}</span>
            <p className={liveWelcome(card.welcomeBonusAr) ? "cl-offer-text" : "cl-offer-text is-na"}>{liveWelcome(card.welcomeBonusAr) || NA}</p>
          </div>

          <div className="cl-cta">
            <a
              data-testid={`link-apply-card-${card.id}`}
              href={apply?.href}
              target="_blank"
              rel="noopener"
              aria-disabled={!apply}
              onClick={apply ? () => trackCardApplyClick(card, applySource, "apply", apply.destination) : undefined}
              className={`btn-primary cl-apply ${!apply ? "pointer-events-none opacity-50" : ""}`}
            >
              قدّم الآن <ExternalLink size={16} aria-hidden />
            </a>
            <span className="cl-site" data-testid={`text-apply-site-${card.id}`}>على موقع <bdi>{apply?.siteLabel ?? (card.bank.shortNameAr || card.bank.nameAr)}</bdi></span>
          </div>
          <div className="cl-actions">
            <div className="cl-tools">
              {onCompareToggle && (
                <label className={`pr-compare cl-compare${isCompared ? " is-on" : ""}`}>
                  <input
                    type="checkbox"
                    data-testid={`button-compare-card-${card.id}`}
                    checked={!!isCompared}
                    onChange={(e) => onCompareToggle(card.id, e.target.checked)}
                  />
                  {isCompared ? "مضافة للمقارنة" : "أضف للمقارنة"}
                </label>
              )}
              <FavoriteButton entityType="card" entityId={card.id} className="pr-fav cl-fav" />
            </div>
          </div>
          <div className="cl-more">
            <button
              type="button"
              ref={toggleRef}
              className="cl-toggle"
              aria-expanded={open}
              aria-controls={panelId}
              aria-label={open ? `أخفِ تفاصيل ${card.nameAr}` : `اعرض كل تفاصيل ${card.nameAr}`}
              title={open ? "أخفِ التفاصيل" : "كل التفاصيل"}
              onClick={() => setOpen((v) => !v)}
              data-testid={`button-card-more-${card.id}`}
            >
              <span className="cl-toggle-text">{open ? "أخفِ التفاصيل" : "كل التفاصيل"}</span>
              <ChevronDown size={22} aria-hidden className="cl-chev" />
            </button>
          </div>
        </div>

        <div id={panelId} className="cl-panel" hidden={!open} data-testid={`panel-card-details-${card.id}`}>
          <dl className="cl-facts">
            <div><dt>المكافأة الترحيبية</dt><dd className={liveWelcome(card.welcomeBonusAr) ? undefined : "is-na"}>{liveWelcome(card.welcomeBonusAr) || NA}</dd></div>
            <div><dt>الحد الأدنى للراتب</dt><dd className={card.minSalary == null ? "is-na" : undefined}><bdi>{card.minSalary == null ? NA : formatSAR(card.minSalary)}</bdi></dd></div>
            <div><dt>رسوم العملة برا</dt><dd><bdi>{fxFeeText(card)}</bdi></dd></div>
            <div><dt>صالات المطارات</dt><dd>{loungeText(card)}</dd></div>
            <div><dt>ترجع لك</dt><dd>{value}</dd></div>
          </dl>
          <div className="cl-sections">
            <section className="cl-section">
              <h4>تفاصيل المكافآت</h4>
              <EarnDetails card={card} />
            </section>
            <section className="cl-section">
              <h4 data-testid={`button-card-details-${card.id}`}>تفاصيل البطاقة</h4>
              <SpecDetails card={card} />
            </section>
            {hasOpinion(card) && (
              <section className="cl-section">
                <h4>اسأل ريال+ عن البطاقة</h4>
                <OpinionDetails card={card} />
              </section>
            )}
          </div>
          <div className="cl-panel-end">
            <TrustLine updatedAt={card.updatedAt} source={card.source} sourceUrl={card.sourceUrl || card.bank.website} />
            <div className="cl-panel-links">
              <Link href={href} data-testid={`link-card-details-${card.id}`} className="pr-cta-link">التفاصيل الكاملة</Link>
              <button type="button" className="cl-close" onClick={close} data-testid={`button-card-less-${card.id}`}>أخفِ التفاصيل</button>
            </div>
          </div>
        </div>
      </article>
    </div>
  );
}
