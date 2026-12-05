import { ChevronLeft, FileUp } from "lucide-react";

import { statementRead } from "@/lib/statement-apply";
import "./daily.css";

/**
 * The way into «ارفع كشف حسابك», the same on every service (28 Nov 2026, the owner: «نضيف الخيار التجريبي… وهو حر
 * يضيفها بأي مرحلة»): the tag «تجريبي» and one button with a line that says what the statement fills here.
 */
export function StatementTrial({ line, onOpen, testId }: { line: string; onOpen: () => void; testId: string }) {
  // His statement was read once already: the page does not ask for it again, only leaves the way to a newer one.
  if (statementRead()) return <button type="button" className="k k-link dy-trial-again" onClick={onOpen} data-testid={`${testId}-again`}>عندك كشف أحدث؟ حدّث به</button>;
  return (
    <div className="dy-trial">
      <span className="dy-trial-tag">تجريبي</span>
      <button type="button" className="dy-statement" onClick={onOpen} data-testid={testId}>
        <FileUp aria-hidden />
        <span>
          <b>ارفع كشف حسابك</b>
          <small>{line}</small>
        </span>
        <ChevronLeft aria-hidden />
      </button>
    </div>
  );
}
