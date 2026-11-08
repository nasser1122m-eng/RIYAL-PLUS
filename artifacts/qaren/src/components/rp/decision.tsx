import { useState, type ReactNode } from "react";
import { Link } from "wouter";
import { ChevronDown } from "lucide-react";

/* ------------------------------------------------------------------ */
/* Decision layer: answer first, details second.                       */
/* These primitives never invent copy — every answer, reason and fact  */
/* is computed by the page from live catalogue data.                   */
/* ------------------------------------------------------------------ */

export type AnswerFact = { label: string; value: ReactNode };
export type AnswerAction = { label: string; href: string; testId?: string };

/** Same-page anchors («#calculator») must stay plain anchors; wouter would treat them as routes. */
function ActionLink({ action, className }: { action: AnswerAction; className: string }) {
  if (action.href.startsWith("#")) {
    return (
      <a href={action.href} data-testid={action.testId} className={className}>
        {action.label}
      </a>
    );
  }
  return (
    <Link href={action.href} data-testid={action.testId} className={className}>
      {action.label}
    </Link>
  );
}

/**
 * The short answer for a page: the question the visitor came with, one
 * answer, one reason, at most three facts, and one or two actions. Dense
 * data stays below in the list or inside <Details>.
 */
export function AnswerCard({
  question,
  title,
  reason,
  facts = [],
  media,
  primary,
  secondary,
  tone = "light",
  testId = "answer-card",
}: {
  question: string;
  title: ReactNode;
  reason: ReactNode;
  facts?: AnswerFact[];
  media?: ReactNode;
  primary: AnswerAction;
  secondary?: AnswerAction;
  tone?: "light" | "dark";
  testId?: string;
}) {
  return (
    <section className={`rp-answer rp-answer-${tone}`} data-testid={testId} aria-label={question}>
      <div className="rp-answer-body">
        <p className="rp-answer-q">{question}</p>
        <h2 className="rp-answer-title text-balance">{title}</h2>
        <p className="rp-answer-reason">{reason}</p>
        {facts.length > 0 && (
          <dl className="rp-answer-facts">
            {facts.slice(0, 3).map((fact) => (
              <div key={fact.label}>
                <dt>{fact.label}</dt>
                <dd>{fact.value}</dd>
              </div>
            ))}
          </dl>
        )}
        <div className="rp-answer-actions">
          <ActionLink action={primary} className="btn-primary no-underline" />
          {secondary && <ActionLink action={secondary} className="btn-outline no-underline" />}
        </div>
      </div>
      {media && <div className="rp-answer-media">{media}</div>}
    </section>
  );
}

/**
 * Progressive disclosure for dense facts and tables. Content stays in the
 * DOM (native <details>), so nothing is removed — it just waits.
 */
export function Details({
  summary = "عرض كل التفاصيل",
  children,
  defaultOpen = false,
  testId,
  className = "",
}: {
  summary?: ReactNode;
  children: ReactNode;
  defaultOpen?: boolean;
  testId?: string;
  className?: string;
}) {
  const [expanded, setExpanded] = useState(defaultOpen);
  return (
    <details className={`rp-details ${className}`} open={expanded} onToggle={event => setExpanded(event.currentTarget.open)} data-testid={testId}>
      <summary className="rp-details-summary" aria-expanded={expanded}>
        <span>{summary}</span>
        <ChevronDown className="rp-details-chevron h-5 w-5" aria-hidden />
      </summary>
      <div className="rp-details-body">{children}</div>
    </details>
  );
}

export type VerdictRow = { label: string; winner?: number | null; section?: boolean };

/**
 * Short verdict for a comparison: counts the objective rows each item wins
 * (the same «الأفضل» marks the table shows) and names the leader. Ties say so.
 */
export function CompareVerdict({
  rows,
  names,
  hrefs,
  primary,
  secondary,
  testId = "compare-verdict",
}: {
  rows: VerdictRow[];
  names: string[];
  hrefs: string[];
  primary: AnswerAction;
  secondary?: AnswerAction;
  testId?: string;
}) {
  const scored = rows.filter((row) => !row.section && row.winner != null);
  const wins = names.map((_, index) => scored.filter((row) => row.winner === index));
  const max = Math.max(0, ...wins.map((w) => w.length));
  const leaders = wins.map((w, index) => (w.length === max ? index : -1)).filter((index) => index >= 0);
  const tie = max === 0 || leaders.length !== 1;
  const leader = leaders[0];
  const wonLabels = tie ? [] : wins[leader].map((row) => row.label).slice(0, 4);
  const total = scored.length;
  return (
    <AnswerCard
      testId={testId}
      question="أيهما أفضل لي؟"
      title={
        tie ? (
          "لا يوجد فائز واضح بالأرقام المنشورة"
        ) : (
          <Link href={hrefs[leader]} className="no-underline">{names[leader]}</Link>
        )
      }
      reason={
        tie
          ? `تتعادل الخيارات في البنود الرقمية (${total} ${total === 1 ? "بند" : "بنود"}) — الفرق الحقيقي يظهر باستخدامك أنت.`
          : total === 1
            ? `تتفوق في البند الرقمي الوحيد المنشور: ${wonLabels[0]}. بقية البنود تعتمد على استخدامك.`
            : `تتفوق في ${wins[leader].length} من ${total} ${total <= 10 ? "بنود" : "بنداً"} رقمية: ${wonLabels.join("، ")}${wins[leader].length > wonLabels.length ? "، وغيرها" : ""}. البنود غير الرقمية تعتمد على استخدامك.`
      }
      primary={primary}
      secondary={secondary}
    />
  );
}
