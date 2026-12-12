/* The folio's own motion. Titles arrive letter by letter out of a soft blur as they come into view (word by word in
   Arabic, Urdu and Hindi, whose letters join). In the brand index a framed print of each house follows the pointer,
   leaning with its movement. Screen readers get the plain title; the letters themselves are hidden from them. */
import { $, $$, finePointer, reduceMotion, isRtl } from '../core/dom.js';

const TITLES = '.sec__title, .since__title, .ad--gallery .ad__title, .ad--spotlight:not(.ad--slide) .ad__title, .shop__title, .listpage__title, .chapter__title, .visit__title, .about__h, .about__giant, .story__title, .story__h, .prose-page__title, .co__title, .msgpage__t, .pdp__name, .order__title, .sigc__w';

function split(el, byWord) {
  if (el.classList.contains('split')) return;
  // split inside a lone link (a title that is also a link keeps working), otherwise inside the title itself
  const host = el.children.length === 1 && el.firstElementChild.tagName === 'A' ? el.firstElementChild : el;
  if (host.children.length) return;
  const text = host.textContent.replace(/\s+/g, ' ').trim();
  if (!text) return;
  const words = text.split(' ');
  const total = text.replace(/ /g, '').length;
  const step = Math.min(1, 34 / Math.max(1, total)); // long titles arrive just as quickly as short ones
  let c = 0;
  const vis = document.createElement('span');
  vis.setAttribute('aria-hidden', 'true');
  words.forEach((w, wi) => {
    if (wi) vis.append(' ');
    if (byWord) {
      const s = document.createElement('span');
      s.className = 'ch'; s.style.setProperty('--c', (c++ * step * 3).toFixed(2)); s.textContent = w;
      vis.append(s);
      return;
    }
    const wd = document.createElement('span');
    wd.className = 'wd';
    for (const ch of w) {
      const s = document.createElement('span');
      s.className = 'ch'; s.style.setProperty('--c', (c++ * step).toFixed(2)); s.textContent = ch;
      wd.append(s);
    }
    vis.append(wd);
  });
  const sr = document.createElement('span');
  sr.className = 'sr'; sr.textContent = text;
  host.textContent = '';
  host.append(sr, vis);
  el.classList.add('split', 'is-ready');
}

function brandIndex(root) {
  const list = $('[data-bindex]', root);
  if (!list || !finePointer()) return null;
  const peek = $('.bindex__peek', list.parentElement);
  const img = peek && ($('[data-bpk-bottle]', peek) || $('img', peek));
  const noteImgs = peek ? [...peek.querySelectorAll('.bpk__n')] : [];
  if (!peek || !img) return null;
  const still = reduceMotion();
  let x = -500, y = -500, tx = -500, ty = -500, lean = 0, raf = 0, shown = false, src = '';
  const loop = () => {
    const k = still ? 1 : .16;
    const dx = tx - x;
    x += dx * k; y += (ty - y) * k;
    lean += ((still ? 0 : Math.max(-7, Math.min(7, dx * .06))) - lean) * .2;
    peek.style.setProperty('--px', `${x.toFixed(1)}px`);
    peek.style.setProperty('--py', `${y.toFixed(1)}px`);
    peek.style.setProperty('--pr', `${lean.toFixed(2)}deg`);
    raf = Math.abs(tx - x) + Math.abs(ty - y) + Math.abs(lean) > .3 ? requestAnimationFrame(loop) : 0;
  };
  const onMove = (e) => {
    if (e.pointerType !== 'mouse') return;
    const w = peek.offsetWidth, h = peek.offsetHeight;
    tx = isRtl() ? e.clientX - w - 28 : e.clientX + 28;
    ty = e.clientY - h * .55;
    if (!shown) { x = tx; y = ty; }
    if (!raf) raf = requestAnimationFrame(loop);
  };
  const onOver = (e) => {
    const row = e.target instanceof Element ? e.target.closest('.bindex__row') : null;
    const next = row?.dataset.img || '';
    if (!next) { peek.classList.remove('is-on'); shown = false; return; }
    if (next !== src) {
      src = next;
      img.style.opacity = '0';
      noteImgs.forEach((n) => { n.style.opacity = '0'; });
      const notes = (row.dataset.notes || '').split('|').filter(Boolean);
      const pre = new Image();
      pre.onload = () => {
        if (src !== next) return;
        img.src = next; img.style.opacity = '1';
        noteImgs.forEach((n, i) => { if (notes[i]) { n.src = notes[i]; n.style.opacity = '1'; } });
      };
      pre.src = next;
    }
    peek.classList.add('is-on'); shown = true;
  };
  const onLeave = () => { peek.classList.remove('is-on'); shown = false; };
  list.addEventListener('pointermove', onMove, { passive: true });
  list.addEventListener('pointerover', onOver, { passive: true });
  list.addEventListener('pointerleave', onLeave);
  return () => { cancelAnimationFrame(raf); list.removeEventListener('pointermove', onMove); list.removeEventListener('pointerover', onOver); list.removeEventListener('pointerleave', onLeave); };
}

export function initEditorial(root) {
  const offs = [];
  const byWord = ['ar', 'ur', 'hi'].includes(document.documentElement.lang);
  const titles = $$(TITLES, root);
  titles.forEach((el) => split(el, byWord));
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((ens) => ens.forEach((en) => {
      if (!en.isIntersecting) return;
      io.unobserve(en.target);
      requestAnimationFrame(() => en.target.classList.add('is-in'));
    }), { threshold: .15, rootMargin: '0px 0px -6% 0px' });
    titles.forEach((el) => io.observe(el));
    offs.push(() => io.disconnect());
  } else {
    titles.forEach((el) => el.classList.add('is-in'));
  }
  const bi = brandIndex(root);
  if (bi) offs.push(bi);
  return () => offs.forEach((f) => f());
}
