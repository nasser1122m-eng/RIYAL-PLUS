import assert from "node:assert/strict";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import { get } from "node:http";
import { test } from "node:test";
import express from "express";
import { registerApplePayDomain } from "../src/applePayDomain.ts";

test("Apple Pay serves exact bytes only on the registered host, without redirects or sign-in", async t => {
  const path = "/.well-known/apple-developer-merchantid-domain-association";
  const proof = readFileSync(new URL(".." + path, import.meta.url));
  const app = express();
  app.set("trust proxy", 1);
  registerApplePayDomain(app);
  app.use((_req, res) => res.redirect("/sign-in"));
  const server = app.listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const request = async (host: string, method = "GET") => {
    const headers = { host, "x-forwarded-host": "www.riyalplus.org", "accept-encoding": "br, gzip" };
    const req = get({ hostname: "127.0.0.1", port: address.port, path, headers, method });
    const [res] = await once(req, "response");
    const chunks: Buffer[] = [];
    for await (const chunk of res) chunks.push(chunk);
    assert.equal(res.headers.location, undefined);
    return { status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) };
  };
  const result = await request("www.riyalplus.org");
  assert.equal(result.status, 200);
  assert.match(result.headers["content-type"], /^text\/plain/);
  assert.equal(result.headers["content-encoding"], undefined);
  assert.deepEqual(result.body, proof);
  const head = await request("WWW.RIYALPLUS.ORG:443", "HEAD");
  assert.equal(head.status, 200);
  assert.equal(head.headers["content-length"], String(proof.length));
  assert.equal(head.body.length, 0);
  for (const host of ["riyalplus.org", "www.riyalplus.org.example.com", "preview.onrender.com"]) {
    const other = await request(host);
    assert.equal(other.status, 404);
    assert.equal(other.body.length, 0);
  }
});
