/**
 * <announcement-rotator>: shows one announcement at a time. Rotates every few seconds,
 * pauses while hovered or focused, and never rotates on its own under reduced motion.
 * Previous and next buttons always work. Rotation is silent for screen readers; manual
 * changes are announced politely.
 */
import { prefersReducedMotion } from '@theme/utils';

class AnnouncementRotator extends HTMLElement {
  connectedCallback() {
    this.slides = [...this.querySelectorAll('.announcement__slide')];
    this.list = this.querySelector('[data-slides]');
    if (this.slides.length < 2) return;
    this.index = 0;
    this.paused = false;
    this.abort = new AbortController();
    const { signal } = this.abort;

    this.querySelectorAll('[data-rotate]').forEach((button) => {
      button.addEventListener(
        'click',
        () => {
          this.list?.setAttribute('aria-live', 'polite');
          this.show(this.index + Number(button.getAttribute('data-rotate')));
        },
        { signal }
      );
    });
    const pause = () => (this.paused = true);
    const resume = () => (this.paused = false);
    this.addEventListener('pointerenter', pause, { signal });
    this.addEventListener('pointerleave', resume, { signal });
    this.addEventListener('focusin', pause, { signal });
    this.addEventListener('focusout', resume, { signal });

    if (!prefersReducedMotion()) {
      this.timer = window.setInterval(() => {
        if (!this.paused && !document.hidden) this.show(this.index + 1);
      }, Number(this.dataset.interval) || 6000);
    }
  }

  disconnectedCallback() {
    this.abort?.abort();
    window.clearInterval(this.timer);
  }

  /** @param {number} next */
  show(next) {
    const slides = this.slides || [];
    this.index = (next + slides.length) % slides.length;
    slides.forEach((slide, i) => {
      slide.hidden = i !== this.index;
    });
  }
}

if (!customElements.get('announcement-rotator')) customElements.define('announcement-rotator', AnnouncementRotator);
