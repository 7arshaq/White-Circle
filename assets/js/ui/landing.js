/* UI V2's first screen. One perfume at a time: its name written large and faint across the page, its cut-out bottle
   standing over the name at a lean, the price and "Get now" under it, its line in the bottom corner. Moving on, the
   name dissolves letter by letter into the next, the bottle swings away while the next one swings in from the other
   side and settles, and the words change the same way. It moves on by itself and rests while the pointer is on the
   bottle or the button, while focus is inside, while the tab is hidden, or while the screen is out of view. */
import { $, $$, reduceMotion } from '../core/dom.js';

export function initLanding(root) {
  const land = $('[data-land]', root);
  if (!land) return null;
  const names = $$('.land__name', land);
  const bottles = $$('.land__bottle', land);
  const prices = $$('.land__pr', land);
  const items = $$('.land__item', land);
  const go = $('[data-land-go]', land);
  const n = items.length;
  const still = reduceMotion();
  const byWord = /^(ar|ur|hi)/.test(document.documentElement.lang);
  const offs = [];
  const later = (fn, ms) => { const id = setTimeout(fn, ms); offs.push(() => clearTimeout(id)); };
  const r = (i) => { const v = Math.sin((i + 1) * 12.9898) * 43758.5453; return (v - Math.floor(v)).toFixed(3); };

  // each name and line is set as letters (words where letters join), each with its own small delay
  const split = (el) => {
    const txt = el.textContent.replace(/\s+/g, ' ').trim();
    if (!txt) return;
    el.textContent = '';
    let c = 0;
    txt.split(' ').forEach((w, wi) => {
      if (wi) el.append(' ');
      const wd = document.createElement('span');
      wd.className = 'sx-w';
      wd.style.setProperty('--w', wi);
      (byWord ? [w] : [...w]).forEach((ch) => {
        const l = document.createElement('span');
        l.className = 'sx-l';
        l.textContent = ch;
        l.style.setProperty('--r', r(c++ * 3 + wi));
        wd.append(l);
      });
      el.append(wd);
    });
  };
  // only the perfume shown and its neighbours are set as letters; the others wait their turn
  const done = new Set();
  const letters = (k) => {
    if (done.has(k)) return;
    done.add(k);
    if (names[k]) { split(names[k]); names[k].classList.add('is-set'); }
    if (prices[k]) split(prices[k]);
    if (items[k]) $$('.land__meta, .land__desc', items[k]).forEach((el) => { el.setAttribute('aria-label', el.textContent.trim()); split(el); $$('.sx-w', el).forEach((w) => w.setAttribute('aria-hidden', 'true')); });
  };

  // the bottle follows the pointer flat, like a sticker, its light follows too, and the leaves drift the other way (mouse only)
  let raf = 0, mx = 0, my = 0, tx = 0, ty = 0;
  const arts = [...land.querySelectorAll('.land__art')];
  const lean = () => {
    mx += (tx - mx) * .08; my += (ty - my) * .08;
    const b = land.querySelector('.land__bottle.is-active');
    const tilt = b && b.querySelector('.land__tilt');
    if (tilt) tilt.style.transform = `translate3d(${(mx * 22).toFixed(2)}px, ${(my * 16).toFixed(2)}px, 0)`;
    const gloss = b && b.querySelector('.land__gloss');
    if (gloss) { gloss.style.setProperty('--gx', `${(50 + mx * 42).toFixed(1)}%`); gloss.style.setProperty('--gy', `${(34 + my * 26).toFixed(1)}%`); }
    arts.forEach((a, i) => { const d = i ? 16 : 10; a.style.translate = `${(-mx * d).toFixed(2)}px ${(-my * d * .6).toFixed(2)}px`; });
    raf = Math.abs(tx - mx) + Math.abs(ty - my) > .002 ? requestAnimationFrame(lean) : 0;
  };
  const point = (e) => {
    if (e.pointerType !== 'mouse' || still) return;
    const r = land.getBoundingClientRect();
    tx = Math.max(-1, Math.min(1, (e.clientX - r.left) / r.width * 2 - 1));
    ty = Math.max(-1, Math.min(1, (e.clientY - r.top) / r.height * 2 - 1));
    if (!raf) raf = requestAnimationFrame(lean);
  };
  const placeEmblem = () => {};
  let index = 0, timer = 0, inView = true;
  const holds = new Set();
  const iv = Math.max(4, +land.dataset.interval || 7) * 1000;

  const mark = (list, now, was) => list.forEach((el, k) => {
    el.classList.toggle('is-active', k === now);
    el.classList.toggle('is-leaving', k === was && was !== now);
  });

  // the perfumes either side are drawn ahead, unseen (see .is-near), so a change never waits for a bottle
  const near = () => bottles.forEach((b, k) => {
    const by = k === (index + 1) % n || k === (index - 1 + n) % n;
    if (by || k === index) letters(k);
    b.classList.toggle('is-near', n > 1 && k !== index && by);
  });

  const show = (i, dir = 1) => {
    if (n < 2) return;
    const was = index;
    index = (i + n) % n;
    if (index === was) return;
    if (!done.has(index)) { letters(index); void land.offsetWidth; }   // a quick second press
    land.style.setProperty('--dir', String(dir));
    [names, bottles, prices, items].forEach((list) => mark(list, index, was));
    later(near, still ? 20 : 1350);
    items.forEach((el, k) => { el.toggleAttribute('inert', k !== index); el.setAttribute('aria-hidden', k === index ? 'false' : 'true'); });
    prices.forEach((el, k) => el.setAttribute('aria-hidden', k === index ? 'false' : 'true'));
    const it = items[index];
    if (go && it) { go.href = it.dataset.href; go.dataset.vtFor = it.dataset.id; }
    later(() => [names, bottles, prices, items].forEach((list) => list[was]?.classList.remove('is-leaving')), still ? 10 : 1300);
    schedule();
  };
  const next = () => show(index + 1, 1);
  const prev = () => show(index - 1, -1);

  const schedule = () => {
    clearTimeout(timer);
    if (n < 2 || holds.size || !inView || document.hidden) return;
    timer = setTimeout(next, iv);
  };
  const hold = (why, on) => { on ? holds.add(why) : holds.delete(why); schedule(); };

  const on = (el, ev, fn, opt) => { if (!el) return; el.addEventListener(ev, fn, opt); offs.push(() => el.removeEventListener(ev, fn, opt)); };
  on($('[data-land-next]', land), 'click', next);
  on($('[data-land-prev]', land), 'click', prev);
  on(land, 'pointerover', (e) => hold('hover', !!(e.target instanceof Element && e.target.closest('[data-land-hold]'))));
  on(land, 'pointerleave', () => hold('hover', false));
  on(land, 'focusin', () => hold('focus', true));
  on(land, 'focusout', (e) => { if (!land.contains(e.relatedTarget)) hold('focus', false); });
  on(document, 'visibilitychange', schedule);
  on(document, 'keydown', (e) => {
    if (!land.classList.contains('is-here') || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.target instanceof Element && e.target.closest('input, textarea, select')) return;
    const rtl = document.documentElement.dir === 'rtl';
    if (e.key === 'ArrowRight') { e.preventDefault(); rtl ? prev() : next(); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); rtl ? next() : prev(); }
  });
  // a sideways swipe on a phone
  let sx = 0, sy = 0;
  on(land, 'touchstart', (e) => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
  on(land, 'touchend', (e) => {
    const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.4) (dx < 0) === (document.documentElement.dir !== 'rtl') ? next() : prev();
  }, { passive: true });

  near();
  const io = new IntersectionObserver(([en]) => { inView = en.isIntersecting; schedule(); }, { threshold: 0.4 });
  io.observe(land);
  offs.push(() => io.disconnect());
  on(land, 'pointermove', point, { passive: true });
  on(land, 'pointerleave', () => { tx = 0; ty = 0; if (!raf) raf = requestAnimationFrame(lean); });
  offs.push(() => cancelAnimationFrame(raf));
  requestAnimationFrame(() => land.classList.add('is-ready'));
  // every bottle is fetched and decoded while the first one is on show, so a change never waits on a picture
  const warm = () => bottles.forEach((b, k) => { const im = b.querySelector('img'); if (!im || !k) return; im.loading = 'eager'; if (im.decode) im.decode().catch(() => {}); });
  if (document.readyState === 'complete') later(warm, 600); else on(window, 'load', () => later(warm, 600));
  schedule();
  return () => { clearTimeout(timer); offs.forEach((f) => f()); };
}
