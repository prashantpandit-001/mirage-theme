/**
 * <ambient-video>: a muted, looping background video over a still image (hero and slideshow
 * slides). The still image stays visible until the video actually plays. The video plays only
 * while it is on screen and the tab is visible, never starts by itself under reduced motion,
 * and always has a pause/play button (WCAG 2.2.2). preload="none" keeps it off the critical path.
 */
import { prefersReducedMotion } from '@theme/utils';

class AmbientVideo extends HTMLElement {
  connectedCallback() {
    this.video = /** @type {HTMLVideoElement | null} */ (this.querySelector('[data-ambient-video]'));
    this.toggle = /** @type {HTMLButtonElement | null} */ (this.querySelector('[data-video-toggle]'));
    if (!this.video || !this.video.querySelector('source') || !this.toggle) return;

    this.userPaused = prefersReducedMotion();
    this.visible = false;
    this.abort = new AbortController();
    const { signal } = this.abort;

    this.toggle.hidden = false;
    this.toggle.addEventListener('click', () => {
      this.userPaused = !this.userPaused;
      this.sync();
    }, { signal });
    this.video.addEventListener('playing', () => this.classList.add('is-playing'), { signal });
    document.addEventListener('visibilitychange', () => this.sync(), { signal });

    this.observer = new IntersectionObserver(([entry]) => {
      this.visible = entry.isIntersecting;
      this.sync();
    }, { threshold: 0.2 });
    this.observer.observe(this);
    this.updateButton();
  }

  disconnectedCallback() {
    this.abort?.abort();
    this.observer?.disconnect();
  }

  sync() {
    if (!this.video) return;
    if (this.visible && !this.userPaused && !document.hidden) {
      this.video.play().catch(() => {
        this.userPaused = true;
        this.updateButton();
      });
    } else {
      this.video.pause();
    }
    this.updateButton();
  }

  updateButton() {
    if (!this.toggle) return;
    const label = this.userPaused ? this.toggle.dataset.labelPlay : this.toggle.dataset.labelPause;
    if (label) this.toggle.setAttribute('aria-label', label);
    this.toggle.classList.toggle('is-paused', this.userPaused);
  }
}

if (!customElements.get('ambient-video')) customElements.define('ambient-video', AmbientVideo);
