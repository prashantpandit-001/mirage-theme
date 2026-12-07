/**
 * <collection-video>: a collection card's video waits in a <template> until the card reaches
 * the viewport, then plays while visible and pauses when scrolled away. Visitors who prefer
 * reduced motion keep the poster image. Loaded by the collection list when a card has a video.
 */

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';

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

if (!customElements.get('collection-video')) customElements.define('collection-video', CollectionVideo);
