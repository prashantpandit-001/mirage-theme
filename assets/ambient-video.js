/**
 * <ambient-video>: a muted, looping background video over a still image (hero and slideshow
 * slides; snippets/hero-media.liquid). The video waits in a <template data-video> and is added
 * only when the element comes near the viewport and is not [data-suspended] (the slideshow sets
 * that on every slide but the shown one, until its transition ends). It plays while on screen
 * and the tab is visible, and the still image stays until it actually plays.
 * Reduced motion, data saver or a failed load: the still image only.
 */
import { prefersReducedData, prefersReducedMotion, whenVisible } from '@theme/utils';

class AmbientVideo extends HTMLElement {
  static get observedAttributes() {
    return ['data-suspended'];
  }

  connectedCallback() {
    this.template = /** @type {HTMLTemplateElement | null} */ (this.querySelector('template[data-video]'));
    if (!this.template || prefersReducedMotion() || prefersReducedData()) return;

    this.near = false;
    this.visible = false;
    this.abort = new AbortController();
    document.addEventListener('visibilitychange', () => this.sync(), { signal: this.abort.signal });

    whenVisible(this, () => {
      this.near = true;
      this.sync();
    });
    this.observer = new IntersectionObserver(([entry]) => {
      this.visible = entry.isIntersecting;
      this.sync();
    }, { threshold: 0.2 });
    this.observer.observe(this);
  }

  disconnectedCallback() {
    this.abort?.abort();
    this.abort = undefined;
    this.observer?.disconnect();
    this.video?.pause();
  }

  attributeChangedCallback() {
    this.sync();
  }

  /** Adds the video from its template, once. @returns {HTMLVideoElement | null} */
  ensureVideo() {
    if (this.video || this.failed || !this.abort) return this.video || null;
    const video = /** @type {HTMLVideoElement | null} */ (this.template?.content.querySelector('video')?.cloneNode(true) || null);
    if (!video) return null;
    // This element decides when to play: the browser must not start it on insertion.
    video.autoplay = false;
    video.muted = true;
    const { signal } = this.abort;
    video.addEventListener('playing', () => this.classList.add('is-playing'), { signal });
    video.addEventListener('error', () => this.fail(), { signal });
    this.template?.before(video);
    this.video = video;
    return video;
  }

  sync() {
    const wanted = this.abort && !this.failed && this.near && this.visible && !document.hidden;
    if (!wanted || this.hasAttribute('data-suspended')) {
      this.video?.pause();
      return;
    }
    // A pause that interrupts the start rejects the promise; the state is already right.
    this.ensureVideo()?.play().catch(() => {});
  }

  /** The video could not load or play: remove it, so the still image stays. */
  fail() {
    this.failed = true;
    this.video?.remove();
    this.video = undefined;
    this.classList.remove('is-playing');
  }
}

if (!customElements.get('ambient-video')) customElements.define('ambient-video', AmbientVideo);
