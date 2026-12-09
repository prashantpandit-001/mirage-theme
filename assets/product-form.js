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
import { announce, config, parseHTML, postJSON, t } from '@theme/utils';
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
    this.addEventListener('submit', (event) => this.onNotify(event), { signal });
    this.lastState = this.state;
    this.closest('[data-product-root]')?.addEventListener('theme:variant-change', () => this.onVariant(), { signal });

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
    if (target instanceof HTMLInputElement && target.name === 'selling_plan') this.onPlan(target);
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
   * Pre-book: with a pre-order selling plan (no recurring deliveries, a best guess) the button
   * reads the pre-book label; other plans read Add to cart.
   * @param {HTMLInputElement} radio
   */
  onPlan(radio) {
    const button = this.form.querySelector('[data-label-prebook]');
    const label = button?.querySelector('[data-add-label]');
    if (!(button instanceof HTMLElement) || !label) return;
    const preorder = radio.hasAttribute('data-preorder');
    label.textContent = (preorder ? button.dataset.labelPrebook : button.dataset.labelAdd) || '';
    button.dataset.state = preorder ? 'prebook' : 'add';
    const message = this.querySelector('[data-prebook-message]');
    if (message instanceof HTMLElement) message.hidden = !preorder;
    this.onVariant();
  }

  /** Label of what the visitor can do now: Add to cart, Pre-book now, Notify me or Sold out. */
  get state() {
    const notify = this.querySelector('.notify__open');
    if (notify) return notify.textContent?.trim() || '';
    return this.querySelector('[data-add-label]')?.textContent?.trim() || '';
  }

  /** Says the new button state when a variant change alters it (the button region was replaced). */
  onVariant() {
    const state = this.state;
    if (state === this.lastState) return;
    this.lastState = state;
    const live = this.querySelector('[data-buy-live]');
    if (live) live.textContent = state;
  }

  /**
   * Back in stock request: posts Shopify's contact form without leaving the page. Filled spam traps
   * get a quiet "sent". When Shopify asks for its spam check, the form posts normally instead.
   * @param {SubmitEvent} event
   */
  async onNotify(event) {
    const form = event.target;
    if (!(form instanceof HTMLFormElement) || !form.classList.contains('notify')) return;
    event.preventDefault();
    const status = form.querySelector('[data-notify-status]');
    const error = form.querySelector('[data-notify-error]');
    const button = form.querySelector('[type="submit"]');
    if (!(status instanceof HTMLElement) || !(error instanceof HTMLElement) || button?.getAttribute('aria-disabled') === 'true') return;
    status.hidden = true;
    error.hidden = true;

    const trap = form.elements.namedItem('notify_website');
    if (trap instanceof HTMLInputElement && trap.value) {
      status.hidden = false;
      return;
    }

    button?.setAttribute('aria-disabled', 'true');
    try {
      const body = new FormData(form);
      body.delete('notify_website');
      const response = await fetch(form.action, { method: 'POST', body });
      const url = new URL(response.url);
      if (url.pathname.includes('/challenge')) {
        form.submit();
        return;
      }
      if (url.searchParams.get('contact_posted') === 'true') {
        status.hidden = false;
        return;
      }
      const doc = parseHTML(await response.text());
      const message = doc.querySelector(`#${CSS.escape(form.id)} [data-notify-error]`)?.textContent?.trim();
      throw new Error(message || t('notify_error'));
    } catch (failure) {
      error.textContent = /** @type {Error} */ (failure).message || t('notify_error');
      error.hidden = false;
    } finally {
      button?.removeAttribute('aria-disabled');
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
