/**
 * <option-picker>: re-renders the product through the Section Rendering API when an option changes.
 *
 * The picker lives inside an element with [data-product-root]. Every element in that root with a
 * [data-update-key] is replaced by its counterpart from the fetched section, so price, stock,
 * buttons and the picker itself stay in sync without a page reload. Controls marked [data-preserve]
 * keep the visitor's input (quantity, selling plan, gift card fields).
 *
 * Emits `theme:variant-change` (bubbles) with detail { variant, sectionId } for the gallery and others.
 * On the product page each choice adds a history entry, so the back button returns to the previous
 * variant without a page load.
 */
import { announce, fetchSection, t } from '@theme/utils';

/**
 * @param {Element} region
 * @returns {Map<string, string|boolean>}
 */
function readPreserved(region) {
  const state = new Map();
  region.querySelectorAll('[data-preserve]').forEach((control) => {
    if (!(control instanceof HTMLInputElement || control instanceof HTMLTextAreaElement || control instanceof HTMLSelectElement)) return;
    if (control instanceof HTMLInputElement && (control.type === 'radio' || control.type === 'checkbox')) {
      if (control.checked) state.set(`${control.name}::checked`, control.value);
      else if (control.type === 'checkbox') state.set(`${control.name}::unchecked`, true);
    } else {
      state.set(control.name || control.id, control.value);
    }
  });
  return state;
}

/**
 * @param {Element} region
 * @param {Map<string, string|boolean>} state
 */
function writePreserved(region, state) {
  region.querySelectorAll('[data-preserve]').forEach((control) => {
    if (!(control instanceof HTMLInputElement || control instanceof HTMLTextAreaElement || control instanceof HTMLSelectElement)) return;
    if (control instanceof HTMLInputElement && (control.type === 'radio' || control.type === 'checkbox')) {
      const checkedValue = state.get(`${control.name}::checked`);
      if (checkedValue !== undefined) control.checked = checkedValue === control.value;
      if (state.get(`${control.name}::unchecked`)) control.checked = false;
    } else {
      const value = state.get(control.name || control.id);
      if (typeof value === 'string') {
        // Keep the visitor's quantity within the new variant's rules.
        if (control instanceof HTMLInputElement && control.type === 'number') {
          const min = Number(control.min) || 1;
          const max = control.max ? Number(control.max) : Infinity;
          control.value = String(Math.min(max, Math.max(min, Number(value) || min)));
        } else {
          control.value = value;
        }
      }
    }
  });
}

/**
 * Replaces every [data-update-key] region of `root` with the matching region of `source`.
 * @param {Element} root
 * @param {Element} source
 */
export function updateRegions(root, source) {
  root.querySelectorAll('[data-update-key]').forEach((current) => {
    const key = current.getAttribute('data-update-key');
    // A region inside one that was already replaced is gone from the page.
    if (!root.contains(current)) return;
    const next = source.querySelector(`[data-update-key="${CSS.escape(key || '')}"]`);
    if (!next) return;
    const state = readPreserved(current);
    current.replaceWith(next);
    writePreserved(next, state);
  });
}

class OptionPicker extends HTMLElement {
  connectedCallback() {
    this.addEventListener('change', this.onChange);
    this.linkSizeGuide();
    if (this.dataset.updateUrl !== 'true') return;
    window.addEventListener('popstate', this.onPopState);
    // Mark the entry the page opened with, so going back to it restores its variant too.
    if (!window.history.state?.variantPicker) window.history.replaceState({ ...window.history.state, variantPicker: true }, '');
  }

  disconnectedCallback() {
    this.removeEventListener('change', this.onChange);
    window.removeEventListener('popstate', this.onPopState);
  }

  /** Shows the size guide block's link beside the size label (the block keeps the dialog). */
  linkSizeGuide() {
    const link = this.querySelector('[data-size-guide-link]');
    const source = this.closest('[data-product-root]')?.querySelector('.product-size-guide__open');
    if (!(link instanceof HTMLElement) || !(source instanceof HTMLElement)) return;
    link.dataset.dialogOpen = source.dataset.dialogOpen || '';
    link.textContent = source.textContent?.trim() || '';
    link.hidden = false;
  }

  /** Back or forward between variants: render the variant in the address bar. */
  onPopState = () => {
    if (!window.history.state?.variantPicker) return;
    this.render(new URL(window.location.href), false);
  };

  /** @returns {Element[]} */
  get groups() {
    return [...this.querySelectorAll('[data-option-group]')];
  }

  /** @param {Element} group */
  selectedIn(group) {
    if (group instanceof HTMLSelectElement) return group.selectedOptions[0] || null;
    return group.querySelector('input:checked');
  }

  /** @param {Event} event */
  onChange = (event) => {
    const target = event.target;
    if (target instanceof HTMLInputElement) {
      const label = target.closest('fieldset')?.querySelector('[data-selected-value]');
      if (label) label.textContent = target.value;
    }

    const selected = this.groups.map((group) => this.selectedIn(group));
    const ids = selected.map((element) => element?.getAttribute('data-option-value-id')).filter(Boolean);
    const changed = target instanceof HTMLSelectElement ? target.selectedOptions[0] : target;
    const productUrl = changed instanceof HTMLElement ? changed.getAttribute('data-product-url') || this.dataset.url : this.dataset.url;

    // Combined listings: a value can belong to another product. The main page navigates there.
    if (productUrl && productUrl !== this.dataset.url && this.dataset.updateUrl === 'true') {
      const next = new URL(productUrl, window.location.origin);
      next.searchParams.set('option_values', ids.join(','));
      window.location.assign(next.toString());
      return;
    }

    const url = new URL(productUrl || this.dataset.url || '', window.location.origin);
    url.searchParams.set('option_values', ids.join(','));
    this.render(url, true);
  };

  /**
   * @param {URL} target - The product URL with option_values or variant
   * @param {boolean} push - Add a history entry for the new variant
   */
  async render(target, push) {
    const root = this.closest('[data-product-root]');
    if (!root || !this.dataset.section) return;
    OptionPicker.controller?.abort();
    const controller = new AbortController();
    OptionPicker.controller = controller;

    root.setAttribute('aria-busy', 'true');

    try {
      const doc = await fetchSection(target.toString(), this.dataset.section, controller.signal);
      const source = doc.querySelector('[data-product-root]');
      if (!source) throw new Error('Missing product root');

      const focusedId = document.activeElement?.id;
      const updateUrl = this.dataset.updateUrl === 'true';
      const sectionId = this.dataset.section;
      updateRegions(root, source);
      if (focusedId) document.getElementById(focusedId)?.focus({ preventScroll: true });

      const data = root.querySelector('[data-selected-variant]');
      const variant = data ? JSON.parse(data.textContent || 'null') : null;

      if (updateUrl && variant && push) {
        const next = new URL(window.location.href);
        next.searchParams.delete('option_values');
        next.searchParams.set('variant', String(variant.id));
        if (next.href !== window.location.href) window.history.pushState({ variantPicker: true }, '', next.toString());
      }

      root.dispatchEvent(new CustomEvent('theme:variant-change', { bubbles: true, detail: { variant, sectionId } }));
      announce(t('variant_updated'));
    } catch (error) {
      if (/** @type {Error} */ (error).name !== 'AbortError') {
        // Fall back to a full page load of the selected combination.
        window.location.assign(target.toString());
      }
    } finally {
      if (OptionPicker.controller === controller) root.removeAttribute('aria-busy');
    }
  }
}

/** @type {AbortController|undefined} */
OptionPicker.controller = undefined;

if (!customElements.get('option-picker')) customElements.define('option-picker', OptionPicker);
