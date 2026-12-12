/* Adverts in the site's own style. When the owner opens the home page with adverts, they take turns
   (the thin bars are their clock); everywhere, an advert's niches rise in as it comes into view. */
import { $, $$, on, t, isRtl } from '../core/dom.js';

export function initAds(root) {
  const offs = [];
  // niches rising in, once, as an advert comes into view
  const blocks = $$('[data-ad]', root);
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((ens) => ens.forEach((en) => { if (en.isIntersecting) { en.target.classList.add('is-in'); io.unobserve(en.target); } }), { threshold: .25 });
    blocks.forEach((b) => io.observe(b));
    offs.push(() => io.disconnect());
  } else {
    document.documentElement.classList.add('no-io');
  }

  const stage = $('[data-adstage]', root);
  if (stage) offs.push(initStage(stage));
  $$('[data-sigc]', root).forEach((sec) => offs.push(initSigc(sec)));
  $$('.adpic', root).forEach((sec) => { const b = $('[data-ad-bottle] .adpic__bottle', sec); if (b) offs.push(drift(sec, sec, [{ el: b, x: .012, y: .016, r: 1.4 }, ...$$('.adpic__words', sec).map((el) => ({ el, x: -.004, y: -.005, r: 0 }))])); });
  return () => offs.forEach((f) => f && f());
}

/* a signature card: its bottle follows the pointer a little (the title's two words drift the other way, nearer the
   card), and the notch at its foot leads to the next screen */
function initSigc(sec) {
  const offs = [];
  offs.push(on($('[data-sigc-next]', sec), 'click', () => {
    if (matchMedia('(hover: hover) and (pointer: fine)').matches) window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
    else (sec.nextElementSibling || sec).scrollIntoView({ behavior: 'smooth', block: 'start' });
  }));
  const bottle = $('[data-sigc-bottle]', sec);
  const card = $('.sigc__card', sec);
  if (bottle && card) offs.push(drift(sec, card, [{ el: bottle, x: .012, y: .016, r: 1.4 }, ...$$('.sigc__w', sec).map((el, i) => ({ el, x: i ? -.006 : -.004, y: -.005, r: 0 }))]));
  return () => offs.forEach((f) => f());
}

/* things that follow the pointer over an area, each by its own share of the box's size (x, y) and a little turn (r,
   degrees), easing in and back to rest when the pointer leaves; mouse only, and never with reduced motion */
function drift(area, box, items) {
  if (!matchMedia('(hover: hover) and (pointer: fine)').matches || matchMedia('(prefers-reduced-motion: reduce)').matches) return () => {};
  let tx = 0, ty = 0, x = 0, y = 0, raf = 0;
  const tick = () => {
    x += (tx - x) * .07; y += (ty - y) * .07;
    const w = box.clientWidth, h = box.clientHeight;
    items.forEach((it) => { it.el.style.transform = 'translate3d(' + (x * w * it.x).toFixed(2) + 'px, ' + (y * h * it.y).toFixed(2) + 'px, 0)' + (it.r ? ' rotate(' + (x * it.r).toFixed(2) + 'deg)' : ''); });
    raf = Math.abs(tx - x) + Math.abs(ty - y) > .001 ? requestAnimationFrame(tick) : 0;
  };
  const go = () => { if (!raf) raf = requestAnimationFrame(tick); };
  const clamp = (v) => Math.max(-1, Math.min(1, v));
  const offs = [
    on(area, 'pointermove', (e) => {
      const r = box.getBoundingClientRect();
      tx = clamp(((e.clientX - r.left) / r.width - .5) * 2);
      ty = clamp(((e.clientY - r.top) / r.height - .5) * 2);
      go();
    }),
    on(area, 'pointerleave', () => { tx = 0; ty = 0; go(); }),
  ];
  return () => { offs.forEach((f) => f()); cancelAnimationFrame(raf); };
}

function initStage(stage) {
  const slides = $$('[data-ad-slide]', stage);
  const bars = $$('.adstage__bars i', stage);
  const toggle = $('[data-adstage-toggle]', stage);
  const n = slides.length;
  if (n < 2) { slides[0]?.classList.add('is-in'); return () => {}; }
  stage.style.setProperty('--dur', `${Number(stage.dataset.interval || 7)}s`);
  let index = 0;
  let userPaused = false;
  const holds = new Set();
  const offs = [];
  const setPaused = () => stage.classList.toggle('is-paused', userPaused || holds.size > 0);
  const setHold = (why, onOff) => { onOff ? holds.add(why) : holds.delete(why); setPaused(); };
  const restart = () => {
    bars.forEach((b, i) => { b.classList.toggle('is-done', i < index); b.classList.remove('is-active'); });
    const b = bars[index];
    if (b) { void b.offsetWidth; b.classList.add('is-active'); }
  };
  const show = (i) => {
    i = (i + n) % n;
    if (i === index) return;
    index = i;
    slides.forEach((s, k) => {
      const onNow = k === i;
      s.classList.toggle('is-active', onNow);
      s.toggleAttribute('inert', !onNow);
      s.setAttribute('aria-hidden', onNow ? 'false' : 'true');
      if (onNow) s.classList.add('is-in');
    });
    restart();
    shade();
    // the header and the cursor read the new colour beneath them, halfway through the fade and once it settles
    setTimeout(() => window.dispatchEvent(new Event('wc:surface')), 550);
    setTimeout(() => window.dispatchEvent(new Event('wc:surface')), 1150);
  };
  // a light advert (dark words) turns the stage's own controls dark too
  const shade = () => stage.classList.toggle('on-light', !!slides[index].querySelector('.adpic--dark'));
  shade();
  slides[0].classList.add('is-in');
  restart();
  offs.push(on(stage, 'animationend', (e) => {
    if (e.animationName === 'barfill' && e.target.parentElement === bars[index] && !userPaused && !holds.size) show(index + 1);
  }));
  offs.push(on($('[data-adstage-next]', stage), 'click', () => show(index + 1)));
  offs.push(on($('[data-adstage-prev]', stage), 'click', () => show(index - 1)));
  offs.push(on(toggle, 'click', () => {
    userPaused = !userPaused;
    setPaused();
    toggle.setAttribute('aria-label', userPaused ? t('js.play') : t('js.pause'));
  }));
  offs.push(on(stage, 'focusin', () => setHold('focus', true)));
  offs.push(on(stage, 'focusout', (e) => { if (!stage.contains(e.relatedTarget)) setHold('focus', false); }));
  offs.push(on(stage, 'keydown', (e) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); show(index + (isRtl() ? -1 : 1)); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); show(index + (isRtl() ? 1 : -1)); }
  }));
  offs.push(on(document, 'visibilitychange', () => setHold('hidden', document.hidden)));
  const io = new IntersectionObserver(([en]) => setHold('offscreen', !en.isIntersecting), { threshold: .2 });
  io.observe(stage);
  return () => { offs.forEach((f) => f()); io.disconnect(); };
}
