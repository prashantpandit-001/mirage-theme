/**
 * <column-marquee data-desktop data-mobile>: the multicolumn section's continuous ticker.
 * The movement is a CSS animation (transform only, section-multicolumn.css); this element only
 * prepares and pauses it:
 * - copies the column list ([data-marquee-strip]) as often as the viewport needs, so the loop
 *   point never shows a gap; copies are aria-hidden and inert, so they are neither read twice
 *   nor focusable;
 * - pauses while the section is out of view (IntersectionObserver), while the tab is hidden,
 *   and with the optional pause/play button (aria-pressed);
 * - only runs while the layout at the current screen size is the marquee and motion is allowed;
 *   otherwise it removes the copies, so the list works as a grid or carousel.
 * A theme editor re-render replaces the element, so disconnecting removes every listener and
 * the copies go with the old markup.
 */

const DESKTOP = '(min-width: 750px)';
const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';

class ColumnMarquee extends HTMLElement {
  connectedCallback() {
    this.strip = /** @type {HTMLElement | null} */ (this.querySelector('[data-marquee-strip]'));
    this.viewport = /** @type {HTMLElement | null} */ (this.querySelector('[data-marquee-viewport]'));
    this.button = /** @type {HTMLButtonElement | null} */ (this.querySelector('[data-marquee-toggle]'));
    if (!this.strip || !this.viewport) return;

    this.desktop = window.matchMedia(DESKTOP);
    this.reducedMotion = window.matchMedia(REDUCED_MOTION);
    this.abort = new AbortController();
    const { signal } = this.abort;
    const refresh = () => this.setup();
    this.desktop.addEventListener('change', refresh, { signal });
    this.reducedMotion.addEventListener('change', refresh, { signal });

    this.button?.addEventListener('click', () => this.toggleByUser(), { signal });
    document.addEventListener('visibilitychange', () => this.setPaused('hidden', document.hidden), { signal });

    // Theme editor: a selected column holds still so it can be edited.
    this.addEventListener('shopify:block:select', () => this.setPaused('editor', true), { signal });
    this.addEventListener('shopify:block:deselect', () => this.setPaused('editor', false), { signal });

    this.visibility = new IntersectionObserver(([entry]) => this.setPaused('offscreen', !entry.isIntersecting));
    this.visibility.observe(this);

    // The number of copies depends on the viewport and strip widths.
    this.resize = new ResizeObserver(() => this.fill());
    this.resize.observe(this.viewport);

    this.reasons = new Set();
    this.setPaused('hidden', document.hidden);
    this.setup();
  }

  disconnectedCallback() {
    this.abort?.abort();
    this.visibility?.disconnect();
    this.resize?.disconnect();
  }

  /** True when the layout at the current screen size is the marquee and motion is allowed. */
  get active() {
    if (!this.desktop || this.reducedMotion.matches) return false;
    const layout = this.desktop.matches ? this.dataset.desktop : this.dataset.mobile;
    return layout === 'marquee';
  }

  setup() {
    this.toggleAttribute('data-active', this.active);
    if (this.button) this.button.hidden = !this.active;
    this.fill();
  }

  /** Adds or removes copies so the strips cover the viewport plus one strip width. */
  fill() {
    if (!this.strip || !this.viewport) return;
    const copies = [...this.viewport.querySelectorAll('[data-marquee-copy]')];
    if (!this.active) {
      copies.forEach((copy) => copy.remove());
      return;
    }
    const stripWidth = this.strip.getBoundingClientRect().width;
    if (!stripWidth) return;
    const needed = Math.max(1, Math.ceil(this.viewport.clientWidth / stripWidth));
    for (let i = copies.length; i < needed; i += 1) {
      const copy = /** @type {HTMLElement} */ (this.strip.cloneNode(true));
      copy.removeAttribute('id');
      copy.removeAttribute('data-marquee-strip');
      copy.removeAttribute('data-carousel-track');
      copy.removeAttribute('tabindex');
      copy.removeAttribute('aria-label');
      copy.setAttribute('data-marquee-copy', '');
      copy.setAttribute('aria-hidden', 'true');
      copy.inert = true;
      // Editor attributes stay on the real columns only.
      copy.querySelectorAll('[data-shopify-editor-block]').forEach((item) => item.removeAttribute('data-shopify-editor-block'));
      this.viewport.append(copy);
    }
    copies.slice(needed).forEach((copy) => copy.remove());
  }

  toggleByUser() {
    const paused = !this.reasons.has('user');
    this.setPaused('user', paused);
    this.button?.setAttribute('aria-pressed', String(paused));
  }

  /** @param {string} reason @param {boolean} paused */
  setPaused(reason, paused) {
    if (!this.reasons) return;
    if (paused) this.reasons.add(reason);
    else this.reasons.delete(reason);
    this.toggleAttribute('data-paused', this.reasons.size > 0);
  }
}

if (!customElements.get('column-marquee')) customElements.define('column-marquee', ColumnMarquee);
