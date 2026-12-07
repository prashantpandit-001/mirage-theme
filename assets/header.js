/**
 * <header-bar>: mega menu disclosure behavior, header height tracking and the scrolled
 * state (adds .is-scrolled once the page moves, used for the shrink and transparent styles).
 * Mega menus use native <details>, so Enter/Space toggle them. This adds:
 * - only one menu open at a time
 * - Escape closes the open menu and returns focus to its summary
 * - closing when focus or pointer leaves the menu
 */
class HeaderBar extends HTMLElement {
  connectedCallback() {
    this.menus = [...this.querySelectorAll('details[data-mega]')];
    this.abort = new AbortController();
    const { signal } = this.abort;

    this.menus.forEach((menu) => {
      menu.addEventListener('toggle', () => this.onToggle(menu), { signal });
      menu.addEventListener('focusout', (event) => this.onFocusOut(event, menu), { signal });
    });

    this.addEventListener('keydown', (event) => this.onKeyDown(event), { signal });
    document.addEventListener('click', (event) => this.onDocumentClick(event), { signal });

    this.observer = new ResizeObserver(() => this.setHeight());
    this.observer.observe(this);
    // An announcement bar that stays with the header offsets the sticky header by its height.
    this.announcement = document.querySelector('.announcement--sticky');
    if (this.announcement) this.observer.observe(this.announcement);

    let ticking = false;
    const update = () => {
      ticking = false;
      this.classList.toggle('is-scrolled', window.scrollY > 24);
    };
    window.addEventListener(
      'scroll',
      () => {
        if (ticking) return;
        ticking = true;
        window.requestAnimationFrame(update);
      },
      { signal, passive: true }
    );
    update();
  }

  disconnectedCallback() {
    this.abort?.abort();
    this.observer?.disconnect();
  }

  setHeight() {
    const root = document.documentElement.style;
    root.setProperty('--header-height', `${Math.round(this.offsetHeight)}px`);
    root.setProperty('--announcement-height', `${Math.round(this.announcement?.offsetHeight || 0)}px`);
  }

  /** @param {HTMLDetailsElement} menu */
  onToggle(menu) {
    if (!menu.open) return;
    this.menus.forEach((other) => {
      if (other !== menu) other.open = false;
    });
  }

  /** @param {FocusEvent} event @param {HTMLDetailsElement} menu */
  onFocusOut(event, menu) {
    const next = /** @type {Node|null} */ (event.relatedTarget);
    if (next && !menu.contains(next)) menu.open = false;
  }

  /** @param {KeyboardEvent} event */
  onKeyDown(event) {
    if (event.key !== 'Escape') return;
    const open = this.menus.find((menu) => menu.open);
    if (!open) return;
    open.open = false;
    open.querySelector('summary')?.focus();
  }

  /** @param {MouseEvent} event */
  onDocumentClick(event) {
    this.menus.forEach((menu) => {
      if (menu.open && !menu.contains(/** @type {Node} */ (event.target))) menu.open = false;
    });
  }
}

if (!customElements.get('header-bar')) customElements.define('header-bar', HeaderBar);
