/**
 * <product-form>: adds items to the cart with the Ajax Cart API and refreshes
 * the cart drawer through the Section Rendering API (bundled section response).
 * Without JavaScript the wrapped form posts to /cart/add as usual.
 */
import { announce, config, postJSON, t } from '@theme/utils';

class ProductForm extends HTMLElement {
  connectedCallback() {
    this.form = this.querySelector('form');
    if (!this.form) return;
    this.abort = new AbortController();
    this.form.addEventListener('submit', (event) => this.onSubmit(event), { signal: this.abort.signal });
  }

  disconnectedCallback() {
    this.abort?.abort();
  }

  get submitButton() {
    return /** @type {HTMLButtonElement|null} */ (this.form.querySelector('[type="submit"][name="add"]'));
  }

  /** @param {SubmitEvent} event */
  async onSubmit(event) {
    event.preventDefault();
    const button = this.submitButton;
    if (!button || button.getAttribute('aria-disabled') === 'true' || button.disabled) return;

    this.setError('');
    button.setAttribute('aria-busy', 'true');

    const body = new FormData(this.form);
    const drawer = document.querySelector('cart-drawer');
    if (drawer) {
      body.append('sections', drawer.sectionIds.join(','));
      body.append('sections_url', window.location.pathname);
    }

    try {
      const item = await postJSON(`${config.routes.cartAdd}.js`, body);
      const cart = await fetch(`${config.routes.cart}.js`).then((response) => response.json());
      document.dispatchEvent(
        new CustomEvent('cart:updated', { detail: { itemCount: cart.item_count, sections: item.sections, source: this } })
      );
      announce(t('added_to_cart'));

      const dialog = this.closest('dialog');
      if (dialog?.open) dialog.close();

      if (drawer) {
        drawer.open(button);
      } else if (config.settings.cartType === 'page') {
        this.showAddedState(button);
      }
    } catch (error) {
      this.setError(/** @type {Error} */ (error).message);
    } finally {
      button.removeAttribute('aria-busy');
    }
  }

  /** @param {HTMLButtonElement} button */
  showAddedState(button) {
    const label = button.querySelector('span');
    if (!label) return;
    const original = label.innerHTML;
    label.textContent = t('added_to_cart');
    window.setTimeout(() => {
      label.innerHTML = original;
    }, 2500);
  }

  /** @param {string} message */
  setError(message) {
    const region = this.querySelector('[data-form-error]');
    if (!region) return;
    region.textContent = message;
    region.hidden = !message;
  }
}

if (!customElements.get('product-form')) customElements.define('product-form', ProductForm);
