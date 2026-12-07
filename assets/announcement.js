/**
 * <announcement-rotator>: one message at a time with a gentle fade. Loaded only when the bar
 * rotates more than one message. Autoplay pauses on hover, focus, a hidden tab or the pause
 * button, and never runs under reduced motion. Arrow changes are announced politely.
 */
import { prefersReducedMotion } from '@theme/utils';

class AnnouncementRotator extends HTMLElement {
  connectedCallback() {
    this.slides = [...this.querySelectorAll('.announcement__slide')];
    this.list = this.querySelector('ul');
    this.pauseButton = this.querySelector('[data-pause]');
    this.index = 0;
    this.held = false;
    this.abort = new AbortController();
    const { signal } = this.abort;

    this.addEventListener('click', (event) => {
      const button = event.target instanceof Element ? event.target.closest('button') : null;
      if (!button) return;
      if (button === this.pauseButton) {
        button.setAttribute('aria-pressed', String(button.getAttribute('aria-pressed') !== 'true'));
      } else {
        this.list?.setAttribute('aria-live', 'polite');
        this.show(this.index + Number(button.dataset.rotate));
      }
    }, { signal });

    const interval = Number(this.dataset.interval);
    if (!interval || prefersReducedMotion()) {
      if (this.pauseButton) this.pauseButton.hidden = true;
      return;
    }
    for (const [type, held] of [['pointerenter', true], ['pointerleave', false], ['focusin', true], ['focusout', false]]) {
      this.addEventListener(type, () => (this.held = held), { signal });
    }
    this.timer = window.setInterval(() => {
      if (this.held || document.hidden || this.pauseButton?.getAttribute('aria-pressed') === 'true') return;
      this.list?.setAttribute('aria-live', 'off');
      this.show(this.index + 1);
    }, interval);
  }

  disconnectedCallback() {
    this.abort?.abort();
    window.clearInterval(this.timer);
  }

  /** @param {number} next */
  show(next) {
    this.index = (next + this.slides.length) % this.slides.length;
    this.slides.forEach((slide, i) => {
      const active = i === this.index;
      slide.classList.toggle('is-active', active);
      slide.toggleAttribute('inert', !active);
      if (active) slide.removeAttribute('aria-hidden');
      else slide.setAttribute('aria-hidden', 'true');
    });
  }
}

if (!customElements.get('announcement-rotator')) customElements.define('announcement-rotator', AnnouncementRotator);
