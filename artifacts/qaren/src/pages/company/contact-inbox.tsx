import { useEffect, useState } from "react";
import { PageBand } from "@/components/rp/shell";
import { usePageMeta } from "@/lib/page-meta";
import { formatDate } from "@/lib/format";
import "@/components/rp/contact-form.css";

interface InboxMessage {
  id: number;
  kind: string;
  message: string;
  replyTo: string | null;
  name: string | null;
  page: string | null;
  createdAt: string;
}

const KIND_AR: Record<string, string> = { question: "استفسار", correction: "تصحيح معلومة", partner: "بنك أو شركة", other: "شي ثاني" };
const KEY = "rp-contact-inbox-key";

/**
 * The messages sent from «تواصل معنا» (15 Nov 2026), for the owners. The key is CONTACT_INBOX_KEY in Render; it
 * stays in this browser tab only (sessionStorage) and goes to the server in a header, never in the address.
 */
export default function ContactInboxPage() {
  usePageMeta({ title: "رسائل تواصل معنا", description: "صندوق رسائل ريال+.", noindex: true });
  const [key, setKey] = useState(() => {
    try {
      return sessionStorage.getItem(KEY) ?? "";
    } catch {
      return "";
    }
  });
  const [typed, setTyped] = useState("");
  const [messages, setMessages] = useState<InboxMessage[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!key) return;
    let alive = true;
    setError("");
    fetch("/api/contact/messages", { headers: { "x-inbox-key": key } })
      .then(async (r) => {
        const body = (await r.json().catch(() => ({}))) as { messages?: InboxMessage[]; messageAr?: string };
        if (!r.ok) throw new Error(body.messageAr || "ما قدرنا نجيب الرسائل.");
        return body.messages ?? [];
      })
      .then((m) => alive && setMessages(m))
      .catch((e) => {
        if (!alive) return;
        setMessages(null);
        setError(e instanceof Error ? e.message : "ما قدرنا نجيب الرسائل.");
        try {
          sessionStorage.removeItem(KEY);
        } catch {
          // nothing kept
        }
        setKey("");
      });
    return () => {
      alive = false;
    };
  }, [key]);

  return (
    <div className="rp-public">
      <PageBand title="رسائل تواصل معنا" crumbs={[{ label: "تواصل معنا", href: "/contact" }, { label: "الرسائل" }]} disclosure={false} />
      <div className="rp-container py-8">
        {!key ? (
          <form
            className="cf"
            onSubmit={(e) => {
              e.preventDefault();
              const k = typed.trim();
              if (!k) return;
              try {
                sessionStorage.setItem(KEY, k);
              } catch {
                // kept for this page only
              }
              setKey(k);
              setTyped("");
            }}
          >
            <label className="cf-field">
              <span>مفتاح صندوق الرسائل</span>
              <input type="password" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" data-testid="input-inbox-key" />
            </label>
            {error ? <p className="cf-error" role="alert">{error}</p> : null}
            <button type="submit" className="btn-primary cf-send">افتح</button>
          </form>
        ) : messages == null ? (
          <p role="status">نجيب الرسائل…</p>
        ) : messages.length === 0 ? (
          <p data-testid="text-inbox-empty">ما فيه رسائل للحين.</p>
        ) : (
          <ul className="ci-list" data-testid="list-inbox">
            {messages.map((m) => (
              <li key={m.id}>
                <div className="ci-meta">
                  <span className="ci-kind">{KIND_AR[m.kind] ?? m.kind}</span>
                  <span>{formatDate(m.createdAt)}</span>
                  {m.name ? <span>{m.name}</span> : null}
                  {m.replyTo ? <bdi dir="auto">{m.replyTo}</bdi> : <span>بدون طريقة رد</span>}
                  {m.page ? <span dir="ltr">{m.page}</span> : null}
                </div>
                <p className="ci-text">{m.message}</p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
