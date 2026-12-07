/**
 * <quick-add-button>: opens a quick view dialog with the product's options,
 * loaded on demand from the `quick-view` section (Section Rendering API).
 */
import { fetchSection, t } from '@theme/utils';
import '@theme/product-form';

const DIALOG_ID = 'QuickViewModal';

/** Returns the shared quick view dialog, creating it on first use. */
function getDialog() {
  let dialog = /** @type {HTMLDialogElement|null} */ (document.getElementById(DIALOG_ID));
  if (dialog) return dialog;

  dialog = document.createElement('dialog');
  dialog.id = DIALOG_ID;
  dialog.className = 'modal quick-view';
  dialog.setAttribute('aria-label', t('quick_view'));
  dialog.innerHTML = `
    <button type="button" class="icon-button quick-view__close" data-dialog-close>
      <svg class="icon" aria-hidden="true" focusable="false" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="m6 6 12 12M18 6 6 18"/></svg>
      <span class="visually-hidden"></span>
    </button>
    <div class="quick-view__content" data-quick-view-content></div>`;
  dialog.querySelector('.visually-hidden').textContent = t('close');
  document.body.append(dialog);
  return dialog;
}

class QuickAddButton extends HTMLElement {
  connectedCallback() {
    this.button = this.querySelector('button[data-product-url]');
    this.button?.addEventListener('click', () => this.open());
  }

  async open() {
    const button = /** @type {HTMLButtonElement} */ (this.button);
    if (button.getAttribute('aria-busy') === 'true') return;
    button.setAttribute('aria-busy', 'true');

    try {
      const doc = await fetchSection(button.dataset.productUrl || '', 'quick-view');
      const content = doc.querySelector('[data-quick-view]');
      if (!content) throw new Error('Missing quick view content');

      const dialog = getDialog();
      const target = dialog.querySelector('[data-quick-view-content]');
      target.replaceChildren(...content.childNodes);
      // Wait for the product styles so the dialog never opens unstyled.
      const sheets = [...target.querySelectorAll('link[rel="stylesheet"]')].map(
        (link) => new Promise((resolve) => {
          if (/** @type {HTMLLinkElement} */ (link).sheet) resolve(null);
          link.addEventListener('load', resolve, { once: true });
          link.addEventListener('error', resolve, { once: true });
        })
      );
      // Scripts inserted from fetched HTML never run; modules are imported here instead.
      await Promise.all([...sheets, import('@theme/variant-picker'), import('@theme/media-gallery')]);
      window.Theme.openDialog(DIALOG_ID, button);
      const heading = dialog.querySelector('h2, h1');
      if (heading) dialog.setAttribute('aria-label', heading.textContent?.trim() || t('quick_view'));
    } catch (error) {
      // Fall back to the product page when the quick view cannot load.
      window.location.href = button.dataset.productUrl || '/';
    } finally {
      button.removeAttribute('aria-busy');
    }
  }
}

if (!customElements.get('quick-add-button')) customElements.define('quick-add-button', QuickAddButton);
