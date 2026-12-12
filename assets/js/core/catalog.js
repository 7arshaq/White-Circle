/* The compact product list (names, prices, images) used by search and the bag.
   Fetched once per session and language. */
import { api, cfg } from './dom.js';

let promise = null;
let byId = new Map();
let list = [];

export function loadCatalog(force = false) {
  const key = `wc.catalog.${cfg().lang}`;
  if (!force && promise) return promise;
  if (!force) {
    try {
      const cached = JSON.parse(sessionStorage.getItem(key) || 'null');
      if (cached && Date.now() - cached.at < 5 * 60 * 1000) {
        set(cached.products);
        promise = Promise.resolve(list);
        // refresh quietly in the background
        api('/catalog').then((d) => { set(d.products); sessionStorage.setItem(key, JSON.stringify({ at: Date.now(), products: d.products })); }).catch(() => {});
        return promise;
      }
    } catch { /* ignore */ }
  }
  promise = api('/catalog').then((d) => {
    set(d.products);
    try { sessionStorage.setItem(key, JSON.stringify({ at: Date.now(), products: d.products })); } catch { /* full */ }
    return list;
  }).catch((e) => { promise = null; throw e; });
  return promise;
}

function set(products) {
  list = products || [];
  byId = new Map(list.map((p) => [p.id, p]));
}

export const product = (id) => byId.get(id);
export const variant = (id, vid) => byId.get(id)?.v.find((v) => v.id === vid);
export const products = () => list;
