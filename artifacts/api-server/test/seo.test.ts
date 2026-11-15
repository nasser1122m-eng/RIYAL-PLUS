import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { and, eq, isNull } from "drizzle-orm";
import { creditCardsTable, db } from "@workspace/db";
import seoRouter from "../src/routes/seo";
import {
  ARTICLE_SLUGS,
  isClosedPath,
  isPrivatePath,
  renderRobots,
  renderSitemap,
  sitemapEntries,
  STATIC_PUBLIC_PATHS,
} from "../src/lib/sitemap";

const empty = { cards: [], offers: [], companies: [], platforms: [], insurance: [], loans: [], marketIndexMonths: [] };

describe("sitemap and robots", () => {
  it("lists every «تعلم» article that the web app has, and nothing else", () => {
    const source = readFileSync(resolve(process.cwd(), "artifacts/qaren/src/lib/articles.ts"), "utf8");
    const webSlugs = [...source.matchAll(/^\s{4}slug: "([^"]+)"/gm)].map((m) => m[1]).sort();
    assert.ok(webSlugs.length > 0, "no article slugs found in the web app");
    assert.deepEqual([...ARTICLE_SLUGS].sort(), webSlugs);
  });

  it("builds absolute, escaped, deduplicated URLs with update dates", () => {
    const entries = sitemapEntries({
      ...empty,
      cards: [{ slug: "a&b", updatedAt: new Date("2026-10-01T10:00:00Z") }, { slug: "a&b" }],
      offers: [{ id: 7, updatedAt: "2026-09-30T00:00:00Z" }],
      marketIndexMonths: [{ month: "2026-09", publishedAt: null }],
    });
    const xml = renderSitemap("https://example.sa/", entries);
    assert.match(xml, /^<\?xml version="1.0" encoding="UTF-8"\?>/);
    assert.ok(xml.includes("<loc>https://example.sa/cards/a%26b</loc><lastmod>2026-10-01</lastmod>"));
    assert.equal(xml.split("/cards/a%26b<").length - 1, 1, "duplicate card URL");
    assert.ok(xml.includes("<loc>https://example.sa/offers/7</loc><lastmod>2026-09-30</lastmod>"));
    assert.ok(xml.includes("<loc>https://example.sa/market-index/2026-09</loc></url>"));
    assert.ok(xml.includes("<loc>https://example.sa/</loc>"));
    for (const slug of ARTICLE_SLUGS) assert.ok(xml.includes(`/learn/${slug}<`), slug);
  });

  it("never lists admin, account, favourites, search or email pages", () => {
    for (const path of STATIC_PUBLIC_PATHS) assert.equal(isPrivatePath(path), false, path);
    for (const path of ["/admin", "/admin/cards", "/account/settings", "/favorites", "/search", "/email/unsubscribe", "/sign-in"]) {
      assert.equal(isPrivatePath(path), true, path);
    }
    assert.equal(isPrivatePath("/administration-fees"), false);
    const xml = renderSitemap("https://example.sa", sitemapEntries(empty));
    assert.doesNotMatch(xml, /\/(admin|account|favorites|search|email|sign-in|api)\b/);
  });

  it("leaves the switched-off sections out, and keeps the cards", () => {
    const source = readFileSync(resolve(process.cwd(), "artifacts/qaren/src/lib/features.ts"), "utf8");
    // The web app's switches decide; this list only mirrors them for the sitemap.
    for (const flag of ["OFFERS_ENABLED", "INVESTMENTS_ENABLED", "LOANS_ENABLED", "INSURANCE_ENABLED", "BUSINESS_ENABLED", "SALARY_QUESTIONS", "TOOLS_ENABLED"]) {
      assert.match(source, new RegExp(`export const ${flag} = false;`), `${flag} changed in the web app: update CLOSED_PATH_PREFIXES`);
    }
    for (const path of ["/offers/7", "/offers/cashback", "/companies/noon", "/investments/derayah", "/loans", "/insurance", "/market-index/2026-09", "/best-card", "/wallet", "/current-card", "/calculators", "/travel", "/compare", "/where-to-pay", "/learn/real-return"]) {
      assert.equal(isClosedPath(path), true, path);
    }
    for (const path of ["/", "/cards", "/cards/sab-cashback-visa", "/cards/compare", "/banks", "/rayyan", "/learn", "/learn/choose-cashback-card", "/how-we-compare", "/offerside", "/offers"]) {
      // «/offers» lists the banks' own offers since 15 Nov 2026; the old offer pages under it stay out.
      assert.equal(isClosedPath(path), false, path);
    }
  });

  it("points robots.txt at the sitemap without blocking the data the pages need", () => {
    const robots = renderRobots("https://example.sa/");
    assert.match(robots, /^User-agent: \*$/m);
    assert.match(robots, /^Sitemap: https:\/\/example\.sa\/sitemap\.xml$/m);
    assert.doesNotMatch(robots, /Disallow: \/api/);
  });
});

describe("sitemap routes", () => {
  let server: Server;
  let base = "";
  before(async () => {
    const app = express();
    app.set("trust proxy", 1);
    app.use(seoRouter);
    server = app.listen(0);
    await new Promise<void>((r) => server.once("listening", () => r()));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  after(async () => {
    await new Promise<void>((r) => server.close(() => r()));
  });

  it("serves the sitemap for the domain the crawler used, with every live card", async () => {
    // Other suites may add or remove fixture cards meanwhile: only cards live before and after the request must appear.
    const liveSlugs = async () => new Set((await db.select({ slug: creditCardsTable.slug }).from(creditCardsTable)
      .where(and(isNull(creditCardsTable.archivedAt), eq(creditCardsTable.status, "active")))).map((r) => r.slug));
    const beforeSlugs = await liveSlugs();
    const res = await fetch(`${base}/sitemap.xml`, { headers: { "x-forwarded-host": "riyal.example", "x-forwarded-proto": "https" } });
    assert.equal(res.status, 200);
    assert.match(res.headers.get("content-type") ?? "", /application\/xml/);
    const xml = await res.text();
    const afterSlugs = await liveSlugs();
    assert.ok(xml.includes("<loc>https://riyal.example/cards</loc>"));
    for (const slug of beforeSlugs) {
      if (afterSlugs.has(slug)) assert.ok(xml.includes(`/cards/${encodeURIComponent(slug)}<`), slug);
    }
    assert.doesNotMatch(xml, /\/(admin|account|favorites|search|email)\b/);
  });

  it("serves robots.txt as plain text with the absolute sitemap address", async () => {
    const res = await fetch(`${base}/robots.txt`, { headers: { "x-forwarded-host": "riyal.example", "x-forwarded-proto": "https" } });
    assert.equal(res.status, 200);
    assert.match(res.headers.get("content-type") ?? "", /text\/plain/);
    assert.match(await res.text(), /Sitemap: https:\/\/riyal\.example\/sitemap\.xml/);
  });
});
