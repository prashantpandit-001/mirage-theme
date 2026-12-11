/**
 * <slider-controls>: previous/next buttons for any native scroll-snap container.
 * The track stays a normal scrollable region (touch, trackpad, keyboard arrows);
 * buttons scroll by one visible page and disable themselves at either end.
 *
 * Markup: <slider-controls data-track="TrackId"> with [data-slider-prev] and [data-slider-next].
 */
import { debounce } from '@theme/utils';

class SliderControls extends HTMLElement {
  connectedCallback() {
    this.track = document.getElementById(this.dataset.track || '');
    this.prev = this.querySelector('[data-slider-prev]');
    this.next = this.querySelector('[data-slider-next]');
    if (!this.track || !this.prev || !this.next) return;

    this.abort = new AbortController();
    const { signal } = this.abort;
    this.update = debounce(() => this.updateButtons(), 80);

    this.prev.addEventListener('click', () => this.scrollByPage(-1), { signal });
    this.next.addEventListener('click', () => this.scrollByPage(1), { signal });
    this.track.addEventListener('scroll', this.update, { passive: true, signal });
    window.addEventListener('resize', this.update, { passive: true, signal });
    // Also when the track itself changes size, for example once a deferred stylesheet applies.
    this.sizeObserver = new ResizeObserver(this.update);
    this.sizeObserver.observe(this.track);
    this.updateButtons();
  }

  disconnectedCallback() {
    this.abort?.abort();
    this.sizeObserver?.disconnect();
  }

  get isRtl() {
    return getComputedStyle(this.track).direction === 'rtl';
  }

  /** @param {number} direction */
  scrollByPage(direction) {
    const sign = this.isRtl ? -1 : 1;
    this.track.scrollBy({ left: direction * sign * this.track.clientWidth * 0.9, behavior: 'smooth' });
  }

  updateButtons() {
    const max = this.track.scrollWidth - this.track.clientWidth;
    const position = Math.abs(this.track.scrollLeft);
    this.prev.disabled = position <= 2;
    this.next.disabled = position >= max - 2;
    this.hidden = max <= 2;
  }
}

if (!customElements.get('slider-controls')) customElements.define('slider-controls', SliderControls);
