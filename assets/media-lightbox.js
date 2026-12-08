/**
 * The full-screen viewer of <media-viewer> (media-gallery.js), loaded the first time it opens.
 * It runs inside the gallery's native <dialog>: showModal traps focus, theme.js locks the page
 * scroll and returns focus to the opener, Escape closes it.
 *
 * - One media item at a time ([data-media-id] items of [data-viewer-stage] that are not
 *   hidden by the color filter), with a fade between them, a counter, previous and next
 *   (always looping), arrow keys, swipe and optional thumbnails.
 * - Images: a click (or tap) toggles 2x zoom at that point; drag pans the zoomed image;
 *   two fingers pinch between 1x and 4x. The zoom resets on every change.
 * - Video and 3D use <poster-media> (deferred-media.js), so their players load on demand;
 *   a video pauses when the visitor moves on or closes the viewer.
 * - The neighbors' images load ahead; the rest load only when shown.
 * - A click on the empty area around the media closes the viewer.
 */
import { prefersReducedMotion } from '@theme/utils';

const SWIPE_PX = 50;
const MOVE_PX = 6;
const CLICK_ZOOM = 2;
const MAX_ZOOM = 4;

export class MediaLightbox {
  /** @param {HTMLDialogElement} dialog */
  constructor(dialog) {
    this.dialog = dialog;
    this.stage = /** @type {HTMLElement} */ (dialog.querySelector('[data-viewer-stage]'));
    this.thumbs = /** @type {HTMLElement | null} */ (dialog.querySelector('[data-viewer-thumbs]'));
    this.index = 0;
    this.scale = 1;
    this.x = 0;
    this.y = 0;
    this.moved = false;
    /** @type {Map<number, { x: number, y: number }>} */
    this.pointers = new Map();
    this.start = { x: 0, y: 0, tx: 0, ty: 0, scale: 1, distance: 1 };

    dialog.querySelector('[data-viewer-prev]')?.addEventListener('click', () => this.step(-1));
    dialog.querySelector('[data-viewer-next]')?.addEventListener('click', () => this.step(1));
    this.thumbs?.addEventListener('click', (event) => {
      const item = /** @type {HTMLElement} */ (event.target).closest('li[data-media-id]');
      if (item) this.show(this.items.findIndex((entry) => entry.dataset.mediaId === item.getAttribute('data-media-id')));
    });
    dialog.addEventListener('keydown', (event) => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      if (/** @type {HTMLElement} */ (event.target).closest('model-viewer, video, input')) return;
      event.preventDefault();
      const forward = (event.key === 'ArrowRight') !== this.isRTL();
      this.step(forward ? 1 : -1);
    });
    dialog.addEventListener('close', () => {
      this.pause(this.current);
      this.reset();
    });

    this.stage.addEventListener('pointerdown', (event) => this.onDown(event));
    this.stage.addEventListener('pointermove', (event) => this.onMove(event), { passive: true });
    this.stage.addEventListener('pointerup', (event) => this.onUp(event));
    this.stage.addEventListener('pointercancel', (event) => this.onUp(event));
    this.stage.addEventListener('click', (event) => this.onClick(event));
  }

  /** @returns {HTMLElement[]} */
  get items() {
    return /** @type {HTMLElement[]} */ ([...this.stage.children].filter((item) => !(/** @type {HTMLElement} */ (item).hidden)));
  }

  get image() {
    return /** @type {HTMLImageElement | null | undefined} */ (this.current?.querySelector('.lightbox__image'));
  }

  isRTL() {
    return getComputedStyle(this.dialog).direction === 'rtl';
  }

  /** @param {number} index @param {Element} opener */
  open(index, opener) {
    window.Theme?.openDialog?.(this.dialog.id, opener);
    this.show(index);
  }

  /** @param {number} delta */
  step(delta) {
    this.show(this.index + delta);
  }

  /** @param {number} index */
  show(index) {
    const items = this.items;
    const count = items.length;
    if (!count) return;
    this.index = ((index % count) + count) % count;
    const next = items[this.index];
    if (this.current && this.current !== next) this.pause(this.current);
    this.reset();
    for (const item of this.stage.children) {
      const shown = item === next;
      item.classList.toggle('is-current', shown);
      /** @type {HTMLElement} */ (item).inert = !shown;
    }
    this.current = next;

    // This image and its neighbors load now; the others wait until they are shown.
    for (const offset of [0, 1, -1]) {
      items[(this.index + offset + count) % count]?.querySelector('img[loading="lazy"]')?.setAttribute('loading', 'eager');
    }

    const current = this.dialog.querySelector('[data-viewer-current]');
    const total = this.dialog.querySelector('[data-viewer-total]');
    if (current) current.textContent = String(this.index + 1);
    if (total) total.textContent = String(count);
    this.dialog.classList.toggle('lightbox--single', count < 2);

    this.thumbs?.querySelectorAll('li[data-media-id]').forEach((item) => {
      const button = item.querySelector('button');
      if (!button) return;
      if (item.getAttribute('data-media-id') === next.dataset.mediaId) {
        button.setAttribute('aria-current', 'true');
        button.scrollIntoView({ block: 'nearest', inline: 'center', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
      } else {
        button.removeAttribute('aria-current');
      }
    });
  }

  /** Stops a playing video when its item is left. @param {Element | undefined} item */
  pause(item) {
    item?.querySelectorAll('video').forEach((video) => video.pause());
    item?.querySelectorAll('iframe').forEach((frame) => {
      // External players have no shared pause call; reloading the frame stops them.
      frame.setAttribute('src', frame.getAttribute('src') || '');
    });
  }

  reset() {
    this.scale = 1;
    this.x = 0;
    this.y = 0;
    this.apply();
  }

  /** Keeps the zoomed image covering its own box, so no empty edge is dragged into view. */
  clamp() {
    const image = this.image;
    if (!image) return;
    const limitX = ((this.scale - 1) * image.offsetWidth) / 2;
    const limitY = ((this.scale - 1) * image.offsetHeight) / 2;
    this.x = Math.max(-limitX, Math.min(limitX, this.x));
    this.y = Math.max(-limitY, Math.min(limitY, this.y));
  }

  apply() {
    const image = this.image;
    if (image) image.style.transform = this.scale > 1 ? `translate3d(${this.x}px, ${this.y}px, 0) scale(${this.scale})` : '';
    this.current?.classList.toggle('is-zoomed', this.scale > 1);
  }

  distance() {
    const [a, b] = [...this.pointers.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 1;
  }

  /** Remembers where a drag, swipe or pinch begins. */
  mark() {
    const [first] = [...this.pointers.values()];
    this.start = { x: first?.x || 0, y: first?.y || 0, tx: this.x, ty: this.y, scale: this.scale, distance: this.distance() };
  }

  /** @param {PointerEvent} event */
  onDown(event) {
    if (/** @type {HTMLElement} */ (event.target).closest('button, a, video, iframe, model-viewer')) return;
    this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (this.pointers.size === 1) this.moved = false;
    this.mark();
  }

  /** @param {PointerEvent} event */
  onMove(event) {
    if (!this.pointers.has(event.pointerId)) return;
    this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (this.pointers.size === 2 && this.image) {
      this.moved = true;
      this.scale = Math.max(1, Math.min(MAX_ZOOM, (this.start.scale * this.distance()) / this.start.distance));
      this.stage.classList.add('is-dragging');
      this.clamp();
      this.apply();
      return;
    }
    const dx = event.clientX - this.start.x;
    const dy = event.clientY - this.start.y;
    if (Math.abs(dx) + Math.abs(dy) > MOVE_PX) this.moved = true;
    if (this.scale > 1 && this.moved) {
      this.stage.classList.add('is-dragging');
      this.x = this.start.tx + dx;
      this.y = this.start.ty + dy;
      this.clamp();
      this.apply();
    }
  }

  /** @param {PointerEvent} event */
  onUp(event) {
    if (!this.pointers.has(event.pointerId)) return;
    const wasPinch = this.pointers.size > 1;
    this.pointers.delete(event.pointerId);
    this.stage.classList.remove('is-dragging');
    if (this.pointers.size) {
      // One finger stays after a pinch: carry on panning from here.
      this.mark();
      return;
    }
    if (wasPinch || !this.moved || this.scale > 1 || event.type === 'pointercancel') return;
    const dx = event.clientX - this.start.x;
    const dy = event.clientY - this.start.y;
    if (Math.abs(dx) > SWIPE_PX && Math.abs(dx) > Math.abs(dy)) this.step((dx < 0) !== this.isRTL() ? 1 : -1);
  }

  /** @param {MouseEvent} event */
  onClick(event) {
    if (this.moved) {
      this.moved = false;
      return;
    }
    const target = /** @type {HTMLElement} */ (event.target);
    const image = this.image;
    if (image && target === image) {
      if (this.scale > 1) {
        this.reset();
        return;
      }
      // Zoom in around the clicked point.
      const box = image.getBoundingClientRect();
      this.scale = CLICK_ZOOM;
      this.x = (box.left + box.width / 2 - event.clientX) * (CLICK_ZOOM - 1);
      this.y = (box.top + box.height / 2 - event.clientY) * (CLICK_ZOOM - 1);
      this.clamp();
      this.apply();
      return;
    }
    if (!target.closest('button, a, video, iframe, model-viewer, poster-media, .lightbox__frame--media')) this.dialog.close();
  }
}
