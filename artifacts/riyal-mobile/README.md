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


## Calendar and original tools

- Open the Calendar tab or use `/?tab=calendar` from a dashboard session. The prepared example includes dated subscriptions. Existing profiles keep their own dates. Set dates for any previously undated rows. The due total is the sum of payments scheduled for that month. The average shown in Subscriptions uses annual cost divided by 12. The phone calendar download is an ICS file with reminder instructions. The device handles import and notifications.
- Use the four-square button for original Home, Cards, Subscriptions, Account, Privacy and Terms. These are built from the Qaren React pages and loaded on demand. The original advisor uses the mobile allocation logic and annualizes before rounding. The guest sandbox has separate storage keys. After finishing the mobile journey, use the save-and-return button to bring supported edits back into the mobile app. An unsaved demo is for exploration.
- The optional statement reader builds from the existing local parser. Use its sample when testing. The build omits external sign-in, analytics, remote statement analysis and real payments. This preview is scoped to local testing. It cannot synchronize an account with production.
- Recheck the Vite preview transformations in toolkit-build.mjs when updating the Qaren baseline, especially the original dashboard totals, storage prefixes and statement reader.
