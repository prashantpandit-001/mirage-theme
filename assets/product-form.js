/**
 * <buy-form>: adds items with the Ajax Cart API. Without JavaScript the form posts to /cart/add.
 *
 * Cart events API (document-level CustomEvents), shared with the cart drawer:
 *  - `theme:cart-add`     cancelable. detail { item, sections, source, opener }.
 *                   A listener that presents the added item (the cart drawer) calls preventDefault().
 *                   Either way the button reads "Added" for a moment.
 *  - `theme:cart-updated` detail { cart, itemCount, sections, source }. Every add, change or removal.
 * Components that need fresh HTML with the add response list section ids in
 * `window.Theme.cartSections` (a Set). They are bundled through the Section Rendering API.

 */
import { announce, config, postJSON, t } from '@theme/utils';
import '@theme/quantity-input';
import '@theme/price-tally';

class BuyForm extends HTMLElement {
  connectedCallback() {
    this.form = this.querySelector('form');
    if (!this.form) return;
    this.abort = new AbortController();
    const { signal } = this.abort;
    this.form.addEventListener('submit', (event) => this.onSubmit(event), { signal });
    this.form.addEventListener('change', (event) => this.onChange(event), { signal });

    // A separate quantity block (templates saved before quantity sat beside Add to cart) wins:
    // drop the row's own selector so the form sends one quantity.
    if (this.closest('[data-product-root]')?.querySelector('.product-quantity')) {
      this.querySelectorAll('.buy-buttons__quantity, .buy-buttons__notes').forEach((element) => element.remove());
    }

    const offset = this.form.querySelector('[data-timezone-offset]');
    if (offset instanceof HTMLInputElement) offset.value = String(new Date().getTimezoneOffset());
  }

  disconnectedCallback() {
    this.abort?.abort();
  }

  /** @param {Event} event */
  onChange(event) {
    const target = event.target;
    if (target instanceof HTMLInputElement && target.matches('[data-gift-recipient-toggle]')) {
      const fields = this.form.querySelector('[data-gift-recipient-fields]');
      if (fields instanceof HTMLFieldSetElement) fields.disabled = !target.checked;
    }
  }

  /** @param {SubmitEvent} event */
  async onSubmit(event) {
    event.preventDefault();
    const button = this.form.querySelector('[type="submit"][name="add"]');
    if (!(button instanceof HTMLButtonElement) || this.adding) return;
    if (button.getAttribute('aria-disabled') === 'true') return;
    if (!this.form.checkValidity()) {
      this.form.reportValidity();
      return;
    }

    this.setError('');
    const opener = event.submitter instanceof HTMLElement ? event.submitter : button;
    // A plain disabled look while the request runs; aria-disabled keeps focus on the button.
    const buttons = [...new Set([button, opener])];
    this.adding = true;
    buttons.forEach((element) => element.setAttribute('aria-disabled', 'true'));

    const body = new FormData(this.form);
    const sectionIds = [...(config.cartSections || [])];
    if (sectionIds.length) {
      body.append('sections', sectionIds.join(','));
      body.append('sections_url', window.location.pathname);
    }

    let added = false;
    try {
      const item = await postJSON(`${config.routes.cartAdd}.js`, body);
      const cart = await fetch(`${config.routes.cart}.js`).then((response) => response.json());
      added = true;

      // Drawer: the cart drawer handles this event and opens. Page: only the count updates.
      const handled = !document.dispatchEvent(
        new CustomEvent('theme:cart-add', {
          cancelable: true,
          detail: { item, sections: item.sections, source: this, opener },
        })
      );
      document.dispatchEvent(
        new CustomEvent('theme:cart-updated', {
          detail: { cart, itemCount: cart.item_count, sections: item.sections, source: this },
        })
      );
      announce(t('added_to_cart'));

      if (handled) {
        const dialog = this.closest('dialog');
        if (dialog?.open) dialog.close();
      }
      this.resetQuantity();
    } catch (error) {
      this.setError(/** @type {Error} */ (error).message || t('error_generic'));
    } finally {
      this.adding = false;
      buttons.forEach((element) => {
        element.removeAttribute('aria-disabled');
        if (added) this.flashAdded(element);
      });
    }
  }

  /**
   * Shows "Added" on the button for a moment, then its own label again.
   * @param {HTMLElement} button
   */
  flashAdded(button) {
    const label = button.querySelector('[data-add-label]') || button.querySelector('span');
    if (!label || label.textContent === t('added')) return;
    const text = label.textContent;
    label.textContent = t('added');
    window.setTimeout(() => {
      if (label.isConnected) label.textContent = text;
    }, 2000);
  }

  /** Puts the quantity back to its lowest value after an add, and lets the price follow. */
  resetQuantity() {
    const input = this.form.elements.namedItem('quantity');
    if (!(input instanceof HTMLInputElement)) return;
    const min = input.min || '1';
    if (input.value === min) return;
    input.value = min;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }

  /** @param {string} message */
  setError(message) {
    const region = this.querySelector('[data-form-error]');
    if (!(region instanceof HTMLElement)) return;
    region.textContent = message;
    region.hidden = !message;
  }
}

if (!customElements.get('buy-form')) customElements.define('buy-form', BuyForm);
