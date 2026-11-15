import express, { type Express } from "express";
import { existsSync } from "fs";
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

const app: Express = express();
app.disable("x-powered-by");
app.set("trust proxy", 1);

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
app.use(
  clerkMiddleware((req) => ({
    publishableKey: publishableKeyFromHost(
      getClerkProxyHost(req) ?? "",
      process.env.CLERK_PUBLISHABLE_KEY,
    ),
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
  app.get(/^(?!\/api(\/|$)).*/, (req, res, next) => {
    const to = moved.find(([from]) => req.path === from || req.path.startsWith(`${from}/`))?.[1];
    if (to) return res.redirect(301, to);
    next();
  });
  app.get(/^(?!\/api(\/|$)).*/, (req, res, next) => {
    if (req.method !== "GET" && req.method !== "HEAD") return next();
    res.setHeader("Cache-Control", "no-cache");
    res.sendFile(path.join(webDistDir, "index.html"));
  });
  logger.info({ webDistDir }, "Serving the website from this server");
}

app.use(errorHandler);

export default app;
