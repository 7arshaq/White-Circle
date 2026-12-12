/* The footer's small "Credits" link opens the short credits in a pop-up (fetched once), instead of a page. */
export function initCredits() {
  let dlg = null;
  document.addEventListener('click', async (e) => {
    const a = e.target instanceof Element ? e.target.closest('[data-credits]') : null;
    if (!a || e.metaKey || e.ctrlKey) return;
    e.preventDefault();
    if (!dlg) {
      dlg = document.createElement('dialog');
      dlg.className = 'credits-dlg';
      dlg.innerHTML = '<button class="credits-dlg__x" type="button" aria-label="Close">&times;</button><div class="credits-dlg__in"></div>';
      document.body.append(dlg);
      dlg.addEventListener('click', (ev) => { if (ev.target === dlg || ev.target.closest('.credits-dlg__x')) dlg.close(); });
      dlg.addEventListener('close', () => { document.documentElement.style.overflow = ''; });
      try {
        const html = await (await fetch(a.href, { headers: { 'X-Partial': '1' } })).text();
        const body = new DOMParser().parseFromString(html, 'text/html').querySelector('[data-credits-body]');
        if (body) { body.classList.remove('scr', 'wrap'); dlg.querySelector('.credits-dlg__in').append(document.importNode(body, true)); }
      } catch { location.href = a.href; return; }
    }
    document.documentElement.style.overflow = 'hidden';
    dlg.showModal();
  });
}
