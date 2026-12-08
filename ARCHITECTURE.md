# Jaipur — architecture plan

## 1. Folder structure

```
assets/        base.css (critical), component CSS, ES module JS, SVG icons
blocks/        theme blocks (product info blocks, text, button, group, accordion, custom liquid…)
config/        settings_schema.json, settings_data.json (presets: Jaipur, Udaipur)
layout/        theme.liquid, password.liquid
listings/      per-preset templates and section groups (Theme Store multi-preset format)
  udaipur/templates/*.json    udaipur/sections/*.json   (Jaipur, the default preset, uses the root templates/ and sections/)
locales/       en.default.json (storefront), en.default.schema.json (editor)
sections/      sections + header-group.json / footer-group.json / overlay-group.json
snippets/      shared partials (product-card, price, icon, image, facets, cart-items…)
templates/     JSON templates (default = Jaipur preset), gift_card.liquid, customers/*
```

## 2. CSS variable system

Tokens are rendered in `snippets/css-variables.liquid` from theme settings.

| Layer | Variables |
| --- | --- |
| Typography | `--font-heading-family/weight/style`, `--font-body-family/weight/style`, `--font-heading-scale`, `--font-body-scale`, `--heading-letter-spacing`, `--heading-text-transform` |
| Layout | `--site-width`, `--page-margin`, `--section-space`, `--grid-gap`, `--radius-button`, `--radius-input`, `--radius-card` |
| Color (per scheme) | `--color-background`, `--color-foreground`, `--color-muted`, `--color-accent`, `--color-button`, `--color-button-text`, `--color-secondary-button`, `--color-border`, `--color-badge-sale`, `--color-badge-text` |
| Art direction | `--motion-duration` (lively 0.35s / slow 0.9s); dividers and section borders are 1px lines in the scheme's border color; signup form style (`signup_style`: bordered in Jaipur, underline in Udaipur) styles the one shared `newsletter-form` snippet |

Color schemes use Shopify's `color_scheme_group`; every section has a `color_scheme` setting and outputs `class="color-{{ section.settings.color_scheme }}"`.

Art direction is driven by theme settings, not by duplicated code. Media has square corners in both presets, and dividers are always plain 1px lines.
- `card_style`: `editorial` (hover image swap, overlaid badges, quick add) or `minimal` (text below, size list on hover).
- `motion_style`: `lively`, `slow`, `none`.
- Carousel and slideshow arrows: one button snippet (`arrow-button`) and one stylesheet (`component-arrow-button.css`) serve the featured collection, collection list and slideshow. Each section exposes the same arrow settings (button style, shape, size, icon, background and border colors, border width); `arrow-button-style` writes the color variables.
- Header section `layout`: `center_mega` (centered logo, mega menu with image tiles) or `left_drawer` (left logo, minimal links, slide-in drawer).

## 3. JS strategy

- No dependencies. Custom elements in ES modules, wired through one import map in `theme.liquid`.
- `assets/theme.js` (global, ~4 KB): `window.Theme` config, `<dialog>` helpers (`modal-opener`, `theme-dialog`), cart count live region.
- `assets/utils.js`: `debounce`, `fetchSections` (Section Rendering API), `trapFocus` fallback, `announce`.
- Each section loads only its own module via `<script src="…" type="module" defer>`:
  `header.js`, `cart.js`, `product-form.js`, `variant-picker.js`, `media-gallery.js`, `facets.js`, `predictive-search.js`,
  `quick-add.js`, `product-card.js`, `carousel.js`, `recently-viewed.js`, `recommendations.js`, `lookbook.js`, `slider.js`, `marquee.js`, `deferred-media.js`, `read-more.js`.
- Below-the-fold features start on `IntersectionObserver` (recommendations, recently viewed) or user interaction (quick add, search).
- Budget: < 50 KB JS on first load of any template (uncompressed source).

## 4. Performance plan

- One critical stylesheet (`base.css`) preloaded; section CSS loaded inside the section, so pages pay only for what they render.
- Only the primary body font is preloaded; heading font uses `font_display: swap`.
- LCP: first section's first image is eager and high priority; everything else lazy; all images carry width/height.
- Header and announcement bar reserve height through CSS variables; no CLS from injected banners.

## 5. Design tokens (premium pastel)

All values are color-scheme or theme settings, so merchants can change them.

### Jaipur preset (default) — soft rose, warm
| Scheme | Background | Text | Muted | Accent / CTA | Notes |
| --- | --- | --- | --- | --- | --- |
| 1 Ivory | `#FBF6F1` | `#3A2A2C` (12.6:1) | `#6E5B5D` (5.9:1) | `#9E4A56`, white label 5.9:1 | Default |
| 2 Blush | `#F4DCD6` | `#3A2A2C` | `#6E5B5D` (4.8:1) | `#8A3D49` (5.6:1) | Surface |
| 3 Peach | `#F6D5B8` | `#3A2A2C` | `#644F52` (5.4:1) | `#8A3D49` (5.3:1) | Surface |
| 4 Deep rose | `#9E4A56` | `#FFFFFF` | `#F8E9E6` | white button, rose label | Inverse |
| 5 Plum | `#3A2A2C` | `#FBF6F1` | `#D9C9C5` | dusty pink accent (7.5:1) | Inverse |

Lines `#E6D3CC` and dusty pink `#E8B4B8` are decorative only.
Type: Bodoni Moda 400 headings, DM Sans 400/500 body, scale 1.333, 1px dividers, 2px corners.

### Udaipur — soft lake, cool
| Scheme | Background | Text | Muted | Accent / CTA | Notes |
| --- | --- | --- | --- | --- | --- |
| 1 Pearl | `#FAF9F7` | `#2B3440` (12.0:1) | `#5D6773` (5.5:1) | `#2F4858`, white label 9.6:1 | Default |
| 2 Mist | `#DCE8EE` | `#2B3440` | `#4E5864` (5.8:1) | `#2F4858` (7.7:1) | Surface |
| 3 Sage | `#D5E0D3` | `#2B3440` | `#4E5864` (5.3:1) | `#2F4858` (7.1:1) | Surface |
| 4 Lavender | `#E4DDEF` | `#2B3440` | `#4E5864` (5.5:1) | `#2F4858` (7.3:1) | Surface |
| 5 Lake | `#2F4858` | `#FFFFFF` | `#D6DEE4` | champagne accent (4.8:1) | Inverse |

Lines `#DDE3E6` and champagne `#C9B58A` are decorative only.
Type: Cormorant 300 headings, Jost 400/500 body, Cormorant italic accent, scale 1.2 at 125%, 1px dividers, 0px corners, slow fades.

### Typography tokens
`--text-xs|s|m|l` and `--heading-s|m|l|xl|2xl` are computed in Liquid from base size x ratio^n,
then output as `clamp(mobile, fluid, desktop)` between 375px and 1440px viewports.
Other tokens: `--line-height-heading|body|tight`, `--heading-letter-spacing`,
`--label-letter-spacing`, `--label-text-transform`, `--font-heading|body|accent-*`.

## 6. Structural differences between presets

| Area | Jaipur | Udaipur |
| --- | --- | --- |
| Header | Logo top center, mega menu with image tiles below, marquee announcement | Logo left, menu centered, static announcement |
| Home order | Marquee → full-width hero → collection list (grid) → featured collection (4 col) → lookbook → divider → testimonials → image with text → newsletter | Full-bleed hero → rich text (large whitespace) → asymmetric image with text → featured collection (3 col) → video → multicolumn → lookbook → newsletter |
| Product card | Image swap on hover, badges overlaid, quick add button | Text below, no overlay, available sizes revealed on hover |
| Product page | Gallery grid with thumbnails left, dense info stack | Stacked full-width media, sticky narrow info column |
| Collection | Banner header, filter sidebar, 4 columns, page numbers | Editorial header, filter drawer, 3 columns, load more |
| Footer | 4 columns, top border, Blush scheme, denser preset spacing | Same columns layout on preset tokens: more space and wider gaps, lighter heading weight, wider label tracking, Pearl scheme, no border |
