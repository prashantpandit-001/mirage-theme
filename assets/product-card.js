/**
 * <product-card>: the shared product card's interactive parts.
 * - Image gallery: arrows on devices with a mouse, swipe and dots on touch screens.
 *   Images after the first wait in a <template> and are inserted when the card is
 *   hovered, focused or touched, and on touch screens when it nears the viewport.
 * - Color swatches: hovering previews a color, a click selects it. The image shows the
 *   color's images and the card links gain ?variant=. Colors without images change nothing.
 * - Size bar: each size is a submit button for the matching variant (for the shown color).
 *   A click adds it through the Ajax Cart API and fires the shared cart events, so the
 *   cart drawer opens (or only the cart count updates, per the theme setting). Only the
 *   clicked button is disabled while it runs; a failure shows as plain text under the bar.
 *   Without JavaScript the form posts to /cart/add.
 * The element sets itself up whenever it connects, so section re-renders, filtering,
 * recommendations and the theme editor need no extra code.
 */
import { announce, config, postJSON, prefersReducedMotion, t } from '@theme/utils';

const MOUSE = window.matchMedia('(hover: hover) and (pointer: fine)');
let uid = 0;

/** @typedef {[number, boolean, string[], number]} VariantRow  id, available, options, featured media position */

class ProductCard extends HTMLElement {
  connectedCallback() {
    this.abort = new AbortController();
    const { signal } = this.abort;

    this.track = /** @type {HTMLElement|null} */ (this.querySelector('[data-card-track]'));
    this.template = /** @type {HTMLTemplateElement|null} */ (this.querySelector('template[data-card-slides]'));
    this.prevButton = /** @type {HTMLButtonElement|null} */ (this.querySelector('[data-card-prev]'));
    this.nextButton = /** @type {HTMLButtonElement|null} */ (this.querySelector('[data-card-next]'));
    this.dots = this.querySelector('[data-card-dots]');
    this.swatches = this.querySelector('[data-card-swatches]');
    this.sizeBar = /** @type {HTMLFormElement|null} */ (this.querySelector('[data-card-size-bar]'));
    this.link = /** @type {HTMLAnchorElement|null} */ (this.querySelector('[data-card-link]'));
    this.productUrl = this.link ? this.link.pathname : '';
    this.gallery = Boolean(this.prevButton && this.track);
    /** @type {string|null} Selected color. */
    this.color = null;
    /** @type {string|null} Color whose images are shown (differs from `color` during a hover preview). */
    this.shownColor = null;
    this.index = 0;
    this.data = this.readData();

    if (this.template) {
      const load = () => this.loadSlides();
      for (const type of ['pointerenter', 'focusin', 'touchstart']) {
        this.addEventListener(type, load, { signal, once: true, passive: true });
      }
      // Touch screens have no hover, so the gallery loads its images near the viewport, ready to swipe.
      if (this.gallery && !MOUSE.matches && 'IntersectionObserver' in window) {
        this.observer = new IntersectionObserver(
          (entries) => {
            if (entries.some((entry) => entry.isIntersecting)) load();
          },
          { rootMargin: '200px 0px' }
        );
        this.observer.observe(this);
      }
    }

    if (this.gallery && this.track) {
      this.track.id ||= `CardTrack-${++uid}`;
      [this.prevButton, this.nextButton].forEach((button) => button?.setAttribute('aria-controls', this.track.id));
      this.prevButton?.addEventListener('click', () => this.go(this.index - 1), { signal });
      this.nextButton?.addEventListener('click', () => this.go(this.index + 1), { signal });
      this.track.addEventListener('scroll', () => this.onScroll(), { signal, passive: true });
      this.updateGallery();
    }

    if (this.swatches) {
      this.swatches.addEventListener('click', (event) => this.onSwatchClick(event), { signal });
      this.swatches.addEventListener('pointerover', (event) => this.onSwatchHover(event), { signal, passive: true });
      this.swatches.addEventListener('pointerleave', () => this.showColor(this.color), { signal, passive: true });
    }

    this.sizeBar?.addEventListener('submit', (event) => this.onSizeSubmit(event), { signal });
  }

  disconnectedCallback() {
    this.abort?.abort();
    this.observer?.disconnect();
  }

  /** @returns {{ color: number|null, size: number|null, variants: VariantRow[] }|null} */
  readData() {
    const script = this.querySelector('script[data-card-data]');
    if (!script) return null;
    try {
      return JSON.parse(script.textContent || '');
    } catch {
      return null;
    }
  }

  /** All slides in the track, in product order. @returns {HTMLElement[]} */
  get slides() {
    return this.track ? [...this.track.querySelectorAll('.card__slide')] : [];
  }

  /** Slides not filtered out by the shown color. */
  get visibleSlides() {
    return this.slides.filter((slide) => !slide.hidden);
  }

  /** Moves the waiting images from the template into the track (once). */
  loadSlides() {
    if (!this.template || !this.track) return;
    this.track.append(this.template.content.cloneNode(true));
    this.template.remove();
    this.template = null;
    this.observer?.disconnect();
    if (this.variantUrl) this.setLinks(this.variantUrl);
    this.updateGallery();
  }

  /* ---------- Gallery ---------- */

  /** @param {number} index */
  go(index) {
    this.loadSlides();
    const slides = this.visibleSlides;
    if (!this.track || !slides.length) return;
    const target = Math.max(0, Math.min(index, slides.length - 1));
    // Fetch the image now rather than when it scrolls in.
    slides.slice(target, target + 2).forEach((slide) => slide.querySelector('img')?.setAttribute('loading', 'eager'));
    const direction = getComputedStyle(this.track).direction === 'rtl' ? -1 : 1;
    this.track.scrollTo({
      left: direction * target * this.track.clientWidth,
      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
    });
    this.index = target;
    this.updateGallery();
  }

  onScroll() {
    if (this.scrollFrame) return;
    this.scrollFrame = requestAnimationFrame(() => {
      this.scrollFrame = 0;
      if (!this.track) return;
      const index = Math.round(Math.abs(this.track.scrollLeft) / Math.max(this.track.clientWidth, 1));
      if (index !== this.index) {
        this.index = index;
        this.updateGallery();
      }
    });
  }

  /** Syncs arrows and dots with the current image and the number of images shown. */
  updateGallery() {
    if (!this.gallery) return;
    // Until the template is inserted, its slides still count.
    const pending = this.template ? this.template.content.querySelectorAll('.card__slide').length : 0;
    const count = this.visibleSlides.length + pending;
    this.toggleAttribute('data-single', count < 2);
    if (this.prevButton) this.prevButton.disabled = this.index <= 0;
    if (this.nextButton) this.nextButton.disabled = this.index >= count - 1;
    if (this.dots) {
      if (this.dots.children.length !== count) {
        this.dots.replaceChildren(
          ...Array.from({ length: count }, () => Object.assign(document.createElement('span'), { className: 'card__dot' }))
        );
      }
      [...this.dots.children].forEach((dot, i) => dot.classList.toggle('is-active', i === this.index));
    }
  }

  /* ---------- Colors ---------- */

  /** @param {Event} event */
  onSwatchClick(event) {
    const button = /** @type {HTMLElement} */ (event.target).closest('[data-color]');
    if (!(button instanceof HTMLButtonElement)) return;
    const color = button.dataset.color || '';
    const same = this.color === color;
    this.color = same ? null : color;
    this.swatches?.querySelectorAll('[data-color]').forEach((swatch) => {
      swatch.setAttribute('aria-pressed', String(!same && swatch === button));
    });
    this.showColor(this.color);
    const variant = this.color ? this.variantFor(this.color) : null;
    this.setLinks(variant ? `${this.productUrl}?variant=${variant[0]}` : this.productUrl);
    this.updateSizes();
  }

  /** Previews a color while the mouse is over its swatch. @param {PointerEvent} event */
  onSwatchHover(event) {
    if (event.pointerType !== 'mouse') return;
    const button = /** @type {HTMLElement} */ (event.target).closest('[data-color]');
    if (button instanceof HTMLElement) this.showColor(button.dataset.color || null);
  }

  /**
   * First available variant with this color, else the first with it.
   * @param {string} color
   * @returns {VariantRow|null}
   */
  variantFor(color) {
    const { variants = [], color: index = null } = this.data || {};
    if (index === null) return null;
    const matches = variants.filter((variant) => variant[2][index] === color);
    return matches.find((variant) => variant[1]) || matches[0] || null;
  }

  /**
   * The slides that belong to a color: from its variants' featured image up to the
   * next color's first image. Null when the color has no image of its own.
   * @param {string} color
   */
  slidesFor(color) {
    const { variants = [], color: index = null } = this.data || {};
    if (index === null) return null;
    const starts = new Map();
    for (const [, , options, position] of variants) {
      if (position > 0 && !starts.has(options[index])) starts.set(options[index], position);
    }
    const start = starts.get(color);
    if (!start) return null;
    const end = Math.min(...[...starts.values()].filter((position) => position > start), Infinity);
    const slides = this.slides.filter((slide) => {
      const position = Number(slide.dataset.position);
      return position >= start && position < end;
    });
    return slides.length ? slides : null;
  }

  /** Shows a color's images, or every image when `color` is null. @param {string|null} color */
  showColor(color) {
    if (!this.track || color === this.shownColor) return;
    if (color) this.loadSlides();
    const group = color ? this.slidesFor(color) : null;
    // A color without its own images leaves the image as it is.
    if (color && !group) return;
    this.shownColor = color;
    const shown = group ? (this.gallery ? group : group.slice(0, 1)) : this.slides;
    this.slides.forEach((slide) => {
      slide.hidden = !shown.includes(slide);
    });
    shown.slice(0, 1).forEach((slide) => slide.querySelector('img')?.setAttribute('loading', 'eager'));
    this.classList.toggle('is-color-shown', Boolean(group));
    this.track.scrollTo({ left: 0, behavior: 'auto' });
    this.index = 0;
    this.updateGallery();
  }

  /** @param {string} url */
  setLinks(url) {
    this.variantUrl = url;
    if (this.link) this.link.href = url;
    this.slides.forEach((slide) => slide.setAttribute('href', url));
    this.querySelectorAll('[data-product-url]').forEach((button) => {
      /** @type {HTMLElement} */ (button).dataset.productUrl = url;
    });
  }

  /* ---------- Size bar ---------- */

  /** Points each size button at the variant for the selected color. */
  updateSizes() {
    if (!this.sizeBar || !this.data || this.data.size === null) return;
    const { variants, size: sizeIndex, color: colorIndex } = this.data;
    const color = this.color ?? (colorIndex !== null ? this.initialColor() : null);
    this.sizeBar.querySelectorAll('button[data-size]').forEach((element) => {
      const button = /** @type {HTMLButtonElement} */ (element);
      const size = button.dataset.size;
      const matches = variants.filter(
        (variant) => variant[2][sizeIndex] === size && (color === null || colorIndex === null || variant[2][colorIndex] === color)
      );
      const variant = matches.find((row) => row[1]) || matches[0];
      button.value = variant ? String(variant[0]) : '';
      button.disabled = !variant || !variant[1];
      button.setAttribute('aria-label', t(button.disabled ? 'card_size_sold_out' : 'card_add_size', { size: size || '' }));
    });
  }

  /** The color the server rendered the size bar for (first available variant). */
  initialColor() {
    const { variants = [], color } = this.data || {};
    if (color === null || color === undefined) return null;
    const variant = variants.find((row) => row[1]) || variants[0];
    return variant ? variant[2][color] : null;
  }

  /**
   * Adds the clicked size. While the request runs only that button is blocked; nothing else
   * on the card changes. "Open cart drawer" fires `theme:cart-add` (the drawer opens itself);
   * "Update cart count only" fires just `theme:cart-updated`, which updates the header count.
   * @param {SubmitEvent} event
   */
  async onSizeSubmit(event) {
    // Stop here so a surrounding form handler (collection filtering) never sees this submit.
    event.preventDefault();
    event.stopPropagation();
    const button = event.submitter;
    const form = this.sizeBar;
    if (!(button instanceof HTMLButtonElement) || !form || button.disabled || !button.value || this.adding) return;

    // Blocks the button without the sold-out look (sold-out sizes are the :disabled ones).
    this.adding = true;
    button.setAttribute('aria-disabled', 'true');
    const error = /** @type {HTMLElement|null} */ (form.querySelector('[data-card-size-error]'));
    if (error) error.hidden = true;

    const body = new FormData();
    body.append('id', button.value);
    body.append('quantity', '1');
    const sectionIds = [...(config.cartSections || [])];
    if (sectionIds.length) {
      body.append('sections', sectionIds.join(','));
      body.append('sections_url', window.location.pathname);
    }

    try {
      const item = await postJSON(`${config.routes.cartAdd}.js`, body);
      const cart = await fetch(`${config.routes.cart}.js`).then((response) => response.json());
      if (form.dataset.afterAdd === 'count') {
        // The drawer stays closed; it refreshes its contents for the next time it opens.
        document.dispatchEvent(new CustomEvent('theme:cart-refresh'));
      } else {
        document.dispatchEvent(
          new CustomEvent('theme:cart-add', { cancelable: true, detail: { item, sections: item.sections, source: this, opener: button } })
        );
      }
      document.dispatchEvent(
        new CustomEvent('theme:cart-updated', { detail: { cart, itemCount: cart.item_count, sections: item.sections, source: this } })
      );
      announce(t('added_to_cart'));
    } catch (failure) {
      const message = /** @type {Error} */ (failure).message || t('error_generic');
      if (error) {
        error.textContent = message;
        error.hidden = false;
      }
      announce(message);
    } finally {
      this.adding = false;
      button.removeAttribute('aria-disabled');
    }
  }
}

if (!customElements.get('product-card')) customElements.define('product-card', ProductCard);
