// ريال+: «بدّلها» (1 Jan 2027, the owner: «they cant look for other options when the banks refuse to give this
// cards», and «if they will change the suggested cards how can they optimze based on the spending categuries»).
// One suggested card is changed for another while the other stays. Each row says what he then gets back a month,
// after the fees, and the kinds of spending he would pay with it; once he picks, the page draws «كل بند وبطاقته»
// again for the cards he ends with. The rows are the engine's own (lib/cards-engine.js, swapsFor), the one that
// leaves him the most first. The card he leaves is set aside: it is not suggested again until he brings it back.
import Pic from "@/app/components/cards/Pic";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/app/components/ui/dialog";
import { categoryMeta } from "@/app/lib/categories";
import { money } from "@/app/lib/format";

const feeOf = (card) => (card.fee_known === false ? "الرسوم غير منشورة" : card.annual_fee ? `رسوم سنوية ${money(card.annual_fee, { decimals: Number.isInteger(Number(card.annual_fee)) ? 0 : 2 })}` : "بدون رسوم سنوية");
const kindsOf = (keys) => keys.slice(0, 3).map((key) => categoryMeta(key).label).join("، ");
// A prepaid card is said to be one, unless its own name already says so.
const prepaidOf = (card) => (card.prepaid && !String(card.name).includes("مسبقة الدفع") ? " · مسبقة الدفع" : "");
// 1 Jan 2027 (the owner's «abn»): a points card counted as cash is named as one, and each row says what its bank's
// page asks of whoever takes it, because this is where someone a bank refused chooses the next card.
const pointsOf = (card) => (card.points ? " · نقاط" : "");
const acceptOf = (card) => (card.accept ? card.accept.short ?? "صفحة البطاقة ما تذكر شروط قبولها" : null);

/** `card` is the suggested card he is changing, `net` what the cards leave him now, `other` the card that stays (or null). */
export default function SwapDialog({ card, net = 0, other = null, onClose, onPick, onAlone }) {
  const rows = card?.swaps ?? [];
  const alone = card?.alone ?? null;
  const differ = (value) => (value === net ? null : value < net ? `أقل بـ${money(net - value)}` : `أكثر بـ${money(value - net)}`);
  const row = "focus-ring flex w-full items-center gap-3 rounded-[14px] py-3 text-start";
  return (
    <Dialog open={Boolean(card)} onOpenChange={(value) => !value && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto rounded-[26px] sm:max-w-[500px]" data-testid="swap-dialog">
        <DialogHeader>
          <DialogTitle className="text-[20px] font-extrabold leading-[1.5] tracking-tight">بدّل {card?.name}</DialogTitle>
          <DialogDescription className="text-[13px] leading-relaxed">
            البنك رفض طلبك، أو ما تبيها؟ اختر بديل ونرتّب لك وين تدفع فيه.{" "}
            {other ? `الرقم: كم يرجع لك بالشهر بعد الرسوم، مع ${other.name}.` : "الرقم: كم يرجع لك بالشهر بعد الرسوم."}
          </DialogDescription>
        </DialogHeader>

        <div className="divide-y divide-ink/[0.06]">
          {rows.map((one) => (
            <button key={one.slug} type="button" onClick={() => onPick(one.slug)} className={row} data-testid="swap-row" data-slug={one.slug} data-net={one.net}>
              <Pic card={one} className="h-[46px] shrink-0 drop-shadow-[0_4px_6px_rgba(56,45,54,0.22)]" />
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 text-[15px] font-bold leading-[1.5] text-ink">{one.name}</span>
                <span className="block text-[13px] leading-[1.7] text-ink-faint">
                  {one.issuer}
                  {prepaidOf(one)}
                  {pointsOf(one)} · {feeOf(one)}
                </span>
                {one.cats.length > 0 && <span className="block text-[13px] leading-[1.7] text-ink-soft">تدفع فيها: {kindsOf(one.cats)}</span>}
                {acceptOf(one) && (
                  <span className="block text-[13px] leading-[1.7] text-ink-soft" data-testid="swap-accept">
                    للقبول: {acceptOf(one)}
                  </span>
                )}
              </span>
              <span className="shrink-0 text-end">
                <b className="num block whitespace-nowrap text-[17px] font-black text-ink">{money(one.net)}</b>
                {differ(one.net) && <span className="num block whitespace-nowrap text-[13px] text-ink-faint">{differ(one.net)}</span>}
              </span>
            </button>
          ))}
          {alone !== null && alone >= 1 && other && (
            <button type="button" onClick={onAlone} className={row} data-testid="swap-alone" data-net={alone}>
              <Pic card={other} className="h-[46px] shrink-0 drop-shadow-[0_4px_6px_rgba(56,45,54,0.22)]" />
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-bold leading-[1.5] text-ink">بدون بديل</span>
                <span className="line-clamp-2 text-[13px] leading-[1.7] text-ink-soft">تكفيك {other.name} لحالها</span>
              </span>
              <span className="shrink-0 text-end">
                <b className="num block whitespace-nowrap text-[17px] font-black text-ink">{money(alone)}</b>
                {differ(alone) && <span className="num block whitespace-nowrap text-[13px] text-ink-faint">{differ(alone)}</span>}
              </span>
            </button>
          )}
        </div>
        {rows.length === 0 && (
          <p className="rounded-[20px] bg-[#FFF4EC] px-4 py-3.5 text-[13px] font-bold leading-[1.9] text-ink-soft" data-testid="swap-none">
            ما لقينا بطاقة ثانية بشروطك تزيد اللي يرجع لك. جرّب تختار بنوك أكثر، أو تشيل شرط.
          </p>
        )}
        <p className="text-[13px] leading-[1.8] text-ink-faint">أرقام تقديرية من النِّسب اللي تنشرها البنوك. القبول والعائد حسب شروط البنك. والراتب المطلوب أغلب صفحات البطاقات ما تذكره، فاسأل البنك قبل ما تقدّم.</p>
      </DialogContent>
    </Dialog>
  );
}
