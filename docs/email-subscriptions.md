# Discover subscriptions with Gmail

On the subscriptions page, select **فحص Gmail** beside **تقويم الدفعات**. The button is available even when the calendar is empty. During onboarding, select **اكتشف اشتراكاتك من Gmail** on step 4. To check eligible receipt PDFs, turn on **ابحث داخل إيصالات PDF أيضًا** before connecting. This option starts off. Select **المتابعة باستخدام Google**. Choose an account in Google's popup and grant read access. Riyal+ starts a quick scan. Review the suggestions and select the subscriptions you want to save. For a more thorough check, choose **فحص شامل** and select the same account. **اربط حساب Google آخر** opens the chooser for an additional account. Connecting Gmail is separate from signing in to a Riyal+ profile.

## Set up Google

The website currently offers an invitation-only pilot. Google enforces the test audience. Keep the invitation notice in `EmailSubscriptionImport.jsx` until public access is verified and available.

1. In the Riyal+ Google Cloud project, enable Gmail API. Configure Google Auth Platform branding, the audience and test users. For private testing leave publishing status at Testing. Request only `https://www.googleapis.com/auth/gmail.readonly` for access to message text. Gmail metadata alone cannot provide the full receipts or the search used here.
2. Create a **Web application** client. Register the exact JavaScript origin of the preview, including its port. For localhost testing use `http://localhost` and `http://localhost:49172`. For a preview opened at `http://127.0.0.1:49172`, register that origin too. The popup token model needs no server callback.
3. Use the public client ID ending in `.apps.googleusercontent.com` as `VITE_GMAIL_CLIENT_ID` when building the frontend. The Docker build accepts it as a build argument. Never copy a client secret, refresh token or access token into build settings, logs, messages or the repository. An unconfigured build disables the Google button and loads no Google sign-in script.
4. Before a public rollout, use a production registration with the release origin `https://www.riyalplus.org`, verify domain ownership, and complete Google's applicable restricted-scope verification. Confirm consent, the privacy page and Limited Use disclosures. Never use Gmail data for advertising, credit decisions or lending.

Read [Google's token model](https://developers.google.com/identity/oauth2/web/guides/use-token-model), [web client setup](https://developers.google.com/identity/oauth2/web/guides/get-google-api-clientid), [Gmail scopes](https://developers.google.com/workspace/gmail/api/auth/scopes) and [the Workspace user data policy](https://developers.google.com/workspace/workspace-api-user-data-developer-policy).

## Scan behavior

- **Quick scan** targets a review list within about 45 seconds per account after Google authorization. Arabic and English searches focus on the last two months and look back up to 13 months for longer billing cycles and cancellations. They exclude sent mail, drafts, spam and trash. The browser uses snippets to select messages from different services and checks Gmail for later renewals or cancellations. Network conditions and Gmail limits can affect timing and coverage.
- **Full scan** runs only when the user requests it. Riyal+ checks likely billing messages first, then works through the remaining mailbox page by page, including archived and sent mail, drafts, spam and trash. There is no fixed message count or date cutoff. Large mailboxes can take hours because Gmail limits how quickly messages can be retrieved.
- Both scans use read-only access. Keep the scan window open. If you pause the full scan, lose connectivity or need to renew access, resume in that window and choose the same Google account if prompted. Closing the window or reloading the page clears progress and unsaved results.
- Riyal+ checks up to 30,000 characters of message text. It can use the HTML version when the plain text version lacks billing details. It does not load remote images or follow links in a message. Images, combined receipts and unfamiliar wording can lead to missed results.
- Both scans omit stale, cancelled, paused, expired and failed plans from the active count. Current trials and billing notices that need confirmation appear separately. A later confirmed renewal or restart can bring a service back.
- Google credentials stay with Google. The app uses the access token in memory and requests messages directly from Gmail. It does not send tokens, snippets, messages or account addresses to Riyal+ servers. Closing the dialog aborts scans and drops temporary evidence. The user can remove a mailbox from the results or revoke permission in their Google account settings. Removing results does not revoke permission or cancel subscriptions. There is no background sync.

## Optional receipt PDFs

The checkbox applies to subsequent scans in the open dialog. To include PDFs for messages already checked, close the dialog and start a fresh scan with the option enabled. Closing discards unsaved edits.

- The browser checks only eligible ChatGPT and Claude billing messages from OpenAI, Anthropic or Stripe. It checks Gmail's sender authentication results for a matching DKIM or DMARC pass. A Stripe message must also identify the product or provider. Messages that already show a renewal date and currency can skip this step.
- Each mailbox allows up to four PDF attempts across the quick and full scan, with at most one qualifying attachment per message. A file must have a receipt or invoice filename and be at most 1 MiB. The message must be at most 397 days old with fewer than 25,000 characters of body text. The quick scan may skip attachments to stay within its time or request budget.
- The browser reads up to two pages and 16,000 characters of text per PDF, with a 3.5-second extraction timeout. It does not perform OCR. Locked, image-only or unreadable files may leave fields blank. The original email remains available for analysis.
- The parser handles the attachment separately so invoice footers do not change the email's subscription status. Only selected billing fields can supplement the message. The app keeps PDF bytes and text out of saved subscriptions and scan checkpoints. A PDF match count means the reader recognized the product, without guaranteeing a usable date or price.

## Reviewing dates, amounts and updates

**Billing evidence.** A monthly plan can be active without a recent receipt. A payment notice date records when a confirmation arrived. A named paid ChatGPT or Claude plan can qualify from one current receipt. A bare merchant receipt may require review. The detector excludes explicit API credit purchases. For unfamiliar merchants the quick scan can use a single receipt as a lead to search for matching payments. It checks status changes and recurrence within each mailbox before grouping matching results across accounts. Pauses, cancellations and failed payments interrupt the history.

**Dates.** Riyal+ labels an explicit upcoming date **مذكور في الرسالة**. It labels a calculated renewal **تقديري** and shows the source. When available, a matching billing period or printed payment date takes precedence over email arrival. Otherwise a receipt, activation or renewal message can provide an approximate starting day. The scanner advances only one interval. It does not project repeatedly from a stale payment.

**Intervals.** A stated billing cycle, a matching service period or recurring payments can supply the interval. For eligible web receipts and activations, the named ChatGPT Plus and Claude Max plans can supply a monthly interval. A price alone never identifies the plan. If the cycle is missing, check the saved cycle or select a cycle to calculate a date when there is supporting evidence. Review and correct the date before saving. You can leave it blank and assign a day later. The calendar labels later recurrences of an imported schedule as estimates.

**Amounts.** A stated next price can differ from the last amount collected. Check the next price and currency before saving. USD entries retain the original dollar amount. The app calculates an estimated SAR amount at 3.75 SAR per USD, rounded once to the nearest halala, before any card fees. Calendar totals use SAR. To use the actual SAR amount charged, select SAR and enter it. For other currencies, supply the amount in SAR or USD.

**Rescanning.** No row is selected automatically. For a single active manual entry with a matching name, select **مراجعة وتحديث الاشتراك** and compare the saved values with the new suggestion. A future saved date can remain in the form when the new date is an estimate. Choose the estimated date explicitly if you prefer it. Select **احفظ التغييرات** to apply the reviewed updates. The app rechecks for duplicates and changes to the original row before saving. Multiple matches and paused entries cannot be updated through this shortcut. A cancellation found during a scan does not delete an existing calendar entry.

The subscription view supports 100 records and its savings comparison ranks up to 40. Guests keep the list for the visit. Signed-in users keep it on this device.

## Detection checks

Run `pnpm --filter @workspace/qaren run test:email-rounds` for all ten synthetic test groups or `node scripts/evaluate-email-rounds.mjs 1 2` for selected groups from the repository root. These checks cover plan details, billing intervals, pauses, cancellations, payment failures, reversals, trials, stores, marketing, recurring payments and prices. The tenth set was reserved for a first independent test. After the first run it became a regression set like the others.

Run `pnpm --filter @workspace/qaren test:email-detection` to score the current parser and display rules on 112 synthetic Arabic and English scenarios. The expected service and status are fixed. The command fails when a result is missing, misclassified or unexpected. These examples are used to develop the rules, so the score measures regressions. Customer mailbox accuracy needs separate evaluation. Keep new examples synthetic. Do not copy real messages, headers, addresses, order numbers or tokens into this suite.

## Check before release

Run `pnpm --filter @workspace/qaren run build` and `pnpm --filter @workspace/qaren run test:lib`. The Gmail tests use synthetic responses. For the full browser scenario, build a separate local test version with `VITE_GMAIL_CLIENT_ID=demo-123.apps.googleusercontent.com`, serve locally, and run `PLAYWRIGHT_BASE_URL=http://localhost:49172 pnpm --filter @workspace/qaren exec playwright test email-subscriptions.spec.ts`. That spec intercepts Google and Gmail calls before navigation. Never use the dummy ID in the user preview or a release.

Use designated test mailboxes to verify account selection and denial, multiple accounts, pause and resume, expired or revoked access and privacy. Time the quick scan from Google authorization to the review list. Check that repeat invoices from one provider leave room for other services and that the full scan only starts on request. Verify that it reaches older messages across pages, finds receipts without obvious subject keywords and counts each message only once per account. Check PDF opt-in, skipped attachments, conflicting dates, currency rounding and updating a saved item without making a duplicate. Keep real mail out of the repository and test logs.
