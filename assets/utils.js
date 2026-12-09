/**
 * Shared helpers for Jaipur theme modules.
 * Imported through the import map as `@theme/utils`.
 */

/** Theme config rendered by layout/theme.liquid. */
export const config = window.Theme || { routes: {}, strings: {}, settings: {} };

/**
 * Returns a debounced version of `fn`.
 * @param {Function} fn
 * @param {number} wait
 */
export function debounce(fn, wait = 250) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), wait);
  };
}

/**
 * Parses an HTML string into a document fragment root.
 * @param {string} html
 * @returns {Document}
 */
export function parseHTML(html) {
  return new DOMParser().parseFromString(html, 'text/html');
}

/**
 * Fetches a single section through the Section Rendering API.
 * @param {string} url - Page URL that provides the section context.
 * @param {string} sectionId
 * @param {AbortSignal} [signal]
 * @returns {Promise<Document>}
 */
export async function fetchSection(url, sectionId, signal) {
  const target = new URL(url, window.location.origin);
  target.searchParams.set('section_id', sectionId);
  const response = await fetch(target, { signal });
  if (!response.ok) throw new Error(`Section request failed: ${response.status}`);
  return parseHTML(await response.text());
}

/**
 * Replaces the inner content of `selector` in the live DOM with the same selector from `doc`.
 * @param {Document} doc
 * @param {string} selector
 */
export function swapContent(doc, selector) {
  const source = doc.querySelector(selector);
  const target = document.querySelector(selector);
  if (source && target) target.innerHTML = source.innerHTML;
}

/**
 * Announces a message to screen readers through the global polite live region.
 * @param {string} message
 */
export function announce(message) {
  const region = document.getElementById('a11y-live-region');
  if (!region || !message) return;
  region.textContent = '';
  window.setTimeout(() => {
    region.textContent = message;
  }, 100);
}

/**
 * Formats a string from window.Theme.strings, replacing {{ key }} tokens.
 * @param {string} key
 * @param {Record<string, string|number>} [values]
 */
export function t(key, values = {}) {
  // Shopify's `t` filter escapes HTML (`'` becomes `&#39;`); strings here are plain text.
  let template = config.strings?.[key] ?? '';
  if (template.includes('&')) {
    const decoder = document.createElement('textarea');
    decoder.innerHTML = template;
    template = decoder.value;
  }
  return template.replace(/{{\s*(\w+)\s*}}/g, (_, name) => String(values[name] ?? ''));
}

/**
 * Posts JSON to a Shopify Ajax endpoint and returns the parsed body.
 * Throws an Error carrying the store's description on failure.
 * @param {string} url
 * @param {object|FormData} body
 */
export async function postJSON(url, body) {
  const isForm = body instanceof FormData;
  const response = await fetch(url, {
    method: 'POST',
    headers: isForm ? { Accept: 'application/json' } : { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: isForm ? body : JSON.stringify(body),
  });
  const data = await response.json();
  if (!response.ok || data.status) {
    const error = new Error(data.description || data.message || t('error_generic'));
    error.data = data;
    throw error;
  }
  return data;
}

/**
 * Runs `callback` once `element` approaches the viewport.
 * @param {Element} element
 * @param {Function} callback
 * @param {string} [rootMargin]
 */
export function whenVisible(element, callback, rootMargin = '200px 0px') {
  if (!('IntersectionObserver' in window)) {
    callback();
    return;
  }
  const observer = new IntersectionObserver(
    (entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        observer.disconnect();
        callback();
      }
    },
    { rootMargin }
  );
  observer.observe(element);
}

/** True when the visitor prefers reduced motion. */
export const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** True with data saver on, a 2G connection or no connection: background videos stay off. */
export function prefersReducedData() {
  if (navigator.onLine === false) return true;
  const connection = /** @type {any} */ (navigator).connection;
  if (!connection) return false;
  return Boolean(connection.saveData) || /(^|-)2g$/.test(connection.effectiveType || '');
}

/**
 * Formats integer cents with the store's money format (window.Theme.moneyFormat), such as
 * "Rs. {{amount}}". Integer math only: cents are split into whole units and remainder.
 * @param {number} cents
 * @param {string} [format]
 */
export function formatMoney(cents, format = config.moneyFormat || '{{amount}}') {
  // Formats may carry markup or entities (`<span>`, `&#36;`); the result is plain text.
  const decoder = document.createElement('textarea');
  decoder.innerHTML = format.replace(/<[^>]*>/g, '');
  const plain = decoder.value;
  const value = Math.max(0, Math.round(Number(cents) || 0));
  /** @param {number} decimals @param {string} thousands @param {string} point */
  const build = (decimals, thousands = ',', point = '.') => {
    const units = decimals ? Math.floor(value / 100) : Math.floor((value + 50) / 100);
    const whole = String(units).replace(/\B(?=(\d{3})+(?!\d))/g, thousands);
    return decimals ? `${whole}${point}${String(value % 100).padStart(2, '0')}` : whole;
  };
  return plain.replace(/{{\s*(\w+)\s*}}/, (_, key) => {
    switch (key) {
      case 'amount_no_decimals':
        return build(0);
      case 'amount_with_comma_separator':
        return build(2, '.', ',');
      case 'amount_no_decimals_with_comma_separator':
        return build(0, '.');
      case 'amount_with_apostrophe_separator':
        return build(2, "'");
      case 'amount_no_decimals_with_space_separator':
        return build(0, ' ');
      case 'amount_with_space_separator':
        return build(2, ' ', ',');
      case 'amount_with_period_and_space_separator':
        return build(2, ' ');
      default:
        return build(2);
    }
  });
}
