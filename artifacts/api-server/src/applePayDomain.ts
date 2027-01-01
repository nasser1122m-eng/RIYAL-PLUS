import { existsSync, readFileSync } from "node:fs";
import type { Express } from "express";

const route = "/.well-known/apple-developer-merchantid-domain-association";

export function registerApplePayDomain(app: Express) {
  // src/ and the Docker build's dist/ share this public file outside the web root.
  const file = new URL(".." + route, import.meta.url);
  const proof = existsSync(file) ? readFileSync(file) : null;
  app.get(route, (req, res) => {
    // Use the actual Host header even when Express trusts a forwarding proxy.
    if (!proof?.length || req.path !== route || !/^www\.riyalplus\.org(?::443)?$/i.test(req.get("host") ?? "")) {
      return res.status(404).end();
    }
    return res.type("text/plain").set({
      "Cache-Control": "no-store, no-transform",
      "Content-Length": String(proof.length),
    }).end(proof);
  });
}
