/**
 * <deferred-media>: swaps a poster button for the media in its <template> only when the
 * visitor asks for it, so no player or 3D viewer code loads up front.
 */
class DeferredMedia extends HTMLElement {
  connectedCallback() {
    this.trigger = this.querySelector('[data-deferred-trigger]');
    this.trigger?.addEventListener('click', () => this.load(), { once: true });
  }

  load() {
    const template = this.querySelector('template');
    if (!template || this.loaded) return;
    this.loaded = true;
    const content = template.content.firstElementChild?.cloneNode(true);
    if (!(content instanceof HTMLElement)) return;
    this.append(content);
    this.trigger?.remove();

    if (content instanceof HTMLVideoElement) content.play?.().catch(() => {});
    if (content.localName === 'model-viewer') this.loadModelViewer(content);
    content.focus?.();
  }

  /** Loads Shopify's 3D viewer and its controls on demand. @param {HTMLElement} model */
  loadModelViewer(model) {
    const shopify = /** @type {any} */ (window).Shopify;
    shopify?.loadFeatures?.([
      {
        name: 'model-viewer-ui',
        version: '1.0',
        onLoad: (/** @type {unknown} */ errors) => {
          if (errors || !shopify.ModelViewerUI) return;
          const viewer = new shopify.ModelViewerUI(model);
          viewer.play?.();
        },
      },
    ]);
  }
}

if (!customElements.get('deferred-media')) customElements.define('deferred-media', DeferredMedia);
