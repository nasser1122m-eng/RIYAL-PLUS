import assert from "node:assert/strict";
import { after, test } from "node:test";
import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { eq } from "drizzle-orm";
import {
  db,
  investmentPlatformsTable,
  investmentProductsTable,
  pool,
} from "@workspace/db";
import router from "../src/routes";
import { errorHandler } from "../src/lib/http";

const suffix = `${Date.now()}-${process.pid}`;
const slug = `public-investment-${suffix}`;
let server: Server | undefined;
let platformId: number | undefined;
let productId: number | undefined;

const api = async (path: string): Promise<{ status: number; body: any }> => {
  const address = server?.address() as AddressInfo;
  const response = await fetch(`http://127.0.0.1:${address.port}/api${path}`);
  return { status: response.status, body: await response.json() };
};

test("active investment catalog records are public without verification fields", async () => {
  const [platform] = await db
    .insert(investmentPlatformsTable)
    .values({
      slug,
      nameAr: "منصة اختبار الكتالوج العام",
      nameEn: "Public Investment Catalog Test",
      rating: 5,
      popularityScore: 100,
    })
    .returning({ id: investmentPlatformsTable.id });
  assert.ok(platform);
  platformId = platform.id;

  const [product] = await db
    .insert(investmentProductsTable)
    .values({
      platformId: platform.id,
      nameAr: "منتج استثماري نشط للاختبار",
      type: "funds",
      status: "open",
    })
    .returning({ id: investmentProductsTable.id });
  assert.ok(product);
  productId = product.id;

  const app = express();
  app.use(express.json());
  app.use("/api", router);
  app.use(errorHandler);
  server = await new Promise<Server>((resolve) => {
    const listening = app.listen(0, "127.0.0.1", () => resolve(listening));
  });

  const platforms = await api("/platforms?sort=best");
  assert.equal(platforms.status, 200);
  assert.ok(platforms.body.some((row: { slug: string }) => row.slug === slug));

  const detail = await api(`/platforms/${slug}`);
  assert.equal(detail.status, 200);
  assert.equal("decisionReady" in detail.body, false);

  const platformProducts = await api(`/platforms/${slug}/products`);
  assert.equal(platformProducts.status, 200);
  assert.ok(platformProducts.body.some((row: { id: number }) => row.id === product.id));

  const products = await api("/investment-products");
  assert.equal(products.status, 200);
  assert.ok(products.body.some((row: { id: number }) => row.id === product.id));
});

after(async () => {
  if (server) await new Promise<void>((resolve) => server!.close(() => resolve()));
  if (productId != null)
    await db.delete(investmentProductsTable).where(eq(investmentProductsTable.id, productId));
  if (platformId != null)
    await db.delete(investmentPlatformsTable).where(eq(investmentPlatformsTable.id, platformId));
  await pool.end();
});