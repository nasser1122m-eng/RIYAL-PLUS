// ريال+: what «الرئيسية» and «البطاقات» draw while the cards list is on its way.
// 30 Dec 2026, the owner: «صفحة البطاقات و الرئيسيه ما تشتغل عندي», with pictures of both pages as two blank
// boxes and no word. The boxes alone read as a page that broke, so after `LATE_AFTER` a line above them says what
// the page is waiting for. The line is above the boxes because on a phone they fill the screen down to the tabs.
import { useEffect, useState } from "react";

export const LATE_AFTER = 5000;

export default function Waiting({ label, heights = [220, 220] }) {
  const [late, setLate] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setLate(true), LATE_AFTER);
    return () => clearTimeout(timer);
  }, []);
  return (
    <div className="space-y-4" role="status" aria-label={label}>
      {late && (
        <p className="text-[15px] font-bold leading-[1.7] text-ink/70" data-testid="waiting-late">
          قائمة البطاقات تتأخر شوي. ننتظرها…
        </p>
      )}
      {heights.map((height, index) => (
        <div key={index} className="animate-pulse rounded-[30px] bg-white/70" style={{ height }} />
      ))}
    </div>
  );
}
