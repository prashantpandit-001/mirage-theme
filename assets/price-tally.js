/**
 * <price-tally>: keeps the product price in step with the chosen quantity, without a request.
 *
 * Reads the variant's prices from [data-price-data] (integer cents: price, compare, volume price
 * breaks, selling plan prices) and the quantity and selling plan inputs of the product root.
 * With data-show-total="true" and more than one item, the price shows the total and a line
 * "2 x Rs. 500.00 · Save Rs. 200.00". Re-reads the data after `theme:variant-change`.
 */
import { config, formatMoney, t } from '@theme/utils';

const PLACEHOLDERS = [
  'amount',
  'amount_with_comma_separator',
  'amount_with_apostrophe_separator',
  'amount_with_space_separator',
  'amount_with_period_and_space_separator',
  'amount_no_decimals',
  'amount_no_decimals_with_comma_separator',
  'amount_no_decimals_with_space_separator',
];

/**
 * The money format that reproduces the server's price text. Uses the theme's format when it does;
 * otherwise (another market's currency) reads the format from the text itself.
 * @param {string} text - Server-rendered price, such as "€58,90"
 * @param {number} cents - The amount that text shows
 */
function formatFrom(text, cents) {
  const plain = text.trim();
  if (formatMoney(cents) === plain) return config.moneyFormat;
  for (const key of PLACEHOLDERS) {
    const number = formatMoney(cents, `{{${key}}}`);
    if (plain.includes(number)) return plain.replace(number, `{{${key}}}`);
  }
  return config.moneyFormat;
}

class PriceTally extends HTMLElement {
  connectedCallback() {
    this.root = this.closest('[data-product-root]') || document;
    this.abort = new AbortController();
    const options = { signal: this.abort.signal, passive: true };
    this.root.addEventListener('input', this.onInput, options);
    this.root.addEventListener('change', this.onInput, options);
    this.root.addEventListener('theme:variant-change', () => this.update(), options);
    this.update();
  }

  disconnectedCallback() {
    this.abort?.abort();
  }

  /** @param {Event} event */
  onInput = (event) => {
    const target = event.target;
    if (target instanceof HTMLInputElement && (target.name === 'quantity' || target.name === 'selling_plan')) this.update();
  };

  /** The chosen quantity, kept within the input's limits. */
  get quantity() {
    const input = this.root.querySelector('input[name="quantity"]');
    if (!(input instanceof HTMLInputElement)) return 1;
    const min = Number(input.min) || 1;
    const max = input.max ? Number(input.max) : Infinity;
    const value = Number.parseInt(input.value, 10);
    return Math.min(max, Math.max(min, Number.isNaN(value) ? min : value));
  }

  update() {
    const source = this.querySelector('[data-price-data]');
    const current = this.querySelector('.price__current');
    if (!source || !(current instanceof HTMLElement)) return;
    /** @type {{ price: number, compare: number, breaks: [number, number][], plans: Record<string, [number, number]> }} */
    const data = JSON.parse(source.textContent || '{}');
    const quantity = this.quantity;

    const plan = this.root.querySelector('input[name="selling_plan"]:checked');
    const planPrices = plan instanceof HTMLInputElement && plan.value ? data.plans?.[plan.value] : undefined;

    const badge = this.querySelector('[data-plan-badge]');
    if (badge instanceof HTMLElement) badge.hidden = !plan?.hasAttribute('data-preorder');

    let unit = data.price;
    let compareUnit = data.compare;
    if (planPrices) {
      [unit, compareUnit] = planPrices;
    } else {
      // Volume pricing: the break with the highest minimum the quantity reaches.
      const reached = (data.breaks || []).filter(([minimum]) => quantity >= minimum).sort((a, b) => a[0] - b[0]).pop();
      if (reached) {
        unit = reached[1];
        compareUnit = Math.max(compareUnit, data.price);
      }
    }
    if (compareUnit <= unit) compareUnit = 0;

    const total = this.dataset.showTotal === 'true' && quantity > 1;
    const shown = total ? unit * quantity : unit;
    const shownCompare = total ? compareUnit * quantity : compareUnit;

    // The server's text stays while nothing differs from it, and sets the format for the rest.
    if (!current.dataset.base) current.dataset.base = current.textContent || '';
    const format = formatFrom(current.dataset.base, data.price);
    /** @param {number} cents */
    const money = (cents) => formatMoney(cents, format);
    current.textContent = shown === data.price && !planPrices ? current.dataset.base : money(shown);

    const price = current.closest('.price');
    let compare = price?.querySelector('.price__compare');
    if (shownCompare && price && !compare) {
      compare = document.createElement('s');
      compare.className = 'price__compare';
      current.after(compare);
    }
    if (compare instanceof HTMLElement) {
      if (!compare.dataset.base) compare.dataset.base = compare.textContent || '';
      compare.hidden = !shownCompare;
      compare.textContent = shownCompare === data.compare && !planPrices ? compare.dataset.base : money(shownCompare);
    }
    price?.classList.toggle('price--on-sale', Boolean(shownCompare));

    const line = this.querySelector('[data-price-total]');
    if (line instanceof HTMLElement) {
      line.hidden = !total;
      if (total) {
        const each = t('price_each', { quantity, price: money(unit) });
        const save = compareUnit ? t('price_save', { amount: money((compareUnit - unit) * quantity) }) : '';
        line.textContent = save ? `${each} · ${save}` : each;
      }
    }
  }
}

if (!customElements.get('price-tally')) customElements.define('price-tally', PriceTally);
