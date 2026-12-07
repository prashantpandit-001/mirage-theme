/**
 * <collection-facets data-section data-form data-drawer [data-breakpoint]>: Storefront Filtering,
 * sorting and pagination through the Section Rendering API, for collections and search.
 * - Filters and sort apply on change (price inputs and the price slider after a short pause)
 * - Filter groups are buttons with panels: dropdowns in the horizontal bar (one open at a time,
 *   closed by a click outside, Escape or tabbing away) and accordions in the sidebar and drawer
 * - Active filter chips, clear all and page links load in place; load more appends the next page,
 *   infinite scroll presses load more when it nears the viewport
 * - History: every change gets its own URL; back and forward re-render the results
 * - Focus stays on the control that changed; after links, focus moves to the results count;
 *   the new result count is announced
 * - Below the breakpoint the form (and the sort group) moves into the drawer while it is open
 * - Optional column switcher (2, 3 or 4 columns) remembered for the visit
 * Product cards set themselves up when inserted, so swapped and appended results just work.
 * Without JavaScript, the form and links work as normal page loads.
 */
import { announce, debounce, fetchSection } from '@theme/utils';

const COLUMNS_KEY = 'theme:collection-columns';

class CollectionFacets extends HTMLElement {
  connectedCallback() {
    this.abort = new AbortController();
    const { signal } = this.abort;
    this.large = window.matchMedia(`(min-width: ${Number(this.dataset.breakpoint) || 990}px)`);

    this.addEventListener('change', this.onChange, { signal });
    this.addEventListener('input', this.onInput, { signal });
    this.addEventListener('click', this.onClick, { signal });
    this.addEventListener('keydown', this.onKeydown, { signal });
    this.addEventListener('focusout', this.onFocusOut, { signal });
    this.addEventListener('submit', (event) => {
      event.preventDefault();
      this.render(this.queryFromForm());
    }, { signal });
    document.addEventListener('pointerdown', this.onPointerDown, { signal, passive: true });
    window.addEventListener('popstate', () => {
      this.closeDropdowns();
      this.render(window.location.search.slice(1), { push: false });
    }, { signal });

    this.debouncedPrice = debounce(() => this.render(this.queryFromForm()), 700);

    // One form: in the bar or sidebar on large screens, in the drawer while it is open on small ones.
    this.drawer = /** @type {HTMLDialogElement|null} */ (document.getElementById(this.dataset.drawer || ''));
    this.formHome = this.form?.parentElement || null;
    this.barForm = Boolean(this.form?.classList.contains('facets--bar'));
    this.sortGroup = this.querySelector('[data-sort-slot] [data-facet-sort]');
    this.sortHome = this.sortGroup?.parentElement || null;
    this.querySelector('[data-facets-open]')?.addEventListener('click', () => this.placeForm(true), { signal });
    this.drawer?.addEventListener('close', () => this.placeForm(false), { signal });
    this.large.addEventListener('change', () => {
      if (this.drawer?.open) this.drawer.close();
      this.placeForm(false);
    }, { signal });

    this.querySelectorAll('[data-price-range]').forEach((fieldset) => this.paintSlider(fieldset));
    this.applyColumns();
    this.observeInfinite();
  }

  disconnectedCallback() {
    this.abort?.abort();
    this.request?.abort();
    this.infinite?.disconnect();
  }

  get form() {
    return /** @type {HTMLFormElement|null} */ (document.getElementById(this.dataset.form || ''));
  }

  /* ---------- Where the form lives ---------- */

  /** @param {boolean} opening */
  placeForm(opening) {
    const form = this.form;
    const drawerSlot = this.drawer?.querySelector('[data-facets-slot="drawer"]');
    if (!form || !drawerSlot || !this.formHome) return;
    const toDrawer = opening && !this.large.matches;
    const target = toDrawer ? drawerSlot : this.formHome;
    if (form.parentElement !== target) target.append(form);
    // In the drawer the bar's dropdown row becomes stacked accordions.
    if (this.barForm) form.classList.toggle('facets--bar', !toDrawer);
    if (this.sortGroup && this.sortHome) {
      const sortTarget = toDrawer ? drawerSlot : this.sortHome;
      if (this.sortGroup.parentElement !== sortTarget) sortTarget.append(this.sortGroup);
    }
    // Dropdowns start closed in the bar; in the drawer, groups with a selection start open.
    this.querySelectorAll('[data-facet-toggle]').forEach((toggle) => {
      const group = toggle.closest('.facet');
      const active = Boolean(group?.querySelector('.facet__count')?.textContent?.trim());
      if (this.isDropdown(toggle)) this.setOpen(toggle, false);
      else if (toDrawer) this.setOpen(toggle, active);
    });
  }

  /* ---------- Groups: dropdowns and accordions ---------- */

  /** @param {Element} toggle */
  isDropdown(toggle) {
    if (toggle.closest('dialog')) return false;
    return Boolean(toggle.closest('[data-facets-slot="bar"], [data-sort-slot]'));
  }

  /** @param {Element} toggle @param {boolean} open */
  setOpen(toggle, open) {
    const panel = document.getElementById(toggle.getAttribute('aria-controls') || '');
    if (!panel) return;
    toggle.setAttribute('aria-expanded', String(open));
    panel.hidden = !open;
    toggle.closest('.facet')?.classList.toggle('is-open', open);
  }

  /** @param {Element|null} [except] */
  closeDropdowns(except = null) {
    this.querySelectorAll('[data-facet-toggle][aria-expanded="true"]').forEach((toggle) => {
      if (toggle !== except && this.isDropdown(toggle)) this.setOpen(toggle, false);
    });
  }

  /** @param {HTMLElement} toggle */
  onToggle(toggle) {
    const open = toggle.getAttribute('aria-expanded') !== 'true';
    if (this.isDropdown(toggle)) {
      this.closeDropdowns(toggle);
      this.setOpen(toggle, open);
      if (open) {
        const panel = document.getElementById(toggle.getAttribute('aria-controls') || '');
        const first = panel?.querySelector('input:checked:not([disabled]), input:not([disabled]):not([tabindex="-1"])');
        if (first instanceof HTMLElement) first.focus({ preventScroll: true });
      }
    } else {
      this.setOpen(toggle, open);
    }
  }

  /** @param {PointerEvent} event */
  onPointerDown = (event) => {
    const target = /** @type {Element} */ (event.target);
    const open = this.querySelector('[data-facet-toggle][aria-expanded="true"]');
    if (!open || !this.isDropdown(open)) return;
    if (target instanceof Element && target.closest('.facet') === open.closest('.facet')) return;
    this.closeDropdowns();
  };

  /** @param {KeyboardEvent} event */
  onKeydown = (event) => {
    if (event.key !== 'Escape') return;
    const facet = /** @type {Element} */ (event.target).closest?.('.facet');
    const toggle = facet?.querySelector('[data-facet-toggle]');
    if (toggle && this.isDropdown(toggle) && toggle.getAttribute('aria-expanded') === 'true') {
      event.preventDefault();
      event.stopPropagation();
      this.setOpen(toggle, false);
      /** @type {HTMLElement} */ (toggle).focus();
    }
  };

  /** Tabbing out of an open dropdown closes it. @param {FocusEvent} event */
  onFocusOut = (event) => {
    const facet = /** @type {Element} */ (event.target).closest?.('.facet');
    const toggle = facet?.querySelector('[data-facet-toggle]');
    if (!facet || !toggle || !this.isDropdown(toggle)) return;
    const next = event.relatedTarget;
    if (next instanceof Node && facet.contains(next)) return;
    // Focus moves to nothing while results re-render; keep the panel open then.
    if (!next) return;
    this.setOpen(toggle, false);
  };

  /* ---------- Reading the form ---------- */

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
    if (target.matches('[data-price-input], [data-range-min], [data-range-max]')) return;
    if (target.form !== this.form && !target.matches('[data-sort]')) return;
    // A sort choice is final: close its dropdown and return to the button.
    if (target.matches('[data-sort]')) {
      const toggle = target.closest('.facet')?.querySelector('[data-facet-toggle]');
      if (toggle instanceof HTMLElement && this.isDropdown(toggle)) {
        this.setOpen(toggle, false);
        toggle.focus({ preventScroll: true });
      }
    }
    this.render(this.queryFromForm());
  };

  /** @param {Event} event */
  onInput = (event) => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) return;
    if (target.matches('[data-range-min], [data-range-max]')) {
      this.syncSlider(target);
      this.debouncedPrice();
    } else if (target.matches('[data-price-input]')) {
      this.syncNumbers(target);
      this.debouncedPrice();
    }
  };

  /** The slider moved: keep the two handles apart and copy the values into the number fields. @param {HTMLInputElement} range */
  syncSlider(range) {
    const fieldset = range.closest('[data-price-range]');
    if (!fieldset) return;
    const max = Number(fieldset.getAttribute('data-max')) || 0;
    const low = /** @type {HTMLInputElement} */ (fieldset.querySelector('[data-range-min]'));
    const high = /** @type {HTMLInputElement} */ (fieldset.querySelector('[data-range-max]'));
    if (Number(low.value) > Number(high.value)) {
      if (range === low) low.value = high.value;
      else high.value = low.value;
    }
    const minInput = /** @type {HTMLInputElement} */ (fieldset.querySelector('[data-price-input="min"]'));
    const maxInput = /** @type {HTMLInputElement} */ (fieldset.querySelector('[data-price-input="max"]'));
    minInput.value = Number(low.value) > 0 ? low.value : '';
    maxInput.value = Number(high.value) < max ? high.value : '';
    this.paintSlider(fieldset);
  }

  /** A number field changed: move the matching handle. @param {HTMLInputElement} input */
  syncNumbers(input) {
    const fieldset = input.closest('[data-price-range]');
    if (!fieldset) return;
    const max = Number(fieldset.getAttribute('data-max')) || 0;
    const low = /** @type {HTMLInputElement} */ (fieldset.querySelector('[data-range-min]'));
    const high = /** @type {HTMLInputElement} */ (fieldset.querySelector('[data-range-max]'));
    if (input.dataset.priceInput === 'min') low.value = input.value || '0';
    else high.value = input.value || String(max);
    this.paintSlider(fieldset);
  }

  /** @param {Element} fieldset */
  paintSlider(fieldset) {
    const max = Number(fieldset.getAttribute('data-max')) || 1;
    const low = /** @type {HTMLInputElement|null} */ (fieldset.querySelector('[data-range-min]'));
    const high = /** @type {HTMLInputElement|null} */ (fieldset.querySelector('[data-range-max]'));
    const slider = fieldset.querySelector('.price-slider');
    if (!low || !high || !(slider instanceof HTMLElement)) return;
    slider.style.setProperty('--from', `${(Number(low.value) / max) * 100}%`);
    slider.style.setProperty('--to', `${(Number(high.value) / max) * 100}%`);
  }

  /* ---------- Links, toggles, columns, load more ---------- */

  /** @param {MouseEvent} event */
  onClick = (event) => {
    if (!(event.target instanceof Element)) return;

    const toggle = event.target.closest('[data-facet-toggle]');
    if (toggle instanceof HTMLElement) {
      this.onToggle(toggle);
      return;
    }

    const columns = event.target.closest('[data-columns]');
    if (columns instanceof HTMLElement) {
      try {
        sessionStorage.setItem(COLUMNS_KEY, columns.dataset.columns || '');
      } catch {
        // Storage can be blocked; the switch still applies to this page.
      }
      this.applyColumns(columns.dataset.columns);
      return;
    }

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

  /** Applies the column switcher's choice (or the remembered one) to the grid. @param {string} [value] */
  applyColumns(value) {
    const buttons = [...this.querySelectorAll('[data-columns]')];
    if (!buttons.length) return;
    let columns = value;
    if (!columns) {
      try {
        columns = sessionStorage.getItem(COLUMNS_KEY) || '';
      } catch {
        columns = '';
      }
    }
    if (!columns || !buttons.some((button) => button.getAttribute('data-columns') === columns)) return;
    const grid = this.querySelector('[data-product-grid]');
    if (grid instanceof HTMLElement) grid.style.setProperty('--columns', columns);
    buttons.forEach((button) => button.setAttribute('aria-pressed', String(button.getAttribute('data-columns') === columns)));
  }

  /** Infinite scroll: press load more when it comes near. */
  observeInfinite() {
    this.infinite?.disconnect();
    const button = this.querySelector('[data-infinite] [data-load-more]');
    if (!(button instanceof HTMLAnchorElement) || !('IntersectionObserver' in window)) return;
    this.infinite = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) this.loadMore(button, { focus: false });
    }, { rootMargin: '600px 0px' });
    this.infinite.observe(button);
  }

  /* ---------- Rendering ---------- */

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
      this.applyColumns();
      this.observeInfinite();

      const count = this.querySelector('[data-update-key="count"]') || source.querySelector('[data-update-key="count"]');
      if (count) announce(count.textContent?.trim() || '');
      if (scroll) (this.querySelector('.collection-bar, .collection-toolbar') || this).scrollIntoView({ block: 'start' });
      const focusTarget = this.querySelector('[data-update-key="count"]');
      if (focusResults && focusTarget instanceof HTMLElement && focusTarget.offsetParent) focusTarget.focus({ preventScroll: !scroll });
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
    document.querySelectorAll('[data-update-key]').forEach((current) => {
      // The form can sit in the drawer, which is still part of this element.
      if (!this.contains(current)) return;
      // Don't replace the price fields while the visitor types in them or drags the slider.
      if (active instanceof HTMLInputElement && active.closest('[data-price-range]') && current.contains(active)) return;
      const key = current.getAttribute('data-update-key') || '';
      const next = source.querySelector(`[data-update-key="${CSS.escape(key)}"]`);
      if (next) current.replaceWith(next);
    });
    this.querySelectorAll('[data-price-range]').forEach((fieldset) => this.paintSlider(fieldset));
    if (activeId && document.activeElement !== active) document.getElementById(activeId)?.focus({ preventScroll: true });
  }

  /**
   * @param {HTMLAnchorElement} link
   * @param {{ focus?: boolean }} [options]
   */
  async loadMore(link, { focus = true } = {}) {
    const grid = this.querySelector('[data-product-grid]');
    const pagination = this.querySelector('[data-pagination]');
    if (!grid || !pagination || link.getAttribute('aria-busy') === 'true') return;
    link.setAttribute('aria-busy', 'true');
    this.infinite?.disconnect();

    try {
      const url = new URL(link.href);
      const doc = await fetchSection(url.toString(), this.dataset.section || '');
      const items = [...(doc.querySelector('[data-product-grid]')?.children || [])];
      const firstNew = items.find((item) => !item.hasAttribute('data-editorial-tile')) || items[0];
      grid.append(...items);
      const nextPagination = doc.querySelector('[data-pagination]');
      if (nextPagination) pagination.replaceWith(nextPagination);
      else pagination.remove();
      window.history.replaceState({ facets: true }, '', `${url.pathname}${url.search}`);
      const progress = this.querySelector('.load-more__progress');
      if (progress) announce(progress.textContent?.trim() || '');
      // Move focus to the first new product so keyboard users continue where the list grew.
      const firstLink = firstNew?.querySelector('a[href]:not([tabindex="-1"])');
      if (focus && firstLink instanceof HTMLElement) firstLink.focus();
      this.observeInfinite();
    } catch {
      window.location.assign(link.href);
    }
  }
}

if (!customElements.get('collection-facets')) customElements.define('collection-facets', CollectionFacets);
