# Handoff — Jaipur theme

Updated 2026-12-12. Read with CLAUDE.md (rules), ARCHITECTURE.md (structure) and
REQUIREMENTS-CHECKLIST.md (Theme Store compliance).

## Current status
Code complete for version 1.0.0 and in final review on the unpublished test theme #190496374877.
`main` is clean, theme check shows 0 errors and 0 warnings, and `shopify theme package` builds
`Jaipur-1.0.0.zip` with both presets (Jaipur, Udaipur).

Recent work (2026-12-10 to 2026-12-12):
- Split banner width split, collection list info position, announcement timer separators and
  button style, image with text full width, product gallery gap settings.
- Header: Island sticky style, menu truly centered in every layout (equal side columns), focus in
  the sticky header no longer scrolls the page to the top.
- Final wrap-up: Multicolumn trimmed to 40 settings (default carousel arrows), cart discount code
  field removed (app-like under the Theme Store rules), files and classes renamed to our own
  component names (see CLAUDE.md, Naming).

## Known bugs and gaps
- Header, "Logo left" with text actions and the country selector: the menu wraps to two lines
  around 990 to 1024px wide (more often inside the island). It never overlaps.
- Not tested: the theme editor, the test theme storefront (password), Safari, Firefox, real phones,
  a cart with items (no form posts allowed in tests), mega menus with real submenus (the dev store
  menus have none), the island blur over real images, Shopify-hosted background video.
- Product page: an empty block can leave a gap; the sticky bar and Shopify's cookie banner can overlap.
- Lighthouse has not been run. `theme_info` documentation and support URLs are placeholders.
- The test theme keeps old copies of renamed files (pushes use `--nodelete`) and old saved values
  for removed settings. Nothing renders them. Its admin name is still the old working name.
- The dev store has only Availability and Price filters.

## Next 5 tasks (in order)
1. Owner review on the test theme and in the editor: header island and centering, cart, product
   page, and every renamed component (buy form, option picker, gallery, stepper, cards).
2. Run Lighthouse on home, product and collection, mobile and desktop, with real photos. Fix
   anything below performance 60 or accessibility 90 (checklist 6.1, 6.2).
3. Publish documentation (with FAQ) and a support contact form; put both URLs in `theme_info`.
4. Build one demo store per preset (client transfer store, test payments, real photos, menus with
   submenus); take screenshots and prepare highlights and taglines (checklist B.1 to B.16).
5. Cross-browser and device pass (Safari, Firefox, iOS, Android, RTL, cart with items), then
   release notes and submission.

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

# Package for submission (writes the ZIP to the current folder; move it out of the repo)
shopify theme package
```

## Standing rules
1. Original code only: Skeleton base plus our own work. Never copy or name other themes.
2. Work on `main` only. Never force-push or rewrite history.
3. Push to the unpublished test theme #190496374877 only, code files only. Never `--live`.
4. `shopify theme check` must show 0 errors and 0 warnings before every commit.
5. Use Conventional Commits (`feat:`, `fix:`, `refactor:`, `docs:` ...).
6. No fake urgency, fake reviews, fake brands or real brand logos.
7. No app-like features such as wishlists, Instagram feeds or cart discount code fields.
8. All text comes from locales (`locales/*.json` and `t:` keys in `*.schema.json`).
