/**
 * <predictive-search>: inline header search with a results panel under the header.
 * - Small screens: the search icon expands a search bar under the header and focuses it.
 * - Two or more characters fetch results (250 ms debounce); a new request cancels the old one.
 * - ARIA combobox with aria-activedescendant: arrows move, Enter picks, Escape closes.
 * - A suggestion fills the field and shows its results; Enter with nothing picked submits.
 * - Escape, the page overlay, clearing the field or leaving the search closes the panel.
 */
import { config, debounce, fetchSection, t } from '@theme/utils';

const MIN_CHARS = 2;

class PredictiveSearch extends HTMLElement {
  connectedCallback() {
    this.input = /** @type {HTMLInputElement} */ (this.querySelector('[data-predictive-input]'));
    this.toggle = this.querySelector('[data-search-toggle]');
    this.panel = this.querySelector('[data-predictive-panel]');
    this.results = this.querySelector('[data-predictive-results]');
    this.overlay = this.querySelector('[data-predictive-overlay]');
    this.status = this.querySelector('[data-predictive-status]');
    if (!this.input) return;

    this.abort = new AbortController();
    const { signal } = this.abort;

    this.toggle?.addEventListener('click', (event) => {
      event.preventDefault();
      this.setExpanded(!this.classList.contains('is-expanded'));
    }, { signal });
    this.addEventListener('keydown', (event) => this.onKeyDown(event), { signal });
    this.addEventListener('focusout', (event) => {
      if (!this.contains(/** @type {Node|null} */ (event.relatedTarget))) this.close();
    }, { signal });
    if (!this.hasAttribute('data-enabled') || !this.panel || !this.results) return;

    const debounced = debounce(() => this.search(), 250);
    this.input.addEventListener('input', () => {
      if (this.input.value.trim().length < MIN_CHARS) {
        this.request?.abort();
        this.close();
      } else {
        debounced();
      }
    }, { signal });
    this.input.addEventListener('focus', () => {
      if (this.input.value.trim().length >= MIN_CHARS && this.options.length) this.open();
    }, { signal });
    this.overlay?.addEventListener('click', () => this.close(), { signal });
    this.results.addEventListener('click', (event) => {
      const suggestion = event.target instanceof Element ? event.target.closest('[data-suggestion]') : null;
      if (!(suggestion instanceof HTMLElement)) return;
      event.preventDefault();
      this.useSuggestion(suggestion);
    }, { signal });
  }

  disconnectedCallback() {
    this.abort?.abort();
    this.request?.abort();
  }

  /** Small screens: show or hide the search bar under the header. @param {boolean} expanded */
  setExpanded(expanded) {
    this.classList.toggle('is-expanded', expanded);
    this.toggle?.setAttribute('aria-expanded', String(expanded));
    if (expanded) {
      this.input.focus();
    } else {
      this.close();
      if (this.toggle instanceof HTMLElement) this.toggle.focus();
    }
  }

  /** @param {HTMLElement} suggestion */
  useSuggestion(suggestion) {
    this.input.value = suggestion.dataset.suggestion || '';
    this.input.focus();
    this.search();
  }

  async search() {
    const terms = this.input.value.trim();
    this.request?.abort();
    if (terms.length < MIN_CHARS) return;

    this.request = new AbortController();
    this.setAttribute('aria-busy', 'true');
    const url = new URL(config.routes.predictiveSearch, window.location.origin);
    url.searchParams.set('q', terms);
    url.searchParams.set('resources[type]', this.dataset.types || 'product');
    url.searchParams.set('resources[limit]', this.dataset.limit || '4');
    url.searchParams.set('resources[limit_scope]', 'each');

    try {
      const doc = await fetchSection(url.toString(), 'predictive-search', this.request.signal);
      const content = doc.querySelector('[data-predictive-content]');
      if (!content || !this.results) return;
      this.results.innerHTML = content.outerHTML;
      this.input.removeAttribute('aria-activedescendant');
      if (this.status) this.status.textContent = t('results_count', { count: Number(content.getAttribute('data-count') || 0) });
      if (this.input.value.trim().length >= MIN_CHARS) this.open();
      this.removeAttribute('aria-busy');
    } catch (error) {
      if (/** @type {Error} */ (error).name !== 'AbortError') this.removeAttribute('aria-busy');
    }
  }

  get isOpen() {
    return Boolean(this.panel && !this.panel.hidden);
  }

  get options() {
    return /** @type {HTMLElement[]} */ ([...(this.results?.querySelectorAll('[role="option"]') || [])]);
  }

  open() {
    if (!this.panel) return;
    this.panel.hidden = false;
    if (this.overlay instanceof HTMLElement) this.overlay.hidden = false;
    this.classList.add('is-open');
    this.input.setAttribute('aria-expanded', 'true');
  }

  close() {
    if (!this.panel) return;
    this.panel.hidden = true;
    if (this.overlay instanceof HTMLElement) this.overlay.hidden = true;
    this.classList.remove('is-open');
    this.input.setAttribute('aria-expanded', 'false');
    this.input.removeAttribute('aria-activedescendant');
    this.options.forEach((option) => option.setAttribute('aria-selected', 'false'));
  }

  /** @param {KeyboardEvent} event */
  onKeyDown(event) {
    if (event.key === 'Escape') {
      if (this.isOpen) {
        event.preventDefault();
        this.close();
        this.input.focus();
      } else if (this.classList.contains('is-expanded')) {
        event.preventDefault();
        this.setExpanded(false);
      }
      return;
    }
    if (event.target !== this.input || !this.isOpen) return;

    const options = this.options;
    const current = options.findIndex((option) => option.getAttribute('aria-selected') === 'true');
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (!options.length) return;
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      this.select(options, (current + step + options.length) % options.length);
    } else if (event.key === 'Enter' && current >= 0) {
      event.preventDefault();
      const option = options[current];
      if (option.hasAttribute('data-suggestion')) this.useSuggestion(option);
      else option.click();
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
