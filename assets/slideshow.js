/**
 * <slide-show>: full-width slides on a native scroll-snap track (swipe on touch screens),
 * with previous/next arrows, one dot per slide and an optional autoplay.
 * - Autoplay is off by default. When on, it pauses on hover, on focus inside the slideshow,
 *   while the tab is hidden and through the pause button (WCAG 2.2.2), and never runs under
 *   reduced motion.
 * - Arrow and dot changes are announced politely; automatic changes are not announced.
 * - In the theme editor, selecting a slide block shows that slide and holds the autoplay.
 */
import { prefersReducedMotion } from '@theme/utils';

class SlideShow extends HTMLElement {
  connectedCallback() {
    this.track = /** @type {HTMLElement | null} */ (this.querySelector('[data-slideshow-track]'));
    if (!this.track) return;
    this.slides = /** @type {HTMLElement[]} */ ([...this.track.querySelectorAll('[data-slide]')]);
    this.dots = /** @type {HTMLButtonElement[]} */ ([...this.querySelectorAll('[data-slideshow-dot]')]);
    this.pauseButton = /** @type {HTMLButtonElement | null} */ (this.querySelector('[data-slideshow-pause]'));
    this.status = this.querySelector('[data-slideshow-status]');
    this.index = 0;
    this.held = false;
    this.paused = false;
    this.abort = new AbortController();
    const { signal } = this.abort;

    this.querySelector('[data-slideshow-prev]')?.addEventListener('click', () => this.go(this.index - 1, true), { signal });
    this.querySelector('[data-slideshow-next]')?.addEventListener('click', () => this.go(this.index + 1, true), { signal });
    this.dots.forEach((dot, i) => dot.addEventListener('click', () => this.go(i, true), { signal }));

    let frame = 0;
    this.track.addEventListener('scroll', () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => this.update());
    }, { passive: true, signal });

    document.addEventListener('shopify:block:select', (event) => {
      const slide = this.slides.indexOf(/** @type {HTMLElement} */ (event.target));
      if (slide < 0) return;
      this.held = true;
      this.go(slide, false, true);
    }, { signal });
    document.addEventListener('shopify:block:deselect', () => (this.held = false), { signal });

    const interval = Number(this.dataset.interval);
    if (!interval || this.slides.length < 2) return;
    if (prefersReducedMotion()) {
      if (this.pauseButton) this.pauseButton.hidden = true;
      return;
    }
    for (const [type, held] of [['pointerenter', true], ['pointerleave', false], ['focusin', true], ['focusout', false]]) {
      this.addEventListener(type, (event) => {
        if (type === 'focusout' && this.contains(/** @type {FocusEvent} */ (event).relatedTarget instanceof Node ? /** @type {Node} */ (/** @type {FocusEvent} */ (event).relatedTarget) : null)) return;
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
      if (this.held || this.paused || document.hidden) return;
      this.go(this.index + 1 >= this.slides.length ? 0 : this.index + 1);
    }, interval);
  }

  disconnectedCallback() {
    this.abort?.abort();
    window.clearInterval(this.timer);
  }

  /**
   * @param {number} next
   * @param {boolean} [announce] Announce the new slide (user action)
   * @param {boolean} [instant] Jump without smooth scrolling
   */
  go(next, announce = false, instant = false) {
    if (!this.track) return;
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
    this.dots.forEach((dot, i) => {
      if (i === this.index) dot.setAttribute('aria-current', 'true');
      else dot.removeAttribute('aria-current');
    });
  }
}

if (!customElements.get('slide-show')) customElements.define('slide-show', SlideShow);
