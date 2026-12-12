/* Instant search over the catalogue: names, brands, notes and families, in English and Arabic. */
import { $, delegate, t, money, esc, normSearch, cfg } from '../core/dom.js';
import { loadCatalog, products } from '../core/catalog.js';
import { onDrawer, open, close } from './drawers.js';
import { go } from '../core/router.js';

let timer = 0;

export function initSearch() {
  const root = document.getElementById('search');
  if (!root) return;
  const input = $('[data-search-input]', root);
  const results = $('[data-search-results]', root);
  const status = $('[data-search-status]', root);
  const popular = $('[data-search-popular]', root);
  const all = $('[data-search-all]', root);

  // a tap anywhere that does nothing (the dark field, a heading, the space around the results) closes the search
  root.addEventListener('click', (e) => {
    if (!(e.target instanceof Element)) return;
    if (e.target.closest('a, button, input, label, select, textarea, .search__form, [data-search-results] li')) return;
    close('search');
  });

  onDrawer('search', {
    open: () => { loadCatalog().catch(() => {}); },
    close: () => {},
  });

  const run = async () => {
    const q = input.value.trim();
    popular.hidden = q.length > 0;
    if (!q) { results.innerHTML = ''; status.textContent = ''; all.hidden = true; return; }
    await loadCatalog().catch(() => {});
    const words = normSearch(q).split(' ').filter(Boolean);
    const scored = [];
    for (const p of products()) {
      const name = normSearch(p.n);
      const brand = normSearch(p.b);
      let score = 0;
      let ok = true;
      for (const w of words) {
        if (!p.t.includes(w) && !name.includes(w)) { ok = false; break; }
        score += name.startsWith(w) ? 12 : name.includes(w) ? 8 : 0;
        score += brand.includes(w) ? 6 : 0;
        score += 3;
      }
      if (ok) scored.push([score, p]);
    }
    scored.sort((a, b) => b[0] - a[0]);
    const top = scored.slice(0, 8).map(([, p]) => p);
    status.textContent = top.length ? t('js.search.results', { n: scored.length }) : t('js.search.empty', { q });
    const mark = (s) => {
      let out = esc(s);
      for (const w of q.split(/\s+/).filter((x) => x.length > 1)) {
        out = out.replace(new RegExp(`(${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'ig'), '<mark>$1</mark>');
      }
      return out;
    };
    results.innerHTML = top.map((p, i) => `<li><a class="sres" href="${esc(p.u)}" style="--i:${i}">
      <span class="sres__img">${p.img ? `<img src="${esc(p.img)}" alt="" loading="lazy">` : ''}</span>
      <span><span class="sres__name">${mark(p.n)}</span>${p.b ? `<span class="sres__meta">${esc(p.b)}</span>` : ''}</span>
      <span class="sres__price num">${p.from ? `<small>${esc(t('js.from'))}</small> ` : ''}${esc(money(p.p))}</span>
    </a></li>`).join('');
    all.hidden = scored.length <= top.length && scored.length > 0 ? true : scored.length === 0;
    all.href = `${cfg().shopUrl}?q=${encodeURIComponent(q)}&sort=relevance`;
  };

  input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(run, 90); });
  delegate(root, 'click', '[data-search-term]', (e, b) => { input.value = b.dataset.searchTerm; run(); input.focus(); });
  $('[data-search-form]', root).addEventListener('submit', (e) => {
    e.preventDefault();
    const q = input.value.trim();
    if (!q) return;
    close('search', { quiet: true });
    go(`${cfg().shopUrl}?q=${encodeURIComponent(q)}&sort=relevance`);
  });

  // "/" opens search when not typing somewhere
  document.addEventListener('keydown', (e) => {
    if (e.key !== '/' || e.metaKey || e.ctrlKey) return;
    const el = document.activeElement;
    if (el && (el.isContentEditable || /^(input|textarea|select)$/i.test(el.tagName))) return;
    e.preventDefault();
    open('search');
  });
}
