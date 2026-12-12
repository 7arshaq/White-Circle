/* WhatsApp messages built in the browser, from the same strings and layout as app/lib/whatsapp.php (see the list
   there). Used by the bag (5), the product page's quantity (3, 4), the hover sheet, and the checkout (6). */
import { cfg } from './dom.js';

const W = () => cfg().wa || { s: {}, store: 'White Circle', cur: 'OMR' };
const fill = (s, v) => String(s ?? '').replace(/\{(\w+)\}/g, (_, k) => (v[k] ?? ''));
const r3 = (n) => Math.round(Number(n || 0) * 1000) / 1000;

export const waMoney = (n) => {
  const w = W();
  const v = Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 3, maximumFractionDigits: 3 });
  return w.curAfter ? `${v} ${w.cur}` : `${w.cur} ${v}`;
};
export const waLink = (text = '') => `https://wa.me/${cfg().whatsapp}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
export const waLabel = (brand, name, size) => [brand, name].filter(Boolean).join(' ').trim() + (size ? ` (${size})` : '');

const bottles = (n) => {
  const b = W().s.bottles || ['({n} bottles)'];
  if (b.length === 1) return fill(b[0], { n });
  return fill(n === 2 ? b[0] : n <= 10 ? b[1] : b[2], { n });
};

/* 1 */
export const waHello = () => fill(W().s.hello, { store: W().store });

/* 3 and 5: lines = [{ brand, name, size, qty, unit }] */
export function waCart(lines) {
  const w = W(), s = w.s;
  const out = [fill(s.order, { store: w.store }), ''];
  let total = 0, n = 0;
  lines.forEach((l) => {
    const line = r3(l.unit * l.qty);
    total = r3(total + line); n += l.qty;
    out.push(`• ${l.qty} × ${waLabel(l.brand, l.name, l.size)} — ${waMoney(line)}`);
  });
  out.push('', fill(s.total, { p: waMoney(total) }) + (n > 1 ? ` ${bottles(n)}` : ''), '', s.name, s.location);
  return out.join('\n');
}

/* 4 */
export function waRestock(brand, name, size) {
  const w = W();
  const item = `${brand ? `${brand} | ` : ''}${name}${size ? ` - ${size}` : ''}`;
  return fill(w.s.restock, { store: w.store, item });
}

/* 6: { ref, lines: [{brand,name,size,qty,line}], subtotal, fee (null = to be confirmed), total, pickup, name, phone,
   city, address, lat, lng, notes, gift } */
export function waCheckout(o) {
  const s = W().s;
  const out = [fill(s.newOrder, { ref: o.ref }), ''];
  o.lines.forEach((l) => out.push(`${l.qty} × ${waLabel(l.brand, l.name, l.size)} — ${waMoney(l.line)}`));
  out.push('', fill(s.subtotal, { p: waMoney(o.subtotal) }));
  const fee = o.pickup ? s.collect : o.fee === null || o.fee === undefined ? s.tbc : Number(o.fee) === 0 ? s.free : waMoney(o.fee);
  out.push(fill(s.delivery, { v: fee }), fill(s.total, { p: waMoney(o.total) }), '');
  out.push(fill(s.customer, { v: o.name }), fill(s.phone, { v: o.phone }));
  if (o.pickup) out.push(s.pickup);
  else {
    let where = [o.city, o.address].filter(Boolean).join(', ');
    if (o.lat != null && o.lng != null) where += `${where ? ' ' : ''}https://maps.google.com/?q=${o.lat},${o.lng}`;
    out.push(fill(s.deliverTo, { v: where }));
  }
  const notes = [o.gift ? s.gift : '', (o.notes || '').trim()].filter(Boolean).join(' · ');
  if (notes) out.push(fill(s.notes, { v: notes }));
  return out.join('\n');
}

/* "W" and five capital letters or digits */
export function waRef() {
  const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const r = new Uint32Array(5);
  crypto.getRandomValues(r);
  return 'W' + [...r].map((x) => a[x % a.length]).join('');
}
