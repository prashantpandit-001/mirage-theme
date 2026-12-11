/**
 * Cart: line item updates, notes, discount codes and the cart drawer.
 *
 * Every element with [data-cart-section] (the cart drawer and the cart page section) is
 * re-rendered from the Section Rendering API response bundled with each Ajax Cart API call.
 * Inside a cart section, each [data-cart-region] is swapped by name, focus is restored by id,
 * and the change is announced in the polite live region.
 *
 * Events (document-level):
 *  - listens: `theme:cart-add` (from product forms; the drawer opens it and calls preventDefault),
 *             `theme:cart-open`, `theme:cart-close`, `theme:cart-refresh`
 *  - emits:   `theme:cart-updated` detail { cart, itemCount, sections, source }
 */
import { announce, config, debounce, parseHTML, postJSON, t } from '@theme/utils';
import '@theme/quantity-stepper';

/** @returns {string[]} */
function cartSectionIds() {
  return [...document.querySelectorAll('[data-cart-section]')]
    .map((element) => element.getAttribute('data-cart-section') || '')
    .filter(Boolean);
}

// Product forms bundle these sections with every add to cart.
config.cartSections = config.cartSections || new Set();
cartSectionIds().forEach((id) => config.cartSections.add(id));

/**
 * Replaces cart regions with fresh HTML from the Section Rendering API.
 * @param {Record<string, string|null>} sections
 */
export function renderCartSections(sections) {
  if (!sections) return;
  const activeId = document.activeElement?.id;

  Object.entries(sections).forEach(([id, html]) => {
    const target = document.querySelector(`[data-cart-section="${CSS.escape(id)}"]`);
    if (!target || !html) return;
    const source = parseHTML(html);
    target.querySelectorAll('[data-cart-region]').forEach((region) => {
      const name = region.getAttribute('data-cart-region') || '';
      const next = source.querySelector(`[data-cart-region="${CSS.escape(name)}"]`);
      if (next) region.replaceWith(next);
    });
  });

  if (activeId) {
    const next = document.getElementById(activeId);
    if (next) next.focus({ preventScroll: true });
  }
}

/** Fetches the cart sections on demand, for example after a change in another tab. */
async function refreshCart() {
  const ids = cartSectionIds();
  if (!ids.length) return;
  const url = new URL(config.routes.root || '/', window.location.origin);
  url.searchParams.set('sections', ids.join(','));
  const response = await fetch(url);
  if (!response.ok) return;
  renderCartSections(await response.json());
}

/**
 * Posts to the Ajax Cart API with the cart sections bundled, re-renders and announces.
 * @param {string} endpoint
 * @param {Record<string, unknown>} body
 * @param {unknown} source
 */
async function cartRequest(endpoint, body, source) {
  const sections = cartSectionIds();
  const cart = await postJSON(`${endpoint}.js`, { ...body, sections, sections_url: window.location.pathname });
  renderCartSections(cart.sections);
  document.dispatchEvent(
    new CustomEvent('theme:cart-updated', { detail: { cart, itemCount: cart.item_count, sections: cart.sections, source } })
  );
  return cart;
}

class CartLines extends HTMLElement {
  connectedCallback() {
    this.abort = new AbortController();
    const { signal } = this.abort;
    this.addEventListener('change', this.onChange, { signal });
    this.addEventListener('click', this.onClick, { signal });
    this.addEventListener('input', this.onInput, { signal });
    this.addEventListener('keydown', this.onKeydown, { signal });
    this.saveNote = debounce((/** @type {string} */ note) => {
      postJSON(`${config.routes.cartUpdate}.js`, { note }).catch(() => {});
    }, 500);
    /** @type {Map<number, number>} */
    this.lineTimers = new Map();
  }

  /**
   * Waits for the visitor to stop stepping a line before sending one request for it.
   * @param {number} line
   * @param {number} quantity
   */
  updateLine(line, quantity) {
    window.clearTimeout(this.lineTimers.get(line));
    this.lineTimers.set(line, window.setTimeout(() => this.changeLine(line, quantity), 300));
  }

  disconnectedCallback() {
    this.abort?.abort();
  }

  /** @param {Event} event */
  onChange = (event) => {
    const input = event.target;
    if (!(input instanceof HTMLInputElement) || !input.dataset.line) return;
    this.updateLine(Number(input.dataset.line), Math.max(0, Number(input.value) || 0));
  };

  /** @param {Event} event */
  onInput = (event) => {
    if (event.target instanceof HTMLTextAreaElement && event.target.matches('[data-cart-note]')) {
      this.saveNote(event.target.value);
    }
  };

  /** @param {KeyboardEvent} event */
  onKeydown = (event) => {
    if (event.key === 'Enter' && event.target instanceof HTMLInputElement && event.target.matches('[data-discount-input]')) {
      event.preventDefault();
      this.applyDiscount();
    }
  };

  /** @param {MouseEvent} event */
  onClick = (event) => {
    if (!(event.target instanceof Element)) return;
    const remove = event.target.closest('[data-cart-remove]');
    if (remove) {
      event.preventDefault();
      this.changeLine(Number(remove.getAttribute('data-cart-remove')), 0);
      return;
    }
    if (event.target.closest('[data-discount-apply]')) {
      this.applyDiscount();
      return;
    }
    const removeCode = event.target.closest('[data-discount-remove]');
    if (removeCode) this.setDiscounts(this.currentCodes().filter((code) => code !== removeCode.getAttribute('data-discount-remove')));
  };

  /**
   * @param {number} line
   * @param {number} quantity
   */
  async changeLine(line, quantity) {
    const item = this.closest('[data-cart-section]')?.querySelector(`[data-line="${line}"]`);
    item?.setAttribute('aria-busy', 'true');
    const title = item?.querySelector('.cart-line__title')?.textContent?.trim() || '';
    try {
      const cart = await cartRequest(config.routes.cartChange, { line, quantity }, this);
      const updated = cart.items?.[line - 1];
      if (quantity > 0 && updated && updated.quantity < quantity) {
        this.showLineError(line, t('cart_quantity_limit', { quantity: updated.quantity, title }));
      }
      announce(quantity === 0 ? t('cart_item_removed', { title }) : t('cart_updated'));
      if (quantity === 0) this.focusAfterRemoval();
    } catch (error) {
      item?.removeAttribute('aria-busy');
      this.showLineError(line, /** @type {Error} */ (error).message || t('error_generic'));
    }
  }

  /** Keeps keyboard focus inside the cart after a line disappears. */
  focusAfterRemoval() {
    if (document.activeElement && document.activeElement !== document.body) return;
    const section = this.closest('[data-cart-section]');
    const target = section?.querySelector('.cart-line__title, .cart-empty a, [data-dialog-close]');
    if (target instanceof HTMLElement) target.focus();
  }

  /**
   * @param {number} line
   * @param {string} message
   */
  showLineError(line, message) {
    const region = this.closest('[data-cart-section]')?.querySelector(`[data-line-error="${line}"]`);
    if (!(region instanceof HTMLElement)) return;
    region.textContent = message;
    region.hidden = false;
  }

  /** @returns {string[]} */
  currentCodes() {
    return [...this.querySelectorAll('[data-discount-remove]')].map((button) => button.getAttribute('data-discount-remove') || '');
  }

  applyDiscount() {
    const input = this.querySelector('[data-discount-input]');
    if (!(input instanceof HTMLInputElement)) return;
    const code = input.value.trim();
    if (!code) return;
    this.setDiscounts([...new Set([...this.currentCodes(), code])], code);
  }

  /**
   * @param {string[]} codes
   * @param {string} [added]
   */
  async setDiscounts(codes, added) {
    try {
      const cart = await cartRequest(config.routes.cartUpdate, { discount: codes.join(',') }, this);
      const applied = (cart.discount_codes || []).find((/** @type {{code: string}} */ item) => item.code === added);
      if (added && (!applied || !applied.applicable)) {
        const error = document.querySelector('[data-discount-error]');
        if (error instanceof HTMLElement) {
          error.textContent = t('discount_not_applicable', { code: added });
          error.hidden = false;
        }
      } else {
        announce(t('cart_updated'));
      }
    } catch (error) {
      announce(/** @type {Error} */ (error).message || t('error_generic'));
    }
  }
}

class CartPanel extends HTMLElement {
  connectedCallback() {
    this.abort = new AbortController();
    const { signal } = this.abort;
    this.dialog = /** @type {HTMLDialogElement|null} */ (this.querySelector('dialog'));

    document.addEventListener(
      'theme:cart-add',
      (event) => {
        const detail = /** @type {CustomEvent} */ (event).detail || {};
        event.preventDefault();
        if (detail.sections) renderCartSections(detail.sections);
        else refreshCart();
        this.open(detail.opener);
      },
      { signal }
    );
    document.addEventListener('theme:cart-open', (event) => this.open(/** @type {CustomEvent} */ (event).detail?.opener), { signal });
    document.addEventListener('theme:cart-close', () => this.close(), { signal });
    document.addEventListener('theme:cart-refresh', () => refreshCart(), { signal });
  }

  disconnectedCallback() {
    this.abort?.abort();
  }

  /** @param {Element} [opener] */
  open(opener) {
    if (!this.dialog || this.dialog.open) return;
    window.Theme?.openDialog?.(this.dialog.id, opener || document.activeElement);
  }

  close() {
    this.dialog?.close();
  }
}

document.addEventListener('theme:cart-refresh', () => {
  if (!document.querySelector('cart-panel')) refreshCart();
});

if (!customElements.get('cart-lines')) customElements.define('cart-lines', CartLines);
if (!customElements.get('cart-panel')) customElements.define('cart-panel', CartPanel);
