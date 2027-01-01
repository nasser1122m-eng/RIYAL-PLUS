// ريال+: «بطاقاتي» in the free version (1 Jan 2027, 21:44, the owner): «how much each card they have gives them back
// (but here there are black cards with shadow the suggestion of Riyal+ and it gives more!!) ... show the catgeory
// of spending of each they have to optimze the spending, but also there are shadowed cards of suggestions of
// riyal+ and shows how much more they can save».
// His own cards are said in full: what each returns on his spending and where to pay with it (the engine's own
// sharing of his spending between them, lib/cards-page-fns.js `use`). What ريال+ suggests is drawn as dark cards
// with no name, no bank and no picture: only what each would return, and how much more than his cards.
import { Lock } from "lucide-react";
import Pic from "@/app/components/cards/Pic";
import { categoryMeta } from "@/app/lib/categories";
import { money } from "@/app/lib/format";

const n = (value) => Math.round(Number(value) || 0).toLocaleString("en-US");

export default function FreeCards({ cards, used, best, mineFirst, more, onOpen }) {
  const count = best.cards.length;
  return (
    <>
      {cards.length > 0 && (
        <section className="space-y-3" data-testid="my-cards-free">
          <h2 className="px-1 pt-1 text-[17px] font-extrabold text-ink">بطاقاتك: كم ترجّع ووين تدفع فيها</h2>
          <div className="grid gap-3 md:grid-cols-2">
            {cards.map((card) => {
              const one = used.find((item) => item.slug === card.slug);
              return (
                <article key={card.slug} className="panel p-4" data-testid="my-card" data-slug={card.slug}>
                  <div className="flex items-center gap-3.5">
                    <div className="grid h-[76px] w-[108px] shrink-0 place-items-center rounded-[16px] bg-[#FFF4EC]">
                      <Pic card={card} className="h-[58px] drop-shadow-[0_6px_9px_rgba(56,45,54,0.22)]" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="line-clamp-2 text-[15px] font-extrabold leading-[1.5] text-ink">{card.name}</h3>
                      {one ? (
                        <p className="mt-1 text-[13px] font-bold text-ink-soft" data-testid="my-gain" data-value={Math.round(one.gain)}>
                          ترجّع <b className="gain num inline-block text-[17px] font-black">{n(one.gain)} ر.س</b> بالشهر
                        </p>
                      ) : (
                        <p className="mt-1 text-[13px] leading-[1.7] text-ink-soft" data-testid="my-gain" data-value="0">
                          ما لها نصيب من صرفك في حسابنا.
                        </p>
                      )}
                      <p className="mt-0.5 text-[13px] leading-[1.7] text-ink-faint">
                        {card.issuer}
                        {one ? ` · ${one.fee_known === false ? "الرسوم السنوية غير منشورة" : one.annual_fee ? `رسوم سنوية ${n(one.annual_fee)} ر.س` : "بدون رسوم سنوية"}` : ""}
                      </p>
                    </div>
                  </div>
                  {/* Every kind the figure counts on this card, each with its rate; then the kinds paid with it only to
                      reach its bank's threshold (they earn nothing there, so they carry no rate). */}
                  {one?.cats?.length > 0 && (
                    <div className="mt-3 flex flex-wrap items-center gap-1.5" data-testid="my-pay-in">
                      <span className="text-[13px] font-bold text-ink-soft">ادفع فيها:</span>
                      {one.cats.map((cat) => {
                        const meta = categoryMeta(cat.key);
                        return (
                          <span key={cat.key} className="chip !px-2.5 !py-0.5 !text-[13px]" style={{ background: meta.tint, color: meta.ink }}>
                            {meta.label} <span className="num">{cat.rate}%</span>
                          </span>
                        );
                      })}
                      {(one.fills ?? []).map((key) => {
                        const meta = categoryMeta(key);
                        return (
                          <span key={key} className="chip !px-2.5 !py-0.5 !text-[13px]" style={{ background: meta.tint, color: meta.ink }} data-testid="my-fill">
                            {meta.label}
                          </span>
                        );
                      })}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </section>
      )}

      {count > 0 && (
        <section className="space-y-3" data-testid="locked-suggestion">
          <h2 className="flex flex-wrap items-baseline gap-x-2 px-1 pt-1 text-[17px] font-extrabold text-ink">
            <span>اقتراح ريال+:</span>
            <span className="gain num" data-testid="locked-net" data-value={Math.round(Math.max(0, best.net))}>
              {money(Math.max(0, best.net))}
            </span>
            <span className="text-[15px] font-bold text-ink-soft">بالشهر</span>
          </h2>
          {mineFirst && more > 0 && (
            <p className="px-1 text-[15px] font-bold leading-[1.8] text-ink" data-testid="locked-more" data-value={more}>
              يزيد <span className="num text-brand-deep">{n(more)} ر.س</span> بالشهر عن بطاقاتك، بعد الرسوم.
            </p>
          )}
          <div className="grid gap-3 md:grid-cols-2">
            {best.cards.map((card, index) => (
              <button key={index} type="button" onClick={onOpen} className="panel focus-ring flex items-center gap-3.5 p-4 text-start" data-testid="locked-card" data-gain={Math.round(card.gain)}>
                <span className="grid h-[76px] w-[108px] shrink-0 place-items-center rounded-[16px] bg-[#FFF4EC]" aria-hidden="true">
                  <span className="rp-shadow-card">
                    <Lock className="h-4 w-4" strokeWidth={2.2} />
                  </span>
                </span>
                <span className="min-w-0 flex-1">
                  <b className="block text-[15px] font-extrabold leading-[1.5] text-ink">بطاقة مقترحة</b>
                  <span className="mt-1 block text-[13px] font-bold text-ink-soft">
                    ترجّع <b className="gain num inline-block text-[17px] font-black">{n(card.gain)} ر.س</b> بالشهر
                  </span>
                  <span className="mt-0.5 block text-[13px] text-ink-faint">اسمها وبنكها في النسخة الكاملة</span>
                </span>
              </button>
            ))}
          </div>
          <button type="button" onClick={onOpen} className="btn-coral focus-ring min-h-[50px] w-full gap-2 text-[15px]" data-testid="unlock-cards">
            <Lock className="h-4 w-4" aria-hidden="true" /> {count === 1 ? "افتح البطاقة المقترحة" : "افتح البطاقتين المقترحة"}
          </button>
        </section>
      )}
    </>
  );
}
