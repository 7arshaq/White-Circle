/* Weighted scrolling. A mouse wheel no longer jumps the page a notch at a time: each turn adds to where the page is
   heading and the page glides there, easing out, so the whole site moves like one heavy sheet of paper. Only for a
   mouse or trackpad on a desktop, and never when the visitor has asked for less motion. Anything that scrolls on its
   own (the bag, the menu, the search sheet, a dropdown, the map, a long filter list) keeps its own native scrolling,
   and keys, the scrollbar, anchors and page changes all take over at once. */
import { finePointer, reduceMotion } from './dom.js';

const OWN = '[data-smooth-skip], .drawer, .search, .drop, .maplibregl-map, .filters, dialog, select, textarea';

export function initSmooth() {
  if (!finePointer() || reduceMotion() || !('requestAnimationFrame' in window)) return;
  const root = document.documentElement;
  let target = window.scrollY, pos = window.scrollY, raf = 0, last = 0, mine = -1;

  const max = () => Math.max(0, root.scrollHeight - window.innerHeight);
  const locked = () => getComputedStyle(root).overflowY === 'hidden' || getComputedStyle(document.body).overflowY === 'hidden';

  // true when something under the pointer should take this wheel turn itself
  const owned = (el, dy) => {
    for (let n = el; n && n !== document.body && n !== root; n = n.parentElement) {
      if (n.matches(OWN)) return true;
      if (n.scrollHeight > n.clientHeight + 1) {
        const oy = getComputedStyle(n).overflowY;
        if ((oy === 'auto' || oy === 'scroll') && (dy > 0 ? n.scrollTop + n.clientHeight < n.scrollHeight - 1 : n.scrollTop > 0)) return true;
      }
    }
    return false;
  };

  const stop = () => { cancelAnimationFrame(raf); raf = 0; target = pos = window.scrollY; };

  const loop = (now) => {
    const dt = Math.min(64, now - (last || now - 16.7));
    last = now;
    // about a tenth of the way each frame at 60 frames a second, the same feel at any refresh rate
    const k = 1 - Math.pow(.9, dt / 16.7);
    pos += (target - pos) * k;
    if (Math.abs(target - pos) < .5) pos = target;
    mine = Math.round(pos);
    window.scrollTo({ top: pos, behavior: 'instant' });
    raf = pos === target ? 0 : requestAnimationFrame(loop);
    if (!raf) last = 0;
  };

  window.addEventListener('wheel', (e) => {
    if (e.ctrlKey || e.defaultPrevented) return;
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY) || e.shiftKey) return;
    if (locked()) return;
    if (e.target instanceof Element && owned(e.target, e.deltaY)) return;
    e.preventDefault();
    let dy = e.deltaY;
    if (e.deltaMode === 1) dy *= 36;
    else if (e.deltaMode === 2) dy *= window.innerHeight * .9;
    if (!raf) target = pos = window.scrollY;
    target = Math.max(0, Math.min(max(), target + dy));
    if (!raf) raf = requestAnimationFrame(loop);
  }, { passive: false });

  // the page moved by some other hand (keys, scrollbar, a link to an anchor): follow it rather than fight it
  window.addEventListener('scroll', () => {
    if (!raf) { target = pos = window.scrollY; return; }
    if (Math.abs(window.scrollY - mine) > 2) stop();
  }, { passive: true });
  window.addEventListener('keydown', (e) => { if (raf && !e.ctrlKey && !e.metaKey) stop(); });
  window.addEventListener('pointerdown', (e) => { if (raf && e.pointerType === 'mouse' && e.clientX >= root.clientWidth) stop(); });
  window.addEventListener('wc:navigate', stop);
  window.addEventListener('resize', () => { target = Math.min(target, max()); });
}
