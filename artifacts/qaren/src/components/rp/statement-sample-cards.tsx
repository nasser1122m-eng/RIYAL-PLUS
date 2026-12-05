import { useMemo } from "react";
import { useListCards } from "@workspace/api-client-react";

import { CardArt, useHoldings } from "@/components/rp/wallet-phone";
import type { DailyCat } from "@/lib/daily";
import { num } from "@/lib/my-wallet";
import { shortCardName } from "@/lib/offer-words";
import { spendForCards } from "@/lib/statement-pitch";
import type { Recurring } from "@/lib/statement";

/**
 * 5 Dec 2026 (the owner: «الناس ما فهمت… كمل السيناريو الى البطاقات على نفس كشف الحساب الوهمي… هذولي البطاقتين هم
 * الانسب عشان يرجعون له كذا وكذا»): the second page of the statement for trying. The engine is asked about the made-up
 * statement's own spending, as for a person who holds no card, and the page names the cards it answers with and what
 * each brings back in a year. Every figure is the engine's on this spending; none is written here. What leaves the
 * device is the made-up statement's seven sums, nobody's.
 */
export function StatementSampleCards({ monthly, recurring }: { monthly: Record<DailyCat, number>; recurring: Recurring[] }) {
  const spend = useMemo(() => spendForCards(monthly, recurring), [monthly, recurring]);
  const { state, reply } = useHoldings([], spend.total, spend.amounts, "best", false, true);
  const { data: catalog = [] } = useListCards({ limit: 250 });
  const wallet = reply?.suggested?.holdings ?? null;
  const rows = (wallet?.cards ?? []).flatMap((r) => {
    const card = catalog.find((c) => c.id === r.cardId);
    return card ? [{ r, card }] : [];
  });

  if (state === "error")
    return (
      <section className="st-none" data-testid="statement-sample-cards-error">
        <p className="st-none-t">ما قدرنا نحسب البطاقات الحين</p>
        <p className="st-none-l">جرّب بعد شوي، أو كمّل بكشفك أو بصرفك من تحت.</p>
      </section>
    );
  if (state !== "done" || (rows.length === 0 && wallet && wallet.cards.length > 0))
    return (
      <section className="st-pitch is-wait" role="status" data-testid="statement-sample-cards-wait">
        <p>نحسب أنسب البطاقات لهذا الكشف…</p>
      </section>
    );
  if (!wallet || rows.length === 0)
    return (
      <section className="st-none" data-testid="statement-sample-cards-none">
        <p className="st-none-t">ما طلعت بطاقة تناسب هذا الكشف</p>
      </section>
    );

  const these = rows.length === 1 ? "هذي البطاقة هي الأنسب" : rows.length === 2 ? "هاتين البطاقتين هم الأنسب" : `هذي ${rows.length} بطاقات هي الأنسب`;
  const back = rows.length === 1 ? "ترجّع له" : rows.length === 2 ? "يرجّعون له مع بعض" : "ترجّع له مع بعض";
  return (
    <section className="st-sc" aria-labelledby="st-sc-t" data-testid="statement-sample-cards">
      <p className="st-sample" role="note">
        <b>هذا مثال على الكشف الوهمي.</b> البطاقات محسوبة على صرف صاحب الكشف الوهمي، مو على صرفك.
      </p>
      <h3 id="st-sc-t" className="st-sc-t">
        {these} لصرفه
      </h3>
      <p className="st-sc-sum" data-testid="statement-sample-cards-net" data-value={Math.floor(wallet.net)}>
        {back} <b>{num(Math.floor(wallet.net))}</b> ريال بالسنة، بعد رسومها.
      </p>
      <ul className="st-sc-list">
        {rows.map(({ r, card }) => (
          <li key={card.id} data-testid={`statement-sample-card-${card.slug}`}>
            <span className="st-sc-art" aria-hidden>
              <CardArt card={card} />
            </span>
            <span className="st-sc-words">
              <b>{shortCardName(card.nameAr, card.bank.slug)}</b>
              <small>{card.bank.nameAr}</small>
              {r.categoriesAr.length > 0 ? <span>يستخدمها في: {r.categoriesAr.map((c) => c.replace("باقي مصاريفك", "باقي مصاريفه")).join("، ")}</span> : null}
              <span className="st-sc-back">
                ترجّع <b>{num(Math.floor(r.net))}</b> ريال بالسنة{r.fee > 0 ? ` بعد رسومها (${num(r.fee)} ريال)` : ""}
              </span>
            </span>
          </li>
        ))}
      </ul>
      <p className="st-sc-note">هذي أرقام الكشف الوهمي. بكشفك أو بصرفك أنت تطلع لك بطاقاتك أنت وأرقامك. {reply?.disclaimerAr ?? ""}</p>
    </section>
  );
}
