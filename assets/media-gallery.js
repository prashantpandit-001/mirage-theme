/**
 * <media-viewer>: product media with a native scroll-snap track.
 * - Thumbnail rail (rail layout) and a slide counter
 * - Shows the selected variant's media on `theme:variant-change`
 * - Registers 3D models with Shopify XR for the "View in your space" button
 * - Full-screen lightbox in a native <dialog> (focus is trapped by showModal and restored on close)
 * - Pauses videos that scroll out of view
 * Video and 3D models are handled by <poster-media>.
 */
import '@theme/deferred-media';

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
    const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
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
      if (Number(thumb.getAttribute('data-thumb')) === index) thumb.setAttribute('aria-current', 'true');
      else thumb.removeAttribute('aria-current');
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
