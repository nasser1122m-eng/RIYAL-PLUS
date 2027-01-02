import { loadCatalog } from "./lib/catalog";
import { compressReplies, compressedAssets } from "./lib/compress";
import { ARTICLE_SLUGS } from "./lib/sitemap";
import { STORES } from "./data/stores";
import express, { type Express } from "express";
import { existsSync, readFileSync, statSync } from "fs";
import path from "path";
import cors from "cors";
import pinoHttp from "pino-http";
import { clerkMiddleware } from "@clerk/express";
import { publishableKeyFromHost } from "@clerk/shared/keys";
import {
  CLERK_PROXY_PATH,
  clerkProxyMiddleware,
  getClerkProxyHost,
} from "./middlewares/clerkProxyMiddleware";
import router from "./routes";
import { DIRECT_UPLOAD_PATH } from "./lib/objectStorage";
import seoRouter from "./routes/seo";
import { logger } from "./lib/logger";
import { errorHandler } from "./lib/http";
import { digestTick } from "./lib/email-digest-runner";
import { loyaltyTick } from "./lib/loyalty";
import {
  isAllowedOrigin,
  publicRateLimit,
  securityHeaders,
} from "./middlewares/publicSafety";
import { clientAddress } from "./middlewares/clientAddress";
import { registerApplePayDomain } from "./applePayDomain";

const app: Express = express();
app.disable("x-powered-by");
app.set("trust proxy", 1);
// The limits are counted per visitor: his own address, not the proxy's his request came through
// (middlewares/clientAddress.ts). Before everything that reads `req.ip`.
app.use(clientAddress);
// Text replies go out compressed when the browser accepts it (lib/compress.ts).
app.use(compressReplies);

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);

// Clerk Frontend API proxy (production only). Must be mounted before body parsers.
app.use(CLERK_PROXY_PATH, clerkProxyMiddleware());

app.use(securityHeaders);
// Apple and Moyasar must be able to fetch the proof before sign-in or SPA routing.
registerApplePayDomain(app);
app.use(
  cors({
    credentials: true,
    origin(origin, callback) {
      callback(null, isAllowedOrigin(origin));
    },
  }),
);
// Direct uploads (local storage driver) carry the raw file body; keep the body
// parsers away from that path so a JSON/CSV upload is stored, not parsed.
const jsonParser = express.json({ limit: "1mb" });
const formParser = express.urlencoded({ extended: true, limit: "1mb" });
app.use((req, res, next) =>
  req.path.startsWith(DIRECT_UPLOAD_PATH) ? next() : jsonParser(req, res, next),
);
app.use((req, res, next) =>
  req.path.startsWith(DIRECT_UPLOAD_PATH) ? next() : formParser(req, res, next),
);

// Resolve the publishable key from the incoming request host so the same
// server can serve multiple Clerk custom domains.
// 28 Nov 2026: on «www.riyalplus.org» that worked out «clerk.www.riyalplus.org», which does not exist. An address
// that is the configured key's own domain, or under it, uses the configured key (the website does the same).
function clerkKeyFor(host: string, configured: string | undefined): string {
  const name = host.toLowerCase().replace(/:\d+$/, "");
  const body = configured?.match(/^pk_live_(.+)$/)?.[1];
  if (configured && body) {
    const api = Buffer.from(body, "base64").toString("utf8").replace(/\$$/, "").toLowerCase();
    const home = api.startsWith("clerk.") ? api.slice("clerk.".length) : "";
    if (home && (name === home || name.endsWith(`.${home}`))) return configured;
  }
  return publishableKeyFromHost(host, configured);
}

app.use(
  clerkMiddleware((req) => ({
    // 28 Nov 2026: the website's own key (the one it was built with) stands in when the server's is missing or was
    // saved under a mistyped name, so the two can never name different sign-in services.
    publishableKey: clerkKeyFor(getClerkProxyHost(req) ?? "", process.env.CLERK_PUBLISHABLE_KEY?.trim() || process.env.VITE_CLERK_PUBLISHABLE_KEY?.trim()),
  })),
);

// An autoscaled server may sleep between visits: any request also checks (throttled) whether the weekly email is due.
app.use("/api", (_req, _res, next) => {
  digestTick();
  loyaltyTick();
  next();
});
app.use("/api", publicRateLimit, router);
// Search-engine files live at the site root; the proxy routes these two paths to this server.
app.use(["/robots.txt", "/sitemap.xml"], publicRateLimit);
app.use(seoRouter);

// Production: serve the built website from this same process so one domain
// carries both the site and the API. Set WEB_DIST_DIR to the folder holding
// index.html (defaults to artifacts/qaren/dist/public next to this server).
const webDistDir = path.resolve(
  process.env.WEB_DIST_DIR?.trim() || path.join(process.cwd(), "artifacts/qaren/dist/public"),
);
if (existsSync(path.join(webDistDir, "index.html"))) {
  // The investor demo (/demo, 20 Nov 2026) is a sample customer's screens: search engines are told to stay out,
  // in the reply itself as well as in the page.
  app.use((req, res, next) => {
    if (req.path === "/demo" || req.path.startsWith("/demo/")) res.setHeader("X-Robots-Tag", "noindex, nofollow");
    next();
  });
  app.use(compressedAssets(webDistDir));
  app.use(
    express.static(webDistDir, {
      index: false,
      setHeaders(res, filePath) {
        // Vite fingerprints everything under /assets; index.html must stay fresh. Card faces and bank logos
        // under /assets/cards and /assets/brands keep their names when they change, so they are not immutable.
        const unfingerprinted = [`${path.sep}assets${path.sep}cards${path.sep}`, `${path.sep}assets${path.sep}brands${path.sep}`];
        if (unfingerprinted.some((dir) => filePath.includes(dir))) {
          res.setHeader("Cache-Control", "public, max-age=3600");
        } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
          res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
        } else {
          res.setHeader("Cache-Control", "public, max-age=300");
        }
      },
    }),
  );
  // Pages that are switched off on the cards website send their old links, for good, to the page that does
  // their job now (product review of 15 Nov 2026). Keep in step with MOVED in qaren/src/lib/features.ts.
  const moved: [string, string][] = [
    ["/best-card", "/my-wallet"],
    ["/wallet", "/my-wallet"],
    ["/current-card", "/my-wallet"],
    ["/where-to-pay", "/my-wallet"],
    ["/loans", "/cards"],
    ["/investments", "/cards"],
  ];
  // Hidden until points are approved (18 Nov 2026, Architect): /points published a commission share, a welcome bonus
  // and tiers before any store deal. A temporary redirect (302), so it can come back. /rewards is open again as «بدّل
  // نقاطك», examples only (Nasser, 18 Nov 2026, 21:05; REWARDS_SHOP_PUBLIC in qaren/src/lib/features.ts).
  // 20 Nov 2026 (Nasser's builder prompt, «Hide until real»): pages that read «قريباً» or «مقفل الحين» open the
  // library («تصفّح») instead, with the same temporary redirect. Keep in step with MOVED in qaren/src/lib/features.ts.
  const hidden = ["/points", "/rewards", "/insurance", "/business", "/companies", "/market-index"];
  // 28 Nov 2026 (the owner: «حوّل روابطها، وإذا احتجنا نرجّع شي»): the pages the new path replaced, with a temporary
  // redirect so any of them can come back. Keep in step with RETIRED in qaren/src/lib/features.ts.
  const retired: [string, string][] = [
    ["/harvest", "/my-wallet"],
    ["/account/cards", "/my-wallet"],
    ["/account/settings", "/account"],
    ["/favorites", "/my-wallet"],
    ["/account/favorites", "/my-wallet"],
    ["/rayyan", "/my-wallet"],
    ["/v2", "/"],
  ];
  // 27 Dec 2026: «sign-in» and «sign-up» are pages of the new site since 24 Dec (registration), but were left out of
  // this list while they sit in the older site's list below. So a full load of either (the form's page loaded again,
  // its link opened directly, a return from the sign-in service) was sent to the front page. Measured on the live
  // site from the owner's browser: both answered with a redirect to «/».
  const knownNow = new Set(["", "app", "privacy", "terms", "sign-in", "sign-up"]);
  app.get(/^(?!\/api(\/|$)).*/, (req, res, next) => {
    // 9 Dec 2026 (the owner: the new site replaces the old one): the site is now a front page and the app under
    // «/app». Every address of the older site opens the front page, with a temporary redirect.
    void moved;
    void hidden;
    void retired;
    const first = req.path.split("/").filter(Boolean)[0] ?? "";
    if (first && !first.includes(".") && !knownNow.has(first) && knownFirst.has(first)) return res.redirect(302, "/");
    next();
  });
  // An address that leads to no page answers 404 (the website still shows its own «الصفحة غير موجودة» page), so
  // search engines do not list addresses that do not exist. Keep the first parts in step with the routes in App.tsx.
  const knownFirst = new Set(["", "about", "account", "admin", "banks", "best-card", "business", "calculators", "cards", "commitments", "companies", "compare", "contact", "current-card", "daily", "deals", "demo", "email", "favorites", "how-we-compare", "insurance", "investments", "learn", "loans", "market-index", "harvest", "browse", "my-wallet", "offers", "points", "privacy", "rayyan", "rewards", "search", "services", "shops", "sign-in", "sign-up", "terms", "travel", "v2", "v4", "wallet", "where-to-pay"]);
  // The page shell, read once per build. Share previews (WhatsApp, X) only fetch a picture from a full address, so
  // «/og.jpg» gets the address the page itself was opened on: the picture always comes from the same site as the
  // link (17 Nov 2026: PUBLIC_SITE_URL pointed at someone else's domain).
  const indexFile = path.join(webDistDir, "index.html");
  let shell: { at: number; html: string } | null = null;
  // 28 Nov 2026 (the owner: «خلينا نفعّل Umami»): the visit counter's script goes into the page when its two
  // settings are present (UMAMI_SRC, UMAMI_WEBSITE_ID). Read when the page is sent, so switching it on needs no new
  // build. Only on our own domain: the hosting company's address and the friends' link are not counted. Umami keeps
  // no cookie; the website's own events (lib/analytics.ts) reach it through window.umami.
  const withStats = (html: string, origin: string): string => {
    const src = process.env.UMAMI_SRC?.trim() ?? "";
    const id = process.env.UMAMI_WEBSITE_ID?.trim() ?? "";
    if (!/^https:\/\/[A-Za-z0-9.\-]+\/[A-Za-z0-9._\-/]+\.js$/.test(src) || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) return html;
    if (/\.(onrender\.com|trycloudflare\.com)(:\d+)?$/i.test(origin)) return html;
    return html.replace("</head>", `<script defer src="${src}" data-website-id="${id}"></script></head>`);
  };
  const pageShell = (origin: string): string => {
    const at = statSync(indexFile).mtimeMs;
    if (!shell || shell.at !== at) shell = { at, html: readFileSync(indexFile, "utf8") };
    // Only a plain address goes into the page (the host header comes from the request).
    if (!/^https?:\/\/[A-Za-z0-9.\-]+(:\d+)?$/.test(origin)) return shell.html;
    // The picture's address may carry a version («/og.jpg?v=2», 1 Dec 2026): apps that show a shared link keep the
    // picture they fetched for an address, so a new picture needs a new address.
    return withStats(shell.html.replace(/content="\/og\.jpg(\?v=\d+)?"/g, (_m, v: string | undefined) => `content="${origin}/og.jpg${v ?? ""}"`), origin);
  };
  let cardSlugs: { at: number; slugs: Set<string> } | null = null;
  const knownCardSlug = async (slug: string): Promise<boolean> => {
    if (!cardSlugs || Date.now() - cardSlugs.at > 5 * 60 * 1000) {
      const catalog = await loadCatalog();
      cardSlugs = { at: Date.now(), slugs: new Set(catalog.cards.map((card) => card.slug)) };
    }
    return cardSlugs.slugs.has(slug);
  };
  app.get(/^(?!\/api(\/|$)).*/, async (req, res, next) => {
    if (req.method !== "GET" && req.method !== "HEAD") return next();
    const parts = req.path.split("/").filter(Boolean);
    let missing = !knownNow.has(parts[0] ?? "");
    if (!missing && parts[0] === "cards" && parts.length === 2 && parts[1] !== "compare") {
      try {
        const slug = decodeURIComponent(parts[1]);
        missing = !(await knownCardSlug(slug));
        // A link typed or pasted with capital letters goes to the card's real address.
        if (missing && slug !== slug.toLowerCase() && (await knownCardSlug(slug.toLowerCase()))) return res.redirect(301, `/cards/${slug.toLowerCase()}`);
      } catch {
        missing = false;
      }
    }
    if (!missing && parts[0] === "shops" && parts.length === 2) missing = !STORES.some((s) => s.slug === decodeURIComponent(parts[1]));
    if (!missing && parts[0] === "learn" && parts.length === 2) missing = !(ARTICLE_SLUGS as readonly string[]).includes(decodeURIComponent(parts[1]));
    res.status(missing ? 404 : 200);
    res.setHeader("Cache-Control", "no-cache");
    // The Gmail OAuth popup returns its result directly to the opening page.
    res.setHeader("Cross-Origin-Opener-Policy", "same-origin-allow-popups");
    const origin = `${req.protocol}://${req.get("host") ?? ""}`;
    let html = pageShell(origin);
    // The public Search Console ownership tag belongs only to the registered production homepage.
    if (req.path === "/" && origin.toLowerCase() === "https://www.riyalplus.org") {
      html = html.replace("</head>", '<meta name="google-site-verification" content="E_dixCOJ_6PENdKmVXn6ZV8CgVLqDZLWKtAYjjTCkx4" /></head>');
    }
    res.type("html").send(html);
  });
  logger.info({ webDistDir }, "Serving the website from this server");
}

app.use(errorHandler);

export default app;
