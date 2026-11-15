import assert from "node:assert/strict";
import test from "node:test";
import { cardApplyTarget, trackBankLinkClick, trackCardApplyClick } from "./apply-link";

const bank = { id: 1, slug: "alrajhi", nameAr: "مصرف الراجحي", shortNameAr: "الراجحي", website: "https://www.alrajhibank.com.sa" };
const card = (applyUrl: string | null, website: string | null = bank.website) =>
  ({ id: 7, slug: "rajhi-signature", applyUrl, bank: { ...bank, website } }) as unknown as Parameters<typeof cardApplyTarget>[0];

test("a card's own application page wins over the bank homepage, labelled with the bank's name", () => {
  const t = cardApplyTarget(card("https://apply.alrajhibank.com.sa/cards/signature"));
  assert.equal(t?.href, "https://apply.alrajhibank.com.sa/cards/signature");
  assert.equal(t?.destination, "apply_page");
  assert.equal(t?.siteLabel, "الراجحي");
});

test("without an application page the button falls back to the bank's website", () => {
  for (const missing of [null, "", "   ", "not a url", "javascript:alert(1)"]) {
    const t = cardApplyTarget(card(missing));
    assert.equal(t?.destination, "bank_site", String(missing));
    assert.equal(t?.href, "https://www.alrajhibank.com.sa/");
    assert.equal(t?.siteLabel, "الراجحي");
  }
});

test("a link off the bank's domain names the real site instead of claiming the bank", () => {
  const t = cardApplyTarget(card("https://www.example-partner.com/rajhi"));
  assert.equal(t?.destination, "apply_page");
  assert.equal(t?.siteLabel, "example-partner.com");
  // A look-alike domain that merely ends with the bank's name is not the bank.
  assert.equal(cardApplyTarget(card("https://fakealrajhibank.com.sa/x"))?.siteLabel, "fakealrajhibank.com.sa");
});

test("no application page and no bank website leaves the button disabled", () => {
  assert.equal(cardApplyTarget(card(null, null)), null);
});

test("every outbound bank click is recorded with its page, link kind and destination, and no user data", () => {
  const calls: Array<[string, Record<string, unknown> | undefined]> = [];
  (globalThis as { window?: unknown }).window = { umami: { track: (n: string, d?: Record<string, unknown>) => calls.push([n, d]) } };
  try {
    trackCardApplyClick(card("https://apply.alrajhibank.com.sa/x"), "compare");
    trackCardApplyClick(card(null), "card_page", "verify", "bank_site");
    trackBankLinkClick({ slug: "alrajhi" }, "banks_directory");
  } finally {
    delete (globalThis as { window?: unknown }).window;
  }
  assert.deepEqual(calls, [
    ["bank_outbound_click", { bank: "alrajhi", card: "rajhi-signature", source: "compare", link: "apply", destination: "apply_page" }],
    // «قدّم الآن» is also the funnel's last step (15 Nov 2026): the card's id and slug and the page; nothing about the visitor.
    ["apply_click", { card: 7, slug: "rajhi-signature", page: "compare" }],
    ["bank_outbound_click", { bank: "alrajhi", card: "rajhi-signature", source: "card_page", link: "verify", destination: "bank_site" }],
    ["bank_outbound_click", { bank: "alrajhi", card: "none", source: "banks_directory", link: "website", destination: "bank_site" }],
  ]);
});
