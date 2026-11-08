# ريال+ — Design system (one current spec)

Rewritten 2026-10-19. This file replaces every earlier direction (Crafted homepage palette, bold fintech with pills and 24px radii, the original 4px/8px system, "Ivory Ledger"). Those notes now live in `docs/design-history.md` for context only; when they disagree with this file, this file wins.

**Goal.** Every public page reads as one product with NerdWallet's page anatomy, hierarchy, spacing and finish, adapted to Arabic RTL and our real catalogue — then goes beyond it with what only our scoring engine can compute. Fidelity is judged side by side with the NerdWallet counterpart at 1440px and 390px.

**Creative concept — «ورقة الحساب» (the reckoning slip).** NerdWallet's discipline for the page structure; our signature is that every computed answer arrives as a tangible financial paper object you could hold: a receipt for a card's yearly value, a perforated coupon stub for an offer, a fanned stack of cards for a wallet, a boarding pass for a trip. Paper objects sit on calm white and mint surfaces; illustrations show real objects (gold coins, paper notes, metal, glass) in natural colours on our green. Everything else stays quiet so the computed number is the loudest thing on the page.

---

## 0. Non-negotiables

- Keep every route, feature, filter, sort, compare / favourite / account flow, loading / error / empty state and `data-testid`. `/admin/*` and the importer are untouched — admin keeps its own palette (`:root`) and its own header branch and footer.
- Arabic RTL, IBM Plex Sans Arabic only, weights 400/500/600/700 (700 max). Latin digits and Gregorian dates via `src/lib/format.ts` (`formatDate`, `formatSAR`, `formatPercent`); never `toLocaleDateString` directly.
- Real data only. Never invent ratings, authors, bylines, endorsements, partner logos, user counts or figures. Missing values read «غير معلن». Every "best" label states its objective criterion. Card art: a saved catalogue image always wins; otherwise the illustrative card face from `CardRender` (bank brand colour, bank logo or short name, chip, card name, network; «تصميم توضيحي» tag at lg and announced at every size — see §10). Grey «صورة غير متاحة» / «صورة البطاقة غير متوفرة» boxes are not allowed anywhere public. Company/platform marks only from saved logos. Miles cards never get a riyal value — they show «خارج ترتيب الريالات».
- Never star ratings. Where NerdWallet shows stars, we show «قيمتها لك» (§8.1) or nothing.
- Hero: no statistics, bank-name strip, date line or question grid.
- No `transform` (or framer `y`/`scale`) animation on any ancestor of a fixed tray (compare bar, wallet tray). `main` never animates transform.
- Borrow NerdWallet's patterns, never its name, logo, copy, photos, illustrations or exact colours (`#006642`, `#008254`, `#8DC63F` must not appear anywhere in the codebase).
- Public financial copy keeps the disclaimers: «تحقق من أحدث التفاصيل لدى الجهة المصدرة» and the investment risk line.

---

## 1. Tokens

All public tokens live in ONE block in `src/index.css`: `.rp-public, .rp-public-portal { … }` (`.rp-public` is the public shell root; `.rp-public-portal` is the class given to Radix portals opened from public pages). `:root` keeps the frozen admin palette that the admin console and shadcn defaults read — public code never relies on `:root` values. No other file may declare colour, radius, shadow or type custom properties; component CSS only consumes tokens.

### 1.1 Colour

| Token | Value | Use |
|---|---|---|
| `--rp-green-900` | `#0b3b2d` | title band, footer, dark panels, hover of primary |
| `--rp-green-700` | `#0c6a4c` | primary buttons, links, active nav, selected states (white text 6.6:1) |
| `--rp-green-500` | `#1f936a` | focus ring, icons, rules, chart fills, «+» on light (UI only, not body text) |
| `--rp-green-300` | `#93d5b4` | accents on dark surfaces (active underline on dark, kicker on dark) |
| `--rp-green-100` | `#d8efe3` | pick-label fill, selected chip tint, row hover tint |
| `--rp-ink-900` | `#15302a` | headings, body text |
| `--rp-ink-700` | `#3b4f48` | secondary text |
| `--rp-ink-500` | `#56675f` | labels, meta (≥5.3:1 on canvas, mint and surface-2) |
| `--rp-ink-300` | `#a8b6ae` | disabled, decorative strokes — never text |
| `--rp-line` | `#dde6e0` | hairlines, card borders |
| `--rp-line-strong` | `#b6c7bd` | input borders, hover borders, table rules |
| `--rp-canvas` | `#fbfcfa` | page background |
| `--rp-surface` | `#ffffff` | cards, rows, menus |
| `--rp-surface-2` | `#f1f6f2` | quiet panels, table header rows, disclosure boxes |
| `--rp-mint` | `#e9f5ee` | tinted panels: category tray, comparison panel, AnswerCard, icon discs |
| `--rp-lime` | `#d8ec74` | highlight only: the «+» of the wordmark on dark, hero emphasis, current-value marker, focus on dark |
| `--rp-paper` | `#fffdf6` | stock of paper objects (receipt, coupon, pass) |
| `--rp-amber-700` / `--rp-amber-100` | `#96560b` / `#fbeed6` | «ينتهي قريباً», warnings |
| `--rp-red-600` / `--rp-red-100` | `#b3261e` / `#fbe5e2` | cons, destructive, errors |
| `--rp-link` | `= green-700` | inline links (underline on hover) |
| `--rp-focus` / `--rp-focus-on-dark` | `= green-500` / `= lime` | focus ring on light / dark surfaces |

Legacy aliases kept only so untouched files resolve to the family above (do not use in new code; migrate when a file is touched): `--rp-green-800 → green-700`, `--rp-green-600 → green-700`, `--rp-green-50 → mint`, `--rp-accent → green-300`, `--rp-amber-50 → amber-100`, `--rp-surface-3 → surface-2`, `--rp-radius-card → r-3`, `--rp-radius-control → r-1`, `--rp-shadow-card → shadow-1`, `--rp-shadow-hover / --rp-shadow-panel → shadow-2`. The shadcn variables (`--background`, `--primary`, `--border`, `--ring` …) are re-mapped inside the same public block so shadcn controls on public pages use this palette.

Colour discipline: one green panel per screen at most (title band or AnswerCard or footer); lime never carries text smaller than 20px except on green-900; amber/red only for status. Gradients only where listed: the hero photo scrim, the paper-object perforation, the title-band glow (two soft radial washes of green-500/green-300 on green-900), the featured row's mint-to-white top and the AnswerCard ring wash (all in `components/rp/finish.css`), plus the homepage hero glow, the «السوق اليوم» panel glow and the resources art-stage wash (homepage finish, §5.1). Alpha variants are `color-mix()` of existing tokens — never new colour values.

### 1.2 Radius — 4 / 8 / 12, pills for chips only

| Token | Value | Use |
|---|---|---|
| `--rp-r-1` | 4px | buttons, inputs, selects, tags (pick label), table cells, small card art (<140px) |
| `--rp-r-2` | 8px | rows, cards, menus, popovers, tooltips, card art ≥140px, tiles |
| `--rp-r-3` | 12px | panels, mega-menu panel, trays, dialogs/sheets (top corners), media frames, paper objects |
| `--rp-r-pill` | 999px | chips only: filter chips, value chip «احسبها لإنفاقك», segmented toggles, icon discs (circles) |

### 1.3 Type — one scale (homepage targets kept)

| Token | Phone (<768) | Desktop (≥768) | Weight / line-height | Use |
|---|---|---|---|---|
| `--rp-fs-display` | 34px | 52px | 700 / 1.3 | home hero H1 only |
| `--rp-fs-h1` | 30px | 44px | 700 / 1.3 | page H1 in the title band |
| `--rp-fs-h2` | 28px | 40px | 700 / 1.3 | home and hub section titles |
| `--rp-fs-h3` | 22px | 28px | 700 / 1.4 | inner-page section titles (lists, reviews, tools, articles) |
| `--rp-fs-h4` | 18px | 20px | 700 / 1.5 | product / card / tile titles |
| `--rp-fs-figure` | 28px | 36px | 700 / 1.15, tabular | computed results (receipt total, «قيمتها لك» on detail) |
| `--rp-fs-lead` | 16px | 18px | 400 / 1.75 | deks, intros |
| `--rp-fs-body` | 16px | 16px | 400 / 1.75 | body |
| `--rp-fs-small` | 14px | 14px | 400 or 600 / 1.65 | meta, fact labels, captions |
| `--rp-fs-micro` | 13px | 13px | 600 / 1.5 | floor: tags, legal row |

Classes: `.rp-display`, `.rp-h1`, `.rp-h2`, `.rp-h3`, `.rp-h4`, `.rp-figure`, `.rp-dek` (lead), `.rp-section-title` (= h3 inside templates; = h2 on home/hubs via `.rp-section-title--major`). No letter-spacing on Arabic. Numbers use `font-variant-numeric: tabular-nums`. Reading column `--rp-measure: 68ch`. The type floor stays: nothing below 13px; text ≤13px is 600 (see `.rp-public` floor rules — `md:` variants escape it, so size phone-only copy in scoped CSS).

### 1.4 Spacing, layout, elevation, motion

- 4px grid: `--rp-sp-1…24` = 4, 8, 12, 16, 20, 24, 32, 40, 48, 56, 64, 80, 96. No off-grid paddings or gaps in new CSS.
- Section rhythm `--rp-section`: 96px desktop / 56px phone between major sections; 40px/32px between sub-sections inside a template.
- Containers: `--rp-container` 1200px content (v2), `--rp-container-wide` 1320px header; gutters 24px desktop / 16px phone (`.rp-container`). Inner templates use main + rail: `minmax(0, 1fr) 300px`, 48px gap, rail hidden <1024px.
- Elevation: `--rp-shadow-1` (hairline lift, sticky headers), `--rp-shadow-2` (menus, popovers, mega-menu, sticky compare header, row hover), `--rp-shadow-paper` (paper objects only). Rows (card, offer, platform) rest on shadow-1 plus a soft long drop, `r-3`, 1px line border; hover lifts to shadow-2 with a green-300 border (finish layer, 2026-10-22).
- Motion: `--rp-ease` `cubic-bezier(.2,.7,.2,1)`; `--rp-dur-1` 150ms (hover/focus), `--rp-dur-2` 250ms (menus, accordions, sheets), `--rp-dur-3` 450ms (fade-up). Only three motions exist (§8.5). Everything is off under `prefers-reduced-motion: reduce`.

---

## 2. CSS architecture

| File | Contents | Scope rule |
|---|---|---|
| `src/index.css` | Tailwind setup, `@theme` mapping, `:root` admin palette (frozen), the public token block, base rules, `.rp-public` type floor, shared utility classes (`.rp-container`, `.btn-*`, `.rp-card`, chips, inputs) | public rules start with `.rp-public` or are token-only utilities |
| `src/components/rp/public.css` | shared public components that predate the families below: icon strip, rows/table, fact grid, accordions, compare, cards | selectors are `.rp-…` component classes; tokens only |
| `src/components/rp/shell.css` | header, mega-menu, mobile sheet, title band, footer | imported by `shell.tsx`; tokens only |
| `src/components/rp/template.css` | template sections (§5): how-we-picked, methodology, FAQ, related guides/tools, terms, review/article/tool layouts, verdict, pros/cons | imported by `template.tsx`; tokens only |
| `src/components/rp/value.css` | value layer (§8.1, §8.3, §8.4): value chip, «قيمتها لك», profile sheet and line, «السوق اليوم», search suggestions | imported by `value.tsx`; tokens only |
| `src/components/rp/paper.css` | paper objects (§8.2): receipt, coupon stub, card fan, boarding pass | imported by `paper.tsx`; tokens only |
| `src/components/rp/finish.css` | finish layer (2026-10-22): title-band glow and art disc (`BandArt`), row lift, featured-row tint, facts tile, card-art hover, row entrance, AnswerCard rings and fact tiles, summary-box lift | imported last in `main.tsx`; every selector starts with `.rp-public`; tokens and `color-mix()` of tokens only |
| `src/components/rp/home.css` | homepage only | every selector starts with `.rp-home` — the class on the homepage's own root element (never on the shell) |

Rules: no hard-coded hex/rgb colours or radii outside the token block (the only exceptions: `transparent`, `currentColor`, `#fff` → use `var(--rp-surface)`, and rgba scrims over photos defined as tokens). Unlayered CSS beats layered `.rp-public` rules — keep component CSS unlayered and specific enough, never `!important` except in reduced-motion resets. Radix portals opened from public pages carry `.rp-public-portal`. The shell (header, band, footer, bottom nav) looks identical on every public route, the homepage included; the homepage may not restyle the header.

---

## 3. Core components

- **Buttons** (`.btn-primary`, `.btn-secondary`, `.btn-outline`, `.btn-ghost`; size `.btn-sm`): 48px tall (`.btn-sm` 40px), padding 0 20px (sm 16px), 16px/700 (sm 15px), radius `r-1`. Primary = green-700 on white text, hover green-900. Secondary = mint fill, green-900 text, hover green-100. Outline = 1px line-strong, ink-900, hover border ink-700. On dark surfaces primary inverts to white fill / green-900 text. No translate on hover; 1px press only. External actions add a 16px `ExternalLink` icon after the label.
- **Links**: `--rp-link`, 600 weight in UI, underline on hover with 4px offset. «عرض الكل» links end with a 16px `ArrowLeft`.
- **Chips** (pill): 36px tall, 14px/600, 1px line-strong, surface; active = green-700 fill, white text. Filter chips are removable (× with `aria-label`).
- **Pick label** (tag, `r-1`): green-100 fill, green-900 text, 13px/600, `BadgeCheck` 14px, text states the criterion («الأعلى صافي قيمة لإنفاق نموذجي», «الأعلى نسبة كاش باك منشورة»). One per row.
- **Value chip** «احسبها لإنفاقك» (pill): mint fill, green-700 text, `Calculator` 16px; opens the spending-profile sheet. Replaced by «قيمتها لك» once a profile exists (§8.1).
- **FactGrid**: label 14px/600 ink-500 → value 18px/700 ink-900 tabular → optional sub 13px/600; vertical hairlines between facts on desktop, 2 columns on phone. Missing value renders «غير معلن» in ink-500 400.
- **Accordion rows**: full-width, 56px min, 20px icon + 16px/700 title + chevron at end; hairline separators; content padding 16px 0 24px. Native `<details>` or Radix Accordion.
- **ProsCons**: both groups share the same neutral header (surface-2, ink-900, 3px line-strong top rule); colour lives only on the icons (green-700 check, red-600 minus). Cons are facts to weigh, not alarms, and pros must never look heavier than cons.
- **NoticeBox**: surface-2, `r-2`, 14px ink-700, optional `Info`. **EmptyState**: centred in its column, natural-colour illustration (§8.6) ≤160px, 20px/700 title, 15px text, one action.
- **Rows** (`ProductRow` in `product-row.tsx`, `OfferRow`, `PlatformRow`): surface, 1px line, `r-3`, resting lift (see §1.4); key figures sit on a surface-2 tile; card art tilts −3° and rises 3px on row hover (pointer devices, motion allowed); the first four rows of a list rise in with a 60ms stagger; the card row lays out by container queries (560 / 820px), so the same row works in lists, reviews and the wallet. The first row of the «الأفضل» ranking is the featured row (2px green-700, mint-to-white top, green-900 pick chip with a lime icon, lead line) and replaces the old answer card. Its label matches its scope: «الأفضل إجمالاً» only on the unfiltered list, «الأعلى قيمة بين بطاقات X» on a category, «الأعلى قيمة في هذه النتائج» on a search or filter; a miles card never leads. Criterion picks («الأفضل لـX — …») appear only on the unfiltered list, are computed against the whole pool, and a criterion whose winner already has a label is dropped rather than given to the runner-up. Offer and platform rows keep the comparison-table cells but use the same outline, 20–22px name, 14px ink-500 labels and ink-900 values. Row anatomy (NerdWallet card row): pick label → [art 160px | name 20px/700 link + issuer 14px + «أضف للمقارنة» checkbox | CTA column: primary «التفاصيل» or «قدّم الآن» + «عبر موقع …» + «الرسوم والشروط»] → FactGrid (4 facts incl. «قيمتها لك» slot) → accordions («تفاصيل المكافآت», «تفاصيل البطاقة», «رأي ريال+» with pros/cons).
- **Compact cards table** (§3.3b, `CardTable` + `CardLine` in `card-line.tsx`, NerdWallet "Compare the Best Credit Card Offers" pattern): the `/cards` results and its hidden-cards section (other pages keep `ProductRow`). Heading «قارن عروض البطاقات لشهر {شهر سنة}» (no «أفضل» in the heading: it states no criterion). One bordered surface, `r-2`; desktop header row (surface-2, 14px/700 ink-700) names the columns, and each cell keeps its own label for phones and screen readers. Columns ≥880px container: البطاقة (88px art, 17px/700 name link, bank, qualify mark, points chip) | الأفضل لـ… (the award's short line in green-900 with `BadgeCheck`, otherwise the reward type «كاش باك/نقاط/أميال») | الرسوم السنوية (+ «السنة الأولى مجاناً») | المكافآت (`rewardSummary`: «1%–5%» base-to-top cashback range, or the published points/miles per riyal — never percent or riyals for miles — in an LTR `bdi`, type under it) | العرض الترحيبي (3-line clamp, «غير معلن») | «قدّم الآن» + «على موقع …». Under the card cell: «أضف للمقارنة», favourite and the «التفاصيل» toggle. No star ratings, no scores. Award winners (unfiltered «الأفضل» only) get a ribbon row directly above their line — same flag/band and text as the award box. «التفاصيل» (`aria-expanded`/`aria-controls`) opens a panel in place with every fact and section of the large row (welcome bonus, minimum salary, FX fee, lounges, «قيمتها لك»; reward details, card details, «رأي ريال+»; update line, «التفاصيل الكاملة»); its bottom «أخفِ التفاصيل» returns focus to the toggle. 560–879px: card + actions, then a four-cell strip. <560px: stacked mini-card — card, best-for line, fee/reward/offer three-cell strip, full-width apply, then tools. Scoped lists keep the leader's pick label and lead above its line (`.cl.is-featured`, 2px green-700 outline). Test ids: `card-row-{id}`, `link-card-{id}`, `link-apply-card-{id}`, `text-apply-site-{id}`, `button-compare-card-{id}`, `button-card-more-{id}`, `panel-card-details-{id}`, `link-card-details-{id}`, `text-row-ribbon-{id}`, `text-reward-{id}`.
- **Award boxes** («اختيارات ريال+ لهذا الشهر», `AwardBox` in `award-box.tsx`, NerdWallet "Best for" pattern): shown only on the unfiltered `/cards` list in its default order («الأفضل», or «الأعلى قيمة لك» once spending is saved) — any category, search or filter removes the section; eligibility hiding removes only the winners the visitor is ruled out of and the rows' «الأفضل لـ…» lines. One box per award, fixed order from `AWARD_RULES` in `card-picks.ts` (overall, dining, groceries, online, fuel, travel, no fee, FX, lounge, miles); ties give no award (the overall award compares the server's unrounded `catalogNetValue` of the first two cards), one award per card, the runner-up never inherits, points and payment never count. Anatomy: ribbon (green-900 flag with lime award icon + green-100 band «أفضل بطاقة لـX — شهر سنة») → [art | name 24px, bank, points chip, compare + favourite | «قدّم الآن», site note, «التفاصيل الكاملة»] → one reason sentence with the real figure (Latin figures in `bdi`) → five-fact surface-2 grid (fee, winning figure on mint with a green-700 top rule, base reward, minimum salary, FX fee; never the same fact twice; the overall box's winning cell is the fixed-profile net value «صافي القيمة لإنفاق نموذجي» — the server's `catalogNetValue` that decided the award, whole riyals — and it adds a sixth fact, the visitor's own «قيمتها لك», so the two are never confused; six facts lay out 3×2 at 560px and in one row at 820px). Awards are computed from the whole published catalogue (a separate unlimited «الأفضل» request), never from the list's page of 100, and eligibility hiding anywhere in the catalogue removes them. Overall box has the 2px green-700 border and carries `answer-best-card`, `link-answer-card-detail` and «احسبها بمصاريفك»; the list's first row is then not featured. Grid: 5 columns ≥560px container, 2 columns below (odd last cell spans). Box test ids are award-specific (`award-{key}`, `link-award-apply-{id}`, `button-award-compare-{id}`) so rows keep theirs; compare state is shared. Winners' lines in the table below carry a ribbon row and the short `text-best-for-{id}` line (§3.3b). Rules are written out on `/how-we-compare#awards`, rendered from the same list.
- **2026-10-24 owner match to NerdWallet (supersedes the anatomy details above where they differ):** award box = white box, `r-2`, 1px line-strong, same border for every award; ribbon is a tag sized to its text inside the box (green-700 bookmark flag with a white award icon + green-100 tag); head [art | name, reason sentence in ink-700 where NerdWallet shows its rating, compare + favourite + points chip | apply column]; seven plain facts with hairline dividers and no fill — four then three on ≥820px (12 tracks: span 3, then span 4), two columns below — order: fee, winning figure (green-700 value), reward, welcome offer | salary, FX fee, then «قيمتها لك»/lounges; then three full-width folds «تفاصيل المكافآت», «تفاصيل البطاقة», «رأي ريال+» (`Fold` from product-row). Table line ≥880px: white header row with an ink-300 rule; art (112px) above the centred name and bank; «الأفضل لـ…» in ink-500 with the points chip under it; figures at regular weight; apply column with compare + favourite under the site note; a round chevron button in its own last column is the «كل التفاصيل» toggle (`button-card-more-{id}`, label visually hidden on desktop, shown on phones). Winners' ribbon is the same tag with a pointed end, above the line.
- **Product summary box** (single card page, `VerdictBox` with `pick`/`sub`/`primary`): pick chip «الأفضل لـX — criterion», lg card art with «قدّم الآن» directly under it, then name, bank, four facts and the value slot; pros/cons, collapsible details and similar cards follow.
- **List toolbar** (`.rp-list-toolbar`): count (bold number) at start; filter button and labelled selects («ترتيب:», «الشركة:») at end; the «كيف اخترنا» intro and closing notes sit after the rows, never before the first product.
- **Skeletons** match the final component shape; **errors** are NoticeBox + «إعادة المحاولة» button.

---

## 4. Shell (identical on every public route)

### 4.1 Header
- 72px desktop / 64px phone, surface, 1px line bottom, sticky. Container 1320px. Start: wordmark «ريال+» (ink-900 «ريال», green-500 «+»). Then primary nav, then search, favourites, sign-in (secondary) / sign-up (primary) or account menu. Below 1200px: burger + search + account; nav lives in the sheet.
- Primary items (each with a mega-menu): **البطاقات**, **العروض**, **الاستثمار**, **السفر**, **الأدوات** (calculators, best-card, wallet, compare), **المعرفة**, **البنوك والشركات**. Item: 16px/700 ink-900, 3px green-700 underline when open or current.
- **Mega-menu panel** (NerdWallet pattern; Radix NavigationMenu — hover-intent and click open, Esc closes, arrow keys move, focus returns to trigger): full-width under the header, surface, `shadow-2`, bottom radius `r-3`; inside the 1200px container a 4-column grid: «الأفضل في…» (criterion-stated list links into filtered lists), «أدوات وحاسبات», «أدلة» (real learn articles for that topic), and the **featured pick** column (mint panel `r-3`: real saved art/logo, name, issuer, one computed figure — «قيمتها لك» when a profile exists, else the engine's value for the stated default profile, with its label; link «التفاصيل»). Loading = skeleton; error/none = the column hides, never a fake pick.
- **Mobile sheet** (`button-mobile-menu`): full-height, mirrors the panels as an accordion per primary item, each with the same three lists; account and sign-in actions at the bottom. Bottom nav (5 items) stays on phones.

### 4.2 Title band (every inner page; `PageBand`)
- Full-bleed green-900; container 1200px; padding 40px/44px desktop, 28px/32px phone. Order: breadcrumbs (14px/600, white 86%, `›`), H1 (`--rp-fs-h1`, white), one-line dek (`--rp-fs-lead`, white 90%, clamp 2 lines), meta row: «آخر تحديث: {date}» (from the data on the page — newest `updatedAt` of the records shown, or the record's own; omitted when the page has no dated data) · «كيف نرتّب؟» disclosure button.
- «كيف نرتّب؟» (NerdWallet advertiser-disclosure pattern): one-line button with chevron; expands in place to a 2–3 sentence plain explanation (ranking from published fees and rewards computed by the same engine; no paid placement in rankings is NOT claimed unless true — say only what the methodology page states) and a link «منهجية المقارنة» → `/how-we-compare`. `aria-expanded`, `data-testid="button-band-disclosure"`.
- Once a spending profile exists, list bands show «مرتبة على إنفاقك: {X} ر.س شهرياً · تعديل» (§8.1).
- Utility pages (account, search, favourites, 404) use the same band with a shorter H1 and no date.
- **Band art** (`art` prop + `BandArt` in `band-art.tsx`): hub, list, tool, compare, learn, methodology and search bands end with one decorative object on a mint disc ringed by a thin lime line and a dashed white line — an illustration (§8.6) or, on `/cards`, a fan of the top three listed cards' `CardRender` art (front card upright, the others at ±8°). Disc 200px ≥1024, 168px ≥768, 76px on phones beside the breadcrumbs and H1 (the dek and meta run full width under it). Detail pages (card, offer, platform, plan, product, company) carry no band art — their own art sits in «الخلاصة» right below. `aria-hidden`; never a logo or a claim.
- «كيف نرتّب؟» appears only where the page ranks or picks something. Pages that rank nothing — learn hub and articles, methodology, search, account/favourites, 404 — pass `disclosure={false}`; an empty meta row is not rendered.

### 4.3 Footer (one, site-wide public)
- Phones (<768px): each sitemap column is a collapsed `<details>` row (56px summary, chevron, 2-column link grid when open); every link stays in the DOM. Desktop keeps the open columns.
- green-900, white text. Row 1: brand column (wordmark, one-line promise, «منهجية المقارنة») + sitemap columns covering every public destination: البطاقات (categories), العروض، الاستثمار (types), الأدوات، المعرفة، الشركة والحساب. Row 2: financial disclaimer (14px, white 86%). Row 3: legal row (13px/600): © year, «المعلومات تتغير، راجع المصادر الرسمية دائماً», links to `/how-we-compare`. Admin keeps its own footer.

---

## 5. Templates (build once in `src/components/rp/`, apply to every page in the group)

Shared section components (in `src/components/rp/template.tsx` unless noted): `HowWePicked` (intro paragraph + 3 criteria bullets + link), `MethodologyBlock`, `FaqBlock` (accordion, items from data or fixed honest copy), `RelatedGuides` (3 article tiles), `RelatedTools`, `ExploreTiles`, `DirectoryGrid`, `ToolLayout` (inputs | live result), `TermsExplained` (definition list), `ReviewToc` (sticky «في هذه الصفحة»), `VerdictBox` («الخلاصة»), `ProsCons`, `NextStep` CTA band.

| Group | Routes | Anatomy (top → bottom) | Reference |
|---|---|---|---|
| Home | `/` | approved order: hero (photo, H1, real search) → 12-category tray (6 × 2 desktop, 4 × 3 tablet, 2-up phone) → institutions logo strip (`BrandMarquee`, list in `src/lib/financial-brands.ts`; titled as institutions we compare, never «شركاؤنا»; CSS loop, pause button, static under reduced motion; logos are not links) → editorial carousel → comparison panel (mint) + «السوق اليوم» below the tray → wallet feature → resources tabs → learning band → footer | nerdwallet.com |
| Lists | `/cards`, `/offers`, `/investments`, `/insurance`, `/loans` | icon strip → title band → «كيف اخترنا» intro → filters/count/sort → AnswerCard → rows (pick label, fact grid, expandable details, pros/cons) → methodology → FAQ → related guides | /credit-cards/best, /best/investing/online-brokers-for-stock-trading |
| Reviews | `/cards/:slug`, `/investments/:slug`, `/offers/:id`, `/insurance/:slug`, `/loans/:slug` | title band → [rail: sticky «في هذه الصفحة»] «الخلاصة» (art/logo, «قيمتها لك» or receipt/coupon, primary action) → fees and offers → pros/cons → detailed review → «قارنها بغيرها» → «هل تناسبك؟» → «تبحث عن شيء آخر؟» → methodology → FAQ | /reviews/credit-cards/chase-sapphire-preferred, /reviews/investing/brokers/fidelity |
| Hubs & institutions | `/banks`, `/companies`, `/companies/:slug` | title band → «السوق اليوم» → tools row → «اختياراتنا» → explore-by tiles → directory with real logos → latest guides | /banking |
| Tools | `/calculators`, `/best-card`, `/wallet`, `/travel` | title band → ToolLayout (inputs start column 400px, live result end column; stacked on phone, result after inputs) with the paper object as the result → how to use (3 steps) → terms explained → related tools | /mortgages/mortgage-calculator |
| Compare | `/cards/compare`, `/investments/compare`, `/insurance/compare`, `/loans/compare`, `/compare` | title band → CompareVerdict → table with sticky column headers (art, name, «قيمتها لك», CTA, remove) → grouped rows (section divider rows) → «الأفضل» only on same-unit numeric rows, ties → none → one «آخر تحديث» line per item, each named. ≥1024px with up to three items the page scrolls and headers stick under the 72px header (no inner scroll box); four items (~1,150px) and phones keep the inner scroller so every column stays reachable | NerdWallet side-by-side |
| Learn | `/learn`, `/learn/:slug` | hub: title band → featured guide → topic sections with article tiles. Article: title band → «باختصار» key-takeaways box → [TOC rail] 68ch reading column → next-step CTA → related products (real rows) | /article/credit-cards/what-is-a-credit-card |
| Methodology | `/how-we-compare` | title band → plain-language principles → how each figure is computed (fact formulas in words) → what we never do → FAQ | — |
| Everything else | `/search`, `/favorites`, `/account/*`, 404 | same shell and band; search groups results with art and logos; account = clean app dashboard (side nav ≥1024px, tabs on phone, cards in `r-2` surfaces); 404 shows the category tray | — |


### 5.1 Homepage finish (2026-10-22)
Same order, copy, links and data as the Home row above; depth comes from the finish-layer vocabulary. All rules live at the end of `home.css` under `.rp-home`.
- **Hero.** A faint green-300/green-500 glow on the green side. A fan of the top three active catalogue cards (`BandArt` fan, `CardRender`: saved photo or the announced illustrative face) floats at the seam between photo and green panel on desktop, without a disc; on phones a 76px version sits at the inline end beside the eyebrow and H1, like the title-band art. The search bar is raised (soft long shadow) and shows a lime focus ring while its input has focus. Still no numbers, bank strip, date line or question grid.
- **Category tray.** Every illustration sits on a mint disc ringed by a thin lime line (the band-art disc). Tiles rest on shadow-1, hover to shadow-2 with a green-300 border while the illustration rises 3px. Phones use 3 compact columns (labels only; the one-line descriptions hide below 768px) so the 12 links take about half the old height.
- **Logo strip.** Logos sit on quiet surface tiles (1px line, `r-2`, shadow-1) inside the existing edge fade; label, no-partnership note and pause button unchanged.
- **Trust section.** Photo in a layered frame (mint block offset 16px behind it, a thin lime ring overlapping one corner); the three counts sit on surface-2 figure tiles; principle checks sit in 36px mint circles with a green-100 ring.
- **Articles.** The main story carries a long soft shadow and its image zooms to 1.04 on hover; side stories stay muted.
- **Comparison panel.** Tabs are a pill switch (surface track, green-700 indicator that slides between equal-width tabs, white label on the active tab). Product boxes, offer and platform rows use the row lift (§3), card art tilts −3° on hover, the two facts sit on a surface-2 tile. No new «best» claims.
- **«السوق اليوم».** The page's single dark-green panel (`r-3`, green-900 with the title-band glow): white H2, green-300 kicker, lime active-tab underline, on-dark notes; the three tiles stay white and raised. Content and rules unchanged (§8.3).
- **Wallet.** The app frame gets a layered shadow and a slight perspective (≤6°); one catalogue card floats out of the frame's top corner with a slow 6px float.
- **Resources.** The art stage becomes a compact side column (≥861px) with the illustration on a ringed mint disc over a faint wash; the panel is shorter.
- **Learn cards.** Surface cards (`r-3`, shadow-1, hover shadow-2), category line as a mint chip.
- **Rhythm and kickers.** Backgrounds: canvas → canvas → surface-2 (articles) → canvas with the dark market panel → canvas → surface-2 (learn) → green footer. Every visible kicker starts with the 20×2px dash (green-500 on light, lime on dark).
- **Reveal.** Sections below the first screen fade in once (opacity + 12px `translate`, 450ms) when they enter the viewport; the hidden state is added by script only to sections still below the fold, so nothing is hidden without JavaScript. No reveal element contains a fixed tray; off under reduced motion.
Behaviour that stays exactly as built (see §9): decision layer (AnswerCard, CompareVerdict, Details), travel hub, wallet planner, shareable calculator URLs, compare tray, favourites, personalised offers.

---

## 6. Accessibility, RTL, states

- WCAG AA: text ≥4.5:1 (large ≥3:1), UI parts ≥3:1. Focus: `outline: 2px solid var(--rp-focus); outline-offset: 2px` on every interactive element; on green-900 surfaces `--rp-focus-on-dark`. Hit targets ≥44px on phones.
- Logical properties only (`ps/pe/ms/me`, `inset-inline-*`). Sliders `dir="ltr"` inside RTL label pairs. Icons decorative → `aria-hidden`. Menus and sheets return focus to their trigger.
- No horizontal page overflow at 320, 390 and 1440. Wide tables scroll inside their own container.

---

## 7. Verification protocol

1. Capture NerdWallet and Riyal+ at 1440 and 390 with the Playwright scroll capture (`generated-artifacts/tools/capture.mjs` — scrolls first so `whileInView` resolves; full-page screenshots alone miss it). Reference shots live in `generated-artifacts/ref/` (git-ignored).
2. Per template: gap list (layout, hierarchy, spacing, type, components) → fix → re-capture until no structural gap remains.
3. Per phase: side-by-side sheets (NerdWallet desktop | Riyal+ desktop | NerdWallet phone | Riyal+ phone), overflow report at 320/390/1440, contrast spot checks, `typecheck` and all test workflows, admin screenshot diff (must be identical).
4. Feature-parity checklist: every header/footer/bottom-nav destination resolves; all filters/sorts/categories reachable; compare tray, favourites, add-to-my-cards, saved cards, alerts, account pages, learn articles and comparison hub work; all `data-testid`s present; browser tests pass.

---

## 8. Creative layer (real data only)

1. **«قيمتها لك»** — yearly net SAR value (rewards − annual fee − FX cost) computed server-side by the existing engine via the bulk endpoint (`POST /cards/values`); never a client formula. One spending profile site-wide: saved to the account when signed in (`/me/spending-profile`), localStorage otherwise. Shown on every card row (fact slot), card page («الخلاصة» + receipt), compare column header and the mega-menu pick. Until set: the value chip «احسبها لإنفاقك». A page that has already computed the value for the spending on screen (the `/best-card` result rows) passes it as `valueOverride` («سنوياً لهذا الإنفاق»), never the chip. Miles cards: «خارج ترتيب الريالات». Unknown inputs: «غير معلن».
2. **Paper objects** (`src/components/rp/paper.tsx`): one family — paper stock `--rp-paper`, `r-3`, `shadow-paper`, dashed or scalloped perforations drawn with CSS masks, 14px/600 ink-500 labels, `--rp-fs-figure` totals. **Receipt** («إيصال», `/best-card` result and card pages: rewards − annual fee − FX fees = net, line items from the engine breakdown). **Coupon stub** (offers: discount, company logo, perforated tear edge, expiry countdown «ينتهي خلال N أيام» from the offer's `expiresAt`, never a fake code). **Fanned card stack** (`/wallet`: best card per spending category, real art fanned with rotation ≤8°, category label on each). **Boarding pass** (`/travel`, existing). **Voucher face** (`voucher-art.tsx`, rewards without an uploaded image in `/points` and `/points/market`): green ticket per category (shopping 800, dining 700, travel 900, telecom 600, fuel ink-900), category glyph, the owner's published riyal value in lime (nothing when unpublished), «نجوم ريال+» mark, notched sides and a dashed tear line; tilted −4° and straightened on hover. An owner image always replaces it. Travel boarding-pass figures are whole riyals.
3. **«السوق اليوم»** (`GET /market/snapshot`): tabs البطاقات / العروض / الاستثمار; tile = criterion label, best value with art/logo and link, catalogue average (same unit, unknowns skipped, sample size shown), «آخر تحديث». Home: in the comparison section below the tray; hubs: under the title band. Never in the hero.
4. **Smart search**: `/search` understands plain Arabic («بطاقة سفر بدون رسوم», «أعلى كاش باك», «عروض المطاعم») through the server `intent`; the header search shows instant grouped suggestions (art and logos) and Enter opens the matching filtered list (`intent.href`) or `/search?q=`.
5. **Motion** (only these): fade-up (opacity + 12px, 450ms, once — on scroll, as the homepage section reveal, or as the staggered entrance of the first four list rows), count-up on computed numbers (≤800ms), subtle tilt on card art (≤4°, pointer devices only — including the −3° row-hover tilt), a 3px rise of tray illustrations on tile hover, a 1.04 image zoom on the main homepage story on hover, and the slow 6px float of the homepage wallet card. All off under reduced motion; never on ancestors of fixed trays.
6. **Illustrations** (`public/images/riyal-illus/*.webp`, 340px transparent cut-outs): one family of natural-colour objects — kraft tag and coupon, green leather wallet, gold coins with a glass jar seedling, leather passport holder, aluminium calculator, linen book, brass scale, terracotta heart, limestone bank, brass magnifier on a receipt (`empty-search`), kraft envelope (`empty-saved`), paper map with compass (`notfound`), green gift box with a gold star coin (`gift`, `/points` and `/points/market` bands) — same lighting and angle, always placed on a mint (`--rp-mint`) disc or tile so they sit "on our green". Used in the category tray, empty states, 404 and title-band art (§4.2) — never on product rows.

---

Buttons (`btn-primary/secondary/outline`) are inline-flex and centred by a zero-specificity base rule, so a link button keeps its label centred while utilities still override display. Small points chips show the points and cap only; the amount basis lives in the label and title. The operator block shows filled values only, with one sentence while the legal entity and CR are pending; the footer omits the operator line until a legal name exists.

Brand mark (2026-10-24): favicon and app icons are a lime riyal coin carrying the wordmark's plus on green-800 (never a bare plus on green, which reads as a pharmacy sign). Dark title bands and the footer carry a faint field of «+» marks on the end side, masked to fade towards the text; text selection is lime on ink site-wide.

## 9. Behaviour reference (current, unchanged by the redesign)

**Decision layer** (`src/components/rp/decision.tsx`). `AnswerCard` puts the short answer on top of a list or detail page: question line, the item name (linked), one computed reason, ≤3 facts, one primary + optional outline action, optional media; light tone = mint panel. Lists: `/cards` (sort «الأفضل»: top-ranked card, reason «تتصدر لأن صافي قيمتها بعد الرسوم هو الأعلى»), `/investments` («وين أحط فلوسي؟»), `/offers` («وش أقوى عرض الآن؟», highest published discount). Card detail: «هل هذه البطاقة تناسبني؟»; platform detail: «هل هذه المنصة تناسبني؟». Below every answer the full list keeps all rows and test ids. The question line may be conversational Saudi Arabic («وين أحط فلوسي؟»); buttons stay in plain MSA and name their destination («تفاصيل العرض», «تفاصيل المنصة», «تفاصيل الخطة», «تفاصيل التمويل»). A reason lists only what earns the lead; risk is stated as its own fact («مستوى المخاطر المعلن: …»), never as part of why something tops the list. `CompareVerdict` counts the objective rows each column wins and names the leader or says there is no clear winner. `Details` is a native `<details>` for dense facts («عرض كل التفاصيل»). Every answer, reason and fact is computed from the record or the ranked list — never written by hand; the answer never removes rows or numbers.

**Trust lines.** Public pages show «آخر تحديث» from `updatedAt`; never render source text or demo/verified/pending states to visitors. Investment pages keep the risk disclaimer.

### Travel hub `/travel` («جاهز للسفر»)
A destination for people who travel, composed entirely from existing public data (cards, offers, companies, the recommendation engine, the signed-in «بطاقاتي»); no new tables or endpoints. Six sections, in order, ≤3 visible items each with a view-all link:
1. **Hero + trip form** (`rp-hero`): «أي بطاقة تأخذها معك في رحلتك؟» beside a white form card. Two sliders first (إنفاقك خارج المملكة في الرحلة، عدد رحلاتك في السنة); flights & hotels, salary and the lounge/miles switches wait behind an `rp-expander`. The form auto-submits (350 ms debounce) and also has an explicit «اعرف بطاقة سفرك» button that scrolls to the result. The trip maps onto the engine's spending profile (`src/lib/travel.ts`: international = trips × abroad spend ÷ 12, travel = flights & hotels ÷ 12, everything else 0), so the ranking is the server's, never a client-side formula.
2. **Boarding pass** (`components/rp/boarding-pass.tsx`): the engine's rank 1 on the main leaf (official art or the plain placeholder, name, bank, eligibility line, four facts: رسوم العملات لهذه الرحلة = abroad spend × published fee, صالات المطارات, تأمين السفر, الرسوم السنوية; up to three engine reasons; التفاصيل / قارن / favourite), and the trip summary on a stub behind a dashed perforation whose notches are the canvas showing through. The stub's big figure is the engine's net value, with its own breakdown (مكافآت − رسوم سنوية − رسوم عملات recovered from the engine's numbers). A negative net value is shown in red with the plain sentence that the pick is the least costly, not profitable. Two runners-up follow as `KeyFacts` tiles. «أستخدم صالات المطارات» may promote the first lounge card in the engine's order; when it does, a notice says so. **Miles cards never get a riyal value**: they appear in a facts-only «بطاقات الأميال» group sourced from the catalogue (not the engine's top-10 slice), labelled «خارج ترتيب الريالات», with a link to the miles calculator.
3. **رسوم العملات الأجنبية**: cards ranked by the entered trip's FX cost (per trip and per year), 0% gets the «بدون رسوم عملات» chip; cards without a published fee are listed by name as «غير متوفر» and excluded from the ranking — never treated as 0%.
4. **صالات المطارات**: `ProductRow` compact tiles, unlimited access first.
5. **عروض السفر الآن**: active flights/hotels/travel offers as `OfferRow` compact, a signed-in «على بطاقاتي فقط» switch intersecting with «بطاقاتي», and a partner strip (`BrandMark` + name → company page; horizontal scroller on phones).
6. **قبل أن تسافر**: two `ArticleCard`s (travel guide, points vs cashback), `TrustLine` with the newest `updatedAt` among the cards actually shown, and «كيف نقارن؟».
Phone: the hero keeps the form above the fold; type is stepped down via `.rp-travel` rules in `index.css`; the stub stacks under the leaf with a horizontal perforation. Entry points: header «السفر», footer «جاهز للسفر», the home travel tile, and a «جاهز للسفر؟» button on `/cards?category=travel`. The bottom bar is unchanged.

### Wallet planner `/wallet` («صمّم محفظتك»)
The two-to-three-card answer to «أفضل بطاقة لك». Same two-column template as the best-card calculator (sticky 360px form, 708px results), same shared spending form (`components/rp/spending-form.tsx`, secondary categories expanded because the split is what decides roles), plus a three-way size control (اختر لي العدد الأنسب / بطاقتان / ثلاث بطاقات) and, for signed-in visitors, a «قيّم محفظتي الحالية» checkbox. Results, in order (owner rule: the cards come first, the explanation stays short):
1. **Decision line** (`wallet-verdict`): «محفظة من بطاقتين» / «محفظة من ثلاث بطاقات» / the honest «بطاقة واحدة تكفيك», with the net yearly value inline.
2. **Wallet cards**: one compact `ProductRow` per card under a strip with the role chip («للمطاعم والبقالة», «للمشتريات الدولية», «لكل ما تبقى») and that card's net. Real card images only; compare toggles stay live.
3. **Short explanation**: one sentence (gain over the best single card) and a 3-cell strip (rewards / fees / FX cost). The engine's reasons and the assignment table («أي بطاقة تستخدم لكل فئة؟»: category → spend → paying card → rate → yearly value) sit behind an `rp-expander` «التفاصيل».
4. **Keep this wallet** (`wallet-keep`, bordered box like «محفظتك الحالية», shown whenever the plan names at least one card — including the single-card verdict): «انسخ رابط هذه المحفظة» (`btn-outline btn-sm`, label flips to «تم نسخ الرابط» for 2.5 s plus a toast; a failed copy says so and points to the address bar) and, signed in, «أضف هذه البطاقات إلى محفظتي» (`btn-primary btn-sm`; one `POST /me/cards` per card not yet owned, 409 = already there, result toast «أُضيفت بطاقتان إلى محفظتي» etc.). When every card is already owned the button gives way to «بطاقات هذه المحفظة في محفظتك بالفعل · افتح محفظتي». Signed out, a quiet link to `/sign-in?redirect_url=<this wallet URL>` so the visitor lands back on the same wallet.
5. **Alternatives strip**: net value for one, two and three cards; the sizes not currently shown are buttons that switch the size control.
6. **Current wallet** (signed-in + checkbox): owned cards valued together and the single best addition, or «لا تحتاج بطاقة إضافية».
7. Miles cards listed as unvalued (no published mile→riyal rate), the count of cards excluded for unpublished facts, the disclaimer, and links to compare the wallet (`replaceCards` pre-fills the compare set), the single-card calculator and all cards.
All numbers come from `POST /recommendations/wallet` (server engine `lib/scoring/wallet.ts` on top of `estimateCard`); the page never prices a card itself.

**Shareable URL.** The designed wallet lives in the query string (`/wallet?salary=20000&dining=3000&size=two`), codec in `src/lib/wallet-link.ts` (defaults and slider limits in `src/lib/spending.ts`). The page reads the query once at mount and restores the form before the first plan request; afterwards every debounced plan (and «صمّم المحفظة») rewrites the address bar with `history.replaceState` to the full canonical form (salary, all eight categories, size) so reload, bookmark and copy all reproduce the same plan. An untouched planner keeps the clean `/wallet`. Reading is tolerant: missing or invalid values fall back to the planner defaults and amounts clamp to the slider ranges, so the restored form always matches what was planned.


### Insurance `/insurance` and finance `/loans` (estimate hubs)
Two owner-maintained catalogues outside the AI entity registry. Shared UI lives in `components/rp/finance-ui.tsx` (scoped `.rp-finance` CSS in `finance.css`); the maths lives in `src/lib/finance-estimates.ts` and the methodology section `#finance-estimates` renders its factor tables from the same constants.
- **One decision per screen.** Title band → type picker (`Segments`; `?type=` in the URL) → `EstimatePanel` with 2–4 inputs that change with the type (vehicle: car value, driver age, claim-free years; medical: age band, dependants; travel: region, days; home: property value; finance: amount, term, salary, salary transfer, Islamic-only) → `AnswerCard` «الأنسب لك» → sort → rows → `IndicativeLine` → `FinanceHubGuide` (formula link + learn article).
- **Rows.** `InsuranceRow` / `LoanRow`: `ProviderMark` (provider name tile with a brand-colour top border; no logos yet), plan name, the estimate, then the deciding facts (deductible, limit, one cover highlight, one exclusion; or APR, instalment, total, admin fee, min salary, max amount, term). Ineligible finance rows stay in the list as «غير مؤهل» with every reason. A missing figure reads «غير معلن» and the row drops out of ranking rather than being priced at zero.
- **Labels.** «الأنسب لك» = lowest estimate (insurance, tie → lower deductible) or lowest total repayment among eligible products (finance). «الأقل/الأفضل» only for a unique leader in the list on screen. Compare tables mark winners only on unique values; insurance drops winners when plan types are mixed; finance compare prices every product at one shared example and marks out-of-range products «خارج حدود المنتج».
- **Compare tray.** `FinanceCompareTray`, up to four per section, held in `use-compare` beside cards and platforms.
- **Honesty.** No demo banner on public pages; each hub has one `IndicativeLine` («أرقام تقديرية…تأكد من الجهة»). Seeded rows carry `isSample`; the admin pages `/admin/insurance` and `/admin/loans` show «بيانات تجريبية» and one action deletes all sample rows.

## 10. Reference audit and v2 targets (approved by the owner 2026-10-20; rolled out to every public page)

Measured from the saved reference screenshots of the market-leading US comparison site (home and best-cards list, 1440 and 390). Its name, logo, colours and assets are never used. These are the targets the v2 preview implements (`artifacts/mockup-sandbox/src/components/mockups/riyal-v2/`); the rollout has applied them to every public page; this section is now the current rule wherever it is more specific than §1–§5.

**Page frame**
| Measure | Reference | v2 target |
|---|---|---|
| Content width (desktop) | 1152px | 1200px (`--v2-container`), gutter 24 (16 on phones) |
| Header height | ~80px | 72px, nav visible from 1200px |
| Section spacing | ~96px | 96px desktop / 64px phone |
| Body text | 16px, near-black | 16px, `--rp-ink-900`; secondary text never lighter than `--rp-ink-500` (6.0:1 on white) |
| Section H2 | ~40px | 40px desktop / 28px phone, weight 700 |

**Homepage order:** hero → category tray overlapping the hero → trust strip → product module → السوق اليوم → articles → calculator promo.
- Hero ~560px, H1 ~52px (v2: 52/34). No numbers, bank strip, date or «ابدأ بسؤالك».
- Tray overlaps the hero by ~72–112px; 5×2 tiles ~208×212 on a mint panel with 24–32px padding; 2 columns on phones.
- Trust strip: photo + H2 + three real catalogue counts from `/home` stats + «آخر تحديث».
- Product module: tabs, 3 product cards with pick chip, art, two facts, engine net value for the stated default spend, primary CTA.

**List page (best-cards)**
- Order: icon category strip → green title band (breadcrumb, H1 44/30, update date, 1–2 line intro with an inline «كيف اخترنا؟» disclosure) → one-line toolbar (count, «رتّبها على إنفاقك», filters, sort) → first product immediately.
- Row: 1px `--rp-line-strong` border, radius 8, padding 24 (16 phone), 24px gap between rows; first row 2px `--rp-green-700`.
- Row head: card art 160–184px (112px phone) · name 24/700 (18 phone) + bank 16 · CTA column ~256px with a 48px primary «قدّم الآن», the destination line and «التفاصيل الكاملة».
- Facts: hairline-divided grid, label 14 `--rp-ink-500`, value 16–17/700 `--rp-ink-900`; row 1 = annual fee · rewards · welcome bonus · minimum salary, row 2 = FX fee · lounges · «قيمتها لك». 2 columns on phones.
- Accordions: 64px desktop / 56px phone, 17–18px titles with an icon: تفاصيل المكافآت · تفاصيل البطاقة · رأي ريال+.
- Miles cards sit after a divider headed «بطاقات الأميال — خارج ترتيب الريالات».

**Card art fallback:** a saved photo always wins. Otherwise a neutral dark card face tinted with the bank's saved brand colour, the bank logo (short name until a logo is uploaded), a chip, the short card name and the network; the lg size carries a visible «تصميم توضيحي» tag and every size announces it to screen readers. It never imitates a bank's real card design.

### Points market `/points/market` («سوق النقاط»)
Linked from `/points` (beside «المكافآت»), «نقاطي», and the header menu/phone sheet under «خزنة النقاط». Scoped CSS in `components/rp/points-market.css` (`pm-*`); the dark balance hero reuses `.rp-vault-hero`.
- **عروض التبادل** are the owner's `loyalty_rewards` with a category (shelf chips), optional face value in riyals, optional usual cost (struck through + «توفّر X نقطة») and optional end date (green-900 ribbon «عرض لفترة محدودة · ينتهي خلال…»; ended deals disappear server- and client-side). Facts: «قيمتها» and «كل 100 نقطة» (riyals per 100 points, only from a published face value, otherwise «غير معلن» — never guessed). Sort: fewest points, best value per 100 points, ending soonest. `isExample` rows carry an amber «عرض تجريبي» tag. Taking an offer is the normal redemption request (points held, owner sends the voucher).
- **التحويل إلى برامج أخرى** (`#transfer`) is a client-only demo: programs and rates live in `src/lib/points-market.ts`, named in text with a one-letter initial disc (no logos, no partnership claim). A neutral notice states there is no partnership, the rates are examples and nothing is sent or saved. The result panel says no points were deducted and nothing was sent; the membership number is masked and never leaves the page. Rates are written in words («ميل واحد لكل 10 نقاط»), never with «=», to stay bidi-safe.

## 2026-11-05 cleanup (owner request: fewer sections, no small filler copy)

Removed, site-wide: the brand promise line in the footer; the «قراءة N دقائق» line on article cards; the «كيف اخترنا» intro and the methodology + FAQ boilerplate under the `/cards`, `/offers` and `/investments` lists (`ListIntro`, `ListClosing` stay in `listing.tsx`, unused); the `FinanceHubGuide` block, the «كيف رتّبنا؟» strips, the «كيف نقدّر الأسعار؟ / كيف نحسب القسط؟» band links and the explanatory one-liners in the estimate panels on `/insurance` and `/loans`; the «الترتيب: …» line under the offers sort. Home: the hero eyebrow, the answer sub-line, the two hero action links (the decision tiles cover them), the kickers above the offers and articles headings (articles heading is now «اقرأ قبل ما تقرر»), the slogan photo band, reading times, and the duplicate fine-print line (the footer keeps the full disclaimer). Everything that carries data, a disclaimer or a decision (hero pick + answer, decision tiles, offers, brand strip with its no-partnership note, articles, band disclosure «كيف نرتّب؟», `IndicativeLine`, footer disclaimer) stays. `EstimatePanel.note` is now optional. Also fixed the phone horizontal overflow of the compact cards list (`.cb-cgrid` uses `minmax(0, 1fr)`).
