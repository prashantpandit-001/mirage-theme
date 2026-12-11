/**
 * <sticky-buy-bar>: a fixed add to cart bar. It shows once the main buy box has scrolled above
 * the viewport and hides when the buy box returns, or (at the bottom) while the footer is in view.
 *
 * The bar mirrors the buy box instead of keeping its own state: price (with the quantity total),
 * button label and state (Add to cart, Pre-book now, Notify me, Sold out) are copied after every
 * quantity, selling plan or variant change. Its button submits the main form (form attribute).
 * Fixed position, so it causes no layout shift. Listeners go away with the element (theme editor).
 */
import { prefersReducedMotion, t } from '@theme/utils';

const DESKTOP = '(min-width: 990px)';

class StickyBuyBar extends HTMLElement {
  connectedCallback() {
    this.root = this.closest('[data-product-root]');
    const target = this.root?.querySelector('[data-main-buy]');
    if (!this.root || !target || !document.getElementById(this.dataset.form || '')) {
      this.hidden = true;
      return;
    }
    this.abort = new AbortController();
    const options = { signal: this.abort.signal, passive: true };
    this.passed = false;
    this.footerVisible = false;

    // The root reaches far below the screen, so the buy box only leaves it by scrolling above the
    // top edge: "not intersecting" means "passed", whichever way and however fast the page moved.
    this.buyObserver = new IntersectionObserver(
      ([entry]) => {
        this.passed = !entry.isIntersecting;
        this.toggle();
      },
      { rootMargin: '0px 0px 10000% 0px' }
    );
    this.buyObserver.observe(target);
    const footer = document.querySelector('.shopify-section-group-footer-group, footer');
    if (footer) {
      this.footerObserver = new IntersectionObserver(([entry]) => {
        this.footerVisible = entry.isIntersecting;
        this.toggle();
      });
      this.footerObserver.observe(footer);
    }

    // Price and state follow the buy box; wait a frame so the price and form scripts run first.
    const sync = () => requestAnimationFrame(() => this.sync());
    ['input', 'change', 'theme:variant-change'].forEach((type) => this.root?.addEventListener(type, sync, options));
    this.addEventListener('click', this.onClick, { signal: this.abort.signal });
    window.matchMedia(DESKTOP).addEventListener('change', () => this.toggle(), { signal: this.abort.signal });
    this.sync();
  }

  disconnectedCallback() {
    this.buyObserver?.disconnect();
    this.footerObserver?.disconnect();
    this.abort?.abort();
  }

  /** At the bottom, the bar steps aside for the footer so it never covers it. */
  get atBottom() {
    return this.dataset.position !== 'top' || !window.matchMedia(DESKTOP).matches;
  }

  toggle() {
    const visible = this.passed && !(this.footerVisible && this.atBottom);
    this.classList.toggle('is-visible', visible);
    this.inert = !visible;
  }

  sync() {
    const root = this.root;
    if (!root) return;
    const mainPrice = root.querySelector('price-tally .price');
    const price = this.querySelector('.sticky-buy__price .price');
    if (mainPrice && price && price.innerHTML !== mainPrice.innerHTML) {
      price.innerHTML = mainPrice.innerHTML;
      price.className = mainPrice.className;
      price.classList.add('price--compact');
    }

    const main = root.querySelector('.buy-actions__add [name="add"]');
    const button = this.querySelector('[data-sticky-add]');
    const label = button?.querySelector('[data-add-label]');
    if (!(main instanceof HTMLElement) || !(button instanceof HTMLElement) || !label) return;
    const state = main.dataset.state || 'add';
    const notify = root.querySelector('.notify__open');
    const text = state === 'notify' && notify ? notify.textContent : main.querySelector('[data-add-label]')?.textContent;
    // The main button reads "Added" for a moment after an add; the bar keeps its own label.
    if (text && text.trim() !== t('added')) label.textContent = text.trim();
    button.dataset.state = state;
    const disabled = state === 'sold_out' || state === 'unavailable';
    if (disabled) button.setAttribute('aria-disabled', 'true');
    else if (!main.closest('buy-form')?.adding) button.removeAttribute('aria-disabled');
  }

  /** @param {MouseEvent} event */
  onClick = (event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (target?.closest('[data-sticky-options]')) {
      this.reveal(this.root?.querySelector('option-picker, .product-variants'));
      return;
    }
    const button = target?.closest('[data-sticky-add]');
    if (button instanceof HTMLElement && button.dataset.state === 'notify') {
      // Notify me lives in the buy box: open it there.
      event.preventDefault();
      const details = this.root?.querySelector('.notify__details');
      if (details instanceof HTMLDetailsElement) details.open = true;
      this.reveal(details);
    }
  };

  /** @param {Element|null|undefined} element */
  reveal(element) {
    if (!(element instanceof HTMLElement)) return;
    element.scrollIntoView({ block: 'center', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
    const focusable = element.querySelector('input:checked, select, summary, input, button');
    if (focusable instanceof HTMLElement) focusable.focus({ preventScroll: true });
  }
}

if (!customElements.get('sticky-buy-bar')) customElements.define('sticky-buy-bar', StickyBuyBar);
