import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { getListCardsQueryKey, useListCards } from "@workspace/api-client-react";
import { AdminPage } from "@/components/admin/shell";
import { ErrorBlock, LoadingBlock, SectionTitle } from "@/components/admin/kit";
import { DataTable, EmptyState, type DataColumn } from "@/components/rp/primitives";
import { formatNumber } from "@/lib/format";

/**
 * «سجل الأحداث» (17 Nov 2026, loop 1; bank clicks and returning wallets 18 Nov 2026): our own count of the events that
 * tell whether the loop works and which banks we send people to, per Saudi week (Sunday first). Read from
 * GET /api/admin/events. The team's own browsers (?team=1) are left out of every number.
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
interface BankRow {
  week: string;
  bank: string;
  clicks: number;
  visitors: number;
  other: number;
}
interface CardRow {
  bank: string;
  card: string;
  clicks: number;
  visitors: number;
}
interface ReturnRow {
  week: string;
  returning: number;
  storeClicks: number;
}
/** Release A3 (19 Nov 2026): per `?src=` in the landing link, visits and saved wallets. */
interface ChannelRow {
  src: string;
  visits: number;
  visitors: number;
  wallets: number;
  walletsFirst: number;
}
interface EventsReply {
  weeks: number;
  rows: WeekRow[];
  sources: SourceRow[];
  banks?: BankRow[];
  cards?: CardRow[];
  channels?: ChannelRow[];
  team?: number;
  returning?: ReturnRow[];
  held?: { cardId: number; count: number }[];
  viaNames?: { name: string; store: string; count: number }[];
}

const EVENTS: { name: string; label: string }[] = [
  { name: "bank_outbound_click", label: "ضغط رابط بنك («قدّم الآن» وغيره)" },
  { name: "apply_click", label: "ضغط «قدّم الآن»" },
  { name: "offer_click", label: "فتح عرض بنك" },
  { name: "wallet_finish", label: "أكمل «صمّم محفظتي»" },
  { name: "store_open", label: "فتح صفحة متجر" },
  { name: "store_click", label: "ضغط «روح للمتجر»" },
  { name: "upgrade_click", label: "ضغط البطاقة المقترحة (يفوتك)" },
  { name: "member_home_view", label: "رجع للرئيسية ومعه محفظة" },
  { name: "visit_start", label: "بداية زيارة" },
  { name: "statement_ok", label: "كشف حساب انقرأ" },
  { name: "statement_failed", label: "كشف حساب ما انقرأ" },
  { name: "plus_offer_tap", label: "ضغط «اشترك بـ 15 ريال»" },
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
  // Bank and card names from the catalogue (the log keeps slugs only).
  const { data: catalogue = [] } = useListCards({ limit: 250 }, { query: { queryKey: getListCardsQueryKey({ limit: 250 }) } });
  const names = useMemo(() => {
    const banks = new Map<string, string>();
    const cards = new Map<string, string>();
    for (const c of catalogue) {
      cards.set(c.slug, c.nameAr);
      banks.set(c.bank.slug, c.bank.shortNameAr || c.bank.nameAr);
    }
    return { banks, cards };
  }, [catalogue]);
  const byId = useMemo(() => new Map(catalogue.map((c) => [c.id, { nameAr: c.nameAr, bankAr: c.bank.shortNameAr || c.bank.nameAr }])), [catalogue]);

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

  const bankColumns: DataColumn<BankRow>[] = [
    { key: "week", header: "الأسبوع", cell: (b) => weekLabel(b.week) },
    { key: "bank", header: "البنك", cell: (b) => <bdi>{names.banks.get(b.bank) ?? b.bank}</bdi> },
    { key: "clicks", header: "«قدّم الآن»", align: "center", cell: (b) => formatNumber(b.clicks) },
    { key: "visitors", header: "زوار مختلفين", align: "center", cell: (b) => formatNumber(b.visitors) },
    { key: "other", header: "روابط البنك الثانية", align: "center", cell: (b) => formatNumber(b.other) },
  ];

  const cardColumns: DataColumn<CardRow>[] = [
    { key: "card", header: "البطاقة", cell: (c) => <bdi>{names.cards.get(c.card) ?? c.card}</bdi> },
    { key: "bank", header: "البنك", cell: (c) => <bdi>{names.banks.get(c.bank) ?? c.bank}</bdi> },
    { key: "clicks", header: "«قدّم الآن»", align: "center", cell: (c) => formatNumber(c.clicks) },
    { key: "visitors", header: "زوار مختلفين", align: "center", cell: (c) => formatNumber(c.visitors) },
  ];

  const returnColumns: DataColumn<ReturnRow>[] = [
    { key: "week", header: "الأسبوع", cell: (r) => weekLabel(r.week) },
    { key: "returning", header: "محافظ رجعت", align: "center", cell: (r) => formatNumber(r.returning) },
    { key: "clicks", header: "ضغطات «روح للمتجر» منها", align: "center", cell: (r) => formatNumber(r.storeClicks) },
    {
      key: "per",
      header: "لكل محفظة رجعت",
      align: "center",
      cell: (r) => (r.returning > 0 ? (r.storeClicks / r.returning).toLocaleString("en-US", { maximumFractionDigits: 1 }) : "0"),
    },
  ];

  const heldColumns: DataColumn<{ cardId: number; count: number }>[] = [
    { key: "card", header: "البطاقة", cell: (h) => <bdi>{byId.get(h.cardId)?.nameAr ?? `#${h.cardId}`}</bdi> },
    { key: "bank", header: "البنك", cell: (h) => <bdi>{byId.get(h.cardId)?.bankAr ?? ""}</bdi> },
    { key: "count", header: "محافظ قالت إنها معها", align: "center", cell: (h) => formatNumber(h.count) },
  ];

  const viaColumns: DataColumn<{ name: string; store: string; count: number }>[] = [
    { key: "name", header: "الاشتراك كما كُتب", cell: (v) => <bdi>{v.name}</bdi> },
    { key: "store", header: "المتجر", cell: (v) => (v.store === "apple" ? "آبل" : v.store === "google" ? "قوقل بلاي" : v.store) },
    { key: "count", header: "كم مرة", align: "center", cell: (v) => formatNumber(v.count) },
  ];

  const channelColumns: DataColumn<ChannelRow>[] = [
    { key: "src", header: "المصدر", cell: (c) => (c.src === "direct" ? "مباشر (بدون src)" : <bdi dir="ltr">src={c.src}</bdi>) },
    { key: "visits", header: "الزيارات", align: "center", cell: (c) => formatNumber(c.visits) },
    { key: "visitors", header: "زوار مختلفين", align: "center", cell: (c) => formatNumber(c.visitors) },
    { key: "wallets", header: "حفظوا محفظة بنفس الزيارة", align: "center", cell: (c) => formatNumber(c.wallets) },
    { key: "walletsFirst", header: "حفظوا محفظة وأول جيّتهم منه", align: "center", cell: (c) => formatNumber(c.walletsFirst) },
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
      description="أرقامنا نحن، من قاعدة بياناتنا: كل أسبوع (يبدأ الأحد بتوقيت الرياض) كم مرة صار كل حدث، وكم زائر مختلف. الزائر رقم عشوائي من متصفحه، ما فيه اسم ولا جوال ولا بريد. متصفحات الفريق (رابط ?team=1) ما تنحسب."
    >
      {q.isLoading ? (
        <LoadingBlock rows={6} />
      ) : q.error || !q.data ? (
        <ErrorBlock message={q.error instanceof Error ? q.error.message : undefined} />
      ) : weeks.length === 0 ? (
        <EmptyState title="ما فيه أحداث للحين" text="أول ما يضغط زائر «قدّم الآن» أو يكمّل «صمّم محفظتي»، يظهر هنا رقمه في أسبوعه." />
      ) : (
        <>
          <SectionTitle>المحافظ اللي رجعت</SectionTitle>
          <p className="mb-3 text-[15px] leading-7">
            متصفح كمّل «صمّم محفظتي» في آخر 30 يوم قبل الأسبوع، ورجع خلال الأسبوع للرئيسية أو لصفحة متجر. وجنبه كم مرة ضغط «روح للمتجر». الرقم حد أدنى واتجاه: سفاري يمسح بيانات
            الموقع بعد 7 أيام بدون زيارة، فبعض اللي رجعوا يبانون جدد.
          </p>
          <DataTable columns={returnColumns} rows={q.data.returning ?? []} rowKey={(r) => r.week} empty="ما فيه محافظ رجعت للحين." />

          <SectionTitle>كل أسبوع</SectionTitle>
          <DataTable columns={weekColumns} rows={EVENTS} rowKey={(e) => e.name} caption="عدد المرات وعدد الزوار المختلفين لكل حدث في كل أسبوع" />

          <SectionTitle>«قدّم الآن» لكل بنك</SectionTitle>
          <p className="mb-3 text-[15px] leading-7">ضغطات توصل لصفحة البنك، مو طلبات ولا موافقات. البنك وحده يقدر يأكدها، برابط متتبّع في اتفاق.</p>
          <DataTable columns={bankColumns} rows={q.data.banks ?? []} rowKey={(b) => `${b.week}|${b.bank}`} empty="ما فيه ضغطات على روابط البنوك للحين." />

          <SectionTitle>«قدّم الآن» لكل بطاقة</SectionTitle>
          <p className="mb-3 text-[15px] leading-7">آخر {formatNumber(WEEKS_SHOWN)} أسابيع، الأكثر أولاً.</p>
          <DataTable columns={cardColumns} rows={q.data.cards ?? []} rowKey={(c) => `${c.bank}|${c.card}`} empty="ما فيه ضغطات على «قدّم الآن» للحين." />

          <SectionTitle>البطاقات اللي معهم</SectionTitle>
          <p className="mb-3 text-[15px] leading-7">
            كل محفظة تكمّل «صمّم محفظتي» تزيد واحد لكل بطاقة قال إنها معه، في أسبوعها. رقم مجمّع فقط: ما نحفظ معه الزائر ولا الصفحة. يرتّب أول البطاقات
            اللي يدقّقها محلل البيانات.
          </p>
          <DataTable columns={heldColumns} rows={q.data.held ?? []} rowKey={(h) => String(h.cardId)} empty="ما فيه محافظ قالت إن معها بطاقات للحين." />

          <SectionTitle>اشتراكات كتبها العملاء بأنفسهم</SectionTitle>
          <p className="mb-3 text-[15px] leading-7">
            لما يطلع في الكشف دفعة عبر آبل أو قوقل بلاي ويكتب العميل اسم اشتراك مو في قائمتنا، ينحسب الاسم هنا. رقم مجمّع فقط: الاسم والمتجر والأسبوع، بدون
            الزائر ولا حسابه ولا المبلغ. الأكثر تكراراً هو اللي نقرأ سعره ونضيفه للقائمة أول.
          </p>
          <DataTable columns={viaColumns} rows={q.data.viaNames ?? []} rowKey={(v) => `${v.store}|${v.name}`} empty="ما كتب أحد اسم اشتراك للحين." />

          <SectionTitle>من وين جوا الزوار؟</SectionTitle>
          <p className="mb-3 text-[15px] leading-7">كل زيارة تبدأ برابط فيه ?src= (مثل x أو tt أو wa) تنحسب لمصدرها، والزيارة بدون مصدر «مباشر». «حفظوا محفظة» يعني أكملوا «صمّم محفظتي». المحافظ اللي انحفظت قبل 19 نوفمبر ما فيها مصدر، فما تنحسب هنا.</p>
          <DataTable columns={channelColumns} rows={q.data.channels ?? []} rowKey={(c) => c.src} empty="ما فيه زيارات مسجلة للحين." />

          <SectionTitle>صفحة المتجر: من وين جا الزائر؟</SectionTitle>
          <p className="mb-3 text-[15px] leading-7">الصفحة اللي كان فيها قبل صفحة المتجر، آخر {formatNumber(WEEKS_SHOWN)} أسابيع. نتيجة «صمّم محفظتي» والرئيسية هي الحلقة اللي نقيسها.</p>
          <DataTable columns={sourceColumns} rows={q.data.sources ?? []} rowKey={(s) => `${s.name}|${s.from}`} empty="ما فيه زيارات لصفحات المتاجر للحين." />

          {q.data.team ? <p className="mt-6 text-[15px] leading-7">أحداث متصفحات الفريق بنفس المدة (ما انحسبت فوق): {formatNumber(q.data.team)}.</p> : null}
        </>
      )}
    </AdminPage>
  );
}
