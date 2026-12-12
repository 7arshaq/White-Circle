/* Order status, wishlist page and contact form. */
import { $, on, t, api } from '../core/dom.js';
import { wishlist } from '../core/store.js';
import { syncWish } from '../ui/wish.js';

/* Order page: while a card payment is being confirmed, ask every few seconds and reload when it settles. */
export function initOrder(root) {
  const el = $('[data-order]', root);
  if (!el) return null;
  const offs = [];
  let timer = 0;
  if (el.dataset.pay === 'card' && el.dataset.status === 'pending') {
    let tries = 0;
    const poll = async () => {
      tries++;
      try {
        const d = await api(`/order/status?id=${encodeURIComponent(el.dataset.id)}&t=${encodeURIComponent(el.dataset.t)}`);
        if (d.order.payment.status !== 'pending') { location.reload(); return; }
      } catch { /* try again */ }
      if (tries < 40) timer = setTimeout(poll, tries < 6 ? 3000 : 6000);
    };
    timer = setTimeout(poll, 2500);
  }
  offs.push(on($('[data-retry-pay]', el), 'click', async (e) => {
    const btn = e.currentTarget;
    const err = $('[data-retry-err]', el);
    btn.disabled = true;
    try {
      const d = await api('/order/pay', { method: 'POST', body: { id: el.dataset.id, t: el.dataset.t } });
      location.href = d.redirect;
    } catch (x) {
      btn.disabled = false;
      if (err) err.textContent = x.message;
    }
  }));
  return () => { clearTimeout(timer); offs.forEach((f) => f()); };
}

/* Wishlist page: cards are rendered by the server for whatever this device saved. */
export function initWishlist(root) {
  const page = $('[data-wishlist-page]', root);
  if (!page) return null;
  const grid = $('[data-wish-grid]', page);
  const empty = $('[data-wish-empty]', page);
  const label = $('[data-wish-label]', page);
  let lastIds = '';
  const render = async () => {
    const ids = wishlist.ids();
    const key = ids.join(',');
    label.textContent = ids.length ? t('shop.count', { n: ids.length }) : '';
    if (!ids.length) { grid.innerHTML = ''; empty.hidden = false; grid.removeAttribute('aria-busy'); lastIds = ''; return; }
    empty.hidden = true;
    if (key === lastIds) return;
    // a heart removed from this page simply fades that card out
    const current = [...grid.querySelectorAll('[data-card]')];
    if (lastIds && current.length && ids.every((id) => lastIds.split(',').includes(id))) {
      current.forEach((c) => { if (!ids.includes(c.dataset.id)) { c.animate([{ opacity: 1 }, { opacity: 0, transform: 'scale(.97)' }], { duration: 260, easing: 'ease-out', fill: 'forwards' }).finished.then(() => c.remove()); } });
      lastIds = key;
      return;
    }
    lastIds = key;
    try {
      const d = await api(`/cards?ids=${encodeURIComponent(key)}`);
      grid.innerHTML = d.html;
      grid.removeAttribute('aria-busy');
      syncWish(grid);
      if (!grid.children.length) empty.hidden = false;
    } catch { grid.removeAttribute('aria-busy'); }
  };
  const onWish = () => render();
  window.addEventListener('wc:wish', onWish);
  render();
  return () => window.removeEventListener('wc:wish', onWish);
}

/* Contact form. */
export function initContact(root) {
  const form = $('[data-contact-form]', root);
  if (!form) return null;
  const status = $('[data-form-status]', form);
  const off = on(form, 'submit', async (e) => {
    e.preventDefault();
    const btn = form.querySelector('button[type="submit"]');
    const body = Object.fromEntries(new FormData(form));
    status.className = 'form-status';
    status.textContent = '';
    btn.disabled = true;
    try {
      const d = await api('/contact', { method: 'POST', body });
      form.reset();
      status.textContent = d.message;
      status.classList.add('is-ok');
    } catch (x) {
      status.textContent = x.message;
      status.classList.add('is-err');
    } finally { btn.disabled = false; }
  });
  return off;
}
