/**
 * The visitor's own address behind the proxies (src/middlewares/clientAddress.ts). Pure: no server.
 *
 * What must hold: a limit counted «per visitor» is counted on the visitor's address, whichever proxy his request
 * came through; two visitors never share a count because they share a proxy; and nothing a visitor writes himself
 * (the left of X-Forwarded-For) can pass for his address when a proxy of ours wrote after it.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { clientAddress, isOurProxy, plainAddress, visitorAddress } from "../src/middlewares/clientAddress";

const VISITOR = "94.96.12.34";
const OTHER = "188.48.7.9";
const CF_A = "172.71.99.10";
const CF_B = "162.158.201.4";
const INNER = "10.201.3.7";

describe("which addresses are our proxies", () => {
  it("private, local and Cloudflare's addresses are; a home or a phone address is not", () => {
    for (const a of [INNER, "172.16.4.4", "192.168.1.1", "127.0.0.1", "100.64.3.3", CF_A, CF_B, "104.16.1.1", "173.245.48.9", "::1", "fd00::1", "2606:4700::6810:1", "2a06:98c1::1"]) assert.equal(isOurProxy(a), true, a);
    for (const a of [VISITOR, OTHER, "8.8.8.8", "172.32.0.1", "104.32.0.1", "2a02:8388::1", "2001:16a2::5"]) assert.equal(isOurProxy(a), false, a);
    assert.equal(isOurProxy("not an address"), false);
  });

  it("reads an address written the long way, and refuses what is not one", () => {
    assert.equal(plainAddress(" ::FFFF:94.96.12.34 "), VISITOR);
    assert.equal(plainAddress("2A02:8388::1"), "2a02:8388::1");
    assert.equal(plainAddress("94.96.12.34:4431"), null);
    assert.equal(plainAddress(""), null);
    assert.equal(plainAddress(undefined), null);
  });
});

describe("the visitor's own address", () => {
  it("is the one Cloudflare names", () => {
    assert.equal(visitorAddress({ "cf-connecting-ip": VISITOR, "x-forwarded-for": `${VISITOR}, ${CF_A}, ${INNER}` }), VISITOR);
  });

  it("is the same whichever proxy the request came through", () => {
    const viaA = visitorAddress({ "x-forwarded-for": `${VISITOR}, ${CF_A}, ${INNER}` });
    const viaB = visitorAddress({ "x-forwarded-for": `${VISITOR}, ${CF_B}` });
    assert.equal(viaA, VISITOR);
    assert.equal(viaB, VISITOR);
  });

  it("differs for two visitors behind the same proxy", () => {
    const a = visitorAddress({ "x-forwarded-for": `${VISITOR}, ${CF_A}, ${INNER}` });
    const b = visitorAddress({ "x-forwarded-for": `${OTHER}, ${CF_A}, ${INNER}` });
    assert.notEqual(a, b);
  });

  it("is his through our own Cloudflare and the hosting company's after it", () => {
    // Our domain's Cloudflare names its own way out as the one that connected; the chain still starts with him.
    assert.equal(visitorAddress({ "cf-connecting-ip": CF_A, "x-forwarded-for": `${VISITOR}, ${CF_A}, ${CF_B}, ${INNER}` }), VISITOR);
  });

  it("is never what he wrote himself at the left of the header", () => {
    assert.equal(visitorAddress({ "x-forwarded-for": `1.2.3.4, ${VISITOR}, ${CF_A}, ${INNER}` }), VISITOR);
    assert.equal(visitorAddress({ "x-forwarded-for": `garbage, 1.2.3.4, ${VISITOR}, ${CF_A}` }), VISITOR);
  });

  it("is the furthest hop when he is himself behind Cloudflare", () => {
    assert.equal(visitorAddress({ "x-forwarded-for": `104.28.5.5, ${CF_A}, ${INNER}` }), "104.28.5.5");
  });

  it("reads a header that arrived in two parts, and an address written the long way", () => {
    assert.equal(visitorAddress({ "x-forwarded-for": [`${VISITOR}`, `${CF_A}, ${INNER}`] as unknown as string }), VISITOR);
    assert.equal(visitorAddress({ "x-forwarded-for": `::ffff:${VISITOR}, ${CF_A}` }), VISITOR);
  });

  it("is unknown when the proxies wrote nothing", () => {
    assert.equal(visitorAddress({}), null);
    assert.equal(visitorAddress({ "x-forwarded-for": "garbage" }), null);
  });
});

describe("the limits read it", () => {
  const run = (headers: Record<string, string>, before = "10.201.3.7") => {
    const req = { headers, ip: before } as unknown as Parameters<typeof clientAddress>[0];
    let went = false;
    clientAddress(req, {} as Parameters<typeof clientAddress>[1], () => {
      went = true;
    });
    assert.equal(went, true);
    return req.ip;
  };

  it("puts the visitor's address where every limit reads it", () => {
    assert.equal(run({ "x-forwarded-for": `${VISITOR}, ${CF_A}, ${INNER}` }), VISITOR);
    assert.equal(run({ "cf-connecting-ip": OTHER }), OTHER);
  });

  it("leaves what the server worked out when the proxies wrote nothing", () => {
    assert.equal(run({}, "127.0.0.1"), "127.0.0.1");
  });
});
