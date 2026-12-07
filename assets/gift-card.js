/**
 * Gift card page: draws the QR code (Shopify's QR library, loaded with defer before this
 * module), copies the code and prints. Buttons stay hidden until this script runs.
 */
const qr = document.querySelector('[data-qr]');
if (qr instanceof HTMLElement && qr.dataset.qr && 'QRCode' in window) {
  // @ts-ignore Shopify's library is a global.
  new window.QRCode(qr, { text: qr.dataset.qr, width: 160, height: 160, correctLevel: window.QRCode.CorrectLevel.Q });
}

const copy = document.querySelector('[data-copy]');
const status = document.querySelector('[data-copy-status]');
if (copy instanceof HTMLButtonElement && navigator.clipboard) {
  copy.hidden = false;
  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(copy.dataset.copy || '');
      if (status) status.textContent = copy.dataset.copied || '';
    } catch {
      // Clipboard access denied: the code stays visible and selectable.
    }
  });
}

const print = document.querySelector('[data-print]');
if (print instanceof HTMLButtonElement) {
  print.hidden = false;
  print.addEventListener('click', () => window.print());
}
