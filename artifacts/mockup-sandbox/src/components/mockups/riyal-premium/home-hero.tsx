import { CalendarCheck, Scale, ShieldCheck } from "lucide-react";

/* ------------------------------------------------------------------ */
/* Hero extras: catalogue figures, documented promises, bank row       */
/* Every catalogue figure and sentence here is read from the API or    */
/* already stated on /how-we-compare. The one exception is the user    */
/* count below, which the owner states and maintains by hand.          */
/* ------------------------------------------------------------------ */

/** Three promises, each already documented on /how-we-compare. */
const HERO_PROMISES = [
  { icon: ShieldCheck, text: "الترتيب لا يُشترى" },
  { icon: Scale, text: "نحسب صافي القيمة بعد الرسوم" },
  { icon: CalendarCheck, text: "تاريخ آخر تحديث على كل بيان" },
] as const;

export function HeroTrustLine() {
  return (
    <ul className="rp-hero-trust" data-testid="hero-trust" aria-label="كيف نقارن">
      {HERO_PROMISES.map(({ icon: Icon, text }) => (
        <li key={text}>
          <Icon className="h-4 w-4 shrink-0" aria-hidden />
          {text}
        </li>
      ))}
    </ul>
  );
}
