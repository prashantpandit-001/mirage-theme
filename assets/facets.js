/**
 * <collection-facets>: Storefront Filtering, sorting and pagination through the Section Rendering API.
 * - Filters and sort apply on change (price inputs after a short pause)
 * - Active filter chips, clear all and page links load in place
 * - Load more appends the next page
 * - History: every change gets its own URL; back and forward re-render the results
 * - Focus stays on the control that changed; after links, focus moves to the results count
 * - The filter form lives in the sidebar on large screens and moves into the drawer on small ones
 * Without JavaScript, the form and links work as normal page loads.
 */
import { announce, debounce, fetchSection } from '@theme/utils';

const LARGE = window.matchMedia('(min-width: 990px)');

class CollectionFacets extends HTMLElement {
  connectedCallback() {
    this.abort = new AbortController();
    const { signal } = this.abort;

    this.addEventListener('change', this.onChange, { signal });
    this.addEventListener('input', this.onInput, { signal });
    this.addEventListener('click', this.onClick, { signal });
    this.addEventListener('submit', (event) => {
      event.preventDefault();
      this.render(this.queryFromForm());
    }, { signal });
    window.addEventListener('popstate', () => this.render(window.location.search.slice(1), { push: false }), { signal });

    this.debouncedPrice = debounce(() => this.render(this.queryFromForm()), 700);

    // Keep one filter form: sidebar on large screens, drawer on small ones.
    this.drawer = /** @type {HTMLDialogElement|null} */ (document.getElementById(this.dataset.drawer || ''));
    this.querySelector('[data-facets-open]')?.addEventListener('click', () => this.placeForm(true), { signal });
    this.drawer?.addEventListener('close', () => this.placeForm(false), { signal });
    LARGE.addEventListener('change', () => this.placeForm(false), { signal });
  }

  disconnectedCallback() {
    this.abort?.abort();
    this.request?.abort();
  }

  get form() {
    return /** @type {HTMLFormElement|null} */ (document.getElementById(this.dataset.form || ''));
  }

  /** Moves the form into the drawer while it is open on small screens, and back to the sidebar after. */
  placeForm(opening = false) {
    const form = this.form;
    const sidebar = this.querySelector('[data-facets-slot="sidebar"]');
    const drawerSlot = this.drawer?.querySelector('[data-facets-slot="drawer"]');
    if (!form || !sidebar || !drawerSlot) return;
    const target = opening && !LARGE.matches ? drawerSlot : sidebar;
    if (form.parentElement !== target) target.append(form);
  }

  /** @returns {string} */
  queryFromForm() {
    const form = this.form;
    if (!form) return '';
    const params = new URLSearchParams();
    for (const [key, value] of new FormData(form)) {
      if (typeof value === 'string' && value.trim() !== '') params.append(key, value);
    }
    return params.toString();
  }

  /** @param {Event} event */
  onChange = (event) => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement || target instanceof HTMLSelectElement)) return;
    if (target.matches('[data-price-input]')) return;
    if (target.form !== this.form && !target.matches('[data-sort]')) return;
    this.render(this.queryFromForm());
  };

  /** @param {Event} event */
  onInput = (event) => {
    if (event.target instanceof HTMLInputElement && event.target.matches('[data-price-input]')) this.debouncedPrice();
  };

  /** @param {MouseEvent} event */
  onClick = (event) => {
    if (!(event.target instanceof Element)) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;

    const loadMore = event.target.closest('[data-load-more]');
    if (loadMore instanceof HTMLAnchorElement) {
      event.preventDefault();
      this.loadMore(loadMore);
      return;
    }

    const link = event.target.closest('[data-facet-link], [data-pagination] a');
    if (link instanceof HTMLAnchorElement) {
      event.preventDefault();
      const fromPagination = !!link.closest('[data-pagination]');
      this.render(new URL(link.href).searchParams.toString(), { focusResults: true, scroll: fromPagination });
      if (this.drawer?.open && link.closest('dialog')) this.drawer.close();
    }
  };

  /**
   * @param {string} query
   * @param {{ push?: boolean, focusResults?: boolean, scroll?: boolean }} [options]
   */
  async render(query, { push = true, focusResults = false, scroll = false } = {}) {
    this.request?.abort();
    this.request = new AbortController();
    const url = `${window.location.pathname}${query ? `?${query}` : ''}`;
    this.setAttribute('aria-busy', 'true');

    try {
      const doc = await fetchSection(url, this.dataset.section || '', this.request.signal);
      const source = doc.querySelector('collection-facets');
      if (!source) throw new Error('Missing results');
      this.swap(source);
      if (push) window.history.pushState({ facets: true }, '', url);

      const count = this.querySelector('[data-update-key="count"]');
      if (count) announce(count.textContent?.trim() || '');
      if (scroll) this.querySelector('.collection-toolbar')?.scrollIntoView({ block: 'start' });
      if (focusResults && count instanceof HTMLElement) count.focus({ preventScroll: !scroll });
    } catch (error) {
      if (/** @type {Error} */ (error).name !== 'AbortError') window.location.assign(url);
    } finally {
      this.removeAttribute('aria-busy');
    }
  }

  /** @param {Element} source */
  swap(source) {
    const active = document.activeElement;
    const activeId = active?.id;
    this.querySelectorAll('[data-update-key]').forEach((current) => {
      if (!this.contains(current)) return;
      // Don't replace the price fields while the visitor is typing in them.
      if (active instanceof HTMLInputElement && active.matches('[data-price-input]') && current.contains(active)) return;
      const key = current.getAttribute('data-update-key') || '';
      const next = source.querySelector(`[data-update-key="${CSS.escape(key)}"]`);
      if (next) current.replaceWith(next);
    });
    if (activeId && document.activeElement !== active) document.getElementById(activeId)?.focus({ preventScroll: true });
  }

  /** @param {HTMLAnchorElement} link */
  async loadMore(link) {
    const grid = this.querySelector('[data-product-grid]');
    const pagination = this.querySelector('[data-pagination]');
    if (!grid || !pagination) return;
    link.setAttribute('aria-busy', 'true');

    try {
      const url = new URL(link.href);
      const doc = await fetchSection(url.toString(), this.dataset.section || '');
      const items = [...(doc.querySelector('[data-product-grid]')?.children || [])];
      const firstNew = items[0];
      grid.append(...items);
      const nextPagination = doc.querySelector('[data-pagination]');
      if (nextPagination) pagination.replaceWith(nextPagination);
      else pagination.remove();
      window.history.replaceState({ facets: true }, '', `${url.pathname}${url.search}`);
      // Move focus to the first new product so keyboard users continue where the list grew.
      const firstLink = firstNew?.querySelector('a[href]');
      if (firstLink instanceof HTMLElement) firstLink.focus();
    } catch {
      window.location.assign(link.href);
    }
  }
}

if (!customElements.get('collection-facets')) customElements.define('collection-facets', CollectionFacets);
