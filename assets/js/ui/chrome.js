/* Small pieces of the page frame: the Shop panel, price doors, values list, current link. */
import { $, $$, on, reduceMotion, finePointer } from '../core/dom.js';

/* "Shop" opens its panel on hover (with intent delay), focus or click. */
export function initMega() {
  $$('[data-mega]').forEach((item) => {
    const link = $('.nav__link', item);
    let t = 0;
    const set = (open) => {
      clearTimeout(t);
      item.classList.toggle('is-open', open);
      link.setAttribute('aria-expanded', open ? 'true' : 'false');
    };
    item.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') { clearTimeout(t); t = setTimeout(() => set(true), 90); } });
    item.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') { clearTimeout(t); t = setTimeout(() => set(false), 160); } });
    item.addEventListener('focusin', () => set(true));
    item.addEventListener('focusout', (e) => { if (!item.contains(e.relatedTarget)) set(false); });
    item.addEventListener('keydown', (e) => { if (e.key === 'Escape') { set(false); link.focus(); } });
    item.addEventListener('click', (e) => {
      // touch laptops: first tap opens the panel, second follows the link
      if (e.target.closest('.nav__link') && !finePointer() && !item.classList.contains('is-open')) { e.preventDefault(); set(true); }
      else if (e.target.closest('.mega a')) set(false);
    });
    document.addEventListener('click', (e) => { if (!item.contains(e.target)) set(false); });
  });
}

/* The price doors fill with black from wherever the pointer enters. */
export function initDoors(root) {
  const offs = [];
  $$('[data-door]', root).forEach((d) => {
    offs.push(on(d, 'pointerenter', (e) => {
      const r = d.getBoundingClientRect();
      d.style.setProperty('--x', `${((e.clientX - r.left) / r.width * 100).toFixed(1)}%`);
      d.style.setProperty('--y', `${((e.clientY - r.top) / r.height * 100).toFixed(1)}%`);
    }));
    offs.push(on(d, 'pointerleave', (e) => {
      const r = d.getBoundingClientRect();
      d.style.setProperty('--x', `${((e.clientX - r.left) / r.width * 100).toFixed(1)}%`);
      d.style.setProperty('--y', `${((e.clientY - r.top) / r.height * 100).toFixed(1)}%`);
    }));
  });
  return () => offs.forEach((f) => f());
}

/* Brand values: one is lit at a time, like the brand book's list. */
export function initValues(root) {
  const lists = $$('[data-values]', root);
  const timers = [];
  lists.forEach((list) => {
    const items = $$('.values__item', list);
    if (items.length < 2 || reduceMotion()) return;
    let i = items.findIndex((x) => x.classList.contains('is-on'));
    let visible = false;
    const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; }, { threshold: .4 });
    io.observe(list);
    const id = setInterval(() => {
      if (!visible || document.hidden) return;
      items[i].classList.remove('is-on');
      i = (i + 1) % items.length;
      items[i].classList.add('is-on');
    }, 2600);
    timers.push(() => { clearInterval(id); io.disconnect(); });
    items.forEach((it, k) => it.addEventListener('pointerenter', () => { items.forEach((x) => x.classList.remove('is-on')); it.classList.add('is-on'); i = k; }));
  });
  return () => timers.forEach((f) => f());
}

/* Highlight the header link for the current page after in-place navigation. */
export function syncNav() {
  const path = location.pathname.replace(/\/+$/, '') || '/';
  $$('.nav__link').forEach((a) => {
    const p = new URL(a.href, location.href).pathname.replace(/\/+$/, '') || '/';
    a.classList.toggle('is-current', p !== '/' && (path === p || path.startsWith(`${p}/`)) && !/\/(ar|hi|ur|fr|ru)$/.test(p));
  });
}
