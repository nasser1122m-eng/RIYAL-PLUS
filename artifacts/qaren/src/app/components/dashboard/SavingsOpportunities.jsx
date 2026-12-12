import { Link } from "@/app/shim/router";
import { ChevronLeft, CreditCard, Receipt, Repeat, Sparkles } from "lucide-react";
import { money } from "@/app/lib/format";

export default function SavingsOpportunities({ cardMix, subscriptions }) {
  const cardSaving = Number(cardMix?.savings || 0);
  const alternativeCount = Number(subscriptions?.alternatives?.count || 0);
  const subSaving = Number(subscriptions?.alternatives?.savings || 0);
  const flagged = subscriptions?.flagged ?? [];
  const total = cardSaving + subSaving;

  const rows = [
    {
      key: "cards",
      to: "/cards",
      Icon: CreditCard,
      label: "مكافآت البطاقات",
      hint: cardSaving > 0 ? "مزيج موصى به حسب إنفاقك" : "أضف بطاقاتك لتحسب المكافآت",
      amount: cardSaving > 0 ? cardSaving : null,
    },
    {
      key: "subscriptions",
      to: "/subscriptions",
      Icon: Repeat,
      label: "خطط أرخص للاشتراكات",
      hint: alternativeCount > 0 ? `${alternativeCount} بدائل جاهزة للمراجعة` : "افحص اشتراكاتك المتكررة",
      amount: subSaving > 0 ? subSaving : null,
    },
  ];

  if (flagged.length > 0) {
    const first = flagged[0];
    rows.push({
      key: "bills",
      to: "/subscriptions",
      Icon: Receipt,
      label: "تنبيهات الفواتير",
      hint: first.reason === "unused" ? `${first.name} غير مستخدم منذ ${first.detail}` : `${first.name} ارتفع سعره ${first.detail}`,
      amount: null,
    });
  }

  return (
    <section className="relative flex flex-col overflow-hidden rounded-[34px] bg-brand p-7 text-white shadow-[0_20px_50px_rgba(107,63,160,0.3)]">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-[110px] -left-[60px] h-[260px] w-[260px] rounded-full bg-[radial-gradient(#ffd98a88,transparent_70%)]"
      />

      <div className="relative flex items-start justify-between gap-3">
        <p className="text-[11px] font-extrabold opacity-85">فرص التوفير</p>
        <Sparkles className="h-4 w-4 text-[#EDC9AF]" />
      </div>

      {total > 0 ? (
        <>
          <p className="num relative mt-2 text-[40px] font-black leading-[1.1]">{money(total)}</p>
          <p className="relative mt-1.5 text-[12.5px] leading-[1.7] text-white/85">
            توفير سنوي تقديري · عوائد البطاقات حسب شروط البنك
          </p>
        </>
      ) : (
        <p className="relative mt-2 text-[13px] leading-[1.8] text-white/90">
          لا توجد فرص توفير الآن — نراقب إنفاقك ونخبرك عند ظهور فرصة.
        </p>
      )}

      <ul className="relative mt-4 space-y-2">
        {rows.map(({ key, to, Icon, label, hint, amount }) => (
          <li key={key}>
            <Link
              to={to}
              className="focus-ring flex min-h-[62px] items-center gap-3 rounded-[20px] bg-white/10 px-3.5 py-2.5 transition-colors hover:bg-white/20"
            >
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[13px] bg-white/15">
                <Icon className="h-4 w-4 text-white" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[12.5px] font-bold text-white">{label}</span>
                <span className="block truncate text-[11px] text-white/70">{hint}</span>
              </span>
              {amount ? <span className="num shrink-0 text-[12px] font-extrabold text-[#EDC9AF]">+{money(amount)}</span> : null}
              <ChevronLeft className="h-4 w-4 shrink-0 text-white/60" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}