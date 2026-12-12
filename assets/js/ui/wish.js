/* Wishlist hearts everywhere on the page, and the header count. */
import { $$, delegate, t } from '../core/dom.js';
import { wishlist } from '../core/store.js';
import { toast } from './toast.js';

export function initWish() {
  delegate(document, 'click', '[data-wish]', (e, btn) => {
    e.preventDefault();
    const on = wishlist.toggle(btn.dataset.wish);
    btn.classList.remove('is-pop'); void btn.offsetWidth; btn.classList.add('is-pop');
    toast(on ? t('js.wish.added') : t('js.wish.removed'), { ms: 2200 });
  });
  window.addEventListener('wc:wish', () => syncWish());
  syncWish();
}

export function syncWish(root = document) {
  const ids = new Set(wishlist.ids());
  $$('[data-wish]', root).forEach((b) => b.setAttribute('aria-pressed', ids.has(b.dataset.wish) ? 'true' : 'false'));
  $$('[data-wish-count]').forEach((el) => { el.textContent = String(ids.size); el.hidden = ids.size === 0; });
}
