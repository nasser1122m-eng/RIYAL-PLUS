import { useEffect } from "react";
import { isFriendsPreview } from "./features";

/**
 * Per-page search and share metadata. Pages call usePageMeta with their own Arabic title and
 * description; index.html holds the site defaults, which come back when the page unmounts.
 * Admin and account pages are kept out of search by path (see PRIVATE_PATH_PREFIXES).
 */

export const SITE_NAME = "ريال بلس";
const DESCRIPTION_MAX = 160;

/** Paths search engines must not index (also excluded from the sitemap on the server). */
export const PRIVATE_PATH_PREFIXES = ["/admin", "/account", "/favorites", "/email", "/sign-in", "/sign-up", "/search"];

export function isPrivatePath(pathname: string): boolean {
  const base = (import.meta.env.BASE_URL ?? "/").replace(/\/$/, "");
  const path = base && pathname.startsWith(base) ? pathname.slice(base.length) || "/" : pathname;
  return PRIVATE_PATH_PREFIXES.some((p) => path === p || path.startsWith(`${p}/`));
}

/** Read once at load, before any page changes them. */
const defaults = typeof document === "undefined" ? null : {
  title: document.title,
  description: readMeta("name", "description"),
};

function readMeta(attr: "name" | "property", key: string): string {
  return document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`)?.content ?? "";
}

function setMeta(attr: "name" | "property", key: string, content: string): void {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.content = content;
}

function setCanonical(href: string | null): void {
  let el = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!href) {
    el?.remove();
    return;
  }
  if (!el) {
    el = document.createElement("link");
    el.rel = "canonical";
    document.head.appendChild(el);
  }
  el.href = href;
}

/** Collapses whitespace and trims to a search-friendly length on a word boundary. */
export function clipDescription(text: string, max = DESCRIPTION_MAX): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[،,.؛:\s]+$/, "")}…`;
}

export function pageTitle(title: string | null | undefined): string {
  if (!title) return defaults?.title ?? SITE_NAME;
  return title.includes(SITE_NAME) ? title : `${title} | ${SITE_NAME}`;
}

export function setRobots(noindex: boolean): void {
  setMeta("name", "robots", noindex ? "noindex, nofollow" : "index, follow");
}

function apply(title: string, description: string, noindex: boolean): void {
  document.title = title;
  setMeta("name", "description", description);
  setMeta("property", "og:title", title);
  setMeta("property", "og:description", description);
  setMeta("name", "twitter:title", title);
  setMeta("name", "twitter:description", description);
  const url = `${window.location.origin}${window.location.pathname}`;
  const hidden = noindex || isPrivatePath(window.location.pathname) || isFriendsPreview();
  setMeta("property", "og:url", url);
  setCanonical(hidden ? null : url);
  setRobots(hidden);
}

/** Pages without their own metadata (admin, account, Clerk sign-in) still need the not-for-indexing mark. */
export function usePrivatePathRobots(pathname: string): void {
  useEffect(() => {
    if (!isPrivatePath(pathname)) return;
    setRobots(true);
    setCanonical(null);
  }, [pathname]);
}

/**
 * Only a confirmed missing record hides a page from search. A temporary network or server
 * failure must not tell search engines to drop a valid page.
 */
export function isNotFoundError(error: unknown): boolean {
  return (error as { status?: number } | null | undefined)?.status === 404;
}

export interface PageMeta {
  /** Page name without the site suffix; null/undefined keeps the site default (e.g. while loading). */
  title?: string | null;
  description?: string | null;
  /** Keep this page out of search results (e.g. not-found states). */
  noindex?: boolean;
}

export function usePageMeta({ title, description, noindex = false }: PageMeta): void {
  const fullTitle = pageTitle(title);
  const fullDescription = clipDescription(description || defaults?.description || "");
  useEffect(() => {
    apply(fullTitle, fullDescription, noindex);
  }, [fullTitle, fullDescription, noindex]);
  useEffect(() => () => {
    if (!defaults) return;
    apply(defaults.title, defaults.description, false);
  }, []);
}
