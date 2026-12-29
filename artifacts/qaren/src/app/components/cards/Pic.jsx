import { cn } from "@/app/lib/utils";

/** The card's own picture; a card the catalogue has no picture for shows its bank's colour. */
export default function Pic({ card, className }) {
  if (card.image) return <img src={card.image} alt={`صورة ${card.name}`} loading="lazy" className={cn("w-auto rounded-[7px]", className)} />;
  return <span aria-hidden="true" className={cn("inline-block aspect-[520/328] rounded-[7px]", className)} style={{ background: `linear-gradient(135deg, ${card.color} 0%, ${card.color}b3 100%)` }} />;
}
