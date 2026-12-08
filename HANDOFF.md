# Handoff — Jaipur theme

Updated 2026-12-08. Read with CLAUDE.md (rules), ARCHITECTURE.md (structure) and
REQUIREMENTS-CHECKLIST.md (Theme Store compliance).

## Current phase
Section-by-section refinement on the unpublished test theme #190496374877.

Done in this phase:
- Announcement bar: rotating, marquee and static styles, pause control, close button.
- Header: desktop layouts, transparent option, drawer or inline search with suggestions.
- Hero: a single banner layout.
- Collection list: grid or carousel, a video card, info overlay.
- Featured collection: separate desktop and mobile layouts on the shared `slide-rail` carousel.
- Product card: image gallery, color swatches, size quick add, an "After adding to cart" setting.
- Collection page:
  - filter layouts: horizontal dropdowns, sidebar, or a single filter dropdown with left-to-right columns;
  - editorial tiles in three sizes;
  - pagination: numbers, load more or infinite scroll.
- Originality audit (2026-12-08): custom elements, events, ids and classes now use the theme's own
  naming (see CLAUDE.md, "Naming"). Theme check: 0 errors, 0 warnings.

## Half-finished or known issues
- The theme editor has not been tested since the renames. It needs the owner's login.
- The dev store only has Availability and Price filters. Color, size and type filters in the
  single filter dropdown were only tested with temporary fake data.
- `theme_author` in `config/settings_schema.json` is a placeholder. The documentation and support
  URLs point to help.shopify.com.
- The announcement demo text promises free shipping over $150 and 30-day returns. Confirm or change it.
- Some checklist notes still say "in Phase 5" for cart items that may already be done. Re-verify
  4.2, 4.3, 4.17, 4.19 and 12.12 and tick them.
- The closing fade of the filter panel needs a browser with discrete transitions. Other browsers
  close it instantly.

## Next 5 tasks (in order)
1. Preview the renamed parts on the test theme and in the editor:
   - product page, cart drawer and cart page;
   - search suggestions, filters, menu drawer and carousels.
2. Add color and size filters in the Search and Discovery app on the dev store, then test the
   three filter layouts with real data.
3. Product page refinement, the next section in the refinement order. Includes the featured product
   section's rich media and app block slot (checklist 4.15 and 5.5).
4. Cart refinement:
   - re-verify the cart checklist items;
   - cart drawer cross-sell from complementary recommendations (G.19).
5. Run Lighthouse on home, product and collection, mobile and desktop (checklist 6.1 and 6.2). Fix
   anything below target.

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
2. Work on `main` only. Push to origin at the end of each phase. Never force-push or rewrite history.
3. Push to the unpublished test theme #190496374877 only. Never use `--live`, and never overwrite its settings or templates.
4. `shopify theme check` must show 0 errors and 0 warnings before every commit.
5. Use Conventional Commits (`feat:`, `fix:`, `refactor:`, `docs:` …).
6. No fake urgency, fake reviews, fake brands or real brand logos.
7. No app-like features such as wishlists, Instagram feeds or countdowns.
8. All text comes from locales: storefront text from `locales/*.json`, editor text from `t:` keys in `*.schema.json`.
