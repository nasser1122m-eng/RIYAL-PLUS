# Riyal+ first-time visitor audit — 2026-11-04

Method: every public route in `tools/TEAM.md` was loaded in headless Chromium at 390px (phone, 844px tall viewport) and 1440px (desktop), above-the-fold and full-page, locale ar-SA, signed out, no saved spending profile, no saved bank. Screenshots: `/Users/nasser/.claude/jobs/4466def3/tmp/shots/marketing/<name>-{390|1440}-{fold|full}.png` (temporary job folder). Visible text was dumped per route with `document.body.innerText`. Detail slugs used: `/cards/alrajhi-signature-cashback-plus`, `/offers/35` (VOX Cinemas), `/insurance/gig-travel`, `/loans/riyad-auto`, `/investments/derayah`, `/learn/travel-card-guide`.

Everything below is my judgement as a reviewer unless a source is cited. "Phone height" is the full-page scroll height at 390px: a rough proxy for how far a thumb has to travel.

Legend for each page: **Hook** (what the first 5 seconds say) · **Promise** (is it clear what I get here?) · **Friction** · **Dead end** (where the page leaves me with nowhere compelling to go) · **Trust** · **Leave** (reasons to bounce) · **Return** (reasons to come back).

## Cross-cutting findings (ranked)

1. **The strongest hook on the site is hidden.** «هل بطاقتك الحالية تخسّرك؟» (`/current-card`) is a loss-framed question every card holder wants answered, but it only lives under `/calculators` and the «الأدوات» mega-menu. The home hero sends people to «شوف البطاقات» (a catalogue) and «أي بطاقة تناسبني؟» (a form). Neither promises an immediate personal number.
2. **The computed number is unlabelled where it matters most.** On `/cards` every tile shows a pill like «1,935 ر.س/سنة» with no label on the tile. Only the group caption («مرتبة بصافي القيمة لإنفاق نموذجي») explains it, and on phones that caption scrolls away. A first-timer cannot tell if this is a fee, a reward or a value, and it is the one number we want them to remember.
3. **«نجوم ريال+» points chips outrank the decision figures.** On `/loans/:slug` the lime «≈ 6,000 نقطة» pill is the loudest element above the instalment; on `/cards/:slug`, «+3,000 نقطة» sits next to «قدّم الآن» and reads like a card welcome bonus. The chip never says what the points are on the surface (only in `aria-label`/`title`). The concept is good as a return hook but it is placed as if it were the product's own reward.
4. **Detail pages end in generic tiles, not the next decision.** Card detail ends with «تبحث عن شيء آخر؟ → بطاقات الكاش باك / بطاقات السفر / احسب…», methodology and FAQ. The paired offers are present (good) but mid-page under «الرسوم والعروض». There is no path card → offer → insurance → financing anywhere; insurance and loans are reachable only via the header, the home tiles and the footer.
5. **The return-visit features are empty or buried.** `/market-index` shows «لم يُنشر أول إصدار بعد»; the weekly Thursday email («أرسل لي عروض بطاقاتي كل أسبوع بالبريد», `components/rp/weekly-email.tsx`) exists only inside account settings/alerts; «السوق اليوم» (`MarketSnapshot`) is on `/banks` and `/companies` but not on the homepage even though DESIGN.md §5 places it there; saved comparisons do not exist (compare state is session-local in `use-compare`).
6. **Offers freshness reads stale.** `/offers` band says «10 عروض من 10 تجار · آخر تحديث 13 سبتمبر 2026» (7 weeks old on 2026-11-04) and the offer detail repeats «آخر تحديث: 13 سبتمبر 2026». The copy promises «هذا الأسبوع» while the date says September. Data problem, not copy, but it undermines the «هالأسبوع» kicker on the home page.
7. **Signed-out «حسابي» and «المفضلة» are blank.** Bottom-nav «حسابي» and header ♥ lead to a skeleton, then (once Clerk loads) a redirect to `/sign-in`, with no sentence on why an account is worth it. One of the five bottom-nav slots is spent on a sign-in wall for every first-timer.
8. **Phone pages are very long.** `/banks` is 47,667px tall at 390px (every bank with every card expanded); `/travel` 16,570px; `/best-card` 14,773px; `/loans` 12,379px; `/investments` 12,025px; `/insurance` 9,450px; card detail 9,059px. Long is fine when it is a result; `/banks` is a directory and should not be.
9. **Duplicated blocks.** Card detail renders the card twice (VerdictBox «الخلاصة» then a full `ProductRow` under «المراجعة التفصيلية» with the same facts and another «قدّم الآن»). Learn hub shows the featured guide and then the same guide again as the first tile of «البطاقات».
10. **Pre-launch placeholders visible.** `/contact` shows «البريد الإلكتروني: يُضاف قبل الإطلاق»; `/privacy` and `/terms` open with «مسودة قيد المراجعة القانونية»; `/points` rewards are labelled «عرض تجريبي لتجربة السوق». Honest, but each one is a reason to leave. Flagged for the lead; not a marketing fix.

## Per-page notes

### `/` Home (phone height 3,850 · desktop 3,146)
- Hook: photo of a Saudi man on a sofa with his phone, «قبل ما توقّع، اسأل ريال+.», a real search field with placeholder «أصرف 6,000 بالشهر، أي بطاقة؟», two text links «شوف البطاقات» and «أي بطاقة تناسبني؟». Strong, local, in Saudi dialect. Best fold on the site.
- Promise: «نقارن لك بالأرقام المنشورة، ونقول لك ليش» — clear. But nothing in the fold shows what an answer looks like (no example answer, no receipt).
- Friction: the three decision tiles («قرارك الجاي في: البطاقات / التأمين / التمويل») carry only a label; no reason to pick one. The offers marquee tiles show only «30% خصم» and a logo, not the merchant name or what the offer is for (companies without a logo show a blank dark tile).
- Dead end: after the three articles the page ends in the disclaimer and footer. No «السوق اليوم», no tools row, no «هل بطاقتك تخسّرك؟».
- Trust: «كل رقم عندنا له مصدر وتاريخ، والترتيب ما يتغير بفلوس» band and the institutions marquee with the honest «لا تعني شراكة» line. Good.
- Leave: the marquee auto-scrolls, which on phones reads as an ad strip; nothing names a bank card by name in the fold.
- Return: none visible. The weekly email, the market index and «السوق اليوم» are all absent.

### `/cards` (phone 6,095 · desktop 5,480)
- Hook: dark band «البطاقات الائتمانية في السعودية» + dek «116 بطاقة من 12 بنك، كل رقم من مصدر البنك» + a second dark panel «صمّم محفظتك — 3 أسئلة…». Two green panels stacked (DESIGN.md §1.1 allows one per screen).
- Promise: clear. Groups (كاش باك / نقاط / أميال / بدون رسوم سنوية …) with 4 tiles each and «+12 بطاقة زيادة · شوف الكل» end-tiles is a good browse pattern.
- Friction: the key pill «1,935 ر.س/سنة» is unlabelled on the tile (see cross-cutting #2). Points cards show «≈ 676 ر.س/سنة» with the ≈ unexplained. Miles tiles show «ميل لكل 2.5 ريال» twice (pill and caption).
- Dead end: none — groups lead to filtered lists, tiles to details.
- Trust: «آخر تحديث: 3 نوفمبر 2026», «كيف نرتّب؟» disclosure. Good.
- Return: none.

### `/cards/:slug` (phone 9,059 · desktop 6,180)
- Hook: band = card name + bank + date; then on phones «في هذه الصفحة» accordion pushes the summary below the fold. The pick label «الأفضل إجمالاً — أعلى صافي قيمة لإنفاق نموذجي» is the first promise the visitor sees. Desktop fold is excellent: art, apply button, one-line summary, four facts.
- Promise: «احسب صافي قيمتها لك / قارنها مع بطاقة أخرى / قارن بطاقتك الحالية بهذه» — three good next actions in one line.
- Friction: the «+3,000 نقطة» chip (cross-cutting #3). The card appears twice (cross-cutting #9). «قيمتها لك → احسبها لإنفاقك» appears four times down the page.
- Dead end: ends with generic ExploreTiles, methodology, FAQ. No insurance/financing bridge, no «أرسل لي عروض هذه البطاقة».
- Trust: «تحقق من أحدث التفاصيل لدى الجهة المصدرة» repeated; «على موقع arb.sa» under the apply button. Good.
- Return: none.

### `/cards/compare`, `/insurance/compare`, `/loans/compare`, `/investments/compare` (phone ≈1,830 each)
- Empty state only (nothing selected): «اختر بطاقتين على الأقل للمقارنة» + one button. The insurance one says «وش تبي تأمّن؟» with the type links. Fine as empty states, but a first-timer who taps «قارن» from the compare hub lands here with nothing to compare and no «مقارنات شائعة» (which `/compare` already has).
- Return: compare state is session-local; no shareable/saved comparison.

### `/best-card` (phone 14,773 · desktop 7,900)
- Hook: «حاسبة أفضل بطاقة لك» + calculator illustration + «اذهب إلى النتيجة» jump link. The form is pre-filled (15,000 / 6,000) so a result already exists below. Good.
- Friction: on phones the user sees sliders first and the receipt only after scrolling ~1,800px; the sticky «اذهب إلى النتيجة» mitigates. «احفظه كإنفاقي» explains privacy inline — good.
- Dead end: the receipt leads to card detail; after the ranked list, methodology. No «صمّم محفظتك بنفس الأرقام» bridge, no email/save of the result.
- Return: a saved spending profile (localStorage) makes «قيمتها لك» appear site-wide — the strongest implicit return mechanism, but nothing tells the user it will persist beyond «يُحفظ على جهازك».

### `/current-card` (phone 2,596)
- Hook: «هل بطاقتك الحالية تخسّرك؟» — the best question on the site. Two numbered steps, bank/card search with a fallback «لا أملك بطاقة — اعرض أفضل بطاقة لإنفاقي».
- Friction: nothing. Dead end: before a card is chosen the result box is a sentence. Return: none.

### `/banks` (phone 47,667 · desktop 24,900)
- Hook: «دليل البنوك السعودية» + «السوق اليوم» tabs with three stat tiles (10% top cashback, 0 ر.س lowest fee, 0% lowest FX) each with a sample size and average. This is the most "newsy" block on the site and it is on the bank directory, not the home.
- Friction: page length. Every bank lists all of its cards inline. Leave: nobody scrolls 47k px on a phone.

### `/offers` (phone 4,642 · desktop 3,400)
- Hook: «عروض بطاقتك هذا الأسبوع» + «ما ندفع لأحد يطلع فوق» + the dark «وش بطاقتك؟ … بدون تسجيل» bank picker. Very good: a personal question with a no-signup reassurance.
- Promise: clear, with «ينتهي غداً» amber tag on the first offer.
- Friction: «10 عروض من 10 تجار · آخر تحديث 13 سبتمبر 2026» (cross-cutting #6). Only 10 offers; category chips mostly lead to empty lists (phone shows 11 chips for 10 offers).
- Dead end: after the list, methodology, FAQ, one related guide. No «نبّهني قبل ما ينتهي» / weekly email.
- Return: ending-soon tags are the natural return hook but nothing captures the intent.

### `/offers/:id` (phone 4,076)
- Hook: band = full offer title, «خصم 30% في فوكس سينما»; the coupon stub with «30% خصم» and facts (تحتاج / الحد الأدنى / السقف / ينتهي 12 نوفمبر 2026). Clear.
- Friction: «أقصى توفير بالعرض: 100 ر.س» is good. «أي بطاقة تحتاج؟ … ما في بطاقات محددة بالاسم» is honest but leaves the visitor without a card to click; «أي بطاقة أدفع فيها في فوكس سينما؟» links to the where-to-pay tool, which needs the user to add cards first.
- Dead end: ExploreTiles «عروض ترفيه / عروض فوكس سينما / كل العروض». No bridge to the cards that qualify (Infinite / World Elite list) even though `/cards?tier=…` exists.

### `/insurance` (phone 9,450)
- Hook: segment strip (سيارتي شامل / ضد الغير / صحتي / سفرتي / بيتي) + «قارن تأمين شامل للمركبات» + the Saudi-dialect dek «الأنسب لك، مو بس الأرخص». Pre-filled answers and a sticky phone tray «الأنسب لإجاباتك · ولاء للتأمين 1,666 ر.س · شوف النتيجة». This is the best sticky element on the site.
- Promise: «ليش هذي؟» with three real reasons (cheapest by 102 ر.س over Medgulf, deductible comparison). Excellent.
- Friction: «≈ 1,670 نقطة / حتى 10,000 نقطة» chip again. Return: none.

### `/insurance/:slug` (phone 4,724)
- Hook: «الأقل تكلفة للمثال» label, example «96 ر.س للرحلة». Ends with «خطط تأمين سفر ثانية» list and a «احسب تكلفتك بإجاباتك أنت ←» link. Good next-step for its own vertical. No bridge back to a travel card (the natural pairing).

### `/loans` (phone 12,379) and `/loans/:slug` (phone 5,724)
- Hook: «قارن تمويل شخصي» + «حطّ المبلغ والمدة وراتبك، ونقول لك كم القسط وكم تدفع بالمجموع — ومين الأوفر وليش.» Clear and dialectal. Honest «النسب والأقساط هنا تقديرية».
- Friction: detail page leads with the lime points chip above the instalment. The «قارنه مع باقي تمويل سيارات براتبك ومدخلاتك ←» link is a good bridge back.
- Dead end: no bridge to vehicle insurance from auto financing (the obvious pair), nor to the card you would pay the instalment with.

### `/investments` (phone 12,025) and `/investments/:slug` (phone 8,466)
- Hook: type strip + «قارن منصات الاستثمار في السعودية» + AnswerCard «وين أحط فلوسي؟ → دراية المالية». Good.
- Friction: «آخر تحديث: 14 سبتمبر 2026» (stale-looking); fees shown as long sentences in a fact cell. Risk disclaimer present (required).
- Dead end: ends with ExploreTiles by type. Return: none.

### `/points` (phone 7,884) and `/points/market` (phone 9,587)
- Hook: «خزنة النقاط — اكسب نقاط نجوم ريال+ حين تفتح منتجاً مالياً عبر ريال+». The concept is explained here and nowhere else.
- Friction: every reward tile says «مثال … عرض تجريبي لتجربة السوق». Honest but kills the reward.
- Note: this is the page that gives the «+3,000 نقطة» chips meaning; the chips should carry a 3-word explanation themselves.

### `/market-index` (phone 1,695)
- Empty: «لم يُنشر أول إصدار بعد … حتى ذلك الحين تجد أرقام اليوم في «السوق اليوم»» with a button to the home page — where «السوق اليوم» is not shown. The only monthly return feature has no edition and sends the reader to a page without the thing it promises.

### `/travel` (phone 16,570)
- Hook: «أي بطاقة تأخذها معك في رحلتك؟» + trip form + boarding pass result. Pre-filled. Excellent concept; the fold on desktop shows the first result immediately.
- Friction: negative/low net value (60 ر.س) shown honestly. Length.
- Dead end: «قبل أن تسافر» articles. No bridge to travel insurance (`/insurance?type=travel`), which is the obvious next decision for the same trip.

### `/wallet` (phone 7,986)
- Hook: «صمّم محفظتك» + «بدل بطاقة واحدة لكل شيء…». Pre-filled, result below. «انسخ رابط هذه المحفظة» exists (shareable URL) — the only shareable artefact on the site. Good; not promoted anywhere else.

### `/where-to-pay` (phone 2,635)
- Hook: «وين أدفع اليوم؟» + 3 numbered steps. Needs the user to add cards first; empty for a first-timer. Merchant chips (فوكس سينما، نمشي، نون…) are concrete and good.

### `/compare` (phone 3,291)
- Hook: «قارن قبل ما تقرر»; two empty «0 من 4» boxes, then «مقارنات شائعة» (three real pairs, labelled «الأكثر مشاهدة حالياً» — check that this is computed, not hard-coded) and «أدوات ذات صلة». The popular comparisons should be first on phones; the empty boxes are a cold start.

### `/calculators` (phone 9,035)
- Hook: «الحاسبات» + chip row of five calculators + «تبحث عن بطاقة أو محفظة؟» expander. The five decision tools (أفضل بطاقة، صمّم محفظتك، هل بطاقتك تخسّرك؟، وين أدفع اليوم؟، قيمة البطاقة) are inside a collapsed expander; the generic calculators (cashback %, points, miles, return, compound) are open. Reverse priority for a first-timer.

### `/learn` (phone 4,642) and `/learn/:slug` (phone 6,668)
- Hook: «تعلم قبل ما تختار» + featured guide. The featured guide repeats as the first tile below.
- Article: «باختصار» key takeaways, TOC, reading column, real related card rows at the end («قيمتها لك → احسبها لإنفاقك»), related guides. Good anatomy. Missing: a NextStep band with the tool that applies the article (travel guide → `/travel`).

### `/search` (phone 2,023)
- Hook: search field + six popular searches («بطاقات كاش باك», «عروض المطاعم», «تأمين السيارات»…). Good empty state.

### `/favorites`, `/account` (phone 1,691)
- Signed out: band + grey skeleton (Clerk loading) then redirect to `/sign-in`. No copy on why to sign in. Bottom-nav «حسابي» leads here for every first-timer.

### `/how-we-compare` (phone 9,361)
- Plain-language principles, formulas in words, «ما لا نفعله», FAQ. Strong trust page; linked from every band via «كيف نرتّب؟». Nothing to change for engagement.

### `/about`, `/contact`, `/privacy`, `/terms`
- `/about`: clear positioning («لسنا بنكاً … لا يدفع أحد ليتقدم في ترتيبنا»). `/contact`: email «يُضاف قبل الإطلاق». `/privacy`, `/terms`: «مسودة قيد المراجعة القانونية». See cross-cutting #10.

## What already works and should be protected
- Saudi-dialect questions as section openers («وش بطاقتك؟», «وين أحط فلوسي؟», «كم تبي، وعلى كم شهر؟», «ليش هذي؟»).
- Pre-filled calculators so a result exists before any input.
- «كيف نرتّب؟» disclosure and «ما ندفع لأحد يطلع فوق» lines.
- The insurance/loans sticky result tray on phones.
- Paper objects (receipt, coupon, boarding pass) as the result.
- Shareable wallet URL.
