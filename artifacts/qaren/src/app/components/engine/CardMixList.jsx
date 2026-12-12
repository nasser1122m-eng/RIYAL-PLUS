import { Link } from "@/app/shim/router";
import { categoryMeta } from "@/app/lib/categories";
import { money } from "@/app/lib/format";

export default function CardMixList({ plan }) {
  return (
    <section className="panel flex flex-col p-6 sm:p-7">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-[19px] font-black text-ink">البطاقات الأنسب لعادتك</h2>
          <p className="mt-1 text-[12px] leading-[1.7] text-ink-soft">
            أصغر محفظة تغطي فئاتك الأعلى عائداً، بعد خصم الرسوم السنوية.
          </p>
        </div>
        <span className="chip shrink-0 bg-mint-soft text-mint">+{money(plan.savings)}/سنة</span>
      </div>

      <div className="mt-4 space-y-3">
        {plan.cards.map((card) => (
          <article key={card.id} className="rounded-[20px] border border-ink/[0.06] p-3.5">
            <div className="flex items-center gap-2.5">
              <span
                className="h-9 w-9 shrink-0 rounded-[12px]"
                style={{ background: card.color || "#6B3FA0" }}
                aria-hidden="true"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-bold text-ink">{card.name}</p>
                <p className="truncate text-[11px] text-ink-faint">
                  {card.issuer}
                  {card.annual_fee ? ` · رسوم ${money(card.annual_fee)}` : " · بدون رسوم"}
                </p>
              </div>
              <p className="num shrink-0 text-[12px] font-bold text-mint">+{money(card.rewards)}</p>
            </div>

            <div className="mt-2 flex flex-wrap gap-1">
              {card.assigned.map((key) => {
                const meta = categoryMeta(key);
                return (
                  <span key={key} className="chip" style={{ background: meta.tint, color: meta.ink }}>
                    {meta.label}
                  </span>
                );
              })}
            </div>
          </article>
        ))}

        {plan.cards.length === 0 && (
          <p className="text-[12.5px] leading-[1.8] text-ink-soft">
            لا توجد فئة تتفوّق فيها بطاقات الكتالوج على بطاقة 1% بعد — أنت مرتاح ببطاقتك الحالية.
          </p>
        )}
      </div>

      <div className="mt-auto pt-5">
        <Link to="/cards" className="btn-soft focus-ring">
          التحليل الكامل والكتالوج
        </Link>
      </div>
    </section>
  );
}