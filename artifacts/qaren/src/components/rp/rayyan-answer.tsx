import { Link } from "wouter";
import { ArrowLeft } from "lucide-react";
import "./rayyan-answer.css";

/**
 * What Rayyan shows under an answer taken from the whole catalogue (13 Nov 2026): how the cards were ranked,
 * the cards themselves with the one fact that answers the question, and where each fact comes from — the
 * bank's own page and the date our record was last updated. Used by the Rayyan page and by the home page box.
 */

export interface KnowCard {
  id: number;
  slug: string;
  nameAr: string;
  bankNameAr: string | null;
  imageUrl: string | null;
  imageAltAr: string | null;
  cardArtColor: string;
  applyUrl: string | null;
  sourceUrl: string | null;
  termsUrl: string | null;
  updatedAt: string | null;
  factAr: string;
}

export interface KnowReply {
  answerAr: string;
  criterionAr: string | null;
  cards: KnowCard[];
  sources: { titleAr: string; url: string }[];
  suggestions: string[];
  askSpend: boolean;
  topic: string;
  source: "ai" | "reader";
}

const MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];

/** «3 نوفمبر 2026». */
export function dateAr(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

export function isKnowReply(v: unknown): v is KnowReply {
  return typeof v === "object" && v !== null && Array.isArray((v as KnowReply).cards) && typeof (v as KnowReply).answerAr === "string";
}

export function AnswerDetails({ reply, onCard }: { reply: KnowReply; onCard?: (slug: string) => void }) {
  if (!reply.criterionAr && reply.cards.length === 0 && reply.sources.length === 0) return null;
  return (
    <div className="ra" data-testid="rayyan-answer-details">
      {reply.criterionAr ? <p className="ra-criterion">{reply.criterionAr}</p> : null}
      {reply.cards.length > 0 ? (
        <ul className="ra-cards">
          {reply.cards.map((c) => {
            const updated = dateAr(c.updatedAt);
            return (
              <li key={c.id} className="ra-card">
                <div className="ra-art" style={{ background: c.cardArtColor }}>
                  {c.imageUrl ? <img src={c.imageUrl} alt={c.imageAltAr ?? c.nameAr} loading="lazy" /> : null}
                </div>
                <div className="ra-body">
                  <h3>{c.nameAr}</h3>
                  {c.bankNameAr ? <p className="ra-bank">{c.bankNameAr}</p> : null}
                  <p className="ra-fact">{c.factAr}</p>
                  <p className="ra-links">
                    <Link href={`/cards/${c.slug}`} onClick={() => onCard?.(c.slug)}>
                      صفحة البطاقة <ArrowLeft size={14} aria-hidden />
                    </Link>
                    {c.sourceUrl ? (
                      <a href={c.sourceUrl} target="_blank" rel="noopener noreferrer">
                        المصدر: موقع البنك
                      </a>
                    ) : null}
                    {updated ? <span>آخر تحديث عندنا: {updated}</span> : null}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}
      {reply.sources.length > 0 ? <p className="ra-sources-title">المصادر</p> : null}
      {reply.sources.length > 0 ? (
        <ul className="ra-sources">
          {reply.sources.map((s) => (
            <li key={s.url}>
              <a href={s.url} target="_blank" rel="noopener noreferrer">
                {s.titleAr}
              </a>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
