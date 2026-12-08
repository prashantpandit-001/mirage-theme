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
 * - Transition effects (data-effect): slide and parallax scroll the track; fade, fade_zoom and
 *   reveal layer the slides (slideshow--stacked) and switch them with classes: is-active on
 *   the shown slide, is-leaving on the one it replaces until the change ends, data-still when
 *   a slide must appear without animating (first paint, theme editor selection).
 */
import { prefersReducedMotion } from '@theme/utils';

const LAYERED = ['fade', 'fade_zoom', 'reveal'];
/** Longer than the longest change (--slide-duration at the slowest motion setting). */
const LEAVE_MS = 1600;
const SWIPE_PX = 40;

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
    this.effect = this.dataset.effect || 'slide';
    this.layered = LAYERED.includes(this.effect);
    this.parallax = this.effect === 'parallax' && !prefersReducedMotion();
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
    if (this.parallax) this.shift();

    // Layered slides don't scroll: a horizontal swipe changes the slide.
    if (this.layered) {
      /** @type {number | null} */
      let startX = null;
      this.track.addEventListener('pointerdown', (event) => {
        if (event.isPrimary) startX = event.clientX;
      }, { signal });
      this.track.addEventListener('pointercancel', () => (startX = null), { signal });
      this.track.addEventListener('pointerup', (event) => {
        if (startX === null) return;
        const distance = event.clientX - startX;
        startX = null;
        if (Math.abs(distance) < SWIPE_PX) return;
        const forward = (distance < 0) !== this.isRTL();
        this.go(this.index + (forward ? 1 : -1), true);
      }, { signal });
    }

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
    window.clearTimeout(this.leaveTimer);
  }

  isRTL() {
    return getComputedStyle(this).direction === 'rtl';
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
    if (this.layered) this.show(-1, 1, true);
    else this.mark();
  }

  /**
   * @param {number} next
   * @param {boolean} [announce] Announce the new slide (user action)
   * @param {boolean} [instant] Jump without smooth scrolling
   */
  go(next, announce = false, instant = false) {
    if (!this.track || !this.slides.length) return;
    const count = this.slides.length;
    const previous = this.index;
    this.index = (next + count) % count;
    const slide = this.slides[this.index];
    if (this.layered) {
      this.show(previous, next < previous ? -1 : 1, instant);
    } else {
      const rtl = this.isRTL();
      const left = slide.offsetLeft - this.track.offsetLeft;
      this.track.scrollTo({
        left: rtl ? -(this.track.scrollWidth - left - slide.offsetWidth) : left,
        behavior: instant || prefersReducedMotion() ? 'auto' : 'smooth',
      });
      this.mark();
    }
    if (announce && this.status) this.status.textContent = slide.getAttribute('aria-label') || '';
  }

  /**
   * Layered effects: shows the current slide over the previous one.
   * @param {number} previous Index of the slide being replaced (-1: none)
   * @param {number} direction 1 forward, -1 back (sets the reveal's side)
   * @param {boolean} [instant] No animation
   */
  show(previous, direction, instant = false) {
    const still = instant || prefersReducedMotion();
    this.style.setProperty('--wipe-from', String(this.isRTL() ? -direction : direction));
    window.clearTimeout(this.leaveTimer);
    this.slides.forEach((slide, i) => {
      const active = i === this.index;
      slide.classList.toggle('is-active', active);
      slide.classList.toggle('is-leaving', !still && i === previous && !active);
      if (active) slide.toggleAttribute('data-still', still);
      slide.inert = !active;
    });
    if (!still) {
      this.leaveTimer = window.setTimeout(() => {
        for (const slide of this.slides) slide.classList.remove('is-leaving');
      }, LEAVE_MS);
    }
    this.mark();
  }

  /** Parallax: tells each slide how far it sits from the visible position (-1 to 1). */
  shift() {
    if (!this.track) return;
    const box = this.track.getBoundingClientRect();
    const width = box.width || 1;
    for (const slide of this.slides) {
      const offset = (slide.getBoundingClientRect().left - box.left) / width;
      slide.style.setProperty('--parallax', Math.max(-1, Math.min(1, offset)).toFixed(4));
    }
  }

  update() {
    if (!this.track || this.layered) return;
    if (this.parallax) this.shift();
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
