/**
 * <quantity-stepper>: minus and plus buttons around a number input. Steps follow the input's
 * step, min and max (quantity rules). Fires a bubbling change event, so forms and the cart react.
 * Shared by the product form and the cart.
 */
class QuantityStepper extends HTMLElement {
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
    const min = this.input.min === '' ? 1 : Number(this.input.min);
    const max = this.input.max ? Number(this.input.max) : Infinity;
    const direction = Number(button.getAttribute('data-step'));
    const current = this.input.value === '' ? min : Number(this.input.value);
    const next = Math.min(max, Math.max(min, current + direction * step));
    if (next === Number(this.input.value)) return;
    this.input.value = String(next);
    this.input.dispatchEvent(new Event('change', { bubbles: true }));
  };
}

if (!customElements.get('quantity-stepper')) customElements.define('quantity-stepper', QuantityStepper);
