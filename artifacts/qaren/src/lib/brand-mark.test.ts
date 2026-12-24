import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { brandMarkOf, catalogueLogos, netLabelOf } from "./brand-mark";
import { MOBILE_PLANS, NET_PLANS, SERVICES } from "./subs-catalog";

const fileOf = (logo: string) => fileURLToPath(new URL(`../../public${logo}`, import.meta.url));

test("every logo the catalogue names is a file in the project, so no mark is a broken picture", () => {
  const logos = catalogueLogos();
  assert.ok(logos.length >= 8);
  for (const logo of logos) {
    assert.match(logo, /^\/brands\/[a-z0-9-]+\.png$/);
    assert.ok(existsSync(fileOf(logo)), `${logo} is missing`);
    assert.ok(statSync(fileOf(logo)).size > 1000, `${logo} is empty`);
  }
});

test("a phone plan carries its company's logo where the project holds one", () => {
  const stc = MOBILE_PLANS.find((plan) => plan.brand === "stc")!;
  assert.deepEqual(brandMarkOf({ name: "x", commit: { ref: { type: "mobile", plan: stc.id } } }), { id: "stc", name: "stc", logo: "/brands/stc.png" });
  const zain = MOBILE_PLANS.find((plan) => plan.brand === "zain")!;
  assert.equal(brandMarkOf({ commit: { ref: { type: "mobile", plan: zain.id } } })?.logo, "/brands/zain.png");
});

test("a company with no logo file is named, with no logo: nothing is drawn in its place", () => {
  const mobily = MOBILE_PLANS.find((plan) => plan.brand === "mobily")!;
  assert.deepEqual(brandMarkOf({ commit: { ref: { type: "mobile", plan: mobily.id } } }), { id: "mobily", name: "موبايلي", logo: null });
  const spotify = SERVICES.find((service) => service.id === "spotify")!;
  assert.equal(brandMarkOf({ commit: { ref: { type: "service", service: spotify.id, plan: spotify.plans[0].id } } })?.logo, null);
});

test("a service carries its own logo", () => {
  assert.equal(brandMarkOf({ commit: { ref: { type: "service", service: "netflix", plan: "premium" } } })?.logo, "/brands/netflix.png");
});

test("an internet plan is known by the name the list gave it", () => {
  const stc = NET_PLANS.find((plan) => plan.brand === "stc")!;
  assert.equal(brandMarkOf({ name: netLabelOf(stc) })?.logo, "/brands/stc.png");
  const go = NET_PLANS.find((plan) => plan.brand === "go")!;
  assert.deepEqual(brandMarkOf({ name: netLabelOf(go) }), { id: "go", name: "GO", logo: null });
  // every internet plan in the list resolves to its own company
  for (const plan of NET_PLANS) assert.equal(brandMarkOf({ name: netLabelOf(plan) })?.id, plan.brand);
});

test("a commitment he typed, or one that names no company, has no mark", () => {
  assert.equal(brandMarkOf({ name: "قسط السيارة" }), null);
  assert.equal(brandMarkOf({ name: "النادي", commit: { ref: { type: "bill" } } }), null);
  assert.equal(brandMarkOf({ name: "stc" }), null); // a company's name typed by hand is not taken for one of its plans
  assert.equal(brandMarkOf(null), null);
  assert.equal(brandMarkOf({ commit: { ref: { type: "mobile", plan: "no-such-plan" } } }), null);
});
