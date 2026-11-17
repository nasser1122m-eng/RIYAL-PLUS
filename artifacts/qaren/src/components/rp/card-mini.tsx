import type { MouseEvent } from "react";
import type { CreditCard } from "@workspace/api-client-react";
import { CardTile } from "./card-tile";
import "./card-groups.css";

/**
 * Card of a catalogue group row (four per row) and of a card page's alternatives: the one card box everywhere,
 * with the group's figure as a tag on the art panel. `onClick` (from `useCardOpener().linkClick`) may swap the
 * link for the bottom sheet on phones.
 */
export function CardMini({
  card,
  figure,
  facts,
  onClick,
}: {
  card: CreditCard;
  /** The group's one figure, e.g. «1,935 ريال/سنة» or «ميل لكل 3 ريال». */
  figure: string;
  /** Replaces the default facts, e.g. [["مقارنة بهذي", "أقل بـ285 ريال"], …] on a card page. */
  facts?: [label: string, value: string][];
  onClick?: (e: MouseEvent<HTMLAnchorElement>) => void;
}) {
  return (
    <div className="cm">
      <CardTile card={card} figure={figure} facts={facts} onLinkClick={onClick} compare={false} />
    </div>
  );
}
