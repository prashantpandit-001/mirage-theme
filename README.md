# Jaipur

Jaipur is a Shopify Online Store 2.0 theme for fashion and clothing brands. It ships with two
presets that differ in structure, not only in color:

- **Jaipur** (default preset): bold and editorial. Arch-framed imagery, block-print dividers, a scrolling
  announcement marquee, a centered logo with an image mega menu, and a dense four-column grid.
- **Udaipur**: calm and airy. Full-bleed imagery, asymmetric layouts, thin typography, slow
  fades, a left-aligned logo with a slide-in menu drawer, and minimal product cards.

> Full documentation (setup, sections guide, presets, customization and FAQ) is being written
> and will replace this summary before release.

## Development

```bash
shopify theme dev --store mirage-dev-jtssf8la.myshopify.com
shopify theme check
```

Test pushes go to an unpublished theme only:

```bash
shopify theme push --unpublished --store mirage-dev-jtssf8la.myshopify.com
```

## License

Jaipur is built on Shopify's Skeleton Theme. The Skeleton portions remain under Shopify's license,
reproduced in [LICENSE.md](LICENSE.md).
