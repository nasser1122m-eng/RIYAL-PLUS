# ريال+ — design history (superseded)

Archived on 2026-10-19 when `artifacts/qaren/DESIGN.md` was rewritten as one current spec. Everything below is kept for context only: the Crafted homepage palette, the NerdWallet-based 2026-10-14 notes, the bold-fintech direction (pills, 24px radii), the original 4px/8px system and the old page templates. **Do not implement from this file** — where it conflicts with DESIGN.md, DESIGN.md wins.

---

# ريال+ — Design System & Page Templates (source of truth)

## Current homepage: integrated Crafted direction

The revised `riyal-reference/Crafted` desktop and phone canvas design is now the homepage's implementation target, not the older `Current`/`NerdRiyal` previews. This section supersedes the historical homepage measurements below; listing/detail templates remain unchanged.

- Presentation: charcoal `#202722`, green `#007b55`, paper `#fffefa`, mint comparison/category surfaces, lime hero emphasis. IBM Plex Sans Arabic, weights 400–700.
- Hero: original warm-daylight photograph on the left, RTL copy on the right; «وراء كل قرار مالي أذكى، صورة أوضح.» at 49px desktop / 35px phone, 600 weight. Search remains real; no hero numbers, dates, bank strips or invented endorsements.
- Ten-category tray: five by two on desktop, two columns on phone, original varied WebP illustrations. The card category uses saved catalogue artwork or an explicit missing-image label, never a synthetic product face.
- Editorial: image-overlay centre story, faded and partially cropped neighbours, functional arrows and dots. This corrects the earlier photo-above-copy interpretation of the reference.
- Comparison: mint rounded panel, real catalogue data, disclosure rows, live comparison and favourites. Signed-in personalized offers and owned-card wallet artwork remain connected to account-scoped queries.
- Wallet: original photo plus illustrative UI using saved catalogue images. Resources: vertical tabs and original object illustrations; learning band followed by the dark-green footer.
- Scoped implementation: `home-finish.css` supplies base structures; `crafted-home.css` supplies the transferred presentation only under `.rp-crafted-home`. The real header's auth, dropdowns and mobile sheet remain; footer keeps its complete sitemap and financial disclaimer. Other pages and admin are not restyled by this integration.
- Assets: optimized originals under `public/images/riyal-crafted`, referenced through `import.meta.env.BASE_URL`; existing original editorial photographs remain under `riyal-premium`. No reference screenshots, canvas dependencies or frozen catalogue snapshots belong in the app.
- Verification targets: 1440px desktop and 390px phone, plus 320px narrow layout; no page overflow or broken images. Preserve mobile bottom navigation, explicit missing financial values, loading/error/retry/empty states and all existing test IDs.

The canvas remains a design reference. Updating the running application does not update an already-published deployment until the owner publishes the new build.

> ## Listing & detail template — task #124 (NerdWallet category-page anatomy)
> Reference: NerdWallet `/credit-cards/best` (`generated-artifacts/reference-cards.png`): round mint icon strip → full-bleed dark-green title band → table-like comparison rows. Primitives: `src/components/rp/listing.tsx` (`IconStrip`, `ComparisonTable`, `ComparisonHead`, `ComparisonCells`), `PageBand tone="band"` in `shell.tsx`; styles at the end of `public-product.css` (`.rp-icon-strip`, `.rp-title-band*`, `.rp-ct*`). All opt-in: rows keep `layout="stack"` by default, `PageBand` keeps its default tone, so homepage, header, admin and narrow embeds are unchanged.
>
> | Reference element | Riyal+ mapping (data source) | Target 1440 / 390 |
> |---|---|---|
> | Icon sub-nav | existing category/type filter links (`?category=`, `?type=`); travel hub links | 56px mint disc, 24px icon, 14px/600 label, active = solid emerald + 3px underline; desktop centered wrap, first 8 + «عرض الكل (N)» toggle (`aria-expanded`, `button-strip-see-all`); phone scrolls the full row |
> | Order | strip renders BEFORE the band | — |
> | Title band | `#0a4a35`, breadcrumb (onDark), H1, «آخر تحديث» = newest `updatedAt` in the list, intro clamped to 2 lines | H1 46px / 30px; date 14px/600; intro 18px / 16px; padding 40–44px / 28–30px |
> | Column headers | cards: البطاقة · مناسبة لـ · الرسوم السنوية · المكافآت · الحد الأدنى للراتب · الإجراء; offers: العرض · الفئة · الحد الأدنى للإنفاق · الخصم · الأهلية · الإجراء; platforms: المنصة · النوع · الرسوم · العائد المعلن · مستوى المخاطر · الإجراء | 14px/700, 2px ink rule, hidden <1024px |
> | Row | image+name+issuer, descriptor (pick reason or stored categories/types), cost, reward/return, key condition, CTA column (apply/visit + details + compare + favourite) | hairline rows ≥1024px; phone: stacked card with inline 14px labels |
> | Ratings/bylines | not shown — catalogue has none; never invent | — |
> | Detail pages | card/offer/platform use `PageBand tone="band"` + `TrustLine tone="onDark"`; sections and actions unchanged | same band scale |
>
> Filters drawer, sort, answer card, compare tray, favourites, expanders, pagination and every existing `data-testid` are preserved; compare/favourite controls move into the CTA cell in table layout (rendered once). Details is the primary CTA; apply/visit remains available as a secondary link. New ids: `title-band`, `text-band-updated`, `strip-<href>`, `table-cards|offers|platforms|lounge-cards`, `link-platform-details-<id>`. Live category and Chase Freedom Unlimited product references were captured at 1440/390 in ignored `generated-artifacts/reference-{category,product}-{width}.png`.

> ## Historical finish — superseded for homepage
> Scoped styles: `src/components/rp/home-finish.css` (`.hf` namespace, imported by `pages/premium-home.tsx`); header rules in `public-product.css`. Legacy `.nr-*` homepage rules are no longer used by the homepage. Photos: `public/images/riyal-premium/finish-*.jpg` (each used once, illustrative Arabic alt, lazy below the fold); category art `finish-icon-*.png` (transparent).
>
> | Element | NerdWallet measured (1440 / 390) | Approved Riyal+ target |
> |---|---|---|
> | Header height | 82px / 66px | 82px ≥1200, 66px below |
> | Header nav | 9 links, 16px bold | 8 links (البطاقات، العروض، المحفظة، الاستثمار، السفر، الحاسبات، المعرفة، البنوك) 16px/700 ink + «المزيد»; burger <1200px |
> | Header buttons | 48px | 48px mint sign-in, 48px solid green sign-up |
> | Hero h1 | 52px / 30px | 58px desktop (56–60 band) / 36px phone; «ريال+» in lime |
> | Hero search | 60px | 60px desktop / 56px phone, submits `/search?q=` |
> | Hero photo | full-bleed | full-bleed, subject right, gradient only behind left copy column; no numbers/dates/banks/trust line |
> | Category tray | — | 5×2 tiles ≈205×226, 100px art, 18px titles, 15px desc, arrow top-start, 16px gap, −70px overlap; 2 cols phone |
> | Section h2 | 40px (editorial 36) / 28–30px | 40px everywhere incl. editorial (intentional raise) / 28px phone |
> | Body / secondary | 16 / 14 | 16–17 / ≥14 |
> | Section padding | ≈96px | 96px desktop / 56px phone |
> | Carousel | earlier interpretation, not an accurate reference measurement | photo above copy, centre 1.9× sides, neighbours opaque, titles 20 (side) / 28 (centre); superseded by the overlay presentation above |
> | Wallet | — | framed planner UI over `finish-wallet.jpg`, up to 3 real saved card images (owned first, else catalogue); clean empty state, never a blank card |
>
> Reference captures: `generated-artifacts/reference/nerdwallet-1440.png`, `nerdwallet-390.png`.
>
> Asset exports: 12 distinct illustrative photographs at ≤250KB each, 2880px hero and 1200px section exports; ten transparent 200×200 category PNGs for 100px display. Generation supplied 1024px source photographs (including the high-resolution request), so these exports are resampled, not native double-density detail. Keep original generation files and reference/check screenshots outside Git in `generated-artifacts/`.

> ## Approved public direction — 2026-10-14: NerdWallet-based Riyal+
> The owner approved the `NerdRiyal` desktop and mobile preview for integration. This supersedes older homepage section caps and the bold-fintech presentation below. Preserve the approved photo hero, overlapping ten-category illustrated tray, trust principles, image carousel, mint comparison panel, crossed ribbons, wallet feature, tabbed resources, learning band and cream footer. Adapt content to the live catalogue, Arabic RTL and Riyal+ identity; never copy reference branding, fabricate endorsements or financial claims.
>
> Public presentation: emerald `#08734f`, ink `#14392f`, mint `#e8f6ef`, lime `#d8ed74`, near-white `#fbfcf9`, warm cream footer. IBM Plex Sans Arabic, 700 max. More restrained 4–8px controls and 12–16px panels replace pervasive pill/24px styling. Keep legible secondary text at least 13px/600. Shared navigation, rows, page bands, filters, comparisons and calculators carry the same public visual language without changing their behavior. Admin/importer remain unchanged.
>
> Hero: no numbers, bank-name strip, date line or «ابدأ بسؤالك». Real data must be fetched at runtime, with explicit loading/error/empty states. Preserve all routes and interactions, comparison/favorite/account controls and test IDs. Card art comes exclusively from saved catalogue URLs; category illustrations are not bank products. Keep the approved preview as a reference, not a production dependency.

> ## Public redesign — current direction (October 2026): **«شاشة واحدة، قرار واحد» — bold fintech**
> Chosen by the owner on 2026-10-02 after the light "Ivory Ledger" passes were judged complicated and unattractive ("so many options", "not a billion-dollar look", "don't lose features"). Reference class: Tabby / Revolut — a premium banking app brought to the web. **Governing rule: one screen, one decision.** Every screen leads with one message and one primary action; everything advanced stays one tap away behind progressive disclosure (a «المزيد» menu, one «تصفية» drawer, expandable detail blocks). Nothing is deleted: every route, filter, sort, calculator, comparison flow, image, link and `data-testid` survives.
>
> **Caps (hard rules).** Header: wordmark + 4 primary links (البطاقات، العروض، الاستثمار، السفر) + «المزيد» (الحاسبات، البنوك، دليل الشركات، تعلم، كيف نقارن، أداة المقارنة) + search + one account control (favorites and account links live inside it); mobile sheet mirrors the grouping, the bottom bar stays, the footer stays the full sitemap (every destination ≤ 2 clicks). Homepage: hero with one headline (≤ 6 words), one line of support, one primary CTA `/best-card`, one search, real card art — then at most six sections, each one message, ≤ 3 items visible and one «عرض الكل» link; stats and "why us" merge into one trust band. Listing pages: one compact scrollable category row, one «تصفية» button opening a drawer on every breakpoint (no desktop sidebar), active filters as removable chips, count + sort on one line, disclaimer collapsed to one line that expands. Rows: image/logo, name, issuer, pick reason, **three key figures**, one primary action; compare, favorite, add-to-my-cards and remaining figures in a quiet secondary line or expander. Detail pages: app-style header (image, title, three figures, primary action) then collapsed blocks with the first open. Calculators: two main inputs first, category sliders behind «تفصيل الإنفاق».
>
> **Tokens.** Canvas `--rp-canvas #f6f7f3`, white surfaces, ink `#0f1a14`, muted ink never lighter than `#4b5650`. One brand green family: `--rp-green-900 #052a1e` (footer, hero base), `--rp-green-800 #0a3d2c` (primary actions, colour blocks), `--rp-green-700 #0b4f36` (links); one mint accent `--rp-accent #5fd99a` for eyebrows, highlights and the active state on dark blocks. Colour blocks: hero, calculator band and footer are deep green with white type; everything between is white/canvas. Type: display `.rp-display` 40px mobile → 64px desktop (72px on ≥1280px), `.rp-h1` 36→56px, `.rp-h2` 30→40px, body 17–18px, metrics 28–36px; type floor stays (nothing below 13px, small text 600). Spacing: 96–120px between homepage sections, 24–32px inside cards. Radii: 24px cards/panels (20px on mobile), 14px controls, 999px buttons and chips. Buttons 52px / 16px / 700 pills; primary = green-800 on light, white on dark blocks. Card art is large with a real drop shadow; icons are few and only inside tiles. Motion: calm fade-up reveals and the existing card tilt; no parallax gimmicks. IBM Plex Sans Arabic exclusively (700 max); the name is always «ريال+». Admin (`/admin/*`, importer) keeps its own white presentation and is not rethemed; styles are scoped under `.rp-public` in `src/index.css`.
>
> **Feature-parity checklist (run before handing over).** Every previous header/footer/bottom-bar destination resolves; all filters, sorts and categories reachable from the drawer/category row; compare tray, favorites, add-to-my-cards, saved cards, alerts, account pages, learn articles, comparison hub work; browser comparison tests pass; all `data-testid`s present; admin smoke screenshot unchanged.
>
> The earlier "Ivory Ledger" (September 2026) and dark "Emerald Ledger / Emerald Observatory" directions and the historical white-page template below are superseded. Public trust lines still display **آخر تحديث** from `updatedAt` alone; never render source text or demo/verified/pending states to visitors; never invent figures or product claims; card artwork uses exact official assets, complete face at 1.586:1 with `object-fit: contain`.

## Brand assets (supersedes older primitive descriptions below)
The brand logo is the wordmark «ريال+», not «ريال بلس» with a separate square plus icon. Render the Arabic word and green plus together in header, footer and sign-in branding.
Credit cards must use authentic artwork for the exact product, and investment platforms and offer companies must use their actual logos. Keep downloaded assets local, preserve their proportions and colors, and record their sources. Do not substitute a different card, synthetic artwork or initials. If an exact asset cannot be verified, show an explicit unavailable label.
**Why:** the user explicitly rejected synthetic card art and initials in favor of real product and company identities.

Goal: a Saudi, Arabic‑first consumer financial comparison site with the **information architecture, component anatomy and editorial discipline of NerdWallet**, using our own brand (no NerdWallet logo, colors, fonts, illustrations or copy).
Every page must look like it was designed by a fintech product team: white pages, one strong green, near‑black type, hairline borders, dense but calm information, real editorial structure. Nothing decorative.

Reference screenshots (study them before building): `.local/conversation-workspace/ref-nw-home.png`, `ref-nw-cashback.png`, `ref-nw-review.png` — copy the *patterns* (layout, anatomy, hierarchy, density), never the assets.

---

## 1. Kill list (these are what made the previous version look AI‑generated — remove all of them)

- Beige/sand page backgrounds, warm tints, "paper" textures, dotted/radial patterns, decorative circles/blobs/arcs, gradient overlays, glassmorphism (`backdrop-blur`, `bg-white/10`).
- Everything‑is‑a‑floating‑card: no shadows by default, no `rounded-2xl/3xl` everywhere. Cards: `rounded-lg` (8px) + 1px `border-line`. Buttons/chips: 4px.
- Icon‑in‑a‑colored‑circle as decoration, big icon headers, sparkles icons, "AI" glyphs.
- Badge/pill overload. A product row may show at most ONE label chip (the pick label) plus at most ONE status text. Yellow "بيانات تجريبية" badges on every card are removed and replaced by the TrustLine + one NoticeBox per page (see §5).
- Fake card art with `**** ****`. Card renders are flat and clean (see §4.2).
- Hijri dates and Arabic‑Indic digits. Always use `formatDate` / `formatSAR` / `formatPercent` from `src/lib/format.ts` (Gregorian, Latin digits). Never call `toLocaleDateString` directly.
- Emojis anywhere. Stock photos. AI illustrations. Neon colors. Text gradients. Uppercase‑tracking Latin words as decoration.
- Centered marketing layouts for content pages. Content pages are start‑aligned (RTL: right‑aligned), left rail/right rail like an editorial site.

---

## 2. Tokens (put in `src/index.css` — override the template variables, keep the `@theme inline` mapping working)

```
--rp-green-900: #073B2B   /* footer */
--rp-green-800: #0A4D37   /* hero band on homepage */
--rp-green-700: #0D6A48   /* page bands, section rules, active nav */
--rp-green-600: #12805A   /* primary buttons */
--rp-green-500: #1A9A6C   /* stars, hover */
--rp-green-100: #E4F3EB   /* pick-label bg, active tab icon bg */
--rp-green-50:  #F1F9F4   /* winner cells, light panels */
--rp-ink-900: #1A1A1A   text
--rp-ink-700: #3D3D3D
--rp-ink-500: #6B6B6B   secondary text / labels
--rp-ink-300: #BDBDBD
--rp-line:        #E3E3E3   borders / hairlines
--rp-line-strong: #CFCFCF
--rp-surface:   #FFFFFF   page + cards (the page is WHITE)
--rp-surface-2: #F5F5F5   gray panels, disclosure boxes, table header rows
--rp-link: #0B5CAD        text links (blue), underline on hover
--rp-amber-700: #B45309 / --rp-amber-50: #FEF3E2   "ينتهي قريباً"
--rp-red-600: #C0392B     cons icons, destructive
```
Map shadcn variables: `--background` = white, `--foreground` = ink‑900, `--primary` = green‑600, `--primary-foreground` = white, `--secondary` = surface‑2, `--muted-foreground` = ink‑500, `--border`/`--card-border` = line, `--accent` = green‑50, `--ring` = green‑500, `--radius: 0.5rem`.

Typography: **IBM Plex Sans Arabic** only (already loaded; remove Alexandria). Weights 400/500/600/700. `html { font-size: 16px }`, body line‑height 1.7, `font-feature-settings: "tnum"` on tables and metric values.

Type scale (desktop / mobile):
- Display (homepage H1): 44/36 px, 700, line‑height 1.2
- Page H1: 34/28 px, 700
- Section H2: 24/22 px, 700
- Card/product title H3: 20/18 px, 700
- Metric value: 18–20 px 700; Big metric (calculator result, "أفضل عرض حالياً"): 36–44 px 700
- Body: 16 px 400; Small: 14 px; Meta/labels: 13 px 500 ink‑500
Numbers always Latin digits.

Spacing: container `max-w-[1200px] px-6`; section gap 64px desktop / 40px mobile; card padding 24px desktop / 16px mobile. Content pages use a 2‑column grid: main `minmax(0, 768px)` + rail 300px (rail hidden < 1024px).

---

## 3. Buttons, links, chips

- `btn-primary`: bg green‑600, white text, 15px 700, h‑11 (44px), px‑5, radius 4px, hover green‑700. Used for the ONE main action of a component («قدّم الآن», «قارن الآن», «احسب»).
- `btn-secondary`: bg surface‑2 (or green‑50), text green‑700, same metrics (like a soft "sign in" button).
- `btn-outline`: 1px line‑strong, ink text, white bg.
- Text links: color `--rp-link`, no underline, underline on hover. External links get a 16px `ExternalLink` icon after the text.
- Chips (rect, 4px, 13px 600): pick label (green‑100/green‑700 with `BadgeCheck` icon), status chips (amber for ending soon, green‑50 for new, surface‑2 for popular). No pills except the filter chips row (rounded‑full, 1px border, 14px).
- Focus ring visible (2px green‑500 offset 2px) on all interactive elements.

---

## 4. Components (create in `src/components/rp/`, export named components, typed against `@workspace/api-client-react` schemas)

### 4.1 Shell
- `site-header.tsx` — Row 1 (white, 72px, border‑b line): brand at start = small square mark (green‑600, white "+" glyph drawn with CSS) + wordmark «ريال بلس» 22px 700 ink‑900; nav links (15px 600 ink‑700, active ink‑900 with 3px green‑700 underline): الرئيسية · البطاقات · الاستثمار · العروض · الحاسبات · دليل الشركات · تعلم; end: search (icon button that expands to an input on desktop, navigates to /search on mobile), favorites icon, signed‑out: «تسجيل الدخول» btn‑secondary + «إنشاء حساب» btn‑primary; signed‑in: avatar menu (حسابي، بطاقاتي، المفضلة، لوحة الإدارة إن كان admin، تسجيل الخروج). Mobile: hamburger → full‑height sheet with the same links.
- `category-tabs.tsx` — Row 2 used on hub pages: horizontally scrollable tabs; each = 44px circle green‑50 with a 20px lucide icon (active: green‑100 + green‑700 icon) + 14px label under it; active label green‑700 with 3px underline. Reuse for card categories, offer categories, investment types.
- `mobile-bottom-nav.tsx` — 5 items exactly: الرئيسية، البطاقات، العروض، الاستثمار، حسابي. White, border‑t, 64px, icon 22px + 11px label, active green‑700. Hidden ≥ md. Body gets bottom padding on mobile so content isn't hidden.
- `site-footer.tsx` — bg green‑900, white/ink‑300 text, 4 link columns + brand column; bottom bar with legal line and the demo notice; no cards inside footer.
- `page-band.tsx` (`PageBand` in `shell.tsx`) — full‑width solid green‑700 band (no gradient/pattern): breadcrumbs from the `crumbs` prop (13px, white/80, «الرئيسية» first, chevrons, last crumb bold/current), H1 white, optional dek (17px white/90, max 70ch), children slot for the byline (TrustLine `tone="onDark"`). Padding 36px top/bottom. Never hardcode a breadcrumb trail.
- `sticky-toc.tsx` — "محتويات الصفحة" list in the rail, 15px links, active item green‑700 with 2px start border, uses IntersectionObserver; hidden < lg.

### 4.2 Product primitives
- `card-render.tsx` — flat credit‑card render 1.586:1 (sizes sm 120px, md 160px, lg 240px wide): solid `cardArtColor`, 6px radius, bank name top‑start 11px 600 white/90, chip rectangle (gold `#D4AF37`‑ish, 22×16) under it, card name bottom‑start 12px 600, network wordmark bottom‑end 12px 700 italic‑less (Visa / Mastercard / mada), tier as tiny text under bank name. No asterisks, no glossy overlays; a very subtle diagonal lighter band is allowed (max 6% white).
- `rating-stars.tsx` — 5 stars 18px green‑500 (partial fill supported) + rating "4.5" 15px 700 + caption «تقييم ريال بلس» 13px ink‑500 with a `HelpCircle` tooltip explaining it's an editorial demo rating.
- `pick-label.tsx` — chip with `BadgeCheck` icon showing the reason verbatim («الأفضل للكاش باك», «الأفضل في سفر»); the reason text already carries «الأفضل…», so no prefix. Variants: `pick` (green) and `editor` («اختيار المحرر»).
- `fact-grid.tsx` — grid of facts separated by 1px vertical hairlines (desktop) / 2 columns (mobile). Each fact: label 13px ink‑500 → value 17px 700 ink‑900 → optional sub 13px ink‑500. Props: `facts: {label, value, sub?, help?}[]`, `columns`.
- `accordion-row.tsx` — full‑width row: 20px lucide icon + title 17px 600 + chevron end; content padded 24px; uses shadcn Accordion; rows separated by hairlines, no card inside card.
- `trust-line.tsx` — one line 13px: `Clock` «آخر تحديث: {formatDate}» · `Link2` «المصدر: {source}» (clickable if URL) · status: verified → `BadgeCheck` green «تم التحقق», demo → `Info` ink‑500 «بيانات تجريبية», pending → `Clock` «قيد المراجعة». Props: `{ lastVerifiedAt, updatedAt, source, sourceUrl?, status, tone?: 'default'|'onDark' }`.
- `notice-box.tsx` — gray surface‑2 box, 13–14px ink‑700, no icon or a single `Info`: used for the demo disclosure and the investment disclaimer.
- `product-row.tsx` (credit card) — THE core component. Desktop anatomy, top→bottom:
  1. optional `PickLabel`.
  2. header grid `[render 160px] [title block] [CTA block 200px]`: title = card name 22px 700 as link; second line bank name 15px ink‑500; `RatingStars`; «أضف للمقارنة» = outline checkbox button (checked → green‑50 + green‑700 border). CTA block: `btn-primary` «قدّم الآن» (external), under it 13px ink‑500 «عبر موقع {bank}», then link «الرسوم والشروط» → detail page #fees.
  3. `FactGrid` row A (4): الرسوم السنوية (value «بدون رسوم» or SAR; sub «السنة الأولى مجاناً» when applicable) · نسبة المكافآت (e.g. «1%–5%» sub «كاش باك» or program name sub «نقاط/أميال») · المكافأة الترحيبية (welcomeBonusAr or «—») · الحد الأدنى للراتب.
  4. `FactGrid` row B (3): رسوم العملات الأجنبية · صالات المطارات («12 زيارة/سنة» / «غير متاح») · التأمين والحماية (insuranceBenefitsAr or «—»).
  5. Accordions: «تفاصيل المكافآت» (rewards text + categories), «تفاصيل البطاقة» (fees list, network, tier, requirements), «رأي ريال بلس» (two columns: المميزات with green `Check`, العيوب with red `X`; «ليش اخترناها؟» paragraph; «قد لا تناسبك إذا…» list). `TrustLine` at the very bottom (13px).
  Variants: `full` (list & detail pages), `compact` (homepage/similar cards: header + row A only, no accordions, CTA «التفاصيل»). Mobile: stack; render centered 200px; CTA full width; facts 2‑col.
- `offer-row.tsx` — anatomy: optional label; `[company mark 64px square, 1px line, initials or logo] [title «خصم 25% في نمشي» 20px 700 (discount first); line 2 15px ink‑700: eligibility («بطاقات البنك الأهلي» / «بطاقات محددة: …» / «جميع العملاء»); meta 13px ink‑500: «حتى 300 ر.س · حد أدنى للإنفاق 200 ر.س · ينتهي خلال 6 أيام»] [end: btn‑outline «تفاصيل العرض» + link «البطاقات المؤهلة»]`. Status chip only when ending ≤7 days (amber) or new (green‑50) or popular. `TrustLine` bottom. Variants `full`/`compact` (grid tile: mark + title + eligibility + meta, no CTA block).
- `platform-row.tsx` — `[mark 64px] [name 20px 700 + type chips (surface‑2) + regulator line 14px with `ShieldCheck` when licensed] [end: btn‑primary «زيارة المنصة» external + link «التفاصيل»]`; `FactGrid` A: الحد الأدنى · الرسوم · السيولة · مستوى المخاطر; `FactGrid` B: العائد المعلن · نسبة التعثر المعلنة · التوافق مع الشريعة — missing = «غير معلن» in ink‑500 (never estimate). `TrustLine` bottom.
- `compare-table.tsx` — `<table>` with sticky first column (labels, 15px 600, surface‑2), sticky top header cells (render/mark + name + CTA), hairline borders, boolean cells with `Check` green / `Minus` ink‑300, winner cell: bg green‑50 + tiny chip «الأفضل» (only for objective rows, ties → no winner). Section divider rows: surface‑2, 13px 600 ink‑500.
- `data-table.tsx` — plain editorial table for company offer lists and admin: header row surface‑2 13px 600 ink‑500, rows 15px, hairlines, sortable header buttons with `ArrowUpDown`.
- `section-heading.tsx` — H2 24px 700 with optional 15px description and an end‑aligned link («عرض الكل ←»). Optional 3px green‑700 rule under the heading (used for «الخلاصة» style sections).
- `article-card.tsx` — white, border, 8px: category 13px green‑700 600, title 18px 700 (2 lines), summary 14px ink‑500 (2 lines), meta «قراءة 4 دقائق». No images.
- `empty-state.tsx` — bordered box, 20px title, 15px text, one action. No illustrations.
- `compare-bar.tsx` (update existing shared one) — fixed bottom (above mobile nav on mobile): white, border‑t, shadow up; start: «تم اختيار 3 بطاقات» 15px 600 + small renders row (removable ×); end: «قارن الآن» btn‑primary (disabled < 2) + «مسح». Max 4.
- `filter-panel.tsx` + `filter-sheet.tsx` — same controls rendered in the rail (desktop) or a bottom sheet (mobile, shadcn Sheet side=bottom, rounded top 12px, drag handle, sticky footer «عرض N نتيجة»).

---

## 4.3 Decision layer (owner rule, Oct 2026: «decision-making platform, not a dashboard»)

The public site must answer the visitor's question before it shows data. Three primitives in `src/components/rp/decision.tsx` carry this; use them instead of inventing page-specific banners:

- **`QuestionGrid`** — the owner's seven plain-language questions («وش أفضل بطاقة لي؟», «كم أستفيد من بطاقتي سنوياً؟», «وش أفضل بطاقة للسفر؟», «وش أفضل بطاقة للكاش باك؟», «عندي أميال، وش أقدر أسوي فيها؟», «وين أحط فلوسي؟», «أي مستشار آلي يناسبني؟») as white 20px-radius tiles (18px/700 question, 15px ink-500 one-line answer, accent arrow in a green-100 disc, lift on hover) routing only to existing pages/filters (/best-card, /cards?category=…, /calculators#miles, /investments, /investments?type=robo_advisor). It sits directly under the home hero, before any catalogue section; one column on phones.
- **`AnswerCard`** — the short answer at the top of a page: 14px/700 green-700 question line, 28px/800 title (the item name, linked), one reason sentence computed from live data, at most three facts (13px label / 18px tabular value), one primary + optional outline action, optional media (card art or brand mark) in the end column. Light tone = green-50 panel with green-100 border (default); dark tone = green-800. On phones it stacks with media first (max 200px) and full-width buttons. Hash actions («#calculator») render as plain anchors, never wouter links.
  - `/cards` and `/cards?category=…` (sort «الأفضل», no network filter): the top-ranked card — «وش أفضل بطاقة {فئة}؟», reason «تتصدر لأن صافي قيمتها بعد الرسوم هو الأعلى», facts reward / annual fee / min salary, actions «شوف التفاصيل» + «احسبها بمصاريفك».
  - `/investments` and `?type=…` (sort «الأفضل»): «وين أحط فلوسي؟» / «أي منصة {نوع} تناسبني؟» with minimum / fees / risk and «قارن المنصات».
  - `/offers`: «وش أقوى عرض الآن؟» — highest published discount (replaces the old one-line pick banner), facts discount / cap / expiry, actions «تفاصيل العرض» + «عروض بطاقاتي».
  - Card detail: «هل هذه البطاقة تناسبني؟» — «تناسبك إذا كان أكثر إنفاقك على «فئة»» from the highest earn rate (fallback: first category), cost + salary sentence, facts reward / fee / lounge, primary «احسب صافي قيمتها لك» → `#calculator` when the estimate exists.
  - Platform detail: «هل هذه المنصة تناسبني؟» — first pro as the title, first con in the reason, facts minimum / fees / risk, primary → `#summary`, secondary → compare with the current selection.
  - Below every answer the full list keeps all rows and test ids, introduced by the 15px/700 ink-500 kicker «كل البطاقات/المنصات/العروض في هذه القائمة (N)».
- **`CompareVerdict`** — on both compare pages above the table: counts the objective rows each column wins (the same «الأفضل» marks the table shows) and names the leader («تتفوق في k من n بنود رقمية: …») or says there is no clear winner; the table stays fully visible underneath.
- **`Details`** — native `<details>` wrapper («عرض كل التفاصيل», green-700 summary with rotating chevron) for dense facts that are not needed for the decision; content stays in the DOM.

Rules: every answer, reason and fact is computed from the record or the ranked list — never written by hand; the answer never removes rows or numbers, it only puts them second; an answer card is the only green panel on a list page.

## 5. Trust & demo data — how to show it

- Every list/detail page shows ONE `NoticeBox` right under the H1/dek: «هذه نسخة تجريبية من ريال بلس — البيانات المعروضة توضيحية لأغراض المراجعة، ولم يتم التحقق منها من المصدر بعد.» (only if any record on the page is demo/pending; use the record's `verificationStatus`).
- Every product/offer/platform component ends with `TrustLine` (status wording from the record; never say «تم التحقق» for demo records).
- Investment pages additionally show the existing disclaimer text inside a `NoticeBox` («لا تُعد نصيحة استثمارية…»).
- Methodology page `/how-we-compare` is linked from every TrustLine tooltip and from the footer.

---

## 6. Page templates

### Homepage `/`
1. Header.
2. Hero band (green‑800, ~440px desktop): start column: eyebrow 14px white/70 «دليلك المالي في السعودية», H1 «فلوسك تستحق أكثر.» (white, 44px), dek «قارن بطاقاتك، مكافآتك، استثماراتك وعروضك في مكان واحد», then three CTAs and nothing else (owner rule, Oct 2026: no search bar, no quick-link chips in the hero): two accent «flashy» buttons `rp-hero-cta` («صمّم محفظتك» → /wallet, «اكتشف عروض بطاقاتك» → /offers; accent green on green-800, 64px, 18px/800, glow shadow, 13px sub-line) and one ghost button «قارن البطاقات» → /compare. Between the dek and the buttons: the figures strip `rp-hero-stats` — five figures in one row (28px/700 tabular, 13px white/68 labels, thin white/16 rules between) with a one-time count-up: first the owner-stated «+10,000 مستخدم» (accent-green numeral; a single constant `HERO_USERS_FIGURE` in `home-hero.tsx`, set by the owner in Oct 2026, not derived from sign-ups or the catalogue), then the four `stats` counts from the home API (بطاقة ائتمانية / بنك / عرض نشط / منصة استثمار). No «آخر تحديث» date line in the hero (owner rule, Oct 2026). Under the buttons: the promise line `rp-hero-trust` — three 14px/600 phrases with 16px accent icons, each already stated on /how-we-compare («الترتيب لا يُشترى», «نحسب صافي القيمة بعد الرسوم», «تاريخ آخر تحديث على كل بيان»), then (desktop only) the covered-banks link `rp-hero-banks` → /banks: «نقارن بطاقات N بنوك سعودية» + up to 8 real banks from `/banks` as 28px pills (short name; logo only when the record has one) ordered by `cardsCount`. The users figure is the only number not derived from the catalogue; never add others (star ratings, partner or certification badges), and change it only from that constant when the owner gives a new figure. End column: two `CardRender lg` fanned with slight rotation (real cards from the home API) over a soft accent glow `rp-hero-glow`, nothing else; the band is now ~690px tall on desktop.
3. Nothing between the hero and the first content section (owner rule, Oct 2026): the goal-tiles band («بطاقة كاش باك / بطاقة سفر / بطاقة بدون رسوم / عروض الشركات») and its «أيضاً:» link row were removed because the hero buttons and the weekly picks already cover them. The content wrapper starts at the normal section rhythm (py-10 phone / py-20 desktop) directly under the band; nothing overlaps the hero edge.
4. If signed in and has cards: «عروض بطاقاتك» (compact offer rows from `useListMyOffers`) + a factual «قد توفر أكثر لو…» note only when derivable.
5. «أفضل الاختيارات هذا الأسبوع» — 3 `ProductRow compact` each with a `PickLabel` (الأفضل للكاش باك / الأفضل للسفر / الأفضل بدون رسوم) from the home API; link «كل البطاقات».
6. «أقوى العروض» — 6 `OfferRow compact` in a 3‑col grid; «عروض تنتهي قريباً» as a 4‑col strip with «ينتهي خلال N أيام» text.
7. «احسب قبل ما تقرر» — two columns: text + btn‑primary «جرّب حاسبة أفضل بطاقة لك» / white panel showing a static example result (labels + big number) styled like the real calculator.
8. «منصات الاستثمار» — 3 `PlatformRow compact` + `NoticeBox` disclaimer (short).
9. «تعلم» — 4 `ArticleCard` from the learn content + link.
10. «كيف نقارن؟» strip (surface‑2): 3 short columns (كيف نقيّم البطاقات / كيف نتحقق من العروض / كيف نعرض بيانات الاستثمار) + link.
11. Footer.

#### Homepage on phones (< 768px) — `.rp-home` rules
Same six sections, same copy, same order, same `data-testid`s as desktop; only the phone presentation changes. Desktop (≥ 768px) markup and metrics must stay byte-for-byte identical — verify with a before/after layout-metrics run, not by eye.
- **First screen holds the whole decision:** H1 → dek → a one-line figures strip (three of the five figures: «+10,000 مستخدم» / بطاقة ائتمانية / عرض نشط, 22px numerals, 12px labels, no date line) → the three stacked full-width hero CTAs («صمّم محفظتك», «اكتشف عروض بطاقاتك», ghost «قارن البطاقات»; the third ends by ~505px at 390×844) → the promise line as a single 13px edge-bleed swipe row → the two real hero cards fanned inside a 344×182 box over the glow. The banks row is desktop-only. No search field and no link row in the hero.
- **Section heading:** 24px title with the «كل …» chip on the same line (32px, 13px), description beneath.
- **Picks / offers / articles / platform render as home-only tiles** (`components/rp/home-tiles.tsx`) in a `rp-snap-row`: 84% width (max 320px), scroll-snap, edge bleed, hidden scrollbar; a lone item fills the row. Tile = image or logo beside the name → three figures → one action. Figures are never clipped: short values sit in 3 columns (`1.15fr 1fr 1fr` so «الرسوم السنوية» stays on one line), long ones (platform fees/liquidity) stack as label/value rows. Listing pages keep the shared rows; tiles are never reused elsewhere.
- **Bands:** calculator and trust bands at `p-5`, `rp-h2` 26px, stats 32px, promises 14px/400 at 22px line-height, CTA full width.
- **Type floor interplay:** `.rp-public` maps `text-[14px]` → 15px and `text-[13px]` → 14px/600. For phone-only 14px/400 copy, set the size in the `.rp-home` mobile CSS block instead of swapping utilities, otherwise desktop weight or size changes with it.
- **Budget:** content before the footer ≈ 4,700px at 390×844 (≈ 5.5 screens); no horizontal page overflow.

### Cards hub `/cards` ("best of" page)
PageBand: breadcrumbs «الرئيسية › البطاقات», H1 «أفضل البطاقات الائتمانية في السعودية — سبتمبر 2026» (month from current date), byline TrustLine (onDark) «آخر تحديث … · المنهجية: كيف نقارن؟», dek 2 lines. CategoryTabs row under the band (الكل، كاش باك، سفر، بدون رسوم، أميال، مطاعم، تسوق، طلاب, …from CARD_CATEGORY_LABELS). Body grid: main = filter chips row (active filters, clear) + sort select + results count 14px ink‑500, then `ProductRow full` list (first 3 get PickLabels when the API/`bestFor` provides them), pagination or «عرض المزيد». Rail = `FilterPanel` (الرسوم السنوية slider, الحد الأدنى للراتب, البنك, الشبكة, المزايا checkboxes) then StickyToc («كيف نختار», «الأسئلة الشائعة»). Below the list: «كيف اخترنا هذه البطاقات؟» editorial section + FAQ accordions (3–5 real questions) + ArticleCards. CompareBar when ≥1 selected. Mobile: «تصفية وترتيب» button → FilterSheet.

### Card detail `/cards/:slug` (review page)
Breadcrumbs; H1 «مراجعة {name}: {short tagline}» 34px; dek; byline TrustLine; NoticeBox (demo). Main column with rail StickyToc: «الخلاصة» (SectionHeading with green rule + brand mark; big rating «4.5» + stars + summary paragraph) → `ProductRow full` (with CTA + «أضف إلى بطاقاتي» outline in CTA block) → «المميزات والعيوب» two columns → «بالأرقام» FactGrid 3×2 boxes (hairline grid, not floating cards) → «كم تستفيد منها فعلياً؟» inline calculator (sliders; result panel white with 1px border: rows «المكافآت السنوية» «الرسوم» and big «صافي القيمة السنوية» 40px green‑700; eligibility note) → «العروض الحالية» OfferRow compact list → «بطاقات مشابهة» 3 ProductRow compact → «هل تناسبك؟» («ليش نرشحها» / «قد لا تناسبك إذا…») → next‑step link row («شوف بطاقات أفضل للكاش باك ←»).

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

### Offers `/offers`, Offer detail `/offers/:id`, Companies `/companies`, Company landing `/companies/:slug`, Investments `/investments`, Platform detail `/investments/:slug`, Compare pages, Search, Calculators, Learn, Methodology, Account, Admin, Auth
Use the same skeleton: PageBand (or plain H1 block for utility pages) → optional CategoryTabs → main + rail grid → rows/tables → editorial section → next‑step links. Company landing: H1 «عروض {company} للبطاقات الائتمانية», a "best offer now" block (big «25%» 44px + «أفضل عرض حالياً» + eligibility + CTA), `DataTable` (البنك/البطاقة · الخصم · الحد الأقصى · الحد الأدنى للإنفاق · ينتهي) — all columns of a row come from the SAME offer — then «وش أفضل بطاقة لـ{company}؟» answer paragraph, then OfferRow list, then «اكتشف عروض تسوق مشابهة». Admin/account pages: white, DataTable + simple forms, left rail nav; no dashboards with colored stat tiles — stats are a plain 4‑col FactGrid.

---

## 7. Motion & states
- Transitions 150–200ms on hover/focus only; accordion open 200ms; sheet slide 250ms. No entrance animations on lists, no zoom‑ins.
- Home hero is the one place with ambient motion: the glow breathes (7s scale 1→1.07, opacity .75→1), both desktop cards float on staggered 6s loops (phone: front card only), the pointer tilts cards up to ±4.5°/±5.5° with a soft-light glare following the pointer on the front card, and the figures count up once on load. All of it is off under `prefers-reduced-motion` (figures render final values immediately). Hero dimensions never depend on these effects.
- Loading: skeleton blocks shaped like the final component (row header + fact grid). Empty: `EmptyState`. Error: NoticeBox with retry button.
- Hover on rows: border‑color line‑strong only. Links underline.

## 8. Accessibility & RTL
- `dir="rtl"` on html; use logical properties (`ps/pe/ms/me/start/end`) everywhere; sliders `dir="ltr"` inside an RTL label pair. Hit targets ≥ 44px on mobile. Color contrast ≥ 4.5:1 for text. Icons decorative → `aria-hidden`.
