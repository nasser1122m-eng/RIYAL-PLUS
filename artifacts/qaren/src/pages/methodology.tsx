import { Link } from "wouter";
import {
  NoticeBox,
  SectionHeading,
  StickyToc,
} from "@/components/rp/primitives";
import { PageBand } from "@/components/rp/shell";
import { FaqBlock, MethodologyBlock, SummaryBox } from "@/components/rp/template";
import "@/components/rp/hubs.css";
import {
  AGE_BAND_FACTORS,
  AGE_BAND_LABELS,
  DEPENDANT_FACTOR,
  NO_CLAIMS_DISCOUNT,
  REGION_FACTORS,
  REGION_LABELS,
  driverAgeFactor,
} from "@/lib/finance-estimates";
import { BandArt } from "@/components/rp/band-art";
import { usePageMeta } from "@/lib/page-meta";
import { AWARD_RULES } from "@/lib/card-picks";
import { CARDS_ONLY, INSURANCE_ENABLED, INVESTMENTS_ENABLED, LOANS_ENABLED, OFFERS_ENABLED, SALARY_QUESTIONS } from "@/lib/features";

/** The estimates section explains the insurance and loans maths; it goes when both are switched off. */
const FINANCE_ESTIMATES = INSURANCE_ENABLED || LOANS_ENABLED;

const TOC = [
  { id: "cards", label: "كيف نقيّم البطاقات" },
  { id: "awards", label: "كيف نختار «اختيارات ريال+»" },
  { id: "offers", label: "كيف نعرض العروض" },
  { id: "investing", label: "كيف نعرض بيانات الاستثمار" },
  { id: "finance-estimates", label: "كيف نقدّر التأمين والتمويل" },
  { id: "revenue", label: "كيف نكسب المال" },
  { id: "contact", label: "تواصل معنا" },
].filter((item) => !(item.id === "offers" && !OFFERS_ENABLED) && !(item.id === "investing" && !INVESTMENTS_ENABLED) && !(item.id === "finance-estimates" && !FINANCE_ESTIMATES));

const sectionClass =
  "scroll-mt-24 space-y-3 text-[17px] leading-8 text-[var(--rp-ink-700)]";

export default function Methodology() {
  usePageMeta({ title: "كيف نقارن؟ منهجية ريال بلس", description: CARDS_ONLY ? "كيف نرتب البطاقات، وكيف نقدّر قيمتها بالريال، وماذا نفعل بالمعلومة الناقصة، وكيف نكسب المال." : "كيف نرتب البطاقات والعروض والمنصات، وكيف نقدّر القيمة، وماذا نفعل بالمعلومة الناقصة، وكيف نكسب المال." });
  return (
    <div className="rp-hub">
      <PageBand art={<BandArt illus="compare" />} disclosure={false}
        title="كيف نقارن؟"
        dek="منهجية واضحة لفهم ما يدخل في التقييم، من أين تأتي البيانات، وما الذي لا ندّعي معرفته."
        crumbs={[{ label: "كيف نقارن؟" }]}
      />
      <div className="rp-container rp-hub-content">
        <SummaryBox title="مبادئ المقارنة" points={[CARDS_ONLY ? "نقارن البيانات اللي ينشرها البنك، ولا نعدك برقم مضمون." : "نقارن البيانات المسجلة ولا نعدك بعائد مضمون.", "النتائج الشخصية تعتمد على إنفاقك والرسوم والمكافآت المتاحة.", "المعلومة الناقصة تظهر «غير معلن»، ولا تصبح صفراً.", "تحقق من أحدث التفاصيل لدى الجهة المصدرة."]} />
        <MethodologyBlock title="كيف نحسب كل رقم" points={[
          { title: "صافي القيمة السنوية", text: "يحسب الخادم المكافآت السنوية لإنفاقك المعلن، ثم يطرح الرسوم السنوية وتكلفة المشتريات الدولية. لا نضيف قيمة نقدية للصالات أو التأمين." },
          { title: "الكاش باك والنقاط", text: "نستخدم معدلات الكسب حسب فئة الإنفاق، مع سقف الكاش باك الشهري عند توفره. النقاط تحتاج قيمة تحويل معلنة؛ الأميال لا تتحول إلى ريالات في الترتيب." },
          { title: "رسوم العملات", text: "تُحسب من إنفاقك الدولي الشهري ومعدل رسوم العملات، على مدار السنة. إن لم تنفق دولياً فلا تكلفة عملات في التقدير؛ وإلا فالرسوم المفقودة تمنع حساب صافي القيمة." },
          ...(OFFERS_ENABLED || INVESTMENTS_ENABLED ? [{ title: "العروض والعوائد الاستثمارية", text: "ننقل الخصم والعائد كما تعلنه الجهة، مع شروط الإنفاق والرسوم والسيولة. العائد المعلن ليس ضماناً، وما ينقص من الأرقام يظهر «غير معلن»." }] : []),
          SALARY_QUESTIONS
            ? { title: "الترتيب والأهلية", text: "ترتّب الحاسبة البطاقات القابلة للحساب بصافي القيمة مع تقديم المستوفية للراتب. ترتيب القيم في الدليل حسب صافي القيمة للإنفاق المبيّن. أهلية الراتب ليست موافقة ائتمانية." }
            : { title: "الترتيب والأهلية", text: "نرتّب البطاقات القابلة للحساب بصافي القيمة للإنفاق المبيّن. ما نسألك عن دخلك ولا عن وضعك، فالترتيب ما يعني أنك مؤهل للبطاقة: شروط الأهلية والموافقة عند البنك." },
          { title: "الرسوم السنوية", text: "نخصم الرسوم السنوية المسجلة حتى عند وجود إعفاء للسنة الأولى؛ الإعفاء يظهر كمعلومة منفصلة ولا يغيّر التقدير السنوي المتكرر." },
        ]} />
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0 space-y-12">
          <section id="cards" className={sectionClass}>
            <SectionHeading title="كيف نقيّم البطاقات" rule />
            <p>
              يوازن تقييم البطاقة بين الرسوم السنوية، ونسبة المكافآت الفعلية حسب
              فئة الإنفاق، والحد الأدنى للراتب، والمزايا المنشورة مثل رسوم
              العملات الأجنبية وصالات المطارات والتأمين. لا تكفي نسبة كاش باك
              مرتفعة وحدها إذا كان سقفها منخفضاً أو رسوم البطاقة تلتهم قيمتها.
            </p>
            <p>
              تعرض الحاسبة ترتيباً شخصياً بصافي المكافآت السنوية بعد خصم الرسوم،
              بينما يعتمد ترتيب القوائم العام على الخصائص المنشورة وقابلية
              الاستفادة منها.
            </p>
          </section>

          <AwardsSection />

          {OFFERS_ENABLED && <section id="offers" className={sectionClass}>
            <SectionHeading title="كيف نعرض العروض" rule />
            <p>
              نعرض الخصم والحد الأقصى وشروط الأهلية كما هي مسجلة في تفاصيل
              العرض، ونوضح تاريخ آخر تحديث بجانب البيانات. لا نجمع شروط عروض
              مختلفة في نتيجة واحدة.
            </p>
          </section>}

          {INVESTMENTS_ENABLED && <section id="investing" className={sectionClass}>
            <SectionHeading title="كيف نعرض بيانات الاستثمار" rule />
            <p>
              ننقل الحد الأدنى والرسوم والسيولة والعائد ونسبة التعثر كما تنشرها
              المنصة. إذا لم تنشر المنصة مقياساً نعرض «غير معلن» بدلاً من تقدير
              رقم أو اشتقاق عائد مفترض.
            </p>
            <NoticeBox>
              لا تُعد المعلومات المعروضة نصيحة استثمارية. الاستثمار ينطوي على
              مخاطر، وقد تنخفض قيمة رأس المال. راجع المصدر الرسمي واستعن بمختص
              مرخص قبل اتخاذ قرارك.
            </NoticeBox>
          </section>}

          {FINANCE_ESTIMATES && <FinanceEstimatesSection />}

          <section id="revenue" className={sectionClass}>
            <SectionHeading title="كيف نكسب المال" rule />
            <p>
              قد يحصل ريال بلس على عمولة عندما ينتقل المستخدم إلى موقع بنك أو
              شركة عبر بعض الروابط. هذه العمولة لا ترفع بطاقة في الترتيب، ولا
              تغيّر تقييمها، ولا تمنع ظهور منتج لا يدفع عمولة.
            </p>
          </section>

          <section id="contact" className={sectionClass}>
            <SectionHeading title="تواصل معنا" rule />
            <p>
              إذا وجدت رقماً تغير أو شرطاً ناقصاً، أرسل رابط الصفحة واسم المصدر
              إلى فريق ريال بلس عبر صفحة{" "}
              <Link href="/contact" className="font-semibold text-[var(--rp-green-700)] underline underline-offset-4">تواصل معنا</Link>.
              نراجع البلاغ ونحدّث تاريخ آخر تعديل عند تصحيح البيانات.
            </p>
          </section>
        </div>
        <aside>
          <StickyToc items={TOC} />
        </aside>
      </div>
      <MethodologyBlock title="ما لا نفعله أبداً" points={[
        { title: "لا نجوم مصطنعة", text: "لا نقدم النجوم أو أرقام التقييم بديلاً عن الرسوم والمكافآت والشروط التي تستطيع مراجعتها." },
        { title: "لا أرقام مخترعة", text: "لا نفترض رقماً ما نشره البنك، ولا نحوّل الأميال والنقاط إلى ريالات إلا بتقدير مكتوب مصدره، ولا نقدم نتيجة تقديرية على أنها ربح مضمون." },
        ...(OFFERS_ENABLED ? [{ title: "لا خلط بين العروض", text: "كل عرض يحتفظ بأهليته وسقفه وتاريخ انتهائه؛ لا نركب شروط عروض مختلفة لنصنع وفراً غير موجود." }] : []),
      ]} />
      <FaqBlock items={[
        { q: "لماذا تظهر «غير معلن»؟", a: "لأن البيانات المطلوبة غير متاحة. غياب الرسوم أو معدل المكافآت اللازم قد يمنع حساب صافي القيمة؛ لا نستبدل المجهول بصفر." },
        { q: "هل صافي القيمة يشمل كل تكاليف البطاقة؟", a: "يشمل التقدير المكافآت والرسوم السنوية ورسوم العملات للإنفاق المدخل، ولا يحسب فوائد التمويل أو رسوم التأخر والسحب. راجع جدول البنك." },
        { q: "هل أعلى قيمة تعني قبول طلبي؟", a: "لا. النتيجة تقديرية وليست توصية ائتمانية، والبنك يحدد الموافقة والشروط النهائية." },
        ...(INVESTMENTS_ENABLED ? [{ q: "هل العائد الاستثماري مضمون؟", a: "لا. ننقل العائد المعلن فقط؛ الاستثمار ينطوي على مخاطر وقد يؤدي إلى خسارة رأس المال." }] : []),
      ]} />
      </div>
    </div>
  );
}

/** Rendered from the same rule list the cards page uses, so the page cannot drift from the code. */
function AwardsSection() {
  return (
    <section id="awards" className={sectionClass} data-testid="section-award-rules">
      <SectionHeading title="كيف نختار «اختيارات ريال+»" rule />
      <p>
        في أعلى صفحة البطاقات تظهر «اختيارات ريال+ لهذا الشهر»: بطاقة واحدة لكل معيار ثابت. لا يختارها محرر ولا تدخل
        فيها عمولة أو نقاط «نجوم ريال+»؛ يحسبها الموقع من بيانات البطاقات المنشورة كلما تغيّرت، والشهر المكتوب هو شهر العرض.
      </p>
      <dl className="divide-y divide-[var(--rp-line)] border-y border-[var(--rp-line)]">
        {AWARD_RULES.map((r) => (
          <div key={r.key} className="grid gap-1 py-3 sm:grid-cols-[240px_minmax(0,1fr)] sm:gap-6">
            <dt className="font-bold text-[var(--rp-ink-900)]">{r.title}</dt>
            <dd>{r.rule}</dd>
          </div>
        ))}
      </dl>
      <ul className="list-disc space-y-2 ps-6">
        <li><b>التعادل:</b> إذا تساوت بطاقتان أو أكثر في المركز الأول لا نمنح الاختيار لأيّ منها، ولا نختار واحدة عشوائياً.</li>
        <li><b>اختيار واحد لكل بطاقة:</b> إذا فازت بطاقة بأكثر من معيار تحمل أولها بحسب ترتيب القائمة أعلاه، ويُحذف المعيار الآخر بدلاً من إعطائه للبطاقة التالية، حتى تبقى عبارة «الأعلى» صحيحة حرفياً.</li>
        <li><b>القائمة الكاملة فقط:</b> عند اختيار فئة أو بحث أو تصفية، أو إخفاء بطاقات لا تتأهل لها، تختفي الاختيارات لأن «الأفضل» عندها يكون داخل تلك النتائج فقط.</li>
        <li><b>المعلومة الناقصة:</b> البطاقة التي لا تنشر الرقم المطلوب لا تدخل في ذلك المعيار.</li>
      </ul>
    </section>
  );
}

const factor = (n: number) => `× ${n.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
const pct = (n: number) => `${Math.round(n * 100)}%`;

/** Generated from the same constants the hubs use, so the page cannot drift from the maths. */
function FinanceEstimatesSection() {
  const ages: [string, number][] = [["أقل من 21", 20], ["21–24", 22], ["25–29", 27], ["30 فأكثر", 35]];
  return (
    <section id="finance-estimates" className={sectionClass} data-testid="section-finance-estimates">
      <SectionHeading title="كيف نقدّر التأمين والتمويل" rule />
      <p>
        أرقام قسمي التأمين والتمويل تقديرية لإعطائك فكرة عن الفرق بين الخيارات، وليست عرض سعر. السعر النهائي تحدده
        الجهة بعد دراسة طلبك. إذا نقص رقم تحتاجه المعادلة لا نخمّنه: يظهر المنتج «غير معلن» ولا يدخل في الترتيب.
      </p>
      <h3 className="pt-2 text-[19px] font-bold text-[var(--rp-ink-900)]">قسط التمويل الشهري</h3>
      <p>
        نستخدم معادلة القسط الثابت المعروفة: القسط = المبلغ × ن ÷ (1 − (1 + ن)<sup>−المدة</sup>)، حيث «ن» هي
        النسبة السنوية ÷ 12، والمدة بالأشهر. نحسب على <b>أقل نسبة سنوية معلنة</b> للمنتج، ثم نضيف الرسوم الإدارية
        (نسبة من المبلغ بحدها الأقصى إن وُجد) إلى إجمالي السداد.
      </p>
      <p>
        يظهر المنتج «غير مؤهل» مع السبب إذا كان راتبك أقل من الحد الأدنى، أو المبلغ أو المدة خارج حدوده، أو يشترط
        تحويل الراتب ولم تختره، أو تجاوز القسط نسبة الاستقطاع القصوى من الراتب. هذا ليس قراراً ائتمانياً.
      </p>
      <h3 className="pt-2 text-[19px] font-bold text-[var(--rp-ink-900)]">قسط التأمين التقديري</h3>
      <ul className="list-disc space-y-2 ps-6">
        <li><b>المركبات الشامل:</b> الأعلى بين السعر الأدنى للخطة و(قيمة السيارة × نسبة الخطة)، ثم معامل عمر السائق، ثم خصم عدم المطالبات.</li>
        <li><b>ضد الغير:</b> السعر الأساسي للخطة × معامل عمر السائق × (1 − خصم عدم المطالبات).</li>
        <li><b>الطبي:</b> السعر الأساسي × معامل الفئة العمرية × (1 + عدد التابعين × {DEPENDANT_FACTOR}).</li>
        <li><b>السفر:</b> السعر الأسبوعي × معامل الوجهة × عدد الأسابيع (أي جزء من أسبوع يُحسب أسبوعاً).</li>
        <li><b>المنازل:</b> الأعلى بين السعر الأدنى للخطة و(قيمة العقار × نسبة الخطة).</li>
      </ul>
      <div className="grid gap-4 sm:grid-cols-2">
        <FactorTable title="عمر السائق" rows={ages.map(([label, age]) => [label, factor(driverAgeFactor(age))])} />
        <FactorTable title="سنوات بلا مطالبات" rows={NO_CLAIMS_DISCOUNT.map((d, i) => [i === NO_CLAIMS_DISCOUNT.length - 1 ? `${i} فأكثر` : String(i), d === 0 ? "بدون خصم" : `خصم ${pct(d)}`])} />
        <FactorTable title="الفئة العمرية (طبي)" rows={Object.entries(AGE_BAND_FACTORS).map(([k, v]) => [AGE_BAND_LABELS[k as keyof typeof AGE_BAND_LABELS], factor(v)])} />
        <FactorTable title="وجهة السفر" rows={Object.entries(REGION_FACTORS).map(([k, v]) => [REGION_LABELS[k as keyof typeof REGION_LABELS], factor(v)])} />
      </div>
      <p>
        «الأنسب لك» في التأمين هو أقل قسط تقديري، وعند التساوي نقدّم الأقل تحمّلاً. في التمويل هو أقل إجمالي سداد بين
        المنتجات التي تؤهلك. لا نضع وصف «الأقل» إلا إذا كان المنتج متفرداً بالرقم في القائمة المعروضة.
      </p>
    </section>
  );
}

function FactorTable({ title, rows }: { title: string; rows: [string, string][] }) {
  return (
    <table className="w-full border border-[var(--rp-line)] text-[15px]">
      <caption className="pb-2 text-start text-[15px] font-bold text-[var(--rp-ink-900)]">{title}</caption>
      <tbody>
        {rows.map(([label, value]) => (
          <tr key={label} className="border-t border-[var(--rp-line)]">
            <th scope="row" className="px-3 py-2 text-start font-semibold">{label}</th>
            <td className="px-3 py-2 text-start"><bdi>{value}</bdi></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
