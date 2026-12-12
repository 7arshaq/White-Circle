/* Screens, not scrolling (UI V2). Every page is a stack of screens, each filling the window. One turn of the wheel,
   one swipe or one key moves a whole screen, gliding on the curtain curve; the page never rests between two screens.
   A screen holding more than fits (a long chapter, the full list of perfumes) is read through first with a weighted,
   easing scroll, and only at its end does the next screen come. Phones and tablets use the browser's own snapping
   (scroll-snap) so their native fling still feels right. Anything that scrolls on its own (the bag, menus, search, the
   map, a horizontal rail) keeps its own scrolling. (Since then: on phones and tablets the page simply scrolls.) With less motion asked for, screens change at once.

   The pager marks the screen in view with .is-here (entrance motion keys off it), numbers each screen's folio
   ("02 / 07"), and sets html.on-first while the first screen is in view (the WhatsApp float waits until it is not). */
import { finePointer, reduceMotion } from './dom.js';

const OWN = '[data-smooth-skip], .drawer, .search, .drop, .maplibregl-map, .filters, dialog, select, textarea, [data-rail-track]';
const pad = (n) => String(n).padStart(2, '0');

let stops = [];
let current = -1;
let refreshHook = () => {};

export function refreshPager() { refreshHook(); }

export function initPager() {
  const root = document.documentElement;
  const fine = finePointer();
  const still = () => reduceMotion();
  root.classList.add('has-pager', fine ? 'pager-fine' : 'pager-touch');

  let anim = 0, animating = false, lockUntil = 0, lastWheel = 0;
  let freeRaf = 0, freePos = 0, freeTarget = 0, freeLast = 0, mine = -1;

  const vh = () => window.innerHeight;
  const topOf = (el) => el.getBoundingClientRect().top + window.scrollY;
  const maxY = () => Math.max(0, root.scrollHeight - vh());
  const locked = () => root.style.overflow === 'hidden' || document.body.style.overflow === 'hidden';

  const seen = fine || !('IntersectionObserver' in window) ? null
    : new IntersectionObserver((ens) => ens.forEach((en) => { if (en.isIntersecting) en.target.classList.add('was-here'); }), { rootMargin: '0px 0px 30% 0px' });

  // a screen is any block of the page's main content (a container marked [data-screens] gives its own children
  // instead), then the footer
  const collect = () => {
    const main = document.querySelector('main');
    const list = [];
    const take = (parent) => {
      for (const el of parent.children) {
        if (el.matches('.sr, script, template, style, link, [data-buybar]') || el.offsetHeight < 80) continue;
        if (getComputedStyle(el).position === 'fixed') continue;
        if (el.hasAttribute('data-screens')) take(el);
        else list.push(el);
      }
    };
    if (main) take(main);
    const ftr = document.querySelector('.ftr');
    if (ftr) list.push(ftr);
    stops.forEach((el) => el.classList.remove('is-here'));
    stops = list;
    stops.forEach((el, i) => {
      el.dataset.screen = String(i);
      el.querySelectorAll('[data-folio-n]').forEach((n) => { n.textContent = `${pad(i + 1)} / ${pad(stops.length)}`; });
    });
    current = -1;
    if (seen) { seen.disconnect(); stops.forEach((el) => seen.observe(el)); }
    sync();
  };

  // the screen whose top edge has been passed last
  const at = (y = window.scrollY) => {
    let k = 0;
    for (let i = 0; i < stops.length; i++) if (topOf(stops[i]) <= y + 3) k = i;
    return k;
  };

  const sync = () => {
    if (!stops.length) return;
    const y = window.scrollY;
    // the screen in view: the one covering the middle of the window
    let k = 0;
    for (let i = 0; i < stops.length; i++) if (topOf(stops[i]) <= y + vh() * 0.5) k = i;
    if (k === current) return;
    if (stops[current]) stops[current].classList.remove('is-here');
    current = k;
    stops[k].classList.add('is-here', 'was-here');
    root.classList.toggle('on-first', k === 0);
    window.dispatchEvent(new CustomEvent('wc:screen', { detail: { index: k, count: stops.length, el: stops[k] } }));
  };

  const ease = (t) => (t < 0.5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2);

  const stopFree = () => { cancelAnimationFrame(freeRaf); freeRaf = 0; freeLast = 0; };

  const glide = (y) => {
    y = Math.max(0, Math.min(maxY(), Math.round(y)));
    stopFree();
    cancelAnimationFrame(anim);
    const from = window.scrollY, dist = y - from;
    if (Math.abs(dist) < 2) return;
    if (still()) { window.scrollTo({ top: y, behavior: 'instant' }); sync(); lockUntil = performance.now() + 300; return; }
    const dur = Math.min(1350, 820 + Math.abs(dist) / vh() * 260);
    const t0 = performance.now();
    animating = true;
    const step = (now) => {
      const t = Math.min(1, (now - t0) / dur);
      mine = Math.round(from + dist * ease(t));
      window.scrollTo({ top: mine, behavior: 'instant' });
      if (t < 1) { anim = requestAnimationFrame(step); return; }
      anim = 0; animating = false; lockUntil = performance.now() + 320; sync();
    };
    anim = requestAnimationFrame(step);
  };

  // reading through a tall screen: the same weighted easing as V1's scrolling
  const free = (target) => {
    if (!freeRaf) { freePos = window.scrollY; }
    freeTarget = target;
    const loop = (now) => {
      const dt = Math.min(64, now - (freeLast || now - 16.7));
      freeLast = now;
      const k = 1 - Math.pow(0.88, dt / 16.7);
      freePos += (freeTarget - freePos) * k;
      if (Math.abs(freeTarget - freePos) < 0.5) freePos = freeTarget;
      mine = Math.round(freePos);
      window.scrollTo({ top: freePos, behavior: 'instant' });
      sync();
      if (freePos === freeTarget) { freeRaf = 0; freeLast = 0; return; }
      freeRaf = requestAnimationFrame(loop);
    };
    if (!freeRaf) freeRaf = requestAnimationFrame(loop);
  };

  // move by one screen in a direction, or read on inside a tall one
  const move = (dir, amount, gesture) => {
    if (!stops.length) return;
    const now = performance.now();
    const y = freeRaf ? freeTarget : window.scrollY;
    const i = at(y);
    const el = stops[i];
    const top = topOf(el), bottom = top + el.offsetHeight, h = vh();
    const tall = el.offsetHeight > h + 8;
    if (dir > 0) {
      if (tall && y + h < bottom - 3) { free(Math.min(bottom - h, y + amount)); return; }
      if (gesture && (now < lockUntil || now - lastWheel < 130)) return;
      if (stops[i + 1]) glide(topOf(stops[i + 1]));
    } else {
      if (y > top + 3) {
        if (tall) { free(Math.max(top, y - amount)); return; }
        glide(top); return;
      }
      if (gesture && (now < lockUntil || now - lastWheel < 130)) return;
      const prev = stops[i - 1];
      if (prev) {
        const ptop = topOf(prev), ph = prev.offsetHeight;
        glide(ph > h + 8 ? ptop + ph - h : ptop);
      }
    }
  };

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

  if (fine) {
    window.addEventListener('wheel', (e) => {
      if (e.ctrlKey || e.defaultPrevented || locked()) return;
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY) || e.shiftKey) return;
      if (e.target instanceof Element && owned(e.target, e.deltaY)) return;
      e.preventDefault();
      let dy = e.deltaY;
      if (e.deltaMode === 1) dy *= 36; else if (e.deltaMode === 2) dy *= vh() * 0.9;
      if (animating) { lastWheel = performance.now(); return; }
      move(dy > 0 ? 1 : -1, Math.abs(dy), true);
      lastWheel = performance.now();
    }, { passive: false });

    window.addEventListener('keydown', (e) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || locked()) return;
      const t = e.target;
      if (t instanceof Element && t.closest('input, textarea, select, [contenteditable], [role="slider"], [data-rail-track], .maplibregl-map')) return;
      const h = vh() * 0.8;
      let dir = 0;
      if (e.key === 'ArrowDown' || e.key === 'PageDown' || (e.key === ' ' && !e.shiftKey)) dir = 1;
      else if (e.key === 'ArrowUp' || e.key === 'PageUp' || (e.key === ' ' && e.shiftKey)) dir = -1;
      else if (e.key === 'Home') { e.preventDefault(); glide(0); return; }
      else if (e.key === 'End') { e.preventDefault(); glide(maxY()); return; }
      if (!dir) return;
      e.preventDefault();
      if (animating) return;
      move(dir, h, false);
    });
  }

  // the page moved by some other hand (scrollbar, a link to an anchor, the router): follow it
  window.addEventListener('scroll', () => {
    if (!animating && !freeRaf) sync();
    else if (Math.abs(window.scrollY - mine) > 4) { cancelAnimationFrame(anim); anim = 0; animating = false; stopFree(); sync(); }
  }, { passive: true });

  let rt = 0;
  window.addEventListener('resize', () => {
    clearTimeout(rt);
    rt = setTimeout(() => {
      const el = stops[current];
      if (el && !animating && fine && el.offsetHeight <= vh() + 8) window.scrollTo({ top: topOf(el), behavior: 'instant' });
      sync();
    }, 160);
  });

  // while a page is swapped, snapping is off: the old screens leave before the new ones are marked, and a phone's
  // mandatory snap would otherwise pull the page down to the only snap point left (the footer)
  let snapT = 0;
  const snapOn = () => { clearTimeout(snapT); requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('snap-off'))); };
  window.addEventListener('wc:navigate', () => { cancelAnimationFrame(anim); anim = 0; animating = false; stopFree(); root.classList.add('snap-off'); clearTimeout(snapT); snapT = setTimeout(snapOn, 5000); });
  // in-page links to a screen (#contact) glide to it instead of jumping; a link to the page already open (the logo
  // on the home page) glides back to its first screen
  document.addEventListener('click', (e) => {
    const a = e.target instanceof Element ? e.target.closest('a[href]') : null;
    if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || a.target === '_blank') return;
    const u = new URL(a.href, location.href);
    if (u.origin !== location.origin || u.pathname !== location.pathname || u.search !== location.search) return;
    if (!u.hash) {
      e.preventDefault();
      if (fine) glide(0); else window.scrollTo({ top: 0, behavior: reduceMotion() ? 'instant' : 'smooth' });
      return;
    }
    const target = document.getElementById(decodeURIComponent(u.hash.slice(1)));
    if (!target) return;
    e.preventDefault();
    history.replaceState(history.state, '', u.hash);
    glide(topOf(target) - (fine ? 0 : 64));
  });

  refreshHook = () => { collect(); snapOn(); };
  collect();
}
