/* White Circle storefront — starts the shared frame once, then each page's behaviour,
   and re-runs the page part after every in-place navigation. */
import { $ } from './core/dom.js';
import { initRouter } from './core/router.js';
import { warmPage, warmEffects } from './core/warm.js';
import { initDrawers, closeAll } from './ui/drawers.js';
import { initCart } from './ui/cart.js';
import { initWish, syncWish } from './ui/wish.js';
import { initSearch } from './ui/search.js';
import { initShowcase } from './ui/showcase.js';
import { initAds } from './ui/ads.js';
import { initMap } from './ui/map.js';
import { initRails } from './ui/rail.js';
import { initGlass, initReveals } from './ui/glass.js';
import { initCursor } from './ui/cursor.js';
import { initPeek } from './ui/peek.js';
import { initFooter } from './ui/footer.js';
import { initPager, refreshPager } from './core/pager.js';
import { initCredits } from './ui/credits.js';
import { initLanding } from './ui/landing.js';
import { initReader } from './ui/reader.js';
import { initEditorial } from './ui/editorial.js';
import { initMega, initDoors, initValues, syncNav } from './ui/chrome.js';
import { initShop } from './pages/shop.js';
import { initProduct } from './pages/product.js';
import { initCheckout } from './pages/checkout.js';
import { initOrder, initWishlist, initContact } from './pages/misc.js';

const pageInits = {
  home: [initLanding, initShowcase, initAds, initRails, initDoors, initValues, initMap, initReveals, initReader],
  shop: [initShop, initReveals],
  product: [initProduct, initRails, initReveals],
  checkout: [initCheckout],
  order: [initOrder],
  wishlist: [initWishlist, initReveals],
  contact: [initContact, initMap],
  about: [initValues, initMap, initReveals, initAds, initReader],
  list: [initReveals],
};

let cleanups = [];

function startPage(main) {
  cleanups.forEach((f) => { try { f && f(); } catch { /* ignore */ } });
  cleanups = [];
  if (!main) return;
  const page = main.dataset.page;
  // every page's titles arrive letter by letter; the rest belongs to the page
  for (const init of [initEditorial, ...(pageInits[page] || [initReveals])]) {
    try { const c = init(main); if (typeof c === 'function') cleanups.push(c); }
    catch (e) { console.error(e); }
  }
  cleanups.push(warmPage(main));
  syncWish(main);
  syncNav();
  document.documentElement.dataset.page = page || '';
  requestAnimationFrame(() => refreshPager());
}

/* the first-load screen lifts once the fonts and the first screen's pictures are ready (never longer than 2.5s), so
   the page is first seen settled, not assembling itself */
function lift() {
  const root = document.documentElement;
  if (!root.classList.contains('booting')) return;
  const first = [...document.querySelectorAll('main img')].filter((i) => i.loading !== 'lazy').slice(0, 3);
  const ready = Promise.all([
    document.fonts ? document.fonts.ready : Promise.resolve(),
    ...first.map((i) => (i.decode ? i.decode().catch(() => {}) : Promise.resolve())),
  ]);
  const go = () => requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('booting')));
  Promise.race([ready, new Promise((r) => setTimeout(r, 2500))]).then(go, go);
}

function boot() {
  initDrawers();
  initCart();
  initWish();
  initSearch();
  initGlass();
  initMega();
  initCursor();
  initPeek();
  initFooter();
  initPager();
  initCredits();
  warmEffects();
  lift();
  initRouter({
    before: () => {
      window.dispatchEvent(new Event('wc:navigate'));
      closeAll();
      document.documentElement.classList.remove('is-reel');
      document.querySelector('[data-peek]')?.classList.remove('is-open');
    },
    after: (main) => { startPage(main); requestAnimationFrame(() => window.dispatchEvent(new Event('wc:surface'))); },
  });
  startPage($('main'));
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();
