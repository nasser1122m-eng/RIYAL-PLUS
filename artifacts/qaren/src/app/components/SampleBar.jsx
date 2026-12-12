// While the statement for trying is on the device, every page says so: these are not his numbers.
import { useEffect, useState } from "react";
import { base44, onDataChange } from "@/app/api/base44Client";
import { SAMPLE_BANK } from "@/app/lib/import-fns";
import { Link } from "@/app/shim/router";

export default function SampleBar() {
  const [on, setOn] = useState(false);

  useEffect(() => {
    let live = true;
    const look = () =>
      base44.entities.BankAccount.filter({ institution: SAMPLE_BANK }).then((rows) => {
        if (live) setOn(rows.length > 0);
      });
    look();
    const stop = onDataChange((name) => {
      if (name === "BankAccount" || name === "*") look();
    });
    return () => {
      live = false;
      stop();
    };
  }, []);

  if (!on) return null;
  return (
    <div
      className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-[20px] bg-[#F6E6D9] px-4 py-2.5 text-[12px] font-bold text-[#6B4A2B]"
      data-testid="sample-bar"
    >
      <span>هذي أرقام كشف تجريبي، مو أرقامك.</span>
      <Link to="/accounts" className="focus-ring inline-flex min-h-[36px] items-center rounded-full bg-white px-3.5 text-[12px] font-bold text-ink">
        ارفع كشفك
      </Link>
    </div>
  );
}
