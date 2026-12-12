/* Horizontal product rails. Rails marked data-autoplay move on by themselves (New arrivals),
   pausing whenever the customer touches, hovers, focuses or scrolls them away. */
import { $, $$, on, reduceMotion, isRtl, finePointer } from '../core/dom.js';

export function initRails(root) {
  const offs = [];
  $$('[data-rail]', root).forEach((rail) => offs.push(rail_(rail)));
  return () => offs.forEach((f) => f());
}

function rail_(rail) {
  const track = $('[data-rail-track]', rail);
  const prev = $('[data-rail-prev]', rail);
  const next = $('[data-rail-next]', rail);
  const bar = $('[data-rail-progress]', rail);
  const auto = Number(rail.dataset.autoplay || 0);
  const offs = [];
  let timer = 0;
  let hold = false;
  let peeking = false; // a perfume in this row has its pop-up open: the row stays where it is
  let visible = false;

  const step = () => {
    const card = track.firstElementChild;
    if (!card) return 0;
    const gap = parseFloat(getComputedStyle(track).columnGap || '0') || 0;
    return card.getBoundingClientRect().width + gap;
  };
  const maxScroll = () => track.scrollWidth - track.clientWidth;
  const pos = () => Math.abs(track.scrollLeft); // RTL scrollLeft is negative
  const update = () => {
    const max = maxScroll();
    rail.classList.toggle('is-static', max <= 2);
    if (prev) prev.disabled = pos() <= 2;
    if (next) next.disabled = pos() >= max - 2;
    if (bar) {
      const visibleShare = track.clientWidth / track.scrollWidth;
      const p = max > 0 ? visibleShare + (1 - visibleShare) * (pos() / max) : 1;
      bar.style.setProperty('--p', Math.min(1, p).toFixed(3));
    }
  };
  const by = (dir) => {
    const dx = step() * dir * (isRtl() ? -1 : 1);
    track.scrollBy({ left: dx, behavior: reduceMotion() ? 'auto' : 'smooth' });
  };
  offs.push(on(prev, 'click', () => { by(-1); pause(6000); }));
  offs.push(on(next, 'click', () => { by(1); pause(6000); }));
  let raf = 0;
  offs.push(on(track, 'scroll', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(update); }, { passive: true }));
  const ro = new ResizeObserver(() => { update(); tick(); });
  ro.observe(track);

  const tick = () => {
    clearTimeout(timer);
    // a rail whose cards all fit has nothing to move to
    if (!auto || hold || peeking || !visible || document.hidden || reduceMotion() || maxScroll() <= 2) return;
    timer = setTimeout(() => {
      if (hold || peeking || !visible) return tick();
      if (pos() >= maxScroll() - 4) track.scrollTo({ left: 0, behavior: 'smooth' });
      else by(1);
      tick();
    }, auto * 1000);
  };
  let resume = 0;
  const pause = (ms) => {
    hold = true; clearTimeout(timer); clearTimeout(resume);
    if (ms) resume = setTimeout(() => { hold = false; tick(); }, ms);
  };
  if (auto) {
    offs.push(on(rail, 'pointerenter', (e) => { if (e.pointerType === 'mouse') pause(); }));
    offs.push(on(rail, 'pointerleave', (e) => { if (e.pointerType === 'mouse') { hold = false; tick(); } }));
    offs.push(on(track, 'touchstart', () => pause(8000), { passive: true }));
    offs.push(on(track, 'wheel', () => pause(8000), { passive: true }));
    offs.push(on(rail, 'focusin', () => pause()));
    offs.push(on(rail, 'focusout', (e) => { if (!rail.contains(e.relatedTarget)) { hold = false; tick(); } }));
    offs.push(on(document, 'visibilitychange', tick));
    offs.push(on(window, 'wc:peek', (e) => {
      const { open, card } = e.detail || {};
      if (open && card && rail.contains(card)) { peeking = true; clearTimeout(timer); }
      else if (!open && peeking) { peeking = false; tick(); }
    }));
  }
  // a mouse can take hold of the gallery and drag it; on letting go it glides on and settles on the nearest print
  if (finePointer()) {
    let down = false, moved = false, sx = 0, sl = 0, lx = 0, lt = 0, vx = 0, swallow = false, settle = 0;
    offs.push(on(track, 'pointerdown', (e) => {
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      down = true; moved = false; sx = lx = e.clientX; sl = track.scrollLeft; lt = performance.now(); vx = 0;
      clearTimeout(settle);
    }));
    offs.push(on(window, 'pointermove', (e) => {
      if (!down) return;
      const dx = e.clientX - sx;
      if (!moved) { if (Math.abs(dx) < 6) return; moved = true; track.classList.add('is-grabbing'); pause(6000); }
      track.scrollLeft = sl - dx;
      const now = performance.now();
      vx = (e.clientX - lx) / Math.max(1, now - lt); lx = e.clientX; lt = now;
    }, { passive: true }));
    offs.push(on(window, 'pointerup', () => {
      if (!down) return;
      down = false;
      if (!moved) return;
      swallow = true; setTimeout(() => { swallow = false; }, 60);
      const s = step() || 1;
      const sign = isRtl() ? -1 : 1;
      const target = Math.max(0, Math.min(maxScroll(), Math.round((pos() - vx * 240 * sign) / s) * s));
      track.scrollTo({ left: target * sign, behavior: reduceMotion() ? 'auto' : 'smooth' });
      settle = setTimeout(() => track.classList.remove('is-grabbing'), 650);
    }));
    offs.push(on(track, 'click', (e) => { if (swallow) { e.preventDefault(); e.stopPropagation(); } }, { capture: true }));
    offs.push(on(track, 'dragstart', (e) => e.preventDefault()));
  }
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; tick(); }, { threshold: .35 });
  io.observe(rail);
  update();
  return () => { offs.forEach((f) => f()); ro.disconnect(); io.disconnect(); clearTimeout(timer); clearTimeout(resume); };
}
