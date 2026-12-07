/**
 * <predictive-search>: live suggestions and product matches in the search drawer, using the
 * Predictive Search API rendered through the `predictive-search` section.
 * - Debounced input (250 ms); each new request cancels the one in flight.
 * - ARIA combobox with aria-activedescendant, so focus stays in the input.
 * - Enter with no option selected submits the form to the search page.
 */
import { config, debounce, fetchSection, t } from '@theme/utils';

class PredictiveSearch extends HTMLElement {
  connectedCallback() {
    this.input = /** @type {HTMLInputElement} */ (this.querySelector('[data-predictive-input]'));
    this.results = this.querySelector('[data-predictive-results]');
    this.empty = this.querySelector('[data-predictive-empty]');
    this.loading = this.querySelector('[data-predictive-loading]');
    this.status = this.querySelector('[data-predictive-status]');
    this.clearButton = this.querySelector('[data-predictive-clear]');
    if (!this.input) return;

    this.abort = new AbortController();
    const { signal } = this.abort;
    this.input.addEventListener('input', () => this.onChange(), { signal });
    this.clearButton?.addEventListener('click', () => this.clear(), { signal });
    if (!this.hasAttribute('data-enabled') || !this.results) return;

    this.onInput = debounce(() => this.search(), 250);
    this.input.addEventListener('input', this.onInput, { signal });
    this.input.addEventListener('keydown', (event) => this.onKeyDown(event), { signal });
  }

  disconnectedCallback() {
    this.abort?.abort();
    this.request?.abort();
  }

  /** Shows the clear button and the popular searches only when they make sense. */
  onChange() {
    const hasTerms = this.input.value.trim().length > 0;
    if (this.clearButton) this.clearButton.hidden = !hasTerms;
    if (this.empty instanceof HTMLElement) this.empty.hidden = hasTerms;
  }

  clear() {
    this.input.value = '';
    this.onChange();
    this.request?.abort();
    this.render('');
    this.input.focus();
  }

  async search() {
    const terms = this.input.value.trim();
    this.request?.abort();
    if (!terms) {
      this.render('');
      return;
    }

    this.request = new AbortController();
    this.setBusy(true);
    const url = new URL(config.routes.predictiveSearch, window.location.origin);
    url.searchParams.set('q', terms);
    url.searchParams.set('resources[type]', this.dataset.types || 'product');
    url.searchParams.set('resources[limit]', this.dataset.limit || '4');
    url.searchParams.set('resources[limit_scope]', 'each');

    try {
      const doc = await fetchSection(url.toString(), 'predictive-search', this.request.signal);
      const content = doc.querySelector('[data-predictive-content]');
      if (!content) return;
      this.render(content.outerHTML);
      const count = Number(content.getAttribute('data-count') || 0);
      if (this.status) this.status.textContent = t('results_count', { count });
      this.setBusy(false);
    } catch (error) {
      if (/** @type {Error} */ (error).name !== 'AbortError') this.setBusy(false);
    }
  }

  /** @param {boolean} busy */
  setBusy(busy) {
    this.toggleAttribute('aria-busy', busy);
    if (this.loading instanceof HTMLElement) this.loading.hidden = !busy;
  }

  /** @param {string} html */
  render(html) {
    if (!this.results) return;
    this.results.innerHTML = html;
    this.input.setAttribute('aria-expanded', String(this.options.length > 0));
    this.input.removeAttribute('aria-activedescendant');
  }

  get options() {
    return /** @type {HTMLElement[]} */ ([...(this.results?.querySelectorAll('[role="option"]') || [])]);
  }

  /** @param {KeyboardEvent} event */
  onKeyDown(event) {
    const options = this.options;
    const current = options.findIndex((option) => option.getAttribute('aria-selected') === 'true');

    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (!options.length) return;
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      this.select(options, (current + step + options.length) % options.length);
    } else if (event.key === 'Enter' && current >= 0) {
      event.preventDefault();
      options[current].click();
    }
  }

  /** @param {HTMLElement[]} options @param {number} index */
  select(options, index) {
    options.forEach((option, i) => option.setAttribute('aria-selected', String(i === index)));
    const active = options[index];
    this.input.setAttribute('aria-activedescendant', active.id);
    active.scrollIntoView({ block: 'nearest' });
  }
}

if (!customElements.get('predictive-search')) customElements.define('predictive-search', PredictiveSearch);
