/**
 * <product-form>: adds items with the Ajax Cart API. Without JavaScript the form posts to /cart/add.
 *
 * Cart events API (document-level CustomEvents), shared with the cart drawer:
 *  - `cart:add`     cancelable. detail { item, sections, source, opener }.
 *                   A listener that presents the added item (the cart drawer) calls preventDefault();
 *                   when nobody does, the form shows an inline "Added to cart · View cart" message.
 *  - `cart:updated` detail { cart, itemCount, sections, source }. Every add, change or removal.
 * Components that need fresh HTML with the add response list section ids in
 * `window.Theme.cartSections` (a Set). They are bundled through the Section Rendering API.
 *
 * Also defines <quantity-input> (stepper buttons that respect quantity rules).
 */
import { announce, config, postJSON, t } from '@theme/utils';

class ProductForm extends HTMLElement {
  connectedCallback() {
    this.form = this.querySelector('form');
    if (!this.form) return;
    this.abort = new AbortController();
    const { signal } = this.abort;
    this.form.addEventListener('submit', (event) => this.onSubmit(event), { signal });
    this.form.addEventListener('change', (event) => this.onChange(event), { signal });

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
    if (!(button instanceof HTMLButtonElement)) return;
    if (button.getAttribute('aria-disabled') === 'true' || button.getAttribute('aria-busy') === 'true') return;
    if (!this.form.checkValidity()) {
      this.form.reportValidity();
      return;
    }

    this.setError('');
    this.setStatus(false);
    const opener = event.submitter instanceof HTMLElement ? event.submitter : button;
    const busy = [button, opener];
    busy.forEach((element) => element.setAttribute('aria-busy', 'true'));

    const body = new FormData(this.form);
    const sectionIds = [...(config.cartSections || [])];
    if (sectionIds.length) {
      body.append('sections', sectionIds.join(','));
      body.append('sections_url', window.location.pathname);
    }

    try {
      const item = await postJSON(`${config.routes.cartAdd}.js`, body);
      const cart = await fetch(`${config.routes.cart}.js`).then((response) => response.json());

      const handled = !document.dispatchEvent(
        new CustomEvent('cart:add', {
          cancelable: true,
          detail: { item, sections: item.sections, source: this, opener },
        })
      );
      document.dispatchEvent(
        new CustomEvent('cart:updated', {
          detail: { cart, itemCount: cart.item_count, sections: item.sections, source: this },
        })
      );
      announce(t('added_to_cart'));

      if (handled) {
        const dialog = this.closest('dialog');
        if (dialog?.open) dialog.close();
      } else {
        this.setStatus(true);
      }
    } catch (error) {
      this.setError(/** @type {Error} */ (error).message || t('error_generic'));
    } finally {
      busy.forEach((element) => element.removeAttribute('aria-busy'));
    }
  }

  /** @param {boolean} visible */
  setStatus(visible) {
    const status = this.querySelector('[data-form-status]');
    if (status instanceof HTMLElement) status.hidden = !visible;
  }

  /** @param {string} message */
  setError(message) {
    const region = this.querySelector('[data-form-error]');
    if (!(region instanceof HTMLElement)) return;
    region.textContent = message;
    region.hidden = !message;
  }
}

class QuantityInput extends HTMLElement {
  connectedCallback() {
    this.input = this.querySelector('input');
    this.addEventListener('click', this.onClick);
  }

  disconnectedCallback() {
    this.removeEventListener('click', this.onClick);
  }

  /** @param {MouseEvent} event */
  onClick = (event) => {
    const button = event.target instanceof Element ? event.target.closest('[data-step]') : null;
    if (!button || !this.input) return;
    const step = Number(this.input.step) || 1;
    const min = Number(this.input.min) || 1;
    const max = this.input.max ? Number(this.input.max) : Infinity;
    const direction = Number(button.getAttribute('data-step'));
    const next = Math.min(max, Math.max(min, (Number(this.input.value) || min) + direction * step));
    if (next === Number(this.input.value)) return;
    this.input.value = String(next);
    this.input.dispatchEvent(new Event('change', { bubbles: true }));
  };
}

if (!customElements.get('product-form')) customElements.define('product-form', ProductForm);
if (!customElements.get('quantity-input')) customElements.define('quantity-input', QuantityInput);
