/* One opening per tab. An explicit homepage refresh also replays the signature. */
(() => {
  'use strict';
  const key = 'sleet.website-opening.v1';
  const threshold = 600;
  const deadline = 8000;
  const navigation = performance.getEntriesByType('navigation')[0];
  const storefront = document.documentElement.hasAttribute?.('data-storefront');
  const replay = storefront && navigation?.type === 'reload';
  if (navigation && navigation.type !== 'navigate' && !replay) return;
  try {
    if (!replay && sessionStorage.getItem(key)) return;
    // A fast first visit counts too: later page changes must not introduce a splash.
    sessionStorage.setItem(key, '1');
  } catch (_) {
    // Without session storage we cannot promise that it will only play once.
    return;
  }
  if (document.readyState === 'complete' || performance.now() >= deadline) return;

  if (storefront) return storefrontOpening();

  let finished = false;
  let overlay;
  let showTimer;
  let deadlineTimer;
  const cleanups = [];
  function listen(target, type, callback) {
    target.addEventListener(type, callback);
    cleanups.push(() => target.removeEventListener(type, callback));
  }
  function finish() {
    if (finished) return;
    finished = true;
    clearTimeout(showTimer);
    clearTimeout(deadlineTimer);
    cleanups.forEach(cleanup => cleanup());
    if (overlay) overlay.remove();
  }
  function show() {
    if (finished || document.hidden) return;
    overlay = document.createElement('div');
    overlay.id = 'sleet-opening';
    overlay.setAttribute('role', 'status');
    overlay.setAttribute('aria-label', 'Loading website');
    // Self-contained styles avoid another stylesheet request on a slow connection.
    overlay.style.cssText = 'position:fixed;inset:0;z-index:2147483647;display:flex;align-items:center;justify-content:center;background:#f5f9fb;pointer-events:none';
    const logo = document.createElement('img');
    logo.width = 160;
    logo.height = 160;
    logo.alt = '';
    logo.style.cssText = 'width:160px;height:160px;visibility:hidden';
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
    function setStill() { logo.src = '/assets/sleet-motion/sleet-opening-still.webp'; }
    logo.onload = () => { logo.style.visibility = 'visible'; };
    logo.onerror = () => { logo.onerror = null; setStill(); };
    logo.src = reducedMotion.matches
      ? '/assets/sleet-motion/sleet-opening-still.webp'
      : '/assets/sleet-motion/sleet-opening-intro.webp';
    // Turning motion back on never replays an intro that has already started.
    listen(reducedMotion, 'change', event => { if (event.matches) setStill(); });
    overlay.append(logo);
    document.documentElement.append(overlay);
  }
  function checkContent() {
    if (finished) return;
    const images = [...document.querySelectorAll('body img')].filter(img => {
      if (img.complete || img.loading === 'lazy') return false;
      const rect = img.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0 && rect.top < innerHeight && rect.bottom > 0
        && rect.left < innerWidth && rect.right > 0;
    });
    const pending = images.map(img => new Promise(resolve => {
      listen(img, 'load', resolve);
      listen(img, 'error', resolve);
    }));
    if (document.fonts) pending.push(document.fonts.ready);
    // DOM + visible images + fonts; analytics, lazy images and embeds cannot hold it open.
    Promise.all(pending).then(finish, finish);
  }
  showTimer = setTimeout(show, Math.max(0, threshold - performance.now()));
  deadlineTimer = setTimeout(finish, Math.max(0, deadline - performance.now()));
  listen(window, 'pagehide', finish);
  listen(window, 'pointerdown', finish);
  listen(window, 'keydown', finish);
  listen(document, 'visibilitychange', () => { if (document.hidden) finish(); });
  if (document.readyState === 'loading') listen(document, 'DOMContentLoaded', checkContent);
  else checkContent();

  // The storefront shares one mark between the opening and the masthead.
  // Its arrival is skippable, and never waits for WebGL, video, or analytics.
  function storefrontOpening() {
    const root = document.documentElement;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    if (location.hash || new URLSearchParams(location.search).get('view') === 'pricing' ||
        reduced.matches || document.hidden || window.scrollY ||
        performance.getEntriesByType('paint').some(entry => entry.name === 'first-contentful-paint')) return;

    const events = new AbortController();
    const on = (target, type, fn) => target.addEventListener(type, fn, {passive:true, signal:events.signal});
    function reveal() {
      document.dispatchEvent(new Event('sleet:reveal'));
    }
    let doneTimer;
    function end() {
      if (events.signal.aborted) return;
      events.abort();
      clearTimeout(doneTimer);
      if (!root.classList.contains('landing')) reveal();
      root.classList.remove('arriving', 'landing', 'landed');
      root.classList.add('signed');
    }
    function dock() {
      if (events.signal.aborted) return;
      const mark = document.querySelector('.mast .sleet-brand img');
      const crystal = document.querySelector('#sleet-arrival .crystal');
      if (!mark?.naturalWidth || !crystal || window.scrollY) return end();
      const to = mark.getBoundingClientRect(), from = crystal.getBoundingClientRect();
      if (!to.width || !from.width) return end();
      crystal.style.setProperty('--dock-x', (to.left + to.width/2 - from.left - from.width/2) + 'px');
      crystal.style.setProperty('--dock-y', (to.top + to.height/2 - from.top - from.height/2) + 'px');
      crystal.style.setProperty('--dock-scale', to.width / from.width);
      root.classList.add('landing');
      reveal();
      on(crystal, 'animationend', e => {
        if (e.animationName === 'dock-mark') root.classList.add('landed');
      });
      clearTimeout(doneTimer);
      doneTimer = setTimeout(end, 910);
    }
    function prepare() {
      const image = document.querySelector('.mast .sleet-brand img');
      const poster = document.querySelector('#turntable .poster');
      if (!image || !poster || events.signal.aborted) return end();
      // Hold the finished mark only if the first image is still arriving.
      const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
      const ready = Promise.allSettled([image.decode?.(), poster.decode?.(), document.fonts?.ready]);
      Promise.all([delay(640), Promise.race([ready, delay(1300)])]).then(dock, end);
    }
    on(reduced, 'change', end);
    on(document, 'visibilitychange', end);
    for (const type of ['pointerdown','keydown','scroll','resize','pagehide','hashchange','focusin']) on(window,type,end);
    doneTimer = setTimeout(end, 2450);
    root.classList.add('arriving');
    if (document.readyState === 'loading') on(document, 'DOMContentLoaded', prepare);
    else prepare();
  }
})();
