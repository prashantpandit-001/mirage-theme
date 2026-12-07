/**
 * Collection list helpers. Loaded only by the collection list section, and only when it
 * uses the carousel or holds a video card.
 *
 * <carousel-dots data-track="TrackId">: pagination dots for a native scroll-snap track,
 * shown on small screens. One dot per card; the active dot follows scrolling (one passive,
 * frame-throttled listener) and a tap scrolls its card into place.
 *
 * <collection-video>: a muted, looping video card. The <video> waits in a <template> and is
 * only added when the card reaches the viewport, then plays while visible and pauses when
 * scrolled away. Visitors who prefer reduced motion keep the poster image.
 */

class CarouselDots extends HTMLElement {
  connectedCallback() {
    this.track = document.getElementById(this.dataset.track || '');
    this.dots = /** @type {HTMLButtonElement[]} */ ([...this.querySelectorAll('[data-dot]')]);
    if (!this.track || !this.dots.length) return;

    this.abort = new AbortController();
    const { signal } = this.abort;
    this.frame = 0;

    const schedule = () => {
      if (this.frame) return;
      this.frame = requestAnimationFrame(() => {
        this.frame = 0;
        this.update();
      });
    };
    this.track.addEventListener('scroll', schedule, { passive: true, signal });
    window.addEventListener('resize', schedule, { passive: true, signal });
    this.dots.forEach((dot, index) => dot.addEventListener('click', () => this.goTo(index), { signal }));
    this.update();
  }

  disconnectedCallback() {
    this.abort?.abort();
    if (this.frame) cancelAnimationFrame(this.frame);
  }

  get items() {
    return /** @type {HTMLElement[]} */ ([...(this.track?.children || [])]);
  }

  get isRtl() {
    return getComputedStyle(this.track).direction === 'rtl';
  }

  /** Distance from the track's start edge to an item's start edge, in pixels. @param {HTMLElement} item */
  offsetOf(item) {
    const track = this.track.getBoundingClientRect();
    const rect = item.getBoundingClientRect();
    return this.isRtl ? track.right - rect.right : rect.left - track.left;
  }

  /** The card closest to the start edge is active; at the very end, the last card is. */
  update() {
    const items = this.items;
    if (!items.length) return;
    const max = this.track.scrollWidth - this.track.clientWidth;
    let active = 0;
    if (max > 2 && Math.abs(this.track.scrollLeft) >= max - 2) {
      active = items.length - 1;
    } else {
      let closest = Infinity;
      items.forEach((item, index) => {
        const distance = Math.abs(this.offsetOf(item));
        if (distance < closest) {
          closest = distance;
          active = index;
        }
      });
    }
    this.dots.forEach((dot, index) => {
      if (index === active) dot.setAttribute('aria-current', 'true');
      else dot.removeAttribute('aria-current');
    });
  }

  /** @param {number} index */
  goTo(index) {
    const item = this.items[index];
    if (!item) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const distance = this.offsetOf(item);
    this.track.scrollBy({ left: this.isRtl ? -distance : distance, behavior: reduce ? 'auto' : 'smooth' });
  }
}

class CollectionVideo extends HTMLElement {
  connectedCallback() {
    this.template = /** @type {HTMLTemplateElement | null} */ (this.querySelector('template[data-video]'));
    if (!this.template) return;

    this.motion = window.matchMedia('(prefers-reduced-motion: reduce)');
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

  /** Adds the video the first time it is needed, then plays it. */
  play() {
    if (!this.video) {
      const video = /** @type {HTMLVideoElement | null} */ (this.template?.content.querySelector('video')?.cloneNode(true) || null);
      if (!video) return;
      video.muted = true;
      video.playsInline = true;
      video.removeAttribute('controls');
      const label = this.dataset.label;
      if (label) video.setAttribute('aria-label', label);
      else video.setAttribute('aria-hidden', 'true');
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

if (!customElements.get('carousel-dots')) customElements.define('carousel-dots', CarouselDots);
if (!customElements.get('collection-video')) customElements.define('collection-video', CollectionVideo);
