import { POTS } from "@/app/lib/cashback-meta";
import { money } from "@/app/lib/format";

export default function SavingsPots({ byDestination, onPick }) {
  const total = POTS.reduce((sum, { key }) => sum + Number(byDestination?.[key] || 0), 0);

  return (
    <section>
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 className="text-[16px] font-black text-ink">حسابات الادخار</h2>
        <p className="text-[11.5px] font-semibold text-ink-soft">
          {money(total, { decimals: 2 })} موزّعة · اختر حساباً لتوجيه الكاش باك إليه
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {POTS.map(({ key, label, target, Icon }) => {
          const amount = Number(byDestination?.[key] || 0);
          const progress = Math.min(100, Math.round((amount / target) * 100));

          return (
            <button
              key={key}
              type="button"
              onClick={() => onPick?.(key)}
              className="panel focus-ring p-4 text-start transition-shadow hover:shadow-[0_16px_36px_rgba(43,27,74,0.12)]"
            >
              <span className="grid h-9 w-9 place-items-center rounded-[13px] bg-brand-soft">
                <Icon className="h-[17px] w-[17px] text-brand" strokeWidth={2.2} />
              </span>
              <p className="mt-3 text-[12.5px] font-bold text-ink">حساب {label}</p>
              <p className="num mt-1 text-[19px] font-black leading-none text-ink">{money(amount, { decimals: 2 })}</p>
              <span className="mt-2.5 block h-1.5 overflow-hidden rounded-full bg-ink/[0.08]">
                <span className="block h-full rounded-full bg-brand" style={{ width: `${progress}%` }} />
              </span>
              <p className="mt-1.5 text-[10.5px] font-semibold text-ink-faint">
                {progress}% من هدف {money(target)}
              </p>
            </button>
          );
        })}
      </div>
    </section>
  );
}