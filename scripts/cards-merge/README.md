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
`pictures.json`; each was looked at first, and twelve were left without a picture because the file was not a card
face (a person's photo, a banner, a logo, or a thumbnail that cuts the card).

The rules are written at the top of `merge.mjs`. In short: a yearly fee comes from the new reading when it
publishes one, ours is kept when it does not, and an unpublished fee stays unpublished (never zero); what a card
pays back stays ours unless the card is named in `ENGINE`, where the rates were re-read from the saved page text.
The conditions tied to a card's cashback live in `artifacts/qaren/src/app/lib/card-terms.js`.
