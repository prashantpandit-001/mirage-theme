# Handoff — Jaipur theme

Updated 2026-12-09. Read with CLAUDE.md (rules), ARCHITECTURE.md (structure) and
REQUIREMENTS-CHECKLIST.md (Theme Store compliance).

## Current phase
Section-by-section refinement on the unpublished test theme #190496374877. The product page is
finished (phases A to E); the cart is next.

Done:
- Announcement bar, header, hero with background video, slideshow, collection list, featured
  collection and collection tabs, product card, footer (4 or 5 columns, mobile accordions),
  newsletter row, collection page with three filter layouts including the filter drawer.
- Product page, all five phases finished and pushed:
  - A: gallery position, width, thumbnails, stacked columns, mobile dots.
  - B: gallery arrows, hover zoom, full-screen viewer, gallery filtered by color.
  - C: quantity beside Add to cart, live price totals, option button styles.
  - D: sold out options, Notify me and Pre-book states, size chart and collapsible rows from metafields.
  - E: sticky add to cart bar (devices and position), Share block, Show SKU, template defaults.
- Originality audit 2026-12-09: card element is now `<shop-card>`, snippet `quantity-field`, script
  `ambient-video.js`, header icons redrawn. Theme check: 0 errors, 0 warnings.
- `shopify theme package` builds a valid ZIP with both preset folders.

## Half-finished or known issues
- Nothing half-finished in code. The working tree is clean.
- The theme editor and the test theme in a browser are untested (password page, owner login needed).
- Not tested for real: add to cart and Notify me sends, products without images, 3D models,
  continue-selling variants, metafield content (the store has none), RTL, real phones.
- Product page: an empty block can leave a gap; `.main-product__blocks > .accordion` rules don't match
  because Shopify wraps blocks (spacing still comes from the general block rules).
- The sticky bar's top position under the shrinking centered header, and Shopify's cookie banner
  overlap, are the least certain parts.
- The test theme still holds old copies of `assets/hero-video.js` and
  `snippets/quantity-selector.liquid` (pushes use `--nodelete`). Nothing renders them.
- Lighthouse has not been run yet. `theme_info` documentation and support URLs are placeholders.
- The dev store only has Availability and Price filters.

## Next 5 tasks (in order)
1. Owner preview on the test theme and in the editor: product page phases A to E, sticky bar,
   Notify me, Share, the renamed card (`shop-card`) and header icons.
2. Cart refinement: cart drawer and cart page, cross-sell from complementary recommendations
   (G.19), and re-verify checklist 4.2, 4.3, 4.17, 4.19 and 12.12 in a browser.
3. Run Lighthouse on home, product and collection, mobile and desktop (checklist 6.1, 6.2), with
   real photos in place. Fix anything below target (performance 60+, accessibility 90+).
4. Add color and size filters in the Search and Discovery app, then test all filter layouts.
5. Write the public documentation (with FAQ) and release notes, and prepare the listing items
   that need the owner (REQUIREMENTS-CHECKLIST.md, "Before submission").

## Commands
```sh
# Preview (local dev theme with hot reload)
shopify theme dev --store mirage-dev-jtssf8la.myshopify.com

# Theme check: must show 0 offenses
shopify theme check

# Push changed code files to the unpublished test theme only
# (never settings_data.json or templates/*.json, never --live)
shopify theme push --theme 190496374877 --store mirage-dev-jtssf8la.myshopify.com \
  --nodelete --only assets/example.js --only sections/example.liquid
```

## Standing rules
1. Original code only: Skeleton base plus our own work. Never copy or name other themes.
2. Work on `main` only. Never force-push or rewrite history.
3. Push to the unpublished test theme #190496374877 only, code files only. Never `--live`.
4. `shopify theme check` must show 0 errors and 0 warnings before every commit.
5. Use Conventional Commits (`feat:`, `fix:`, `refactor:`, `docs:` ...).
6. No fake urgency, fake reviews, fake brands or real brand logos.
7. No app-like features such as wishlists, Instagram feeds or countdowns.
8. All text comes from locales (`locales/*.json` and `t:` keys in `*.schema.json`).
