/* Lacy hero: the scroll scene's layout and words. Defines window.LacyHero only.
 *
 * When <html> has class "m3d" (set in the page head when WebGL2 and ES modules are there and
 * motion is welcome), the hero is a tall scroll scene with a sticky full-viewport stage.
 * This script turns scroll position into progress 0..1, smooths it with a spring (small overshoot
 * at most), fades the first words out and the second line in, and washes the stage to the
 * page colour near the end. The 3D meadow (meadow3d.js) reads LacyHero.p and draws the camera.
 *
 * Fallback: if the 3D module cannot load or start, LacyHero.fail() removes "m3d" and the hero
 * goes back to its normal height with the CSS meadow images, exactly as before.
 * Nothing runs while the page is still: one passive scroll listener, and a rAF loop only
 * while the spring is moving.
 */
(function () {
  'use strict';

  var root = document.documentElement;
  var listeners = [];
  var api = { p: 0, raw: 0, failed: false, active: false, on: on, fail: fail, ready: ready };
  window.LacyHero = api;

  function on(fn) { if (typeof fn === 'function') listeners.push(fn); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function ss(e0, e1, x) { var t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); }

  var hero = document.querySelector('.hero');
  var a = hero && hero.querySelector('.hero-a');
  var b = hero && hero.querySelector('.hero-b');
  var wash = hero && hero.querySelector('.wash');
  var hint = hero && hero.querySelector('.hint');
  var hintHome = hint ? hint.parentNode : null;
  var readyTimer = 0, queued = false, raf = 0, last = 0;
  // spring: response .5 s, damping .9 (well under 1% overshoot)
  var K = Math.pow(2 * Math.PI / 0.5, 2), C = 4 * Math.PI * 0.9 / 0.5, vel = 0;

  if (!hero || !a || !b || !root.classList.contains('m3d')) {
    root.classList.remove('m3d');
    return;
  }
  api.active = true;

  // the hint about the menu pill moves under the second line, where there is room for it
  if (hint) b.appendChild(hint);

  function fail(why) {
    if (api.failed) return;
    api.failed = true;
    api.active = false;
    try {
      clearTimeout(readyTimer);
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      root.classList.remove('m3d');
      hero.classList.remove('is-3d');
      [a, b, wash].forEach(function (el) {
        if (!el) return;
        el.style.removeProperty('opacity');
        el.style.removeProperty('transform');
        el.style.removeProperty('visibility');
        el.style.removeProperty('pointer-events');
      });
      if (hint && hintHome) hintHome.appendChild(hint);
      if (why && window.console && console.info) console.info('Lacy hero: 3D off,', why && why.message ? why.message : why);
    } catch (e) { /* never throw */ }
  }

  function ready() { clearTimeout(readyTimer); }

  // the module never arrived (blocked, offline, very old browser): back to the normal hero
  readyTimer = setTimeout(function () { fail('the 3D scene did not start'); }, 20000);
  var mod = document.getElementById('meadow3d');
  if (mod) mod.addEventListener('error', function () { fail('the 3D module did not load'); });

  function measure() {
    var r = hero.getBoundingClientRect();
    var span = hero.offsetHeight - (window.innerHeight || 1);
    return span > 0 ? clamp(-r.top / span, 0, 1) : 0;
  }

  function apply(p) {
    var ao = 1 - ss(0.26, 0.42, p);
    a.style.opacity = ao.toFixed(3);
    a.style.transform = 'translate3d(0,' + (-56 * ss(0.18, 0.5, p)).toFixed(1) + 'px,0)';
    a.style.visibility = ao < 0.01 ? 'hidden' : '';
    a.style.pointerEvents = ao < 0.3 ? 'none' : '';
    var bin = ss(0.44, 0.58, p), bout = ss(0.78, 0.9, p), bo = bin * (1 - bout);
    b.style.opacity = bo.toFixed(3);
    b.style.transform = 'translate3d(0,' + ((1 - bin) * 28 - bout * 28).toFixed(1) + 'px,0)';
    b.style.visibility = bo < 0.01 ? 'hidden' : 'visible';
    if (wash) wash.style.opacity = ss(0.9, 1.0, p).toFixed(3);
  }

  function emit() {
    for (var i = 0; i < listeners.length; i++) {
      try { listeners[i](api.p); } catch (e) { /* a listener must not stop the scroll */ }
    }
  }

  function tick(now) {
    raf = 0;
    if (api.failed) return;
    var dt = clamp((now - last) / 1000, 0.001, 0.05);
    last = now;
    var n = Math.max(1, Math.ceil(dt / 0.004)), h = dt / n, x = api.p;
    for (var i = 0; i < n; i++) {
      var acc = K * (api.raw - x) - C * vel;
      vel += acc * h;
      x += vel * h;
    }
    var settled = Math.abs(api.raw - x) < 1e-4 && Math.abs(vel) < 1e-3;
    if (settled) { x = api.raw; vel = 0; }
    api.p = clamp(x, -0.02, 1.02);
    apply(clamp(api.p, 0, 1));
    emit();
    if (!settled) raf = requestAnimationFrame(tick);
  }

  function onScroll() {
    if (queued || api.failed) return;
    queued = true;
    requestAnimationFrame(function (now) {
      queued = false;
      var r = measure();
      if (r === api.raw && !raf) return;
      api.raw = r;
      if (!raf) { last = now - 16; raf = requestAnimationFrame(tick); }
    });
  }

  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll, { passive: true });
  api.raw = api.p = measure();
  apply(api.p);
})();
