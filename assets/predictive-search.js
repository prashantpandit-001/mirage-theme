/**
 * <predictive-search>: live search suggestions using the Predictive Search API
 * rendered through the `predictive-search` section. Implements the ARIA combobox
 * pattern with aria-activedescendant so focus stays in the input.
 */
import { config, debounce, fetchSection, t } from '@theme/utils';

class PredictiveSearch extends HTMLElement {
  connectedCallback() {
    this.input = /** @type {HTMLInputElement} */ (this.querySelector('[data-predictive-input]'));
    this.results = /** @type {HTMLElement} */ (this.querySelector('[data-predictive-results]'));
    this.status = this.querySelector('[data-predictive-status]');
    if (!this.input || !this.results) return;

    this.abort = new AbortController();
    const { signal } = this.abort;
    this.onInput = debounce(() => this.search(), 300);

    this.input.addEventListener('input', this.onInput, { signal });
    this.input.addEventListener('keydown', (event) => this.onKeyDown(event), { signal });
    this.input.addEventListener('focus', () => this.input.value.trim() && this.open(), { signal });
    this.addEventListener('focusout', (event) => {
      if (!this.contains(/** @type {Node} */ (event.relatedTarget))) this.close();
    }, { signal });
  }

  disconnectedCallback() {
    this.abort?.abort();
    this.request?.abort();
  }

  async search() {
    const terms = this.input.value.trim();
    this.request?.abort();
    if (!terms) {
      this.close();
      this.results.innerHTML = '';
      return;
    }

    this.request = new AbortController();
    this.setAttribute('aria-busy', 'true');
    const url = new URL(config.routes.predictiveSearch, window.location.origin);
    url.searchParams.set('q', terms);
    url.searchParams.set('resources[limit]', '4');
    url.searchParams.set('resources[limit_scope]', 'each');

    try {
      const doc = await fetchSection(url.toString(), 'predictive-search', this.request.signal);
      const content = doc.querySelector('[data-predictive-content]');
      if (!content) return;
      this.results.innerHTML = content.outerHTML;
      this.open();
      const count = Number(content.getAttribute('data-count') || 0);
      if (this.status) this.status.textContent = t('results_count', { count });
    } catch (error) {
      if (/** @type {Error} */ (error).name !== 'AbortError') this.close();
    } finally {
      this.removeAttribute('aria-busy');
    }
  }

  get options() {
    return /** @type {HTMLElement[]} */ ([...this.results.querySelectorAll('[role="option"]')]);
  }

  open() {
    if (!this.results.innerHTML.trim()) return;
    this.results.hidden = false;
    this.input.setAttribute('aria-expanded', 'true');
  }

  close() {
    this.results.hidden = true;
    this.input.setAttribute('aria-expanded', 'false');
    this.input.removeAttribute('aria-activedescendant');
    this.options.forEach((option) => option.setAttribute('aria-selected', 'false'));
  }

  /** @param {KeyboardEvent} event */
  onKeyDown(event) {
    const options = this.options;
    const current = options.findIndex((option) => option.getAttribute('aria-selected') === 'true');

    switch (event.key) {
      case 'ArrowDown':
      case 'ArrowUp': {
        if (!options.length) return;
        event.preventDefault();
        this.open();
        const step = event.key === 'ArrowDown' ? 1 : -1;
        const next = (current + step + options.length) % options.length;
        this.select(options, next);
        break;
      }
      case 'Enter':
        if (current >= 0 && !this.results.hidden) {
          event.preventDefault();
          options[current].click();
        }
        break;
      case 'Escape':
        if (!this.results.hidden) {
          event.preventDefault();
          event.stopPropagation();
          this.close();
        }
        break;
      default:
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
