# Riyal+ value and revenue plan

**Date:** 2026-11-04 · **Author:** business teammate · **Scope:** what to add, remove or simplify on riyalplus so it earns money without adding operational headaches. English, with Arabic where the copy itself is the deliverable.

All figures carry a source URL and the date accessed (2026-11-04 unless stated). Where no public figure exists the number is marked **[assumption]** and the arithmetic is shown so the owner can change one input and recompute. Nothing here is legal advice; items marked **[legal]** go to a licensed adviser before launch.

---

## 0. One-page summary

**The site today.** 116 cards from 12 banks, 10 merchant offers, 8 investment platforms, 34 insurance plans and 24 financing products (all 58 insurance/financing rows are `isSample: true`), a points programme («نجوم ريال+») with 11 example rewards, a weekly email digest (opt-in, Resend), and account pages. Every «قدّم الآن» already resolves to the card's own apply page when `applyUrl` is set and to the bank homepage otherwise (`artifacts/qaren/src/lib/apply-link.ts`), and fires `bank_outbound_click`. Checked on 2026-11-04 (morning) against http://localhost:5100/api/cards: **36 of 116 cards had no `applyUrl`** (SNB 11, Aljazira 12, Albilad 10, Riyad 2, ANB 1). Data filled 35 of them the same day; re-checked at /api/cards: **1 card without `applyUrl` remains** (ANB Elite World Elite, no apply page exists at the bank).

**The one blocking defect.** No analytics script is loaded. `artifacts/qaren/index.html` has a single `<script type="module" src="/src/main.tsx">`, the API server injects nothing, and `src/lib/analytics.ts` calls `window.umami?.track`, which is undefined. Every tracked event on the site was a no-op. Design shipped the loader the same day (B1, in `src/main.tsx`); it activates only when the owner sets `VITE_UMAMI_SRC` and `VITE_UMAMI_WEBSITE_ID` at build time, so **the owner's first action is setting those two variables and rebuilding**. Until then there is still nothing to show a bank, a merchant or an affiliate network.

**Revenue stack, in the order to pursue it** (Scenario A = 10,000 visits/month; Scenario B = 40,000 visits/month; see §2 for why those numbers):

| # | Item | Scenario A SAR/month | Scenario B SAR/month | Effort | Needs |
|---|---|---|---|---|---|
| 1 | Bank card referrals (CPA per approved card) via «قدّم الآن» | 4,800–8,000 | 19,200–32,000 | S (site) + L (deals) | analytics, 36 apply links, legal memo on SAMA Art. 13 |
| 2 | Sponsored merchant offer slot («عرض مموّل») | 1,500 | 6,000 | M | 10+ verified offers, ad policy page |
| 3 | Personal-finance referrals (loans) | 3,600 | 14,400 | M | real loan data (today 24/24 sample), legal |
| 4 | Insurance lead referral to a **licensed** aggregator/broker | 1,500 | 6,000 | S | partner contract, legal; never quote or sell ourselves |
| 5 | Merchant affiliate links on offers (Amazon.sa, Noon via networks) | ~90 | ~360 | S | network accounts |
| — | Email digest sponsor line | 0 | ~1,600 | S | 4,000+ opted-in subscribers |
| — | B2B data/white-label | 0 | 3,000–10,000 per client | L | 6 months of real, dated data |

Totals: **Scenario A ≈ SAR 11,500–14,700/month**, **Scenario B ≈ SAR 47,500–62,000/month**, before any B2B. Items 1 and 3 are 70% of it, and both depend on contracts that take months, so the 90-day plan is about becoming *contract-ready* (measured clicks, honest links, real data, disclosure), not about cash in 90 days.

**Do not build** (§6): paid subscription, lead-capture forms, insurance quoting/selling, more calculators, AI advisor, bank-account linking, native app, programmatic SEO pages, display ad networks, points transfers to airline programmes, investment-platform referral payments.

**Simplify** (§5): pause the points rewards vault and the transfer demo; keep insurance and financing as *estimate hubs* without «زيارة» as a product CTA until rows are real; replace the 10 demo offers with verified ones before selling any slot.

---

## 1. What the site has, from the business side

Evidence: API reads and page screenshots on 2026-11-04 (`/Users/nasser/.claude/jobs/4466def3/tmp/shots/business/*.png`), plus the two earlier reviews (`docs/business-development-review-2026-10-22.md`, `docs/business-website-audit-2026-09-17.md`).

### 1.1 Apply flow (the money click)

- `cardApplyTarget(card)` returns the card's `applyUrl` when it is a valid http(s) URL, else the bank `website`; the label «على موقع …» names the bank only when the host is the bank's own domain. Good honesty pattern; keep it.
- `trackCardApplyClick` fires `bank_outbound_click {bank, card, source, link, destination}` from six surfaces: cards list, card page, compare, current-card, home, bank directory, offers list. `trackProductVisit` fires `product_outbound_click` for loans / insurance / platforms. Offer company links fire `outbound_partner_click`. The event design is already what a partner report needs. **It is just not delivered anywhere** (no tracker loaded).
- Apply links use `rel="noreferrer"`, which hides riyalplus from the bank's own analytics. Switching to `rel="noopener"` plus UTM parameters (brief B2) makes our referrals visible to the bank's digital team before any contract. This is the cheapest "proof" we can produce.
- Coverage of `applyUrl` by bank (2026-11-04):

| Bank | Cards | Missing applyUrl | Note |
|---|---|---|---|
| Al Rajhi | 13 | 0 | links go to arb.sa short links with product param |
| SAB | 11 | 0 | one generic "apply without an account" page |
| Riyad | 12 | 2 | product pages |
| BSF | 10 | 0 | `apply-now?id=` card-specific forms |
| SAIB | 4 | 0 | |
| SNB | 11 | ~~11~~ → 0 | now the bank's single lead form (not card-specific) |
| stc bank | 3 | 0 | |
| ANB | 13 | 1 | Elite World Elite: no apply page at the bank |
| Albilad | 10 | ~~10~~ → 0 | card-specific `apply-for-product.aspx?ProductCode=` |
| Alinma | 14 | 0 | |
| Aljazira | 12 | ~~12~~ → 0 | bank's online non-customer card application portal |
| GIB (meem) | 3 | 0 | |

Sent to data on 2026-11-04 with the full slug list; data filled 35 of 36 the same day (see §9).

### 1.2 Offers

10 active offers from 10 companies (VOX, Saudia, flynas, Yelo, Extra, Noon, Namshi, Jarir, Booking.com, Amazon.sa). Every one carries `source: "بيانات تجريبية لأغراض العرض — لم يتم التحقق منها من المصدر"` and `sourceUrl: null`; last `updatedAt` ranges from 2026-06-16 to 2026-09-13; four expire within 9 days of today. The offers page is the easiest surface to sell (a merchant is not a financial institution) but **cannot be sold with demo data**: a merchant will ask "whose offer is this?" and a bank will ask "who said our card is eligible?".

### 1.3 Account, wallet, points, digest

- `/account/*`: dashboard counts, my cards, my offers, favourites, alerts, points, settings. `/wallet` (wallet designer) and `/where-to-pay` are the differentiators the October review identified. They are free and should stay free (§4).
- «نجوم ريال+»: rules at `/api/loyalty/program`: card claim = 2 points per SAR of (fee-based value), floor 300, cap 3,000; loan 3,000–15,000; insurance floor 1,500; platform 500. Rewards vault: 11 rewards all `isExample: true`, priced at ≈ SAR 3.3 per 100 points (e.g. 1,500 pts = SAR 50 voucher). So one approved card claim costs the site **SAR 10–100 in reward face value plus a manual proof review**, with no bank payout behind it. The transfer-to-airline section is a labelled demo. This is a cost centre until referral revenue exists (§5).
- Weekly email digest: opt-in with a one-time invite, unsubscribe token, Resend transport, admin preview/run. Subject is factual by design. This is the retention loop and, much later, a sponsorship surface.

### 1.4 Disclosure already in place

`/how-we-compare#revenue` («كيف نكسب المال») says Riyal+ *may* earn a commission when the user moves to a bank or company site and that this never changes ranking. It is not linked from the footer (brief B3). The wording is adequate for a first referral deal; add the partner type («عمولة عن كل بطاقة تصدر عبر روابطنا من بعض البنوك») when the first contract is signed.

---

## 2. Market research and benchmarks

### 2.1 Comparable Saudi/GCC sites and how they earn

| Site | Model (as disclosed) | Traffic benchmark | Source |
|---|---|---|---|
| Bankkie (bankkie.com) | "We earn referral commissions from banks when you click through to their websites"; 17 banks, 344+ products; no application forms | Similarweb Sept 2026: Saudi top country, bounce 49.6%, 1.58 pages/visit, 2:15 duration; monthly figure not shown; −59% vs prior month | https://bankkie.com/en and https://www.similarweb.com/website/bankkie.com/ (2026-11-04) |
| Bonokey (bonokey.com) | Lead form (name, mobile, salary, product) passed to banks; claims 100,000+ users | Similarweb Sept 2026: **107.1K visits in last 3 months ≈ 35.7K/month**, 88.6% Saudi, bounce 66.9%, 1.34 pages/visit, 1:15; organic social first source | https://www.similarweb.com/website/bonokey.com/ (2026-11-04); model from docs/business-development-review-2026-10-22.md §2 |
| Yallacompare (regional) | «أرسل طلبك الآن» lead forms per card; claims 200+ KSA cards | Similarweb Sept 2026: 126.1K visits/3 months ≈ 42K/month regional, Saudi share 4.8–23% depending on device; bounce 29.7%, 3.04 pages, 3:19 | https://www.similarweb.com/website/yallacompare.com/ (2026-11-04) |
| Tameeni | Licensed e-broker (first electronic brokerage licence from SAMA), sells policies, partners with 23 insurers | n/a | https://www.tameeni.com/car/en/faq (2026-11-04) |

Reading: a Saudi-only Arabic comparison site with a real audience sits at **roughly 30–45K visits/month** after years of operation. A new site should plan on **10K/month at month 3–6 (Scenario A)** and treat **40K/month (Scenario B)** as a 12–18-month target. Both are **[assumption]** anchored on the Similarweb numbers above.

### 2.2 Payouts

No Saudi bank publishes a per-card affiliate payout; everything below is a proxy and the SAR figure used in the arithmetic is an **[assumption]** built from them.

| Benchmark | Figure | Source |
|---|---|---|
| US issuer CPA per approved card | Visa $25–100, Discover $50–100, Capital One $50–150, Chase $50–200, Amex up to $200, Luxury Card $180–405 | https://bloggerspassion.com/best-credit-card-affiliate-programs (updated 2026-01-28, read 2026-11-04); https://strackr.com/blog/credit-card-affiliate-programs (2026-11-04) |
| US CPL (lead, not approval) | USAA up to $25/lead; Credit Karma up to $7/sign-up | same bloggerspassion page |
| GCC bank CPA via network | CitiBank AE listed at **$91 CPA** on an Admitad reseller listing, Jan 2025 (page returned 403 on 2026-11-04; figure from the search snippet, treat as unverified) | https://www.affnext.com/offers/citibank-ae |
| Admitad credit-card category (UAE store), 48-h averages | EPC $3.67, approval rate 64.3%, CR 0.60%, cookie 30 days, hold 75 days, payment 109 days; advertisers are Citi AE and Indian issuers, **no Saudi bank** | https://www.admitad.com/en-ae/store/financial-programs/credit-cards/ (2026-11-04) |
| Admitad Saudi store | 216 programmes, none financial on page 1; commissions hidden behind login | https://www.admitad.com/store/saudi-arabia/ (2026-11-04) |
| ArabClicks (GCC network) | CPA/CPL/CPS, $100 minimum payout, net-30; reviews 2020–2022 | https://www.affpaying.com/arabclicks (2026-11-04) |
| Saudi insurance CPL (blog, low quality) | "CPA rates for insurance leads can reach SAR 50–200 per qualified lead" | https://www.usearticle.com/affiliate-marketing-in/saudi-arabia (updated 2026-04-03, read 2026-11-04) |
| What Saudi banks already pay for a referred customer | SAB refer-a-friend: 5,000 ICAB+ points per Advance customer, 10,000 per Premier (page now 404; figure from search snippet 2026-11-04); GIB meem: SAR 100 per referred account meeting a deposit threshold, cap SAR 5,000 (PDF terms dated 2025-12-01; text not machine-readable, figure from search snippet) | https://sab.com/en/personal/segments/refer-a-friend ; https://meem.com.sa/media/fneghd4v/referral-program-terms-and-conditions-en_jan-25_clean-004.pdf |
| Amazon.sa associates | "All other categories" 8% in Saudi Arabia (vs 4% US) | https://geniuslink.com/blog/amazon-saudi-arabia-affiliate-program/ (2026-11-04) |
| Saudi display CPM | $6–12 CPM (single agency blog, unverified) | https://media.co.uk/blogs/blog/digital-advertising-packages-middle-east-regional-bundle-guide (2026-11-04) |

**Working payout assumptions** (owner can change these in one place):

- Card, CPA per approved card: **SAR 250** [assumption: between the $91 Citi AE network rate ≈ SAR 341 and a bank's own refer-a-friend value of SAR 100–300; a direct bank contract usually beats a network rate].
- Card, CPL per submitted application via a network: **SAR 75** [assumption: USD 20–25 US CPL ≈ SAR 75–94].
- Personal finance, per funded loan: **SAR 400** [assumption: bank revenue per SAR 100k loan is thousands of riyals; the October review notes finance referrals "usually higher" than cards].
- Insurance, per completed quote handed to a licensed broker: **SAR 100** [assumption: midpoint of the SAR 50–200 blog range].
- Sponsored slot: **SAR 1,500/month** at Scenario A, **SAR 3,000/month** at B [assumption: sold as fixed-fee sponsorship to a defined audience of card-holders; pure CPM maths gives only SAR 70–135/month, so CPM is not the way to price it].

### 2.3 Market size (context, not inputs)

- Credit card lending in Saudi banks: SAR 31.37bn ($8.4bn) at end-2024, +16% YoY, 6.66% of consumer financing. https://www.arabnews.pk/node/2590932 (2025-02-20, read 2026-11-04).
- Bank-issued cards (all types): 59.9m in Aug 2025 vs 49.7m a year earlier (SAMA bulletin via Arab News). https://www.arabnews.com/node/2618722 (2026-11-04). No public count of credit cards alone was found.
- Saudi digital advertising ≈ USD 1.2bn (Ken Research). https://www.kenresearch.com/saudi-arabia-digital-advertising-and-martech-market (2026-11-04).

### 2.4 Regulatory perimeter **[legal]**

| Rule | What it says | What it means for us |
|---|---|---|
| SAMA Rules for Advertising Products and Services Provided by Financial Institutions (circular 44064343, 2023), Art. 13 | A financial institution may advertise through "a third party licensed by the competent authority"; the FI must ensure the third party complies and bears responsibility if it does not | A bank's compliance team will ask what licence Riyal+ holds before paying referral fees. Possible answers: (a) we are an advertising/marketing channel, not a financial intermediary, and the bank runs the application; (b) go through a network already accepted by GCC banks (Admitad/ArabClicks). Get a written opinion before signing. https://rulebook.sama.gov.sa/en/rules-advertising-products-and-services-provided-financial-institutions (2026-11-04) |
| Same rules, Art. 3.8 | Finance adverts must state the APR and term and no other rate | Any paid/sponsored card placement must show the APR as the bank states it; our ranking copy already shows fees |
| Rules Governing Insurance Aggregation Activities (now under the Insurance Authority) | Aggregator = company licensed by the IA; capital SAR 500,000 standalone, SAR 3m for a broker doing aggregation | We must not sell or quote policies. Estimates labelled as estimates plus a hand-off to a licensed broker is the model; confirm with counsel. https://rulebook.sama.gov.sa/en/entiresection/7902 ; https://www.ia.gov.sa/en/regulations-and-licenses/apply-for-licenses (2026-11-04) |
| Motor broker commission cap | 2% of premium for compulsory motor (SAMA decision, phased 2018–2019) | Motor insurance referrals will pay little; travel/home/medical SME are better | https://www.almuraba.net/?p=72380 (2026-11-04) |
| PDPL | Consent is effectively the only basis for direct marketing; clear opt-out; third-party sharing must be named in the privacy policy | Keeps us away from lead forms; the digest's explicit opt-in already fits | https://www.hsfkramer.com/insights/2023-11/saudi-arabias-personal-data-protection-law-%E2%80%93-what-you-need-to-know (2026-11-04) |
| CMA | "Arranging"/introducing in securities is a licensed activity (e.g. Sahm Capital licensed 2024-02-01) | No paid referrals from investment platforms; keep /investments informational | https://cma.org.sa/en/Market/NEWS/Pages/CMA_N_3651.aspx (2026-11-04) |

---

## 3. Revenue items in detail

Funnel assumptions shared by all items (**[assumption]** unless cited): visits → 40% reach a product page → outbound click rate from product pages 8% (cards), 6% (loans), 10% (insurance, offers) → application start on partner site 25% (cards), 20% (loans) → approval/funding 40% (cards), 50% (loans) → quote completion 15% (insurance). The Admitad category CR of 0.60% per click to *confirmed* action is the external sanity check: our card chain gives 8% × 25% × 40% = 0.8% of product-page views, the same order of magnitude.

### 3.1 Bank card referrals through «قدّم الآن»

**What:** keep the existing button; make every click land on the card's own page (36 fixes), tag it with UTM, measure it, then sell the measured flow to banks one at a time (direct) or through a network.

**Arithmetic, Scenario A (10,000 visits):** 10,000 × 40% = 4,000 card-page views → × 8% = 320 outbound clicks → × 25% = 80 applications → × 40% = 32 approved → × SAR 250 = **SAR 8,000/month** if every bank paid. With contracts covering 60% of clicks (say Al Rajhi, SAB, Riyad, BSF, Alinma, the five with proper apply pages) → **SAR 4,800**. Scenario B is ×4: **SAR 19,200–32,000**.
**CPL alternative:** 80 applications × SAR 75 = SAR 6,000 (A).

**Where/which banks first:** the five above already have card-specific apply pages; SNB, Albilad and Aljazira have none in our data and are lower priority until data fills them.

**Tracking:** `bank_outbound_click` (exists) + UTM (B2) + weekly export by bank/card. Partner report = clicks by card, by week, with the UTM the bank can verify in its own analytics.

**Effort:** S on site (briefs B1, B2, B5; data fills 36 URLs). L commercially: 3–6 months per bank; 4–8 weeks via a network if a Saudi bank is listed.

**Dependencies:** analytics; company pages (exist: /about /contact /privacy /terms); legal memo on SAMA Art. 13; «كيف نكسب المال» updated at signature.

**Risks:** regulatory (Art. 13 licence question); trust (ranking must stay independent; disclose per-bank deals on the methodology page); network hold/payment times of 75–109 days mean cash arrives a quarter after the click.

### 3.2 Sponsored merchant offer slot

**What:** one labelled «عرض مموّل» tile at the top of /offers (brief B4), outside the «أقوى عرض الآن» ranking. Merchant pays a flat monthly fee; the offer itself must be real and eligible cards must be verifiable from the bank's or merchant's own page.

**Arithmetic:** Scenario A: 1 slot × SAR 1,500 = **SAR 1,500/month**. Scenario B: 2 slots (offers page + card pages for a card category) × SAR 3,000 = **SAR 6,000**. Sanity: Scenario A offers page gets ≈ 2,000 views/month (20% of visits [assumption]); at a Saudi display CPM of $6–12 (SAR 22–45) that is SAR 45–90, so the fee must be justified by audience quality (card-holders choosing where to pay), not impressions. Expect the first merchant to be a bank-partner merchant already running card offers (the 10 companies in the catalogue).

**Effort:** M (front-end slot; sales email; a one-page advertising policy at /how-we-compare#ads). **Dependencies:** 10+ verified, dated offers (today 0 verified). **Risks:** must never imply bank endorsement; must not sit in the ranking; the tag stays even on card pages.

### 3.3 Personal-finance referrals (loans)

**What:** same flow as cards on /loans, for personal finance only (auto/home later), once the 24 sample rows are replaced by real products with source URLs.

**Arithmetic, Scenario A:** 10,000 × 15% = 1,500 loan-page views → × 6% = 90 clicks → × 20% = 18 applications → × 50% = 9 funded → × SAR 400 = **SAR 3,600/month**. Scenario B ×4 = **SAR 14,400**.

**Effort:** M (data: real products; design: nothing new, `trackProductVisit` exists). **Dependencies:** real data; legal memo (finance marketing is squarely SAMA). **Risks:** highest regulatory sensitivity of the four; finance companies (Nayifat, Tasheel, ALJ) are more likely first partners than banks.

### 3.4 Insurance hand-off to a licensed aggregator or broker

**What:** keep /insurance as an *estimate* hub (labelled «تقدير»), and replace the generic «زيارة الموقع» with a single hand-off to one licensed partner (Tameeni or another IA-licensed broker) under a referral agreement. We never quote, bind or collect a premium.

**Arithmetic, Scenario A:** 10,000 × 10% = 1,000 insurance-page views → × 10% = 100 hand-offs → × 15% complete a quote = 15 × SAR 100 = **SAR 1,500/month**. B: **SAR 6,000**. Travel and home first; motor last (2% commission cap).

**Effort:** S on site. **Dependencies:** partner contract; counsel confirms a referral link is not "aggregation". **Risks:** the sample rows with real insurer names are the reputational risk the October review flagged; until replaced, the hub should say «أمثلة تقديرية» on every row.

### 3.5 Merchant affiliate links on offers

**What:** where an offer's company runs an affiliate programme (Amazon.sa Associates; Noon, Namshi, Extra, Jarir through Admitad/ArabClicks), route the «زيارة موقع الشركة» link through the affiliate link. No UI change.

**Arithmetic, Scenario A:** 2,000 offers views × 10% = 200 clicks → 3% order [assumption] = 6 orders × SAR 300 AOV [assumption; usearticle says "SAR 500+", discounted] × 5% commission = **≈ SAR 90/month**. B: ≈ SAR 360. Small, but free and it builds the network accounts we need for 3.1.

### 3.6 Email digest sponsorship (later)

Scenario A: 10,000 visits × 3% sign-up [assumption] = 300 accounts/month; after 3 months ≈ 900 accounts × 40% opted in = 360 subscribers. Not sellable. Scenario B after 12 months: ≈ 10,000 accounts × 40% = 4,000 subscribers × 4 sends × SAR 100 CPM [assumption] = **≈ SAR 1,600/month**. The digest template lives in `artifacts/api-server/src/lib/email-digest.ts`, which nobody on this team may edit, so the sponsor line is an owner task later. Until then the digest is purely retention.

### 3.7 B2B data (later)

A monthly «السوق اليوم» report or a white-label «أفضل بطاقة» widget for a bank, fintech or employer. SAR 3,000–10,000/month per client [assumption] after six months of real, dated data. Not before.

---

## 4. Premium features: what a Saudi user would pay for, and what not to build

- **Do not charge users for the comparison tools.** Every competitor (Bankkie, Bonokey, Yallacompare, Giraffy) is free; the October review reached the same conclusion. A paywall would cut the traffic that every item in §3 depends on.
- **Account features stay free and become the retention loop:** my cards → my offers → weekly digest → «وين أدفع اليوم؟». Their value to us is repeat visits and better-qualified outbound clicks, not fees.
- **What a Saudi user plausibly pays for, if anything:** nothing on this site today. The only paid product with a path is B2B (§3.7).
- **«نجوم ريال+» points:** keep the page, pause issuing rewards until referral revenue per approved claim exceeds reward cost (SAR 10–100 + review time). Owner decision; see §5.

---

## 5. Remove or simplify (owner decisions; no route is deleted, DESIGN §0)

| Item | Today | Recommendation | Why |
|---|---|---|---|
| Points rewards vault and transfer demo (/points/market) | 11 example rewards, demo transfers, manual proof review | Set rewards `status` to inactive or keep «عرض تجريبي» tags; stop the transfer demo section; keep the page explaining the programme | Pure cost with no payout behind it; manual review is the "headache" the brief warns about |
| Insurance and financing hubs | 34 + 24 rows all `isSample: true` with real brand names | Label every row «تقدير توضيحي» until replaced; don't promote «زيارة» as a product CTA | Reputational risk; cannot be sold or referred |
| 10 demo offers | all `source: بيانات تجريبية`, 4 expire within 9 days | Replace with verified offers (bank offer pages are public: Riyad, Al Rajhi, SAB) before any sponsorship | Nothing in §3.2 works on demo data |
| Calculators hub | exists | Freeze scope; no new calculators | Calculators earn nothing by themselves; the apply/visit buttons on their results already carry the value |
| Card data quality | 116 cards; 36 without apply link | Fill links (data task #1) | Direct revenue dependency |
| 12-tile section grid on home | 12 equal tiles | Marketing's surface; business asks only that «البطاقات» and «العروض» stay in the first row | Those two sections carry 90% of revenue |

---

## 6. Do-not-build list

| Idea | Why not |
|---|---|
| Paid subscription / premium tier | Market is free; kills the funnel (§4) |
| Lead-capture forms (name, mobile, salary) like Bonokey/Yallacompare | PDPL consent-only marketing, SAMA marketing-call complaints (SAMA circular Nov 2023 on Art. 11), reputational cost; banks pay more for a warm click to their own form than for a cold lead we cannot qualify |
| Insurance quoting or policy sales | Needs an Insurance Authority aggregator/broker licence (SAR 0.5m–3m capital) |
| Paid referrals from investment platforms | CMA "arranging/introducing" is licensed activity; keep informational |
| More calculators (mortgage, DSR, zakat…) | Headache without revenue; the existing hub is enough |
| AI advisor / chatbot | Unverified data + financial advice language = CMA/SAMA exposure |
| Bank-account linking / open banking | Licensed activity, security burden, no revenue line |
| Native app | No retention evidence yet |
| Programmatic SEO pages | Thin pages on demo data hurt trust; marketing owns the few hand-written SEO pages |
| Display ad networks (AdSense etc.) | ≈ SAR 200/month at Scenario A (20,000 impressions × SAR 10 RPM [assumption]) and it makes the site look untrustworthy next to bank products |
| Points transfers to airline programmes | Demo only; real transfers need programme contracts we will never get at this size |
| Paid ranking or hidden commissions | Rejected on principle in both earlier reviews; keep «الترتيب لا يُباع» |

---

## 7. Partnerships: who, in what order

1. **Banks with card-specific apply pages** (Al Rajhi, SAB, BSF, Riyad, Alinma): send a one-page monthly click report (after 4 weeks of data) to the digital acquisition / partnerships team; ask for a CPA per issued card or a CPL per submitted application; offer the UTM they can verify.
2. **Networks**: register as a publisher at Admitad (UAE/KSA store) and ArabClicks; check monthly whether a Saudi bank or finance company appears; run merchant programmes (3.5) meanwhile.
3. **Merchants already in the catalogue** (Extra, Jarir, Noon, VOX, flynas): offer the sponsored slot with a 1-month pilot at SAR 1,500 and a shared click report.
4. **Finance companies** (Nayifat, Tasheel, ALJ Finance, Bidaya): referral per funded loan, after real data.
5. **Licensed insurance broker/aggregator** (Tameeni or similar): referral per completed quote, travel + home first.
6. **Investment platforms**: none for money; logo-free informational listing only.

---

## 8. 90-day sequence

| Weeks | Work | Owner | Output |
|---|---|---|---|
| 1–2 | B1 analytics loader; B2 UTM + noopener; B3 footer link; ~~data fills 36 apply URLs~~ (done 2026-11-04, 35/36); owner sets the two analytics env vars | design, data, owner | every outbound click measured and visible to banks |
| 2–4 | Replace 10 demo offers with ≥10 verified bank-merchant offers with source URL + date; label sample insurance/finance rows; pause points rewards | data/owner | sellable offers page |
| 3–6 | B4 sponsored slot (dormant until `SPONSORED_OFFER_ID` set); B5 sticky apply on card pages; advertising policy paragraph on /how-we-compare | design, business | slot ready |
| 4–6 | Register at Admitad + ArabClicks; apply to Amazon.sa Associates; route offer links through affiliate links where available | owner/business | §3.5 live, network accounts for §3.1 |
| 4–8 | Legal memo: SAMA Art. 13 (are we a "licensed third party"? what structure works), PDPL for the digest, IA referral-vs-aggregation | owner + counsel | go/no-go on bank contracts |
| 6–10 | First outreach: 5 banks with the 4-week click report; 3 merchants with the pilot offer | business/owner | first replies |
| 8–12 | Real personal-finance rows (5 products with sources); first sponsored merchant live; first bank or finance-company referral terms in negotiation | data, owner | first SAR in |
| every week from week 3 | Owner report: outbound clicks by bank/card/source, offers clicks, digest opt-ins | business | the number that sells |

---

## 9. Coordination record

- **Marketing:** marketing replied 2026-11-04 proposing one merged numbered list for design (their M1–M8 engagement briefs plus B1–B5) and one owner per shared surface. Agreed split: marketing owns homepage hero and section openers, the card-detail next-decision path copy (card → offer → insurance → financing), compare bar and bottom-nav copy, «ينتهي قريباً» hooks, market-index / weekly-offers return hooks. Business owns the CTA label, destination and tracking in every box, the sponsored slot, disclosure copy and the digest sponsor line. Only overlap is the card-page sticky bar (B5): one bar, business primary «قدّم الآن», marketing may add its next-step link as the secondary action. Business ask accepted into the shared list: «البطاقات» and «العروض» stay in the first row of the home section grid. Marketing confirmed the split and sent design its briefs 1–8 (numbered separately from B1–B5; full plan at `marketing/engagement-plan.md`). No conflict: their brief 3 demotes the «نجوم ريال+» chip below the primary CTA on detail pages (consistent with §5 pausing rewards), and their brief 4 «قرارك الجاي» band is in-flow, not sticky, so B5 remains the only fixed bar on card pages. Marketing's measurement section carries the B1 analytics finding as the blocking dependency.
- **Data:** notified of the 36 missing apply URLs with slugs on 2026-11-04. **Done the same day: 35 of 36 filled**, verified against /api/cards (1 remaining: `anb-elite-mastercard-world-elite`, whose ANB page has no apply button or form). Sources and dates in `data/cards-research/AUDIT-2026-11-04.md`. Note for §3.1: SNB (11) and Aljazira (12) now land on the bank's single application form rather than a card-specific page, so those 23 clicks are measurable but the bank cannot attribute them to a card without the UTM campaign value (brief B2 carries `card_<slug>`); Albilad (10) and Riyad (2) are card-specific.
- **Design:** box-system plan posted 2026-11-04 (one anatomy for all product boxes; one primary outbound CTA per box; existing `trackCardApplyClick` / `trackProductVisit` already cover affiliate tracking, so links need the data layer, not new UI). Briefs B1–B5 sent twice: full detail, then one line each against the box anatomy as design asked. Status below.

| Brief | Summary | Status |
|---|---|---|
| B1 | Analytics loader gated on `VITE_UMAMI_SRC` / `VITE_UMAMI_WEBSITE_ID` | **done (changed location)** 2026-11-04: loader in `src/main.tsx`, appends the umami script only when both build-time vars are set. **Owner action:** set `VITE_UMAMI_SRC` and `VITE_UMAMI_WEBSITE_ID` before the build; until then events remain no-ops. |
| B2 | UTM + `rel="noopener"` on all outbound product links | **done**: `withUtm()` / `outboundHref()` in `src/lib/apply-link.ts`; campaigns `card_<slug>`, `insurance_<slug>`, `loan_<slug>`, `platform_<slug>`, `offer_<id>`, `company_<slug>`; verified live on /cards/alrajhi-signature-cashback-plus (`utm_campaign=card_alrajhi-signature-cashback-plus`); tests updated |
| B3 | «كيف نكسب المال» link in footer legal row | **already existed** (footer `companyLinks` → /how-we-compare#revenue); verified on the live home page; no change |
| B4 | Sponsored offer slot, dormant until `SPONSORED_OFFER_ID` is set | **done, dormant**: `src/lib/sponsored.ts`; slot above the list with «عرض مموّل» + «إعلان مدفوع · لا يؤثر في الترتيب», `sponsored_offer_click`, id removed from the ranked list; renders nothing while null |
| B5 | Sticky «قدّم الآن» bar on card pages, phone only, source `card_page_sticky` | **done**: `src/components/rp/apply-bar.tsx`, <768px, IntersectionObserver, hidden when no apply target or when the compare tray is open; `ApplySource "card_page_sticky"` |

Design reported typecheck clean and 74 lib tests passing after B1–B5; business verified B2, B3, B4 and B5 against source and the live site on 2026-11-04.

---

## Appendix A. Arabic copy deliverables

- Sponsored tag: «عرض مموّل» · sub-line: «إعلان مدفوع · لا يؤثر في الترتيب»
- Footer link: «كيف نكسب المال»
- Disclosure sentence to add to /how-we-compare#revenue at first contract: «نحصل من بعض البنوك على عمولة عن كل بطاقة تصدر عبر روابطنا. هذه العمولة لا تغيّر الترتيب ولا التقييم، ولا تمنع ظهور بطاقة لا تدفع عمولة. البنوك الشريكة حالياً: … (آخر تحديث: …).»
- /offers title-band line today reads «ما ندفع لأحد يطلع فوق» (screenshot 2026-11-04). It stays true only while the sponsored tile sits visibly outside the ranked grid; when the slot goes live, extend it to «ما ندفع لأحد يطلع فوق. العرض المموّل موسوم ويقف خارج الترتيب.»
- Advertising policy paragraph (for /how-we-compare, new anchor `#ads`): «نبيع مساحة واحدة موسومة «عرض مموّل» في صفحة العروض. العرض المموّل لا يدخل في ترتيب «أقوى عرض الآن»، ويبقى عليه الوسم في كل مكان يظهر فيه، ولا يعني أن البنك المصدر للبطاقة شريك لنا.»
- Sample-row label for insurance/financing until real data: «تقدير توضيحي — تحقق من السعر لدى الجهة»

## Appendix B. Source index (all read 2026-11-04)

- Site data: http://localhost:5100/api/cards, /api/offers, /api/banks, /api/platforms, /api/insurance, /api/loans, /api/loyalty/program, /api/loyalty/rewards
- Code: artifacts/qaren/src/lib/apply-link.ts, artifacts/qaren/src/lib/analytics.ts, artifacts/qaren/index.html, artifacts/api-server/src/routes/{loyalty,email-digest,offers}.ts
- Earlier reviews: docs/business-development-review-2026-10-22.md, docs/business-website-audit-2026-09-17.md
- Bankkie disclosure: https://bankkie.com/en
- Similarweb: https://www.similarweb.com/website/bonokey.com/ , https://www.similarweb.com/website/bankkie.com/ , https://www.similarweb.com/website/yallacompare.com/
- US card CPA benchmarks: https://bloggerspassion.com/best-credit-card-affiliate-programs ; https://strackr.com/blog/credit-card-affiliate-programs
- Admitad: https://www.admitad.com/en-ae/store/financial-programs/credit-cards/ ; https://www.admitad.com/store/saudi-arabia/
- Citi AE $91 CPA listing (403 on fetch): https://www.affnext.com/offers/citibank-ae
- ArabClicks: https://www.affpaying.com/arabclicks
- Saudi affiliate blog (low quality): https://www.usearticle.com/affiliate-marketing-in/saudi-arabia
- Amazon.sa rates: https://geniuslink.com/blog/amazon-saudi-arabia-affiliate-program/
- Saudi CPM (agency blog): https://media.co.uk/blogs/blog/digital-advertising-packages-middle-east-regional-bundle-guide
- Bank referral programmes: https://sab.com/en/personal/segments/refer-a-friend (404 now) ; https://meem.com.sa/media/fneghd4v/referral-program-terms-and-conditions-en_jan-25_clean-004.pdf
- Market: https://www.arabnews.pk/node/2590932 ; https://www.arabnews.com/node/2618722 ; https://www.kenresearch.com/saudi-arabia-digital-advertising-and-martech-market
- SAMA advertising rules: https://rulebook.sama.gov.sa/en/rules-advertising-products-and-services-provided-financial-institutions ; PDF https://www.sama.gov.sa/en-US/LawsRegulations/ConsumerProtectionRules/Rules_for_Advertising_Products_and_Services_Provided_by_Financial_Institutions-EN.pdf
- Insurance aggregation: https://rulebook.sama.gov.sa/en/entiresection/7902 ; https://www.ia.gov.sa/en/regulations-and-licenses/apply-for-licenses ; motor commission cap https://www.almuraba.net/?p=72380 ; Tameeni licence https://www.tameeni.com/car/en/faq
- PDPL: https://www.hsfkramer.com/insights/2023-11/saudi-arabias-personal-data-protection-law-%E2%80%93-what-you-need-to-know
- CMA licensing example: https://cma.org.sa/en/Market/NEWS/Pages/CMA_N_3651.aspx
