/**
 * <media-viewer>: product media with a native scroll-snap track.
 * - Thumbnails (rail layout) or dots ([data-thumb] buttons) and a slide counter. The thumbnail list
 *   scrolls on its own; an edge with more thumbnails behind it is marked data-more-before /
 *   data-more-after for the CSS fade, and the active thumbnail is kept in view.
 * - Shows the selected variant's media on `theme:variant-change`
 * - Registers 3D models with Shopify XR for the "View in your space" button
 * - Full-screen lightbox in a native <dialog> (focus is trapped by showModal and restored on close)
 * - Pauses videos that scroll out of view
 * Video and 3D models are handled by <poster-media>.
 */
import '@theme/deferred-media';
import { prefersReducedMotion } from '@theme/utils';

class MediaViewer extends HTMLElement {
  connectedCallback() {
    this.setupXR();
    this.track = this.querySelector('.gallery__track');
    if (!this.track) return;
    this.abort = new AbortController();
    const { signal } = this.abort;

    this.querySelectorAll('[data-thumb]').forEach((thumb) => {
      thumb.addEventListener('click', () => this.goTo(Number(thumb.getAttribute('data-thumb'))), { signal });
    });

    this.thumbs = /** @type {HTMLElement | null} */ (this.querySelector('[data-thumbs]'));
    if (this.thumbs) {
      this.thumbs.addEventListener('scroll', () => this.updateHints(), { passive: true, signal });
      this.resizer = new ResizeObserver(() => this.updateHints());
      this.resizer.observe(this.thumbs);
    }

    this.querySelectorAll('[data-zoom]').forEach((button) => {
      button.addEventListener('click', () => this.openLightbox(Number(button.getAttribute('data-zoom')), button), { signal });
    });

    document.addEventListener(
      'theme:variant-change',
      (event) => {
        const detail = /** @type {CustomEvent} */ (event).detail;
        if (detail?.sectionId !== this.dataset.section) return;
        const mediaId = detail.variant?.featured_media?.id;
        if (mediaId) this.showMedia(String(mediaId));
      },
      { signal }
    );

    this.observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) this.setActive(Number(entry.target.getAttribute('data-index')));
          else entry.target.querySelectorAll('video').forEach((video) => video.pause());
        });
      },
      { threshold: 0.6 }
    );
    this.slides.forEach((slide) => this.observer?.observe(slide));
  }

  /** Registers 3D models with Shopify XR so "View in your space" works on AR-capable devices. */
  setupXR() {
    const data = this.querySelector('[data-xr-models]');
    const shopify = /** @type {any} */ (window).Shopify;
    if (!data || !shopify?.loadFeatures) return;
    shopify.loadFeatures([
      {
        name: 'shopify-xr',
        version: '1.0',
        onLoad: (/** @type {unknown} */ errors) => {
          const xr = /** @type {any} */ (window).ShopifyXR;
          if (errors || !xr) return;
          try {
            xr.addModels(JSON.parse(data.textContent || '[]'));
            xr.setupXRElements();
          } catch {
            // AR stays unavailable; the 3D viewer still works.
          }
        },
      },
    ]);
  }

  disconnectedCallback() {
    this.abort?.abort();
    this.observer?.disconnect();
    this.resizer?.disconnect();
  }

  /** Marks the thumbnail list's edges that have more thumbnails behind them. */
  updateHints() {
    const list = this.thumbs;
    if (!list) return;
    const vertical = list.scrollHeight > list.clientHeight + 1;
    const position = vertical ? list.scrollTop : Math.abs(list.scrollLeft);
    const room = vertical ? list.scrollHeight - list.clientHeight : list.scrollWidth - list.clientWidth;
    list.toggleAttribute('data-more-before', position > 1);
    list.toggleAttribute('data-more-after', room - position > 1);
  }

  /** Scrolls the thumbnail list (never the page) so the active thumbnail is fully visible. @param {Element} thumb */
  revealThumb(thumb) {
    const list = this.thumbs;
    if (!list) return;
    const box = list.getBoundingClientRect();
    const item = thumb.getBoundingClientRect();
    const top = item.top < box.top ? item.top - box.top : Math.max(0, item.bottom - box.bottom);
    const left = item.left < box.left ? item.left - box.left : Math.max(0, item.right - box.right);
    if (top || left) list.scrollBy({ top, left, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  }

  /** @returns {HTMLElement[]} */
  get slides() {
    return /** @type {HTMLElement[]} */ ([...(this.track?.children || [])]);
  }

  get isSwipe() {
    return !!this.track && this.track.scrollWidth > this.track.clientWidth + 1;
  }

  /** @param {number} index */
  goTo(index) {
    const slide = this.slides.find((element) => Number(element.getAttribute('data-index')) === index);
    if (!slide || !this.track) return;
    const behavior = prefersReducedMotion() ? 'auto' : 'smooth';
    if (this.isSwipe) {
      const offset = slide.getBoundingClientRect().left - this.track.getBoundingClientRect().left;
      this.track.scrollBy({ left: offset, behavior });
    } else {
      slide.scrollIntoView({ block: 'nearest', behavior });
    }
    this.setActive(index);
  }

  /** @param {string} mediaId */
  showMedia(mediaId) {
    const slide = this.slides.find((element) => element.getAttribute('data-media-id') === mediaId);
    if (!slide || !this.track) return;
    if (this.isSwipe) {
      this.goTo(Number(slide.getAttribute('data-index')));
    } else if (slide !== this.track.firstElementChild) {
      // Stacked layout: bring the variant image to the top instead of scrolling the page.
      this.track.prepend(slide);
    }
  }

  /** @param {number} index */
  setActive(index) {
    if (this.activeIndex === index) return;
    this.activeIndex = index;
    this.slides.forEach((slide) => slide.classList.toggle('is-active', Number(slide.getAttribute('data-index')) === index));
    this.querySelectorAll('[data-thumb]').forEach((thumb) => {
      if (Number(thumb.getAttribute('data-thumb')) !== index) thumb.removeAttribute('aria-current');
      else {
        thumb.setAttribute('aria-current', 'true');
        if (this.thumbs?.contains(thumb) && this.thumbs.offsetParent) this.revealThumb(thumb);
      }
    });
    const counter = this.querySelector('[data-gallery-current]');
    if (counter) counter.textContent = String(index + 1);
  }

  /**
   * @param {number} index
   * @param {Element} opener
   */
  openLightbox(index, opener) {
    const id = this.dataset.lightbox;
    if (!id) return;
    window.Theme?.openDialog?.(id, opener);
    const dialog = document.getElementById(id);
    const item = dialog?.querySelector(`[data-index="${index}"]`);
    item?.scrollIntoView({ block: 'start' });
  }
}

if (!customElements.get('media-viewer')) customElements.define('media-viewer', MediaViewer);
