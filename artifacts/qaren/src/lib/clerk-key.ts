import { publishableKeyFromHost } from "@clerk/react/internal";

/**
 * The sign-in key for the address the visitor is on.
 *
 * 28 Nov 2026: the site opened on «www.riyalplus.org» and the sign-in form never drew. The key was worked out from
 * the address as «clerk.www.riyalplus.org», which does not exist: the sign-in service lives on «clerk.riyalplus.org»,
 * the domain the configured key itself names. So when the address is that domain or under it (www included), the
 * configured key is the key. Any other address keeps the old working-out.
 */
export function clerkKeyFor(host: string, configured: string | undefined): string {
  const name = host.toLowerCase().replace(/:\d+$/, "");
  const home = keyDomain(configured);
  if (configured && home && (name === home || name.endsWith(`.${home}`))) return configured;
  return publishableKeyFromHost(host, configured);
}

/** «riyalplus.org» out of a live key that names «clerk.riyalplus.org»; null for a test key or an unreadable one. */
export function keyDomain(key: string | undefined): string | null {
  const body = key?.match(/^pk_live_(.+)$/)?.[1];
  if (!body) return null;
  try {
    const api = atob(body).replace(/\$$/, "").toLowerCase();
    return api.startsWith("clerk.") ? api.slice("clerk.".length) : null;
  } catch {
    return null;
  }
}
