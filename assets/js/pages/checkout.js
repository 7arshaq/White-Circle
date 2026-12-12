/* Checkout: contact, delivery (or pickup), payment by card (Thawani), cash or WhatsApp.
   Totals always come from the server; details are remembered on this device for next time. */
import { $, $$, on, t, money, esc, api, cfg, reduceMotion } from '../core/dom.js';
import { bag, prefs } from '../core/store.js';
import { loadCatalog, product, variant } from '../core/catalog.js';
import { waLink, waCheckout, waRef } from '../core/wa.js';

export function initCheckout(root) {
  const co = $('[data-checkout]', root);
  if (!co) return null;
  const conf = JSON.parse(co.dataset.config || '{}');
  const form = $('[data-co-form]', co);
  const grid = $('[data-co-grid]', co);
  const emptyEl = $('[data-co-empty]', co);
  const go = $('[data-co-go]', co);
  const goLabel = $('[data-go-label]', co);
  const alertEl = $('[data-co-alert]', co);
  const countrySel = $('[data-country]', co);
  const dialSel = $('[data-dial]', co);
  const offs = [];
  let quote = null;
  let qctl = null;
  let loc = null;
  let dialTouched = false;
  let busy = false;

  const items = () => bag.items().map(({ pid, vid, qty }) => ({ pid, vid, qty }));
  const method = () => (form.elements.method?.value || 'delivery');
  const country = () => conf.countries.find((c) => c.code === countrySel?.value) || conf.countries[0];
  const payment = () => form.querySelector('input[name="payment"]:checked')?.value || '';

  if (!bag.count()) { grid.hidden = true; emptyEl.hidden = false; return () => {}; }

  // remembered details
  const saved = prefs.get('customer', {});
  const fill = (name, v) => { const el = form.elements[name]; if (el && v && !el.value) el.value = v; };
  ['name', 'phone', 'email', 'city', 'address'].forEach((k) => fill(k, saved[k]));
  if (saved.country && conf.countries.some((c) => c.code === saved.country)) countrySel.value = saved.country;
  else if (conf.defaultCountry) countrySel.value = conf.defaultCountry;
  if (saved.dial) { dialSel.value = saved.dial; dialTouched = true; }

  /* order summary */
  const renderLines = () => {
    const list = $('[data-sum-lines]', co);
    list.innerHTML = bag.items().map((i) => {
      const p = product(i.pid);
      const v = variant(i.pid, i.vid) || p?.v?.[0];
      if (!p) return '';
      return `<li class="line">
        <span class="line__img">${p.img ? `<img src="${esc(p.img)}" alt="" width="64" height="80" loading="lazy">` : ''}<span class="line__q num">${i.qty}</span></span>
        <span class="line__body"><span class="line__name">${esc(p.n)}</span>${p.b || v?.l ? `<span class="line__size">${esc([p.b, v?.l].filter(Boolean).join(' · '))}</span>` : ''}</span>
        <span class="line__price num">${esc(money((v?.p ?? p.p) * i.qty))}</span>
      </li>`;
    }).join('');
  };
  const renderTotals = () => {
    if (!quote) return;
    $('[data-sum-sub]', co).textContent = money(quote.subtotal);
    $('[data-sum-fee]', co).textContent = quote.fee === null ? co.dataset.tbc : (quote.fee === 0 ? co.dataset.free : money(quote.fee));
    $('[data-sum-total]', co).textContent = money(quote.total);
    $('[data-sum-total-head]', co).textContent = money(quote.total);
    const freeEl = $('[data-sum-free]', co);
    if (quote.toFree !== null && quote.toFree > 0 && method() === 'delivery') { freeEl.hidden = false; freeEl.textContent = t('js.cart.toFree', { p: money(quote.toFree) }); }
    else freeEl.hidden = true;
    renderPayments();
    renderGo();
    if (quote.problems?.length) showAlert(quote.problems.map((p) => p.error).join(' '));
  };

  const refresh = async () => {
    if (qctl) qctl.abort();
    qctl = new AbortController();
    try {
      quote = await api('/quote', { method: 'POST', body: { items: items(), country: country()?.code, delivery: method() }, signal: qctl.signal });
      renderTotals();
    } catch (e) { if (e.name !== 'AbortError') showAlert(e.message); }
  };

  /* payment methods allowed for this country and delivery choice */
  const renderPayments = () => {
    const allowed = quote?.methods || (method() === 'pickup' ? country()?.pickupMethods : country()?.methods) || [];
    let any = false;
    $$('[data-pay-opt]', co).forEach((lab) => {
      const ok = allowed.includes(lab.dataset.payOpt);
      lab.hidden = !ok;
      if (ok) any = true;
      const input = $('input', lab);
      if (!ok && input.checked) input.checked = false;
    });
    $('[data-pays-none]', co).hidden = any;
    if (!payment() && any) {
      const want = conf.pay && allowed.includes(conf.pay) ? conf.pay : (prefs.get('pay', '') && allowed.includes(prefs.get('pay', '')) ? prefs.get('pay', '') : allowed[0]);
      const input = form.querySelector(`input[name="payment"][value="${want}"]`);
      if (input) input.checked = true;
    }
    go.disabled = !any;
  };

  const goText = () => {
    const p = payment();
    if (p === 'card') return { text: co.dataset.goCard.replace('{p}', money(quote?.total ?? 0)), icon: 'card' };
    if (p === 'whatsapp') return { text: co.dataset.goWa, icon: 'whatsapp' };
    return { text: co.dataset.goCod, icon: '' };
  };
  let lastGo = '';
  const renderGo = () => {
    const g = goText();
    const html = `${g.icon ? `<svg class="i" aria-hidden="true"><use href="#i-${g.icon}"></use></svg>` : ''}${esc(g.text)}`;
    if (html === lastGo) return;
    lastGo = html;
    if (reduceMotion() || !goLabel.innerHTML.trim()) { goLabel.innerHTML = html; return; }
    go.classList.add('is-swap');
    setTimeout(() => { goLabel.innerHTML = html; go.classList.remove('is-swap'); }, 180);
  };

  const showAlert = (msg) => { alertEl.textContent = msg; alertEl.hidden = !msg; };
  const fieldErr = (name, msg) => {
    const p = $(`[data-err="${name}"]`, co);
    if (p) p.textContent = msg || '';
    const field = p?.closest('.field');
    field?.classList.toggle('is-invalid', !!msg);
  };

  /* delivery vs pickup */
  const syncMethod = () => {
    const pick = method() === 'pickup';
    $('[data-delivery-fields]', co)?.classList.toggle('is-open', !pick);
    $('[data-pickup-fields]', co)?.classList.toggle('is-open', pick);
    $$('[data-delivery-fields] input, [data-delivery-fields] textarea, [data-delivery-fields] select', co).forEach((el) => { el.tabIndex = pick ? -1 : 0; });
    refresh();
  };
  $$('[data-method]', co).forEach((r) => offs.push(on(r, 'change', syncMethod)));

  const syncCountry = () => {
    const c = country();
    const eta = $('[data-country-eta]', co);
    if (eta) eta.textContent = c?.eta || '';
    if (!dialTouched && c?.dial) dialSel.value = c.dial;
    refresh();
  };
  offs.push(on(countrySel, 'change', syncCountry));
  offs.push(on(dialSel, 'change', () => { dialTouched = true; }));
  offs.push(on(form, 'change', (e) => { if (e.target.name === 'payment') { prefs.set('pay', e.target.value); renderGo(); fieldErr('payment', ''); } }));
  offs.push(on(form, 'input', (e) => { if (e.target.name) fieldErr(e.target.name, ''); showAlert(''); }));

  /* share location */
  offs.push(on($('[data-locate]', co), 'click', () => {
    const s = $('[data-locate-status]', co);
    if (!navigator.geolocation) { s.textContent = t('js.locateFail'); return; }
    s.classList.remove('is-ok');
    s.textContent = t('js.locating');
    navigator.geolocation.getCurrentPosition((pos) => {
      loc = { lat: +pos.coords.latitude.toFixed(6), lng: +pos.coords.longitude.toFixed(6) };
      s.textContent = `${t('js.located')} · ${loc.lat}, ${loc.lng}`;
      s.classList.add('is-ok');
    }, () => { s.textContent = t('js.locateFail'); }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 });
  }));

  /* place the order */
  const validate = () => {
    const f = form.elements;
    const errs = [];
    const name = f.name.value.trim();
    const phone = f.phone.value.replace(/\D/g, '');
    const email = f.email.value.trim();
    if (name.length < 2) errs.push(['name', co.dataset.errName]);
    if (phone.length < 7) errs.push(['phone', co.dataset.errPhone]);
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errs.push(['email', co.dataset.errEmail]);
    if (method() === 'delivery') {
      if (!f.city.value.trim()) errs.push(['city', co.dataset.errAddress]);
      if (f.address.value.trim().length < 4) errs.push(['address', co.dataset.errAddress]);
    }
    if (!payment()) errs.push(['payment', co.dataset.errPayment]);
    ['name', 'phone', 'email', 'city', 'address', 'payment'].forEach((k) => fieldErr(k, ''));
    errs.forEach(([k, m]) => fieldErr(k, m));
    if (errs.length) {
      const first = errs[0][0] === 'payment' ? form.querySelector('input[name="payment"]') : form.elements[errs[0][0]];
      first?.focus({ preventScroll: true });
      first?.closest('.field, .co__sec')?.scrollIntoView({ behavior: reduceMotion() ? 'auto' : 'smooth', block: 'center' });
    }
    return errs.length === 0;
  };

  offs.push(on(form, 'submit', async (e) => {
    e.preventDefault();
    if (busy || !validate()) return;
    const f = form.elements;
    const pay = payment();
    const body = {
      items: items(),
      customer: { name: f.name.value.trim(), phone: `+${dialSel.value} ${f.phone.value.trim()}`, email: f.email.value.trim() },
      delivery: {
        method: method(), country: country()?.code, city: f.city?.value.trim() || '', address: f.address?.value.trim() || '',
        notes: f.notes?.value.trim() || '', gift: !!f.gift?.checked, lat: loc?.lat ?? null, lng: loc?.lng ?? null,
      },
      payment: pay,
    };
    prefs.set('customer', { name: body.customer.name, phone: f.phone.value.trim(), dial: dialSel.value, email: body.customer.email, city: body.delivery.city, address: body.delivery.address, country: body.delivery.country });
    busy = true;
    go.disabled = true;
    goLabel.innerHTML = `<span class="spinner" aria-hidden="true"></span>${esc(pay === 'card' ? t('js.paying') : pay === 'whatsapp' ? t('js.opening') : t('js.placing'))}`;
    lastGo = '';
    // WhatsApp opens inside the tap itself, with the whole order written out, before anything is sent to the server
    // (a browser blocks a window opened later); the order is then saved under the same reference
    let waWin = null, waText = '';
    if (pay === 'whatsapp') {
      body.waRef = waRef();
      if (quote?.lines?.length) {
        waText = waCheckout({
          ref: body.waRef, lines: quote.lines, subtotal: quote.subtotal, fee: quote.fee, total: quote.total,
          pickup: body.delivery.method === 'pickup', name: body.customer.name, phone: body.customer.phone,
          city: body.delivery.city, address: body.delivery.address, lat: body.delivery.lat, lng: body.delivery.lng,
          notes: body.delivery.notes, gift: body.delivery.gift,
        });
        waWin = window.open(waLink(waText), '_blank');
      } else waWin = window.open('', '_blank');
    }
    try {
      const res = await api('/order', { method: 'POST', body });
      bag.clear();
      if (pay === 'whatsapp') {
        if (waWin && !waText && res.whatsapp) waWin.location.href = res.whatsapp;
        if (waWin) location.href = res.redirect;
        else location.href = waText ? waLink(waText) : (res.whatsapp || res.redirect);
        return;
      }
      location.href = res.redirect;
    } catch (err) {
      if (waWin && !waText) waWin.close();
      busy = false;
      go.disabled = false;
      renderGo();
      showAlert(err.message);
      alertEl.scrollIntoView({ behavior: reduceMotion() ? 'auto' : 'smooth', block: 'center' });
      refresh();
    }
  }));

  // when the bag changes in another tab, rebuild
  const onCart = () => { if (!bag.count()) { grid.hidden = true; emptyEl.hidden = false; } else { renderLines(); refresh(); } };
  window.addEventListener('wc:cart', onCart);
  offs.push(() => window.removeEventListener('wc:cart', onCart));

  loadCatalog().then(renderLines).catch(() => {});
  renderLines();
  syncMethod();
  syncCountry();
  return () => offs.forEach((f) => f());
}

export const _cfg = cfg;
