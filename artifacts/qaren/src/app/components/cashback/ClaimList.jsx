import { CATEGORY_LABEL, POT_LABEL } from "@/app/lib/cashback-meta";
import { fmtDate, money } from "@/app/lib/format";

export default function ClaimList({ claims }) {
  if (!claims.length) {
    return (
      <section className="panel p-6 text-center">
        <p className="text-[13px] font-bold text-ink">ما فيه فواتير بعد</p>
        <p className="mt-1 text-[11.5px] text-ink-soft">ارفع أول فاتورة من شريك قريب وشوف الكاش باك يتحوّل لحساب هدفك.</p>
      </section>
    );
  }

  return (
    <section className="panel p-4">
      <h2 className="px-1 text-[13px] font-extrabold text-ink">آخر الفواتير</h2>
      <div className="mt-1 divide-y divide-ink/[0.06]">
        {claims.map((claim) => (
          <div key={claim.id} className="flex items-center gap-3 py-3">
            <div className="min-w-0 flex-1">
              <p className="truncate text-[12.5px] font-bold text-ink">{claim.partner_name}</p>
              <p className="mt-0.5 truncate text-[10.5px] font-semibold text-ink-faint">
                {CATEGORY_LABEL[claim.category] || claim.category} · {fmtDate(claim.created_date)} · إلى {POT_LABEL[claim.destination] || claim.destination}
              </p>
            </div>
            <div className="shrink-0 text-end">
              <p className="num text-[12.5px] font-extrabold text-[#0F7B4E]">+{money(claim.cashback, { decimals: 2 })}</p>
              <p className="num text-[10px] font-semibold text-ink-faint">فاتورة {money(claim.total)}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}