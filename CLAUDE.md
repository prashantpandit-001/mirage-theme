# CLAUDE.md — Rajputana theme rules

These rules apply to every change in this repository. Read them before editing.

## Project
- Shopify Online Store 2.0 theme "Rajputana", built for the Shopify Theme Store.
- Base: Shopify Skeleton Theme only. All other code is original.
- Two presets that differ in structure: **Rajputana** (Jaipur art direction: bold, editorial) and **Udaipur** (calm, airy, luxurious).
  The Theme Store requires one preset to carry the theme name, so the Jaipur direction ships as the "Rajputana" preset.
- Source of truth for compliance: `REQUIREMENTS-CHECKLIST.md`. Architecture: `ARCHITECTURE.md`.

## Hard rules
1. 100% original code. Never copy from Dawn, Horizon, Impulse, Prestige or any other theme.
2. No designer credits, personal links, affiliate links or marketing material in theme files.
3. No jQuery or heavy libraries. Vanilla JS, custom elements, ES modules, import map, Section Rendering API.
   Load JS only in the sections that need it (`<script type="module">` inside the section).
4. All user-facing text comes from `locales/*.json` (storefront) and `locales/*.schema.json` (editor, `t:` keys).
   No hard-coded strings in Liquid or JS. JS reads strings from `window.Theme.strings` (rendered from locales).
5. `shopify theme check` must pass with 0 errors and 0 warnings before every commit.
6. No fake reviews, fake urgency, fake brands, or real brand logos.
7. No secrets, tokens or `.env` files.
8. Settings copy: sentence case, American English, no ampersands, Theme Store terminology
   (heading, subheading, slideshow, home page, signup, main menu, footer menu, social media icons).

## Code conventions
- CSS: native CSS only (no Sass). Global tokens in `snippets/css-variables.liquid`; base styles in `assets/base.css`;
  component/section CSS in `assets/<name>.css`, loaded by the section that renders it.
- Animations use `transform`/`opacity` only and are disabled under `prefers-reduced-motion: reduce`.
- Images: `image_url` + `image_tag` with `widths`, `sizes`, width/height. Only the LCP image gets
  `loading: 'eager'` and `fetchpriority: 'high'` (use `section.index == 1` logic); everything else is lazy.
- Accessibility: WCAG 2.1 AA. Native `<dialog>` for drawers/modals with focus restore, `aria-live` regions,
  visible `:focus-visible`, 44px touch targets, labelled controls.
- JS files are unminified ES modules in `assets/`, mapped through the import map in `layout/theme.liquid`.

## Git
- Branch `feature/rajputana-theme`; never commit to `main`.
- Conventional Commits (`feat:`, `fix:`, `perf:`, `a11y:`, `docs:`, `chore:`, `refactor:`, `style:`).
- Run theme check before each commit. Push at the end of each phase.
- Do not change git config or remotes.
