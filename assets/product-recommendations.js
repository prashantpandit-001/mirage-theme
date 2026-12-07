/**
 * <product-recommendations>: loads Shopify's product recommendations through the Section
 * Rendering API when the section nears the viewport. Removes itself when there are none.
 */
import { parseHTML, whenVisible } from '@theme/utils';

class ProductRecommendations extends HTMLElement {
  connectedCallback() {
    if (this.querySelector('[data-recommendations-content]') || !this.dataset.url) return;
    whenVisible(this, () => this.load(), '400px 0px');
  }

  async load() {
    try {
      const response = await fetch(this.dataset.url || '');
      if (!response.ok) throw new Error(String(response.status));
      const doc = parseHTML(await response.text());
      const content = doc.querySelector('product-recommendations [data-recommendations-content]');
      if (content) this.replaceChildren(content);
      else this.hidden = true;
    } catch {
      this.hidden = true;
    }
  }
}

if (!customElements.get('product-recommendations')) customElements.define('product-recommendations', ProductRecommendations);
