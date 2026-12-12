/* The footer's one behaviour of its own: the round "back to top" button glides the page up instead of jumping, then
   hands focus to the top of the page so keyboard users land where they can see. Its scroll-linked motion (the tall
   card rising, the name coming up from below) is drawn by CSS. */
import { $, reduceMotion } from '../core/dom.js';

export function initFooter() {
  const up = $('.ftr [data-top]');
  if (!up) return;
  up.addEventListener('click', (e) => {
    e.preventDefault();
    window.scrollTo({ top: 0, behavior: reduceMotion() ? 'instant' : 'smooth' });
    const main = $('#main');
    if (main) setTimeout(() => main.focus({ preventScroll: true }), reduceMotion() ? 0 : 900);
  });
}
