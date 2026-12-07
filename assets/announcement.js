/**
 * Announcement bar behavior. Loaded only when the bar rotates or can be closed.
 *
 * <announcement-rotator>: shows one announcement at a time.
 * - Autoplay (optional) never runs under reduced motion, pauses while hovered or focused
 *   (optional), while the tab is hidden, and when the pause button is pressed.
 * - Autoplay changes are silent for screen readers; changes made with the arrows are
 *   announced politely.
 */
import { prefersReducedMotion } from '@theme/utils';

class AnnouncementRotator extends HTMLElement {
  connectedCallback() {
    this.slides = [...this.querySelectorAll('.announcement__slide')];
    this.list = this.querySelector('[data-slides]');
    if (this.slides.length < 2) return;
    this.index = 0;
    this.hovered = false;
    this.stopped = false;
    this.abort = new AbortController();
    const { signal } = this.abort;

    this.querySelectorAll('[data-rotate]').forEach((button) => {
      button.addEventListener('click', () => this.show(this.index + Number(button.getAttribute('data-rotate')), true), {
        signal,
      });
    });

    this.pauseButton = this.querySelector('[data-pause]');
    this.pauseButton?.addEventListener('click', () => this.setStopped(!this.stopped), { signal });

    if (this.hasAttribute('data-hover-pause')) {
      const hold = () => (this.hovered = true);
      const release = () => (this.hovered = false);
      this.addEventListener('pointerenter', hold, { signal });
      this.addEventListener('pointerleave', release, { signal });
      this.addEventListener('focusin', hold, { signal });
      this.addEventListener('focusout', release, { signal });
    }

    if (this.hasAttribute('data-autoplay') && !prefersReducedMotion()) {
      this.timer = window.setInterval(() => {
        if (!this.stopped && !this.hovered && !document.hidden) this.show(this.index + 1, false);
      }, Number(this.dataset.interval) || 6000);
    } else if (this.pauseButton) {
      this.pauseButton.hidden = true;
    }
  }

  disconnectedCallback() {
    this.abort?.abort();
    window.clearInterval(this.timer);
  }

  /** @param {boolean} stopped */
  setStopped(stopped) {
    this.stopped = stopped;
    this.pauseButton?.setAttribute('aria-pressed', String(stopped));
  }

  /**
   * @param {number} next
   * @param {boolean} manual - True when a visitor asked for the change
   */
  show(next, manual) {
    const slides = this.slides || [];
    const previous = this.index;
    this.index = (next + slides.length) % slides.length;
    this.dataset.direction = next < previous ? 'back' : 'forward';
    this.list?.setAttribute('aria-live', manual || !this.hasAttribute('data-autoplay') ? 'polite' : 'off');
    slides.forEach((slide, i) => {
      const active = i === this.index;
      slide.classList.toggle('is-active', active);
      slide.toggleAttribute('inert', !active);
      if (active) slide.removeAttribute('aria-hidden');
      else slide.setAttribute('aria-hidden', 'true');
    });
  }
}

if (!customElements.get('announcement-rotator')) customElements.define('announcement-rotator', AnnouncementRotator);

/**
 * <announcement-dismiss>: closes the announcement bar and remembers it for this browser
 * session. Storage can be missing or blocked, so every access is guarded.
 */
class AnnouncementDismiss extends HTMLElement {
  connectedCallback() {
    this.querySelector('button')?.addEventListener('click', () => this.dismiss(), { once: true });
  }

  dismiss() {
    const bar = this.closest('.announcement');
    if (!(bar instanceof HTMLElement)) return;
    try {
      if (this.dataset.key) window.sessionStorage.setItem(this.dataset.key, '1');
    } catch {
      // Storage unavailable: the bar still closes for this page view.
    }
    // Move focus somewhere sensible before the bar disappears.
    const next = document.querySelector('.section-header a, .section-header button, #MainContent');
    bar.hidden = true;
    if (next instanceof HTMLElement) next.focus({ preventScroll: true });
  }
}

if (!customElements.get('announcement-dismiss')) customElements.define('announcement-dismiss', AnnouncementDismiss);
