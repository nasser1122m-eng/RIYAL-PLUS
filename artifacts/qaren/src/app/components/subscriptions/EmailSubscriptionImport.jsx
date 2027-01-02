import { lazy, Suspense, useState } from "react";
import { ChevronLeft, MailSearch } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/app/components/ui/dialog";

const Scan = lazy(() => import("./EmailScan"));

export default function EmailSubscriptionImport({ dark = false, compact = false, onSaved }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      {compact ? (
        <button type="button" data-testid="email-import" aria-haspopup="dialog"
          aria-label="فحص Gmail لاكتشاف الاشتراكات، بدعوة فقط" onClick={() => setOpen(true)}
          className="focus-ring inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-full bg-[#FFE6DA] px-3.5 text-[15px] font-extrabold text-brand-deep">
          <MailSearch size={18} aria-hidden="true" />
          <span>فحص <bdi>Gmail</bdi><span className="block text-[11px] leading-4">بدعوة فقط</span></span>
        </button>
      ) : (
        <button type="button" aria-haspopup="dialog" data-testid="email-import" onClick={() => setOpen(true)}
          className={["focus-ring flex w-full items-center gap-3 rounded-[22px] border p-3.5 text-start",
            dark ? "mt-5 border-white/15 bg-white/[0.07] text-white" : "mt-3 border-ink/10 bg-white text-ink"].join(" ")}>
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[15px] bg-[#FFE6DA] text-brand-deep">
            <MailSearch size={23} aria-hidden="true" />
          </span>
          <span className="flex-1">
            <span className="block text-[17px] font-extrabold">اكتشف اشتراكاتك من Gmail</span>
            <span className={dark ? "text-[13px] text-white/80" : "text-[13px] text-ink-soft"}>نسخة تجريبية للحسابات المدعوّة فقط</span>
          </span>
          <ChevronLeft size={18} aria-hidden="true" />
        </button>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent dir="rtl" data-testid="email-dialog" className="max-h-[90dvh] w-[calc(100%-1.5rem)] grid-cols-[minmax(0,1fr)] overflow-y-auto rounded-[26px] border-0 bg-[#FFF9F5] p-5 text-ink sm:max-w-[460px] sm:rounded-[26px]">
          <DialogHeader className="ps-7 text-start sm:text-start">
            <DialogTitle className="text-[20px] font-extrabold">اشتراكاتك من Gmail</DialogTitle>
            <DialogDescription className="text-[13px] leading-6 text-ink-soft">
              <strong className="block text-brand-deep">الفحص متاح حاليًا لحسابات Google المدعوّة فقط. تقدر تضيف اشتراكاتك يدويًا في أي وقت.</strong>
              نبحث عن إيصالاتك ورسائل التجديد، وأنت تختار الاشتراكات اللي تبي تضيفها.
            </DialogDescription>
          </DialogHeader>
          {open && <Suspense fallback={<p role="status">لحظة…</p>}><Scan onClose={() => setOpen(false)} onSaved={onSaved} /></Suspense>}
        </DialogContent>
      </Dialog>
    </>
  );
}
