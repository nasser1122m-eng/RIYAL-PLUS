import { useEffect, useMemo } from "react";
import { useLocation } from "wouter";
import { Lock } from "lucide-react";
import { useListCards } from "@workspace/api-client-react";
import { countHeldCards, trackEvent } from "@/lib/analytics";
import { QuickEntry } from "@/components/rp/wallet-quick";
import { loadChoice, saveAsked, saveChoice, saveEstimate, type WalletChoice } from "@/lib/my-wallet";
import { usePageMeta } from "@/lib/page-meta";
import { V4Nav } from "./chrome";
import "./v4.css";

/**
 * V4: the site's one start, in the new look (5 Dec 2026, the owner: «شيل الصفحات القديمه… خلاص شيلها من الموقع»).
 * Until now the home's button opened the older «بطاقاتي» page for it, and everything after it was in the older look.
 *
 * The start itself is the same part the older page ran (components/rp/wallet-quick.tsx): his statement (the one for
 * trying first, his own under it), read on his device and never sent; then the cards he holds; or, with no
 * statement, his month by hand. So a statement is read the same way and fills the same three places: his wallet's
 * spending, «التزاماتي» and «صرفي». What changes is where it stands (this page, in the new look) and where it ends:
 * «لوحتي» (/v4/dashboard), where what it filled is gathered.
 */
export const V4_AFTER_START = "/v4/dashboard";

export default function V4Start() {
  usePageMeta({ title: "ابدأ بكشف حسابك", description: "كشف واحد يعبّي بطاقاتك والتزاماتك وصرفك. ينقرأ على جهازك وما يطلع منه.", noindex: true });
  const [, go] = useLocation();
  const saved = useMemo(loadChoice, []);
  // The statement's window is drawn outside the page: this mark lets it take the page's look (as the app pages do).
  useEffect(() => { const root = document.documentElement; root.classList.add("v4-on"); return () => root.classList.remove("v4-on"); }, []);
  const { data: catalogue = [] } = useListCards({ limit: 250 });
  // The cards a person can hold (the business ones are left out, as «بطاقاتي» did).
  const personal = useMemo(() => catalogue.filter((c) => !c.slug.endsWith("-business")), [catalogue]);
  // The start is finished: what the older page did at this moment (pages/my-wallet.tsx finishQuick), then «لوحتي».
  const finish = (q: Pick<WalletChoice, "ids" | "mada" | "total" | "amounts" | "compare"> & { exact?: boolean; statement?: boolean }) => {
    saveChoice({ ...loadChoice(), ids: q.ids, mada: q.mada ?? [], total: q.total, amounts: q.amounts, pref: "best", compare: q.compare });
    saveAsked();
    // His own numbers for each kind are not an estimate.
    saveEstimate(!q.exact);
    // His statement's sums are never counted: only that he finished by it.
    trackEvent("wallet_finish", { ...(q.statement ? { statement: true } : { total: q.total }), cards: q.ids.length, mada: (q.mada ?? []).length, quick: true });
    countHeldCards(q.ids);
    go(V4_AFTER_START);
    window.scrollTo({ top: 0 });
  };
  return (
    <div className="v4 v4-startpage" dir="rtl" data-testid="v4-start">
      <V4Nav />
      <main className="v4-startmain">
        <section className="v4-mod v4-setup" aria-label="ابدأ بكشف حسابك">
          <QuickEntry cards={personal} initialIds={saved.ids} initialMada={saved.mada} onDone={finish} onDetailed={() => undefined} doneLabel="رتّب بطاقاتي" />
        </section>
        <p className="v4-startnote"><Lock aria-hidden />الكشف ينقرأ على جهازك وما يطلع منه. ما نطلب كلمة سر البنك أبداً.</p>
      </main>
    </div>
  );
}
