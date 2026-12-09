/**
 * <collection-video>: a card's Shopify-hosted video over its poster image. Used by the collection
 * list and editorial tile cards (muted ambient loops) and by multicolumn columns, which can also
 * wait for a play button and show controls.
 *
 * Markup: the poster (image or placeholder), a <template data-video> holding the video
 * (video_tag), and optionally a [data-video-toggle] button with data-label-play and
 * data-label-pause. Options on the element:
 *   data-autoplay="false"  wait for the play button; the click plays the video with sound
 *   data-controls          native video controls
 *
 * - The video is added only when the card comes near the viewport, plays while at least half of
 *   it is visible (a carousel's overflow clips that, so only visible cards play) and pauses when
 *   it leaves, when the tab is hidden, or while a surrounding marquee is paused.
 * - At most MAX_PLAYING videos play at once; the others keep their poster until a slot frees.
 *   A visitor's click always plays and takes the slot of the oldest autoplaying video.
 * - Reduced motion: never starts by itself; with a toggle button the visitor can still play it.
 * - Data saver, a 2G connection or no connection: the poster only.
 * - A video that fails to load is removed, so the poster stays.
 * - Copies made by the marquee ([data-marquee-copy]) keep the poster and never load the video.
 */

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';
const MAX_PLAYING = 3;

/** @type {Set<CollectionVideo>} Videos playing now, oldest first. */
const playing = new Set();
/** @type {Set<CollectionVideo>} Videos that want to play and wait for a free slot. */
const waiting = new Set();

/** Frees an element's slot and offers it to the videos that wait. @param {CollectionVideo} element */
function release(element) {
  waiting.delete(element);
  if (!playing.delete(element)) return;
  for (const next of [...waiting]) {
    if (playing.size >= MAX_PLAYING) break;
    waiting.delete(next);
    next.sync();
  }
}

function savesData() {
  if (navigator.onLine === false) return true;
  const connection = /** @type {any} */ (navigator).connection;
  if (!connection) return false;
  return Boolean(connection.saveData) || /(^|-)2g$/.test(connection.effectiveType || '');
}

class CollectionVideo extends HTMLElement {
  connectedCallback() {
    // A marquee copy shows the poster only: drop anything copied from the playing original.
    if (this.closest('[data-marquee-copy]')) {
      this.querySelectorAll('video').forEach((video) => video.remove());
      this.classList.remove('is-playing');
      return;
    }
    this.template = /** @type {HTMLTemplateElement | null} */ (this.querySelector('template[data-video]'));
    this.toggle = /** @type {HTMLButtonElement | null} */ (this.querySelector('[data-video-toggle]'));
    if (!this.template || savesData()) return;

    this.autoplay = this.dataset.autoplay !== 'false';
    this.controls = this.hasAttribute('data-controls');
    this.motion = window.matchMedia(REDUCED_MOTION);
    // Without a button nothing could start the video, so reduced motion keeps the poster.
    if (this.motion.matches && !this.toggle) return;

    this.wanted = this.autoplay && !this.motion.matches;
    this.userStarted = false;
    this.visible = false;
    this.abort = new AbortController();
    const { signal } = this.abort;

    this.motion.addEventListener('change', () => {
      if (this.motion?.matches && !this.userStarted) this.wanted = false;
      this.sync();
    }, { signal });
    document.addEventListener('visibilitychange', () => this.sync(), { signal });

    if (this.toggle) {
      this.toggle.hidden = false;
      this.toggle.addEventListener('click', (event) => {
        // The button may sit inside a card link: it never follows it.
        event.preventDefault();
        event.stopPropagation();
        // Playing: pause. Paused, or waiting for a free slot: play now.
        this.wanted = !playing.has(this);
        if (this.wanted) this.userStarted = true;
        this.sync();
      }, { signal });
    }

    // A marquee pauses through its data-paused attribute (its button, out of view, the editor).
    const marquee = this.closest('column-marquee');
    if (marquee) {
      this.marqueeWatch = new MutationObserver(() => this.sync());
      this.marqueeWatch.observe(marquee, { attributes: true, attributeFilter: ['data-paused'] });
    }

    // Near the viewport: add the video so its metadata and first frame are ready.
    this.near = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      this.near?.disconnect();
      this.near = undefined;
      this.ensureVideo();
    }, { rootMargin: '200px' });
    this.near.observe(this);

    // At least half visible: play; less: pause.
    this.seen = new IntersectionObserver(([entry]) => {
      this.visible = entry.isIntersecting;
      this.sync();
    }, { threshold: 0.5 });
    this.seen.observe(this);
    this.updateButton();
  }

  disconnectedCallback() {
    this.abort?.abort();
    this.abort = undefined;
    this.near?.disconnect();
    this.seen?.disconnect();
    this.marqueeWatch?.disconnect();
    this.video?.pause();
    release(this);
  }

  /** @returns {HTMLVideoElement | null} */
  ensureVideo() {
    if (this.video || this.failed || !this.abort) return this.video || null;
    const video = /** @type {HTMLVideoElement | null} */ (this.template?.content.querySelector('video')?.cloneNode(true) || null);
    if (!video) return null;
    // This element decides when to play, so the browser must not start it on insertion.
    video.autoplay = false;
    video.removeAttribute('autoplay');
    video.playsInline = true;
    video.muted = Boolean(this.autoplay);
    video.controls = Boolean(this.controls);
    // Without controls the video is decoration: the card's own text names it.
    if (!this.controls) {
      video.setAttribute('aria-hidden', 'true');
      video.tabIndex = -1;
    }
    const { signal } = this.abort;
    video.addEventListener('playing', () => this.classList.add('is-playing'), { signal });
    // A video without loop ends: free its slot and offer play again.
    video.addEventListener('ended', () => {
      this.wanted = false;
      release(this);
      this.updateButton();
    }, { signal });
    // A <source> error does not bubble, so listen in the capture phase.
    video.addEventListener('error', () => this.fail(), { capture: true, signal });
    if (this.controls) {
      // Native controls can pause and play too: follow them.
      video.addEventListener('pause', () => {
        if (this.ownPause) {
          this.ownPause = false;
          return;
        }
        this.wanted = false;
        release(this);
        this.updateButton();
      }, { signal });
      video.addEventListener('play', () => {
        if (this.wanted) return;
        this.wanted = true;
        this.userStarted = true;
        this.sync();
      }, { signal });
    }
    // In the template's place, so an overlay and the button after it stay on top.
    this.template?.before(video);
    this.video = video;
    return video;
  }

  /** Plays or pauses to match the state: wanted, visible, tab shown and marquee running. */
  sync() {
    if (!this.abort || this.failed) return;
    const marqueePaused = this.closest('column-marquee')?.hasAttribute('data-paused');
    if (this.wanted && this.visible && !document.hidden && !marqueePaused) this.requestPlay();
    else this.stop();
    this.updateButton();
  }

  requestPlay() {
    const video = this.ensureVideo();
    if (!video) return;
    if (!playing.has(this)) {
      if (playing.size >= MAX_PLAYING) {
        if (!this.userStarted) {
          waiting.add(this);
          return;
        }
        // A click always plays: the oldest autoplaying video gives up its slot and waits.
        const oldest = [...playing].find((item) => !item.userStarted) || [...playing][0];
        oldest.pauseVideo();
        playing.delete(oldest);
        waiting.add(oldest);
        oldest.updateButton();
      }
      waiting.delete(this);
      playing.add(this);
    }
    if (this.userStarted && !this.autoplay) video.muted = false;
    video.play().catch((error) => {
      // Blocked by the browser: back to the poster and the play button. (A pause that
      // interrupts the start rejects too, with an AbortError; the state is already right.)
      if (!this.abort || error?.name !== 'NotAllowedError') return;
      this.wanted = false;
      release(this);
      this.updateButton();
    });
  }

  pauseVideo() {
    if (!this.video || this.video.paused) return;
    this.ownPause = true;
    this.video.pause();
  }

  stop() {
    this.pauseVideo();
    release(this);
  }

  fail() {
    this.failed = true;
    this.stop();
    this.video?.remove();
    this.video = undefined;
    this.classList.remove('is-playing');
    if (this.toggle) this.toggle.hidden = true;
  }

  updateButton() {
    const toggle = this.toggle;
    if (!toggle) return;
    const active = this.wanted && playing.has(this);
    const label = active ? toggle.dataset.labelPause : toggle.dataset.labelPlay;
    if (label) toggle.setAttribute('aria-label', label);
    toggle.classList.toggle('is-paused', !active);
  }
}

if (!customElements.get('collection-video')) customElements.define('collection-video', CollectionVideo);
