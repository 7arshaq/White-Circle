/* Stands in for the shop's server on the preview copy: the product list, delivery totals, the wishlist's cards, and
   the filters and searches carried in a link. Orders and messages are never sent from here. */
(() => {
  const cfg = JSON.parse(document.getElementById('wc-config').textContent);
  const D = window.WC_PREVIEW;
  const real = window.fetch.bind(window);
  const NOTE = {
    en: ['This is a preview: no order was placed and nothing was charged.', 'This is a preview: your message was not sent.'],
    ar: ['هذه معاينة للموقع: لم يُسجَّل أي طلب ولم يُخصم أي مبلغ.', 'هذه معاينة للموقع: لم تُرسل رسالتك.'],
    hi: ['यह एक प्रीव्यू है: कोई ऑर्डर नहीं हुआ और कोई भुगतान नहीं लिया गया।', 'यह एक प्रीव्यू है: आपका संदेश नहीं भेजा गया।'],
    ur: ['یہ پیش منظر ہے: کوئی آرڈر درج نہیں ہوا اور کوئی رقم نہیں لی گئی۔', 'یہ پیش منظر ہے: آپ کا پیغام نہیں بھیجا گیا۔'],
    fr: ['Ceci est un aperçu : aucune commande passée, aucun montant débité.', 'Ceci est un aperçu : votre message n’a pas été envoyé.'],
    ru: ['Это предпросмотр: заказ не оформлен, деньги не списаны.', 'Это предпросмотр: сообщение не отправлено.'],
  }[cfg.lang];
  const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json' } });
  const r3 = (n) => Math.round(n * 1000) / 1000;
  const norm = (s) => String(s || '').toLowerCase().replace(/[ً-ٰٟـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/\s+/g, ' ').trim();

  const quote = (b) => {
    const lines = [];
    (b.items || []).forEach((i) => {
      const p = D.catalog.find((x) => x.id === i.pid);
      const v = p && (p.v.find((x) => x.id === i.vid) || p.v[0]);
      if (!v || !v.st) return;
      const qty = Math.min(i.qty, D.info[p.id][v.id].max);
      lines.push({ pid: p.id, vid: v.id, slug: p.s, name: p.n, brand: p.b, size: v.l, qty, unit: v.p, was: v.o, line: r3(v.p * qty), img: p.img, url: p.u });
    });
    const code = D.ship[b.country] ? b.country : D.country;
    const c = D.ship[code];
    const pick = b.delivery === 'pickup';
    const subtotal = r3(lines.reduce((s, l) => s + l.line, 0));
    const fee = !lines.length || pick || (c.free > 0 && subtotal >= c.free) ? 0 : c.fee;
    return { ok: true, lines, problems: [], subtotal, fee, total: r3(subtotal + (fee || 0)), freeOver: c.free,
      toFree: c.free !== null && !pick ? Math.max(0, r3(c.free - subtotal)) : null, country: code, methods: pick ? c.pickup : c.delivery };
  };

  // a shop page as the server would send it for ?gender=women, ?max=15, ?q=oud and so on
  const applyQuery = (doc, search) => {
    const shop = doc.querySelector('[data-shop]');
    const q = new URLSearchParams(search);
    if (!shop || ![...q.keys()].length) return;
    const form = shop.querySelector('[data-filter-form]');
    ['category', 'brand', 'gender', 'family'].forEach((k) => {
      const want = (q.get(k) || '').split(',').concat(q.getAll(`${k}[]`));
      form.querySelectorAll(`input[name="${k}[]"]`).forEach((i) => { if (want.includes(i.value)) i.setAttribute('checked', ''); });
    });
    ['min', 'max'].forEach((k) => { const v = q.get(k); if (v && !isNaN(v)) form.querySelector(`[name="${k}"]`)?.setAttribute('value', v); });
    ['instock', 'sale'].forEach((k) => { if (q.get(k)) form.querySelector(`[name="${k}"]`)?.setAttribute('checked', ''); });
    const state = JSON.parse(shop.dataset.state);
    const native = shop.querySelector('[data-sort]');
    const list = shop.querySelector('#sortlist');
    const term = (q.get('q') || '').trim().slice(0, 80);
    if (term) {
      const words = norm(term).split(' ');
      shop.querySelectorAll('[data-grid] [data-card]').forEach((c) => {
        const p = D.catalog.find((x) => x.id === c.dataset.id);
        const name = p ? Object.values(D.info[p.id])[0].name : '';
        let score = 0;
        const ok = p && words.every((w) => {
          if (!p.t.includes(w)) return false;
          score += (name.startsWith(w) ? 12 : name.includes(w) ? 8 : 0) + (norm(p.b).includes(w) ? 6 : 0) + 3;
          return true;
        });
        if (ok) c.setAttribute('data-score', score); else c.remove();
      });
      state.q = term; state.defaultSort = state.sort = 'relevance';
      shop.querySelector('.shop__title').textContent = D.search.replace('{q}', term);
      const o = doc.createElement('option'); o.value = 'relevance'; o.textContent = D.relevance; native.options[0].after(o);
      const li = list.children[0].cloneNode(true); li.id = 'sort-relevance'; li.dataset.v = 'relevance'; li.querySelector('span').textContent = D.relevance; list.children[0].after(li);
    }
    const sort = q.get('sort') || state.sort;
    if ([...native.options].some((o) => o.value === sort)) {
      state.sort = sort;
      [...native.options].forEach((o) => o.toggleAttribute('selected', o.value === sort));
      [...list.children].forEach((li) => { const on = li.dataset.v === sort; li.setAttribute('aria-selected', on); if (on) shop.querySelector('[data-sortdd-v]').textContent = li.textContent.trim(); });
    }
    shop.dataset.state = JSON.stringify(state);
  };

  window.fetch = async (input, init = {}) => {
    const u = new URL(typeof input === 'string' ? input : input.url || input, location.href);
    if (u.origin !== location.origin) return real(input, init);
    if (u.pathname.startsWith(`${cfg.api}/`)) {
      const path = u.pathname.slice(cfg.api.length);
      if (path === '/catalog') return json({ ok: true, products: D.catalog });
      if (path === '/cards') return json({ ok: true, html: u.searchParams.get('ids').split(',').map((id) => D.cards[id] || '').join('') });
      if (path === '/quote') return json(quote(JSON.parse(init.body)));
      return json({ ok: false, error: NOTE[path === '/contact' ? 1 : 0] }, 422);
    }
    const res = await real(input, init);
    if (!u.search || !init.headers?.['X-WC-Nav']) return res;
    const doc = new DOMParser().parseFromString(await res.text(), 'text/html');
    applyQuery(doc, u.search);
    return new Response(doc.documentElement.outerHTML, { status: res.status, headers: { 'Content-Type': 'text/html' } });
  };
  applyQuery(document, location.search);
})();
