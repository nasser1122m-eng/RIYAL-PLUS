// ريال+: «كل بند وبطاقته» (1 Jan 2027, the owner: «the preview is still bad and not clear for Rugular users», and
// «if they will change the suggested cards how can they optimze based on the spending categuries»). The answer
// to «how do I use these cards» in one table: each kind he spends on, the card to pay it with, and what comes
// back. Under it the sum a visitor would otherwise do in his head: what the cards pay together, less their fees
// a month, is the figure at the top of the page. The rows are the wallet's own split (lib/cards-engine.js,
// allocate), so when he changes a card the table is the best use of the cards he ends with.
import { useId, useState } from "react";
import { ChevronDown } from "lucide-react";
import Pic from "@/app/components/cards/Pic";
import { categoryMeta } from "@/app/lib/categories";
import { money } from "@/app/lib/format";
import { cn } from "@/app/lib/utils";

const n = (value) => new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(Number(value) || 0);

// 1 Jan 2027, 18:55, the owner: «make the Cards page simpler its too complicated for some reason». Each card
// already says where to pay with it («ادفع فيها»), so this table is folded under its title and opens on a press:
// open, it was 640 px of the page on a phone.
export default function PayPlan({ rows = [], gain = 0, fee = 0, net = 0, count = 1 }) {
  const [open, setOpen] = useState(false);
  const bodyId = useId();
  if (!rows.length) return null;
  return (
    <section className="panel p-5" data-testid="pay-plan" data-open={open ? "yes" : "no"} data-gain={gain} data-fee={fee} data-net={net}>
      <h2>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={bodyId}
          onClick={() => setOpen((value) => !value)}
          className="focus-ring flex min-h-[48px] w-full items-center justify-between gap-3 rounded-[16px] text-start"
          data-testid="plan-toggle"
        >
          <span className="text-[17px] font-extrabold text-ink">كل بند وبطاقته</span>
          <span className="btn-soft pointer-events-none shrink-0 !gap-1 !px-3.5">
            {open ? "أخفِ" : "افتح"} <ChevronDown className={cn("h-4 w-4 transition-transform motion-reduce:transition-none", open && "rotate-180")} aria-hidden="true" />
          </span>
        </button>
      </h2>

      {open && (
        <div id={bodyId} data-testid="plan-body">
      <p className="text-[13px] leading-[1.8] text-ink-soft">ادفع كل بند بالبطاقة اللي تحته، ويرجع لك أكثر شي.</p>

      <ul className="mt-2 divide-y divide-ink/[0.07]">
        {rows.map((row) => {
          const meta = categoryMeta(row.key);
          const Icon = meta.Icon;
          return (
            <li key={row.key} className="flex items-center gap-3 py-3" data-testid="plan-row" data-key={row.key} data-slug={row.slug ?? ""} data-spend={row.spend} data-rate={row.rate} data-gain={row.gain}>
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[13px]" style={{ background: meta.tint, color: meta.ink }} aria-hidden="true">
                <Icon className="h-5 w-5" strokeWidth={2} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="flex items-baseline justify-between gap-3">
                  <span className="text-[15px] font-extrabold text-ink">
                    {meta.label} <span className="num text-[13px] font-bold text-ink-faint">{money(row.spend)}</span>
                  </span>
                  <b className={row.gain > 0 ? "gain num shrink-0 whitespace-nowrap text-[15px] font-black" : "num shrink-0 whitespace-nowrap text-[15px] font-bold text-ink-faint"}>{money(row.gain)}</b>
                </p>
                {row.slug ? (
                  <p className="mt-1 flex items-center gap-2 text-[13px] text-ink-soft">
                    <Pic card={row} className="h-[22px] shrink-0 !rounded-[4px]" />
                    <span className="min-w-0 flex-1 truncate">{row.name}</span>
                    <span className="num shrink-0 font-bold text-ink">{n(row.rate)}%</span>
                  </p>
                ) : (
                  <p className="mt-1 text-[13px] text-ink-faint">{count > 1 ? "ولا وحدة منهم ترجّع عليه. ادفعه بأي بطاقة." : "ما ترجّع عليه. ادفعه بأي بطاقة."}</p>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      <dl className="mt-1 border-t border-ink/[0.07] pt-1 text-[15px]" data-testid="plan-sum">
        <div className="flex items-baseline justify-between gap-3 py-1.5">
          <dt className="text-ink-soft">المجموع بالشهر</dt>
          <dd className="num whitespace-nowrap font-bold text-ink">{money(gain)}</dd>
        </div>
        <div className="flex items-baseline justify-between gap-3 py-1.5">
          <dt className="text-ink-soft">{count > 1 ? "رسوم البطاقتين، مقسومة على 12 شهر" : "رسوم البطاقة، مقسومة على 12 شهر"}</dt>
          <dd className="num whitespace-nowrap font-bold text-ink">{fee > 0 ? `− ${money(fee)}` : money(0)}</dd>
        </div>
        <div className="flex items-baseline justify-between gap-3 border-t border-ink/[0.07] pt-2.5">
          <dt className="font-extrabold text-ink">يبقى لك بالشهر</dt>
          <dd className="gain num whitespace-nowrap text-[20px] font-black">{money(Math.max(0, net))}</dd>
        </div>
      </dl>
        </div>
      )}
    </section>
  );
}
