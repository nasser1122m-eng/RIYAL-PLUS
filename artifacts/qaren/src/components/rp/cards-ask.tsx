import { useMemo, useState, type ReactNode } from "react";
import { getListCardsQueryKey, useListCards } from "@workspace/api-client-react";

import { KButton, KCard, KChip, KSheet } from "@/components/kit";
import { CardsPicker, HeldLine } from "@/components/rp/wallet-quick";
import { bankNameAr } from "@/lib/offer-words";

/**
 * «وش البطاقات اللي معك؟» for a page that speaks about the visitor's own cards and does not know them yet (the offers
 * page, 20 Nov 2026). Four bank chips and «بنوك ثانية» open the wallet's own card picker in a sheet; the page gets the
 * cards he picked and keeps them. The same question the store page asks, with this page's own words.
 */
export function CardsAsk({ line, doneAr, onDone, testId, children }: { line: string; doneAr: string; onDone: (ids: number[]) => void; testId: string; children?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [startBank, setStartBank] = useState<string | null>(null);
  const [ids, setIds] = useState<number[]>([]);
  const { data: all = [] } = useListCards({ limit: 250 }, { query: { queryKey: getListCardsQueryKey({ limit: 250 }) } });
  const cards = useMemo(() => all.filter((c) => !c.slug.endsWith("-business")), [all]);
  const banks = useMemo(() => {
    const by = new Map<string, { slug: string; name: string; count: number }>();
    for (const c of cards) {
      const b = by.get(c.bank.slug) ?? { slug: c.bank.slug, name: bankNameAr(c.bank.slug, c.bank.nameAr), count: 0 };
      b.count++;
      by.set(c.bank.slug, b);
    }
    return [...by.values()].sort((a, b) => b.count - a.count).slice(0, 4);
  }, [cards]);
  const openAt = (bank: string | null) => {
    setStartBank(bank);
    setOpen(true);
  };
  return (
    <KCard labelledBy={`${testId}-t`} testId={testId}>
      <h2 id={`${testId}-t`} className="k-card-title">
        وش البطاقات اللي معك؟
      </h2>
      <p className="k-card-text">{line}</p>
      <div className="k-chips" role="group" aria-label="البنوك">
        {banks.map((b) => (
          <KChip key={b.slug} onClick={() => openAt(b.slug)} testId={`button-${testId}-bank-${b.slug}`}>
            {b.name}
          </KChip>
        ))}
        <KChip onClick={() => openAt(null)} testId={`button-${testId}-open`}>
          بنوك ثانية
        </KChip>
      </div>
      {children}
      <KSheet
        open={open}
        onOpenChange={setOpen}
        title="وش البطاقات اللي معك؟"
        line="اضغط بنكك واختر بطاقتك. البنوك الرقمية موجودة."
        foot={
          <>
            <HeldLine cards={cards} ids={ids} />
            <KButton
              block
              disabled={ids.length === 0}
              onClick={() => {
                setOpen(false);
                onDone(ids);
              }}
              testId={`button-${testId}-done`}
            >
              {doneAr}
            </KButton>
          </>
        }
      >
        <CardsPicker key={startBank ?? "all"} cards={cards} ids={ids} onToggle={(id) => setIds((now) => (now.includes(id) ? now.filter((x) => x !== id) : [...now, id]))} startBank={startBank} />
      </KSheet>
    </KCard>
  );
}
