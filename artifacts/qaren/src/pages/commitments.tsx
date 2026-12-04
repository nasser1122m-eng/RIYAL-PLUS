import { useMemo } from "react";
import { Link } from "wouter";
import { ArrowLeft } from "lucide-react";
import { Tour, TourButton, type TourStep } from "@/components/home/tour";
import { DAILY } from "@/lib/site-tabs";
import { useListCards } from "@workspace/api-client-react";
import { Commitments } from "@/components/rp/commitments";
import { useHoldings } from "@/components/rp/wallet-phone";
import { effectiveTotal, loadChoice } from "@/lib/my-wallet";
import { shortCardName } from "@/lib/offer-words";
import { usePageMeta } from "@/lib/page-meta";

/**
 * «التزاماتي» on its own address, /commitments, with its own tab (26 Nov 2026, the owner: «خلها قسم لحالها تماما»).
 * It was first put inside «محفظتي» (/my-wallet/subscriptions), where he could not find it; that address now leads
 * here. The page reads his wallet only to name his cards for «طريقة الدفع», to add a card's yearly fee, and to know
 * his best card for subscriptions (the engine's own guide); with no wallet it works the same, without those.
 */
/** The walk through «التزاماتي» (components/home/tour.tsx). */
const COMMIT_TOUR: TourStep[] = [
  { target: '[data-testid="commit-plate"]', title: "كم تدفع كل شهر", text: "مجموع اشتراكاتك وفواتيرك بالشهر وبالسنة. وسطر «تقدر توفّر» يقول لك كم ممكن ترجّع منها." },
  { target: '[data-testid="commit-ring"]', title: "وين تروح", text: "كل لون نوع من التزاماتك. اضغط اللون أو اسمه وشوف كم ياخذ من المجموع." },
  { target: '[data-testid="button-commit-add"]', title: "أضف التزام", text: "اشتراك، جوال، فاتورة، إيجار أو قسط. أضفه مرة وحدة ونتابعه معك." },
  { target: '[data-testid="button-commit-statement"]', title: "ارفع كشف حسابك (تجريبي)", text: "بدل ما تضيفها وحدة وحدة: نلقى اشتراكاتك وفواتيرك المتكررة من الكشف، حتى الاشتراك اللي ناسيه وتبي تلغيه. يُقرأ على جهازك فقط." },
  { target: '[data-testid="commit-next"]', title: "مواعيد دفعاتك", text: "السطر يقول لك أقرب دفعة. اضغط السهم وينزل تقويم الشهر بالمبالغ. و«حدّد المواعيد» تسألك عن اللي ما له موعد، ونذكّرك قبله." },
  { target: '[data-testid="commit-saveable"]', title: "تقدر توفّر فيها", text: "هذي اللي لقينا لها أرخص أو طريقة تخفّضها، والأكثر توفير أول. اضغط الزر وشوف البدائل، أو خذ رسالة التفاوض جاهزة." },
];

export default function CommitmentsPage() {
  usePageMeta({
    title: "التزاماتي: كل اللي يتكرر عليك دفعه",
    description: "اشتراكاتك وجوالك وفواتيرك والتزاماتك في مكان واحد، حتى الاشتراك اللي ناسيه وتبي تلغيه: كم تطلع بالشهر والسنة، ووش الجاي في 14 يوم. بدون ربط بنكي.",
  });
  const wallet = useMemo(loadChoice, []);
  const { data: catalog = [] } = useListCards({ limit: 250 });
  const { reply } = useHoldings(wallet.ids, effectiveTotal(wallet), wallet.amounts, wallet.pref, false, false, wallet.compare === "islamic", wallet.cards === "own");
  const cards = useMemo(
    () => wallet.ids.flatMap((id) => {
      const c = catalog.find((x) => x.id === id);
      return c ? [{ id: c.id, name: shortCardName(c.nameAr, c.bank?.slug), annualFee: c.annualFee ?? null }] : [];
    }),
    [wallet.ids, catalog],
  );
  const line = wallet.ids.length > 0 ? (reply?.holdings?.guide.find((g) => g.category === "online") ?? null) : null;
  const best = line ? cards.find((c) => c.id === line.cardId) : undefined;
  return (
    <>
      <Commitments pay={line && best ? { cardId: best.id, name: best.name, ratePct: line.ratePct } : null} cards={cards} />
      {/* 26 Nov 2026 (the owner: one path): from here the path goes on to «صرفي», the board that gathers his answers. */}
      <div className="k k-page pth-next">
        <Link href={DAILY} className="pth-next-card" data-testid="link-commitments-daily">
          <span>
            <small>الخطوة الجاية</small>
            <b>شوف لوحتك في «صرفي»</b>
            <span>صرفك والتزاماتك في مكان واحد، وكم باقي لك هالشهر.</span>
          </span>
          <ArrowLeft aria-hidden />
        </Link>
      </div>
      <TourButton id="commit" />
      <Tour id="commit" when steps={COMMIT_TOUR} />
    </>
  );
}
