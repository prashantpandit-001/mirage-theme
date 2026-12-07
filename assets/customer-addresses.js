/**
 * Customer addresses: fills each province list from the chosen country and confirms deletes.
 * Country options come from Shopify's all_country_option_tags, which carry a data-provinces
 * attribute with [code, name] pairs.
 */
import { t } from '@theme/utils';

class CustomerAddresses extends HTMLElement {
  connectedCallback() {
    this.abort = new AbortController();
    const { signal } = this.abort;

    this.querySelectorAll('[data-address-country]').forEach((select) => {
      if (!(select instanceof HTMLSelectElement)) return;
      const current = select.dataset.default;
      if (current) select.value = current;
      this.syncProvinces(select, true);
      select.addEventListener('change', () => this.syncProvinces(select, false), { signal });
    });

    this.addEventListener(
      'submit',
      (event) => {
        if (event.target instanceof HTMLFormElement && event.target.matches('[data-address-delete]')) {
          if (!window.confirm(t('address_delete_confirm'))) event.preventDefault();
        }
      },
      { signal }
    );
  }

  disconnectedCallback() {
    this.abort?.abort();
  }

  /**
   * @param {HTMLSelectElement} country
   * @param {boolean} useDefault - Keep the saved province on first load
   */
  syncProvinces(country, useDefault) {
    const region = country.closest('[data-address-region]');
    const province = region?.querySelector('[data-address-province]');
    const field = region?.querySelector('[data-address-province-field]');
    if (!(province instanceof HTMLSelectElement) || !(field instanceof HTMLElement)) return;

    /** @type {[string, string][]} */
    let provinces = [];
    try {
      provinces = JSON.parse(country.selectedOptions[0]?.dataset.provinces || '[]');
    } catch {
      provinces = [];
    }

    province.replaceChildren(...provinces.map(([value, label]) => new Option(label, value)));
    field.hidden = provinces.length === 0;
    province.disabled = provinces.length === 0;
    if (useDefault && province.dataset.default) province.value = province.dataset.default;
  }
}

if (!customElements.get('customer-addresses')) customElements.define('customer-addresses', CustomerAddresses);
