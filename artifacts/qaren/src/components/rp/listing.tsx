import { useState, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { ChevronDown } from "lucide-react";
import { Link } from "wouter";
import { FactGrid } from "./primitives";
import { FaqBlock, HowWePicked, MethodologyBlock, RelatedGuides } from "./template";

export function ListIntro({ topic }: { topic: "البطاقات" | "العروض" | "الاستثمار" }) {
  const ordering = topic === "البطاقات"
    ? "الترتيب العام يعتمد على صافي القيمة لإنفاق نموذجي. مع ملف إنفاق محفوظ يصبح «الأعلى قيمة لك» هو الافتراضي، ما لم تختر ترتيباً آخر."
    : topic === "العروض"
      ? "تظهر العروض الأحدث أولاً افتراضياً. ويختار ملخص الإجابة أعلى نسبة خصم معلنة، ثم أعلى سقف خصم عند التعادل."
      : "الترتيب العام يجمع الترخيص والرسوم والسيولة والتقييم الداخلي والشعبية؛ لا يعني ضمان العائد أو ملاءمة المنصة لك.";
  return <HowWePicked intro={`هذه قائمة ${topic} من بيانات الدليل المتاحة؛ قارن الشروط قبل اتخاذ قرارك.`} criteria={[
    { title: "كيف نرتّب", text: ordering },
    { title: "أنت تحدد نطاق المقارنة", text: "تغيّر التصنيفات والفلاتر الخيارات الظاهرة، وتتيح قائمة الترتيب اختيار المعيار المناسب." },
    { title: "ما لا نعرفه", text: "لا نعوّض البيانات غير المعلنة بأرقام تقديرية. راجع التفاصيل وتاريخ تحديث كل سجل." },
  ]} />;
}

export function ListClosing({ topic }: { topic: "البطاقات" | "العروض" | "الاستثمار" }) {
  const investment = topic === "الاستثمار";
  return <>
    <MethodologyBlock href="/how-we-compare" points={[
      { title: "بيانات الدليل", text: "ننقل الرسوم والشروط والمزايا من السجلات المتاحة. تاريخ التحديث هو تاريخ تحديث السجل وليس ضماناً لاستمرار الشروط." },
      { title: "المعلومات الناقصة", text: "«غير معلن» تعني أن المعلومة ليست متاحة؛ لا تعني صفراً أو إعفاءً من الرسوم." },
      { title: "حدود المقارنة", text: investment ? "العائد المعلن ليس عائداً مضموناً. الاستثمار ينطوي على مخاطر وقد تخسر جزءاً من رأس المال." : "الترتيب يساعد على المقارنة ولا يضمن الأهلية أو القبول أو قيمة التوفير الفعلية." },
      { title: "قبل اتخاذ القرار", text: "تحقق من أحدث التفاصيل لدى الجهة المصدرة." },
    ]} />
    <FaqBlock jsonLd items={[
      { q: "كيف أضيّق نطاق القائمة؟", a: "اختر التصنيف من الشريط العلوي ثم استخدم الفلاتر المتاحة. غيّر الترتيب لمقارنة الخيارات بمعيار آخر." },
      { q: "هل الخيار الأول مناسب للجميع؟", a: "لا. موقعه يعتمد على الترتيب والفلاتر المختارة، وليس توصية شخصية أو ضماناً للنتيجة." },
      { q: "ماذا تعني «غير معلن»؟", a: "المعلومة غير متاحة في السجل الحالي. تحقق منها لدى الجهة قبل اتخاذ القرار، ولا تعتبرها صفراً." },
      { q: "هل نتقاضى عمولة؟", a: "قد نحصل على عمولة عندما تنتقل إلى موقع بنك أو شركة عبر بعض الروابط. هذه العمولة لا ترفع أي خيار في الترتيب، ولا تمنع ظهور منتج لا يدفع عمولة. راجع صفحة «كيف نقارن؟» للتفاصيل." },
      { q: investment ? "هل العائد المعلن مضمون؟" : topic === "البطاقات" ? "كيف أرى قيمة البطاقة لإنفاقي؟" : "هل بطاقتي مؤهلة لكل عرض؟", a: investment ? "لا. العوائد والمخاطر تختلف، وقد تخسر جزءاً من رأس المال. راجع مستندات المنتج وشروطه." : topic === "البطاقات" ? "اضغط «احسبها لإنفاقك» وأدخل ملف إنفاقك. تُحسب القيم على الخادم؛ بطاقات الأميال تبقى خارج ترتيب الريالات." : "لا. افتح تفاصيل العرض وتحقق من البطاقات المؤهلة وسقف الخصم والحد الأدنى وتاريخ الانتهاء." },
    ]} />
    <RelatedGuides category={topic} />
  </>;
}

/**
 * NerdWallet-style icon sub-navigation: round mint icons with labels.
 * Desktop shows the first `limit` items plus an accessible «عرض الكل» toggle; phones scroll the full row.
 */
export function IconStrip({
  items,
  active,
  limit = 8,
  label = "التصنيفات",
}: {
  items: { label: string; href: string; icon: LucideIcon }[];
  active?: string;
  limit?: number;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const hasMore = items.length > limit;
  return (
    <nav className="rp-icon-strip" aria-label={label} data-expanded={open ? "true" : "false"}>
      <div className="rp-container">
        <ul className="rp-icon-strip-list" id="rp-icon-strip-list">
          {items.map(({ label: l, href, icon: Icon }, i) => {
            const isActive = active === href;
            const extra = hasMore && i >= limit && !isActive;
            return (
              <li key={href} className={extra ? "rp-icon-strip-extra" : undefined}>
                <Link
                  href={href}
                  aria-current={isActive ? "page" : undefined}
                  data-testid={`strip-${href}`}
                  className="rp-icon-strip-item"
                >
                  <span className="rp-icon-strip-disc"><Icon className="h-5 w-5" aria-hidden /></span>
                  <span className="rp-icon-strip-label">{l}</span>
                </Link>
              </li>
            );
          })}
          {hasMore && (
            <li className="rp-icon-strip-more">
              <button
                type="button"
                className="rp-icon-strip-item"
                aria-expanded={open}
                aria-controls="rp-icon-strip-list"
                data-testid="button-strip-see-all"
                onClick={() => setOpen((v) => !v)}
              >
                <span className="rp-icon-strip-disc"><ChevronDown className={`h-5 w-5 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden /></span>
                <span className="rp-icon-strip-label">{open ? "عرض أقل" : `عرض الكل (${items.length})`}</span>
              </button>
            </li>
          )}
        </ul>
      </div>
    </nav>
  );
}

export type ComparisonColumn = string;

/** Column headers for the comparison list; hidden on phones where rows stack with inline labels. */
export function ComparisonHead({ columns }: { columns: [string, string, string, string, string, string] }) {
  void columns;
  return null;
}

export type ComparisonCell = { label: string; value: ReactNode; sub?: ReactNode; testId?: string };

/** One comparison-table row body: media + name, four data cells, actions. */
export function ComparisonCells({
  media,
  title,
  sub,
  cells,
  actions,
}: {
  media: ReactNode;
  title: ReactNode;
  sub?: ReactNode;
  cells: ComparisonCell[];
  actions: ReactNode;
}) {
  return (
    <div className="rp-list-row-main">
      <div className="rp-list-row-media">{media}</div>
      <div className="rp-list-row-name min-w-0">
        <h3>{title}</h3>
        {sub && <div className="rp-list-row-sub">{sub}</div>}
      </div>
      <div className="rp-list-row-facts"><FactGrid facts={cells.map(c => ({ label: c.label, value: <span data-testid={c.testId}>{c.value}{c.sub && <small className="block text-[14px] font-normal">{c.sub}</small>}</span> }))} columns={cells.length} /></div>
      <div className="rp-list-row-actions">{actions}</div>
    </div>
  );
}

/** Wrapper that opts a list into the table look. */
export function ComparisonTable({ head, children, testId }: { head: ReactNode; children: ReactNode; testId?: string }) {
  return (
    <div className="rp-list-rows" data-testid={testId}>
      {head}
      <div className="space-y-6">{children}</div>
    </div>
  );
}
