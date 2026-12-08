/**
 * <collection-tabs>: the tab row and panels of the featured collection tabs section.
 * - Tabs follow the ARIA tabs pattern: role tablist/tab/tabpanel, aria-selected, roving
 *   tabindex, automatic activation; Left/Right (swapped in right-to-left), Home and End.
 * - The first tab arrives with the page. Every other tab loads the first time it opens,
 *   through the Section Rendering API (the collection-cards-fragment section), and stays
 *   loaded for the visit. Sources:
 *   collection        the tab's collection URL;
 *   recommendations   Shopify's product recommendations on a product page, otherwise the
 *                     tab's collection;
 *   recently_viewed   the products remembered by recently-viewed.js, one card each through
 *                     the product-card-fragment section, newest first, without the current
 *                     product. With "Hide empty tab" the tab goes away when there are none.
 * - While loading, the panel shows plain card shapes; a failed request shows a message with a
 *   "Try again" button.
 * - After every switch the shared carousel (<slide-rail>, carousel.js) re-reads the visible
 *   panel and starts at the beginning.
 */
import { config, parseHTML, prefersReducedMotion } from '@theme/utils';

const FRAGMENT = 'collection-cards-fragment';

class CollectionTabs extends HTMLElement {
  connectedCallback() {
    this.list = /** @type {HTMLElement | null} */ (this.querySelector('[data-tab-list]'));
    if (!this.list) return;
    this.abort = new AbortController();
    const { signal } = this.abort;

    this.list.addEventListener('click', (event) => {
      const tab = /** @type {HTMLElement} */ (event.target).closest('[role="tab"]');
      if (tab) this.select(/** @type {HTMLButtonElement} */ (tab));
    }, { signal });
    this.list.addEventListener('keydown', (event) => this.onKey(event), { signal });
    this.addEventListener('click', (event) => {
      if (!(/** @type {HTMLElement} */ (event.target).closest('[data-tab-retry]'))) return;
      const panel = this.activePanel();
      if (panel) this.load(panel);
    }, { signal });

    // Theme editor: selecting a tab block opens that tab.
    document.addEventListener('shopify:block:select', (event) => {
      const tab = /** @type {HTMLElement} */ (event.target);
      if (tab.getAttribute('role') === 'tab' && this.contains(tab)) this.select(/** @type {HTMLButtonElement} */ (tab), false);
    }, { signal });

    this.start();
  }

  disconnectedCallback() {
    this.abort?.abort();
  }

  /** @returns {HTMLButtonElement[]} */
  get tabs() {
    return [...this.querySelectorAll('[role="tab"]:not([hidden])')];
  }

  /** @param {Element} tab @returns {HTMLElement | null} */
  panelFor(tab) {
    return document.getElementById(tab.getAttribute('aria-controls') || '');
  }

  activePanel() {
    const tab = this.tabs.find((item) => item.getAttribute('aria-selected') === 'true');
    return tab ? this.panelFor(tab) : null;
  }

  async start() {
    // Recently viewed tabs with "Hide empty tab" go away before anyone sees them.
    const recent = [...this.querySelectorAll('[data-source="recently_viewed"][data-hide-empty]')];
    if (recent.length && !(await this.viewedUrls()).length) {
      for (const panel of recent) {
        const tab = this.querySelector(`[aria-controls="${panel.id}"]`);
        if (tab) /** @type {HTMLElement} */ (tab).hidden = true;
        /** @type {HTMLElement} */ (panel).hidden = true;
      }
    }
    const tabs = this.tabs;
    const root = /** @type {HTMLElement | null} */ (this.closest('.featured-tabs'));
    if (!tabs.length) {
      if (root && !window.Shopify?.designMode) root.hidden = true;
      return;
    }
    const active = tabs.find((tab) => tab.getAttribute('aria-selected') === 'true') || tabs[0];
    this.select(active, false, true);
  }

  /**
   * @param {HTMLButtonElement} tab
   * @param {boolean} [focus] Move focus to the tab (keyboard)
   * @param {boolean} [initial] First run: no fade, the carousel is already set up
   */
  select(tab, focus = false, initial = false) {
    const panel = this.panelFor(tab);
    if (!panel) return;
    const changed = tab.getAttribute('aria-selected') !== 'true' || panel.hidden;
    for (const item of this.querySelectorAll('[role="tab"]')) {
      const selected = item === tab;
      item.setAttribute('aria-selected', String(selected));
      item.setAttribute('tabindex', selected ? '0' : '-1');
      const itemPanel = this.panelFor(item);
      if (itemPanel) itemPanel.hidden = !selected;
    }
    if (focus) tab.focus();
    this.reveal(tab);
    if (!panel.hasAttribute('data-loaded')) this.load(panel);
    if (changed && !initial) {
      this.fade(panel);
      this.refreshCarousel(panel);
    } else if (initial) {
      this.refreshCarousel(panel);
    }
  }

  /** Keeps the active tab in view when the tab row scrolls (small screens). @param {HTMLElement} tab */
  reveal(tab) {
    const list = this.list;
    if (!list || list.scrollWidth <= list.clientWidth) return;
    const listBox = list.getBoundingClientRect();
    const box = tab.getBoundingClientRect();
    if (box.left < listBox.left) list.scrollBy({ left: box.left - listBox.left - 16, behavior: 'auto' });
    else if (box.right > listBox.right) list.scrollBy({ left: box.right - listBox.right + 16, behavior: 'auto' });
  }

  /** @param {HTMLElement} panel */
  fade(panel) {
    if (prefersReducedMotion()) return;
    panel.classList.remove('is-entering');
    void panel.offsetWidth;
    panel.classList.add('is-entering');
  }

  /** @param {HTMLElement} panel */
  refreshCarousel(panel) {
    const track = panel.querySelector('[data-carousel-track]');
    const root = this.closest('slide-rail');
    if (track) {
      for (const button of (root || this).querySelectorAll('[data-carousel-prev], [data-carousel-next]')) {
        button.setAttribute('aria-controls', track.id);
      }
    }
    if (root && 'refresh' in root) /** @type {any} */ (root).refresh();
  }

  /** @param {KeyboardEvent} event */
  onKey(event) {
    const tabs = this.tabs;
    const current = tabs.indexOf(/** @type {HTMLButtonElement} */ (document.activeElement));
    if (current < 0) return;
    const rtl = getComputedStyle(this).direction === 'rtl';
    let next = -1;
    if (event.key === 'ArrowRight') next = current + (rtl ? -1 : 1);
    else if (event.key === 'ArrowLeft') next = current + (rtl ? 1 : -1);
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = tabs.length - 1;
    else return;
    event.preventDefault();
    this.select(tabs[(next + tabs.length) % tabs.length], true);
  }

  /** @returns {Promise<string[]>} */
  async viewedUrls() {
    try {
      const { read } = await import('@theme/recently-viewed');
      const exclude = this.dataset.productUrl || '';
      return read().filter((url) => url !== exclude);
    } catch {
      return [];
    }
  }

  /** @param {HTMLElement} panel */
  async load(panel) {
    const list = panel.querySelector('[data-tab-cards]');
    const error = /** @type {HTMLElement | null} */ (panel.querySelector('[data-tab-error]'));
    if (!list || panel.hasAttribute('data-loading')) return;
    panel.setAttribute('data-loading', '');
    const limit = Number(panel.dataset.limit) || 8;
    if (error) error.hidden = true;
    list.hidden = false;
    panel.setAttribute('aria-busy', 'true');
    try {
      const items = await this.fetchItems(panel, limit);
      if (!items.length && panel.dataset.source === 'recently_viewed' && panel.hasAttribute('data-hide-empty')) {
        this.dropTab(panel);
        return;
      }
      // A collection tab that comes back empty (collection removed or emptied since the page
      // was cached) shows the message rather than a blank panel.
      if (!items.length && panel.dataset.source !== 'recently_viewed') throw new Error('empty');
      for (const item of items) this.adapt(item);
      list.replaceChildren(...items);
      this.fitDots(panel, items.length);
      panel.setAttribute('data-loaded', '');
      if (!panel.hidden) this.refreshCarousel(panel);
    } catch {
      list.hidden = true;
      if (error) error.hidden = false;
    } finally {
      panel.removeAttribute('aria-busy');
      panel.removeAttribute('data-loading');
    }
  }

  /** @param {HTMLElement} panel @param {number} limit @returns {Promise<HTMLLIElement[]>} */
  async fetchItems(panel, limit) {
    const source = panel.dataset.source;
    if (source === 'recently_viewed') {
      const urls = (await this.viewedUrls()).slice(0, limit);
      const cards = await Promise.all(urls.map(async (url) => {
        const target = new URL(url, window.location.origin);
        target.searchParams.set('section_id', 'product-card-fragment');
        const response = await fetch(target);
        if (!response.ok) return null;
        return parseHTML(await response.text()).querySelector('[data-card]');
      }));
      return cards.filter(Boolean).map((card) => {
        const item = document.createElement('li');
        item.append(...(/** @type {Element} */ (card)).childNodes);
        return item;
      });
    }

    if (source === 'recommendations' && this.dataset.productId && config.routes?.recommendations) {
      const target = new URL(config.routes.recommendations, window.location.origin);
      target.searchParams.set('product_id', this.dataset.productId);
      target.searchParams.set('limit', String(limit));
      const items = await this.fetchFragment(target, limit);
      // No recommendations yet (new store, new product): show the tab's collection instead.
      if (items.length || !panel.dataset.url) return items;
    }
    if (!panel.dataset.url) return [];
    return this.fetchFragment(new URL(panel.dataset.url, window.location.origin), limit);
  }

  /** @param {URL} target @param {number} limit @returns {Promise<HTMLLIElement[]>} */
  async fetchFragment(target, limit) {
    target.searchParams.set('section_id', FRAGMENT);
    const response = await fetch(target);
    if (!response.ok) throw new Error(String(response.status));
    const list = parseHTML(await response.text()).querySelector('[data-cards]');
    if (!list) throw new Error('missing');
    return /** @type {HTMLLIElement[]} */ ([...list.children].slice(0, limit));
  }

  /** Gives a fetched card this section's image sizes and info alignment. @param {HTMLElement} item */
  adapt(item) {
    const sizes = this.dataset.sizes;
    if (sizes) for (const image of item.querySelectorAll('img[srcset]')) image.setAttribute('sizes', sizes);
    const align = this.dataset.align;
    const card = item.querySelector('.card');
    if (card && align) {
      card.classList.forEach((name) => name.startsWith('card--align-') && card.classList.remove(name));
      card.classList.add(`card--align-${align}`);
    }
  }

  /** Keeps one mobile dot per card. @param {HTMLElement} panel @param {number} count */
  fitDots(panel, count) {
    const wrap = panel.querySelector('[data-carousel-dots]');
    if (!wrap) return;
    const dots = [...wrap.querySelectorAll('[data-carousel-dot]')];
    dots.slice(count).forEach((dot) => dot.remove());
    if (count < 2) wrap.remove();
    const label = this.dataset.dotLabel || '';
    dots.slice(0, count).forEach((dot, i) => {
      dot.setAttribute('aria-label', label.replace('[index]', String(i + 1)).replace('[count]', String(count)));
    });
  }

  /** Removes a tab that turned out empty and opens the next one. @param {HTMLElement} panel */
  dropTab(panel) {
    const tab = /** @type {HTMLButtonElement | null} */ (this.querySelector(`[aria-controls="${panel.id}"]`));
    const wasActive = tab?.getAttribute('aria-selected') === 'true';
    if (tab) tab.hidden = true;
    panel.hidden = true;
    panel.setAttribute('data-loaded', '');
    const next = this.tabs[0];
    // A single tab left on the storefront needs no tab row.
    if (this.tabs.length === 1 && !window.Shopify?.designMode) {
      this.querySelector('.featured-tabs__bar')?.classList.add('featured-tabs__bar--single');
    }
    if (wasActive && next) this.select(next, false, true);
    else if (!next) {
      const root = /** @type {HTMLElement | null} */ (this.closest('.featured-tabs'));
      if (root && !window.Shopify?.designMode) root.hidden = true;
    }
  }
}

if (!customElements.get('collection-tabs')) customElements.define('collection-tabs', CollectionTabs);
