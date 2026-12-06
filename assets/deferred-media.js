/**
 * <deferred-media>: swaps a poster button for the video in its <template>
 * only when the visitor asks for it, so no player code loads up front.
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
    if (!content) return;
    this.append(content);
    this.trigger?.remove();
    if (content instanceof HTMLVideoElement) content.play?.().catch(() => {});
    content.focus?.();
  }
}

if (!customElements.get('deferred-media')) customElements.define('deferred-media', DeferredMedia);
