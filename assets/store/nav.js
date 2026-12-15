(() => {
  const head = document.querySelector('.site-header');
  const trigger = head.querySelector('.toggle-site');
  const nav = head.querySelector('#main-links');
  const more = head.querySelector('.site-more > button');
  const links = head.querySelector('#more-links');
  const narrow = matchMedia('(max-width: 800px)');
  const pricing = new URLSearchParams(location.search).get('view') === 'pricing';
  if (pricing) head.querySelector('[data-price-link]').setAttribute('aria-current', 'page');

  function dropdown(show) {
    more.setAttribute('aria-expanded', String(show));
    links.inert = !show;
    links.hidden = !show;
  }
  function menu(show) {
    // Closing panels may still be visible for a few frames. Remove them from
    // keyboard navigation immediately, but always restore the desktop links.
    nav.inert = narrow.matches && !show;
    nav.classList.toggle('opened', show);
    trigger.setAttribute('aria-expanded', String(show));
    dropdown(false);
    if (show) {
      nav.scrollTop = 0;
      nav.querySelector('a').focus({preventScroll:true});
    }
  }
  trigger.onclick = () => menu(!nav.classList.contains('opened'));
  more.onclick = () => dropdown(links.hidden);
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    if (!links.hidden) { dropdown(false); more.focus(); }
    else if (nav.classList.contains('opened')) { menu(false); trigger.focus(); }
  });
  document.addEventListener('click', e => {
    if (!head.contains(e.target) || e.target.closest('a')) menu(false);
    else if (!e.target.closest('.site-more')) dropdown(false);
  });
  document.addEventListener('focusin', e => {
    if (!head.contains(e.target)) menu(false);
    else if (!e.target.closest('.site-more')) dropdown(false);
  });
  narrow.addEventListener('change', () => menu(false));
  const scroll = () => head.classList.toggle('scrolled', window.scrollY > 8);
  window.addEventListener('scroll', scroll, { passive: true });
  scroll();
})();
