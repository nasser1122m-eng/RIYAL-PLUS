# Riyal+ mobile journey

This directory contains the standalone Arabic mobile client. Its build reads the Qaren sources and existing public assets from the same checkout. It does not change the production app, deployment settings, server, or payment provider.

## Run from this folder with Node 24

```sh
npm ci --ignore-scripts
npm test
node build.mjs /tmp/riyal-mobile-preview
python3 -m http.server --bind 127.0.0.1 -d /tmp/riyal-mobile-preview 8080
```

Open http://127.0.0.1:8080/ in a browser. The app runs without account credentials. The lockfile pins build dependencies. Do not publish the build as a real paid service. Checkout is a simulation and access is browser-local. Only use sample or approximate amounts. Session state remains in the tab, with optional local saving from settings.

## Calculation boundaries

- The build imports the card catalogue, advisor conversion, terms, allocation, recommendation and payment guide from Qaren. The adapter rechecks thresholds, explicit exclusions, known transaction minimums and the final two-card allocation. The final comparison uses annual net rewards including published fees. An unknown baseline suppresses the card switching gain. Actual merchant classification, transaction history, fees and eligibility may differ.
- The plan comparison uses the repository catalogue, service matching and billing cycles. Offers with unresolved conditions are kept separate. Totals use annual amounts before monthly display rounding. Source links and dates are included where available. These are snapshots, not live provider quotes.
- The active wallet and service choices update when a step is confirmed. Keeping the previous selections separately permits undo and prevents double-counting savings. The estimate assumes removal of the replaced cards and their fees. The app cannot issue or cancel products.
- Use the prepared example to test card replacement. On the reference snapshot a 300 SAR restaurant purchase shows 15 SAR before and 30 SAR after applying the recommended wallet. Undo restores the previous wallet. Tests also cover migration of saved checkmarks, editing, caps, annual fees and the free threshold.

The fixtures describe the snapshot used for this branch. Review expected amounts against the catalogue whenever product terms change.

## A single mobile interface

The four tabs are Home, Cards, Subscriptions and Calendar. My Plan opens from Home or the profile menu. The example goes directly to the preview. A personal estimate starts with four visible spend categories, then asks about cards and plans. Other categories and advanced preferences are expandable. Every tab and modal uses the current profile. The profile button holds contact details, goals, privacy, terms, session and reset controls. Use the tab query parameters `?tab=wallet`, `?tab=bills`, `?tab=calendar` or `?tab=tasks` from a dashboard session. They preserve unfinished onboarding.

- Cards includes a searchable catalogue, card details, issuer and fee preferences, swaps, exclusions, the original cashback advisor, comparisons and merchant search. The points and miles directory is unranked to match the original product. Manually entered credit amounts are separate from the recurring service total.
- Subscriptions includes multi-cycle editing, comparisons, links to providers, conditional alternatives, review, history, switching and undo. Calendar reminders use a local ICS download. The phone handles import and notifications. Missing renewal dates are never guessed.
- My Plan shows savings already applied and remaining. Optional spending targets reuse the original plan functions. Targets do not count towards the paid estimate.
- The optional statement reader is bundled separately with Vite. It uses the Qaren local parser and loads only when requested. The preview has no external account login, remote analysis or bank connection. Use sample data. Tests cover the guest example, previous stored profiles, card switches and due date handling.

## Version 8

The optional `?trial=8` link uses separate journey storage so a visitor can test a new estimate without replacing their earlier session. Opening the same trial URL again can restore it in this tab or browser if the visitor opted into local saving. There is no server-side purchase or account recovery.

The first available mobile offer stays free across card preferences. The home internet offer takes its place if there is no eligible mobile offer, then an eligible extra subscription. The simulated price applies only when undisclosed annual savings exceed SAR 19. The estimator compares annual net rewards after listed fees and shows the amount above the free recommendation after the price. Weekly estimates use 52/12. Delivery apps share the online category. The bank may classify the actual transaction differently.

