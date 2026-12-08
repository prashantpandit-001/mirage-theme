/**
 * <search-suggestions>: shared by both header search styles (data-mode).
 * - drawer: lives in the search drawer; results replace the popular searches while typing.
 * - inline: lives in the header; a results panel opens under the header from two
 *   characters, over a light page overlay. Small screens expand a search bar from the icon.
 * Both: Predictive Search through the `predictive-search` section, 250 ms debounce, the
 * previous request cancelled, ARIA combobox with arrow keys, and Enter with nothing
 * picked submits the form to the search page.
 */
import { config, debounce, fetchSection, t } from '@theme/utils';

const MIN_CHARS = 2;

class SearchSuggestions extends HTMLElement {
  connectedCallback() {
    this.inline = this.dataset.mode === 'inline';
    this.input = /** @type {HTMLInputElement} */ (this.querySelector('[data-predictive-input]'));
    this.results = this.querySelector('[data-predictive-results]');
    this.panel = this.querySelector('[data-predictive-panel]');
    this.overlay = this.querySelector('[data-predictive-overlay]');
    this.empty = this.querySelector('[data-predictive-empty]');
    this.status = this.querySelector('[data-predictive-status]');
    this.toggle = this.querySelector('[data-search-toggle]');
    this.clearButton = this.querySelector('[data-predictive-clear]');
    if (!this.input) return;

    this.abort = new AbortController();
    const { signal } = this.abort;

    this.toggle?.addEventListener('click', (event) => {
      event.preventDefault();
      this.setExpanded(!this.classList.contains('is-expanded'));
    }, { signal });
    this.clearButton?.addEventListener('click', () => this.clear(), { signal });
    this.input.addEventListener('input', () => this.onInput(), { signal });
    this.addEventListener('keydown', (event) => this.onKeyDown(event), { signal });
    if (this.inline) {
      this.addEventListener('focusout', (event) => {
        if (!this.contains(/** @type {Node|null} */ (event.relatedTarget))) this.close();
      }, { signal });
      this.overlay?.addEventListener('click', () => this.close(), { signal });
    }
    if (!this.enabled) return;

    this.debouncedSearch = debounce(() => this.search(), 250);
    this.input.addEventListener('focus', () => {
      if (this.hasTerms && this.options.length) this.open();
    }, { signal });
    this.results?.addEventListener('click', (event) => {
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

  get enabled() {
    return this.hasAttribute('data-enabled') && Boolean(this.results);
  }

  get hasTerms() {
    return this.input.value.trim().length >= MIN_CHARS;
  }

  get options() {
    return /** @type {HTMLElement[]} */ ([...(this.results?.querySelectorAll('[role="option"]') || [])]);
  }

  get isOpen() {
    return this.inline ? Boolean(this.panel && !this.panel.hidden) : this.options.length > 0;
  }

  onInput() {
    const typed = this.input.value.trim().length > 0;
    if (this.clearButton) this.clearButton.hidden = !typed;
    if (this.empty instanceof HTMLElement) this.empty.hidden = typed;
    if (!this.enabled) return;
    if (this.hasTerms) {
      this.debouncedSearch?.();
    } else {
      this.request?.abort();
      this.setBusy(false);
      this.render('');
      this.close();
    }
  }

  clear() {
    this.input.value = '';
    this.onInput();
    this.input.focus();
  }

  /** Inline style on small screens: show or hide the search bar under the header. @param {boolean} expanded */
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

  /** A suggestion fills the field and shows its own results. @param {HTMLElement} suggestion */
  useSuggestion(suggestion) {
    this.input.value = suggestion.dataset.suggestion || '';
    this.input.focus();
    this.onInput();
    this.search();
  }

  async search() {
    this.request?.abort();
    if (!this.hasTerms) return;

    this.request = new AbortController();
    this.setBusy(true);
    const url = new URL(config.routes.predictiveSearch, window.location.origin);
    url.searchParams.set('q', this.input.value.trim());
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
      if (this.hasTerms) this.open();
      this.setBusy(false);
    } catch (error) {
      if (/** @type {Error} */ (error).name !== 'AbortError') this.setBusy(false);
    }
  }

  /** @param {boolean} busy */
  setBusy(busy) {
    this.toggleAttribute('aria-busy', busy);
  }

  /** @param {string} html */
  render(html) {
    if (this.results) this.results.innerHTML = html;
    this.input.removeAttribute('aria-activedescendant');
    if (!this.inline) this.input.setAttribute('aria-expanded', String(this.options.length > 0));
  }

  open() {
    if (!this.inline || !this.panel) return;
    this.panel.hidden = false;
    if (this.overlay instanceof HTMLElement) this.overlay.hidden = false;
    this.classList.add('is-open');
    this.input.setAttribute('aria-expanded', 'true');
  }

  close() {
    this.input.removeAttribute('aria-activedescendant');
    this.options.forEach((option) => option.setAttribute('aria-selected', 'false'));
    if (!this.inline || !this.panel) return;
    this.panel.hidden = true;
    if (this.overlay instanceof HTMLElement) this.overlay.hidden = true;
    this.classList.remove('is-open');
    this.input.setAttribute('aria-expanded', 'false');
  }

  /** @param {KeyboardEvent} event */
  onKeyDown(event) {
    if (event.key === 'Escape' && this.inline) {
      // In the drawer, Escape is left to the dialog, which closes it and restores focus.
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

if (!customElements.get('search-suggestions')) customElements.define('search-suggestions', SearchSuggestions);
