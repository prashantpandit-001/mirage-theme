/**
 * <sticky-buy-bar>: a fixed add to cart bar for small screens. It appears once the main
 * add to cart button has scrolled out of view. It is fixed-position, so it causes no layout shift.
 */
class StickyBuyBar extends HTMLElement {
  connectedCallback() {
    const root = this.closest('[data-product-root]');
    const target = root?.querySelector('[data-main-buy]');
    if (!target || !document.getElementById(this.dataset.form || '')) {
      this.hidden = true;
      return;
    }
    this.observer = new IntersectionObserver(([entry]) => {
      this.toggle(!entry.isIntersecting && entry.boundingClientRect.bottom < 0);
    });
    this.observer.observe(target);
  }

  disconnectedCallback() {
    this.observer?.disconnect();
  }

  /** @param {boolean} visible */
  toggle(visible) {
    this.classList.toggle('is-visible', visible);
    this.inert = !visible;
  }
}

if (!customElements.get('sticky-buy-bar')) customElements.define('sticky-buy-bar', StickyBuyBar);
