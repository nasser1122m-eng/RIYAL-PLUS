import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getListCardsQueryKey, useListCards } from "@workspace/api-client-react";
import { AdminPage } from "@/components/admin/shell";
import { ErrorBlock, LoadingBlock, SectionTitle } from "@/components/admin/kit";
import { DataTable, type DataColumn } from "@/components/rp/primitives";
import { formatDate, formatNumber } from "@/lib/format";

/**
 * «تدقيق البطاقات» (18 Nov 2026, Architect's update §1.2): the Data Analyst marks a card once its annual fee, fee
 * waivers, caps and minimum spend are checked against the bank's own terms. The wallet result leads with «يفوتك» only
 * when every card in both wallets is marked; otherwise it leads with the total and marks the gap «تقدير».
 */
interface Check {
  cardId: number;
  checked: boolean;
  checkedAt: string;
  note: string | null;
}

interface Row {
  id: number;
  nameAr: string;
  bankAr: string;
  check: Check | undefined;
}

export default function AdminCardChecks() {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["admin-card-checks"],
    queryFn: async (): Promise<Check[]> => {
      const r = await fetch("/api/admin/card-checks", { credentials: "include" });
      if (!r.ok) {
        const body = (await r.json().catch(() => null)) as { error?: string; message?: string } | null;
        throw new Error(body?.error ?? body?.message ?? `تعذّر جلب التدقيق (${r.status})`);
      }
      return ((await r.json()) as { checks: Check[] }).checks;
    },
  });
  const { data: all = [], isLoading } = useListCards({ limit: 250 }, { query: { queryKey: getListCardsQueryKey({ limit: 250 }) } });
  const [busy, setBusy] = useState<number | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  const rows = useMemo<Row[]>(() => {
    const byCard = new Map((q.data ?? []).map((c) => [c.cardId, c]));
    return all
      .filter((c) => !c.slug.endsWith("-business"))
      .map((c) => ({ id: c.id, nameAr: c.nameAr, bankAr: c.bank.shortNameAr || c.bank.nameAr, check: byCard.get(c.id) }))
      .sort((a, b) => Number(b.check?.checked ?? false) - Number(a.check?.checked ?? false) || a.bankAr.localeCompare(b.bankAr, "ar") || a.nameAr.localeCompare(b.nameAr, "ar"));
  }, [all, q.data]);
  const done = rows.filter((r) => r.check?.checked).length;

  const mark = async (cardId: number, checked: boolean) => {
    setBusy(cardId);
    setFailed(null);
    try {
      const r = await fetch(`/api/admin/card-checks/${cardId}`, {
        method: "PUT",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ checked }),
      });
      if (!r.ok) throw new Error(String(r.status));
      await qc.invalidateQueries({ queryKey: ["admin-card-checks"] });
    } catch {
      setFailed("ما انحفظ التدقيق. جرّب مرة ثانية.");
    } finally {
      setBusy(null);
    }
  };

  const columns: DataColumn<Row>[] = [
    { key: "card", header: "البطاقة", cell: (r) => <bdi>{r.nameAr}</bdi> },
    { key: "bank", header: "البنك", cell: (r) => <bdi>{r.bankAr}</bdi> },
    {
      key: "checked",
      header: "مدقّقة",
      align: "center",
      cell: (r) => (
        <input
          type="checkbox"
          className="h-5 w-5"
          checked={r.check?.checked ?? false}
          disabled={busy === r.id}
          onChange={(e) => void mark(r.id, e.target.checked)}
          aria-label={`${r.nameAr}: مدقّقة`}
          data-testid={`check-card-${r.id}`}
        />
      ),
    },
    { key: "when", header: "آخر تغيير", align: "center", cell: (r) => (r.check ? formatDate(r.check.checkedAt) : "") },
  ];

  return (
    <AdminPage
      path="/admin/card-checks"
      title="تدقيق البطاقات"
      description="علّم البطاقة إذا تأكدت من رسومها السنوية، والإعفاء من الرسوم، وسقف المكافأة، والحد الأدنى للصرف، من صفحة البنك نفسها. النتيجة تبدأ بـ«يفوتك» بس إذا كانت كل بطاقات المحفظتين مدقّقة، وإلا تبدأ بالمجموع وتعلّم الفرق «تقدير»."
    >
      {q.isLoading || isLoading ? (
        <LoadingBlock rows={8} />
      ) : q.error ? (
        <ErrorBlock message={q.error instanceof Error ? q.error.message : undefined} />
      ) : (
        <>
          <SectionTitle>
            {formatNumber(done)} من {formatNumber(rows.length)} بطاقة مدقّقة
          </SectionTitle>
          {failed ? (
            <p className="mb-3 text-[15px] font-semibold leading-7" role="alert">
              {failed}
            </p>
          ) : null}
          <DataTable columns={columns} rows={rows} rowKey={(r) => r.id} caption="البطاقات وتدقيقها" />
        </>
      )}
    </AdminPage>
  );
}
