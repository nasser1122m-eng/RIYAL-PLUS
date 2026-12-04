/**
 * «بطاقة مدى» among the cards a visitor says he holds (lib/mada.ts): which banks have one, how it is kept, and that
 * it never passes for a catalogue card.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Bank, CreditCard } from "@workspace/api-client-react";
import { MADA_BANKS, cleanMada, heldMada, isMada, isMadaId, madaCard, madaCards, madaId, madaNote, toggleMada } from "./mada";
import { cleanChoice, sameChoice } from "./my-wallet";
import { cardShortName } from "./card-names";
import { hasWallet } from "./wallet-sync";

const bank = (id: number, slug: string, nameAr: string): Bank => ({ id, slug, nameAr, nameEn: slug, shortNameAr: null, logoUrl: null, brandColor: "#123456", isIslamic: false, bankType: "traditional", website: null, cardsCount: 1, source: null, updatedAt: "2026-12-01T00:00:00.000Z", sourceUrl: null, archivedAt: null });
const RAJHI = bank(3, "alrajhi", "مصرف الراجحي");
const SAB = bank(8, "sab", "البنك السعودي الأول");
const AMEX = bank(11, "amex", "أمريكان إكسبريس");
const URPAY = bank(14, "urpay", "urpay");
/** A catalogue card of a bank: only what these helpers read. */
const card = (id: number, b: Bank, over: Partial<CreditCard> = {}): CreditCard => ({ ...madaCard(b), id, slug: `c-${id}`, nameAr: `بطاقة ${id}`, network: "visa", cardType: "credit", ...over });

describe("مدى: a card under its bank, apart from the catalogue", () => {
  const catalogue = [card(101, RAJHI), card(102, RAJHI), card(201, SAB), card(301, AMEX), card(401, URPAY)];

  it("one for each bank that issues it, in the order the banks appear; none for Amex or a wallet", () => {
    const mada = madaCards(catalogue);
    assert.deepEqual(mada.map((c) => c.slug), ["mada-alrajhi", "mada-sab"]);
    assert.deepEqual(mada.map((c) => c.id), [-3, -8], "ids below zero: never a catalogue card's");
    assert.ok(mada.every((c) => c.network === "mada" && c.cardType === "debit" && c.imageUrl === null));
    assert.equal(mada[0]!.nameAr, "بطاقة مدى الراجحي");
    assert.equal(mada[1]!.nameAr, "بطاقة مدى الأول", "the bank's short name as the site writes it");
  });

  it("claims nothing: no rewards, no fee, no foreign-currency fee, nothing to apply for", () => {
    const m = madaCard(RAJHI);
    for (const k of ["cashbackRate", "pointsProgram", "pointsPerRiyal", "milesProgram", "milesPerRiyal", "annualFee", "foreignTxFee", "welcomeBonusAr", "applyUrl", "sourceUrl", "earnRates"] as const) assert.equal(m[k], null, k);
    assert.equal(m.loungeAccess, false);
    assert.deepEqual(m.benefitsAr, []);
  });

  it("a bank whose own debit card is in the catalogue gets no second one", () => {
    const mada = madaCards([...catalogue, card(202, SAB, { cardType: "debit", network: "mada" })]);
    assert.deepEqual(mada.map((c) => c.slug), ["mada-alrajhi"]);
  });

  it("is the first row under its bank wherever the cards are listed by bank", () => {
    // The pickers list the mada cards before the catalogue's, and group by bank in that order.
    const all = [...madaCards(catalogue), ...catalogue];
    assert.equal(all.length, catalogue.length + 2);
    assert.equal(all.find((c) => c.bank.slug === "alrajhi")!.slug, "mada-alrajhi");
    assert.equal(all.find((c) => c.bank.slug === "sab")!.slug, "mada-sab");
    assert.equal(all.find((c) => c.bank.slug === "amex")!.slug, "c-301");
  });

  it("reads «الراجحي مدى» where cards carry their short names, the bank first as every card", () => {
    assert.equal(cardShortName(madaCard(RAJHI).nameAr, "alrajhi"), "الراجحي مدى");
    assert.equal(cardShortName(madaCard(SAB).nameAr, "sab"), "الأول مدى");
  });

  it("tells a mada card from a catalogue card by its id", () => {
    assert.equal(madaId(3), -3);
    assert.equal(isMadaId(-3), true);
    assert.equal(isMadaId(3), false);
    assert.equal(isMada(madaCard(RAJHI)), true);
    assert.equal(isMada(card(101, RAJHI)), false);
  });
});

describe("مدى: how his choice is kept", () => {
  const mada = madaCards([card(101, RAJHI), card(201, SAB)]);

  it("keeps known banks only, each once, in the order he picked them", () => {
    assert.deepEqual(cleanMada(["sab", "alrajhi", "sab", "amex", "urpay", 5, null, "ALRAJHI"]), ["sab", "alrajhi"]);
    assert.deepEqual(cleanMada("alrajhi"), []);
    assert.deepEqual(cleanMada(undefined), []);
    assert.ok(MADA_BANKS.includes("stcbank") && !MADA_BANKS.includes("amex") && !MADA_BANKS.includes("d360"));
  });

  it("a press puts a bank's mada card in, and a second press takes it out", () => {
    assert.deepEqual(toggleMada(undefined, "alrajhi"), ["alrajhi"]);
    assert.deepEqual(toggleMada(["alrajhi"], "sab"), ["alrajhi", "sab"]);
    assert.deepEqual(toggleMada(["alrajhi", "sab"], "alrajhi"), ["sab"]);
    assert.deepEqual(toggleMada([], "amex"), [], "not a bank that issues it");
  });

  it("his mada cards as cards, in his order; a bank the catalogue no longer names is left out", () => {
    assert.deepEqual(heldMada(["sab", "alrajhi"], mada).map((c) => c.id), [-8, -3]);
    assert.deepEqual(heldMada(["snb"], mada), []);
    assert.deepEqual(heldMada(undefined, mada), []);
  });

  it("the stored wallet carries it, and a wallet without it is stored as it always was", () => {
    const kept = cleanChoice({ ids: [5], total: 6000, amounts: {}, pref: "best", mada: ["alrajhi", "amex", "alrajhi"] });
    assert.deepEqual(kept.mada, ["alrajhi"]);
    assert.deepEqual(kept.ids, [5], "never among the catalogue's ids");
    const plain = cleanChoice({ ids: [5], total: 6000, amounts: {}, pref: "best" });
    assert.equal("mada" in plain, false);
    assert.equal("mada" in cleanChoice({ ids: [5], mada: [] }), false);
    assert.equal("mada" in cleanChoice({ ids: [5], mada: ["amex"] }), false);
  });

  it("adding or dropping mada is a change of the wallet; an empty list is the same as none", () => {
    const a = cleanChoice({ ids: [5], total: 6000 });
    assert.equal(sameChoice(a, { ...a, mada: [] }), true);
    assert.equal(sameChoice(a, { ...a, mada: ["alrajhi"] }), false);
    assert.equal(sameChoice({ ...a, mada: ["alrajhi"] }, { ...a, mada: ["alrajhi"] }), true);
  });

  it("a wallet of mada alone is a wallet worth keeping in the account", () => {
    const empty = cleanChoice(null);
    assert.equal(hasWallet({ choice: empty, asked: false, estimate: false, savedAt: 0 }), false);
    assert.equal(hasWallet({ choice: { ...empty, mada: ["alrajhi"] }, asked: false, estimate: false, savedAt: 0 }), true);
  });

  it("the sheet says what the bank itself publishes, and claims nothing for a bank we could not read", () => {
    for (const slug of MADA_BANKS) {
      const lines = madaNote(slug);
      assert.equal(lines.length, 2);
      assert.match(lines[0], /صفر/);
    }
    assert.match(madaNote("alinma")[1], /برا السعودية فقط/);
    assert.match(madaNote("anb")[1], /بألف ريال/);
    assert.match(madaNote("snb")[1], /ما دخلت في حسابنا/);
    assert.match(madaNote("snb")[0], /ما سجّلنا/);
  });
});
