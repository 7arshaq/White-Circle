/* The glass frame: the floating header's lift once the page moves, the language menu, and the light
   that plays on every arched niche (a glint that follows the pointer, a sweep when a niche first appears). */
import { $, $$, reduceMotion, finePointer, surfaceAt, isRtl } from '../core/dom.js';

export function initGlass() {
  const root = document.documentElement;
  // the warp in the liquid glass needs an engine that filters what a backdrop shows (Chromium); others keep a clean frost
  if (navigator.userAgentData?.brands?.some((b) => /Chromium/i.test(b.brand))) root.classList.add('lg');
  const hdr = $('.hdr');
  const glass = $('.hdr__glass');
  const wa = $('[data-wafloat]');
  // the header reads the page beneath it at three points and turns smoky with white type over dark parts
  const tone = () => {
    if (!hdr || !glass) return;
    const r = glass.getBoundingClientRect();
    const y = r.top + r.height / 2;
    const dark = [.2, .5, .8].filter((f) => surfaceAt(r.left + r.width * f, y, [hdr]) === 'dark').length >= 2;
    hdr.classList.toggle('is-dark', dark);
    // the WhatsApp float reads its own corner of the page the same way
    if (wa && !wa.matches(':hover')) {
      const w = wa.getBoundingClientRect();
      wa.classList.toggle('on-dark', surfaceAt(w.left + w.width / 2, w.top + w.height / 2, [wa]) === 'dark');
    }
  };
  let ticking = false, last = 0, settle = 0;
  const onScroll = () => {
    clearTimeout(settle);
    settle = setTimeout(tone, 140);
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      ticking = false;
      root.classList.toggle('is-scrolled', window.scrollY > 8);
      const now = performance.now();
      if (now - last > 120) { last = now; tone(); }
    });
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll, { passive: true });
  window.addEventListener('wc:surface', onScroll);
  onScroll();
  // the full nav shows only while it clears the centred wordmark; otherwise the bar folds to its menu button
  const list = $('.nav__list');
  const logo = $('.logo');
  // the links sit centred between the logo and the icons; if they would crowd either, the bar folds them into the menu
  const actions = $('.hdr__actions');
  const fit = () => {
    if (!hdr || !list || !logo || !actions) return;
    hdr.classList.remove('is-compact');
    if (!window.matchMedia('(min-width: 1180px)').matches) return;
    const cs = getComputedStyle(glass);
    const inner = glass.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const side = Math.max(logo.getBoundingClientRect().width, actions.getBoundingClientRect().width);
    hdr.classList.toggle('is-compact', list.scrollWidth + 2 * side + 64 > inner);
  };
  let fitT = 0;
  window.addEventListener('resize', () => { clearTimeout(fitT); fitT = setTimeout(fit, 120); }, { passive: true });
  document.fonts?.ready.then(fit);
  fit();
  initLangMenu();
  initNicheLight();
}

function initLangMenu() {
  const menu = $('[data-langmenu]');
  if (!menu) return;
  const btn = $('.langmenu__btn', menu);
  const set = (open) => {
    menu.classList.toggle('is-open', open);
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
  };
  btn.addEventListener('click', (e) => { e.stopPropagation(); set(!menu.classList.contains('is-open')); });
  document.addEventListener('click', (e) => { if (!menu.contains(e.target)) set(false); });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !menu.classList.contains('is-open')) return;
    const inside = menu.contains(document.activeElement);
    set(false);
    if (inside) btn.focus();
  });
  menu.addEventListener('keydown', (e) => {
    const opts = $$('.langmenu__opt', menu);
    const i = opts.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); (opts[i + 1] || opts[0]).focus(); }
    if (e.key === 'ArrowUp') { e.preventDefault(); (opts[i - 1] || opts[opts.length - 1]).focus(); }
  });
  menu.addEventListener('focusout', (e) => { if (!menu.contains(e.relatedTarget)) set(false); });
}

function initNicheLight() {
  // the glint follows the pointer across the glass
  if (finePointer()) {
    let raf = 0, last = null;
    document.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse' || !(e.target instanceof Element)) return;
      const n = e.target.closest('.card')?.querySelector('.niche') || e.target.closest('.niche');
      if (!n) return;
      last = { n, x: e.clientX, y: e.clientY };
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const r = last.n.getBoundingClientRect();
        last.n.style.setProperty('--mx', `${(((last.x - r.left) / r.width) * 100).toFixed(1)}%`);
        last.n.style.setProperty('--my', `${(((last.y - r.top) / r.height) * 100).toFixed(1)}%`);
      });
    }, { passive: true });
  }
}

/* A band of light crosses each niche once as it first comes into view, a few at a time. */
export function initReveals(root) {
  if (!('IntersectionObserver' in window)) { root.ownerDocument.documentElement.classList.add('no-io'); return null; }
  const still = reduceMotion();
  let queue = 0;
  const io = new IntersectionObserver((ens) => ens.forEach((en) => {
    if (!en.isIntersecting) return;
    const el = en.target;
    io.unobserve(el);
    if (el.matches('[data-since]')) { el.classList.add('is-in'); return; }
    if (still) return;
    const delay = (queue++ % 6) * 110;
    setTimeout(() => { el.classList.add('is-lit'); setTimeout(() => el.classList.remove('is-lit'), 1800); }, delay + 200);
  }), { threshold: .45 });
  $$('.card .niche, .ad__niches .niche, [data-since]', root).forEach((n) => io.observe(n));
  return () => io.disconnect();
}
