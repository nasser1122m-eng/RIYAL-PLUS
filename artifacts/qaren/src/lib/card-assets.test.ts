import test from "node:test";
import assert from "node:assert/strict";

import { getCardImage, smallCardPicture } from "./card-assets";

test("an official card picture has a smaller copy beside it, named after the whole file", () => {
  assert.equal(smallCardPicture("/assets/cards/official/sab-cashback-visa.jpg"), "/assets/cards/official/w860/sab-cashback-visa.jpg.webp");
  assert.equal(smallCardPicture(" /assets/cards/official/alrajhi-signature-cashback-plus.png "), "/assets/cards/official/w860/alrajhi-signature-cashback-plus.png.webp");
  assert.equal(smallCardPicture("https://riyal-plus.onrender.com/assets/cards/official/x.JPEG"), "https://riyal-plus.onrender.com/assets/cards/official/w860/x.JPEG.webp");
});

test("any other address has no smaller copy: the original is drawn", () => {
  assert.equal(smallCardPicture("https://bank.example/card.png"), null);
  assert.equal(smallCardPicture("/assets/cards/official/w860/x.png.webp"), null);
  assert.equal(smallCardPicture("/assets/cards/official/x.svg"), null);
  assert.equal(smallCardPicture(""), null);
  assert.equal(smallCardPicture(null), null);
  assert.equal(smallCardPicture(undefined), null);
});

test("a card's picture is its saved address, or none", () => {
  assert.equal(getCardImage("x", " /a.png "), "/a.png");
  assert.equal(getCardImage("x", ""), undefined);
  assert.equal(getCardImage("x", null), undefined);
});
