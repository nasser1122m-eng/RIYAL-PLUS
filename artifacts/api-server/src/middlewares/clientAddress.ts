import { BlockList, isIP } from "node:net";
import type { IncomingHttpHeaders } from "node:http";
import type { NextFunction, Request, Response } from "express";

/**
 * The visitor's own address, for the limits that are counted per visitor (29 Nov 2026).
 *
 * The site sits behind the hosting company's proxies, and they sit behind Cloudflare. Express was told to trust one
 * proxy, so `req.ip` was the address of a proxy, not of the visitor: the limits «60 engine calls a minute», «40 model
 * calls in ten minutes», «600 calls a minute» and the others were shared by everyone whose request came through the
 * same proxy. Measured on the live site: one browser's requests were counted in three buckets within forty seconds.
 * A handful of people trying the site together, or one crawler, could then use up the limit for everybody, and the
 * pages showed «ما قدرنا نحسب الحين» or no offers.
 *
 * So the address is worked out here, and put where every limit already reads it (`req.ip`):
 *  1. Cloudflare's own header (CF-Connecting-IP), which Cloudflare writes itself on every request it passes;
 *  2. otherwise the first address in X-Forwarded-For, read from the right, that is not one of our proxies (a private
 *     address or one of Cloudflare's): a visitor can put anything at the left of that header, never at its right;
 *  3. otherwise what Express worked out, as before.
 * `trust proxy` itself is untouched, so the protocol and the host are read exactly as they were.
 */
const PROXIES = new BlockList();
// Private and local addresses: the hosting company's own hops, and a server on the same machine.
for (const [net, bits] of [
  ["10.0.0.0", 8],
  ["172.16.0.0", 12],
  ["192.168.0.0", 16],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["100.64.0.0", 10],
] as const)
  PROXIES.addSubnet(net, bits, "ipv4");
for (const [net, bits] of [
  ["::1", 128],
  ["fc00::", 7],
  ["fe80::", 10],
] as const)
  PROXIES.addSubnet(net, bits, "ipv6");
// Cloudflare's published ranges (https://www.cloudflare.com/ips/, read 29 Nov 2026; the list was last changed in 2023).
for (const [net, bits] of [
  ["103.21.244.0", 22],
  ["103.22.200.0", 22],
  ["103.31.4.0", 22],
  ["104.16.0.0", 13],
  ["104.24.0.0", 14],
  ["108.162.192.0", 18],
  ["131.0.72.0", 22],
  ["141.101.64.0", 18],
  ["162.158.0.0", 15],
  ["172.64.0.0", 13],
  ["173.245.48.0", 20],
  ["188.114.96.0", 20],
  ["190.93.240.0", 20],
  ["197.234.240.0", 22],
  ["198.41.128.0", 17],
] as const)
  PROXIES.addSubnet(net, bits, "ipv4");
for (const [net, bits] of [
  ["2400:cb00::", 32],
  ["2606:4700::", 32],
  ["2803:f800::", 32],
  ["2405:b500::", 32],
  ["2405:8100::", 32],
  ["2a06:98c0::", 29],
  ["2c0f:f248::", 32],
] as const)
  PROXIES.addSubnet(net, bits, "ipv6");

/** An address as one plain string: trimmed, lower case, and «::ffff:1.2.3.4» as «1.2.3.4». Null when it is not one. */
export function plainAddress(raw: string | undefined | null): string | null {
  if (!raw) return null;
  let a = raw.trim().toLowerCase();
  if (a.startsWith("::ffff:") && isIP(a.slice(7)) === 4) a = a.slice(7);
  return isIP(a) === 0 ? null : a;
}

/** Whether an address is one of the proxies in front of the site: private, local, or Cloudflare's. */
export function isOurProxy(address: string): boolean {
  const a = plainAddress(address);
  if (!a) return false;
  return PROXIES.check(a, isIP(a) === 6 ? "ipv6" : "ipv4");
}

const one = (v: string | string[] | undefined): string | undefined => (Array.isArray(v) ? v[0] : v);

/** The visitor's own address from what the proxies wrote, or null when they wrote nothing usable. */
export function visitorAddress(headers: IncomingHttpHeaders): string | null {
  const fromCloudflare = plainAddress(one(headers["cf-connecting-ip"]));
  if (fromCloudflare && !isOurProxy(fromCloudflare)) return fromCloudflare;
  const forwarded = headers["x-forwarded-for"];
  const chain = (Array.isArray(forwarded) ? forwarded.join(",") : (forwarded ?? ""))
    .split(",")
    .map((x) => plainAddress(x))
    .filter((x): x is string => x != null);
  for (let i = chain.length - 1; i >= 0; i--) if (!isOurProxy(chain[i]!)) return chain[i]!;
  // Every hop is a proxy's (a visitor who is himself behind Cloudflare): the one furthest from us.
  return chain[0] ?? fromCloudflare;
}

/** Puts the visitor's own address where the limits read it. Mounted before every limit. */
export function clientAddress(req: Request, _res: Response, next: NextFunction): void {
  const address = visitorAddress(req.headers);
  if (address) Object.defineProperty(req, "ip", { value: address, configurable: true, enumerable: true });
  next();
}
