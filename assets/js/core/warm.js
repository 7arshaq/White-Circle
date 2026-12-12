/* Keeps motion smooth by having things ready before they move:
   ready(root)       the first pictures of a page about to be shown, decoded before its transition starts
   warmPage(main)    the rest of a page's pictures, fetched and decoded a few at a time while nothing is moving, nearest
                     first, so a screen or a perfume never arrives with its picture missing
   warmEffects()     draws each costly effect once, unseen, behind the opening screen: the graphics card prepares an
                     effect the first time it is used, which otherwise happens in the middle of an animation */
import { wait } from './dom.js';

const decode = (i) => (i.decode ? i.decode().catch(() => {}) : Promise.resolve());

export function ready(root, ms = 450) {
  const first = [...root.querySelectorAll('img')].filter((i) => i.loading !== 'lazy').slice(0, 5);
  return Promise.race([Promise.all(first.map(decode)), wait(ms)]);
}

export function warmPage(main) {
  if (navigator.connection?.saveData) return () => {};
  let off = false;
  const queue = [...main.querySelectorAll('img[loading="lazy"]')].filter((i) => i.offsetParent || i.closest('[data-land]'));
  // the showcase's light is masked by the bottle's own file
  const masks = [...main.querySelectorAll('.land__gloss')].map((g) => (g.style.getPropertyValue('--m').match(/url\(['"]?([^'")]+)/) || [])[1]).filter(Boolean);
  const one = async () => {
    while (!off && queue.length) {
      const i = queue.shift();
      i.loading = 'eager';
      await Promise.race([decode(i), wait(6000)]);
    }
    while (!off && masks.length) { const m = new Image(); m.src = masks.shift(); await Promise.race([decode(m), wait(6000)]); }
  };
  const id = setTimeout(() => { one(); one(); one(); }, 500);
  return () => { off = true; clearTimeout(id); };
}

export function warmEffects() {
  const box = document.createElement('div');
  box.className = 'warm';
  box.setAttribute('aria-hidden', 'true');
  const img = document.querySelector('main img')?.currentSrc || '';
  box.innerHTML = `<b>Aa</b><u></u><s></s>${img ? `<img src="${img}" alt=""><i style="--m:url('${img}')"></i>` : ''}`;
  document.body.append(box);
  setTimeout(() => box.remove(), 1600);
}
