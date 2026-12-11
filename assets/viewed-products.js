/**
 * Recently viewed products.
 * - On product pages, remembers the product URL ([data-viewed-url], from product.url so Markets
 *   locale prefixes are kept).
 * - <viewed-products> renders up to N cards through the Section Rendering API
 *   (product-card-fragment section) when it nears the viewport.
 * - read() is shared with the featured collection tabs section (its "Recently viewed" tabs).
 * Storage falls back to memory when localStorage is unavailable (private mode, blocked storage).
 */
import { parseHTML, whenVisible } from '@theme/utils';

const KEY = 'jaipur:recently-viewed:v1';
const MAX = 12;
let memory = /** @type {string[]} */ ([]);

/** The remembered product URLs, newest first. @returns {string[]} */
export function read() {
  try {
    const value = JSON.parse(window.localStorage.getItem(KEY) || '[]');
    return Array.isArray(value) ? value.filter((item) => typeof item === 'string') : [];
  } catch {
    return memory;
  }
}

/** @param {string[]} urls */
function write(urls) {
  memory = urls;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(urls));
  } catch {
    // Storage is full or blocked; the in-memory list is enough for this page view.
  }
}

/** @param {string} url */
export function remember(url) {
  if (!url) return;
  write([url, ...read().filter((item) => item !== url)].slice(0, MAX));
}

class ViewedProducts extends HTMLElement {
  connectedCallback() {
    whenVisible(this, () => this.render(), '400px 0px');
  }

  async render() {
    const exclude = this.dataset.exclude || '';
    const limit = Number(this.dataset.limit) || 4;
    const urls = read().filter((url) => url !== exclude).slice(0, limit);
    const list = this.querySelector('[data-viewed-list]');
    if (!urls.length || !list) return;

    const cards = await Promise.all(
      urls.map(async (url) => {
        try {
          const target = new URL(url, window.location.origin);
          target.searchParams.set('section_id', 'product-card-fragment');
          const response = await fetch(target);
          if (!response.ok) return null;
          return parseHTML(await response.text()).querySelector('[data-card]');
        } catch {
          return null;
        }
      })
    );

    const items = cards.filter(Boolean).map((card) => {
      const item = document.createElement('li');
      item.append(...(/** @type {Element} */ (card)).childNodes);
      return item;
    });
    if (!items.length) return;
    list.replaceChildren(...items);
    this.hidden = false;
  }
}

const current = document.querySelector('[data-viewed-url]');
if (current) remember(current.getAttribute('data-viewed-url') || '');

if (!customElements.get('viewed-products')) customElements.define('viewed-products', ViewedProducts);
