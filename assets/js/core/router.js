/* In-place navigation: pages swap inside the persistent header and footer with a soft
   transition instead of a hard reload, and the browser's back/forward keep working. */
import { $, $$, cfg, reduceMotion, wait, viewTransition } from './dom.js';
import { ready } from './warm.js';

const cache = new Map();          // url -> { at, html }
let controller = null;
let onSwap = () => {};
let beforeSwap = () => {};
let busy = false;

export function initRouter({ before, after }) {
  beforeSwap = before || beforeSwap;
  onSwap = after || onSwap;
  if (!window.fetch || !window.DOMParser || !history.pushState) return;
  history.scrollRestoration = 'manual';
  history.replaceState({ ...(history.state || {}), wc: true, y: window.scrollY }, '');

  document.addEventListener('click', onClick);
  document.addEventListener('submit', onSubmit);
  window.addEventListener('popstate', (e) => {
    if (!e.state?.wc) return;
    go(location.href, { pop: true, y: e.state.y || 0 });
  });
  // prefetch on intent
  const prefetch = (e) => {
    const a = e.target instanceof Element ? e.target.closest('a') : null;
    if (a && eligible(a)) load(a.href).catch(() => {});
  };
  document.addEventListener('pointerenter', prefetch, { capture: true, passive: true });
  document.addEventListener('touchstart', prefetch, { capture: true, passive: true });
  let t = 0;
  window.addEventListener('scroll', () => {
    clearTimeout(t);
    t = setTimeout(() => history.replaceState({ ...(history.state || {}), wc: true, y: window.scrollY }, ''), 120);
  }, { passive: true });
}

function eligible(a) {
  if (!a.href || a.target === '_blank' || a.hasAttribute('download') || a.dataset.noNav !== undefined) return false;
  const u = new URL(a.href, location.href);
  if (u.origin !== location.origin) return false;
  const base = cfg().base || '';
  const path = u.pathname.slice(base.length);
  if (/^\/(admin|api)(\/|$)/.test(path) || /\.[a-z0-9]{2,5}$/i.test(path)) return false;
  // language switch reloads fully (direction, fonts and header text change)
  const langOf = (p) => (p.match(/^\/(ar|hi|ur|fr|ru)(\/|$)/) || [])[1] || 'en';
  if (langOf(location.pathname.slice(base.length)) !== langOf(path)) return false;
  if (u.pathname === location.pathname && u.search === location.search && u.hash) return false;
  return true;
}

function onClick(e) {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const a = e.target instanceof Element ? e.target.closest('a') : null;
  if (!a || !eligible(a)) return;
  e.preventDefault();
  lastClick = e.target;
  go(a.href);
}

function onSubmit(e) {
  const form = e.target;
  if (!(form instanceof HTMLFormElement) || e.defaultPrevented) return;
  if ((form.method || 'get').toLowerCase() !== 'get' || form.dataset.noNav !== undefined) return;
  const action = new URL(form.getAttribute('action') || location.href, location.href);
  if (action.origin !== location.origin) return;
  e.preventDefault();
  const params = new URLSearchParams(new FormData(form));
  for (const [k, v] of [...params]) if (v === '') params.delete(k);
  action.search = params.toString();
  go(action.href);
}

async function load(url) {
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < 20000) return hit.html;
  const p = fetch(url, { headers: { 'X-WC-Nav': '1' }, credentials: 'same-origin' }).then(async (r) => {
    const html = await r.text();
    if (!r.ok && r.status !== 404) throw new Error(String(r.status));
    return html;
  });
  cache.set(url, { at: Date.now(), html: p });
  p.catch(() => cache.delete(url));
  return p;
}

/* The photo the visitor chose travels into the next page: a card or the showcase's front card glides into the
   product page's arch (and back again on the way back), while everything around it fades away and in. */
const seen = (el) => { const r = el.getBoundingClientRect(); return r.width > 24 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth; };
function heroSource(from, pop) {
  if (pop) { const st = document.querySelector('main .pdp__stage[data-vt-photo]'); return st && seen(st) ? st : null; }
  if (!(from instanceof Element)) return null;
  const sc = from.closest('[data-showcase]');
  let el = null;
  if (sc && from.closest('[data-vt-for], [data-vt-src]')) el = sc.querySelector('.sc-card.is-front [data-vt-photo]');
  else if (from.closest('[data-vt-for]')) { const id = from.closest('[data-vt-for]').dataset.vtFor; el = [...document.querySelectorAll('main [data-vt-photo]')].find((e) => e.dataset.vtPhoto === id && seen(e)); }
  else el = from.closest('.card, [data-vt-src]')?.querySelector('[data-vt-photo]') || from.closest('[data-vt-photo]');
  return el && seen(el) ? el : null;
}
let lastClick = null;

export async function go(url, { pop = false, y = 0, replace = false } = {}) {
  const progress = $('[data-nav-progress]');
  let timer = setTimeout(() => { progress?.classList.remove('is-done'); progress?.classList.add('is-on'); }, 140);
  if (controller) controller.abort();
  controller = new AbortController();
  const turn = controller;
  let html;
  try {
    html = await load(url);
  } catch {
    location.href = url;
    return;
  } finally {
    clearTimeout(timer);
  }
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const next = doc.querySelector('main');
  if (!next) { location.href = url; return; }
  // the page arrives with its first pictures already decoded, so nothing pops in while it moves
  const fresh = document.importNode(next, true);
  await ready(fresh);
  if (turn !== controller) return;   // another page was asked for meanwhile
  let meta = {};
  try { meta = JSON.parse(doc.getElementById('nav-meta')?.content?.textContent || '{}'); } catch { /* keep defaults */ }

  if (!pop) {
    history.replaceState({ ...(history.state || {}), wc: true, y: window.scrollY }, '');
    const target = new URL(url, location.href);
    history[replace ? 'replaceState' : 'pushState']({ wc: true, y: 0 }, '', target.href);
  }

  // the travelling photo (never with reduced motion: then the page simply cross-fades)
  const hero = !reduceMotion() && document.startViewTransition ? heroSource(lastClick, pop) : null;
  const heroId = hero?.dataset.vtPhoto || '';
  lastClick = null;
  const root = document.documentElement;
  if (hero) { hero.style.viewTransitionName = 'wc-hero'; root.classList.add('vt-hero'); }

  const swap = () => {
    beforeSwap();
    const cur = $('main');
    cur.replaceWith(fresh);
    document.title = doc.title;
    const desc = doc.querySelector('meta[name="description"]')?.content;
    if (desc) $('meta[name="description"]')?.setAttribute('content', desc);
    const can = doc.querySelector('link[rel="canonical"]')?.href;
    if (can) $('link[rel="canonical"]')?.setAttribute('href', can);
    if (Array.isArray(meta.langs)) meta.langs.forEach((l) => { const a = $(`[data-lang-link="${l.code}"]`); if (a) a.setAttribute('href', l.url); });
    const hash = new URL(url, location.href).hash;
    const target = hash ? document.getElementById(decodeURIComponent(hash.slice(1))) : null;
    const to = () => window.scrollTo({ top: pop ? y : (target ? target.getBoundingClientRect().top + window.scrollY - (target.classList.contains('scr') && !root.classList.contains('pager-touch') ? 0 : 64) : 0), behavior: 'instant' });
    // a phone still gliding from the last flick carries on and overrules the jump: holding the page still for a
    // moment ends the glide, and the place is set again on the next frame
    root.style.overflow = 'hidden';
    to();
    requestAnimationFrame(() => { root.style.overflow = ''; to(); });
    onSwap($('main'), { pop });
    if (heroId) {
      const dest = [...document.querySelectorAll('main [data-vt-photo]')].find((e) => e.dataset.vtPhoto === heroId && seen(e));
      if (dest) dest.style.viewTransitionName = 'wc-hero';
      else root.classList.remove('vt-hero');
    }
  };

  busy = true;
  if (document.startViewTransition) {
    // with reduced motion the CSS turns this into a short opacity cross-fade with no movement
    await viewTransition(swap, { evenReduced: true });
  } else if (!reduceMotion()) {
    document.documentElement.classList.add('page-fade-out');
    await wait(200);
    swap();
    document.documentElement.classList.remove('page-fade-out');
    document.documentElement.classList.add('page-fade-in');
    setTimeout(() => document.documentElement.classList.remove('page-fade-in'), 560);
  } else {
    swap();
  }
  busy = false;
  root.classList.remove('vt-hero');
  document.querySelectorAll('[data-vt-photo]').forEach((e) => { if (e.style.viewTransitionName) e.style.viewTransitionName = ''; });
  progress?.classList.remove('is-on');
  progress?.classList.add('is-done');
  const main = $('main');
  main?.focus({ preventScroll: true });
}

export const navigating = () => busy;
