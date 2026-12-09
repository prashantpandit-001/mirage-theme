/**
 * Global behaviors loaded on every page (kept intentionally small).
 * - Opens and closes native <dialog> drawers and modals, restoring focus.
 * - Keeps cart counters in sync and announces cart changes.
 */
import { announce, t } from '@theme/utils';

const openers = new WeakMap();

/**
 * Opens a dialog by id and remembers which element opened it.
 * @param {string} id
 * @param {HTMLElement} [opener]
 */
export function openDialog(id, opener = document.activeElement) {
  const dialog = document.getElementById(id);
  if (!(dialog instanceof HTMLDialogElement) || dialog.open) return;
  openers.set(dialog, opener);
  if (opener instanceof HTMLElement && opener.hasAttribute('aria-expanded')) opener.setAttribute('aria-expanded', 'true');
  dialog.classList.add('is-modal');
  dialog.showModal();
  const focusTarget = dialog.querySelector('[autofocus], [data-dialog-focus]');
  if (focusTarget instanceof HTMLElement) focusTarget.focus();
  dialog.dispatchEvent(new CustomEvent('theme:dialog-open', { bubbles: true }));
}

/** @param {HTMLDialogElement} dialog */
export function closeDialog(dialog) {
  if (dialog?.open) dialog.close();
}

document.addEventListener('click', (event) => {
  const target = /** @type {HTMLElement} */ (event.target);

  const openButton = target.closest('[data-dialog-open]');
  if (openButton instanceof HTMLElement) {
    const id = openButton.dataset.dialogOpen;
    if (id && document.getElementById(id) instanceof HTMLDialogElement) {
      event.preventDefault();
      openDialog(id, openButton);
    }
    return;
  }

  const closeButton = target.closest('[data-dialog-close]');
  if (closeButton) {
    closeDialog(closeButton.closest('dialog'));
    return;
  }

  // Click on the backdrop (the dialog element itself) closes it.
  if (target instanceof HTMLDialogElement && target.open) {
    const rect = target.getBoundingClientRect();
    const inside =
      event.clientX >= rect.left && event.clientX <= rect.right && event.clientY >= rect.top && event.clientY <= rect.bottom;
    if (!inside) closeDialog(target);
  }
});

// Restore focus to the opener whenever any dialog closes (Esc, button or backdrop).
document.addEventListener(
  'close',
  (event) => {
    const dialog = event.target;
    if (!(dialog instanceof HTMLDialogElement)) return;
    dialog.classList.remove('is-modal');
    const opener = openers.get(dialog);
    if (opener instanceof HTMLElement && opener.hasAttribute('aria-expanded')) opener.setAttribute('aria-expanded', 'false');
    if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    openers.delete(dialog);
  },
  true
);

// Disclosure popovers (<details class="disclosure">): Escape and outside click close them.
document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return;
  const open = /** @type {HTMLElement} */ (event.target).closest?.('details.disclosure[open]');
  if (!(open instanceof HTMLDetailsElement)) return;
  open.open = false;
  open.querySelector('summary')?.focus();
});

document.addEventListener('click', (event) => {
  document.querySelectorAll('details.disclosure[open]').forEach((details) => {
    if (!details.contains(/** @type {Node} */ (event.target))) details.removeAttribute('open');
  });
});

/** "Cart, 1 item" / "Cart, 3 items" @param {number} count */
const cartLabel = (count) => t(count === 1 ? 'cart_label_one' : 'cart_label_other', { count });

/** Updates every cart count and label, and announces the new count. */
document.addEventListener('theme:cart-updated', (event) => {
  const count = event.detail?.itemCount;
  if (typeof count !== 'number') return;
  document.querySelectorAll('[data-cart-count]').forEach((element) => {
    const showEmpty = element.hasAttribute('data-cart-count-empty');
    element.textContent = count > 0 || showEmpty ? String(count) : '';
    element.hidden = count === 0 && !showEmpty;
  });
  // Text style header: "Cart (0)" always shows the number, zero included.
  document.querySelectorAll('[data-cart-count-text]').forEach((element) => {
    element.textContent = String(count);
  });
  document.querySelectorAll('[data-cart-count-label]').forEach((element) => {
    element.textContent = cartLabel(count);
  });
  announce(cartLabel(count));
});

window.Theme = Object.assign(window.Theme || {}, { openDialog, closeDialog });

// Footer menu groups (<details>) are accordions under 750px and always open from 750px, where
// the heading is not a control. CSS already shows the links without JavaScript; this keeps the
// open state (and so what screen readers hear) in step and takes the heading out of the tab order.
const footerWide = window.matchMedia('(min-width: 750px)');
function syncFooterGroups() {
  document.querySelectorAll('details.footer__group').forEach((group) => {
    /** @type {HTMLDetailsElement} */ (group).open = footerWide.matches;
    const summary = group.querySelector('summary');
    if (footerWide.matches) summary?.setAttribute('tabindex', '-1');
    else summary?.removeAttribute('tabindex');
  });
}
syncFooterGroups();
footerWide.addEventListener('change', syncFooterGroups);
document.addEventListener('shopify:section:load', syncFooterGroups);

// Theme editor: a selected collapsible row (a <details> block) opens so its content shows.
document.addEventListener('shopify:block:select', (event) => {
  const target = event.target instanceof Element ? event.target : null;
  const row = target?.matches('details.accordion') ? target : target?.querySelector(':scope > details.accordion');
  if (row instanceof HTMLDetailsElement) row.open = true;
});
