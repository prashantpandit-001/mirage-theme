/**
 * Collection list helpers. Loaded only by the collection list section, and only when it
 * uses a carousel (on desktop, mobile or both) or holds a card with a video.
 *
 * <collection-carousel data-desktop data-mobile data-step>: wraps the section. Whenever the
 * layout at the current screen size is the carousel, it enables:
 * - desktop (750px and up): previous/next arrows that glide one card or one visible set,
 *   and click-and-drag with the mouse that carries on with a little momentum and settles
 *   on a card; a drag never triggers the link underneath;
 * - mobile: native swiping with scroll-snap, plus dots that follow the scroll and can be tapped.
 * It sets itself up again when the screen crosses 750px (resize, orientation change), with
 * every listener on one AbortController so nothing is added twice. Reduced motion: no easing.
 *
 * <collection-video>: a card's video waits in a <template> until the card reaches the
 * viewport, then plays while visible and pauses when scrolled away. Visitors who prefer
 * reduced motion keep the poster image.
 */

const DESKTOP = '(min-width: 750px)';
const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';
const DURATION = 560;
const DRAG_THRESHOLD = 5;

/** Ease-out cubic: quick start, soft landing. @param {number} t */
const easeOut = (t) => 1 - Math.pow(1 - t, 3);

class CollectionCarousel extends HTMLElement {
  connectedCallback() {
    this.track = /** @type {HTMLElement | null} */ (this.querySelector('[data-carousel-track]'));
    if (!this.track) return;
    this.arrows = /** @type {HTMLElement | null} */ (this.querySelector('[data-carousel-arrows]'));
    this.prev = /** @type {HTMLButtonElement | null} */ (this.querySelector('[data-carousel-prev]'));
    this.next = /** @type {HTMLButtonElement | null} */ (this.querySelector('[data-carousel-next]'));
    this.dotsWrap = /** @type {HTMLElement | null} */ (this.querySelector('[data-carousel-dots]'));
    this.dots = /** @type {HTMLButtonElement[]} */ ([...this.querySelectorAll('[data-carousel-dot]')]);

    this.desktop = window.matchMedia(DESKTOP);
    this.reducedMotion = window.matchMedia(REDUCED_MOTION);
    this.onBreakpoint = () => this.setup();
    this.desktop.addEventListener('change', this.onBreakpoint);
    this.setup();
  }

  disconnectedCallback() {
    this.desktop?.removeEventListener('change', this.onBreakpoint);
    this.teardown();
  }

  /** The layout that applies at the current screen size. */
  get layout() {
    return this.desktop.matches ? this.dataset.desktop : this.dataset.mobile;
  }

  setup() {
    this.teardown();
    const isDesktop = this.desktop.matches;
    const active = this.layout === 'carousel';
    if (this.arrows) this.arrows.hidden = !(active && isDesktop);
    if (this.dotsWrap) this.dotsWrap.hidden = !(active && !isDesktop);
    if (!active) {
      // Back to a grid: no scroll offset may linger from the carousel.
      this.track.scrollLeft = 0;
      return;
    }

    this.abort = new AbortController();
    const { signal } = this.abort;
    const schedule = () => this.scheduleUpdate();
    this.track.addEventListener('scroll', schedule, { passive: true, signal });
    window.addEventListener('resize', schedule, { passive: true, signal });

    if (isDesktop) {
      this.prev?.addEventListener('click', () => this.step(-1), { signal });
      this.next?.addEventListener('click', () => this.step(1), { signal });
      this.enableDrag(signal);
    } else {
      this.dots.forEach((dot, index) => dot.addEventListener('click', () => this.goTo(index), { signal }));
    }
    this.update();
  }

  teardown() {
    this.abort?.abort();
    this.abort = undefined;
    this.stopAnimation();
    if (this.frame) cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.drag = null;
    this.track?.classList.remove('is-draggable', 'is-dragging', 'is-animating');
  }

  /* ---------- Geometry (logical: 0 at the start edge, also in right-to-left) ---------- */

  get isRtl() {
    return getComputedStyle(this.track).direction === 'rtl';
  }

  get max() {
    return Math.max(0, this.track.scrollWidth - this.track.clientWidth);
  }

  get position() {
    return Math.abs(this.track.scrollLeft);
  }

  /** @param {number} value */
  set position(value) {
    this.track.scrollLeft = this.isRtl ? -value : value;
  }

  get items() {
    return /** @type {HTMLElement[]} */ ([...this.track.children]);
  }

  /** Where each card's start edge sits, as a scroll position (clamped to the scroll range). */
  stops() {
    const rtl = this.isRtl;
    const track = this.track.getBoundingClientRect();
    const position = this.position;
    const max = this.max;
    return this.items.map((item) => {
      const rect = item.getBoundingClientRect();
      const offset = rtl ? track.right - rect.right : rect.left - track.left;
      return Math.min(max, Math.max(0, Math.round(offset + position)));
    });
  }

  /** @param {number[]} stops @param {number} target */
  nearest(stops, target) {
    let index = 0;
    stops.forEach((stop, i) => {
      if (Math.abs(stop - target) < Math.abs(stops[index] - target)) index = i;
    });
    return index;
  }

  /** How many whole cards fit in view. */
  visibleCount() {
    const first = this.items[0];
    if (!first) return 1;
    const gap = parseFloat(getComputedStyle(this.track).columnGap) || 0;
    return Math.max(1, Math.floor((this.track.clientWidth + gap + 1) / (first.getBoundingClientRect().width + gap)));
  }

  /* ---------- Movement ---------- */

  /** @param {number} direction 1 for next, -1 for previous */
  step(direction) {
    const stops = this.stops();
    const current = this.nearest(stops, this.position);
    const count = this.dataset.step === 'page' ? this.visibleCount() : 1;
    let index = Math.min(stops.length - 1, Math.max(0, current + direction * count));
    // Near the end several cards share the last scroll position; step past them.
    while (direction > 0 && index < stops.length - 1 && stops[index] <= this.position + 1) index += 1;
    this.scrollTo(stops[index]);
  }

  /** @param {number} index */
  goTo(index) {
    const stops = this.stops();
    if (index in stops) this.scrollTo(stops[index]);
  }

  /** Glides to a scroll position with an ease-out curve (instant with reduced motion). @param {number} target */
  scrollTo(target, duration = DURATION) {
    this.stopAnimation();
    const to = Math.min(this.max, Math.max(0, target));
    const from = this.position;
    if (this.reducedMotion.matches || Math.abs(to - from) < 1) {
      this.position = to;
      this.update();
      return;
    }
    // Snapping would fight the per-frame updates, so it pauses until the card has landed.
    this.track.classList.add('is-animating');
    const start = performance.now();
    const tick = (/** @type {number} */ now) => {
      const progress = Math.min(1, (now - start) / duration);
      this.position = from + (to - from) * easeOut(progress);
      if (progress < 1) {
        this.animation = requestAnimationFrame(tick);
      } else {
        this.animation = 0;
        this.track.classList.remove('is-animating');
        this.update();
      }
    };
    this.animation = requestAnimationFrame(tick);
  }

  stopAnimation() {
    if (this.animation) cancelAnimationFrame(this.animation);
    this.animation = 0;
    this.track?.classList.remove('is-animating');
  }

  /* ---------- Mouse drag (desktop) ---------- */

  /** @param {AbortSignal} signal */
  enableDrag(signal) {
    const track = this.track;
    track.classList.add('is-draggable');

    track.addEventListener('pointerdown', (event) => {
      if (event.pointerType !== 'mouse' || event.button !== 0) return;
      this.stopAnimation();
      this.drag = { x: event.clientX, start: this.position, moved: false, id: event.pointerId, samples: [{ t: event.timeStamp, p: this.position }] };
    }, { signal });

    track.addEventListener('pointermove', (event) => {
      const drag = this.drag;
      if (!drag || event.pointerId !== drag.id) return;
      const dx = event.clientX - drag.x;
      if (!drag.moved) {
        if (Math.abs(dx) < DRAG_THRESHOLD) return;
        drag.moved = true;
        track.classList.add('is-dragging');
        try {
          track.setPointerCapture(event.pointerId);
        } catch {
          // The pointer is already gone; the drag still works without capture.
        }
        window.getSelection()?.removeAllRanges();
      }
      const position = Math.min(this.max, Math.max(0, drag.start - (this.isRtl ? -dx : dx)));
      this.position = position;
      drag.samples.push({ t: event.timeStamp, p: position });
      while (drag.samples.length > 2 && event.timeStamp - drag.samples[0].t > 100) drag.samples.shift();
    }, { signal });

    const release = (/** @type {PointerEvent} */ event) => {
      const drag = this.drag;
      if (!drag || event.pointerId !== drag.id) return;
      this.drag = null;
      if (!drag.moved) return;
      // A drag is not a click: swallow the click that follows on the card link.
      this.suppressClick = true;
      setTimeout(() => (this.suppressClick = false), 0);
      // Momentum: carry on in the drag direction for a moment, then land on the nearest card.
      const first = drag.samples[0];
      const last = drag.samples[drag.samples.length - 1];
      const elapsed = Math.max(1, last.t - first.t);
      const velocity = event.timeStamp - last.t > 80 ? 0 : (last.p - first.p) / elapsed;
      const projected = this.position + velocity * 220;
      const stops = this.stops();
      const target = stops[this.nearest(stops, projected)];
      // Stay out of snapping while the release animation runs, then hand back to the browser.
      track.classList.add('is-animating');
      track.classList.remove('is-dragging');
      this.scrollTo(target, Math.min(700, Math.max(380, Math.abs(target - this.position) * 1.2)));
    };
    track.addEventListener('pointerup', release, { signal });
    track.addEventListener('pointercancel', release, { signal });

    track.addEventListener('click', (event) => {
      if (!this.suppressClick) return;
      event.preventDefault();
      event.stopPropagation();
      this.suppressClick = false;
    }, { capture: true, signal });
    track.addEventListener('dragstart', (event) => event.preventDefault(), { signal });
  }

  /* ---------- Arrows and dots follow the scroll position ---------- */

  scheduleUpdate() {
    if (this.frame) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      this.update();
    });
  }

  update() {
    const max = this.max;
    const position = this.position;
    if (this.prev && this.next) {
      this.prev.disabled = position <= 2;
      this.next.disabled = position >= max - 2;
      if (this.arrows && this.desktop.matches && this.layout === 'carousel') this.arrows.hidden = max <= 2;
    }
    if (this.dots.length) {
      const stops = this.stops();
      const active = max > 2 && position >= max - 2 ? stops.length - 1 : this.nearest(stops, position);
      this.dots.forEach((dot, index) => {
        if (index === active) dot.setAttribute('aria-current', 'true');
        else dot.removeAttribute('aria-current');
      });
    }
  }
}

class CollectionVideo extends HTMLElement {
  connectedCallback() {
    this.template = /** @type {HTMLTemplateElement | null} */ (this.querySelector('template[data-video]'));
    if (!this.template) return;

    this.motion = window.matchMedia(REDUCED_MOTION);
    this.onMotionChange = () => {
      if (this.motion.matches) this.stop();
      else this.observe();
    };
    this.motion.addEventListener('change', this.onMotionChange);
    if (!this.motion.matches) this.observe();
  }

  disconnectedCallback() {
    this.observer?.disconnect();
    this.motion?.removeEventListener('change', this.onMotionChange);
  }

  observe() {
    if (this.observer) return;
    this.observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) this.play();
          else this.video?.pause();
        }
      },
      { threshold: 0.25 }
    );
    this.observer.observe(this);
  }

  /** Adds the video the first time the card is in view, then plays it. */
  play() {
    if (!this.video) {
      const video = /** @type {HTMLVideoElement | null} */ (this.template?.content.querySelector('video')?.cloneNode(true) || null);
      if (!video) return;
      video.muted = true;
      video.playsInline = true;
      video.removeAttribute('controls');
      // The card's link already names the collection; the video itself is decoration.
      video.setAttribute('aria-hidden', 'true');
      video.addEventListener('playing', () => this.classList.add('is-playing'), { once: true });
      this.append(video);
      this.video = video;
    }
    this.video.play().catch(() => {});
  }

  /** Reduced motion turned on: remove the video and leave the poster. */
  stop() {
    this.observer?.disconnect();
    this.observer = undefined;
    this.video?.pause();
    this.video?.remove();
    this.video = undefined;
    this.classList.remove('is-playing');
  }
}

if (!customElements.get('collection-carousel')) customElements.define('collection-carousel', CollectionCarousel);
if (!customElements.get('collection-video')) customElements.define('collection-video', CollectionVideo);
