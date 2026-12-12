/* Small DOM, formatting and network helpers shared by every module. */

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

export function on(el, type, fn, opts) {
  if (!el) return () => {};
  el.addEventListener(type, fn, opts);
  return () => el.removeEventListener(type, fn, opts);
}

/* Delegated listener: on(document, 'click', '[data-add]', fn) */
export function delegate(root, type, sel, fn, opts) {
  return on(root, type, (e) => {
    const target = e.target instanceof Element ? e.target.closest(sel) : null;
    if (target && root.contains(target)) fn(e, target);
  }, opts);
}

let config = null;
export function cfg() {
  if (!config) {
    try { config = JSON.parse(document.getElementById('wc-config')?.textContent || '{}'); } catch { config = {}; }
  }
  return config;
}

/* Interface text from the server: t('js.cart.added'), t('shop.count', { n: 3 }) */
export function t(key, vars = {}) {
  let s = cfg().strings?.[key] ?? key;
  if (Array.isArray(s)) { // plural: [one, other] (Russian: [one, few, many])
    const n = Math.trunc(Number(vars.n) || 0), m10 = n % 10, m100 = n % 100;
    s = s.length === 3 ? (m10 === 1 && m100 !== 11 ? s[0] : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? s[1] : s[2]) : (n === 1 ? s[0] : s[1]);
  }
  return String(s).replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? `{${k}}`));
}

export function money(n) {
  const v = Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 3, maximumFractionDigits: 3 });
  const c = cfg();
  return c.currencyAfter ? `${v} ${c.currency}` : `${c.currency} ${v}`;
}

export const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
export const finePointer = () => window.matchMedia('(hover: hover) and (pointer: fine)').matches;

/* Is the page light or dark at a point? Reads the first solid background beneath it (skipping the given layers),
   so the cursor and the floating header stay readable on white, on black and on the product colours.
   An element can state its answer with data-surface="dark" or "light". */
const RGBA = /rgba?\(([^)]+)\)/;
export function surfaceAt(x, y, skip = []) {
  let els = [];
  try { els = document.elementsFromPoint(x, y); } catch { return 'light'; }
  for (const el of els) {
    if (skip.some((s) => s && s.contains(el))) continue;
    const said = el.getAttribute?.('data-surface');
    if (said) return said;
    const m = getComputedStyle(el).backgroundColor.match(RGBA);
    if (!m) continue;
    const [r, g, b, a = 1] = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
    if (a < .45) continue;
    return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 < .5 ? 'dark' : 'light';
  }
  return 'light';
}
export const isRtl = () => document.documentElement.dir === 'rtl';
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export const nextFrame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/* JSON API call. Throws an Error with a message the customer can read. */
export async function api(path, { method = 'GET', body, signal } = {}) {
  const c = cfg();
  const sep = path.includes('?') ? '&' : '?';
  const url = `${c.api}${path}${sep}lang=${c.lang}`;
  let res;
  try {
    res = await fetch(url, {
      method,
      signal,
      headers: body ? { 'Content-Type': 'application/json', Accept: 'application/json' } : { Accept: 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
      credentials: 'same-origin',
    });
  } catch (e) {
    if (e.name === 'AbortError') throw e;
    throw new Error(navigator.onLine === false ? t('js.offline') : t('js.error'));
  }
  let data = {};
  try { data = await res.json(); } catch { /* not json */ }
  if (!res.ok || data.ok === false) {
    const err = new Error(data.error || t('js.error'));
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

/* Normalise text for search (Arabic letter forms, diacritics, case). Mirrors norm_search() in PHP. */
export function normSearch(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/[ً-ٰٟـ]/g, '')
    .replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ').trim();
}

/* Lock page scroll while an overlay is open, without the layout jumping. */
let locks = 0;
export function lockScroll() {
  if (locks++ > 0) return;
  const sw = window.innerWidth - document.documentElement.clientWidth;
  document.documentElement.style.overflow = 'hidden';
  if (sw > 0) document.body.style.paddingInlineEnd = `${sw}px`;
}
export function unlockScroll() {
  if (--locks > 0) return;
  locks = 0;
  document.documentElement.style.overflow = '';
  document.body.style.paddingInlineEnd = '';
}

/* Keep keyboard focus inside a dialog. Returns a release function. */
export function trapFocus(container) {
  const sel = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
  const handler = (e) => {
    if (e.key !== 'Tab') return;
    const items = $$(sel, container).filter((el) => el.offsetParent !== null || el === document.activeElement);
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  };
  container.addEventListener('keydown', handler);
  return () => container.removeEventListener('keydown', handler);
}

/* Run a DOM change inside a View Transition when the browser can, and make sure the change
   always happens even if the browser never paints the transition (background tabs, old engines). */
export function viewTransition(update, { timeout = 650, evenReduced = false } = {}) {
  let done = false;
  const run = () => { if (done) return; done = true; update(); };
  if (!document.startViewTransition || (reduceMotion() && !evenReduced)) { run(); return Promise.resolve(); }
  let vt;
  const root = document.documentElement;
  root.classList.add('vt-run');
  try { vt = document.startViewTransition(run); } catch { root.classList.remove('vt-run'); run(); return Promise.resolve(); }
  vt.finished.catch(() => {}).then(() => root.classList.remove('vt-run'));
  // a skipped or aborted transition (hidden tab, rapid clicks) rejects these; the change itself still happens
  vt.ready?.catch(() => {});
  vt.updateCallbackDone?.catch(() => {});
  const guard = setTimeout(() => { if (!done) { try { vt.skipTransition(); } catch { /* ignore */ } run(); } }, timeout);
  return Promise.race([vt.finished.catch(() => {}), wait(timeout + 900)]).finally(() => { clearTimeout(guard); run(); });
}
