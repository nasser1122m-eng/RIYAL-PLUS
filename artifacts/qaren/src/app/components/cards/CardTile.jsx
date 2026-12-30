import { Pencil } from "lucide-react";
import { Image } from "@/app/components/ui/image";
import { CATEGORIES } from "@/app/lib/categories";
import { money } from "@/app/lib/format";
import { cn } from "@/app/lib/utils";

const NETWORK_LABEL = { mada: "mada", visa: "VISA", mastercard: "Mastercard", amex: "Amex" };

export default function CardTile({ card, onEdit }) {
  const rates = CATEGORIES.map((category) => ({
    label: category.label,
    rate: Number(card[`reward_${category.key}`] || 0),
  }))
    .filter((entry) => entry.rate > 0)
    .sort((a, b) => b.rate - a.rate);

  const fee = Number(card.annual_fee || 0);
  // 31 Dec 2026: a card whose bank publishes no yearly fee is not «بدون رسوم».
  const feeKnown = card.fee_known !== false;
  const accent = card.color || "#F36B4F";

  return (
    <article className="panel group flex flex-col p-3.5 transition-shadow duration-300 hover:shadow-[0_18px_44px_rgba(56,45,54,0.14)]">
      <div className="relative overflow-hidden rounded-[20px] bg-ink/[0.05] ring-1 ring-inset ring-ink/10">
        {card.image_url ? (
          <Image
            src={card.image_url}
            alt={card.name}
            className="aspect-[520/328] w-full transition-transform duration-500 group-hover:scale-[1.03]"
          />
        ) : (
          <div
            className="flex aspect-[520/328] flex-col justify-between p-4 text-white"
            style={{ background: `linear-gradient(135deg, ${accent} 0%, ${accent}b3 100%)` }}
          >
            <div>
              <p className="text-[15px] font-extrabold leading-tight">{card.name}</p>
              <p className="mt-0.5 text-[13px] text-white/75">{card.issuer}</p>
            </div>
            <span className="h-5 w-8 rounded-[4px] bg-white/35" />
          </div>
        )}
        <span className="absolute left-2.5 top-2.5 rounded-full bg-white/92 px-2 py-0.5 text-[13px] font-extrabold uppercase tracking-[0.06em] text-ink shadow-[0_2px_8px_rgba(56,45,54,0.18)] backdrop-blur">
          {NETWORK_LABEL[card.network] || "card"}
        </span>
      </div>

      <div className="mt-3 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="line-clamp-2 text-[15px] font-extrabold leading-[1.5] text-ink">{card.name}</h3>
          <p className="mt-0.5 truncate text-[13px] font-semibold text-ink-faint">{card.issuer}</p>
        </div>
        <span
          className={cn(
            "chip shrink-0 px-2.5 py-1 text-[13px]",
            feeKnown && fee === 0 ? "bg-mint-soft text-mint" : "bg-ink/[0.06] text-ink-soft",
          )}
        >
          {!feeKnown ? "الرسوم غير منشورة" : fee === 0 ? "بدون رسوم" : money(fee)}
        </span>
      </div>

      <div className="mt-3 space-y-2 border-t border-ink/[0.07] pt-3">
        {rates.length === 0 && <p className="text-[13px] font-semibold text-ink-faint">لا مكافآت على الفئات</p>}
        {rates.slice(0, 3).map((entry) => (
          <div key={entry.label} className="flex items-center gap-2">
            <span className="w-[72px] shrink-0 text-[13px] font-semibold text-ink-soft">{entry.label}</span>
            <span className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-ink/[0.08]">
              <span
                className="absolute inset-y-0 right-0 rounded-full"
                style={{ width: `${Math.min(100, (entry.rate / 6) * 100)}%`, background: accent }}
              />
            </span>
            <span className="num w-9 shrink-0 text-end text-[13px] font-extrabold text-ink">{entry.rate}%</span>
          </div>
        ))}
      </div>

      {card.perks && (
        <p className="mt-3 line-clamp-2 text-[13px] leading-relaxed text-ink-faint">{card.perks}</p>
      )}

      {onEdit && (
        <button
          type="button"
          onClick={() => onEdit(card)}
          className="mt-3 flex items-center gap-1.5 rounded-full bg-canvas px-3 py-1.5 text-[13px] font-semibold text-ink-soft transition-colors hover:bg-brand-soft hover:text-brand-deep"
        >
          <Pencil className="h-3 w-3" /> تعديل المكافآت
        </button>
      )}
    </article>
  );
}