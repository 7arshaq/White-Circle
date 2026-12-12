/* Short confirmations at the bottom of the screen. Never steal focus; pause while hovered. */
import { $, esc } from '../core/dom.js';

export function toast(message, { img = '', action = null, ms = 3600 } = {}) {
  const host = $('[data-toasts]');
  if (!host) return;
  while (host.children.length >= 3) host.firstElementChild.remove();
  const el = document.createElement('div');
  el.className = 'toast';
  el.setAttribute('role', 'status');
  el.innerHTML = `${img ? `<img class="toast__img" src="${esc(img)}" alt="">` : ''}<span class="toast__t">${esc(message)}</span>${action ? `<button class="toast__a" type="button">${esc(action.label)}</button>` : ''}`;
  host.appendChild(el);
  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('is-in')));
  let timer = null;
  const dismiss = () => {
    clearTimeout(timer);
    el.classList.add('is-out');
    setTimeout(() => el.remove(), 260);
  };
  const arm = () => { clearTimeout(timer); timer = setTimeout(dismiss, ms); };
  el.addEventListener('pointerenter', () => clearTimeout(timer));
  el.addEventListener('pointerleave', arm);
  if (action) el.querySelector('.toast__a').addEventListener('click', () => { action.fn(); dismiss(); });
  document.addEventListener('visibilitychange', () => (document.hidden ? clearTimeout(timer) : arm()), { once: true });
  arm();
}
