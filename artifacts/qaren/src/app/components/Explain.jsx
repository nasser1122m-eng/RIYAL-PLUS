// ريال+: an explanation that stays folded until it is asked for (23 Dec 2026, the owner: «فيه روابط مباشرة يطلعها
// مع شرح، والشرح يكون مخفي بزر»). The figure and the direct link are what a suggestion shows; how the figure was
// worked out, what the company's terms are and when we read them open under this button.
import { useId, useState } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/app/lib/utils";

// `beside` is a second quiet control on the button's own line (the sheet of alternatives, on a commitment): the
// explanation then opens under both, at the card's full width, not squeezed into the column beside it.
export default function Explain({ children, className, label = "الشرح", tone = "light", beside = null }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const button = (
    <button
      type="button"
      aria-expanded={open}
      aria-controls={id}
      onClick={() => setOpen((value) => !value)}
      className={cn("focus-ring inline-flex min-h-[44px] items-center gap-1.5 text-[12.5px] font-bold underline-offset-4", tone === "light" ? "text-brand-deep" : "text-[#FFD98A]")}
      data-testid="explain"
    >
      {open ? "أخفِ الشرح" : label}
      <ChevronDown className={cn("h-4 w-4 transition-transform", open && "rotate-180")} aria-hidden="true" />
    </button>
  );
  return (
    <div className={className}>
      {beside ? (
        <div className="flex flex-wrap items-center justify-between gap-x-4">
          {button}
          {beside}
        </div>
      ) : (
        button
      )}
      {open && (
        <div id={id} className="space-y-2 pb-1 text-[12px] leading-[1.9] text-ink-soft" data-testid="explained">
          {children}
        </div>
      )}
    </div>
  );
}
