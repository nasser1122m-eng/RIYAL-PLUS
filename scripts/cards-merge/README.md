# The cards list: how the reading of 23/29 Dec 2026 was merged (31 Dec 2026)

The site reads its cards from `artifacts/qaren/src/app/data/cards.json`. That file was made by `merge.mjs` from:

1. the list the site held (156 cards, the server's answer of 9 Dec 2026), and
2. `cards.json` of the reading `data/cards-research/bank-cards-2026-12-29/` (222 cards from 21 issuers' own pages;
   the folder, with the page texts and pictures behind every record, is on the owner's computer, not in this
   repository).

```
node scripts/cards-merge/merge.mjs <the list the site holds> <the reading's cards.json> <pictures.json> <out.json> <report.json>
```

`pictures.py` prepared the pictures of the cards that had none (trimmed, at most 640 px, WebP) and wrote
`pictures.json`; each was looked at first, and thirteen files were not used because they are not a card face (a
person's photo, a banner, a logo, an advert, or a thumbnail that cuts the card).

The owner's word on those (31 Dec 2026): «the cards with wrong images dont add it». So the ten of them that the
site did not hold before are not added at all (`NOT_ADDED` in `merge.mjs`): the list has 213 cards, 156 + 57. The
other three are cards the site already held; they stay, without a picture, as they were. A card left out keeps its
number, so adding it back later renumbers nothing.

The rules are written at the top of `merge.mjs`. In short: a yearly fee comes from the new reading when it
publishes one, ours is kept when it does not, and an unpublished fee stays unpublished (never zero); what a card
pays back stays ours unless the card is named in `ENGINE`, where the rates were re-read from the saved page text.
The conditions tied to a card's cashback live in `artifacts/qaren/src/app/lib/card-terms.js`.
