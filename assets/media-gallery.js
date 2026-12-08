/**
 * <media-viewer>: product media with a native scroll-snap track.
 * - Thumbnails (rail layout) or dots ([data-thumb] buttons) and a slide counter. The thumbnail list
 *   scrolls on its own; an edge with more thumbnails behind it is marked data-more-before /
 *   data-more-after for the CSS fade, and the active thumbnail is kept in view.
 * - Previous and next arrows ([data-gallery-prev] / [data-gallery-next]) and the arrow keys on the
 *   focused track. Without data-loop the arrows are disabled at either end.
 * - Hover zoom for mouse users (data-zoom-level): the image grows inside its frame and follows
 *   the pointer; its sizes attribute is raised on the first hover, so the browser fetches a
 *   sharper file only then.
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

    this.loop = this.hasAttribute('data-loop');
    this.prev = /** @type {HTMLButtonElement | null} */ (this.querySelector('[data-gallery-prev]'));
    this.next = /** @type {HTMLButtonElement | null} */ (this.querySelector('[data-gallery-next]'));
    this.prev?.addEventListener('click', () => this.step(-1), { signal });
    this.next?.addEventListener('click', () => this.step(1), { signal });
    this.track.addEventListener('keydown', (event) => {
      if ((event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') || !this.isSwipe) return;
      event.preventDefault();
      const rtl = getComputedStyle(this).direction === 'rtl';
      this.step((event.key === 'ArrowRight') !== rtl ? 1 : -1);
    }, { signal });
    this.setupZoom(signal);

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
          // A slide on its way out still "intersects"; only one mostly in view becomes active.
          if (entry.intersectionRatio >= 0.6) this.setActive(Number(entry.target.getAttribute('data-index')));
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

  /** @param {number} delta 1 for next, -1 for previous */
  step(delta) {
    const count = this.slides.length;
    if (!count) return;
    let index = (this.activeIndex ?? 0) + delta;
    if (this.loop) index = (index + count) % count;
    this.goTo(Math.max(0, Math.min(count - 1, index)));
  }

  /** Hover zoom for a fine pointer; never on touch screens or under reduced motion. @param {AbortSignal} signal */
  setupZoom(signal) {
    const level = Number(this.dataset.zoomLevel);
    if (!(level > 1) || prefersReducedMotion() || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    this.style.setProperty('--zoom-scale', String(level));
    for (const slide of this.slides) {
      const frame = slide.querySelector('.gallery__media');
      const image = frame?.querySelector('img');
      if (slide.dataset.mediaType !== 'image' || !frame || !image) continue;
      let pending = 0;
      /** @param {PointerEvent} event */
      const follow = (event) => {
        cancelAnimationFrame(pending);
        pending = requestAnimationFrame(() => {
          const box = frame.getBoundingClientRect();
          const x = Math.min(1, Math.max(0, (event.clientX - box.left) / box.width));
          const y = Math.min(1, Math.max(0, (event.clientY - box.top) / box.height));
          image.style.setProperty('--zoom-x', `${((0.5 - x) * (level - 1) * 100).toFixed(2)}%`);
          image.style.setProperty('--zoom-y', `${((0.5 - y) * (level - 1) * 100).toFixed(2)}%`);
        });
      };
      slide.addEventListener('pointerenter', (event) => {
        if (event.pointerType !== 'mouse') return;
        if (!image.hasAttribute('data-zoom-ready')) {
          image.setAttribute('data-zoom-ready', '');
          image.sizes = `${Math.ceil(frame.getBoundingClientRect().width * level)}px`;
        }
        follow(event);
        slide.classList.add('is-zooming');
      }, { signal });
      slide.addEventListener('pointermove', (event) => {
        if (event.pointerType === 'mouse') follow(event);
      }, { passive: true, signal });
      slide.addEventListener('pointerleave', () => {
        cancelAnimationFrame(pending);
        slide.classList.remove('is-zooming');
      }, { signal });
    }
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
    if (this.prev && this.next && !this.loop) {
      const focused = document.activeElement;
      this.prev.disabled = index <= 0;
      this.next.disabled = index >= this.slides.length - 1;
      // Focus would fall to the page when the focused arrow turns disabled; keep it on the other one.
      if (focused === this.prev && this.prev.disabled) this.next.focus();
      if (focused === this.next && this.next.disabled) this.prev.focus();
    }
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
