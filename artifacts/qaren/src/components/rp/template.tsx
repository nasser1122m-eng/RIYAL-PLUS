import { useEffect, useId, useState, type ReactNode } from "react";
import { Link } from "wouter";
import { ArrowLeft, BadgeCheck, Calculator, Check, ChevronDown, CreditCard, GitCompareArrows, Minus, Scale, Plane, Store, Wallet, ChartNoAxesCombined, type LucideIcon } from "lucide-react";
import { ARTICLES, type Article } from "@/lib/articles";
import { ArticleCard, FactGrid, type Fact } from "./primitives";
import { Details } from "./decision";
import "./template.css";
import { FadeUp } from "./motion";
import { isClosed } from "@/lib/features";

export type TemplateAction = { href: string; label: string };
export type TemplateSectionProps = { id?: string; title: string; kicker?: string; description?: string; action?: TemplateAction; major?: boolean; tone?: "plain" | "tint"; children: ReactNode;
  /** Fade up once on scroll. Static content only: never on a section that can hold a fixed tray. */
  reveal?: boolean };
function Action({ action, button = false }: { action: TemplateAction; button?: boolean }) {
  const cls = button ? "btn-primary rp-template-action" : "rp-template-action";
  const content = <>{action.label}<ArrowLeft size={16} aria-hidden /></>;
  return action.href.startsWith("#") ? <a className={cls} href={action.href}>{content}</a> : <Link className={cls} href={action.href}>{content}</Link>;
}
export function TemplateSection({ id, title, kicker, description, action, major = false, tone = "plain", children, reveal = false }: TemplateSectionProps) {
  const className = `rp-template-section rp-template-section--${tone}`;
  const body = <><header className="rp-template-heading"><div>{kicker && <p className="rp-template-kicker">{kicker}</p>}<h2 className={`rp-section-title${major ? " rp-section-title--major" : ""}`}>{title}</h2>{description && <p className="rp-template-description">{description}</p>}</div>{action && <Action action={action} />}</header>{children}</>;
  return reveal ? <FadeUp as="section" id={id} className={className}>{body}</FadeUp> : <section id={id} className={className}>{body}</section>;
}
export type TemplatePoint = { title: string; text: string };
export function HowWePicked({ title = "كيف اخترنا", intro, criteria, href = "/how-we-compare" }: { title?: string; intro: string; criteria: TemplatePoint[]; href?: string }) {
  return <TemplateSection title={title} reveal><div className="rp-template-picked"><p className="rp-template-lead">{intro}</p><ul className="rp-template-criteria">{criteria.map((p, i) => <li key={i}><Check aria-hidden size={20} /><div><h3>{p.title}</h3><p>{p.text}</p></div></li>)}</ul><Action action={{ href, label: "كيف نقارن؟" }} /></div></TemplateSection>;
}
export function MethodologyBlock({ title = "منهجيتنا", points, href }: { title?: string; points: TemplatePoint[]; href?: string }) {
  return <TemplateSection title={title} tone="tint" reveal><div className="rp-template-method">{points.map((p, i) => <div key={i}><h3>{p.title}</h3><p>{p.text}</p></div>)}</div>{href && <Action action={{ href, label: "اقرأ منهجية المقارنة" }} />}</TemplateSection>;
}
export type FaqItem = { q: string; a: ReactNode };
/** JSON-LD deliberately includes only plain-string answers. */
export function FaqBlock({ title = "أسئلة شائعة", items, idPrefix, jsonLd = false }: { title?: string; items: FaqItem[]; idPrefix?: string; jsonLd?: boolean }) {
  const uniqueId = useId();
  const plain = items.filter((item): item is { q: string; a: string } => typeof item.a === "string");
  return <TemplateSection title={title} reveal><div className="rp-template-faq">{items.map((item, i) => <div id={`${idPrefix ?? uniqueId}-${i}`} key={i}><Details summary={item.q}>{item.a}</Details></div>)}</div>{jsonLd && plain.length > 0 && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: plain.map(item => ({ "@type": "Question", name: item.q, acceptedAnswer: { "@type": "Answer", text: item.a } })) }).replace(/</g, "\\u003c") }} />}</TemplateSection>;
}
export function RelatedGuides({ title = "أدلة ذات صلة", category, slugs, limit = 3 }: { title?: string; category?: Article["category"]; slugs?: string[]; limit?: number }) {
  const articles = (slugs ? slugs.flatMap(slug => ARTICLES.filter(a => a.slug === slug)) : ARTICLES).filter(a => !category || a.category === category).slice(0, Math.max(0, limit));
  if (!articles.length) return null;
  return <TemplateSection title={title} action={{ href: "/learn", label: "عرض الكل" }} reveal><div className="rp-template-grid rp-template-guides">{articles.map(a => <ArticleCard key={a.slug} {...a} href={`/learn/${a.slug}`} />)}</div></TemplateSection>;
}
export const TOOL_REGISTRY = {
  "/where-to-pay": { icon: Store, title: "وين أدفع اليوم؟", text: "اختر المتجر، ونقول لك أي بطاقة من بطاقاتك تستخدم." },
  "/current-card": { icon: Scale, title: "هل بطاقتك الحالية تخسّرك؟", text: "قارن صافي قيمة بطاقتك السنوية بأفضل بطاقة لنفس الإنفاق." },
  "/best-card": { icon: CreditCard, title: "أي بطاقة تناسبك؟", text: "قارن صافي قيمة البطاقات بناءً على إنفاقك." },
  "/wallet": { icon: Wallet, title: "صمّم محفظتك", text: "وزّع إنفاقك على البطاقات التي تناسب استخدامك." },
  "/travel": { icon: Plane, title: "جاهز للسفر", text: "راجع رسوم العملات ومزايا السفر قبل رحلتك." },
  "/calculators": { icon: Calculator, title: "الحاسبات", text: "افهم أثر الرسوم والمكافآت على أرقامك." },
  "/compare": { icon: GitCompareArrows, title: "قارن خياراتك", text: "استعرض التفاصيل جنباً إلى جنب." },
  "/cards/compare": { icon: CreditCard, title: "مقارنة البطاقات", text: "قارن الرسوم والمزايا والشروط المنشورة." },
  "/investments/compare": { icon: ChartNoAxesCombined, title: "مقارنة الاستثمار", text: "قارن العوائد المعلنة والرسوم والمخاطر." },
} satisfies Record<string, { icon: LucideIcon; title: string; text: string }>;
export type ToolKey = keyof typeof TOOL_REGISTRY;
export function HubToolsRow({ tools }: { tools: ToolKey[] }) {
  // A tool that belongs to a switched-off section (lib/features.ts) is not offered.
  return <div className="rp-template-grid rp-template-tools">{tools.filter(key => !isClosed(key)).map(key => { const tool = TOOL_REGISTRY[key]; const Icon = tool.icon; return <Link key={key} href={key} className="rp-template-tool"><span className="rp-template-disc"><Icon size={24} aria-hidden /></span><div><h3>{tool.title}</h3><p>{tool.text}</p></div><ArrowLeft size={20} aria-hidden /></Link>; })}</div>;
}
export function RelatedTools({ title = "أدوات ذات صلة", tools }: { title?: string; tools: ToolKey[] }) { return tools.some(key => !isClosed(key)) ? <TemplateSection title={title} reveal><HubToolsRow tools={tools} /></TemplateSection> : null; }
export function TermsExplained({ title = "مصطلحات تهمك", terms }: { title?: string; terms: { term: string; definition: string }[] }) {
  return <TemplateSection title={title} reveal><dl className="rp-template-grid rp-template-terms">{terms.map((term, i) => <div key={i}><dt>{term.term}</dt><dd>{term.definition}</dd></div>)}</dl></TemplateSection>;
}
export function HowToUse({ title = "كيف تستخدم الأداة", steps }: { title?: string; steps: string[] }) {
  return <TemplateSection title={title} reveal><ol className="rp-template-grid rp-template-steps">{steps.map((step, i) => <li key={i}><span aria-hidden>{i + 1}</span><p>{step}</p></li>)}</ol></TemplateSection>;
}
export function ExploreTiles({ title, tiles }: { title: string; tiles: { href: string; label: string; icon?: LucideIcon; meta?: string }[] }) {
  return <TemplateSection title={title} reveal><div className="rp-template-grid rp-template-explore">{tiles.filter(tile => !isClosed(tile.href)).map(({ icon: Icon, ...tile }) => <Link className="rp-template-tile" key={tile.href} href={tile.href}>{Icon && <Icon size={24} aria-hidden />}<div><h3>{tile.label}</h3>{tile.meta && <p>{tile.meta}</p>}</div><ArrowLeft size={16} aria-hidden /></Link>)}</div></TemplateSection>;
}
function DirectoryLogo({ src, name }: { src: string; name: string }) {
  const [failed, setFailed] = useState<string>();
  return failed === src ? null : <img src={src} alt={`شعار ${name}`} loading="lazy" onError={() => setFailed(src)} />;
}
export function DirectoryGrid({ title = "الدليل", items, testIdPrefix }: { title?: string; items: { href: string; name: string; logoUrl?: string | null; meta?: string }[]; testIdPrefix?: string }) {
  return <TemplateSection title={title}><div className="rp-template-grid rp-template-directory">{items.map((item, i) => <Link className="rp-template-tile" href={item.href} key={item.href} data-testid={testIdPrefix ? `${testIdPrefix}-${i}` : undefined}>{item.logoUrl && <DirectoryLogo src={item.logoUrl} name={item.name} />}<div><h3>{item.name}</h3>{item.meta && <p>{item.meta}</p>}</div><ArrowLeft size={16} aria-hidden /></Link>)}</div></TemplateSection>;
}
export type TemplatePick = { label: string; href: string; media: ReactNode; name: string; fact?: { label: string; value: ReactNode }; cta: TemplateAction };
export function PicksGrid({ title, picks }: { title: string; picks: TemplatePick[] }) {
  return <TemplateSection title={title} major><div className="rp-template-grid">{picks.map(p => <article className="rp-template-pick" key={p.href}><p className="rp-template-pick-label">{p.label}</p><div className="rp-template-pick-media">{p.media}</div><h3><Link href={p.href}>{p.name}</Link></h3>{p.fact && <dl><dt>{p.fact.label}</dt><dd>{p.fact.value ?? "غير معلن"}</dd></dl>}<Action action={p.cta} /></article>)}</div></TemplateSection>;
}
export type TocItem = { id: string; label: string };
export type ReadingLayoutProps = { toc: TocItem[]; children: ReactNode; rail?: ReactNode };
function ReadingLayout({ toc, children, rail, article = false }: ReadingLayoutProps & { article?: boolean }) {
  const [active, setActive] = useState(toc[0]?.id);
  useEffect(() => {
    const update = () => {
      const sections = toc.map(item => document.getElementById(item.id)).filter((el): el is HTMLElement => !!el);
      const passed = sections.filter(el => el.getBoundingClientRect().top <= 160);
      setActive((passed.at(-1) ?? sections[0])?.id);
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => { window.removeEventListener("scroll", update); window.removeEventListener("resize", update); };
  }, [toc]);
  const links = <ul>{toc.map(item => <li key={item.id}><a href={`#${item.id}`} aria-current={active === item.id ? "location" : undefined}>{item.label}</a></li>)}</ul>;
  return <div className={`rp-template-reading${article ? " rp-template-reading--article" : ""}`}>{toc.length > 0 && <details className="rp-template-mobile-toc"><summary>في هذه الصفحة<ChevronDown size={20} aria-hidden /></summary><nav aria-label="في هذه الصفحة">{links}</nav></details>}<div className="rp-template-reading-main">{children}</div><aside className="rp-template-rail"><div className="rp-template-rail-sticky">{toc.length > 0 && <nav aria-label="في هذه الصفحة"><h2>في هذه الصفحة</h2>{links}</nav>}{rail}</div></aside></div>;
}
export function ReviewLayout(props: ReadingLayoutProps) { return <ReadingLayout {...props} />; }
export function ArticleLayout(props: ReadingLayoutProps) { return <ReadingLayout {...props} article />; }
export function VerdictBox({ title = "الخلاصة", media, heading, sub, pick, primary, children, facts = [], value, actions }: { title?: string; media?: ReactNode; heading: string; sub?: ReactNode; pick?: string; primary?: ReactNode; children: ReactNode; facts?: Fact[]; value?: ReactNode; actions?: ReactNode }) {
  return <section className={`rp-template-verdict${primary ? " rp-template-verdict--product" : ""}`} aria-label={title}>
    <div className="rp-template-verdict-kickers"><p className="rp-template-kicker">{title}</p>{pick && <span className="rp-template-verdict-pick"><BadgeCheck size={16} aria-hidden />{pick}</span>}</div>
    <div className="rp-template-verdict-top">
      {(media || primary) && <div className="rp-template-verdict-media">{media}{primary && <div className="rp-template-verdict-primary">{primary}</div>}</div>}
      <div><h2>{heading}</h2>{sub && <p className="rp-template-verdict-sub">{sub}</p>}<div className="rp-template-verdict-copy">{children}</div>{primary && facts.length > 0 && <FactGrid facts={facts} columns={2} />}</div>
    </div>
    {!primary && facts.length > 0 && <FactGrid facts={facts} columns={facts.length} />}
    {value != null && <div className="rp-template-verdict-value">{value}</div>}
    {actions && <div className="rp-template-actions">{actions}</div>}
  </section>;
}
export function ProsCons({ pros, cons }: { pros: string[]; cons: string[] }) {
  if (!pros.length && !cons.length) return null;
  return <div className="rp-template-proscons">{[{ label: "المزايا", items: pros, Icon: Check, cls: "pros" }, { label: "ما يجب الانتباه له", items: cons, Icon: Minus, cls: "cons" }].filter(group => group.items.length).map(({ label, items, Icon, cls }) => <section key={cls} className={`rp-template-${cls}`}><h3><Icon size={20} aria-hidden />{label}</h3><ul>{items.map((item, i) => <li key={i}><Icon size={16} aria-hidden /><span>{item}</span></li>)}</ul></section>)}</div>;
}
export function SummaryBox({ title = "باختصار", points }: { title?: string; points: string[] }) {
  return <section className="rp-template-summary"><h2>{title}</h2><ul>{points.map((p, i) => <li key={i}>{p}</li>)}</ul></section>;
}
export function NextStep({ title, text, action, secondary }: { title: string; text: string; action: TemplateAction; secondary?: TemplateAction }) {
  return <section className="rp-template-next"><div><h2>{title}</h2><p>{text}</p></div><div className="rp-template-actions"><Action action={action} button />{secondary && <Action action={secondary} />}</div></section>;
}
export function ToolLayout({ inputs, result, inputsTitle = "أدخل بياناتك", resultTitle = "النتيجة", resultId }: { inputs: ReactNode; result: ReactNode; inputsTitle?: string; resultTitle?: string; resultId?: string }) {
  const id = useId();
  const target = resultId ?? `result-${id}`;
  return <div className="rp-template-tool-layout"><a className="rp-template-result-skip" href={`#${target}`}>اذهب إلى النتيجة<ArrowLeft size={16} aria-hidden /></a><section className="rp-template-inputs"><h2>{inputsTitle}</h2>{inputs}</section><section id={target} tabIndex={-1} className="rp-template-result" aria-label={resultTitle}><h2>{resultTitle}</h2><div aria-live="polite" aria-atomic="false">{result}</div></section></div>;
}
