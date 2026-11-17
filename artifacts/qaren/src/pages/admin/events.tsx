import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { AdminPage } from "@/components/admin/shell";
import { ErrorBlock, LoadingBlock, SectionTitle } from "@/components/admin/kit";
import { DataTable, EmptyState, type DataColumn } from "@/components/rp/primitives";
import { formatNumber } from "@/lib/format";

/**
 * «سجل الأحداث» (17 Nov 2026, loop 1): our own count of the six events that tell whether the loop works, per Saudi
 * week (Sunday first), and where store visits came from. Read from GET /api/admin/events.
 */
interface WeekRow {
  week: string;
  name: string;
  events: number;
  visitors: number;
}
interface SourceRow {
  name: string;
  from: string;
  events: number;
  visitors: number;
}
interface EventsReply {
  weeks: number;
  rows: WeekRow[];
  sources: SourceRow[];
}

const EVENTS: { name: string; label: string }[] = [
  { name: "wallet_finish", label: "أكمل «صمّم محفظتي»" },
  { name: "store_open", label: "فتح صفحة متجر" },
  { name: "store_click", label: "ضغط «روح للمتجر»" },
  { name: "upgrade_click", label: "ضغط البطاقة المقترحة (يفوتك)" },
  { name: "apply_click", label: "ضغط «قدّم الآن»" },
  { name: "member_home_view", label: "رجع للرئيسية ومعه محفظة" },
];

const FROM_LABELS: Record<string, string> = {
  direct: "أول صفحة يفتحها (رابط أو بحث)",
  "/": "الرئيسية",
  "/my-wallet": "نتيجة «صمّم محفظتي»",
  "/shops": "قائمة المتاجر",
  "/offers": "العروض",
  "/cards": "البطاقات",
};

const WEEKS_SHOWN = 6;

function weekLabel(week: string): string {
  const d = new Date(`${week}T00:00:00`);
  return Number.isNaN(d.getTime()) ? week : `من ${d.toLocaleDateString("ar-SA-u-ca-gregory-nu-latn", { day: "numeric", month: "long" })}`;
}

function fromLabel(from: string): string {
  if (FROM_LABELS[from]) return FROM_LABELS[from];
  if (from.startsWith("/shops/")) return "صفحة متجر ثاني";
  if (from.startsWith("/cards/")) return "صفحة بطاقة";
  return from;
}

export default function AdminEvents() {
  const q = useQuery({
    queryKey: ["admin-events", WEEKS_SHOWN],
    queryFn: async (): Promise<EventsReply> => {
      const r = await fetch(`/api/admin/events?weeks=${WEEKS_SHOWN}`, { credentials: "include" });
      if (!r.ok) {
        const body = (await r.json().catch(() => null)) as { error?: string; message?: string } | null;
        throw new Error(body?.error ?? body?.message ?? `تعذّر جلب الأرقام (${r.status})`);
      }
      return (await r.json()) as EventsReply;
    },
  });

  const weeks = useMemo(() => [...new Set((q.data?.rows ?? []).map((r) => r.week))].sort().reverse().slice(0, WEEKS_SHOWN), [q.data]);
  const cell = useMemo(() => {
    const m = new Map<string, WeekRow>();
    for (const r of q.data?.rows ?? []) m.set(`${r.name}|${r.week}`, r);
    return m;
  }, [q.data]);

  const weekColumns: DataColumn<{ name: string; label: string }>[] = [
    { key: "event", header: "الحدث", cell: (e) => <b>{e.label}</b> },
    ...weeks.map<DataColumn<{ name: string; label: string }>>((w) => ({
      key: w,
      header: (
        <span>
          {weekLabel(w)}
          <br />
          المرات / الزوار
        </span>
      ),
      align: "center",
      cell: (e) => {
        const r = cell.get(`${e.name}|${w}`);
        return r ? (
          <bdi>
            {formatNumber(r.events)} / {formatNumber(r.visitors)}
          </bdi>
        ) : (
          "0"
        );
      },
    })),
  ];

  const sourceColumns: DataColumn<SourceRow>[] = [
    { key: "event", header: "الحدث", cell: (s) => EVENTS.find((e) => e.name === s.name)?.label ?? s.name },
    { key: "from", header: "جاء من", cell: (s) => <bdi>{fromLabel(s.from)}</bdi> },
    { key: "events", header: "المرات", align: "center", cell: (s) => formatNumber(s.events) },
    { key: "visitors", header: "الزوار", align: "center", cell: (s) => formatNumber(s.visitors) },
  ];

  return (
    <AdminPage
      path="/admin/events"
      title="سجل الأحداث"
      description="أرقامنا نحن، من قاعدة بياناتنا: كل أسبوع (يبدأ الأحد بتوقيت الرياض) كم مرة صار كل حدث، وكم زائر مختلف. الزائر رقم عشوائي من متصفحه، ما فيه اسم ولا جوال ولا بريد."
    >
      {q.isLoading ? (
        <LoadingBlock rows={6} />
      ) : q.error || !q.data ? (
        <ErrorBlock message={q.error instanceof Error ? q.error.message : undefined} />
      ) : weeks.length === 0 ? (
        <EmptyState title="ما فيه أحداث للحين" text="أول ما يكمّل زائر «صمّم محفظتي» أو يفتح صفحة متجر، يظهر هنا رقمه في أسبوعه." />
      ) : (
        <>
          <SectionTitle>كل أسبوع</SectionTitle>
          <DataTable columns={weekColumns} rows={EVENTS} rowKey={(e) => e.name} caption="عدد المرات وعدد الزوار المختلفين لكل حدث في كل أسبوع" />
          <SectionTitle>صفحة المتجر: من وين جا الزائر؟</SectionTitle>
          <p className="mb-3 text-[15px] leading-7">الصفحة اللي كان فيها قبل صفحة المتجر، آخر {formatNumber(WEEKS_SHOWN)} أسابيع. نتيجة «صمّم محفظتي» والرئيسية هي الحلقة اللي نقيسها.</p>
          <DataTable columns={sourceColumns} rows={q.data.sources} rowKey={(s) => `${s.name}|${s.from}`} empty="ما فيه زيارات لصفحات المتاجر للحين." />
        </>
      )}
    </AdminPage>
  );
}
