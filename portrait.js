/* portrait.js: the hero portrait reacts to the visitor.
   Desktop (mouse): looks at the text when the cursor is on it, smiles on the buttons,
   closes his eyes after 5 s of stillness or when the cursor leaves the window.
   Everywhere: looks down while the page scrolls down and ahead, serious, while it scrolls up;
   0.7 s after scrolling stops he goes back to what the cursor asks (main on touch).
   Desktop: smiles for 900 ms after a click on a menu link.
   Desktop priority: menu click > scrolling > cursor zones and closed eyes > main.
   Touch (no hover): starts with eyes closed, smiles about 1 s after the curtain lifts, then main;
   smiles for 900 ms on a tap on the hero buttons; dozes after 6 s without touch or scroll and
   smiles for 1.2 s when woken; smiles for 1.2 s when he comes back into view from above
   (once every 20 s); closed then main when the tab comes back; looks at the logo for 800 ms
   when the menu closes. Touch priority: menu open > hero button tap > scrolling >
   welcome, wake and logo glance > doze > main. The photo never changes twice within 400 ms.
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
  var GAP = 400, CTA_HOLD = 900, DOZE = 6000, WAKE_SMILE = 1200, WELCOME_EVERY = 20000;
  var ctaHold = false, ctaTimer = null, dozing = false, dozeTimer = null, introWaiting = false;
  var steps = [], stepTimer = null, stepRunning = false;   /* short scripted reactions: [{face, ms}] */
  var lastSwap = 0, swapTimer = null, wasOut = false, lastWelcome = -1e9, welcomePending = false;
  var ratio = 1;

  /* what the touch face should be right now, by priority */
  function decideTouch() {
    if (menuOpen || ctaHold) return 'smile';
    if (scrolling) return scrollDir === 'down' ? 'down' : 'main';
    if (steps.length) return steps[0].face;
    if (dozing || introWaiting) return 'closed';
    return 'main';
  }
  /* a scripted step only starts its clock once nothing above it is showing */
  function runSteps() {
    if (stepRunning || !steps.length || menuOpen || ctaHold || scrolling) return;
    stepRunning = true;
    stepTimer = setTimeout(function () { stepRunning = false; steps.shift(); applyTouch(); }, steps[0].ms);
  }
  function stopSteps() { clearTimeout(stepTimer); stepRunning = false; }
  function playSteps(list) { stopSteps(); steps = list.slice(); applyTouch(); }
  function applyTouch() {
    if (FINE) return;
    /* anything above a scripted step pauses it; it restarts from its first moment later */
    if (stepRunning && (menuOpen || ctaHold || scrolling)) stopSteps();
    runSteps();
    var face = decideTouch();
    if (face === current) { clearTimeout(swapTimer); swapTimer = null; return; }
    var wait = lastSwap + GAP - Date.now();
    if (wait > 0) { if (!swapTimer) swapTimer = setTimeout(function () { swapTimer = null; applyTouch(); }, wait); return; }
    lastSwap = Date.now();
    show(face);
  }

  function armDoze() {
    clearTimeout(dozeTimer);
    if (FINE) return;
    dozeTimer = setTimeout(function () {
      if (!heroVisible || document.hidden || menuOpen || ctaHold || scrolling || steps.length || introWaiting) { armDoze(); return; }
      dozing = true; applyTouch();
    }, DOZE);
  }
  /* a touch or a scroll: wakes him up with a smile if he was dozing */
  function touchActivity() {
    if (dozing) { dozing = false; playSteps([{ face: 'smile', ms: WAKE_SMILE }]); }
    armDoze();
  }
  function onCtaTap(e) {
    if (!e.target || !e.target.closest || !e.target.closest('[data-r="hero-cta"] a')) return;
    ctaHold = true; clearTimeout(ctaTimer);
    applyTouch();                                   /* never delays the link */
    ctaTimer = setTimeout(function () { ctaHold = false; applyTouch(); }, CTA_HOLD);
  }
  function onTouchRatio(r) {
    ratio = r;
    if (r === 0) { if (window.scrollY > 0) wasOut = true; }   /* ignores the observer's first report before layout */
    else if (r >= 0.6 && wasOut) {
      wasOut = false;
      if (scrollDir === 'up' || scrolling) welcomePending = true;
    }
  }
  /* entry: eyes closed until about 1 s after the curtain lifts (or after load) */
  function intro() {
    introWaiting = true;
    var tries = 0;
    var swap = function () {
      if (!introWaiting) return;
      sync();                                       /* the template may be re-rendering the hero */
      var f = faces.closed, m = faces[current];
      if (!f || !m) { if (++tries < 40) setTimeout(swap, 75); return; }
      if (f !== m) {
        f.style.transition = 'none'; m.style.transition = 'none';
        m.classList.remove('is-on'); f.classList.add('is-on'); current = 'closed'; lastSwap = Date.now();
        requestAnimationFrame(function () { f.style.transition = ''; m.style.transition = ''; });
      }
    };
    decoded('closed').then(swap);
    var root = document.documentElement;
    var go = function () {
      setTimeout(function () { introWaiting = false; playSteps([{ face: 'smile', ms: 1200 }]); armDoze(); }, 1000);
    };
    var afterLoad = function () {
      if (!root.classList.contains('curtain')) { go(); return; }
      var mo = new MutationObserver(function () { if (!root.classList.contains('curtain')) { mo.disconnect(); go(); } });
      mo.observe(root, { attributes: true, attributeFilter: ['class'] });
    };
    if (document.readyState === 'complete') afterLoad(); else window.addEventListener('load', afterLoad, { once: true });
  }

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
    if (!FINE) {
      if (welcomePending && ratio >= 0.6 && Date.now() - lastWelcome > WELCOME_EVERY) {
        lastWelcome = Date.now(); playSteps([{ face: 'smile', ms: 1200 }]);
      }
      welcomePending = false;
      applyTouch(); armDoze(); return;
    }
    if (menuOpen || clickHold) return;
    if (heroVisible && !document.hidden) show(baseFace());
    armIdle();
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
      if (FINE) clearTimers(); else touchActivity();
    }
    if (dir !== scrollDir) {
      scrollDir = dir;
      if (!FINE) { if (heroVisible && !document.hidden) applyTouch(); }
      else if (!menuOpen && !clickHold && heroVisible && !document.hidden) show(dir === 'down' ? 'down' : 'main');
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
    if (!FINE) {
      /* open: smile wins; closed: a glance at the logo, then main */
      if (open) { dozing = false; steps = []; stopSteps(); }
      else playSteps([{ face: 'logo', ms: 800 }]);
      applyTouch(); armDoze(); return;
    }
    if (open) { clearTimers(); show('smile'); }
    else {
      show('main');
      lastZone = 'main';
      if (!scrolling) armIdle();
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
    if (!FINE) { if (visible) { applyTouch(); armDoze(); } return; }
    if (scrolling || menuOpen || clickHold) { if (!visible) clearTimers(); return; }
    if (!visible) { clearTimers(); show('main'); lastZone = 'main'; }
    else if (outside) show('closed');
    else armIdle();
  }

  function start() {
    if (ready) return true;
    box = null; sync();
    if (!box || !faces.main || !faces.smile || !faces.side || !faces.closed) return false;
    ready = true;

    if ('IntersectionObserver' in window) {
      io = new IntersectionObserver(function (es) {
        es.forEach(function (en) {
          if (en.target !== box) return;
          var r = en.isIntersecting ? en.intersectionRatio : 0;
          if (!FINE) onTouchRatio(r);
          var v = r >= 0.25;
          if (v !== heroVisible) onHeroVisibility(v);
        });
      }, { threshold: [0, 0.25, 0.6] });
      io.observe(box);
    }
    document.addEventListener('visibilitychange', function () {
      if (FINE) { if (document.hidden) clearTimers(); else armIdle(); return; }
      if (document.hidden) { clearTimeout(dozeTimer); return; }
      /* back to the tab: a quick wake-up, eyes closed then main */
      if (heroVisible && !introWaiting) { dozing = false; playSteps([{ face: 'closed', ms: 600 }]); }
      armDoze();
    });

    anchorY = window.scrollY;
    window.addEventListener('scroll', onScroll, { passive: true });
    if (!FINE) { var ci = img('closed'); if (ci) ci.loading = 'eager'; intro(); }
    watchMenu();

    var go = function () {
      preload();
      if (FINE) {
        document.addEventListener('mousemove', onMove, { passive: true });
        document.addEventListener('click', onNavClick, true);
        document.addEventListener('mouseout', onLeaveWindow);
        armIdle();
      } else {
        document.addEventListener('click', onCtaTap, true);
        document.addEventListener('touchstart', touchActivity, { passive: true });
        document.addEventListener('pointerdown', function (e) { if (e.pointerType !== 'mouse') touchActivity(); }, { passive: true });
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
