/* The perfume showcase that opens the home page when adverts are off. The current perfume's name runs across the screen
   in uppercase Bodoni; its framed print rises over the lower part of the letters while the next prints wait in a queue
   to the side, each smaller, higher and softer. On every change the name dissolves letter by letter and re-forms as the
   next, the queue glides forward one place and the front print drifts out past the viewer.
   It moves on by itself (the ring around the arrow is its clock) and waits only while the mouse rests on the front
   print or on Discover, while a keyboard user is inside it, while it is off screen or the tab is hidden.
   On touch screens the prints follow the finger and a swipe moves them on. */
import { $, $$, on, reduceMotion, isRtl } from '../core/dom.js';

const WIDE = '(min-width: 1024px), (min-width: 720px) and (min-aspect-ratio: 5/4)';
// a place in the queue: centre offset (in front-print widths), scale, lift (share of print height), blur, opacity.
// Behind the front print the places close up like a pile of prints, each smaller, higher and softer than the last.
// The blur is applied before the scale, so the softness you see is roughly blur x scale.
const depth = (k) => {
  if (k <= 0) return { x: 0, s: 1, y: 0, b: 0, o: 1 };
  const j = k - 1;
  return { x: .9 + .3 * (1 - .78 ** j) / .22, s: .56 * .9 ** j, y: .02 * k, b: 4 + 3.6 * j, o: Math.max(.34, .96 - .08 * j) };
};
const EXIT = { x: -1.08, s: 1.14, y: -.04, b: 16, o: 0 };  // the print that just left, passing the viewer
// a steady pseudo-random number in -1..1 for each print: its own small lean while it waits
const lean = (i) => { const r = Math.sin(i * 12.9898 + 4.1) * 43758.5453; return (r - Math.floor(r)) * 2 - 1; };

export function initShowcase(root) {
  const sc = $('[data-showcase]', root);
  if (!sc) return null;
  const stage = $('[data-sc-stage]', sc);
  const list = $('[data-sc-cards]', sc);
  const cards = $$('.sc-card:not(.sc-ghost)', sc);
  const ghosts = $$('.sc-ghost', sc);
  const prices = $$('.showcase__pr', sc);
  const go = $('[data-sc-go]', sc);
  const wa = $('[data-sc-wa]', sc);
  const giants = $$('.showcase__giant', sc);
  const items = $$('.showcase__item', sc);
  const copy = $('.showcase__copy', sc);
  const cur = $('[data-showcase-cur]', sc);
  const ring = $('.showcase__ring-fill', sc);
  const n = cards.length;
  const still = reduceMotion();
  sc.style.setProperty('--dur', `${Number(sc.dataset.interval || 6)}s`);
  let index = 0;
  let geo = null;
  const holds = new Set();
  const offs = [];
  const timers = new Set();
  const later = (f, ms) => { const id = setTimeout(() => { timers.delete(id); f(); }, ms); timers.add(id); return id; };

  // every name keeps its words; a long name may break into two lines so it can stay large
  const words = giants.map((g) => [...g.childNodes].filter((nd) => nd.nodeType === 1));
  const lay = (gi, lines) => {
    const g = giants[gi], ws = words[gi];
    g.textContent = '';
    const make = (part) => { const ln = document.createElement('span'); ln.className = 'ln'; part.forEach((w, k) => { if (k) ln.append(' '); ln.append(w); }); g.append(ln); return ln; };
    if (lines === 1 || ws.length < 2) return [make(ws)];
    const lens = ws.map((w) => w.textContent.length);
    const half = lens.reduce((a, b) => a + b, 0) / 2;
    let best = 1, bestGap = Infinity, acc = 0;
    for (let k = 1; k < ws.length; k++) { acc += lens[k - 1]; const gap = Math.abs(acc - half); if (gap < bestGap) { bestGap = gap; best = k; } }
    return [make(ws.slice(0, best)), make(ws.slice(best))];
  };
  const widest = (lns) => Math.max(...lns.map((ln) => ln.getBoundingClientRect().width));
  // the line box differs by script (Arabic, Urdu and Hindi need taller lines), so heights are read, not assumed
  const lineRatio = () => {
    const cs = getComputedStyle(giants[0]);
    const r = parseFloat(cs.lineHeight) / parseFloat(cs.fontSize);
    return r > 0 ? r : .86;
  };
  // Latin capitals can lose their lower half under the print and still read; joined and hanging scripts cannot (ov)
  // fit each name to the width it may take, never taller than its share of the screen
  const fitNames = (targetW, capH1, capH2) => giants.map((g, gi) => {
    const lr = lineRatio();
    const cap1 = capH1 / lr, cap2 = capH2 / lr;
    g.style.fontSize = '100px';
    let lns = lay(gi, 1);
    let fs = Math.min(cap1, 100 * targetW / widest(lns));
    let lines = 1;
    if (words[gi].length > 1 && fs < cap1 * .62) {
      lns = lay(gi, 2);
      const fs2 = Math.min(cap2, 100 * targetW / widest(lns));
      if (fs2 > fs * 1.15) { fs = fs2; lines = 2; } else lay(gi, 1);
    }
    g.style.fontSize = `${fs.toFixed(1)}px`;
    return { fs, lines, lineH: fs * lr, h: fs * lr * lines };
  });

  let fits = [];
  const sizeKey = () => `${sc.clientWidth}x${window.innerHeight}:${isRtl()}`;
  let fitKey = '';
  const ov = (i) => (/[\u0590-\u08FF\u0900-\u097F]/.test(giants[i]?.textContent || '') ? .2 : 1);
  const measure = (refit = false) => {
    const W = sc.clientWidth;
    const rtl = isRtl();
    const wide = window.matchMedia(WIDE).matches;
    const key = sizeKey();
    let nameTop, H;
    const per = [];
    if (wide) {
      H = sc.clientHeight;
      const hdr = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--hdr-space')) || 92;
      const pad = Math.max(16, Math.min(56, W * .042));
      const edge = Math.max(pad, (W - 1520) / 2 + pad);           // the content column's edge on very wide screens
      const copyW = Math.min(420, Math.max(320, W * .27));
      sc.style.setProperty('--copy-w', `${copyW.toFixed(0)}px`);
      // the name and its prints own the area after the words
      const areaL = edge + copyW + Math.max(40, W * .04);
      const areaW = W - areaL - edge * .6;
      sc.style.setProperty('--name-l', `${areaL.toFixed(1)}px`);
      sc.style.setProperty('--name-w', `${areaW.toFixed(1)}px`);
      const avail = H - hdr;
      if (refit || fitKey !== key) { fits = fitNames(areaW * .98, avail * .3, avail * .22); fitKey = key; }
      nameTop = hdr + avail * .03;
      const bottomLimit = H - Math.max(56, H * .07);
      fits.forEach((f, i) => {
        // the print starts low enough that the name above it stays readable: it covers about a third of the last line
        let top = nameTop + f.h - f.lineH * .34 * ov(i);
        let ch = Math.min(H * .6, 640, bottomLimit - top);
        if (ch < avail * .42) { ch = avail * .42; top = bottomLimit - ch; }
        const cw = ch * .8;
        per.push({ cw, ch, fx: areaL + areaW / 2, floor: top + ch });
      });
    } else {
      if (refit || fitKey !== key) { fits = fitNames(W * .92, W * .27 * .86, W * .2 * .86); fitKey = key; }
      nameTop = 16;
      const cw = Math.min(W * .58, window.innerHeight * .42 * .8);
      const ch = cw / .8;
      fits.forEach((f, i) => {
        const top = nameTop + f.h - f.lineH * .4 * ov(i);
        per.push({ cw, ch, fx: Math.max(cw / 2 + 18, W * .42), floor: top + ch });
      });
      // the stage keeps one height for every perfume, so the words beneath never jump
      H = Math.max(...per.map((g) => g.floor)) + 40;
      stage.style.height = `${H.toFixed(0)}px`;
    }
    const cwB = Math.max(...per.map((g) => g.cw));
    geo = { W, H, rtl, per, cwB, chB: cwB / .8, key };
    sc.style.setProperty('--name-top', `${nameTop.toFixed(1)}px`);
    sc.style.setProperty('--cw', `${cwB.toFixed(1)}px`);
  };

  // the real prints show up to here; the next one waits unseen at the very back, behind the extra soft prints
  const lastLive = Math.max(1, n - 3);
  // every print keeps the same box (the largest a perfume needs); its place and size for the perfume in front are
  // reached by moving and scaling only, both of which glide
  const put = (c, d, i, tilt) => {
    const { W, rtl, cwB, chB } = geo;
    const { cw, ch, fx, floor } = geo.per[index] || geo.per[0];
    const cx = fx + d.x * cw;
    const x = (rtl ? W - cx : cx) - cwB / 2;
    const y = floor - d.y * ch - chB + lean(i + 7) * .014 * ch * tilt;
    const r = lean(i) * 3.4 * tilt * (rtl ? -1 : 1);
    c.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) rotate(${r.toFixed(2)}deg) scale(${(d.s * cw / cwB).toFixed(4)})`;
  };
  const place = () => {
    if (!geo) measure();
    const back = { ...depth(lastLive + ghosts.length + 1), o: 0 };
    ghosts.forEach((g, j) => {
      const d = depth(lastLive + 1 + j);
      put(g, d, n + j, 1);
      g.style.filter = `blur(${d.b}px)`;
      g.style.opacity = String(d.o);
      g.style.zIndex = String(19 - lastLive - j);
    });
    cards.forEach((c, i) => {
      const k = (i - index + n) % n;
      const exit = k === n - 1 && n > 2;
      const live = !exit && k <= lastLive;
      const d = live ? depth(k) : exit ? EXIT : back;
      put(c, d, i, exit ? 0 : Math.min(1, k));
      c.style.filter = `blur(${(d.b || 0).toFixed(1)}px)`;
      c.style.opacity = String(d.o);
      c.style.zIndex = String(exit ? 30 : 20 - k);
      // the print coming to the front leads; each one behind follows a breath later
      c.style.setProperty('--d', `${live ? k * 80 : 0}ms`);
      c.classList.toggle('is-front', k === 0);
      c.classList.toggle('is-live', live);
      c.toggleAttribute('data-exit', exit);
    });
  };

  // the words under the name are set letter by letter (word by word where letters join), each with its own small
  // delay, so a change reads like the old text fading up and away while the new one surfaces and rises into place
  const byWord = /^(ar|ur|hi)/.test(document.documentElement.lang);
  const splitText = (el) => {
    const txt = el.textContent.replace(/\s+/g, ' ').trim();
    if (!txt) return;
    el.setAttribute('aria-label', txt);
    el.textContent = '';
    let c = 0;
    txt.split(' ').forEach((w, wi) => {
      if (wi) el.append(' ');
      const wd = document.createElement('span');
      wd.className = 'sx-w';
      wd.setAttribute('aria-hidden', 'true');
      wd.style.setProperty('--w', wi);
      (byWord ? [w] : [...w]).forEach((ch) => {
        const lt = document.createElement('span');
        lt.className = 'sx-l';
        lt.textContent = ch;
        lt.style.setProperty('--r', Math.abs(lean(c++ * 3 + wi)).toFixed(3));
        wd.append(lt);
      });
      el.append(wd);
    });
  };
  [...items, ...prices].forEach((it) => $$('.showcase__title a, .showcase__meta, .showcase__desc, .showcase__cur, .showcase__amt', it).forEach(splitText));
  let shown = 0;
  const leave = (el) => {
    el.classList.add('is-leaving');
    later(() => el.classList.remove('is-leaving'), 900);
  };
  const text = () => {
    const changed = shown !== index;
    if (changed) {
      if (items[shown]) leave(items[shown]);
      if (prices[shown]) leave(prices[shown]);
      if (giants[shown]) leave(giants[shown]);
    }
    items.forEach((el, k) => {
      const now = k === index;
      el.classList.toggle('is-active', now);
      el.toggleAttribute('inert', !now);
      el.setAttribute('aria-hidden', now ? 'false' : 'true');
    });
    prices.forEach((el, k) => { el.classList.toggle('is-active', k === index); el.setAttribute('aria-hidden', k === index ? 'false' : 'true'); });
    giants.forEach((g, k) => g.classList.toggle('is-active', k === index));
    // one Discover and one WhatsApp button stay where they are and simply point at the perfume in front
    const it = items[index];
    if (it && go) { go.href = it.dataset.href; go.dataset.vtFor = it.dataset.id; }
    if (it && wa && it.dataset.wa) { wa.href = it.dataset.wa; wa.setAttribute('aria-label', `${wa.dataset.label}: ${it.dataset.name}`); }
    // the counter rolls: the old number slides up and out as the new one rises in
    if (cur && changed) {
      const num = document.createElement('span');
      num.className = 'showcase__num';
      num.textContent = String(index + 1).padStart(2, '0');
      const prior = cur.querySelector('.showcase__num:not(.is-out)');
      if (prior) { prior.classList.add('is-out'); later(() => prior.replaceWith(), 700); }
      cur.append(num);
    }
    shown = index;
  };

  const restartClock = () => {
    sc.classList.remove('is-running');
    void sc.offsetWidth;
    sc.classList.add('is-running');
  };
  const setHold = (why, onOff) => {
    onOff ? holds.add(why) : holds.delete(why);
    sc.classList.toggle('is-paused', holds.size > 0);
  };

  const light = (i) => {
    const niche = $('.niche', cards[i]);
    if (!niche || still) return;
    niche.classList.remove('is-lit');
    void niche.offsetWidth;
    niche.classList.add('is-lit');
    later(() => niche.classList.remove('is-lit'), 1700);
  };

  const show = (i) => {
    i = (i + n) % n;
    if (i === index) return;
    index = i;
    text();
    restartClock();
    if (still) {
      // no gliding: the queue dissolves, takes its new places unseen, and comes back
      sc.classList.add('is-swapping');
      later(() => { place(); sc.classList.remove('is-swapping'); }, 250);
      return;
    }
    place();
    later(() => light(index), 1100);
  };
  const next = () => show(index + 1);
  const prev = () => show(index - 1);

  measure();
  place();
  text();
  // names are measured in the display face: once it has loaded, measure again in place
  if (document.fonts) document.fonts.ready.then(() => { sc.classList.add('is-resizing'); measure(true); place(); void sc.offsetWidth; sc.classList.remove('is-resizing'); });
  const ready = () => sc.classList.add('is-ready');
  requestAnimationFrame(() => requestAnimationFrame(ready));
  later(ready, 400); // in case frames are held back (a tab opened in the background)
  restartClock();
  later(() => light(0), 900);

  offs.push(on(ring, 'animationend', () => { if (!holds.size) next(); }));
  offs.push(on($('[data-showcase-next]', sc), 'click', next));
  offs.push(on($('[data-showcase-prev]', sc), 'click', prev));

  // a card waiting in the queue comes forward when clicked; the front card opens its perfume
  cards.forEach((c, i) => offs.push(on(c, 'click', (e) => {
    if (!c.classList.contains('is-front')) { e.preventDefault(); show(i); }
  })));

  // the showcase waits while the mouse rests on the front card or on Discover, and moves on anywhere else
  offs.push(on(sc, 'pointerover', (e) => {
    if (e.pointerType !== 'mouse' || !(e.target instanceof Element)) return;
    setHold('hover', !!e.target.closest('.sc-card.is-front, [data-sc-hold]'));
  }));
  offs.push(on(sc, 'pointerleave', () => setHold('hover', false)));
  offs.push(on(sc, 'focusin', (e) => setHold('focus', e.target instanceof Element && e.target.matches(':focus-visible'))));
  offs.push(on(sc, 'focusout', (e) => { if (!sc.contains(e.relatedTarget)) setHold('focus', false); }));
  offs.push(on(sc, 'keydown', (e) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); isRtl() ? prev() : next(); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); isRtl() ? next() : prev(); }
  }));
  offs.push(on(document, 'visibilitychange', () => setHold('hidden', document.hidden)));
  const io = new IntersectionObserver(([en]) => setHold('offscreen', !en.isIntersecting), { threshold: .2 });
  io.observe(sc);

  // touch: the cards follow the finger sideways; a swipe moves the queue on (vertical moves still scroll the page)
  let sx = 0, sy = 0, dx = 0, tracking = false, axis = '', swallow = false;
  offs.push(on(sc, 'pointerdown', (e) => {
    if (e.pointerType === 'mouse' || still) return;
    tracking = true; axis = ''; dx = 0; sx = e.clientX; sy = e.clientY;
  }, { passive: true }));
  offs.push(on(sc, 'pointermove', (e) => {
    if (!tracking) return;
    const mx = e.clientX - sx, my = e.clientY - sy;
    if (!axis) {
      if (Math.abs(mx) + Math.abs(my) < 8) return;
      axis = Math.abs(mx) > Math.abs(my) ? 'x' : 'y';
      if (axis === 'x') { list.classList.add('is-dragging'); setHold('drag', true); }
    }
    if (axis !== 'x') return;
    dx = mx;
    list.style.transform = `translate3d(${(dx * .55).toFixed(1)}px, 0, 0)`;
  }, { passive: true }));
  const release = () => {
    if (!tracking) return;
    tracking = false;
    if (axis !== 'x') return;
    swallow = true;
    later(() => { swallow = false; }, 400);
    list.classList.remove('is-dragging');
    list.style.transition = 'transform 700ms var(--ease-out), opacity 900ms ease';
    list.style.transform = '';
    later(() => { list.style.transition = ''; }, 720);
    if (Math.abs(dx) > 46) ((dx < 0) !== isRtl() ? next : prev)();
    setHold('drag', false);
  };
  offs.push(on(sc, 'pointerup', release));
  offs.push(on(sc, 'pointercancel', release));
  // a swipe that ends over a card must not also open it
  offs.push(on(sc, 'click', (e) => { if (swallow) { e.preventDefault(); e.stopPropagation(); } }, { capture: true }));

  // a new size (a turned phone, a scrollbar arriving, browser zoom) re-seats the queue at once
  let raf = 0;
  const ro = new ResizeObserver(() => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      if (geo && geo.key === sizeKey()) return;
      sc.classList.add('is-resizing');
      measure();
      place();
      void sc.offsetWidth;
      sc.classList.remove('is-resizing');
    });
  });
  ro.observe(sc);

  // load the queue's photos once the page is idle
  const warm = () => [...cards, ...ghosts].forEach((c) => { const im = $('img', c); if (im && im.loading === 'lazy') im.loading = 'eager'; });
  if ('requestIdleCallback' in window) requestIdleCallback(warm, { timeout: 2500 }); else later(warm, 1500);

  return () => { timers.forEach(clearTimeout); offs.forEach((f) => f()); io.disconnect(); ro.disconnect(); cancelAnimationFrame(raf); };
}
