/**
 * <read-more>: shortens long text to a few lines with a Read more / Read less button.
 * The text is clamped only when JavaScript runs and only when it is longer than the clamp,
 * so short text never shows the button and visitors without JavaScript see all of it.
 */
class ReadMore extends HTMLElement {
  connectedCallback() {
    this.content = /** @type {HTMLElement|null} */ (this.querySelector('[data-read-more-content]'));
    this.toggle = /** @type {HTMLButtonElement|null} */ (this.querySelector('[data-read-more-toggle]'));
    if (!this.content || !this.toggle) return;
    this.abort = new AbortController();
    this.toggle.addEventListener('click', () => this.setExpanded(this.toggle?.getAttribute('aria-expanded') !== 'true'), {
      signal: this.abort.signal,
    });
    this.observer = new ResizeObserver(() => this.measure());
    this.observer.observe(this.content);
    this.measure();
  }

  disconnectedCallback() {
    this.abort?.abort();
    this.observer?.disconnect();
  }

  /** Shows the button only when the clamped text hides something. */
  measure() {
    if (!this.content || !this.toggle || this.toggle.getAttribute('aria-expanded') === 'true') return;
    this.classList.add('is-clamped');
    const overflows = this.content.scrollHeight > this.content.clientHeight + 1;
    this.classList.toggle('is-clamped', overflows);
    this.toggle.hidden = !overflows;
  }

  /** @param {boolean} expanded */
  setExpanded(expanded) {
    if (!this.toggle) return;
    this.toggle.setAttribute('aria-expanded', String(expanded));
    this.classList.toggle('is-clamped', !expanded);
    const label = this.toggle.querySelector('span');
    if (label) label.textContent = (expanded ? this.toggle.dataset.labelLess : this.toggle.dataset.labelMore) || '';
  }
}

if (!customElements.get('read-more')) customElements.define('read-more', ReadMore);
