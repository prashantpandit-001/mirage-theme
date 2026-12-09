/**
 * Announcement bar scripts (sections/announcement-bar.liquid). Loaded only when the bar rotates
 * or shows a timer.
 *
 * <announcement-rotator>: one message at a time with a gentle fade, and the matching button.
 * Autoplays every data-interval ms; holds while focus is inside, while the pointer is over the
 * bar ([data-hover-pause]), while the tab is hidden and while the theme editor selects a
 * message. Reduced motion keeps the first message.
 *
 * <bar-timer>: days, hours, minutes and optional seconds to data-end (seconds since 1970),
 * one interval per timer, cleared when the element leaves the page. After the end it hides,
 * or keeps zeros with data-ended="zeros". The live region changes at most once a minute.
 */
import { prefersReducedMotion, t } from '@theme/utils';

class AnnouncementRotator extends HTMLElement {
  connectedCallback() {
    this.slides = [...this.querySelectorAll('[data-slide]')];
    this.actions = [...this.querySelectorAll('[data-slide-action]')];
    const interval = Number(this.dataset.interval);
    if (this.slides.length < 2 || !interval || prefersReducedMotion()) return;

    this.index = 0;
    /** @type {Set<string>} */
    this.holds = new Set();
    this.abort = new AbortController();
    const { signal } = this.abort;
    const hold = (/** @type {string} */ reason, /** @type {boolean} */ on) => {
      if (on) this.holds.add(reason);
      else this.holds.delete(reason);
    };

    this.addEventListener('focusin', () => hold('focus', true), { signal });
    this.addEventListener('focusout', (event) => {
      if (!(event.relatedTarget instanceof Node && this.contains(event.relatedTarget))) hold('focus', false);
    }, { signal });
    if (this.hasAttribute('data-hover-pause')) {
      this.addEventListener('pointerenter', () => hold('hover', true), { signal });
      this.addEventListener('pointerleave', () => hold('hover', false), { signal });
    }
    // Theme editor: show the selected message and hold it until it is deselected.
    this.addEventListener('shopify:block:select', (event) => {
      const index = this.slides.indexOf(/** @type {HTMLElement} */ (event.target));
      if (index < 0) return;
      hold('editor', true);
      this.show(index);
    }, { signal });
    this.addEventListener('shopify:block:deselect', () => hold('editor', false), { signal });

    this.timer = window.setInterval(() => {
      if (this.holds.size || document.hidden) return;
      this.show(this.index + 1);
    }, interval);
  }

  disconnectedCallback() {
    this.abort?.abort();
    window.clearInterval(this.timer);
  }

  /** @param {number} next */
  show(next) {
    this.index = (next + this.slides.length) % this.slides.length;
    for (const list of [this.slides, this.actions]) {
      list.forEach((item, i) => {
        const active = i === this.index;
        item.classList.toggle('is-active', active);
        item.toggleAttribute('inert', !active);
        if (active) item.removeAttribute('aria-hidden');
        else item.setAttribute('aria-hidden', 'true');
      });
    }
  }
}

class BarTimer extends HTMLElement {
  connectedCallback() {
    this.end = Number(this.dataset.end) * 1000;
    if (!this.end) return;
    /** @type {Record<string, HTMLElement>} */
    this.parts = {};
    for (const part of this.querySelectorAll('[data-part]')) {
      const element = /** @type {HTMLElement} */ (part);
      this.parts[element.dataset.part || ''] = element;
    }
    this.status = this.querySelector('[data-timer-status]');
    this.lastMinute = -1;
    this.tick();
    if (this.end > Date.now()) this.timer = window.setInterval(() => this.tick(), 1000);
  }

  disconnectedCallback() {
    window.clearInterval(this.timer);
    this.timer = undefined;
  }

  tick() {
    const left = Math.max(0, Math.floor((this.end - Date.now()) / 1000));
    if (left === 0) {
      window.clearInterval(this.timer);
      this.timer = undefined;
      if (this.dataset.ended !== 'zeros') {
        this.hidden = true;
        return;
      }
    }
    let days = Math.floor(left / 86400);
    let hours = Math.floor((left % 86400) / 3600);
    // Without a days unit (rendered under a day out), whole days carry into the hours.
    if (!this.parts.days) {
      hours += days * 24;
      days = 0;
    }
    const minutes = Math.floor((left % 3600) / 60);
    const values = { days, hours, minutes, seconds: left % 60 };
    for (const [name, value] of Object.entries(values)) {
      const part = this.parts[name];
      const text = String(value).padStart(2, '0');
      if (part && part.textContent !== text) part.textContent = text;
    }

    if (!this.status || minutes === this.lastMinute) return;
    this.lastMinute = minutes;
    this.status.textContent = t('announcement_time_left', { time: describe(days, hours, minutes) });
  }
}

/**
 * "2 days, 4 hours and 5 minutes" in the page language, from the browser's own unit names.
 * @param {number} days @param {number} hours @param {number} minutes
 */
function describe(days, hours, minutes) {
  const lang = document.documentElement.lang || undefined;
  /** @type {Array<[string, number]>} */
  const units = [['day', days], ['hour', hours], ['minute', minutes]];
  const parts = units
    .filter(([unit, value]) => value > 0 || unit === 'minute')
    .map(([unit, value]) => new Intl.NumberFormat(lang, { style: 'unit', unit, unitDisplay: 'long' }).format(value));
  return new Intl.ListFormat(lang, { style: 'long', type: 'conjunction' }).format(parts);
}

if (!customElements.get('announcement-rotator')) customElements.define('announcement-rotator', AnnouncementRotator);
if (!customElements.get('bar-timer')) customElements.define('bar-timer', BarTimer);
