/* The bag and the wishlist live on the customer's device (localStorage) and stay in sync across tabs. */

const CART = 'wc.cart.v1';
const WISH = 'wc.wish.v1';
const PREFS = 'wc.prefs.v1';

function read(key, fallback) {
  try { const v = JSON.parse(localStorage.getItem(key) || 'null'); return v ?? fallback; } catch { return fallback; }
}
function write(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode: keep it in memory */ }
}
function emit(name, detail) {
  window.dispatchEvent(new CustomEvent(name, { detail }));
}

let cart = read(CART, []).filter((i) => i && i.pid && i.qty > 0);
let wish = read(WISH, []).filter(Boolean);

export const MAX_QTY = 10;

export const bag = {
  items: () => cart.map((i) => ({ ...i })),
  count: () => cart.reduce((n, i) => n + i.qty, 0),
  qty(pid, vid) { return cart.find((i) => i.pid === pid && i.vid === vid)?.qty || 0; },
  add(pid, vid, qty = 1) {
    const line = cart.find((i) => i.pid === pid && i.vid === vid);
    if (line) line.qty = Math.min(MAX_QTY, line.qty + qty);
    else cart.unshift({ pid, vid, qty: Math.min(MAX_QTY, qty), at: Date.now() });
    this.save({ type: 'add', pid, vid });
  },
  set(pid, vid, qty) {
    const line = cart.find((i) => i.pid === pid && i.vid === vid);
    if (!line) return;
    if (qty <= 0) cart = cart.filter((i) => i !== line);
    else line.qty = Math.min(MAX_QTY, qty);
    this.save({ type: 'set', pid, vid });
  },
  remove(pid, vid) {
    cart = cart.filter((i) => !(i.pid === pid && i.vid === vid));
    this.save({ type: 'remove', pid, vid });
  },
  clear() { cart = []; this.save({ type: 'clear' }); },
  save(change) { write(CART, cart); emit('wc:cart', change || {}); },
};

export const wishlist = {
  ids: () => [...wish],
  has: (id) => wish.includes(id),
  toggle(id) {
    const had = wish.includes(id);
    wish = had ? wish.filter((x) => x !== id) : [id, ...wish];
    write(WISH, wish);
    emit('wc:wish', { id, on: !had });
    return !had;
  },
};

export const prefs = {
  get: (k, d) => read(PREFS, {})[k] ?? d,
  set(k, v) { const p = read(PREFS, {}); p[k] = v; write(PREFS, p); },
};

window.addEventListener('storage', (e) => {
  if (e.key === CART) { cart = read(CART, []); emit('wc:cart', { type: 'sync' }); }
  if (e.key === WISH) { wish = read(WISH, []); emit('wc:wish', { type: 'sync' }); }
});
