/**
 * <slide-show>: full-width slides with optional previous/next arrows, pagination (lines, dots or
 * numbers) and autoplay.
 * - A change starts only when the incoming slide is ready: its images are loaded and decoded
 *   (lazy images are switched to eager first), so a slide never shows empty or half-loaded.
 *   After the page has loaded, and after every change, the neighbours of the shown slide are
 *   loaded and decoded ahead of time.
 * - One change runs at a time. Requests that arrive meanwhile (rapid clicks, swipes, autoplay)
 *   fold into one queued change, which runs when the current one ends.
 * - Autoplay is off by default. When on, the next change is timed from the end of the last one,
 *   so it never cuts a transition short. It pauses on hover, on focus inside the slideshow,
 *   while the tab is hidden and through the optional pause button (WCAG 2.2.2), and never runs
 *   under reduced motion. Hiding the pause button does not stop autoplay.
 * - The slides loop, so the arrows are never disabled.
 * - Arrow and pagination changes are announced politely; automatic changes are not.
 * - Background videos (<ambient-video data-suspended>) play only on the shown slide, and only
 *   once its transition has ended; the poster image shows at once.
 * - In the theme editor, selecting a slide block shows that slide and holds the autoplay.
 *   When slides are added, removed or reordered, the pagination, the slide labels and the
 *   controls follow the track.
 * - Effects (data-effect): slide and parallax glide the track (eased here, with scroll snap
 *   stepping aside meanwhile; swiping stays native); fade, fade_zoom and reveal layer the slides
 *   (slideshow--stacked) and switch them with classes: is-active on the shown slide, is-leaving
 *   on the one it replaces until the change ends, data-still when a slide must appear without
 *   animating (first paint, theme editor selection). Reduced motion layers every effect and
 *   uses a short plain fade. Timing comes from --slide-time (set by the section).
 */
import { prefersReducedMotion } from '@theme/utils';

const LAYERED = ['fade', 'fade_zoom', 'reveal'];
const SWIPE_PX = 40;
/** Longest wait for a slide's images; past it the change runs anyway, so nothing gets stuck. */
const READY_TIMEOUT = 4000;

/**
 * CSS cubic-bezier(x1, y1, x2, y2) as a function of progress (0 to 1).
 * @param {number} x1 @param {number} y1 @param {number} x2 @param {number} y2
 */
function cubicBezier(x1, y1, x2, y2) {
  const at = (/** @type {number} */ t, /** @type {number} */ a, /** @type {number} */ b) =>
    3 * a * t * (1 - t) ** 2 + 3 * b * t ** 2 * (1 - t) + t ** 3;
  return (/** @type {number} */ x) => {
    if (x <= 0 || x >= 1) return Math.min(1, Math.max(0, x));
    let lo = 0;
    let hi = 1;
    let t = x;
    for (let i = 0; i < 24; i += 1) {
      t = (lo + hi) / 2;
      if (at(t, x1, x2) < x) lo = t;
      else hi = t;
    }
    return at(t, y1, y2);
  };
}
const ease = cubicBezier(0.22, 0.61, 0.36, 1);

const wait = (/** @type {number} */ ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Loads and decodes a slide's images. Resolves when all are ready or failed, or at the timeout.
 * @param {HTMLElement} slide
 * @param {'high' | 'auto'} [priority]
 */
function prepare(slide, priority = 'auto') {
  const jobs = [...slide.querySelectorAll('img')].map((img) => {
    if (img.loading === 'lazy') {
      if (priority === 'high') img.fetchPriority = 'high';
      img.loading = 'eager';
    }
    const decode = () => img.decode().catch(() => {});
    if (img.complete) return decode();
    return new Promise((resolve) => {
      img.addEventListener('load', resolve, { once: true });
      img.addEventListener('error', resolve, { once: true });
    }).then(decode);
  });
  return Promise.race([Promise.all(jobs), wait(READY_TIMEOUT)]);
}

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
    this.busy = false;
    /** @type {number | undefined} Slide a running change goes to. */
    this.pending = undefined;
    /** @type {{ target: number, direction: number, announce: boolean, instant: boolean } | null} */
    this.queued = null;
    /** @type {{ frame: number, resolve: () => void } | null} */
    this.gliding = null;
    this.effect = this.dataset.effect || 'slide';
    this.reduced = prefersReducedMotion();
    // Reduced motion: every effect becomes a short plain fade between layered slides.
    this.layered = LAYERED.includes(this.effect) || this.reduced;
    if (this.layered) this.classList.add('slideshow--stacked');
    this.parallax = this.effect === 'parallax' && !this.reduced;
    this.abort = new AbortController();
    const { signal } = this.abort;
    this.collect();

    this.querySelector('[data-slideshow-prev]')?.addEventListener('click', () => this.step(-1), { signal });
    this.querySelector('[data-slideshow-next]')?.addEventListener('click', () => this.step(1), { signal });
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

    if (this.layered) {
      // Layered slides don't scroll: a horizontal swipe changes the slide.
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
        this.step(forward ? 1 : -1);
      }, { signal });
    } else {
      // A finger, the mouse or the wheel takes over from a running glide.
      this.track.addEventListener('pointerdown', () => this.stopGlide(), { passive: true, signal });
      this.track.addEventListener('wheel', () => this.stopGlide(), { passive: true, signal });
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

    // Neighbours load once the page itself has, so they never compete with the first image.
    if (document.readyState === 'complete') this.warm();
    else window.addEventListener('load', () => this.warm(), { once: true, signal });

    this.interval = Number(this.dataset.interval) || 0;
    if (!this.interval) return;
    if (this.reduced) {
      this.interval = 0;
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
    this.schedule();
  }

  disconnectedCallback() {
    this.abort?.abort();
    this.abort = undefined;
    this.observer?.disconnect();
    window.clearTimeout(this.timer);
    this.stopGlide();
  }

  isRTL() {
    return getComputedStyle(this).direction === 'rtl';
  }

  /** Length of one change in milliseconds, from --slide-time. */
  duration() {
    const value = getComputedStyle(this).getPropertyValue('--slide-time').trim();
    const number = parseFloat(value);
    if (!Number.isFinite(number)) return 0;
    return value.endsWith('ms') ? number : number * 1000;
  }

  /* ---------- Autoplay ---------- */

  schedule() {
    window.clearTimeout(this.timer);
    if (!this.interval || !this.abort) return;
    this.timer = window.setTimeout(() => this.tick(), this.interval);
  }

  tick() {
    if (this.busy) return; // The running change schedules the next tick when it ends.
    if (this.held || this.paused || document.hidden || this.slides.length < 2) {
      this.schedule();
      return;
    }
    this.go(this.index + 1);
  }

  /* ---------- Slides ---------- */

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
    else this.mark(true);
    this.syncVideos();
  }

  /** Loads and decodes the slides next to the shown one, ahead of time. */
  warm() {
    const count = this.slides?.length || 0;
    if (count < 2) return;
    prepare(this.slides[(this.index + 1) % count]);
    prepare(this.slides[(this.index - 1 + count) % count]);
  }

  /** @param {number} direction 1 next, -1 previous, counted from a queued or running change */
  step(direction) {
    let base = this.index;
    if (this.queued) base = this.queued.target;
    else if (this.busy && this.pending !== undefined) base = this.pending;
    this.go(base + direction, true);
  }

  /**
   * @param {number} next Slide index (may run past either end: the slides loop)
   * @param {boolean} [announce] Announce the new slide (user action)
   * @param {boolean} [instant] Change without animating (theme editor)
   */
  go(next, announce = false, instant = false) {
    if (!this.track || !this.slides?.length) return;
    const count = this.slides.length;
    const target = ((next % count) + count) % count;
    const base = this.busy && this.pending !== undefined ? this.pending : this.index;
    const direction = next < base ? -1 : 1;
    if (this.busy) {
      this.queued = { target, direction, announce, instant };
      return;
    }
    this.change(target, direction, announce, instant);
  }

  /**
   * Runs one change: waits for the slide to be ready, animates, then hands over to the queue.
   * @param {number} target
   * @param {number} direction
   * @param {boolean} announce
   * @param {boolean} instant
   */
  async change(target, direction, announce, instant) {
    if (target === this.index && !instant) {
      this.schedule();
      return;
    }
    this.busy = true;
    this.pending = target;
    window.clearTimeout(this.timer);
    const slide = this.slides[target];
    if (!instant) await prepare(slide, 'high');
    if (!this.abort || !this.slides.includes(slide)) {
      this.busy = false;
      this.pending = undefined;
      return;
    }

    const previous = this.index;
    this.index = target;
    if (this.layered) {
      this.show(previous, direction, instant);
      if (!instant) await wait(this.duration());
      for (const item of this.slides) item.classList.remove('is-leaving');
    } else {
      this.mark(instant);
      await this.glide(slide, instant);
    }
    if (announce && this.status) this.status.textContent = slide.getAttribute('aria-label') || '';

    this.busy = false;
    this.pending = undefined;
    if (!this.abort) return;
    this.syncVideos();
    this.warm();
    const queued = this.queued;
    this.queued = null;
    if (queued) this.change(queued.target, queued.direction, queued.announce, queued.instant);
    else this.schedule();
  }

  /**
   * Layered effects: shows the current slide over the previous one.
   * @param {number} previous Index of the slide being replaced (-1: none)
   * @param {number} direction 1 forward, -1 back (sets the reveal's side)
   * @param {boolean} [instant] No animation
   */
  show(previous, direction, instant = false) {
    this.style.setProperty('--wipe-from', String(this.isRTL() ? -direction : direction));
    this.slides.forEach((slide, i) => {
      const active = i === this.index;
      slide.classList.toggle('is-active', active);
      slide.classList.toggle('is-leaving', !instant && i === previous && !active);
      if (active) slide.toggleAttribute('data-still', instant);
      slide.inert = !active;
    });
    this.mark(instant);
  }

  /**
   * Scrolling effects: glides the track to the slide with the theme's easing.
   * @param {HTMLElement} slide
   * @param {boolean} instant
   * @returns {Promise<void>}
   */
  glide(slide, instant) {
    const track = /** @type {HTMLElement} */ (this.track);
    const rtl = this.isRTL();
    const left = slide.offsetLeft - track.offsetLeft;
    const to = rtl ? -(track.scrollWidth - left - slide.offsetWidth) : left;
    const from = track.scrollLeft;
    const duration = this.duration();
    this.stopGlide();
    if (instant || !duration || Math.abs(to - from) < 1) {
      track.scrollLeft = to;
      return Promise.resolve();
    }
    // Snapping would pull against every frame, so it steps aside until the slide has landed.
    track.classList.add('is-animating');
    return new Promise((resolve) => {
      const start = performance.now();
      const frame = (/** @type {number} */ now) => {
        const progress = Math.min(1, (now - start) / duration);
        track.scrollLeft = from + (to - from) * ease(progress);
        if (progress < 1) {
          this.gliding = { frame: requestAnimationFrame(frame), resolve };
        } else {
          this.gliding = null;
          track.classList.remove('is-animating');
          resolve();
        }
      };
      this.gliding = { frame: requestAnimationFrame(frame), resolve };
    });
  }

  /** Ends a running glide where it is (the visitor took over); snapping then settles the slide. */
  stopGlide() {
    if (!this.gliding) return;
    cancelAnimationFrame(this.gliding.frame);
    const { resolve } = this.gliding;
    this.gliding = null;
    this.track?.classList.remove('is-animating');
    resolve();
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

  /** Scrolling effects: follows a swipe (a glide sets the index itself). */
  update() {
    if (!this.track || this.layered) return;
    if (this.parallax) this.shift();
    if (this.gliding || this.busy) return;
    const width = this.track.clientWidth || 1;
    const index = Math.min(this.slides.length - 1, Math.round(Math.abs(this.track.scrollLeft) / width));
    if (index === this.index) return;
    this.index = index;
    this.mark();
    this.syncVideos();
    this.warm();
    this.schedule();
  }

  /**
   * Pagination state and, for the scrolling effects, the shown slide (its text animates in).
   * @param {boolean} [still] The slide appears without animating
   */
  mark(still = false) {
    this.dots?.forEach((dot, i) => {
      if (i === this.index) dot.setAttribute('aria-current', 'true');
      else dot.removeAttribute('aria-current');
    });
    if (this.layered) return;
    this.slides.forEach((slide, i) => {
      const active = i === this.index;
      if (active && !slide.classList.contains('is-active')) slide.toggleAttribute('data-still', still);
      slide.classList.toggle('is-active', active);
    });
  }

  /** Background videos play only on the shown slide. */
  syncVideos() {
    this.slides?.forEach((slide, i) => {
      for (const video of slide.querySelectorAll('ambient-video')) video.toggleAttribute('data-suspended', i !== this.index);
    });
  }
}

if (!customElements.get('slide-show')) customElements.define('slide-show', SlideShow);
