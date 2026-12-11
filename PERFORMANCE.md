# Performance and accessibility

Last measured: 2026-12-12.

## Method
- Lighthouse 12.8.2 (default throttling), headless Chrome, one run per page and form factor.
- Target: the local `shopify theme dev` preview (`http://127.0.0.1:9292`) of the dev store. The password page was not bypassed.
- Pages: home `/`, collection `/collections/all`, product `/products/satin-pyjama-set`, cart `/cart` (empty cart).
- Local templates (`templates/index.json`, `collection.json`, `product.json`, header and footer groups) differ from the test theme and were not pushed.

**Local scores are a rough guide only.** The dev server sends files uncompressed over HTTP and adds server delay, so
LCP and the performance score are much worse than on Shopify's CDN. Confirm on the Shopify preview of the test theme.

## Results (before → after)

| Page | Perf | A11y | LCP | CLS | TBT |
|---|---|---|---|---|---|
| Home, mobile | 56 → 58 | 100 → 100 | 11.5 → 10.6 s | 0 → 0 | 181 → 177 ms |
| Home, desktop | 63 → 67 | 100 → 100 | 4.1 → 3.6 s | 0 → 0 | 0 → 0 ms |
| Collection, mobile | 60 → 60 | 100 → 100 | 6.6 → 6.3 s | 0 → 0 | 166 → 192 ms |
| Collection, desktop | 74 → 75 | 100 → 100 | 2.5 → 2.3 s | 0.002 → 0 | 0 → 0 ms |
| Product, mobile | 59 → 58 | 96 → 100 | 8.2 → 8.4 s | 0.001 → 0 | 173 → 99 ms |
| Product, desktop | 70 → 73 | 96 → 100 | 2.9 → 2.5 s | 0 → 0 | 0 → 0 ms |
| Cart, mobile | 81 → 80 | 100 → 100 | 3.5 → 3.7 s | 0.002 → 0 | 129 → 115 ms |
| Cart, desktop | 84 → 85 | 100 → 100 | 1.7 → 1.7 s | 0 → 0 | 0 → 0 ms |

- Best practices: 71 to 75 on most pages, held down by Shopify scripts (see below).
- SEO: 92 to 100. The only failure is a missing meta description, which comes from store content.
- Run-to-run variation on the local server is about ±3 points and ±0.5 s LCP.

## What changed in the theme
- The first two collection cards load eagerly with `fetchpriority="high"` whenever the collection header has no image.
- Template sections from the fourth one onward load their stylesheet without blocking the first paint
  (`snippets/stylesheet.liquid`). The header group, the footer group and the first three sections still block,
  so there is no flash of unstyled content above the fold. Carousels and slider controls re-measure when their
  track resizes, so a late stylesheet cannot leave them in a stale state.
- The heading font face is preloaded next to the body face, only when it is a different file.
- The unbranded "Buy it now" button uses the color scheme's secondary button colors (it was 3.59:1, now passes 4.5:1).

Already in place before this pass:
- One LCP image per page gets `loading="eager"` and `fetchpriority="high"`; all other images are lazy.
- `width` and `height` are set on every image.
- JS is made of ES modules loaded only by the sections that use them.

## Outside the theme's control
- **Dev server:** no text compression, slow server response and no HTTPS. These are the top three opportunities on every page.
- **Shopify scripts:** accelerated checkout and portable wallets (about 240 KB of unused JS on product pages),
  performance kit, analytics, third-party cookies and console errors from `shop.app` framing and blocked CDN requests.
- **Store content and apps:** meta descriptions, image file sizes and any apps the merchant installs.

## Open decisions for the owner
- Lighthouse "font-size" (best practices, mobile): the `--text-xs` token is 11px. Raising it is a design change, so it was left as is.
- Product JS (`buy-form.js`, `option-picker.js`, `media-viewer.js`) is about 34 KB unminified, deferred, loaded only on product templates.
  Shopify compresses it on its CDN. It was not minified, because the theme ships readable source.

## Not measured
- The Shopify preview of the test theme (it is behind the store password).
- A cart with items, real devices and slow real-world networks.
