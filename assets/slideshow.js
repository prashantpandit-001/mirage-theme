/**
 * <slide-show>: full-width slides on a native scroll-snap track (swipe on touch screens),
 * with optional previous/next arrows, pagination (lines, dots or numbers) and autoplay.
 * - Autoplay is off by default. When on, it pauses on hover, on focus inside the slideshow,
 *   while the tab is hidden and through the optional pause button (WCAG 2.2.2), and never
 *   runs under reduced motion. Hiding the pause button does not stop autoplay.
 * - The slides loop, so the arrows are never disabled.
 * - Arrow and pagination changes are announced politely; automatic changes are not.
 * - In the theme editor, selecting a slide block shows that slide and holds the autoplay.
 *   When slides are added, removed or reordered, the pagination, the slide labels and the
 *   controls follow the track.
 */
import { prefersReducedMotion } from '@theme/utils';

class SlideShow extends HTMLElement {
  connectedCallback() {
    this.track = /** @type {HTMLElement | null} */ (this.querySelector('[data-slideshow-track]'));
    if (!this.track) return;
    this.pagination = /** @type {HTMLElement | null} */ (this.querySelector('[data-slideshow-pagination]'));
    this.pauseButton = /** @type {HTMLButtonElement | null} */ (this.querySelector('[data-slideshow-pause]'));
    this.status = this.querySelector('[data-slideshow-status]');
    this.index = 0;
    this.held = false;
    this.paused = false;
    this.abort = new AbortController();
    const { signal } = this.abort;
    this.collect();

    this.querySelector('[data-slideshow-prev]')?.addEventListener('click', () => this.go(this.index - 1, true), { signal });
    this.querySelector('[data-slideshow-next]')?.addEventListener('click', () => this.go(this.index + 1, true), { signal });
    this.pagination?.addEventListener('click', (event) => {
      const dot = /** @type {HTMLElement} */ (event.target).closest('[data-slideshow-dot]');
      if (dot) this.go(this.dots.indexOf(/** @type {HTMLButtonElement} */ (dot)), true);
    }, { signal });

    let frame = 0;
    this.track.addEventListener('scroll', () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => this.update());
    }, { passive: true, signal });

    this.observer = new MutationObserver(() => this.collect());
    this.observer.observe(this.track, { childList: true });

    document.addEventListener('shopify:block:select', (event) => {
      const slide = this.slides.indexOf(/** @type {HTMLElement} */ (event.target));
      if (slide < 0) return;
      this.held = true;
      this.go(slide, false, true);
    }, { signal });
    document.addEventListener('shopify:block:deselect', () => (this.held = false), { signal });

    const interval = Number(this.dataset.interval);
    if (!interval) return;
    if (prefersReducedMotion()) {
      if (this.pauseButton) this.pauseButton.hidden = true;
      return;
    }
    for (const [type, held] of [['pointerenter', true], ['pointerleave', false], ['focusin', true], ['focusout', false]]) {
      this.addEventListener(type, (event) => {
        const next = /** @type {FocusEvent} */ (event).relatedTarget;
        if (type === 'focusout' && next instanceof Node && this.contains(next)) return;
        this.held = /** @type {boolean} */ (held);
      }, { signal });
    }
    this.pauseButton?.addEventListener('click', () => {
      this.paused = !this.paused;
      const label = this.paused ? this.pauseButton?.dataset.labelPlay : this.pauseButton?.dataset.labelPause;
      if (label) this.pauseButton?.setAttribute('aria-label', label);
      this.pauseButton?.classList.toggle('is-paused', this.paused);
    }, { signal });
    this.timer = window.setInterval(() => {
      if (this.held || this.paused || document.hidden || this.slides.length < 2) return;
      this.go(this.index + 1 >= this.slides.length ? 0 : this.index + 1);
    }, interval);
  }

  disconnectedCallback() {
    this.abort?.abort();
    this.observer?.disconnect();
    window.clearInterval(this.timer);
  }

  /** Reads the slides and brings the pagination, labels and controls in line with them. */
  collect() {
    if (!this.track) return;
    this.slides = /** @type {HTMLElement[]} */ ([...this.track.querySelectorAll('[data-slide]')]);
    const count = this.slides.length;
    const fill = (/** @type {string | undefined} */ text, /** @type {number} */ index) =>
      (text || '').replace('[index]', String(index)).replace('[count]', String(count));
    this.slides.forEach((slide, i) => {
      if (this.dataset.slideLabel) slide.setAttribute('aria-label', fill(this.dataset.slideLabel, i + 1));
    });

    if (this.pagination) {
      const dots = [...this.pagination.querySelectorAll('[data-slideshow-dot]')];
      const template = dots[0];
      if (template) {
        while (dots.length < count) {
          const dot = /** @type {HTMLButtonElement} */ (template.cloneNode(true));
          this.pagination.append(dot);
          dots.push(dot);
        }
        while (dots.length > count) dots.pop()?.remove();
      }
      dots.forEach((dot, i) => {
        dot.setAttribute('aria-label', fill(this.pagination?.dataset.label, i + 1));
        const number = dot.querySelector('span');
        if (number) number.textContent = String(i + 1);
      });
    }
    this.dots = /** @type {HTMLButtonElement[]} */ ([...this.querySelectorAll('[data-slideshow-dot]')]);

    for (const part of this.querySelectorAll('[data-slideshow-arrows], [data-slideshow-controls]')) {
      /** @type {HTMLElement} */ (part).hidden = count < 2;
    }
    this.index = Math.min(this.index, Math.max(count - 1, 0));
    this.mark();
  }

  /**
   * @param {number} next
   * @param {boolean} [announce] Announce the new slide (user action)
   * @param {boolean} [instant] Jump without smooth scrolling
   */
  go(next, announce = false, instant = false) {
    if (!this.track || !this.slides.length) return;
    const count = this.slides.length;
    this.index = (next + count) % count;
    const slide = this.slides[this.index];
    const rtl = getComputedStyle(this.track).direction === 'rtl';
    const left = slide.offsetLeft - this.track.offsetLeft;
    this.track.scrollTo({
      left: rtl ? -(this.track.scrollWidth - left - slide.offsetWidth) : left,
      behavior: instant || prefersReducedMotion() ? 'auto' : 'smooth',
    });
    this.mark();
    if (announce && this.status) this.status.textContent = slide.getAttribute('aria-label') || '';
  }

  update() {
    if (!this.track) return;
    const width = this.track.clientWidth || 1;
    this.index = Math.min(this.slides.length - 1, Math.round(Math.abs(this.track.scrollLeft) / width));
    this.mark();
  }

  mark() {
    this.dots?.forEach((dot, i) => {
      if (i === this.index) dot.setAttribute('aria-current', 'true');
      else dot.removeAttribute('aria-current');
    });
  }
}

if (!customElements.get('slide-show')) customElements.define('slide-show', SlideShow);
