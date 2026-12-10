// ريال+: what a section that is not opened yet says, as a sheet (from the menu) and as a page (from a link).
import { useState, useSyncExternalStore } from "react";
import { Check, Eye, Hourglass } from "lucide-react";
import { Link, useNavigate } from "@/app/shim/router";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/app/components/ui/dialog";
import { SOON, onPeek, peek, peekedNow, want, wants } from "@/app/lib/soon";

/** The sections he chose to look at in this visit. */
export const usePeeked = () => useSyncExternalStore(onPeek, peekedNow, peekedNow);

function Body({ path, onGo }) {
  const section = SOON[path];
  const [asked, setAsked] = useState(() => wants().includes(path));
  const navigate = useNavigate();
  return (
    <>
      <p className="mt-2 text-[13px] leading-[1.9] text-ink-soft">
        {section?.about} هذا القسم لسا ما اكتمل، ومحطوط هنا عشان تشوف وين رايحين. اللي يشتغل الحين: البطاقات والاشتراكات.
      </p>
      <div className="mt-5 flex flex-wrap gap-2">
        <Link to="/cards" onClick={onGo} className="btn-coral focus-ring" data-testid="soon-cards">
          جرّب البطاقات
        </Link>
        <Link to="/subscriptions" onClick={onGo} className="btn-soft focus-ring" data-testid="soon-subs">
          جرّب الاشتراكات
        </Link>
      </div>
      <button
        type="button"
        onClick={() => {
          peek(path);
          onGo?.();
          navigate({ to: path });
        }}
        className="focus-ring mt-4 flex min-h-[44px] items-center gap-1.5 rounded-full text-[12.5px] font-bold text-ink"
        data-testid="soon-peek"
      >
        <Eye className="h-4 w-4" /> خذ نظرة على القسم
      </button>
      <button
        type="button"
        disabled={asked}
        onClick={() => {
          want(path);
          setAsked(true);
        }}
        className="focus-ring flex min-h-[44px] items-center gap-1.5 rounded-full text-[12.5px] font-bold text-brand-deep disabled:text-[#1F8A5B]"
        data-testid="soon-want"
      >
        {asked ? (
          <>
            <Check className="h-4 w-4" /> سجّلناها: يهمك هذا القسم
          </>
        ) : (
          "يهمني هذا القسم"
        )}
      </button>
    </>
  );
}

export function SoonDialog({ path, onClose }) {
  return (
    <Dialog open={Boolean(path)} onOpenChange={(value) => !value && onClose()}>
      <DialogContent className="rounded-[26px] sm:max-w-[420px]" data-testid="soon-dialog">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-[18px] font-extrabold tracking-tight">
            <span className="grid h-8 w-8 place-items-center rounded-full bg-[#FFE9B8] text-[#8A5A00]">
              <Hourglass className="h-4 w-4" />
            </span>
            {path ? SOON[path]?.label : ""} · قريباً
          </DialogTitle>
          <DialogDescription className="sr-only">قسم لم يُفتح بعد</DialogDescription>
        </DialogHeader>
        {path && <Body key={path} path={path} onGo={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

export function SoonPage({ path }) {
  return (
    <section className="panel mx-auto max-w-[520px] p-7" data-testid="soon-page">
      <span className="chip bg-[#FFE9B8] text-[#8A5A00]">قريباً</span>
      <h1 className="mt-3 text-[28px] font-black leading-[1.2] text-ink">{SOON[path]?.label}</h1>
      <Body path={path} />
    </section>
  );
}

/** Above a section he is only looking at. */
export function PeekBar({ path }) {
  return (
    <div className="mb-5 flex items-start gap-2.5 rounded-[20px] bg-[#FFE9B8] px-4 py-3 text-[12.5px] font-bold leading-[1.8] text-[#8A5A00]" data-testid="peek-bar">
      <Hourglass className="mt-1 h-4 w-4 shrink-0" />
      <span>«{SOON[path]?.label}» قسم تجريبي لسا ما اكتمل. خذ نظرة، وأرقامه لا تعتمد عليها الحين.</span>
    </div>
  );
}
