/* Hovering a perfume (mouse only) opens a small sheet of frosted glass beside it: the perfume's notes as tiny
   pictures (when it has them), its name, the line about it, its families, the price and the quick actions. The sheet
   never covers the perfume it belongs to: it tries the four sides of the card and takes the one that hides the least
   of the other perfumes on screen (and fits), and opens with a wipe from the card's side. A click anywhere on the
   sheet that is not one of its buttons opens the perfume, with the same photo glide as clicking the card. */
import { $, esc, t, money, cfg, finePointer, reduceMotion } from '../core/dom.js';
import { loadCatalog, product } from '../core/catalog.js';
import { waLink, waCart, waRestock } from '../core/wa.js';

const W = 300, GAP = 16, EDGE = 12;

export function initPeek() {
  const peek = $('[data-peek]');
  if (!peek || !finePointer()) return;
  let openFor = null;    // the card element the sheet belongs to
  let tOpen = 0, tClose = 0;
  loadCatalog().catch(() => {});

  const tell = (on, card) => window.dispatchEvent(new CustomEvent('wc:peek', { detail: { open: on, card } }));

  const close = () => {
    clearTimeout(tOpen);
    if (!openFor) return;
    const was = openFor;
    openFor = null;
    was.classList.remove('is-peeked');
    tell(false, was);
    peek.classList.remove('is-open');
    setTimeout(() => { if (!openFor) peek.hidden = true; }, 460);
  };

  const fill = (p) => {
    const wa = cfg().whatsapp;
    const one = p.v && p.v.length === 1 ? p.v[0] : null;
    const add = !p.st ? `<span class="peek__sold">${esc(t('badge.soldout'))}</span>`
      : one ? `<button class="btn btn--dark" type="button" data-add="${esc(p.id)}" data-vid="${esc(one.id)}">${esc(t('js.add'))}</button>`
        : `<a class="btn btn--dark" href="${esc(p.u)}" data-vt-for="${esc(p.id)}">${esc(t('peek.choose'))}</a>`;
    const meta = [p.b, p.k, p.gl].filter(Boolean).join(' · ');
    const v0 = (p.v || []).find((v) => v.st) || (p.v || [])[0];
    const waHref = !wa ? '' : v0 && v0.st ? waLink(waCart([{ brand: p.b, name: p.n, size: v0.l, qty: 1, unit: v0.p }])) : waLink(waRestock(p.b, p.n, v0?.l || ''));
    const notes = (p.nt || []).filter((n) => n.i);
    const other = p.dl && p.dl !== document.documentElement.lang ? ` lang="${esc(p.dl)}" dir="${['ar', 'ur'].includes(p.dl) ? 'rtl' : 'ltr'}"` : '';
    let s = 0;
    peek.innerHTML = `<span class="peek__shade"></span><span class="peek__glass"></span><span class="peek__edge"></span>
      <a class="peek__hit" href="${esc(p.u)}" data-vt-for="${esc(p.id)}" tabindex="-1" aria-label="${esc(t('peek.view'))}: ${esc(p.n)}"></a>
      <div class="peek__in">
      ${notes.length ? `<ul class="peek__notes" style="--s:${s++}">${notes.map((n, i) => `<li style="--i:${i}" title="${esc(n.n)}"><img src="${esc(n.i)}" alt="" loading="lazy"></li>`).join('')}</ul>` : ''}
      <div class="peek__head" style="--s:${s++}">${meta ? `<p class="peek__meta">${esc(meta)}</p>` : ''}<p class="peek__name">${esc(p.n)}</p></div>
      ${p.d ? `<p class="peek__desc" style="--s:${s++}"${other}>${esc(p.d)}</p>` : ''}
      ${p.f && p.f.length ? `<p class="peek__fams" style="--s:${s++}">${p.f.map((f) => `<span>${esc(f)}</span>`).join('')}</p>` : ''}
      <div class="peek__row" style="--s:${s++}">
        <span class="peek__price num">${p.from ? `<small>${esc(t('js.from'))}</small> ` : ''}${esc(money(p.p))}</span>
        ${add}
        ${waHref ? `<a class="iconbtn iconbtn--line" href="${esc(waHref)}" target="_blank" rel="noopener" aria-label="${esc(t('product.wa'))}"><svg class="i" aria-hidden="true"><use href="#i-whatsapp"></use></svg></a>` : ''}
        <a class="iconbtn iconbtn--line" href="${esc(p.u)}" data-vt-for="${esc(p.id)}" aria-label="${esc(t('peek.view'))}"><svg class="i dir" aria-hidden="true"><use href="#i-arrow"></use></svg></a>
      </div>
    </div>`;
  };

  // what the sheet should keep clear of: the header (and a sticky shop bar) at the top
  const safeTop = () => {
    let top = 0;
    const g = document.querySelector('.hdr__glass') || document.querySelector('.hdr');
    if (g) top = Math.max(0, g.getBoundingClientRect().bottom);
    const bar = document.querySelector('[data-shopbar]');
    if (bar) { const r = bar.getBoundingClientRect(); if (r.top <= top + 4 && r.bottom > top) top = r.bottom; }
    return top;
  };
  const visualOf = (card) => card.querySelector('.card__visual') || card;
  const inView = (card) => {
    const r = visualOf(card).getBoundingClientRect();
    const seen = Math.min(r.bottom, window.innerHeight) - Math.max(r.top, safeTop());
    return r.height > 0 && seen / r.height > .7;
  };

  // try the four sides; keep those that fit on screen; take the one covering the least of the other perfumes
  const place = (card) => {
    const r = visualOf(card).getBoundingClientRect();
    const vw = document.documentElement.clientWidth, vh = window.innerHeight, top = safeTop() + 8;
    const h = peek.offsetHeight;
    const clampY = (y) => Math.max(top, Math.min(y, vh - EDGE - h));
    const clampX = (x) => Math.max(EDGE, Math.min(x, vw - EDGE - W));
    const midY = clampY(r.top + (r.height - h) / 2), midX = clampX(r.left + (r.width - W) / 2);
    const rtl = document.documentElement.dir === 'rtl';
    const sides = [
      ['right', r.right + GAP, midY], ['left', r.left - GAP - W, midY],
      ['below', midX, r.bottom + GAP], ['above', midX, r.top - GAP - h],
    ];
    if (rtl) [sides[0], sides[1]] = [sides[1], sides[0]];
    const others = [...document.querySelectorAll('.card__visual')].filter((v) => v !== visualOf(card)).map((v) => v.getBoundingClientRect())
      .filter((o) => o.bottom > 0 && o.top < vh && o.right > 0 && o.left < vw);
    const cover = (x, y) => others.reduce((sum, o) => sum + Math.max(0, Math.min(x + W, o.right) - Math.max(x, o.left)) * Math.max(0, Math.min(y + h, o.bottom) - Math.max(y, o.top)), 0);
    let best = null;
    sides.forEach(([side, x, y], i) => {
      const fits = x >= EDGE && x + W <= vw - EDGE && y >= top - 1 && y + h <= vh - EDGE + 1;
      if (!fits) return;
      const score = cover(x, y) + i * 400;   // a small preference for the side order when the cover is equal
      if (!best || score < best.score) best = { side, x, y, score };
    });
    // nothing fits beside it (a very small window): lay it over the card's lower part, the bottle's top stays seen
    if (!best) best = { side: 'above', x: midX, y: Math.max(top, Math.min(r.bottom - h, vh - EDGE - h)) };
    peek.dataset.side = best.side;
    peek.style.left = `${Math.round(best.x)}px`;
    peek.style.top = `${Math.round(best.y)}px`;
  };

  const open = (card) => {
    if (!inView(card)) return;
    const p = product(card.dataset.id);
    if (!p) return;
    if (card.querySelector('.card__sizes.is-open')) return;
    if (openFor && openFor !== card) openFor.classList.remove('is-peeked');
    openFor = card;
    fill(p);
    peek.classList.remove('is-open');
    peek.hidden = false;
    peek.style.width = `${W}px`;
    peek.style.height = '';
    place(card);
    card.classList.add('is-peeked');
    tell(true, card);
    void peek.offsetWidth;
    peek.classList.add('is-open');
  };

  let mx = -1, my = -1, tIdle = 0;
  document.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') { mx = e.clientX; my = e.clientY; } }, { passive: true });
  const settle = () => {
    if (mx < 0 || openFor) return;
    const el = document.elementFromPoint(mx, my);
    const card = el && el.closest('.card');
    if (card && card.querySelector('[data-peek-for]') && !el.closest('[data-peek]')) open(card);
  };

  document.addEventListener('pointerover', (e) => {
    if (e.pointerType !== 'mouse' || !(e.target instanceof Element)) return;
    const inPeek = e.target.closest('[data-peek]');
    if (inPeek) { clearTimeout(tClose); clearTimeout(tOpen); return; }
    const card = e.target.closest('.card');
    if (card && card.querySelector('[data-peek-for]')) {
      clearTimeout(tClose);
      if (openFor === card) return;
      clearTimeout(tOpen);
      tOpen = setTimeout(() => open(card), openFor ? 160 : (reduceMotion() ? 0 : 380));
      return;
    }
    clearTimeout(tOpen);
    // a short grace, so the pointer can cross the gap between the card and its sheet
    if (openFor) { clearTimeout(tClose); tClose = setTimeout(close, 260); }
  }, { passive: true });
  document.addEventListener('pointerout', (e) => {
    if (e.pointerType !== 'mouse') return;
    if (!e.relatedTarget) { clearTimeout(tOpen); tClose = setTimeout(close, 200); }
  }, { passive: true });
  window.addEventListener('scroll', () => {
    if (openFor) close();
    clearTimeout(tOpen); clearTimeout(tIdle);
    tIdle = setTimeout(settle, reduceMotion() ? 120 : 420);
  }, { passive: true });
  window.addEventListener('resize', close, { passive: true });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
  // after a click on the sheet the page moves on; a click on a quick action closes it
  document.addEventListener('click', (e) => {
    if (!(e.target instanceof Element)) return;
    if (e.target.closest('[data-quick], [data-sizes]')) close();
    if (e.target.closest('[data-peek] a[href]')) setTimeout(close, 60);
  });
  window.addEventListener('wc:navigate', () => { clearTimeout(tIdle); mx = -1; close(); });
}
