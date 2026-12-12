/* "Visit us": an interactive black-and-white map of the shop, or of every shop when the owner has several (a pin
   for each, and a switcher in the card: choosing a store glides the map to it and shows its address, hours and
   directions; choosing a pin does the same). The map library (self-hosted) only loads when
   the section comes near, then the view glides in from the whole of Oman down to the shop's street.
   No key or account: the map tiles come from OpenFreeMap. Without WebGL or a connection the quiet
   drawing with an "open in Google Maps" link stays. */
import { $, $$, reduceMotion } from '../core/dom.js';

let loading = null;
function loadLib(js, css) {
  if (window.maplibregl) return Promise.resolve(window.maplibregl);
  if (loading) return loading;
  loading = new Promise((resolve, reject) => {
    if (!document.querySelector(`link[href="${css}"]`)) {
      const l = document.createElement('link');
      l.rel = 'stylesheet'; l.href = css;
      document.head.appendChild(l);
    }
    const s = document.createElement('script');
    s.src = js; s.async = true;
    s.onload = () => (window.maplibregl ? resolve(window.maplibregl) : reject(new Error('map library missing')));
    s.onerror = () => { loading = null; reject(new Error('map library failed')); };
    document.head.appendChild(s);
  });
  return loading;
}

function webgl() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; }
}

/* the store switcher works with or without the map: it swaps the card's details and tells the map */
function initStores(visit) {
  const tabs = $$('.visit__tab', visit);
  if (tabs.length < 2) return () => {};
  const panels = $$('.visit__store', visit);
  const pick = (i, from) => {
    tabs.forEach((t, k) => { const on = k === i; t.classList.toggle('is-on', on); t.setAttribute('aria-selected', on ? 'true' : 'false'); t.tabIndex = on ? 0 : -1; });
    panels.forEach((p, k) => {
      if (k === i) { p.hidden = false; requestAnimationFrame(() => p.classList.add('is-on')); }
      else { p.classList.remove('is-on'); p.hidden = true; }
    });
    if (from !== 'map') visit.dispatchEvent(new CustomEvent('visit:store', { detail: { i } }));
  };
  const onClick = (e) => { const t = e.target.closest('.visit__tab'); if (t) pick(Number(t.dataset.store)); };
  const onKey = (e) => {
    const k = tabs.indexOf(document.activeElement);
    if (k < 0) return;
    const fwd = document.dir === 'rtl' ? 'ArrowLeft' : 'ArrowRight', back = document.dir === 'rtl' ? 'ArrowRight' : 'ArrowLeft';
    const n = e.key === fwd ? k + 1 : e.key === back ? k - 1 : null;
    if (n === null) return;
    e.preventDefault();
    const j = (n + tabs.length) % tabs.length;
    tabs[j].focus(); pick(j);
  };
  const onMap = (e) => pick(e.detail.i, 'map');
  visit.addEventListener('click', onClick);
  visit.addEventListener('keydown', onKey);
  visit.addEventListener('map:store', onMap);
  return () => { visit.removeEventListener('click', onClick); visit.removeEventListener('keydown', onKey); visit.removeEventListener('map:store', onMap); };
}

export function initMap(root) {
  const visitOffs = $$('[data-visit]', root).map(initStores);
  const els = $$('[data-map]', root);
  if (!els.length || !('IntersectionObserver' in window)) return () => visitOffs.forEach((f) => f());
  const maps = [];
  const io = new IntersectionObserver((ens) => ens.forEach((en) => {
    if (!en.isIntersecting) return;
    io.unobserve(en.target);
    start(en.target).then((m) => m && maps.push(m)).catch(() => {});
  }), { rootMargin: '600px 0px' });
  els.forEach((el) => io.observe(el));
  return () => { visitOffs.forEach((f) => f()); io.disconnect(); maps.forEach((m) => { try { m.remove(); } catch { /* gone */ } }); };
}

async function start(el) {
  if (!webgl()) return null;
  const lib = await loadLib(el.dataset.js, el.dataset.css);
  const lat = Number(el.dataset.lat), lng = Number(el.dataset.lng), zoom = Number(el.dataset.zoom || 14);
  const still = reduceMotion();
  const map = new lib.Map({
    container: el,
    style: el.dataset.style,
    center: still ? [lng, lat] : [lng + .6, lat - .35],
    zoom: still ? zoom : 7.2,
    pitch: still ? 30 : 0,
    bearing: still ? -12 : 0,
    attributionControl: { compact: true },
    cooperativeGestures: true,
  });
  map.addControl(new lib.NavigationControl({ showCompass: false }), document.dir === 'rtl' ? 'top-left' : 'top-right');
  let stores = [];
  try { stores = JSON.parse(el.dataset.stores || '[]'); } catch { stores = []; }
  if (!stores.length) stores = [{ lat, lng, label: el.dataset.label || '' }];
  const visit = el.closest('.visit');
  const pins = stores.map((st, i) => {
    const pin = document.createElement('button');
    pin.type = 'button';
    pin.className = 'wcpin' + (i === 0 ? ' is-on' : '');
    pin.setAttribute('aria-label', st.label || '');
    pin.innerHTML = '<svg viewBox="0 0 72.35 100" aria-hidden="true"><use href="#wc-mark"></use></svg>';
    if (stores.length > 1) pin.addEventListener('click', () => { go(i); visit?.dispatchEvent(new CustomEvent('map:store', { detail: { i } })); });
    else pin.tabIndex = -1;
    new lib.Marker({ element: pin, anchor: 'center' }).setLngLat([st.lng, st.lat]).addTo(map);
    return pin;
  });
  const go = (i) => {
    const st = stores[i];
    if (!st) return;
    pins.forEach((p, k) => p.classList.toggle('is-on', k === i));
    map.flyTo({ center: [st.lng, st.lat], zoom, pitch: still ? 30 : 48, bearing: still ? -12 : -14, duration: still ? 0 : 2600, curve: 1.4, essential: false });
  };
  visit?.addEventListener('visit:store', (e) => go(e.detail.i));
  map.once('load', () => {
    el.closest('.visit')?.classList.add('is-live');
    if (!still) {
      const io = new IntersectionObserver(([en]) => {
        if (!en.isIntersecting) return;
        io.disconnect();
        map.flyTo({ center: [lng, lat], zoom, pitch: 48, bearing: -14, duration: 4200, curve: 1.5, essential: false });
      }, { threshold: .45 });
      io.observe(el);
    }
  });
  map.on('error', () => {});
  return map;
}
