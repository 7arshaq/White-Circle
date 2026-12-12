/* Product page: photos that slide by themselves, sizes and prices, add to bag, WhatsApp,
   a buy bar on phones, and the scent chapter that turns the page into the product's colour. */
import { $, $$, on, t, money, reduceMotion, isRtl, esc, lockScroll, unlockScroll, trapFocus } from '../core/dom.js';
import { add } from '../ui/cart.js';
import { toast } from '../ui/toast.js';
import { syncWish } from '../ui/wish.js';
import { waLink, waCart, waRestock } from '../core/wa.js';

export function initProduct(root) {
  const pdp = $('[data-product]', root);
  if (!pdp) return null;
  const offs = [];
  const variants = JSON.parse(pdp.dataset.variants || '[]');
  let vid = $('[data-variant]:checked', pdp)?.value || variants[0]?.id;

  offs.push(gallery($('[data-gallery]', pdp)));
  offs.push(stage($('[data-pstage]', pdp)));

  /* sizes and price */
  const now = $('[data-now]', pdp);
  const was = $('[data-was]', pdp);
  const wasV = $('[data-was-v]', pdp);
  const off = $('[data-off]', pdp);
  const stock = $('[data-stock-line]', pdp);
  const wa = $('[data-wa-product]', pdp);
  const barPrices = $$('[data-buybar-price]', pdp);
  const qtyIn = $('[data-qty-input]', pdp);
  const addBtn = $('[data-add-main]', pdp);
  const waText = wa && $('[data-wa-text]', wa);
  // the WhatsApp button always carries this size and the quantity chosen (or asks about a restock when sold out)
  let syncWa = () => {};

  const setVariant = (id) => {
    const v = variants.find((x) => x.id === id) || variants[0];
    if (!v) return;
    vid = v.id;
    swapText(now, money(v.price));
    barPrices.forEach((b) => { b.textContent = money(v.price); });
    was.hidden = !v.was;
    if (v.was) wasV.textContent = money(v.was);
    off.hidden = !v.off;
    if (v.off) off.textContent = off.textContent.replace(/\d+/, String(v.off));
    if (stock) {
      stock.classList.remove('is-low', 'is-out');
      if (v.stock === 0) { stock.textContent = t('js.soldout'); stock.classList.add('is-out'); }
      else if (v.stock !== null && v.stock <= 5) { stock.textContent = (pdp.dataset.tLow || '{n}').replace('{n}', v.stock); stock.classList.add('is-low'); }
      else stock.textContent = pdp.dataset.tIn || '';
    }
    if (wa && v.wa) wa.href = v.wa;
    syncWa();
    const max = v.stock === null ? 10 : Math.max(1, Math.min(10, v.stock));
    qtyIn.max = String(max);
    if (Number(qtyIn.value) > max) qtyIn.value = String(max);
  };
  offs.push(on(pdp, 'change', (e) => { if (e.target.matches('[data-variant]')) setVariant(e.target.value); }));
  setVariant(vid);

  /* quantity */
  const clampQty = (n) => Math.max(1, Math.min(Number(qtyIn.max || 10), n || 1));
  offs.push(on($('[data-qty-dec]', pdp), 'click', () => { qtyIn.value = String(clampQty(Number(qtyIn.value) - 1)); }));
  offs.push(on($('[data-qty-inc]', pdp), 'click', () => { qtyIn.value = String(clampQty(Number(qtyIn.value) + 1)); }));
  offs.push(on(qtyIn, 'change', () => { qtyIn.value = String(clampQty(Number(qtyIn.value))); syncWa(); }));
  offs.push(on($('[data-qty-dec]', pdp), 'click', () => syncWa()));
  offs.push(on($('[data-qty-inc]', pdp), 'click', () => syncWa()));
  syncWa = () => {
    if (!wa) return;
    const v = variants.find((x) => x.id === vid) || variants[0];
    if (!v) return;
    const brand = pdp.dataset.brand || '', name = pdp.dataset.name || '';
    const inStock = v.in !== false && v.stock !== 0;
    wa.href = waLink(inStock ? waCart([{ brand, name, size: v.label, qty: clampQty(Number(qtyIn.value)), unit: v.price }]) : waRestock(brand, name, v.label));
    if (waText) waText.textContent = inStock ? wa.dataset.tWa : wa.dataset.tRestock;
  };
  syncWa();

  /* add to bag (button morphs to "Added", then back) */
  const doAdd = async (btn) => {
    if (!btn || btn.disabled) return;
    await add(pdp.dataset.id, vid, clampQty(Number(qtyIn.value)));
    if (btn === addBtn) {
      addBtn.classList.add('is-done');
      clearTimeout(addBtn._t);
      addBtn._t = setTimeout(() => addBtn.classList.remove('is-done'), 1600);
    }
  };
  offs.push(on(addBtn, 'click', () => doAdd(addBtn)));
  offs.push(on($('[data-add-bar]', pdp), 'click', (e) => doAdd(e.currentTarget)));

  /* buy bar on phones once the main button scrolls away */
  const bar = $('[data-buybar]', pdp);
  if (bar && addBtn) {
    // beside the bar, the WhatsApp button turns from "chat with us" into ordering this very perfume (its size and
    // quantity too), and back again when the bar leaves
    const float = $('[data-wafloat]');
    const label = float && $('.wafloat__label', float);
    const chat = float && { href: float.dataset.chat || float.href, name: float.dataset.name || float.getAttribute('aria-label'), text: label.dataset.text || label.textContent };
    if (float) { float.dataset.chat = chat.href; float.dataset.name = chat.name; label.dataset.text = chat.text; }
    let on = false, past = false, foot = false;
    const pair = () => {
      if (!float || !wa) return;
      float.classList.toggle('is-order', on);
      float.href = on ? wa.href : chat.href;
      float.setAttribute('aria-label', on ? (waText?.textContent || chat.name) : chat.name);
      label.textContent = on ? (waText?.textContent === wa.dataset.tRestock ? wa.dataset.tAsk : wa.dataset.tOrder) : chat.text;
    };
    const set = () => {
      const show = past && !foot && getComputedStyle(bar).display !== 'none';
      if (show === on) return;
      on = show;
      bar.classList.toggle('is-on', on);
      bar.setAttribute('aria-hidden', on ? 'false' : 'true');
      $('button', bar).tabIndex = on ? 0 : -1;
      document.documentElement.classList.toggle('has-buybar', on);
      pair();
    };
    // read on every scroll: a jump back to the top passes the button without ever showing it
    let look = 0;
    const onPast = () => { if (!look) look = requestAnimationFrame(() => { look = 0; past = addBtn.getBoundingClientRect().bottom < 64; set(); }); };
    window.addEventListener('scroll', onPast, { passive: true });
    window.addEventListener('resize', onPast, { passive: true });
    onPast();
    const footer = $('.ftr');
    const io2 = footer && new IntersectionObserver(([en]) => { foot = en.isIntersecting; set(); }, { threshold: 0 });
    footer && io2.observe(footer);
    const mo = wa && new MutationObserver(() => { if (on) pair(); });
    mo?.observe(wa, { attributes: true, attributeFilter: ['href'] });
    offs.push(() => { cancelAnimationFrame(look); window.removeEventListener('scroll', onPast); window.removeEventListener('resize', onPast); io2?.disconnect(); mo?.disconnect(); on = false; pair(); document.documentElement.classList.remove('has-buybar'); });
  }

  /* the scent chapter: the page takes on the product's colour while it is in view */
  const chapter = $('[data-chapter]', pdp);
  const main = pdp.closest('main');
  if (chapter && main) {
    // while the colour changes (1000 ms, see pages.css), children follow main's timeline instead of their own
    let fadeTimer = 0;
    const setChapter = (on) => {
      if (main.classList.contains('is-chapter') === on) return;
      main.classList.add('is-fading');
      main.classList.toggle('is-chapter', on);
      clearTimeout(fadeTimer);
      fadeTimer = setTimeout(() => { main.classList.remove('is-fading'); window.dispatchEvent(new Event('wc:surface')); }, 1060);
      setTimeout(() => window.dispatchEvent(new Event('wc:surface')), 520); // the cursor and header re-read the colour beneath them
    };
    // the colour arrives as the chapter reaches the middle of the screen and stays for the rest of the page
    // (related perfumes included) until the footer; scrolling back above the chapter returns the white floor
    let raf = 0;
    const check = () => { raf = 0; setChapter(chapter.getBoundingClientRect().top < window.innerHeight * .62); };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(check); };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    check();
    offs.push(() => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      cancelAnimationFrame(raf); clearTimeout(fadeTimer);
      main.classList.remove('is-chapter', 'is-fading');
    });
  }

  /* fragrance pyramid: hovering a note lights its part of the mark */
  const pyramid = $('[data-pyramid]', pdp);
  if (pyramid) {
    $$('.pyramid__row', pyramid).forEach((row) => {
      offs.push(on(row, 'pointerenter', () => { pyramid.dataset.on = row.dataset.part; }));
      offs.push(on(row, 'focus', () => { pyramid.dataset.on = row.dataset.part; }));
    });
    offs.push(on(pyramid, 'pointerleave', () => { delete pyramid.dataset.on; }));
    // gently walk through the three parts once when the chapter first appears
    const io = new IntersectionObserver(([en]) => {
      if (!en.isIntersecting || reduceMotion()) return;
      io.disconnect();
      const parts = $$('.pyramid__row', pyramid).map((r) => r.dataset.part);
      // starts once the page has finished turning into its colour, so it never competes with that change
      parts.forEach((p, i) => setTimeout(() => { if (!pyramid.matches(':hover')) pyramid.dataset.on = p; }, 1200 + i * 900));
      setTimeout(() => { if (!pyramid.matches(':hover')) delete pyramid.dataset.on; }, 1200 + parts.length * 900);
    }, { threshold: .5 });
    io.observe(pyramid);
    offs.push(() => io.disconnect());
  }

  /* share: WhatsApp, Facebook and X are plain links; copy puts the address on the clipboard; on phones the
     system share sheet is offered as well */
  const more = $('[data-share]', pdp);
  if (more && navigator.share) more.hidden = false;
  offs.push(on(more, 'click', async (e) => {
    const b = e.currentTarget;
    try { await navigator.share({ title: b.dataset.title, url: b.dataset.url || location.href }); } catch { /* cancelled */ }
  }));
  offs.push(on($('[data-share-copy]', pdp), 'click', async (e) => {
    const b = e.currentTarget;
    try { await navigator.clipboard.writeText(b.dataset.url || location.href); } catch { return; }
    b.classList.add('is-done');
    toast(t('js.copied'), { ms: 2000 });
    setTimeout(() => b.classList.remove('is-done'), 1600);
  }));

  syncWish(pdp);
  return () => offs.forEach((f) => f && f());
}

/* Crossfade a number when it changes (with a hint of blur, so two states never overlap visibly). */
function swapText(el, text) {
  if (!el || el.textContent === text) return;
  if (reduceMotion()) { el.textContent = text; return; }
  el.animate([{ opacity: 1, filter: 'blur(0)' }, { opacity: 0, filter: 'blur(3px)' }], { duration: 140, easing: 'ease-in' }).finished.then(() => {
    el.textContent = text;
    el.animate([{ opacity: 0, filter: 'blur(3px)', transform: 'translateY(3px)' }, { opacity: 1, filter: 'blur(0)', transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.23,1,.32,1)' });
  });
}

/* Photos: swipe, thumbnails, dots, auto-advance (paused while the customer looks), full-screen view. */
function gallery(g) {
  if (!g) return () => {};
  const track = $('[data-gallery-track]', g);
  const slides = $$('.gallery__slide', g);
  const dots = $$('.gallery__dot', g);
  const thumbs = $$('.gallery__thumb', g);
  const n = slides.length;
  const offs = [];
  let index = 0;
  let timer = 0;
  let hold = false;
  let visible = true;
  const dur = Number(g.dataset.autoplay || 4.5);
  g.style.setProperty('--dur', `${dur}s`);

  const setActive = (i) => {
    index = i;
    dots.forEach((d, k) => { d.classList.toggle('is-active', k === i); });
    thumbs.forEach((b, k) => { b.classList.toggle('is-active', k === i); b.setAttribute('aria-selected', k === i ? 'true' : 'false'); });
    // restart the dot's progress
    const d = dots[i];
    if (d) { const bar = $('i', d); if (bar) { bar.style.animation = 'none'; void bar.offsetWidth; bar.style.animation = ''; } }
  };
  const goTo = (i, smooth = true) => {
    i = (i + n) % n;
    track.scrollTo({ left: (isRtl() ? -1 : 1) * i * track.clientWidth, behavior: smooth && !reduceMotion() ? 'smooth' : 'auto' });
    setActive(i);
  };
  const play = () => {
    clearTimeout(timer);
    g.classList.toggle('is-playing', n > 1 && !hold && visible && !document.hidden && !reduceMotion());
    if (n < 2 || hold || !visible || document.hidden || reduceMotion()) return;
    timer = setTimeout(() => { goTo(index + 1); play(); }, dur * 1000);
  };
  const pause = (ms = 9000) => {
    hold = true; play();
    clearTimeout(g._resume);
    g._resume = setTimeout(() => { hold = false; play(); }, ms);
  };

  let raf = 0;
  offs.push(on(track, 'scroll', () => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      const w = track.clientWidth || 1;
      const i = Math.round(Math.abs(track.scrollLeft) / w);
      if (i !== index && i >= 0 && i < n) setActive(i);
    });
  }, { passive: true }));
  offs.push(on(track, 'pointerdown', () => pause()));
  offs.push(on(track, 'wheel', () => pause(), { passive: true }));
  offs.push(on(track, 'keydown', (e) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); goTo(index + (isRtl() ? -1 : 1)); pause(); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); goTo(index + (isRtl() ? 1 : -1)); pause(); }
  }));
  thumbs.forEach((b) => offs.push(on(b, 'click', () => { goTo(Number(b.dataset.goto)); pause(12000); })));
  offs.push(on(g, 'pointerenter', (e) => { if (e.pointerType === 'mouse') { hold = true; play(); } }));
  offs.push(on(g, 'pointerleave', (e) => { if (e.pointerType === 'mouse') { hold = false; play(); } }));
  offs.push(on(document, 'visibilitychange', play));
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; play(); }, { threshold: .4 });
  io.observe(g);

  /* full-screen view */
  // the light on the cut-out bottle follows the pointer (a mouse), like the glint on the framed pictures
  let lr = 0, lx = 0, ly = 0;
  offs.push(on(g, 'pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    lx = e.clientX; ly = e.clientY;
    if (lr) return;
    lr = requestAnimationFrame(() => {
      lr = 0;
      const gl = slides[index]?.querySelector('.pstage__gloss');
      if (!gl) return;
      const r = gl.getBoundingClientRect();
      gl.style.setProperty('--gx', `${(((lx - r.left) / r.width) * 100).toFixed(1)}%`);
      gl.style.setProperty('--gy', `${(((ly - r.top) / r.height) * 100).toFixed(1)}%`);
      gl.classList.add('is-lit');
    });
  }));
  offs.push(on(g, 'pointerleave', () => slides.forEach((sl) => sl.querySelector('.pstage__gloss')?.classList.remove('is-lit'))));
  offs.push(on(g, 'click', (e) => {
    const z = e.target.closest('[data-zoom]');
    if (!z) return;
    openLightbox(slides.map((s) => $('img', s)?.dataset.full || $('img', s)?.currentSrc).filter(Boolean), Number(z.dataset.zoom));
    pause(15000);
  }));

  play();
  return () => { offs.forEach((f) => f()); io.disconnect(); clearTimeout(timer); clearTimeout(g._resume); };
}

function openLightbox(srcs, start) {
  if (!srcs.length) return;
  let i = start;
  const d = document.createElement('dialog');
  d.className = 'lightbox';
  d.innerHTML = `<img class="lightbox__img" alt="">
    <button class="iconbtn lightbox__close" type="button" aria-label="${esc(document.documentElement.lang === 'ar' ? 'إغلاق' : 'Close')}"><svg class="i" aria-hidden="true"><use href="#i-close"></use></svg></button>
    ${srcs.length > 1 ? `<button class="iconbtn lightbox__prev" type="button" aria-label="‹"><svg class="i dir flip" aria-hidden="true"><use href="#i-chevron"></use></svg></button><button class="iconbtn lightbox__next" type="button" aria-label="›"><svg class="i dir" aria-hidden="true"><use href="#i-chevron"></use></svg></button>` : ''}
    <p class="lightbox__n num"></p>`;
  document.body.appendChild(d);
  const img = $('.lightbox__img', d);
  const num = $('.lightbox__n', d);
  const show = (k) => {
    i = (k + srcs.length) % srcs.length;
    img.style.opacity = '0';
    const tmp = new Image();
    tmp.onload = () => { img.src = srcs[i]; img.style.opacity = '1'; };
    tmp.src = srcs[i];
    num.textContent = srcs.length > 1 ? `${i + 1} / ${srcs.length}` : '';
  };
  const closeIt = () => { d.classList.remove('is-open'); setTimeout(() => { d.close(); d.remove(); unlockScroll(); release(); }, 260); };
  $('.lightbox__close', d).addEventListener('click', closeIt);
  $('.lightbox__prev', d)?.addEventListener('click', () => show(i - 1));
  $('.lightbox__next', d)?.addEventListener('click', () => show(i + 1));
  d.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); closeIt(); } });
  d.addEventListener('click', (e) => { if (e.target === d) closeIt(); });
  d.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') show(i + (isRtl() ? -1 : 1));
    if (e.key === 'ArrowLeft') show(i + (isRtl() ? 1 : -1));
  });
  let sx = 0;
  d.addEventListener('pointerdown', (e) => { sx = e.clientX; });
  d.addEventListener('pointerup', (e) => { const dx = e.clientX - sx; if (Math.abs(dx) > 50) show(i + ((dx < 0) !== isRtl() ? 1 : -1)); });
  lockScroll();
  const release = trapFocus(d);
  d.show();
  $('.lightbox__close', d).focus({ preventScroll: true });
  d.dataset.surface = 'dark';
  show(i);
  requestAnimationFrame(() => d.classList.add('is-open'));
}


/* UI V2's product stage: the cut-out bottle first, the photos one tap away. A tap on a thumbnail cross-fades to it;
   the stage moves on by itself only when the perfume has no cut-out (then it shows its photos in turn, resting while
   looked at). A tap on the picture opens it full screen. */
function stage(g) {
  if (!g) return () => {};
  const slides = $$('.pstage__slide', g);
  const thumbs = $$('.pstage__thumb', g);
  const n = slides.length;
  const offs = [];
  const auto = Number(g.dataset.autoplay || 0);
  let index = 0, timer = 0, hold = false, visible = true;
  const show = (i) => {
    i = (i + n) % n;
    if (i === index) return;
    slides[index]?.classList.remove('is-active');
    slides[index]?.setAttribute('aria-hidden', 'true');
    slides[index]?.querySelector('button')?.setAttribute('tabindex', '-1');
    index = i;
    slides[i].classList.add('is-active');
    slides[i].removeAttribute('aria-hidden');
    slides[i].querySelector('button')?.removeAttribute('tabindex');
    thumbs.forEach((b, k) => { b.classList.toggle('is-active', k === i); b.setAttribute('aria-selected', k === i ? 'true' : 'false'); });
  };
  const play = () => {
    clearTimeout(timer);
    if (!auto || n < 2 || hold || !visible || document.hidden || reduceMotion()) return;
    timer = setTimeout(() => { show(index + 1); play(); }, auto * 1000);
  };
  thumbs.forEach((b) => offs.push(on(b, 'click', () => { show(Number(b.dataset.goto)); hold = true; play(); })));
  offs.push(on(g, 'keydown', (e) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); show(index + (isRtl() ? -1 : 1)); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); show(index + (isRtl() ? 1 : -1)); }
  }));
  offs.push(on(g, 'pointerenter', (e) => { if (e.pointerType === 'mouse') { hold = true; play(); } }));
  offs.push(on(g, 'pointerleave', (e) => { if (e.pointerType === 'mouse') { hold = false; play(); } }));
  offs.push(on(document, 'visibilitychange', play));
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; play(); }, { threshold: .4 });
  io.observe(g);
  offs.push(on(g, 'click', (e) => {
    const z = e.target.closest('[data-zoom]');
    if (!z) return;
    openLightbox(slides.map((sl) => $('img', sl)?.dataset.full || $('img', sl)?.currentSrc).filter(Boolean), Number(z.dataset.zoom));
  }));
  play();
  return () => { offs.forEach((fn) => fn()); io.disconnect(); clearTimeout(timer); };
}
