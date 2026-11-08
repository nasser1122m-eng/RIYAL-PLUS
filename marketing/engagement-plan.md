# Riyal+ engagement plan — more time on site, more return visits (2026-11-04)

Owner: marketing. Inputs: `marketing/audit-notes.md` (36 public routes, phone 390px and desktop 1440px, signed out, first visit), `artifacts/qaren/DESIGN.md` §0 non-negotiables, `src/lib/analytics.ts`. Design implements; marketing does not edit code.

Every claim about user behaviour below is my judgement unless it carries a source. Two sources I rely on:
- NN/g, "How Long Do Users Stay on Web Pages?" (2011): the average page visit is under a minute; a page must communicate its value within about 10 seconds, and a visitor who stays 30 seconds is likely to stay two minutes or more. https://www.nngroup.com/articles/how-long-do-users-stay-on-web-pages/ (accessed 2026-11-04).
- DataReportal via Statista: mobile phones carried 79.19% of web traffic in Saudi Arabia in December 2023. https://www.statista.com/statistics/1393363/saudi-arabia-mobile-s-share-of-web-traffic (accessed 2026-11-04). Hence every brief below is written phone-first.

Non-negotiables honoured in every item: real data only (no invented numbers, ratings, testimonials or user counts), «غير معلن» for missing values, disclaimers stay, Latin digits, Gregorian dates via `format.ts`, no statistics in the hero, one green panel per screen, no `transform` animation on ancestors of fixed trays.

## 1. What the audit says (summary)

The site already has the hard parts: Saudi-dialect questions as openers, pre-filled calculators that show a result before any input, honest «كيف نرتّب؟» disclosures, paper-object results, and a sticky answer tray on the insurance and loans hubs. What it lacks is **sequencing**: the strongest hook is hidden, the strongest number is unlabelled, every detail page ends in generic tiles, and the three return mechanisms (weekly Thursday email, «السوق اليوم», the monthly index) are either empty or buried in account settings. Full per-page notes: `marketing/audit-notes.md`.

Top five findings:
1. «هل بطاقتك الحالية تخسّرك؟» (`/current-card`) is the best hook on the site and is reachable only through `/calculators` and the «الأدوات» menu.
2. The «1,935 ر.س/سنة» pill on every `/cards` tile has no label on the tile; first-timers cannot tell fee from value.
3. «نجوم ريال+» loyalty chips («+3,000 نقطة», «≈ 6,000 نقطة») sit above or beside the product's own figure on detail pages and never say what they are.
4. Detail pages end in «تبحث عن شيء آخر؟» tiles; there is no card → offer → insurance → financing path.
5. Return hooks are empty or hidden: `/market-index` has no edition; «السوق اليوم» is on `/banks` but not on `/`; the weekly email opt-in lives only in `/account/settings` and `/account/alerts`; comparisons cannot be saved or shared.

## 2. Ranked changes

Format per item: **Impact** · **Effort** (S ≤ 1 h, M ≤ half a day, L more) · Placement (route → section → component) · Exact Arabic copy · Behaviour · Expected effect · How to verify. Items marked **[brief n]** were sent to design today.

### HIGH impact

#### H1. Put the loss-framed question in the home hero [brief 1]
- Effort: S.
- Placement: `/` → hero → `.hf-hero-actions` in `src/pages/decision-home.tsx`. Keep «شوف البطاقات». Replace the second text link «أي بطاقة تناسبني؟» (→ `/best-card`) with a link to `/current-card`.
- Copy: `بطاقتك الحالية تخسّرك؟ اعرف بالأرقام` (link, same `.hf-cta-line` style, arrow kept). `data-testid="link-hero-current-card"`.
- Behaviour: plain link; `/best-card` stays reachable through the hero search («أصرف 6,000 بالشهر، أي بطاقة؟» already routes there) and the three decision tiles.
- Why: a question about money the visitor is already losing beats an invitation to browse. `/current-card` ends with a computed gap versus the best card for the same spend, which is a second page and a reason to continue.
- Expected effect: more second-page visits from the hero; longer sessions (the tool page is interactive). Judgement.
- Verify: screenshot `/` at 390 and 1440; link visible in the fold; click lands on `/current-card`; watch `current_card_check_started` and `current_card_result_shown` in Umami.

#### H2. Label the value pill on every `/cards` tile [brief 2]
- Effort: S.
- Placement: `/cards` → group tiles → `src/components/rp/card-groups.tsx` (the `1,935 ر.س/سنة` pill) and the same tile wherever `card-groups` is reused.
- Copy: a 13px/600 ink-500 label directly above the pill. Without a saved profile: `صافي قيمتها سنوياً · لإنفاق نموذجي`. With a saved profile (the engine's «قيمتها لك» exists): `صافي قيمتها لك سنوياً`. For points cards whose pill starts with ≈: label `≈ تقدير بقيمة النقاط المعلنة`. Miles cards keep «ميل لكل 2.5 ريال» with label `الأميال المعلنة` and no riyal figure (DESIGN §0).
- Behaviour: text only. If a card has no computable value the pill already reads «غير معلن»; the label then reads `صافي قيمتها سنوياً` without a qualifier.
- Why: the one number we want remembered must say what it is on the element itself, not in a group caption that scrolls away on phones.
- Expected effect: fewer bounces from `/cards` tiles into detail pages "to find out what the number means", more tile → detail clicks for the right reason. Judgement.
- Verify: screenshot `/cards` at 390; label visible on each tile; `npm run test:lib` unaffected.

#### H3. Explain and demote the «نجوم ريال+» chip on detail pages [brief 3]
- Effort: S–M.
- Placement: `PointsChip` in `src/components/rp/points.tsx`, used in `pages/cards/slug.tsx` (VerdictBox and ProductRow), `pages/loans/slug.tsx` (VerdictBox), `pages/insurance/index.tsx` and `pages/insurance/slug.tsx` (answer/cost boxes), `pages/investments/slug.tsx`.
- Copy: the visible chip text becomes `+3,000 نقطة نجوم ريال+` (loans/insurance: `≈ 6,000 نقطة نجوم ريال+`) and gains a visible 13px note under it on detail pages: `تُضاف لحسابك إذا قدّمت من هنا · كيف تكسبها؟` (the whole chip already links to `/points`). Keep the existing `aria-label`.
- Behaviour: on detail pages the chip moves **below** the primary action and the product's own facts (after «قدّم الآن» / «اطلب التمويل» / «اطلب عرض السعر»), never above the instalment, premium or value figure. On list rows it stays where it is but with the new text.
- Why: the loyalty programme is a good return hook, but today it reads as the bank's welcome bonus and outranks the decision number (loans detail: lime pill above the instalment).
- Expected effect: fewer visitors mistaking the chip for a bank bonus; the points programme gets a clear name, which supports sign-up (`/points`). Judgement.
- Verify: screenshot `/loans/riyad-auto` and `/cards/alrajhi-signature-cashback-plus` at 390: instalment/value is the loudest figure; chip text includes «نجوم ريال+».

#### H4. «قرارك الجاي» next-decision band on every detail page and tool result [brief 4]
- Effort: M.
- Placement: replace the generic `ExploreTiles title="تبحث عن شيء آخر؟"` with a `NextStep`-style band titled `قرارك الجاي` (component `NextStep` or `ExploreTiles` in `src/components/rp/template.tsx`), placed right after «هل تناسبك؟» / the result and before «منهجيتنا». Two or three tiles, each with a label and one real sub-line (from the record on screen, never invented). Rules per page:
  - `/cards/:slug`: tile 1 `عروض على هذه البطاقة` → `#offers` on the same page when offers exist, else `/offers` (sub-line: the count of matching offers, e.g. `عرضان الآن`, from the already-fetched list). Tile 2: if the card's category or group is travel or it has lounge access: `تأمين سفر لرحلتك الجاية` → `/insurance?type=travel`; otherwise `وين أدفع اليوم؟` → `/where-to-pay`. Tile 3: `تمويل سيارة؟ شوف القسط` → `/loans?type=auto`.
  - `/offers/:id`: tile 1 `البطاقات اللي تستاهل هذا العرض` → the offer's eligible cards list when `eligibleCards` is non-empty (`/cards?ids=…` or the existing compare pre-fill), otherwise `/cards?category=<offer category mapped>` and sub-line `حسب الفئة المذكورة في العرض`; tile 2 `خصم الشركة + كاش باك البطاقة` → `/learn/combine-offer-and-cashback` (the existing article «كيف تجمع بين عرض الشركة وكاش باك البطاقة؟»); tile 3 `عروض <company.nameAr> الثانية` → `/companies/<slug>`.
  - `/insurance/:slug` vehicle plans: `تمويل السيارة بنفس الراتب` → `/loans?type=auto`; travel plans: `أي بطاقة تأخذها معك؟` → `/travel`; medical/home: `بطاقة بدون رسوم لمصاريفك` → `/cards?category=no-fee` (use the real group key).
  - `/loans/:slug` auto: `تأمين السيارة الجديدة` → `/insurance?type=vehicle`; home: `تأمين البيت` → `/insurance?type=home`; personal: `كم ترجّع لك بطاقتك؟` → `/best-card`.
  - `/travel` (after the boarding pass): `تأمين سفر للرحلة نفسها` → `/insurance?type=travel` (sub-line: the trip days/region are not shared between tools, so no number).
  - `/best-card` and `/wallet` results: `صمّم محفظتك بنفس الأرقام` ↔ `أفضل بطاقة واحدة` (cross-link; the spending profile is shared via the saved profile, so the numbers match).
- Behaviour: tiles are links; fire `trackEvent("next_step_clicked", { from: <route>, to: <href> })` (one new event, see §6).
- Why: the audit found no path between verticals; each pair above is the decision a Saudi household actually makes next (car loan → car insurance, travel card → travel insurance, offer → qualifying card).
- Expected effect: pages per session up; cross-vertical visits (insurance, loans) up from near zero for card-first visitors. Judgement.
- Verify: screenshot the five detail routes at 390; band appears after the result with real sub-lines; click-through works; `next_step_clicked` appears in Umami.

#### H5. Put «السوق اليوم» on the home page and make it the return hook [brief 5]
- Effort: S (component `MarketSnapshot` exists and is used on `/banks`; DESIGN.md §5 already places it on `/`).
- Placement: `/` → directly after the offers marquee section, before the calm photo band. `<MarketSnapshot variant="home" />`.
- Copy: section kicker `اليوم` and title `السوق اليوم` (existing). Add one 14px line under the tiles: `تتغيّر الأرقام مع كل تحديث للبنوك · آخر تحديث: {updatedAt}` (date already in the snapshot payload). Do **not** link to `/market-index` until an edition exists (today it reads «لم يُنشر أول إصدار بعد»).
- Behaviour: as on `/banks`. Tiles link to the winning product.
- Why: it is the only "news" on the site (top cashback 10%, lowest fee 0 ر.س, lowest FX 0%, each with sample size) and the `/market-index` empty state already tells readers to find it on the home page, where it is not.
- Expected effect: a reason to revisit the home page; deeper home sessions (three product links per tab). Judgement.
- Verify: screenshot `/` at 390 and 1440; snapshot visible with three tabs; no second green panel in the same viewport.

#### H6. Signed-out «حسابي» and «المفضلة»: a one-screen pitch instead of a redirect [brief 6]
- Effort: S.
- Placement: `src/pages/account/guard.tsx` (`AccountGuard`) and the favourites page: when Clerk has loaded and the visitor is signed out, render a pitch inside the band page instead of redirecting.
- Copy (in `PageBand` dek + a mint `NoticeBox`): title stays «حسابي». Dek: `حساب مجاني يحفظ لك بطاقاتك ومقارناتك، ويرسل لك عروضها كل خميس.` Three bullets with real features only: `بطاقاتي: نرتّب العروض على بطاقاتك أول` · `المفضلة: احفظ العروض والبطاقات وارجع لها` · `رسالة الخميس: الجديد على بطاقاتك، والعروض اللي تنتهي خلال 7 أيام` (this is what `weekly-email.tsx` sends). Buttons: primary `أنشئ حسابك` → `/sign-up?redirect_url=/account`, secondary `تسجيل الدخول` → `/sign-in?redirect_url=/account`. Footnote: `بدون حساب تقدر تستخدم كل المقارنات والحاسبات.`
- Behaviour: no auto-redirect; the sign-in buttons carry the redirect. Signed-in behaviour unchanged.
- Why: one of five bottom-nav slots currently sends every first-timer to a sign-in wall with no reason given.
- Expected effect: fewer dead-end exits from the bottom nav; higher sign-up intent from people who tap «حسابي» out of curiosity. Judgement.
- Verify: screenshot `/account` and `/favorites` at 390 signed out; no skeleton; both buttons visible in the fold.

#### H7. Make the home tiles say something real [brief 7]
- Effort: S.
- Placement: `/` → «قرارك الجاي في:» tiles (`.dh-dec` in `decision-home.tsx`) and the offers marquee tiles (`OfferTile` in the same file).
- Copy for the decision tiles (one 14px ink-500 line under each label, values from the API, never typed): البطاقات → `{cardsCount} بطاقة من {banksCount} بنك` (the `/cards` band already shows «116 بطاقة من 12 بنك», same source); التأمين → `سيارتك، صحتك، سفرك، بيتك — الأنسب لإجاباتك`; التمويل → `القسط والكلفة الإجمالية فوراً`.
- Copy for the marquee tiles: company name on the tile (`{company.nameAr}`) above the discount and the offer's short object (`{titleAr}` clamped to one line), e.g. `فوكس سينما · قاعات Gold`. Keep «ينتهي غداً» tags. Tiles whose company has no saved logo show the name instead of an empty dark tile (no invented marks; DESIGN §0).
- Why: a tile that says only «30% خصم» cannot be chosen; a tile that says «فوكس سينما · 30% · ينتهي غداً» can.
- Expected effect: more marquee → offer clicks; more tile → hub clicks. Judgement.
- Verify: screenshot `/` at 390; every marquee tile names its merchant; counts match `/cards` band.

#### H8. Compare bar copy that pushes to the second card and the comparison [brief 8]
- Effort: S.
- Placement: `src/components/rp/compare-bar.tsx` (`SelectedCardsTray`, `data-testid="card-compare-tray"`), plus `FinanceCompareTray` in `finance-ui.tsx` for insurance/loans with the same pattern.
- Copy: 1 selected: strong `بطاقة واحدة في المقارنة`, sub `أضف ثانية وشوف الفرق بالريال.` 2–4 selected: strong `{n} بطاقات جاهزة`, sub `شوف الفرق في الرسوم والمكافآت وصافي القيمة.`, primary button `قارن الآن` → `/cards/compare`. Keep «مسح الكل». Finance trays: `خطة واحدة في المقارنة · أضف ثانية` / `{n} خطط جاهزة · قارن الآن`; loans `منتج واحد` / `{n} منتجات جاهزة`.
- Behaviour: unchanged; copy only.
- Why: the tray is the one sticky element on `/cards`; its current sub-line («اختر بطاقة أخرى لتبدأ المقارنة») describes a state, not a benefit.
- Expected effect: higher 1 → 2 card progression and compare-page visits (`compare_item_changed` added count, `/cards/compare` views). Judgement.
- Verify: add a card on `/cards` at 390; tray shows the new copy; add a second; «قارن الآن» visible.

### MEDIUM impact

#### M1. Shareable and saved comparisons
- Effort: M. Placement: `/cards/compare` (and the three finance compares) + `use-compare.tsx`: mirror the compare set into the query string (`/cards/compare?ids=62,70,88`) exactly like `/wallet` already does with `wallet-link.ts`; add «انسخ رابط المقارنة» (`btn-outline btn-sm`, label flips to «تم نسخ الرابط» for 2.5 s, same as the wallet). Signed-in: «احفظ المقارنة في حسابي» if the account API can store it; otherwise skip the save button rather than fake it.
- Copy: `انسخ رابط المقارنة` / `تم نسخ الرابط` / `شاركها مع اللي يبي يقرر معك`.
- Effect: shared links are the cheapest acquisition channel for a comparison site and a direct reason to come back. Judgement. Verify: open the copied link in a new session; the same cards load; event `compare_link_copied`.

#### M2. Weekly email teaser outside the account
- Effort: M. Placement: `/offers` after the list (before «منهجيتنا»), and on `/offers/:id` under the coupon's «استفد من العرض»; `/cards/:slug` under «الرسوم والعروض». Use `WeeklyEmailOptIn` for signed-in visitors; for signed-out show a `NoticeBox` with copy `نرسل لك الجديد على بطاقاتك كل خميس، والعروض اللي تنتهي خلال 7 أيام. رسالة واحدة، تلغيها بضغطة.` and a link `فعّلها من حسابك` → `/sign-in?redirect_url=/account/alerts`.
- Effect: the only scheduled return mechanism gets seen by the people who care about offers. Judgement. Verify: screenshots; signed-in toggle works (`weekly-email-optin` testid).

#### M3. «ينتهي قريباً» strip on `/offers` and the home marquee
- Effort: S. Placement: `/offers` above the list when `isEndingSoon` (≤ 7 days) returns at least one offer: a one-row horizontal strip titled `تنتهي خلال أسبوع` with those offers (existing `OfferLine` compact). Home marquee: ending-soon tiles first (already partly true via `endingSoon` in `/api/home`).
- Copy: strip title `تنتهي خلال أسبوع`; tag copy stays «ينتهي غداً / باقي N أيام» from `offerUrgency`.
- Effect: urgency with real dates, which is the honest version of scarcity. Judgement. Verify: screenshot `/offers` 390; strip appears only when such offers exist.

#### M4. Sticky answer tray on `/best-card` and `/wallet` (phones)
- Effort: M. Placement: reuse the insurance/loans phone tray pattern (`EstimatePanel` + sticky «شوف النتيجة» in `finance-ui.tsx`) on the two card tools: once a result exists, a fixed bottom tray above the bottom nav with `أفضل بطاقة لإنفاقك · {card.nameAr} · {net} ر.س/سنة` and button `شوف الإيصال`. Must not sit inside a transformed ancestor (DESIGN §0).
- Effect: the result is visible while sliding, which is what keeps people playing with the sliders. Judgement. Verify: 390 screenshot mid-form; tray visible; no overlap with the compare tray.

#### M5. Card detail: one card, not two
- Effort: S. Placement: `pages/cards/slug.tsx` «المراجعة التفصيلية» section: drop the second `ProductRow` head (art, name, second «قدّم الآن», second points chip) and keep only its folds («تفاصيل المكافآت», «تفاصيل البطاقة», «رأي ريال+») under the heading `كل التفاصيل والشروط`.
- Effect: page shortens by roughly one screen on phones; the single «قدّم الآن» in the summary becomes unambiguous. Judgement. Verify: phone height drops below ~8,000px; one apply button in the summary, the sticky TOC still works.

#### M6. `/calculators`: decision tools first
- Effort: S. Placement: open the «تبحث عن بطاقة أو محفظة؟» expander by default and move it above the generic calculator chips; rename it `ابدأ بقرار` with the five tool tiles (أفضل بطاقة لك، صمّم محفظتك، هل بطاقتك تخسّرك؟، وين أدفع اليوم؟، قيمة البطاقة السنوية). Generic calculators follow under `حاسبات سريعة`.
- Effect: the page becomes a tools hub rather than a maths page. Judgement.

#### M7. `/banks`: collapse card lists
- Effort: M. Placement: `pages/banks.tsx` directory: show three cards per bank and «كل بطاقات {bank} ({n}) ←» to `/cards?bank=<slug>`.
- Effect: 47,667px → a few thousand on phones; the «السوق اليوم» block at the top gets read. Judgement.

#### M8. Learn articles end with the tool that applies them
- Effort: S. Placement: `pages/learn-article.tsx` after the reading column, `NextStep` band: title `جرّبها على أرقامك`, text from a small map article → tool (travel guide → `/travel` «اعرف بطاقة سفرك»; cashback guide → `/best-card` «احسب صافي الكاش باك لإنفاقك»; annual fee → `/current-card` «هل رسوم بطاقتك تستاهل؟»; points vs cashback → `/calculators#points`; car insurance → `/insurance?type=vehicle`; combine offer + cashback → `/offers`; real return → `/investments`). Articles without a mapping get the generic «كل الأدوات».
- Effect: article readers become tool users (the longest sessions on the site). Judgement.

#### M9. Hub section openers as questions (copy only)
- Effort: S. Placement: `/cards` «كل البطاقات» heading → `وش بطاقتك الجاية؟` (kicker `كل البطاقات`); `/investments` keeps «وين أحط فلوسي؟»; `/banks` «دليل البنوك السعودية» dek → `أي بنك يناسب طريقتك؟ شوف بطاقاته ورقم تحديثها.`; `/learn` «تعلم قبل ما تختار» stays; `/compare` «قارن قبل ما تقرر» stays. Home article kicker «اقرأ قبل ما تقرر» stays.
- Effect: consistency with the dialect that already works on offers/insurance/loans. Judgement.

### LOW impact (do when touching the file)

- L1. `/learn` hub: do not repeat the featured guide as the first tile of its topic (`pages/learn.tsx`).
- L2. Empty compare pages (`/cards/compare` etc. with nothing selected): show the three «مقارنات شائعة» from `/compare` (`popularPairs`, sorted by `popularityScore`) under the empty state, so the page is never a dead end.
- L3. `/compare` on phones: «مقارنات شائعة» above the two empty «0 من 4» boxes.
- L4. `/offers/:id` «أي بطاقة أدفع فيها في فوكس سينما؟» link: when the visitor has no saved cards, label it `أي بطاقة أدفع فيها هنا؟ (أضف بطاقاتك أولاً)` so the empty tool is not a surprise.
- L5. `/search` popular searches: add `هل بطاقتي تخسّرني؟` → `/current-card` and `عروض تنتهي هذا الأسبوع` → `/offers?sort=expiring` (use the real sort key) to the six chips.
- L6. Footer brand line «معلومات مالية أوضح، تساعدك تختار على فهم.» → `أرقام منشورة، ترتيب ما يتغيّر بفلوس، وقرار أوضح.` (judgement; keep if the owner prefers the current line).
- L7. `/market-index` empty state: button label «الصفحة الرئيسية» → `شوف السوق اليوم` and link to `/#market` once H5 is live.

### Flagged, not for design (owner / data)
- Offers freshness: `/offers` and `/offers/:id` show «آخر تحديث 13 سبتمبر 2026» under a heading that says «هذا الأسبوع». Either the offers data is refreshed (data/business) or the heading should not promise a week.
- `/contact` «يُضاف قبل الإطلاق», `/privacy` and `/terms` «مسودة قيد المراجعة القانونية», `/points` «عرض تجريبي لتجربة السوق»: honest, but each is a reason to leave. Owner decision.
- `/market-index`: publishing the first edition is the single best return-visit lever on the site; copy is ready in the page, the data is in «السوق اليوم».

## 3. Hooks and copy sheet (consolidated)

| Surface | Current | Proposed |
|---|---|---|
| Home hero link 2 | أي بطاقة تناسبني؟ | بطاقتك الحالية تخسّرك؟ اعرف بالأرقام |
| Home decision tiles | البطاقات / التأمين / التمويل | + real sub-lines (H7) |
| Home marquee tile | 30% خصم | فوكس سينما · 30% · قاعات Gold · ينتهي غداً |
| Home after marquee | (nothing) | السوق اليوم (H5) |
| /cards tile pill | 1,935 ر.س/سنة | label: صافي قيمتها سنوياً · لإنفاق نموذجي |
| /cards heading | كل البطاقات | وش بطاقتك الجاية؟ |
| Points chip | +3,000 نقطة | +3,000 نقطة نجوم ريال+ · تُضاف لحسابك إذا قدّمت من هنا |
| Detail page end | تبحث عن شيء آخر؟ | قرارك الجاي (contextual tiles, H4) |
| Compare tray (1) | اختر بطاقة أخرى لتبدأ المقارنة | أضف ثانية وشوف الفرق بالريال. |
| Compare tray (2+) | البطاقات جاهزة للمقارنة | {n} بطاقات جاهزة · قارن الآن |
| Signed-out /account | (redirect) | حساب مجاني يحفظ لك بطاقاتك ومقارناتك، ويرسل لك عروضها كل خميس. |
| /offers ending soon | (tags only) | strip: تنتهي خلال أسبوع |
| Article end | أدلة ذات صلة | جرّبها على أرقامك → tool |
| Compare page | (none) | انسخ رابط المقارنة / تم نسخ الرابط |

## 4. Sticky elements

- **Compare tray** (`compare-bar.tsx`, `FinanceCompareTray`): copy per H8. Keep it the only fixed element besides the bottom nav on list pages.
- **Answer tray on phones**: already on `/insurance` and `/loans` («الأنسب لإجاباتك · ولاء للتأمين 1,666 ر.س · شوف النتيجة»). Extend to `/best-card` and `/wallet` (M4). Never stack two trays: the compare tray hides while the answer tray is open, or the answer tray sits above it.
- **Bottom nav** (`MobileBottomNav` in `shell.tsx`): keep the five items (DESIGN §4.1) but make the fifth useful when signed out (H6). If the owner later agrees to change an item, the candidate is «الأدوات» → `/calculators` replacing «الاستثمار» for signed-out visitors (judgement; not briefed today).
- **«في هذه الصفحة» rail**: fine on desktop; on phones it pushes the summary below the fold on detail pages. Suggest collapsed by default with the first section label visible (`ReviewToc`); low priority.

## 5. Next-decision paths (the map behind H4)

```
card detail ──► offers on this card (#offers) ──► offer detail ──► cards that qualify
     │                                                      └──► combine offer + cashback (learn)
     ├── travel card ──► /travel ──► travel insurance (/insurance?type=travel)
     └── any card ──► where to pay today (/where-to-pay)
auto loan ──► vehicle insurance ──► (back) auto loan compare
home loan ──► home insurance
personal loan ──► best card for your spend
best-card result ◄──► wallet planner (same saved profile)
article ──► the tool that applies it (M8)
```

Every arrow is a real link to a route that exists today; no new data is required except reading fields already on the record (category, tier, lounge, eligible cards, company slug).

## 6. Reasons to come back

| Mechanism | Status today | Change |
|---|---|---|
| Thursday email (`weekly-email.tsx`, `/me/email-digest`) | Only in `/account/settings`, `/account/alerts`, and an invite after saving a card | Teasers on `/offers`, `/offers/:id`, `/cards/:slug` (M2); pitch on signed-out `/account` (H6) |
| «السوق اليوم» (`MarketSnapshot`) | `/banks`, `/companies` | Home (H5), dated line |
| Monthly index (`/market-index`) | No edition | Owner publishes edition 1; then link from H5 |
| Saved spending profile | localStorage / account | Say it persists: under «احفظه كإنفاقي» add `ويظهر لك «قيمتها لك» على كل بطاقة من الآن.` (S) |
| Saved comparisons / shareable compare | Not available | M1 |
| Favourites (♥ on offers, cards) | Needs account; empty state blank | H6 pitch; ♥ tooltip `احفظه وارجع له من المفضلة` (S) |
| Offer expiry | Tags | Ending-soon strip (M3) + Thursday email teaser |
| Points programme | `/points` only | Chip explains itself (H3) |

## 7. Measurement

**Blocking dependency (found by business, confirmed in `artifacts/qaren/index.html`): no analytics script is loaded, so every `trackEvent` call is a no-op today.** Business brief B1 (Umami loader gated on `VITE_UMAMI_SRC` / `VITE_UMAMI_WEBSITE_ID`) must ship and the owner must set the two env vars before any number below exists. Baseline week starts the day B1 is live.

Existing events in `src/lib/analytics.ts` (Umami `track`) to watch, by brief:

| Brief | Events / metrics |
|---|---|
| H1 hero | `current_card_check_started`, `current_card_result_shown`, `current_card_next_action` (pages/current-card.tsx); Umami page views `/current-card` referred from `/` |
| H2 value label | `/cards` → `/cards/:slug` click-through (Umami path flow); `bank_outbound_click` with `source` (lib/apply-link.ts) |
| H3 points chip | `/points` views referred from detail pages; sign-ups (Clerk) |
| H4 next decision | new `next_step_clicked { from, to }` (add in the band component); pages per visit; `/insurance` and `/loans` views referred from `/cards/*` and `/offers/*` |
| H5 market snapshot | clicks on snapshot tiles (add `market_tile_clicked { group, key }`); home return visitors (Umami "returning visitors") |
| H6 account pitch | Clerk sign-up starts from `/account`; bounce rate on `/account` |
| H7 tiles | marquee → `/offers/:id` views; tile → hub views |
| H8 compare tray | `compare_item_changed { entity, action }` (hooks/use-compare.tsx): ratio of second "added" to first; `/cards/compare` views |
| M1 share | new `compare_link_copied`; visits landing on `/cards/compare?ids=` |
| M2/M3 email | invite accept (`button-invite-accept`, add `weekly_email_opt_in { source }`); `/account/alerts` views |
| M4 tray | `calculator_submitted`, `calculator_completed { calculator }` (pages/best-card.tsx, wallet) |

Session-level numbers to report weekly from Umami: average visit duration, pages per visit, returning-visitor share, and outbound clicks (`bank_outbound_click`, `product_outbound_click`, `outbound_partner_click`) per 100 sessions. Baseline this week before the briefs ship; compare after one full week (the Thursday email makes weekly the right cadence).

## 8. Coordination with business (one shared list)

Agreed 2026-11-04 (recorded in `business/value-plan.md` §9): marketing owns the homepage hero and section openers, the detail-page next-decision copy, compare-tray and bottom-nav copy, «ينتهي قريباً» hooks and the return hooks (market snapshot, weekly email). Business owns the CTA label, destination and tracking in every product box, the sponsored offer slot (B4), disclosure copy and the digest sponsor line. Business briefs B1–B5 go to design under their own numbers; marketing briefs go as «marketing 1–8». The only shared surface is the phone sticky apply bar on card pages (B5): one bar, business primary «قدّم الآن»; marketing's «قرارك الجاي» band (brief 4) is in-flow, not sticky, so there is no conflict. Business asked that «البطاقات» and «العروض» stay in the first row of the home decision tiles; brief 7 keeps the tile order unchanged.

## 9. Status of today's briefs

Sent to design on 2026-11-04 (numbered marketing 1–8 = H1–H8). Status is updated below as design replies and after verification by screenshot on localhost:5100.

Design replied 2026-11-04: 1, 4, 5, 7, 8 done; 2, 3, 6 changed; build up, typecheck clean, 74 lib tests pass. Marketing verified on http://localhost:5100 at 390px (and 1440px for the home page) with headless Chromium; verification shots in `/Users/nasser/.claude/jobs/4466def3/tmp/shots/marketing/verify/`.

| # | Item | Status | Verification / note |
|---|---|---|---|
| 1 | Hero link → /current-card | **live** | `/` 390 + 1440: «بطاقتك الحالية تخسّرك؟ اعرف بالأرقام» in the fold, `link-hero-current-card` present, «شوف البطاقات» kept. |
| 2 | Value label on /cards tiles | **live (changed)** | Labels «صافي قيمتها سنوياً · لإنفاق نموذجي», «≈ تقدير بقيمة النقاط المعلنة», «الأميال المعلنة» seen on the tiles (`card-mini.tsx`). Design dropped the «لك» variant because the tile figure is the catalogue's fixed-profile value and never changes with a saved profile; the label must not claim it does. Correct call. |
| 3 | Points chip wording + demotion | **live** | «+3,000 نقطة نجوم ريال+» (≈ variant for loans/insurance) + note «تُضاف لحسابك إذا قدّمت من هنا · كيف تكسبها؟». Verified at 390 under the CTA and the compare/details tools, below the facts and money line, on `/cards/alrajhi-signature-cashback-plus`, `/loans/riyad-auto`, `/insurance` (answer box) and `/investments/derayah`; gone from the identity lines (second design pass, same day). |
| 4 | «قرارك الجاي» next-decision band | **live** | Seen on `/cards/alrajhi-signature-cashback-plus` («عروض على هذه البطاقة · عرضان الآن», «تأمين سفر لرحلتك الجاية»), `/offers/35` (three tiles), `/insurance/gig-travel`, `/loans/riyad-auto`, `/travel`, `/best-card`. Old «تبحث عن شيء آخر؟» gone. Real route keys used (`/insurance?type=motor_comprehensive`, `/cards?group=no_fee`). `next_step_clicked` fires (no-op until analytics loader B1 ships). |
| 5 | «السوق اليوم» on home | **live** | After the marquee, three tabs, date line «تتغيّر الأرقام مع كل تحديث للبنوك · آخر تحديث: …», no index link; light panel so the calm band stays the only dark panel in view. |
| 6 | Signed-out account pitch | **live in code, not renderable here** | Implemented in `account-gate.tsx` (not `guard.tsx`, which is the admin guard) with the dek, three bullets, both buttons with redirect and the footnote, `account-pitch` testid. Headless check still shows the loading skeleton because Clerk's script (`clerk.localhost`) is refused in this environment, so `isLoaded` never turns true; needs a check in a real browser with the Clerk key. |
| 7 | Home tiles: real sub-lines + merchant names | **live** | «116 بطاقة من 12 بنك» (from `/api/home`), the two fixed lines, marquee tiles now «فوكس سينما · 30% · خصم 30% على قاعا…» with «ينتهي غداً». |
| 8 | Compare tray copy | **live** | Added one card from the bottom sheet on `/cards`: tray reads «بطاقة واحدة في المقارنة / أضف ثانية وشوف الفرق بالريال. / مسح الكل / قارن الآن». Finance trays changed per design. |

Open follow-ups for design (not yet briefed as numbered items): M1–M9 and L1–L7 above when the box system settles. Brief 6 still needs one check in a real browser with the Clerk key set.
