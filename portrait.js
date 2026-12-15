/* portrait.js: the hero portrait reacts to the visitor.
   Desktop (mouse): looks at the text when the cursor is on it, smiles on the buttons,
   closes his eyes after 5 s of stillness or when the cursor leaves the window.
   Touch: one slow sequence on load, repeated once per tap on the photo.
   Everywhere: looks down while the page scrolls down and ahead, serious, while it scrolls up;
   0.7 s after scrolling stops he goes back to what the cursor asks (main on touch).
   Smiles while the mobile menu is open, and for 900 ms after a click on a desktop menu link.
   Priority: mobile menu open > desktop menu click > scrolling > cursor zones, closed eyes and the touch sequence > main.
   Reduced motion: main expression only. Timers pause when the hero is off screen
   or the tab is hidden. */
(function () {
  var RM = false;
  try { RM = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}
  if (RM) return;
  var FINE = window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  var DWELL = 150, IDLE = 5000, STEP = 1500, FADE = 400, SCROLL_END = 700, SCROLL_MIN = 8, CLICK_HOLD = 900;

  var box, faces = {}, current = 'main', heroVisible = true, ready = false;

  var io = null;
  /* the template can re-render the hero: pick up the new nodes if that happens */
  function sync() {
    if (box && box.isConnected) return;
    box = document.querySelector('[data-r="hero-photo"].portrait');
    faces = {};
    if (!box) return;
    [].slice.call(box.querySelectorAll('.pf')).forEach(function (p) { faces[p.getAttribute('data-face')] = p; });
    var on = box.querySelector('.pf.is-on');
    current = on ? on.getAttribute('data-face') : 'main';
    if (io) io.observe(box);
  }

  function img(face) { sync(); return faces[face] && faces[face].querySelector('img'); }

  function decoded(face) {
    var i = img(face);
    if (!i) return Promise.resolve();
    if (i.complete && i.naturalWidth) return i.decode ? i.decode().catch(function () {}) : Promise.resolve();
    return new Promise(function (res) { i.addEventListener('load', res, { once: true }); i.addEventListener('error', res, { once: true }); })
      .then(function () { return i.decode ? i.decode().catch(function () {}) : null; });
  }

  var swapToken = 0;
  function show(face) {
    sync();
    if (!faces[face] || face === current) return;
    var token = ++swapToken;
    decoded(face).then(function () {
      if (token !== swapToken) return;            /* a newer request won */
      var prev = faces[current], next = faces[face];
      Object.keys(faces).forEach(function (k) { if (faces[k] !== prev && faces[k] !== next) faces[k].classList.remove('is-on', 'is-prev'); });
      prev.classList.remove('is-on'); prev.classList.add('is-prev');
      next.classList.remove('is-prev'); next.classList.add('is-on');
      current = face;
      setTimeout(function () { if (token === swapToken) prev.classList.remove('is-prev'); }, FADE + 50);
    });
  }

  /* preload the extra faces once the page has finished loading */
  function preload() {
    ['smile', 'side', 'closed', 'logo', 'down'].forEach(function (f) {
      var i = img(f); if (!i) return;
      i.loading = 'eager';
      var pre = new Image();
      pre.src = i.currentSrc || i.src;
      decoded(f);
    });
  }

  /* ── desktop ─────────────────────────────────────────────────────────── */
  var dwellTimer = null, idleTimer = null, pendingZone = null, lastZone = 'main', outside = false;

  function zoneOf(target) {
    if (!target || !target.closest) return 'main';
    if (target.closest('[data-r="nav-logo"]')) return 'logo';            /* logo, top left: looks up and to the left */
    if (target.closest('[data-r="nav-links"] a')) return 'side';         /* menu, top right: looks to the right */
    if (target.closest('[data-r="hero-cta"] a')) return 'smile';
    if (target.closest('[data-r="hero-photo"]')) return 'main';
    if (target.closest('[data-r="hero"] > div:last-child')) return 'side';
    return 'main';
  }

  function clearTimers() { clearTimeout(dwellTimer); clearTimeout(idleTimer); dwellTimer = idleTimer = null; pendingZone = null; }

  function armIdle() {
    clearTimeout(idleTimer);
    if (!heroVisible || document.hidden || scrolling || menuOpen || clickHold) return;
    idleTimer = setTimeout(function () { if (heroVisible && !document.hidden) show('closed'); }, IDLE);
  }

  function onMove(e) {
    if (!ready) return;
    outside = false;
    mouseX = e.clientX; mouseY = e.clientY;
    if (scrolling || menuOpen || clickHold) return;   /* higher priority reactions own the face */
    var zone = zoneOf(e.target);
    armIdle();
    if (current === 'closed') { lastZone = zone; pendingZone = null; clearTimeout(dwellTimer); show(zone); return; }
    if (zone === lastZone && current === zone) { clearTimeout(dwellTimer); pendingZone = null; return; }
    if (zone === pendingZone) return;
    pendingZone = zone;
    clearTimeout(dwellTimer);
    dwellTimer = setTimeout(function () { lastZone = zone; pendingZone = null; if (heroVisible) show(zone); }, DWELL);
  }

  function onLeaveWindow(e) {
    if (e.relatedTarget || e.toElement) return;
    outside = true;
    clearTimeout(dwellTimer); pendingZone = null;
    if (heroVisible && !document.hidden && !scrolling && !menuOpen && !clickHold) show('closed');
  }

  /* ── touch ───────────────────────────────────────────────────────────── */
  var SEQ = ['main', 'smile', 'side', 'closed', 'main'], seqIndex = -1, seqTimer = null;

  function seqTick() {
    seqTimer = null;
    if (seqIndex < 0) return;
    if (!heroVisible || document.hidden || scrolling || menuOpen) return;   /* resumes from here later */
    show(SEQ[seqIndex]);
    seqIndex++;
    if (seqIndex >= SEQ.length) { seqIndex = -1; return; }
    seqTimer = setTimeout(seqTick, STEP);
  }
  function playSequence() {
    if (menuOpen) return;
    if (seqIndex >= 0) return;                      /* already running */
    seqIndex = 0;
    clearTimeout(seqTimer);
    seqTimer = setTimeout(seqTick, 0);
  }
  function resumeSequence() { if (seqIndex >= 0 && !seqTimer && !scrolling && !menuOpen) seqTimer = setTimeout(seqTick, STEP); }
  function pauseSequence() { clearTimeout(seqTimer); seqTimer = null; }

  /* ── scrolling ───────────────────────────────────────────────────────── */
  var scrolling = false, scrollDir = null, anchorY = 0, scrollRaf = 0, scrollEnd = null, mouseX = -1, mouseY = -1;

  /* what the face would be with no scroll and no menu */
  function baseFace() {
    if (!FINE) return 'main';
    if (outside) return 'closed';
    if (mouseX < 0) return 'main';
    var zone = zoneOf(document.elementFromPoint(mouseX, mouseY));
    lastZone = zone; pendingZone = null;
    return zone;
  }

  function scrollStopped() {
    scrollEnd = null;
    scrolling = false; scrollDir = null; anchorY = window.scrollY;
    if (menuOpen || clickHold) return;
    if (heroVisible && !document.hidden) show(baseFace());
    if (FINE) armIdle(); else resumeSequence();
  }

  function onScrollFrame() {
    scrollRaf = 0;
    var y = window.scrollY, dir = scrollDir;
    /* a direction counts only after 8 px in a row the same way, so small shakes change nothing */
    if (dir === 'down') { if (y > anchorY) anchorY = y; else if (anchorY - y >= SCROLL_MIN) { dir = 'up'; anchorY = y; } }
    else if (dir === 'up') { if (y < anchorY) anchorY = y; else if (y - anchorY >= SCROLL_MIN) { dir = 'down'; anchorY = y; } }
    else if (Math.abs(y - anchorY) >= SCROLL_MIN) { dir = y > anchorY ? 'down' : 'up'; anchorY = y; }
    else return;                                   /* below the threshold: not scrolling yet */

    clearTimeout(scrollEnd);
    scrollEnd = setTimeout(scrollStopped, SCROLL_END);
    if (!scrolling) {
      scrolling = true;
      if (FINE) { clearTimers(); } else pauseSequence();
    }
    if (dir !== scrollDir) {
      scrollDir = dir;
      if (!menuOpen && !clickHold && heroVisible && !document.hidden) show(dir === 'down' ? 'down' : 'main');
    }
  }
  function onScroll() {
    if (scrolling) { clearTimeout(scrollEnd); scrollEnd = setTimeout(scrollStopped, SCROLL_END); }
    if (!scrollRaf) scrollRaf = requestAnimationFrame(onScrollFrame);
  }

  /* ── desktop menu click ──────────────────────────────────────────────── */
  var clickHold = false, holdTimer = null;
  function onNavClick(e) {
    var a = e.target && e.target.closest && e.target.closest('[data-r="nav-links"] a');
    if (!a || !ready || menuOpen) return;
    /* smile right away (no dwell), and never hold up the link: navigation goes on as usual */
    clickHold = true;
    clearTimers();
    clearTimeout(holdTimer);
    show('smile');
    holdTimer = setTimeout(function () {
      clickHold = false;
      if (menuOpen) return;
      if (!heroVisible || document.hidden) { show('main'); lastZone = 'main'; return; }
      if (scrolling) { show(scrollDir === 'down' ? 'down' : 'main'); return; }
      show(baseFace());
      armIdle();
    }, CLICK_HOLD);
  }

  /* ── mobile menu ─────────────────────────────────────────────────────── */
  var menuOpen = false;
  function onMenu(open) {
    if (open === menuOpen) return;
    menuOpen = open;
    if (open) {
      if (FINE) clearTimers();
      else { pauseSequence(); seqIndex = -1; }    /* the smile wins: the running sequence is dropped */
      show('smile');
    } else {
      show('main');
      lastZone = 'main';
      if (FINE && !scrolling) armIdle();
    }
  }
  function watchMenu() {
    /* reads the menu's own state (aria-expanded on its button) instead of adding a second control */
    var check = function () {
      var t = document.querySelector('[data-r="nav-toggle"]');
      if (t) onMenu(t.getAttribute('aria-expanded') === 'true');
    };
    new MutationObserver(function (list) {
      for (var i = 0; i < list.length; i++) {
        var n = list[i].target;
        if (list[i].type === 'childList' || (n.getAttribute && n.getAttribute('data-r') === 'nav-toggle')) { check(); return; }
      }
    }).observe(document.body, { attributes: true, attributeFilter: ['aria-expanded'], subtree: true, childList: true });
    check();
  }

  /* ── visibility ──────────────────────────────────────────────────────── */
  function onHeroVisibility(visible) {
    heroVisible = visible;
    if (scrolling || menuOpen || clickHold) { if (!visible && FINE) clearTimers(); return; }
    if (FINE) {
      if (!visible) { clearTimers(); show('main'); lastZone = 'main'; }
      else if (outside) show('closed');
      else armIdle();
    } else {
      if (visible) resumeSequence(); else pauseSequence();
    }
  }

  function start() {
    if (ready) return true;
    box = null; sync();
    if (!box || !faces.main || !faces.smile || !faces.side || !faces.closed) return false;
    ready = true;

    if ('IntersectionObserver' in window) {
      io = new IntersectionObserver(function (es) { es.forEach(function (en) { if (en.target === box) onHeroVisibility(en.isIntersecting); }); }, { threshold: 0.25 });
      io.observe(box);
    }
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) { if (FINE) clearTimers(); else pauseSequence(); }
      else if (FINE) armIdle(); else resumeSequence();
    });

    anchorY = window.scrollY;
    window.addEventListener('scroll', onScroll, { passive: true });
    watchMenu();

    var go = function () {
      preload();
      if (FINE) {
        document.addEventListener('mousemove', onMove, { passive: true });
        document.addEventListener('click', onNavClick, true);
        document.addEventListener('mouseout', onLeaveWindow);
        armIdle();
      } else {
        Promise.all(['smile', 'side', 'closed'].map(decoded)).then(playSequence);
        document.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('[data-r="hero-photo"]')) playSequence(); });
      }
    };
    if (document.readyState === 'complete') go(); else window.addEventListener('load', go, { once: true });
    return true;
  }

  /* the home template renders after this script: wait for the portrait to exist */
  if (!start()) {
    var mo = new MutationObserver(function () { if (start()) mo.disconnect(); });
    mo.observe(document.documentElement, { childList: true, subtree: true });
    setTimeout(function () { mo.disconnect(); }, 30000);
  }
})();
