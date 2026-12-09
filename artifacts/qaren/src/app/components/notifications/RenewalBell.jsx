import { useEffect, useState } from "react";
import { Link } from "@/app/shim/router";
import { useServerFn } from "@/app/shim/start";
import { Bell, CalendarClock } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/app/components/ui/popover";
import { money } from "@/app/lib/format";
import { getRenewalAlerts } from "@/app/lib/server-fns";

export default function RenewalBell() {
  const load = useServerFn(getRenewalAlerts);
  const [data, setData] = useState({ alerts: [], total: 0, window: 5 });
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let alive = true;
    load()
      .then((result) => {
        if (!alive) return;
        setData(result ?? { alerts: [], total: 0, window: 5 });
        setLoaded(true);
      })
      .catch(() => alive && setLoaded(true));
    return () => {
      alive = false;
    };
  }, []);

  const alerts = data.alerts ?? [];
  const count = alerts.length;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={!loaded ? "تنبيهات التجديد" : count ? `${count} تجديد قريب` : "لا تجديدات قريبة"}
          className="relative grid h-9 w-9 place-items-center rounded-full bg-white text-ink-soft shadow-soft transition-colors hover:text-ink"
        >
          <Bell className="h-[17px] w-[17px]" strokeWidth={2.1} />
          {count > 0 && (
            <span className="absolute -right-1 -top-1 grid h-[17px] min-w-[17px] place-items-center rounded-full bg-rose px-1 text-[9.5px] font-bold leading-none text-white">
              {count}
            </span>
          )}
        </button>
      </PopoverTrigger>

      <PopoverContent align="end" className="w-[330px] p-0">
        <div className="border-b border-ink/[0.06] px-4 py-3">
          <p className="text-[12.5px] font-bold text-ink">تنبيهات التجديد</p>
          <p className="mt-0.5 text-[11px] text-ink-soft">
            {!loaded
              ? "نتحقق من تجديداتك…"
              : count
                ? `مستحقات بقيمة ${money(data.total, { decimals: 2 })} خلال ${data.window} أيام`
                : `لا تجديد خلال ${data.window} أيام`}
          </p>
        </div>

        {count > 0 ? (
          <ul className="max-h-[280px] divide-y divide-ink/[0.06] overflow-y-auto">
            {alerts.map((alert) => (
              <li key={alert.id} className="flex items-center gap-3 px-4 py-2.5">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-sun-soft">
                  <CalendarClock className="h-4 w-4 text-sun" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[12.5px] font-semibold text-ink">{alert.name}</p>
                  <p className="text-[11px] text-ink-faint">
                    {alert.days === 0 ? "يتجدد اليوم" : alert.days === 1 ? "يتجدد غداً" : `يتجدد بعد ${alert.days} أيام`}
                  </p>
                </div>
                <span className="num shrink-0 text-[12px] font-semibold text-ink">
                  {money(alert.amount, { decimals: 2 })}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-4 py-5 text-[11.5px] leading-relaxed text-ink-soft">
            سننبّهك لكل اشتراك قبل أيام من خصمه، حتى لا يفاجئك أي مبلغ.
          </p>
        )}

        <Link
          to="/subscriptions"
          className="block border-t border-ink/[0.06] px-4 py-2.5 text-[11.5px] font-semibold text-brand-deep hover:bg-brand-tint"
        >
          إدارة الاشتراكات
        </Link>
      </PopoverContent>
    </Popover>
  );
}