# Theme Store requirements checklist — Jaipur

Source: https://shopify.dev/docs/storefronts/themes/store/requirements and linked pages
(review process, listings, accessibility and performance best practices), read 2026-12-07, re-read 2026-12-09.
An item is ticked only after it has been verified in code. Items marked **(manual)** cannot be
completed in the codebase and are the merchant/partner's responsibility.

## Status 2026-12-12
- Theme check: 0 errors, 0 warnings (158 files). Multicolumn trimmed to 40 settings (its carousel arrows
  now use the default style).
- `shopify theme package` builds `Jaipur-1.0.0.zip` (400 KB): theme folders and both listings only;
  no ./reference/, docs, `.github`, `config/markets.json` or `robots.txt.liquid`.
- Requirements re-read 2026-12-12. The app-like rule names cart-level discount codes, so the cart
  discount code field was removed; automatic and applied discounts still show per line and per order.
- Required features confirmed in code: unit pricing, Shop Pay Installments, Follow on Shop,
  shopify-account, pickup, complementary products, gift card recipient, Apple Wallet and QR code,
  accelerated checkout, cart notes, selling plans, filtering, localization selectors.
- Lighthouse has not been measured on any page yet (6.1, 6.2).
- Items marked "(code check 2026-12-09)" were verified by reading the code, not yet in a browser on
  the test theme.

## 1. Exclusivity
- [x] 1.1 No designer credits, developer links or affiliate links in theme files (audit 2026-12-08)
- [ ] 1.2 Theme distributed only via the Theme Store **(manual)**

## 2. Uniqueness
- [x] 2.1 Built only on Skeleton Theme; no code from the reference themes in ./reference/ or any other theme (audit 2026-12-08: names matching the private reports renamed; Skeleton remnants listed in HANDOFF.md)
- [ ] 2.2 Distinct art direction that cannot be reproduced through settings in another theme
- [ ] 2.3 Presets differ in structure (header, card, product page, collection, home order) — *product and collection structure done (Phase 4: rail vs stacked gallery, banner vs editorial header, sidebar vs drawer filters, card styles); header and home order in Phase 6*

## 3. Design and UX
- [ ] 3.1 Distinct art direction for a specific merchant type (fashion/clothing)
- [ ] 3.2 Logical grid, consistent spacing, clear hierarchy
- [ ] 3.3 Layout stays balanced with varying content lengths and image counts
- [ ] 3.4 Limited, complementary font pairing used consistently
- [ ] 3.5 Buttons, links and forms styled consistently
- [ ] 3.6 Settings are clear, grouped and have opinionated defaults
- [ ] 3.7 Smooth path: home → discovery → product → cart → checkout
- [ ] 3.8 Demo stores use real copy, no placeholder text **(manual)**

## 4. Features
- [x] 4.1 Sections everywhere (JSON templates) (code check 2026-12-09)
- [x] 4.2 Item- and order-level discounts shown in cart (page and drawer) (code check 2026-12-09)
- [x] 4.3 Accelerated checkout buttons on product and cart, enabled by default, unmodified colors (code check 2026-12-09)
- [x] 4.4 Faceted filtering on collection and search (availability, price, type, vendor, variant options) (code check 2026-12-09)
- [x] 4.5 Gift card template (gift_card.liquid)
- [ ] 4.6 Image focal points supported (`image.presentation.focal_point` / image_tag)
- [x] 4.7 Social sharing image uses `page_image` (code check 2026-12-09)
- [x] 4.8 Country/region (currency) selector following country-language UX guidelines (code check 2026-12-09)
- [x] 4.9 Language selector following the same guidelines (code check 2026-12-09)
- [x] 4.10 Multi-level (nested) menus (code check 2026-12-09)
- [x] 4.11 Newsletter signup form (code check 2026-12-09)
- [x] 4.12 Pickup availability on the product page
- [x] 4.13 Related product recommendations section
- [x] 4.14 Complementary product recommendations
- [ ] 4.15 Rich media (3D models, video, YouTube/Vimeo) in product template, featured product and quick view — *product template and quick view done; featured product section still open*
- [x] 4.16 Search template plus predictive search (code check 2026-12-09)
- [x] 4.17 Selling plans on product form and shown in cart (code check 2026-12-09)
- [x] 4.18 Shop Pay Installments banner (`payment_terms`) on product page
- [x] 4.19 Unit pricing on collection, product and cart (code check 2026-12-09)
- [x] 4.20 Variant images shown when a variant is selected
- [x] 4.21 Follow on Shop button (`login_button`), unmodified colors (code check 2026-12-09)
- [x] 4.22 `<shopify-account>` component in desktop and mobile header (code check 2026-12-09)

## 5. Templates, sections and blocks
- [x] 5.1 Required templates: 404, article, blog, cart, collection, index, list-collections, page, page.contact, password, product, search (JSON) + gift_card.liquid + customers/*
- [x] 5.2 Custom Liquid section (liquid setting) available on all templates (code check 2026-12-09)
- [x] 5.3 Header and footer rendered in section groups (code check 2026-12-09)
- [x] 5.4 Main product elements are individual blocks
- [x] 5.5 App blocks (`@app`) in main product and featured product sections (code check 2026-12-09)
- [x] 5.6 Custom Liquid blocks wherever an app block makes sense (code check 2026-12-09)
- [x] 5.7 No config/markets.json (code check 2026-12-09)
- [ ] 5.8 Every section has presets and sensible defaults; no broken empty state

## 6. Lighthouse
- [ ] 6.1 Average performance ≥ 60 (home, product, collection; mobile and desktop) — target 90+ mobile
- [ ] 6.2 Average accessibility ≥ 90 (home, product, collection; mobile and desktop)

## 7. Pages
Layout
- [ ] 7.1 Payment icons use `shop.enabled_payment_types` + `payment_type_svg_tag`, full color
- [ ] 7.2 `<html lang>` set from `request.locale.iso_code`
- [ ] 7.3 Home links use `routes.root_url`, never `href="/"`
- [ ] 7.4 `content_for_header` not modified or parsed

Product page
- [x] 7.5 Title (not truncated), price, unit price, compare-at price, description, option names/values
- [x] 7.6 All product media shown; mixed aspect ratios do not break layout
- [x] 7.7 Variant image shown on variant selection
- [ ] 7.8 `cart.taxes_included` tax notice
- [x] 7.9 Separate option selectors, quantity selector, ATC disabled when sold out, price/compare/sold-out update on change, first available variant by default
- [x] 7.10 Gift card recipient form (`form.email`, `form.name`, `form.message`, `send_on`)
- [x] 7.11 Swatches using `swatch.color` / `swatch.image`

Collection page
- [ ] 7.12 Title, description, image
- [x] 7.13 Grid: title (linked, not truncated), price, image, unit price; mixed ratios OK
- [x] 7.14 Sale badge / compare-at; `price_varies` range
- [x] 7.15 Sorting
- [x] 7.16 Empty collection message
- [x] 7.17 Pagination

Collection list page
- [x] 7.18 Title, featured image with fallback to first product image, pagination

Cart page
- [x] 7.19 Line item title, unit price, image, final price, quantity, options
- [x] 7.20 Total price and `cart.taxes_included`
- [x] 7.21 Checkout button submits the cart form
- [x] 7.22 Quantity change refreshes all line items and totals
- [x] 7.23 Empty cart message
- [x] 7.24 Cart notes, selling plans, automatic discounts, accelerated checkout

Page, blog, article, search, 404, gift card, password
- [x] 7.25 Page shows title and content; contact template (page.contact)
- [x] 7.26 Blog: title, article title (linked), image, `excerpt_or_content`, pagination
- [x] 7.27 Article: title, comments, `published_at`, paginated comments, all success/error messages
- [x] 7.28 Search: no-results message, multiple object types, `object_type`, pagination
- [x] 7.29 404: message plus search or home link
- [x] 7.30 Gift card: Apple Wallet, code, QR code ≥ 120px, logo or shop name
- [x] 7.31 Password: logo or shop name, `shop.password_message`, password form

## 8. Consistency and functionality
- [ ] 8.1 Rich text (h1–h6, blockquote, ul, ol) styled consistently everywhere (`.rte`)
- [x] 8.2 Scripts hosted on Shopify (2026-12-12: no third-party scripts; only YouTube/Vimeo embeds and share links)
- [ ] 8.3 No JS interfering with the theme editor/admin
- [ ] 8.4 Links to Shopify domains include `rel="nofollow"`
- [x] 8.5 No hard-coded http/https asset URLs (2026-12-12)
- [x] 8.6 No app-dependent or app-like features (no wishlist, no Instagram feed, no cart discount code field; 2026-12-12)
- [ ] 8.7 No fake urgency (countdowns, stock, viewer counts)

## 9. Browser compatibility
- [ ] 9.1 Modern evergreen browsers, mobile Safari/Chrome/Samsung, in-app webviews (manual test) **(manual)**
- [ ] 9.2 Mobile responsive

## 10. Assets
- [x] 10.1 No Sass (2026-12-12)
- [x] 10.2 No minified CSS/JS files (2026-12-12)

## 11. SEO
- [ ] 11.1 Title, meta description, canonical
- [x] 11.2 Product rich snippets (structured data)
- [ ] 11.3 No robots.txt.liquid

## 12. Accessibility
- [ ] 12.1 Fully keyboard accessible, including dropdown navigation
- [ ] 12.2 Visible focus state
- [ ] 12.3 Alt attributes on all images
- [ ] 12.4 Unique input IDs and matching labels
- [ ] 12.5 Valid HTML
- [ ] 12.6 Contrast 4.5:1 text, 3:1 large text and UI (both presets)
- [ ] 12.7 Focus order follows DOM
- [ ] 12.8 Touch targets ≥ 24px (44px for primary controls)
- [ ] 12.9 Headings visually distinct
- [ ] 12.10 Skip link; main has `tabindex="-1"`; no positive tabindex; no autofocus
- [ ] 12.11 Dialogs: focus moved in, trapped, Esc closes, focus restored
- [ ] 12.12 `aria-live` for cart and variant changes — *variant changes and filters announce; cart in Phase 5*
- [ ] 12.13 No autoplay with sound; moving content can be paused; reduced motion honored
- [x] 12.14 Pinch zoom not disabled (code check 2026-12-09)

## 13. Social media
- [ ] 13.1 Social media icon set
- [x] 13.2 Open Graph and Twitter card tags (code check 2026-12-09)
- [ ] 13.3 Social URL setting placeholders left empty

## 14. Settings
- [ ] 14.1 Clearly named, not deeply nested
- [x] 14.2 Sentence case, American English, no ampersands, Theme Store terminology (script check 2026-12-12)
- [ ] 14.3 Defaults demonstrate usage; no Lorem Ipsum
- [x] 14.4 Favicon setting (code check 2026-12-09)
- [ ] 14.5 Logo works with landscape and portrait ratios
- [x] 14.6 Every setting has a label (script check 2026-12-12)
- [x] 14.7 Header menu default `main-menu`; footer menu default `footer` (code check 2026-12-09)
- [ ] 14.8 Resource defaults reference resources that always exist
- [ ] 14.9 Only standard metaobject definitions
- [x] 14.10 `theme_info` present (code check 2026-12-09)
- [ ] 14.10a **Before submission:** replace the placeholder `theme_documentation_url` and `theme_support_url` (help.shopify.com) with the real documentation and support pages
- [ ] 14.11 Editor changes visible in preview (`shopify:section:load` handling)

## 15. Font picker
- [x] 15.1 All fonts via `font_picker` (code check 2026-12-09)
- [ ] 15.2 Default fonts available in the library
- [x] 15.3 Bold, italic and bold-italic loaded with `font_modify` (code check 2026-12-09)

## 16. Color system
- [ ] 16.1 At least 4 color settings
- [ ] 16.2 Every background has a matching foreground

## 17. Responsive images
- [ ] 17.1 Responsive `srcset`/`sizes` everywhere
- [ ] 17.2 Lazy loading below the fold; LCP eager

## 18. Naming
- [ ] 18.1 Theme name 1–2 words, < 30 chars, no trademarks/industries/Shopify terms ("Jaipur")
- [x] 18.2 One preset named after the theme: presets are "Jaipur" (default) and "Udaipur"
- [x] 18.6 Name clash resolved: the earlier working name was already used in the Theme Store, so the theme was renamed "Jaipur". Confirm "Jaipur" is available when submitting in the Partner Dashboard
- [x] 18.3 `/listings/<preset>/templates` for each preset (kebab-case folder per preset; root `templates/` and `sections/` hold the full base set): `listings/jaipur/templates/index.json`; `listings/udaipur/templates/` (index, product, collection, list-collections) and `listings/udaipur/sections/` (header and footer groups). Verified with `shopify theme package` 2026-12-08
- [ ] 18.4 Preset install state matches demo store **(manual)**
- [ ] 18.5 Name not already on the Theme Store (search found no match; confirm in Partner Dashboard) **(manual)**

## 19–22. Submission, demo stores, documentation, support
- [ ] 19.1 Version number (1.0.0 in `theme_info`) and release notes (`release-notes.md` in the ZIP root, required for updates after first publish)
- [ ] 20.1 One demo store per preset, client transfer stores, test payments **(manual)**
- [ ] 20.2 Licensed, original demo photos; no text baked into images **(manual)**
- [ ] 21.1 Documentation with FAQ (README.md seeds it; publish publicly) **(manual hosting)**
- [ ] 21.2 Public support contact form with required fields **(manual)**
- [ ] 22.1 Support within 2 business days **(manual)**
- [ ] L.1 Screenshots per preset: desktop 2000×2496 (or 1000×1248), mobile 750×1334 **(manual)**
- [ ] L.2 Three key highlights per preset (1600×1200 images) **(manual)**
- [ ] L.3 Tagline ≤ 70 chars, industry, catalog size, feature tags **(manual)**

## Before submission: listing per preset (Partner Dashboard)
Each preset gets its own listing form. Complete for **Jaipur** and for **Udaipur**:
- [ ] B.1 Jaipur: tagline (70 characters or less)
- [ ] B.2 Jaipur: industry tag Clothing; catalog size tag (1 product, Few 2-10, Some 11-100+ or Lots 500+)
- [ ] B.3 Jaipur: demo store URL (complete, working store using the Jaipur preset; all demo stores share one password)
- [ ] B.4 Jaipur: one desktop home page screenshot, 1000x1248 or 2000x2496, with alt text
- [ ] B.5 Jaipur: one mobile home page screenshot, 750x1334 (not a copy of the desktop one), with alt text
- [ ] B.6 Udaipur: tagline (70 characters or less)
- [ ] B.7 Udaipur: industry tag Clothing; catalog size tag
- [ ] B.8 Udaipur: demo store URL (same password as Jaipur)
- [ ] B.9 Udaipur: one desktop home page screenshot, 1000x1248 or 2000x2496, with alt text
- [ ] B.10 Udaipur: one mobile home page screenshot, 750x1334, with alt text
- [ ] B.11 Both: three key highlights (1600x1200 image or YouTube embed first; title 30 characters, description 140 characters), no Shopify name or logo
- [ ] B.12 Both: real documentation and support URLs in `theme_info` (see 14.10a)
- [ ] B.13 Pricing entry: $200 (allowed range $100 to $500 in $10 steps)
- [ ] B.14 Partner account with the Partner Agreement accepted; `theme_author` "Agentix Marketing" (confirmed by the owner 2026-12-09)
- [ ] B.15 Final name check for "Jaipur" and "Udaipur" on themes.shopify.com (names can't change after upload)
- [ ] B.16 Demo stores are client transfer stores with test payments only, no apps, no Lorem Ipsum

## Project-specific (brief)
- [x] P.1 `shopify theme check`: 0 errors, 0 warnings (137 files, 2026-12-08)
- [ ] P.2 All storefront text in locales; all editor text via `t:` keys
- [ ] P.3 < 50 KB JS on first load
- [ ] P.4 Section CSS loaded only when the section renders
- [ ] P.5 Only LCP image eager + `fetchpriority="high"`
- [ ] P.6 Only primary font preloaded; `font_display: swap`
- [ ] P.7 CSS-only animations (transform/opacity) and reduced-motion support
- [ ] P.8 Fashion features: swatches, size buttons with sold-out state, size guide modal, sticky mobile ATC, quick add, quick view, lookbook hotspots, recently viewed, shipping-goal bar, pre-order message, badges (sale/new/low stock), size-and-fit and care accordions — *done except shipping-goal bar (Phase 5)*
- [x] P.9 Structured data: Product, BreadcrumbList, Organization, WebSite
- [ ] P.10 RTL support

## Quality guards (avoid common weaknesses in competing themes)
- [x] Q.1 One JS architecture only (ES modules + custom elements); no bundled or duplicated frameworks
- [x] Q.2 No CSS or JS source maps shipped
- [x] Q.3 Reduced-motion handled globally and per animation
- [x] Q.4 Color schemes everywhere (no single global palette)
- [ ] Q.5 Lightweight demo home page (no section overload; LCP image only eager)
- [x] Q.6 Selling plan (subscription) picker on the product form and quick view
- [x] Q.7 No hard-coded `/products/`, `/collections/` or `/cart` paths; always `routes.*` or object `.url` (Markets locale prefixes)
- [x] Q.8 BreadcrumbList, Organization and WebSite structured data
- [x] Q.9 `settings_schema.json` valid JSON with every range default on a step (verified by a store push)
- [x] Q.10 All base templates present, including customers/* and page.contact
- [ ] Q.11 No countdowns or time-limited claims in demo content

## Opportunities (Jaipur differentiators)
- [x] O.1 Size and fit guidance: size guide modal from a page, fit notes block, size buttons with sold-out state
- [ ] O.2 Shop the look: lookbook hotspots that add a full outfit
- [x] O.3 Stock-aware messaging from real inventory only (low stock, pre-order)
- [ ] O.4 Rich color-scheme controls (soft accent, input border, badge colors per scheme)
- [ ] O.5 Better mobile navigation (drawer with nested disclosure, utilities and localization)
- [x] O.6 Merchant-editable typography system (scale ratio, sizes, line heights, label styling)
- [x] O.7 Wishlist: **skipped** — the Theme Store bans app-like features such as wishlists
- [ ] O.8 High variant counts (over 250) supported by the standard product template through option value ids; test with a 1,000+ variant product
- [ ] O.9 Editor support: selecting a hotspot, slide or size guide block in the theme editor reveals it
- [ ] O.10 Documented storefront events for developers and apps (`theme:cart-add`, `theme:cart-updated`, `theme:variant-change`, `theme:cart-open`, `theme:cart-close`, `theme:cart-refresh`)

## Gap plan items (added after market research)
- [x] G.1 Terms and conditions checkbox before checkout (cart drawer and cart page, optional)
- [x] G.2 Visible breadcrumbs (theme setting) on product and collection pages
- [x] G.3 Collapsible content (FAQ) section with optional FAQPage structured data
- [x] G.4 Article structured data on blog posts
- [x] G.5 Apps section (generic `@app` container) available on every template
- [x] G.6 Complementary products block inside the product information column
- [x] G.7 "View in your space" (AR) button for 3D model media
- [x] G.8 Sale badge option to show the amount saved
- [ ] G.9 Hero slideshow layout (no autoplay by default, pause control) and background video layout (poster as LCP, pause control) — *slideshow section and hero background video built 2026-12-08; slideshow tested in browser; background video untested (no Shopify-hosted video in the dev store)*
- [ ] G.10 Alternate templates: pre-order product, gift card product, collection without filters, FAQ and about pages
- [ ] G.11 Logo list section (merchant-uploaded logos only)
- [ ] G.12 Storefront and editor translations: fr, de, es, it, pt-BR
- [ ] G.13 Audit: every `settings.*` used in Liquid exists in the schema
- [ ] G.14 Audit: Product structured data includes a Brand object and validates in the Rich Results test
- [x] G.15 Featured product section with the product information blocks and an app block slot
- [x] G.16 Quantity rules and volume pricing shown on the product page, updated per variant (B2B)
- [x] G.17 Blog: featured first post, tag filter, RSS link. Article: share links, previous and next article
- [ ] G.18 App blocks on the account, sign in and create account sections, and in the footer
- [ ] G.19 Cart drawer cross-sell from complementary recommendations (lazy, hidden when empty)
- [ ] G.20 Optional shipping rates estimator on the cart page
- [ ] G.21 Optional SKU and vendor product blocks (SKU updates per variant)
- [ ] G.22 Collection quick links (sub-collection chips) from a menu
- [ ] G.23 Opt-in page transitions, disabled under reduced motion
- [ ] G.24 Audit: strict JSON parse of every config, template, locale and schema block; every color scheme id used exists
- [ ] G.25 Demo content has no expiring timers or unverifiable shipping or refund promises — *default text is neutral; the free shipping message comes from the cart threshold setting (default 0, hidden)*
- [ ] G.26 Combined listings tested with the variant picker and documented
