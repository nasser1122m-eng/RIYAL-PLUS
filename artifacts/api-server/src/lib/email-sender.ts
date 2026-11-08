import { logger } from "./logger";

/**
 * Email delivery through Resend. The API key and the verified sender address
 * come from `RESEND_API_KEY` / `EMAIL_FROM` (or, on Replit, from the managed
 * connection), never from code or chat.
 * When no connection exists the transport is null and callers record that,
 * so a missing provider never breaks the site.
 */

export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
  headers?: Record<string, string>;
}
export interface EmailTransport {
  readonly name: string;
  send(message: EmailMessage): Promise<{ id: string | null }>;
}

export class EmailSendError extends Error {
  constructor(message: string, readonly retryable: boolean) {
    super(message);
  }
}

interface ResendSettings {
  apiKey: string;
  fromEmail: string;
}

async function loadResendSettings(): Promise<ResendSettings | null> {
  // Plain Resend account: RESEND_API_KEY + EMAIL_FROM (a verified sender address).
  const directKey = process.env.RESEND_API_KEY?.trim();
  const directFrom = process.env.EMAIL_FROM?.trim();
  if (directKey && directFrom) return { apiKey: directKey, fromEmail: directFrom };

  // Replit-managed Resend connection (only while the app still runs on Replit).
  const hostname = process.env.REPLIT_CONNECTORS_HOSTNAME;
  const token = process.env.REPL_IDENTITY
    ? `repl ${process.env.REPL_IDENTITY}`
    : process.env.WEB_REPL_RENEWAL
      ? `depl ${process.env.WEB_REPL_RENEWAL}`
      : null;
  if (!hostname || !token) return null;
  const res = await fetch(`https://${hostname}/api/v2/connection?include_secrets=true&connector_names=resend`, {
    headers: { Accept: "application/json", X_REPLIT_TOKEN: token },
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`connection lookup failed with ${res.status}`);
  const data = (await res.json()) as { items?: { settings?: { api_key?: string; from_email?: string } }[] };
  const settings = data.items?.[0]?.settings;
  if (!settings?.api_key || !settings.from_email) return null;
  return { apiKey: settings.api_key, fromEmail: settings.from_email };
}

function resendTransport(settings: ResendSettings): EmailTransport {
  return {
    name: "resend",
    async send(message) {
      let res: Response;
      try {
        res = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: { Authorization: `Bearer ${settings.apiKey}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            from: `ريال بلس <${settings.fromEmail}>`,
            to: [message.to],
            subject: message.subject,
            html: message.html,
            text: message.text,
            headers: message.headers,
          }),
          signal: AbortSignal.timeout(20_000),
        });
      } catch (err) {
        throw new EmailSendError(`network error: ${(err as Error).message}`, true);
      }
      const body = (await res.json().catch(() => ({}))) as { id?: string; message?: string; name?: string };
      if (!res.ok) {
        const retryable = res.status === 429 || res.status >= 500;
        throw new EmailSendError(`resend ${res.status}: ${body.message ?? body.name ?? "unknown error"}`, retryable);
      }
      return { id: body.id ?? null };
    },
  };
}

let override: (() => Promise<EmailTransport | null>) | null = null;
/** Tests swap in a recording transport; production never calls this. */
export function setEmailTransportForTests(factory: (() => Promise<EmailTransport | null>) | null): void {
  override = factory;
}

/** The configured transport, or null when no email service is connected (logged, never thrown). */
export async function getEmailTransport(): Promise<EmailTransport | null> {
  if (override) return override();
  try {
    const settings = await loadResendSettings();
    return settings ? resendTransport(settings) : null;
  } catch (err) {
    logger.warn({ err }, "تعذر قراءة إعدادات مزوّد البريد");
    return null;
  }
}

/** Public base URL of the site for links inside emails. */
export function publicSiteUrl(): string {
  const explicit = process.env.PUBLIC_SITE_URL?.trim();
  if (explicit) return explicit.replace(/\/$/, "");
  const domain = process.env.REPLIT_DOMAINS?.split(",")[0]?.trim() || process.env.REPLIT_DEV_DOMAIN;
  return domain ? `https://${domain}` : "http://localhost";
}
