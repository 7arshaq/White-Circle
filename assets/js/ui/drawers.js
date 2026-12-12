/* Cart, menu and search overlays: open from any [data-open="id"], close on scrim, Escape or [data-close].
   Focus is trapped inside and returned to the trigger. */
import { $, $$, delegate, lockScroll, unlockScroll, trapFocus, nextFrame, reduceMotion } from '../core/dom.js';

const state = new Map(); // id -> { el, release, trigger }
const hooks = new Map(); // id -> { open(), close() }

export function onDrawer(id, h) { hooks.set(id, h); }
export const isOpen = (id) => state.has(id);

export async function open(id, trigger) {
  const el = document.getElementById(id);
  if (!el || state.has(id)) return;
  [...state.keys()].forEach((k) => close(k, { quiet: true }));
  el.hidden = false;
  el.classList.remove('is-closing');
  lockScroll();
  const release = trapFocus(el);
  state.set(id, { el, release, trigger: trigger || document.activeElement });
  $$(`[data-open="${id}"]`).forEach((b) => b.setAttribute('aria-expanded', 'true'));
  hooks.get(id)?.open?.(el);
  await nextFrame();
  el.classList.add('is-open');
  const focusTarget = $('[data-autofocus], [data-search-input]', el) || $('[data-close]:not(.drawer__scrim)', el);
  setTimeout(() => focusTarget?.focus({ preventScroll: true }), id === 'search' ? 60 : 30);
}

export function close(id, { quiet = false } = {}) {
  const s = state.get(id);
  if (!s) return;
  state.delete(id);
  const { el, release, trigger } = s;
  release();
  $$(`[data-open="${id}"]`).forEach((b) => b.setAttribute('aria-expanded', 'false'));
  el.classList.add('is-closing');
  el.classList.remove('is-open');
  hooks.get(id)?.close?.(el);
  const done = () => { if (!el.classList.contains('is-open')) { el.hidden = true; el.classList.remove('is-closing'); } };
  if (reduceMotion() || quiet) done(); else setTimeout(done, 320);
  unlockScroll();
  if (!quiet && trigger && document.contains(trigger)) trigger.focus({ preventScroll: true });
}

export function closeAll() { [...state.keys()].forEach((k) => close(k, { quiet: true })); }

export function initDrawers() {
  delegate(document, 'click', '[data-open]', (e, btn) => {
    const id = btn.dataset.open;
    if (!document.getElementById(id)) return;
    e.preventDefault();
    isOpen(id) ? close(id) : open(id, btn);
  });
  delegate(document, 'click', '[data-close]', (e, btn) => {
    const host = btn.closest('[data-drawer]');
    if (host) { close(host.id); }
  });
  // links inside a drawer navigate and close it
  delegate(document, 'click', '[data-drawer] a[href]', (e, a) => {
    const host = a.closest('[data-drawer]');
    if (host && !a.target) close(host.id, { quiet: true });
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      const last = [...state.keys()].pop();
      if (last) { e.preventDefault(); close(last); }
    }
  });
}
