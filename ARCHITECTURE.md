# Rajputana — architecture plan

## 1. Folder structure

```
assets/        base.css (critical), component CSS, ES module JS, SVG icons
blocks/        theme blocks (product info blocks, text, button, group, accordion, custom liquid…)
config/        settings_schema.json, settings_data.json (presets: Rajputana, Udaipur)
layout/        theme.liquid, password.liquid
listings/      per-preset templates and section groups (Theme Store multi-preset format)
  rajputana/templates/*.json  rajputana/sections/*.json
  udaipur/templates/*.json    udaipur/sections/*.json
locales/       en.default.json (storefront), en.default.schema.json (editor)
sections/      sections + header-group.json / footer-group.json / overlay-group.json
snippets/      shared partials (product-card, price, icon, image, facets, cart-items…)
templates/     JSON templates (default = Rajputana preset), gift_card.liquid, customers/*
```

## 2. CSS variable system

Tokens are rendered in `snippets/css-variables.liquid` from theme settings.

| Layer | Variables |
| --- | --- |
| Typography | `--font-heading-family/weight/style`, `--font-body-family/weight/style`, `--font-heading-scale`, `--font-body-scale`, `--heading-letter-spacing`, `--heading-text-transform` |
| Layout | `--page-width`, `--page-margin`, `--section-space`, `--grid-gap`, `--radius-button`, `--radius-input`, `--radius-card` |
| Color (per scheme) | `--color-background`, `--color-foreground`, `--color-muted`, `--color-accent`, `--color-button`, `--color-button-text`, `--color-secondary-button`, `--color-border`, `--color-badge-sale`, `--color-badge-text` |
| Art direction | `--media-mask` (arch / soft / none), `--motion-duration` (lively 0.35s / slow 0.9s), `--divider-pattern` |

Color schemes use Shopify's `color_scheme_group`; every section has a `color_scheme` setting and outputs `class="color-{{ section.settings.color_scheme }}"`.

Art direction is driven by theme settings, not by duplicated code:
- `media_shape`: `arch` (jharokha mask), `soft` (rounded), `square`.
- `card_style`: `editorial` (hover image swap, overlaid badges, quick add) or `minimal` (text below, size list on hover).
- `divider_style`: `block_print` (repeating SVG motif) or `hairline`.
- `motion_style`: `lively`, `slow`, `none`.
- Header section `layout`: `center_mega` (centered logo, mega menu with image tiles) or `left_drawer` (left logo, minimal links, slide-in drawer).

## 3. JS strategy

- No dependencies. Custom elements in ES modules, wired through one import map in `theme.liquid`.
- `assets/theme.js` (global, ~4 KB): `window.Theme` config, `<dialog>` helpers (`modal-opener`, `theme-dialog`), cart count live region.
- `assets/utils.js`: `debounce`, `fetchSections` (Section Rendering API), `trapFocus` fallback, `announce`.
- Each section loads only its own module via `<script src="…" type="module" defer>`:
  `header.js`, `cart.js`, `product-form.js`, `variant-picker.js`, `media-gallery.js`, `facets.js`, `predictive-search.js`,
  `quick-add.js`, `recently-viewed.js`, `recommendations.js`, `lookbook.js`, `slider.js`, `marquee.js`, `deferred-media.js`.
- Below-the-fold features start on `IntersectionObserver` (recommendations, recently viewed) or user interaction (quick add, search).
- Budget: < 50 KB JS on first load of any template (uncompressed source).

## 4. Performance plan

- One critical stylesheet (`base.css`) preloaded; section CSS loaded inside the section, so pages pay only for what they render.
- Only the primary body font is preloaded; heading font uses `font_display: swap`.
- LCP: first section's first image is eager and high priority; everything else lazy; all images carry width/height.
- Header and announcement bar reserve height through CSS variables; no CLS from injected banners.

## 5. Design tokens

### Rajputana preset (Jaipur art direction)
| Token | Value | Use |
| --- | --- | --- |
| Cream | `#FBF3E8` | Background |
| Deep maroon ink | `#3A1418` | Text (14.8:1 on cream) |
| Terracotta | `#9A3B26` | Buttons, links (6.3:1 on cream) |
| Rose | `#F4D6CF` | Alt background |
| Maroon | `#5A1A22` | Inverse background |
| Saffron | `#F2B544` | Accent on maroon (7.1:1) |
| Heading font | Playfair Display 600 (`playfair_display_n6`) | Display serif |
| Body font | DM Sans 400 (`dm_sans_n4`) | Clean sans |
| Media | Arch mask | Jharokha windows |
| Grid | 4 columns, 16px gap | Dense |
| Motion | 0.35s | Lively |

### Udaipur preset
| Token | Value | Use |
| --- | --- | --- |
| Marble | `#F7F6F2` | Background |
| Charcoal | `#2B2B2E` | Text (13:1) |
| Indigo | `#1F2A44` | Buttons, inverse background |
| Lake teal | `#1E4D57` | Alt inverse background |
| Soft gold | `#C9A96E` | Accent on indigo (6.4:1); decorative only on light |
| Sand | `#EDE6D8` | Alt light background |
| Heading font | Cormorant 400 (`cormorant_n4`) | Thin, luxurious |
| Body font | Jost 300 (`jost_n3`) | Thin geometric |
| Media | Square, full bleed | |
| Grid | 3 columns, 32px gap, asymmetric splits | Airy |
| Motion | 0.9s fades | Slow |

## 6. Structural differences between presets

| Area | Rajputana (Jaipur) | Udaipur |
| --- | --- | --- |
| Header | Centered logo, mega menu with image tiles, marquee announcement | Left logo, minimal inline links, slide-in drawer menu, static announcement |
| Home order | Marquee → arched hero → collection list (arches) → featured collection (4 col) → lookbook → block-print divider → testimonials → image with text → newsletter | Full-bleed hero → rich text (large whitespace) → asymmetric image with text → featured collection (3 col) → video → multicolumn → lookbook → newsletter |
| Product card | Image swap on hover, badges overlaid, quick add button | Text below, no overlay, available sizes revealed on hover |
| Product page | Gallery grid with thumbnails left, dense info stack | Stacked full-width media, sticky narrow info column |
| Collection | Horizontal filter bar, 4 columns | Filter drawer, 3 columns |
| Footer | Multi-column with block-print band | Minimal centered footer |
