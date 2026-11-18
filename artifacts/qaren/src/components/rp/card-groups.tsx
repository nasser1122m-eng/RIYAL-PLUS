import type { MouseEvent } from "react";
import { Link } from "wouter";
import { BadgePercent, Banknote, CreditCard as CardIcon, Plane, Sparkles, type LucideIcon } from "lucide-react";
import type { CreditCard } from "@workspace/api-client-react";
import { groupCards, type CardGroup, type CardGroupKey } from "@/lib/card-groups";
import { CardMini } from "./card-mini";
import "./card-groups.css";
import { COUNT, countAr } from "@/lib/names";

/** A row shows the group's top four; «شوف الكل» is the way to the rest. */
const ROW_LIMIT = 4;

/** Each group gets its own icon and hue (see card-groups.css), so the five rows read apart at a glance. */
const GROUP_ICON: Record<CardGroupKey, LucideIcon> = { cashback: Banknote, points: Sparkles, miles: Plane, no_fee: BadgePercent, basic: CardIcon };

/**
 * «كل البطاقات — مرتبة»: five horizontally scrolling rows, each headed by its count and the criterion it is
 * sorted by. A card appears in every group it qualifies for; «شوف الكل» opens the group's full list.
 */
export function CardGroups({
  cards,
  onCardClick,
  hrefFor,
}: {
  cards: CreditCard[];
  /** From `useCardOpener().linkClick`: opens the bottom sheet on phones instead of following the link. */
  onCardClick?: (card: CreditCard) => (e: MouseEvent<HTMLAnchorElement>) => void;
  /** The «شوف الكل» target of a group (`/cards?group=cashback`). */
  hrefFor: (group: CardGroup) => string;
}) {
  const groups = groupCards(cards).filter((g) => g.cards.length > 0);
  return (
    <div className="cg-list" data-testid="card-groups">
      {groups.map(({ group, cards: members }) => (
        <section key={group.key} className="cg" aria-labelledby={`cg-${group.key}`} data-testid={`card-group-${group.key}`}>
          <div className="cg-head">
            <h3 id={`cg-${group.key}`} className={`cg-title cg-title--${group.key}`}>
              <span className="cg-tag"><GroupIcon icon={GROUP_ICON[group.key]} />{group.title}</span>
              <small>{countAr(members.length, COUNT.card)} · {group.criterion}</small>
            </h3>
            <Link href={hrefFor(group)} className="cg-all" data-testid={`link-group-all-${group.key}`} aria-label={`شوف كل بطاقات ${group.title}`}>
              شوف الكل ←
            </Link>
          </div>
          <div className="cg-row" role="list" aria-label={group.title}>
            {members.slice(0, ROW_LIMIT).map((card) => (
              <div role="listitem" key={card.id} className="cg-item">
                <CardMini card={card} figure={group.pill(card)} onClick={onCardClick?.(card)} />
              </div>
            ))}
            {members.length > ROW_LIMIT && (
              <Link href={hrefFor(group)} className="cg-more" role="listitem" aria-label={`شوف كل بطاقات ${group.title}`}>
                <b>+{members.length - ROW_LIMIT}</b>بطاقة زيادة<span>شوف الكل ←</span>
              </Link>
            )}
          </div>
        </section>
      ))}
    </div>
  );
}

function GroupIcon({ icon: Icon }: { icon: LucideIcon }) {
  return <Icon size={18} aria-hidden strokeWidth={2.25} />;
}
