/* Shop: instant filters, the client's sort orders, grid / one-at-a-time view, show more.
   Changes animate (cards glide to their new places) and the address stays shareable. */
import { $, $$, on, t, delegate, reduceMotion, lockScroll, unlockScroll, trapFocus, esc, isRtl, viewTransition } from '../core/dom.js';
import { prefs } from '../core/store.js';
import { syncWish } from '../ui/wish.js';

export function initShop(root) {
  const shop = $('[data-shop]', root);
  if (!shop) return null;
  const state = JSON.parse(shop.dataset.state || '{}');
  const grid = $('[data-grid]', shop);
  const form = $('[data-filter-form]', shop);
  const filters = $('[data-filters]', shop);
  const sortSel = $('[data-sort]', shop);
  const chips = $('[data-chips]', shop);
  const countEl = $('[data-count]', shop);
  const empty = $('[data-empty]', shop);
  const moreWrap = $('[data-more-wrap]', shop);
  const moreBtn = $('[data-more]', shop);
  const applyBtn = $('[data-apply]', shop);
  const filterCount = $('[data-filter-count]', shop);
  const viewTg = $('.viewtg', shop);
  const cards = $$('[data-card]', grid);
  const per = Number(state.perPage || 24);
  let limit = per;
  let sort = state.sort || 'featured';
  let view = prefs.get('shopView', 'grid');
  const offs = [];

  const labels = new Map();
  $$('input[type="checkbox"][data-f]', form).forEach((i) => labels.set(`${i.dataset.f}:${i.value}`, i.closest('label')?.querySelector('.fopt__l, span:last-child')?.textContent?.trim() || i.value));

  const read = () => {
    const fd = new FormData(form);
    const list = (k) => fd.getAll(`${k}[]`).map(String);
    const num = (k) => { const v = String(fd.get(k) ?? '').trim(); return v === '' || isNaN(Number(v)) ? null : Number(v); };
    return {
      category: list('category'), brand: list('brand'), gender: list('gender'), family: list('family'),
      min: num('min'), max: num('max'), instock: fd.get('instock') === '1', sale: fd.get('sale') === '1',
    };
  };

  const matches = (c, f) => {
    const d = c.dataset;
    if (f.category.length && !f.category.includes(d.cat)) return false;
    if (f.brand.length && !f.brand.includes(d.brand)) return false;
    if (f.gender.length && !f.gender.includes(d.gender)) return false;
    if (f.family.length && !d.fam.split(' ').some((x) => f.family.includes(x))) return false;
    const p = Number(d.price);
    if (f.min !== null && p < f.min) return false;
    if (f.max !== null && p > f.max) return false;
    if (f.instock && d.stock !== '1') return false;
    if (f.sale && d.sale !== '1') return false;
    return true;
  };

  const collator = new Intl.Collator(document.documentElement.lang || 'en', { sensitivity: 'base' });
  const cmp = (a, b) => {
    const A = a.dataset; const B = b.dataset;
    if (A.stock !== B.stock) return A.stock === '1' ? -1 : 1;
    const featured = (Number(A.sort) - Number(B.sort)) || (Number(B.created) - Number(A.created));
    switch (sort) {
      case 'bestselling': return (Number(B.sales) - Number(A.sales)) || featured;
      case 'relevance': return (Number(B.score || 0) - Number(A.score || 0)) || featured;
      case 'price-asc': return (Number(A.price) - Number(B.price)) || featured;
      case 'price-desc': return (Number(B.price) - Number(A.price)) || featured;
      case 'newest': return (Number(B.created) - Number(A.created)) || featured;
      case 'oldest': return (Number(A.created) - Number(B.created)) || featured;
      case 'az': return collator.compare(A.name, B.name);
      case 'za': return collator.compare(B.name, A.name);
      default: return featured;
    }
  };

  const activeCount = (f) => f.category.length + f.brand.length + f.gender.length + f.family.length + (f.min !== null || f.max !== null ? 1 : 0) + (f.instock ? 1 : 0) + (f.sale ? 1 : 0);

  const syncUrl = (f) => {
    const u = new URL(location.href);
    const p = new URLSearchParams();
    if (state.q) p.set('q', state.q);
    for (const k of ['category', 'brand', 'gender', 'family']) if (f[k].length) p.set(k, f[k].join(','));
    if (f.min !== null) p.set('min', String(f.min));
    if (f.max !== null) p.set('max', String(f.max));
    if (f.instock) p.set('instock', '1');
    if (f.sale) p.set('sale', '1');
    if (sort !== state.defaultSort) p.set('sort', sort);
    const qs = p.toString();
    const next = `${u.pathname}${qs ? `?${qs}` : ''}`;
    if (next !== `${location.pathname}${location.search}`) history.replaceState({ ...(history.state || {}), wc: true }, '', next);
  };

  const renderChips = (f) => {
    const items = [];
    for (const k of ['category', 'brand', 'gender', 'family']) f[k].forEach((v) => items.push({ k, v, l: labels.get(`${k}:${v}`) || v }));
    if (f.min !== null || f.max !== null) items.push({ k: 'price', v: '', l: `${f.min ?? ''}–${f.max ?? ''}` });
    const switchLabel = (name) => form.querySelector(`[name="${name}"]`)?.closest('label')?.querySelector('span:last-child')?.textContent?.trim() || name;
    if (f.instock) items.push({ k: 'instock', v: '1', l: switchLabel('instock') });
    if (f.sale) items.push({ k: 'sale', v: '1', l: switchLabel('sale') });
    chips.innerHTML = items.map((c) => `<li><span class="achip">${esc(c.l)}<button type="button" data-rm-chip="${esc(c.k)}" data-v="${esc(c.v)}" aria-label="×"><svg class="i" aria-hidden="true"><use href="#i-close"></use></svg></button></span></li>`).join('');
    const n = activeCount(f);
    if (filterCount) { filterCount.textContent = String(n); filterCount.hidden = n === 0; }
  };

  const setView = (v, animate = true) => {
    view = v === 'reel' ? 'reel' : 'grid';
    prefs.set('shopView', view);
    const change = () => {
      grid.dataset.view = view;
      viewTg?.setAttribute('data-v', view);
      $$('[data-view-btn]', shop).forEach((b) => b.setAttribute('aria-checked', b.dataset.viewBtn === view ? 'true' : 'false'));
      document.documentElement.classList.toggle('is-reel', view === 'reel');
    };
    if (animate) transition(change, true); else change();
  };

  const apply = ({ animate = true, resetLimit = true, url = true } = {}) => {
    const f = read();
    if (resetLimit) limit = per;
    const update = () => {
      const ordered = cards.slice().sort(cmp);
      const frag = document.createDocumentFragment();
      let shown = 0;
      let total = 0;
      ordered.forEach((c) => {
        const ok = matches(c, f);
        if (ok) total++;
        const vis = ok && total <= limit;
        if (vis) shown++;
        c.hidden = !vis;
        frag.appendChild(c);
      });
      grid.appendChild(frag);
      countEl.textContent = t('shop.count', { n: total });
      empty.hidden = total > 0;
      moreWrap.hidden = total <= shown;
      if (!moreWrap.hidden) {
        $('[data-showing]', moreWrap).textContent = t('shop.showing', { a: shown, b: total });
        $('[data-more-fill]', moreWrap)?.style.setProperty('--p', (shown / total).toFixed(3));
      }
      if (applyBtn) applyBtn.textContent = t('js.filters.show', { n: total });
      renderChips(f);
    };
    if (animate) transition(update); else update();
    if (url) syncUrl(f);
  };

  /* View transitions when the browser has them: cards in view glide to their new places. */
  const transition = (update, viewChange = false) => {
    if (!document.startViewTransition || reduceMotion()) { update(); return; }
    const vh = window.innerHeight;
    const near = (c) => { const r = c.getBoundingClientRect(); return r.bottom > -100 && r.top < vh + 100; };
    const named = [];
    cards.forEach((c) => { if (!c.hidden && near(c)) { c.style.viewTransitionName = `card-${c.dataset.id}`; named.push(c); } });
    document.documentElement.classList.add('vt-grid');
    const vt = viewTransition(() => {
      update();
      if (viewChange && view === 'reel') {
        const first = cards.find((c) => !c.hidden);
        first && window.scrollTo({ top: first.getBoundingClientRect().top + window.scrollY - (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--hdr-h')) || 60) - 58, behavior: 'instant' });
      }
      cards.forEach((c) => { if (!c.hidden && near(c)) c.style.viewTransitionName = `card-${c.dataset.id}`; else if (!named.includes(c)) c.style.viewTransitionName = ''; });
    });
    vt.finally(() => {
      cards.forEach((c) => { c.style.viewTransitionName = ''; });
      document.documentElement.classList.remove('vt-grid');
    });
  };

  // filters change live
  let deb = 0;
  offs.push(on(form, 'change', (e) => {
    if (e.target.matches('[data-prange-lo],[data-prange-hi]')) return;
    clearTimeout(deb); deb = setTimeout(() => apply(), 40);
  }));
  offs.push(on(form, 'input', (e) => {
    if (e.target.matches('input[type="number"]')) { clearTimeout(deb); deb = setTimeout(() => { syncRange(); apply(); }, 350); }
  }));
  offs.push(on(form, 'submit', (e) => { e.preventDefault(); closeSheet(); }));
  offs.push(on(form, 'reset', () => setTimeout(() => { $$('input[type="number"]', form).forEach((i) => { i.value = ''; }); syncRange(); apply(); }, 0)));
  offs.push(delegate(chips, 'click', '[data-rm-chip]', (e, b) => {
    const k = b.dataset.rmChip; const v = b.dataset.v;
    if (k === 'price') { $('[name="min"]', form).value = ''; $('[name="max"]', form).value = ''; syncRange(); }
    else if (k === 'instock' || k === 'sale') { const i = $(`[name="${k}"]`, form); if (i) i.checked = false; }
    else { const i = $(`input[name="${k}[]"][value="${CSS.escape(v)}"]`, form); if (i) i.checked = false; }
    apply();
  }));
  offs.push(on($('[data-clear-link]', shop), 'click', (e) => { e.preventDefault(); form.reset(); }));
  offs.push(on(sortSel, 'change', () => { sort = sortSel.value; apply({ resetLimit: false }); }));
  offs.push(delegate(shop, 'click', '[data-view-btn]', (e, b) => setView(b.dataset.viewBtn)));
  offs.push(on(moreBtn, 'click', () => {
    const before = new Set(cards.filter((c) => !c.hidden));
    limit += per;
    apply({ animate: false, resetLimit: false, url: false });
    let k = 0;
    cards.forEach((c) => { if (!c.hidden && !before.has(c)) { c.style.setProperty('--k', String(k++ % 8)); c.classList.add('is-entering'); setTimeout(() => c.classList.remove('is-entering'), 1200); } });
  }));

  // price range: two thumbs on one track plus number fields
  const pr = $('[data-prange]', shop);
  const lo = pr && $('[data-prange-lo]', pr);
  const hi = pr && $('[data-prange-hi]', pr);
  const fill = pr && $('[data-prange-fill]', pr);
  const minIn = $('[name="min"]', form);
  const maxIn = $('[name="max"]', form);
  function syncRange() {
    if (!pr) return;
    const a = Number(pr.dataset.min); const b = Number(pr.dataset.max);
    const vmin = minIn.value === '' ? a : Math.max(a, Math.min(b, Number(minIn.value)));
    const vmax = maxIn.value === '' ? b : Math.max(a, Math.min(b, Number(maxIn.value)));
    lo.value = String(vmin); hi.value = String(vmax);
    const pa = ((vmin - a) / (b - a)) * 100; const pb = 100 - ((vmax - a) / (b - a)) * 100;
    fill.style.setProperty('--a', `${pa}%`); fill.style.setProperty('--b', `${pb}%`);
    // the histogram lights the price bands inside the chosen range
    const bars = $$('.prange__hist i', pr);
    bars.forEach((bar, k) => {
      const from = a + ((b - a) * k) / bars.length;
      const to = a + ((b - a) * (k + 1)) / bars.length;
      bar.classList.toggle('is-in', to >= vmin && from <= vmax);
    });
  }
  if (pr) {
    const fromSliders = () => {
      let a = Number(lo.value); let b = Number(hi.value);
      if (a > b) [a, b] = [b, a];
      minIn.value = a <= Number(pr.dataset.min) ? '' : String(a);
      maxIn.value = b >= Number(pr.dataset.max) ? '' : String(b);
      syncRange();
      clearTimeout(deb); deb = setTimeout(() => apply(), 120);
    };
    offs.push(on(lo, 'input', fromSliders));
    offs.push(on(hi, 'input', fromSliders));
    offs.push(delegate(pr, 'click', '[data-quick-range]', (e, b) => {
      const r = JSON.parse(b.dataset.quickRange);
      minIn.value = r.min ?? ''; maxIn.value = r.max ?? '';
      syncRange(); apply();
    }));
    syncRange();
  }

  // mobile filter sheet with drag-to-dismiss
  let releaseTrap = null;
  const openSheet = () => {
    if (window.matchMedia('(min-width: 1024px)').matches) return;
    filters.classList.add('is-open');
    lockScroll();
    releaseTrap = trapFocus(filters);
    $('[data-open-filters]', shop)?.setAttribute('aria-expanded', 'true');
    setTimeout(() => $('.filters__head .iconbtn', filters)?.focus({ preventScroll: true }), 60);
  };
  function closeSheet() {
    if (!filters.classList.contains('is-open')) return;
    filters.classList.remove('is-open');
    filters.style.removeProperty('--drag');
    unlockScroll();
    releaseTrap?.(); releaseTrap = null;
    const btn = $('[data-open-filters]', shop);
    btn?.setAttribute('aria-expanded', 'false');
    btn?.focus({ preventScroll: true });
  }
  offs.push(on($('[data-open-filters]', shop), 'click', openSheet));
  offs.push(delegate(filters, 'click', '[data-close-filters]', closeSheet));
  offs.push(on(document, 'keydown', (e) => { if (e.key === 'Escape') closeSheet(); }));
  const head = $('.filters__head', filters);
  let startY = 0; let dy = 0; let t0 = 0; let dragging = false;
  offs.push(on(head, 'pointerdown', (e) => {
    if (e.target.closest('button')) return;
    dragging = true; startY = e.clientY; dy = 0; t0 = performance.now();
    head.setPointerCapture(e.pointerId);
    filters.classList.add('is-dragging');
  }));
  offs.push(on(head, 'pointermove', (e) => {
    if (!dragging) return;
    dy = e.clientY - startY;
    const d = dy > 0 ? dy : dy * 0.2; // resistance upwards
    filters.style.setProperty('--drag', `${d}px`);
  }));
  const endDrag = () => {
    if (!dragging) return;
    dragging = false;
    filters.classList.remove('is-dragging');
    const v = dy / Math.max(1, performance.now() - t0);
    if (dy > 110 || v > 0.6) closeSheet(); else filters.style.removeProperty('--drag');
  };
  offs.push(on(head, 'pointerup', endDrag));
  offs.push(on(head, 'pointercancel', endDrag));

  // first render: apply what the address asked for, without animation
  // the sort menu: a custom list in front of the real select (which keeps the state and the URL logic)
  const dd = $('[data-sortdd]', shop);
  if (dd) {
    const btn = $('.sortdd__btn', dd);
    const list = $('.sortdd__list', dd);
    const opts = $$('[role="option"]', list);
    const valEl = $('[data-sortdd-v]', dd);
    const setOpen = (open) => {
      dd.classList.toggle('is-open', open);
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (open) {
        const cur = opts.find((o) => o.getAttribute('aria-selected') === 'true') || opts[0];
        list.setAttribute('aria-activedescendant', cur.id);
        setTimeout(() => list.focus({ preventScroll: true }), 30);
      }
    };
    const choose = (o) => {
      opts.forEach((x) => x.setAttribute('aria-selected', x === o ? 'true' : 'false'));
      valEl.textContent = o.textContent.trim();
      if (sortSel.value !== o.dataset.v) { sortSel.value = o.dataset.v; sortSel.dispatchEvent(new Event('change', { bubbles: true })); }
      setOpen(false);
      btn.focus({ preventScroll: true });
    };
    offs.push(on(btn, 'click', () => setOpen(!dd.classList.contains('is-open'))));
    offs.push(delegate(list, 'click', '[role="option"]', (e, o) => choose(o)));
    offs.push(on(list, 'keydown', (e) => {
      const curId = list.getAttribute('aria-activedescendant');
      let i = opts.findIndex((o) => o.id === curId);
      if (e.key === 'ArrowDown') { e.preventDefault(); i = Math.min(opts.length - 1, i + 1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); i = Math.max(0, i - 1); }
      else if (e.key === 'Home') { e.preventDefault(); i = 0; }
      else if (e.key === 'End') { e.preventDefault(); i = opts.length - 1; }
      else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(opts[i]); return; }
      else if (e.key === 'Escape' || e.key === 'Tab') { setOpen(false); if (e.key === 'Escape') btn.focus(); return; }
      else return;
      list.setAttribute('aria-activedescendant', opts[i].id);
      opts.forEach((o, k) => o.classList.toggle('is-active', k === i));
    }));
    offs.push(on(document, 'click', (e) => { if (!dd.contains(e.target)) setOpen(false); }));
    offs.push(on(sortSel, 'change', () => {
      const o = opts.find((x) => x.dataset.v === sortSel.value);
      if (o) { opts.forEach((x) => x.setAttribute('aria-selected', x === o ? 'true' : 'false')); valEl.textContent = o.textContent.trim(); }
    }));
  }

  setView(view, false);
  apply({ animate: false, resetLimit: true, url: false });
  syncWish(shop);

  return () => {
    offs.forEach((f) => f());
    document.documentElement.classList.remove('is-reel', 'vt-grid');
    if (filters.classList.contains('is-open')) closeSheet();
  };
}

export const _rtl = isRtl;
