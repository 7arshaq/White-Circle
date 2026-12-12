/* Reading by scroll. Paragraphs marked [data-words] start faint and come up to full ink word by word, in reading order
   (right to left in Arabic and Urdu, because that is the order of the words), as they pass the lower part of the
   screen, so the eye is drawn along the line the visitor is reading. [data-story-ch] blocks report how far through
   them the reader is (--cp) and [data-years] rolls a year from its start to today as it is scrolled past. With less
   motion asked for, or no script, everything is simply there at full strength. */
import { $$, reduceMotion } from '../core/dom.js';

function split(el) {
  if (el.dataset.split) return;
  const words = el.textContent.replace(/\s+/g, ' ').trim().split(' ');
  el.textContent = '';
  const n = words.length;
  words.forEach((w, i) => {
    if (i) el.append(' ');
    const s = document.createElement('span');
    s.className = 'rw';
    s.style.setProperty('--f', (i / n).toFixed(4));
    s.textContent = w;
    el.append(s);
  });
  el.dataset.split = '1';
  el.classList.add('is-reading');
}

export function initReader(root) {
  if (reduceMotion()) return null;
  const words = $$('[data-words]', root);
  const chapters = $$('[data-story-ch]', root);
  const years = $$('[data-years]', root);
  if (!words.length && !chapters.length && !years.length) return null;
  words.forEach(split);

  let raf = 0;
  const clamp = (v) => Math.max(0, Math.min(1, v));
  const frame = () => {
    raf = 0;
    const vh = window.innerHeight;
    for (const el of words) {
      const r = el.getBoundingClientRect();
      if (r.bottom < -vh || r.top > vh * 2) continue;
      // the words light as the text crosses the band between 85% and 45% of the screen's height
      const line = vh * (el.dataset.words === 'late' ? .7 : .85);
      const span = Math.max(1, r.height + vh * .4);
      el.style.setProperty('--p', clamp((line - r.top) / span).toFixed(4));
    }
    for (const el of chapters) {
      const r = el.getBoundingClientRect();
      el.style.setProperty('--cp', clamp((vh * .5 - r.top) / Math.max(1, r.height)).toFixed(4));
    }
    for (const el of years) {
      const r = el.getBoundingClientRect();
      const from = +el.dataset.from || 1986, to = +el.dataset.to || new Date().getFullYear();
      const p = clamp(-r.top / Math.max(1, r.height - vh));
      el.style.setProperty('--yp', p.toFixed(4));
      const out = el.querySelector('[data-year]');
      const y = String(Math.round(from + (to - from) * p));
      if (out && out.dataset.y !== y) {
        out.dataset.y = y;
        if (out.children.length !== y.length) out.innerHTML = [...y].map(() => '<span></span>').join('');
        [...y].forEach((d, i) => { if (out.children[i].textContent !== d) out.children[i].textContent = d; });
      }
    }
  };
  const ask = () => { if (!raf) raf = requestAnimationFrame(frame); };
  window.addEventListener('scroll', ask, { passive: true });
  window.addEventListener('resize', ask);
  frame();
  return () => { window.removeEventListener('scroll', ask); window.removeEventListener('resize', ask); cancelAnimationFrame(raf); };
}
