/* The bag: header count, quick add from cards, the slide-in drawer with live server pricing. */
import { $, $$, delegate, t, money, esc, api, cfg } from '../core/dom.js';
import { bag } from '../core/store.js';
import { loadCatalog, product, variant } from '../core/catalog.js';
import { toast } from './toast.js';
import { onDrawer, open as openDrawer, isOpen } from './drawers.js';
import { waLink, waCart } from '../core/wa.js';

let quoteTimer = 0;
let lastQuote = null;
let quoteCtl = null;

export function initCart() {
  updateCount(false);
  window.addEventListener('wc:cart', (e) => {
    updateCount(e.detail?.type === 'add');
    if (isOpen('cart')) render();
  });

  // quick add from a card or the product page
  delegate(document, 'click', '[data-add]', async (e, btn) => {
    e.preventDefault();
    const pid = btn.dataset.add;
    const vid = btn.dataset.vid || '';
    const qty = Number(btn.dataset.qty || 1);
    add(pid, vid, qty, btn);
    const card = btn.closest('.card');
    if (card) closeSizes(card);
  });

  // cards with several sizes: show the size picker on the card
  delegate(document, 'click', '[data-quick]', (e, btn) => {
    e.preventDefault();
    const card = btn.closest('.card');
    const panel = card && $('[data-sizes]', card);
    if (!panel) return;
    const opening = !panel.classList.contains('is-open');
    $$('.card__sizes.is-open').forEach((p) => p !== panel && closeSizes(p.closest('.card')));
    if (opening) {
      panel.hidden = false;
      requestAnimationFrame(() => requestAnimationFrame(() => panel.classList.add('is-open')));
      btn.setAttribute('aria-expanded', 'true');
      setTimeout(() => $('button:not(:disabled)', panel)?.focus({ preventScroll: true }), 80);
    } else closeSizes(card);
  });
  document.addEventListener('click', (e) => {
    if (!(e.target instanceof Element) || e.target.closest('.card__sizes, [data-quick]')) return;
    $$('.card__sizes.is-open').forEach((p) => closeSizes(p.closest('.card')));
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') $$('.card__sizes.is-open').forEach((p) => closeSizes(p.closest('.card'), true));
  });

  onDrawer('cart', { open: () => render() });

  const drawer = document.getElementById('cart');
  if (drawer) {
    delegate(drawer, 'click', '[data-inc],[data-dec]', (e, b) => {
      const li = b.closest('[data-k]');
      const [pid, vid] = li.dataset.k.split('|');
      const q = bag.qty(pid, vid) + (b.hasAttribute('data-inc') ? 1 : -1);
      if (q <= 0) return removeLine(li, pid, vid);
      bag.set(pid, vid, q);
    });
    delegate(drawer, 'click', '[data-rm]', (e, b) => {
      const li = b.closest('[data-k]');
      const [pid, vid] = li.dataset.k.split('|');
      removeLine(li, pid, vid);
    });
  }
}

function closeSizes(card, focusBtn = false) {
  const panel = card && $('[data-sizes]', card);
  const btn = card && $('[data-quick]', card);
  if (!panel) return;
  panel.classList.remove('is-open');
  btn?.setAttribute('aria-expanded', 'false');
  setTimeout(() => { if (!panel.classList.contains('is-open')) panel.hidden = true; }, 420);
  if (focusBtn) btn?.focus({ preventScroll: true });
}

export async function add(pid, vid, qty = 1, btn = null) {
  await loadCatalog().catch(() => {});
  const p = product(pid);
  const v = vid ? variant(pid, vid) : p?.v?.[0];
  bag.add(pid, v?.id || vid, qty);
  if (btn?.classList.contains('card__add')) {
    btn.classList.add('is-done');
    setTimeout(() => btn.classList.remove('is-done'), 1300);
  }
  const label = p ? `${p.n}${v?.l && p.v.length > 1 ? ` · ${v.l}` : ''}` : '';
  toast(label ? `${t('js.cart.added')} — ${label}` : t('js.cart.added'), {
    img: p?.img || '',
    action: { label: t('js.cart.view'), fn: () => openDrawer('cart') },
  });
}

function updateCount(bump) {
  const n = bag.count();
  $$('[data-cart-count]').forEach((el) => {
    el.textContent = n > 99 ? '99+' : String(n);
    el.hidden = n === 0;
    if (bump) { el.classList.remove('is-bump'); void el.offsetWidth; el.classList.add('is-bump'); }
  });
  const lbl = $('[data-cart-count-label]');
  if (lbl) lbl.textContent = n ? `(${n})` : '';
}

function removeLine(li, pid, vid) {
  li.classList.add('is-out');
  setTimeout(() => bag.remove(pid, vid), 240);
}

async function render() {
  const drawer = document.getElementById('cart');
  if (!drawer) return;
  const items = bag.items();
  const list = $('[data-cart-lines]', drawer);
  const empty = $('[data-cart-empty]', drawer);
  const foot = $('[data-cart-foot]', drawer);
  empty.hidden = items.length > 0;
  foot.hidden = items.length === 0;
  if (!items.length) { list.innerHTML = ''; return; }
  await loadCatalog().catch(() => {});
  list.innerHTML = items.map((i) => {
    const p = product(i.pid);
    const v = variant(i.pid, i.vid) || p?.v?.[0];
    if (!p) return '';
    const line = (v?.p ?? p.p) * i.qty;
    const was = v?.o ? v.o * i.qty : null;
    return `<li class="cline" data-k="${esc(i.pid)}|${esc(i.vid)}">
      <a class="cline__img" href="${esc(p.u)}">${p.img ? `<img src="${esc(p.img)}" alt="" loading="lazy">` : ''}</a>
      <div class="cline__body">
        <a class="cline__name" href="${esc(p.u)}">${esc(p.n)}</a>
        ${p.b || v?.l ? `<span class="cline__size">${esc([p.b, v?.l].filter(Boolean).join(' · '))}</span>` : ''}
        <div class="cline__row">
          <div class="stepper" role="group" aria-label="${esc(t('js.cart.qty', { name: p.n }))}">
            <button type="button" data-dec aria-label="${esc(t('js.cart.less'))}"><svg class="i" aria-hidden="true"><use href="#i-minus"></use></svg></button>
            <output aria-live="polite">${i.qty}</output>
            <button type="button" data-inc aria-label="${esc(t('js.cart.more'))}"${i.qty >= 10 ? ' disabled' : ''}><svg class="i" aria-hidden="true"><use href="#i-plus"></use></svg></button>
          </div>
          <button class="cline__rm" type="button" data-rm>${esc(t('js.cart.remove'))}</button>
        </div>
      </div>
      <div class="cline__price num"><span>${esc(money(line))}</span>${was ? `<s>${esc(money(was))}</s>` : ''}</div>
      <p class="cline__warn" data-warn hidden></p>
    </li>`;
  }).join('');
  // optimistic subtotal, then the server's numbers
  const sub = items.reduce((s, i) => s + ((variant(i.pid, i.vid)?.p ?? product(i.pid)?.p ?? 0) * i.qty), 0);
  $('[data-cart-subtotal]', drawer).textContent = money(lastQuote?.subtotal ?? sub);
  // Order on WhatsApp: the bag's message, with only what is in stock
  const waBtn = $('[data-cart-wa]', drawer);
  if (waBtn) {
    const lines = items.map((i) => {
      const p = product(i.pid);
      const v = variant(i.pid, i.vid) || p?.v?.[0];
      if (!p || !v || v.st === false) return null;
      return { brand: p.b, name: p.n, size: v.l, qty: i.qty, unit: v.p ?? p.p };
    }).filter(Boolean);
    waBtn.hidden = !lines.length;
    waBtn.href = waLink(waCart(lines));
  }
  scheduleQuote();
}

function scheduleQuote() {
  clearTimeout(quoteTimer);
  quoteTimer = setTimeout(runQuote, 180);
}

async function runQuote() {
  const drawer = document.getElementById('cart');
  const items = bag.items();
  if (!drawer || !items.length) return;
  if (quoteCtl) quoteCtl.abort();
  quoteCtl = new AbortController();
  try {
    const q = await api('/quote', { method: 'POST', body: { items: items.map(({ pid, vid, qty }) => ({ pid, vid, qty })), country: 'OM' }, signal: quoteCtl.signal });
    lastQuote = q;
    $('[data-cart-subtotal]', drawer).textContent = money(q.subtotal);
    const bar = $('[data-freebar]', drawer);
    if (q.freeOver && q.freeOver > 0) {
      bar.hidden = false;
      const pct = Math.min(1, q.subtotal / q.freeOver);
      $('[data-freebar-fill]', drawer).style.setProperty('--p', pct.toFixed(3));
      $('[data-freebar-text]', drawer).textContent = q.toFree > 0 ? t('js.cart.toFree', { p: money(q.toFree) }) : t('js.cart.free');
    } else bar.hidden = true;
    $$('[data-warn]', drawer).forEach((w) => { w.hidden = true; });
    (q.problems || []).forEach((pr) => {
      const li = $(`[data-k="${CSS.escape(pr.pid)}|${CSS.escape(pr.vid || '')}"]`, drawer);
      const w = li && $('[data-warn]', li);
      if (w) { w.textContent = pr.error; w.hidden = false; }
    });
  } catch (e) {
    if (e.name !== 'AbortError') { /* keep the optimistic numbers */ }
  }
}

export const cartConfig = () => cfg();
