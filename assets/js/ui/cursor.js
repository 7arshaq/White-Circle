/* The White Circle cursor (mouse and trackpad only): a fine ring with a dot at its centre. It reads the surface
   beneath it and is black on light parts of the page and white on dark ones (the black gallery, a green product
   page, a black button). Over links the ring opens; over a perfume it becomes a disc that says "View"; over text
   fields the system caret comes back. Touch screens and "reduce motion" keep their usual cursor. */
import { cfg, finePointer, reduceMotion, surfaceAt, t } from '../core/dom.js';

export function initCursor() {
  const el = document.querySelector('[data-cursor]');
  if (!el || !finePointer() || reduceMotion() || cfg().cursor === false) return;
  const ring = el.querySelector('.cursor__ring');
  const dot = el.querySelector('.cursor__dot');
  const label = el.querySelector('[data-cursor-label]');
  document.documentElement.classList.add('has-cursor');
  let x = -100, y = -100, rx = -100, ry = -100, raf = 0, shown = false, toneRaf = 0, lastTone = 0;

  // the ring catches up with the dot within a few frames, and lands exactly on it
  const loop = () => {
    rx += (x - rx) * .35;
    ry += (y - ry) * .35;
    if (Math.abs(x - rx) + Math.abs(y - ry) < .3) { rx = x; ry = y; }
    ring.style.transform = `translate3d(${rx}px, ${ry}px, 0)`;
    raf = rx !== x || ry !== y ? requestAnimationFrame(loop) : 0;
  };
  const tone = () => { toneRaf = 0; if (shown) el.classList.toggle('on-dark', surfaceAt(x, y) === 'dark'); };
  const toneSoon = () => { if (!toneRaf) toneRaf = requestAnimationFrame(tone); };

  const state = (target) => {
    const t_ = target instanceof Element ? target : null;
    const text = t_?.closest('input:not([type="checkbox"]):not([type="radio"]):not([type="range"]), textarea, select, [contenteditable], .maplibregl-canvas-container');
    const view = !text && t_?.closest('[data-peek-for], .sc-card.is-front, .ad__bottle, .ad__pick, .pdp__stage, .mega__feature');
    const link = !text && !view && t_?.closest('a, button, label, summary, [role="button"], .chip, .fam, .sc-card');
    const drag = !text && !view && !link && t_?.closest('[data-rail-track]');
    el.classList.toggle('is-text', !!text);
    el.classList.toggle('is-view', !!view);
    el.classList.toggle('is-link', !!link);
    el.classList.toggle('is-drag', !!drag);
    if (view) label.textContent = t('js.cursor.view');
    else if (drag) label.textContent = t('js.cursor.drag');
  };

  document.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    x = e.clientX; y = e.clientY;
    dot.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    if (!shown) { shown = true; rx = x; ry = y; ring.style.transform = `translate3d(${x}px, ${y}px, 0)`; el.classList.add('is-on'); toneSoon(); }
    if (!raf) raf = requestAnimationFrame(loop);
    if (e.timeStamp - lastTone > 140) { lastTone = e.timeStamp; toneSoon(); }
  }, { passive: true });
  // overlays rise and pages change under a pointer that may not move: read the surface again as they settle
  const settle = () => { toneSoon(); setTimeout(toneSoon, 380); setTimeout(toneSoon, 900); };
  document.addEventListener('click', settle, { passive: true });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') settle(); });
  document.addEventListener('pointerover', (e) => { if (e.pointerType === 'mouse') { state(e.target); toneSoon(); } }, { passive: true });
  document.addEventListener('pointerdown', () => el.classList.add('is-down'), { passive: true });
  document.addEventListener('pointerup', () => el.classList.remove('is-down'), { passive: true });
  // the page can move or change colour under a still pointer
  window.addEventListener('scroll', toneSoon, { passive: true });
  window.addEventListener('wc:surface', toneSoon);
  document.documentElement.addEventListener('pointerleave', () => { shown = false; el.classList.remove('is-on'); });
  window.addEventListener('blur', () => { shown = false; el.classList.remove('is-on'); });
}
