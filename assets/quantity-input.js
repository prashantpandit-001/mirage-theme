/**
 * <quantity-stepper>: minus and plus buttons around a number input. Steps follow the input's
 * step, min and max (quantity rules, stock). Typed values snap to a valid quantity on change.
 * When the input names a limit message (aria-describedby with data-min-message and
 * data-max-message), it shows when a limit is reached. Fires a bubbling change event, so forms
 * and the cart react. Shared by the product form and the cart.
 */
class QuantityStepper extends HTMLElement {
  connectedCallback() {
    this.input = this.querySelector('input');
    this.addEventListener('click', this.onClick);
    this.addEventListener('change', this.onChange);
  }

  disconnectedCallback() {
    this.removeEventListener('click', this.onClick);
    this.removeEventListener('change', this.onChange);
  }

  /** Lowest, highest valid and step for the input. */
  get bounds() {
    const input = /** @type {HTMLInputElement} */ (this.input);
    const step = Number(input.step) || 1;
    const min = input.min === '' ? 1 : Number(input.min);
    const max = input.max ? min + Math.floor((Number(input.max) - min) / step) * step : Infinity;
    return { min, max: Math.max(min, max), step };
  }

  /** @param {MouseEvent} event */
  onClick = (event) => {
    const button = event.target instanceof Element ? event.target.closest('[data-step]') : null;
    if (!button || !this.input) return;
    const { min, max, step } = this.bounds;
    const direction = Number(button.getAttribute('data-step'));
    const current = this.input.value === '' ? min : Number(this.input.value);
    const next = Math.min(max, Math.max(min, current + direction * step));
    if (next === Number(this.input.value)) {
      this.showLimit(next, next);
      return;
    }
    this.input.value = String(next);
    this.input.dispatchEvent(new Event('change', { bubbles: true }));
  };

  /** Snaps a typed value to the nearest valid quantity before others read it. */
  onChange = (/** @type {Event} */ event) => {
    if (event.target !== this.input || !this.input) return;
    const { min, max, step } = this.bounds;
    const typed = Number.parseInt(this.input.value, 10);
    const snapped = Number.isNaN(typed) ? min : min + Math.round((typed - min) / step) * step;
    const value = Math.min(max, Math.max(min, snapped));
    if (String(value) !== this.input.value) this.input.value = String(value);
    this.showLimit(value, Number.isNaN(typed) ? value : typed);
  };

  /**
   * @param {number} value - The quantity now in the input
   * @param {number} wanted - What the visitor asked for
   */
  showLimit(value, wanted) {
    const input = this.input;
    const message = input ? document.getElementById(input.getAttribute('aria-describedby') || '') : null;
    if (!input || !(message instanceof HTMLElement)) return;
    const { min, max } = this.bounds;
    let text = '';
    if (value >= max && input.dataset.maxMessage) text = input.dataset.maxMessage;
    else if (wanted < min && min > 1) text = input.dataset.minMessage || '';
    message.textContent = text;
    message.hidden = !text;
  }
}

if (!customElements.get('quantity-stepper')) customElements.define('quantity-stepper', QuantityStepper);
