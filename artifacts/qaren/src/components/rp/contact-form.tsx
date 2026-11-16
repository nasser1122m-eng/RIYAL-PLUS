import { useRef, useState } from "react";
import { trackEvent } from "@/lib/analytics";
import "./contact-form.css";

const KINDS: { key: string; label: string }[] = [
  { key: "question", label: "استفسار" },
  { key: "correction", label: "تصحيح معلومة" },
  { key: "partner", label: "بنك أو شركة: شراكة أو تحديث بيانات" },
  { key: "other", label: "شي ثاني" },
];

/**
 * «أرسل استفسارك» on /contact (15 Nov 2026): the kind of message, the message, and how to reply. It goes to
 * POST /api/contact and lands in the inbox at /contact/inbox. No account, nothing else collected.
 */
export function ContactForm() {
  const [kind, setKind] = useState("question");
  const [message, setMessage] = useState("");
  const [replyTo, setReplyTo] = useState("");
  const [name, setName] = useState("");
  const [website, setWebsite] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [error, setError] = useState("");
  const short = message.trim().length < 10;

  const messageBox = useRef<HTMLTextAreaElement | null>(null);
  const send = async () => {
    if (state === "sending") return;
    // A short message used to leave «أرسل» grey with no word why; now the button works and says what is missing.
    if (short) {
      setState("error");
      setError(message.trim() ? "اكتب رسالتك بتفصيل أكثر (10 أحرف على الأقل)." : "اكتب رسالتك أول.");
      messageBox.current?.focus();
      return;
    }
    setState("sending");
    setError("");
    try {
      const r = await fetch("/api/contact", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ kind, message, replyTo, name, website, page: document.referrer ? new URL(document.referrer).pathname : "" }),
      });
      if (!r.ok) {
        const body = (await r.json().catch(() => ({}))) as { messageAr?: string };
        throw new Error(body.messageAr || "ما وصلت الرسالة. جرّب مرة ثانية.");
      }
      setState("sent");
      trackEvent("contact_sent", { kind, reply: replyTo.trim().length > 0 });
    } catch (e) {
      setState("error");
      setError(e instanceof Error ? e.message : "ما وصلت الرسالة. جرّب مرة ثانية.");
    }
  };

  if (state === "sent") {
    return (
      <div className="cf-done" role="status" data-testid="text-contact-sent">
        <b>وصلتنا رسالتك.</b>
        <span>{replyTo.trim() ? "نرد عليك على اللي كتبته." : "ما كتبت طريقة نرد عليك فيها، فبنقرأها ونستفيد منها."}</span>
        <button
          type="button"
          className="btn-outline"
          onClick={() => {
            setMessage("");
            setState("idle");
          }}
        >
          أرسل رسالة ثانية
        </button>
      </div>
    );
  }

  return (
    <form
      className="cf"
      onSubmit={(e) => {
        e.preventDefault();
        void send();
      }}
      data-testid="form-contact"
    >
      <fieldset className="cf-kinds">
        <legend>وش نوع رسالتك؟</legend>
        {KINDS.map((k) => (
          <label key={k.key} className={kind === k.key ? "is-on" : undefined}>
            <input type="radio" name="kind" value={k.key} checked={kind === k.key} onChange={() => setKind(k.key)} />
            {k.label}
          </label>
        ))}
      </fieldset>
      <label className="cf-field">
        <span>رسالتك</span>
        <textarea ref={messageBox} value={message} onChange={(e) => { setMessage(e.target.value); if (state === "error") setState("idle"); }} rows={5} maxLength={2000} placeholder="اكتب استفسارك. لو المعلومة غلط، ضع رابط الصفحة وما تراه صحيح." data-testid="input-contact-message" />
      </label>
      <label className="cf-field">
        <span>إيميلك أو جوالك عشان نرد عليك (اختياري)</span>
        <input type="text" dir="auto" value={replyTo} onChange={(e) => setReplyTo(e.target.value)} maxLength={200} autoComplete="email" data-testid="input-contact-reply" />
      </label>
      <label className="cf-field">
        <span>اسمك (اختياري)</span>
        <input type="text" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoComplete="name" />
      </label>
      {/* For bots only: people never see or fill this. */}
      <input className="cf-trap" type="text" tabIndex={-1} autoComplete="off" aria-hidden value={website} onChange={(e) => setWebsite(e.target.value)} name="website" />
      <p className="cf-note">لا ترسل رقم بطاقتك ولا كلمة مرور ولا رمز تحقق. ما نطلبها أبدًا.</p>
      {state === "error" ? (
        <p className="cf-error" role="alert">
          {error}
        </p>
      ) : null}
      <button type="submit" className="btn-primary cf-send" disabled={state === "sending"} data-testid="button-contact-send">
        {state === "sending" ? "نرسل…" : "أرسل"}
      </button>
    </form>
  );
}
