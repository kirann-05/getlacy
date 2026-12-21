/* Lacy site motion. Defines window.LacyMotion only.
   - entering: a named IntersectionObserver lifts headings, figures, cards and FAQ rows into place once
   - scroll: one passive listener, at most one requestAnimationFrame per frame, and nothing runs once scrolling stops
   - figures count up once; FAQ rows open and close smoothly; the menu pill nudges on the first scroll
   - middle of the page: section headings rise word by word, the statement brightens word by word with scroll,
     the demo's Mac screen settles from a slight tilt on a spring while its wallpaper drifts slower than the frame,
     bento previews, privacy icons and the Focus timer play only while on screen ([data-live]: is-live / is-played)
   The hero load sequence, hover and press live in motion.css. Reduced motion: nothing here runs.
   With the 3D scroll hero on (html.m3d), hero.js owns the hero's scroll motion and this file leaves it alone. */
(function () {
  'use strict';

  var started = false;

  function reducedMotion() {
    try {
      return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch (e) { return false; }
  }

  function cssSupports(prop, value) {
    try { return !!(window.CSS && CSS.supports && CSS.supports(prop, value)); } catch (e) { return false; }
  }

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function easeOutCubic(t) { var u = 1 - t; return 1 - u * u * u; }

  function all(sel) {
    try { return Array.prototype.slice.call(document.querySelectorAll(sel)); } catch (e) { return []; }
  }

  /* ---------------- entering ---------------- */

  var ENTER_SELECTORS = [
    '.eyebrow', '.lede', '.picker', '.tile', '.fig', '.card', '.priv', '#faqs details',
    '.dl h2', '.dl .icon', '.dl .lead', '.dl .opt h3', '.dl .opt p', '.dl .opt .btn'
  ];

  function setupEntering() {
    if (!('IntersectionObserver' in window)) return; // no observer: leave everything as it is
    var vh = window.innerHeight || document.documentElement.clientHeight || 0;
    var seen = [];
    ENTER_SELECTORS.forEach(function (sel) {
      all(sel).forEach(function (el) { if (seen.indexOf(el) < 0) seen.push(el); });
    });
    // anything already on the first screen stays put: it must not wait for scroll
    var pending = seen.filter(function (el) {
      var r = el.getBoundingClientRect();
      return vh > 0 && r.top > vh;
    });
    if (!pending.length) return;

    var enterObserver = new IntersectionObserver(function (entries) {
      var coming = entries.filter(function (en) { return en.isIntersecting; })
        .map(function (en) { return en.target; });
      // elements that arrive together are staggered in document order
      coming.sort(function (a, b) {
        return a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;
      });
      coming.forEach(function (el, i) {
        enterObserver.unobserve(el);
        reveal(el, Math.min(i, 4) * 70);
      });
    }, { rootMargin: '0px 0px -6% 0px', threshold: 0 });

    pending.forEach(function (el) {
      el.classList.add('lm-pre');
      enterObserver.observe(el);
    });

    // printing or saving the page shows everything at rest
    window.addEventListener('beforeprint', function () {
      pending.forEach(function (el) { finishReveal(el); });
    });
  }

  function reveal(el, delay) {
    if (!el.classList.contains('lm-pre')) return;
    if (delay) el.style.setProperty('--lm-d', delay + 'ms');
    // next frame, so the starting state is committed before the transition
    requestAnimationFrame(function () {
      el.classList.add('lm-in');
      var done = false;
      function end(e) {
        if (done || (e && e.target !== el)) return;
        if (e && e.propertyName && e.propertyName !== 'translate') return;
        done = true;
        finishReveal(el);
      }
      el.addEventListener('transitionend', end);
      // safety net if transitionend never fires (hidden tab, no transitions)
      setTimeout(end, 1400 + (delay || 0));
    });
    if (el.matches && el.matches('.fig')) countUp(el.querySelector('b[data-count]'));
  }

  function finishReveal(el) {
    el.classList.remove('lm-pre', 'lm-in');
    el.style.removeProperty('--lm-d');
  }

  /* ---------------- figures count up once ---------------- */

  var counted = [];
  function countUp(b) {
    if (!b || counted.indexOf(b) >= 0) return;
    counted.push(b);
    var target = parseFloat(b.getAttribute('data-count'));
    if (!isFinite(target)) return;
    var suffix = b.getAttribute('data-suffix') || '';
    var decimals = ((b.getAttribute('data-count').split('.')[1]) || '').length;
    var final = b.textContent;
    var dur = 1100, t0 = 0;
    function frame(now) {
      if (!t0) t0 = now;
      var t = clamp((now - t0) / dur, 0, 1);
      if (t >= 1) { b.textContent = final; return; }
      b.textContent = (target * easeOutCubic(t)).toFixed(decimals) + suffix;
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  function setupCounters() {
    // counters on the first screen, or with no observer, count straight away
    var vh = window.innerHeight || 0;
    all('.fig b[data-count]').forEach(function (b) {
      var fig = b.closest ? b.closest('.fig') : null;
      var r = b.getBoundingClientRect();
      if (!('IntersectionObserver' in window)) return; // keep the static figure
      if (vh > 0 && r.top <= vh && r.bottom >= 0) { countUp(b); return; }
      if (fig && fig.classList.contains('lm-pre')) return; // the entering observer starts it
      var countObserver = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (en.isIntersecting) { countObserver.disconnect(); countUp(b); }
        });
      }, { threshold: 0.4 });
      countObserver.observe(b);
    });
  }

  /* ---------------- FAQ: smooth open and close ---------------- */

  var faqAnims = typeof WeakMap === 'function' ? new WeakMap() : null;

  function setupDetails() {
    if (!faqAnims || !Element.prototype.animate) return; // native toggle
    document.addEventListener('click', function (e) {
      var s = e.target && e.target.closest ? e.target.closest('summary') : null;
      if (!s) return;
      var d = s.parentElement;
      if (!d || d.tagName !== 'DETAILS') return;
      e.preventDefault();
      toggleDetails(d, s);
    });
  }

  function closedHeight(d, s) {
    var cs = getComputedStyle(d);
    return s.offsetHeight + parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom) +
      parseFloat(cs.borderTopWidth) + parseFloat(cs.borderBottomWidth);
  }

  function toggleDetails(d, s) {
    var running = faqAnims.get(d);
    var opening = running ? !running.opening : !d.open;
    var from = d.getBoundingClientRect().height;
    if (running) running.anim.cancel();
    var to;
    if (opening) {
      d.open = true;
      d.style.height = 'auto';
      to = d.getBoundingClientRect().height;
    } else {
      to = closedHeight(d, s);
    }
    d.style.overflow = 'hidden';
    d.classList.toggle('lm-closing', !opening);
    var anim = d.animate({ height: [from + 'px', to + 'px'] }, {
      duration: opening ? 380 : 260,
      easing: 'cubic-bezier(.22,1,.36,1)'
    });
    var state = { anim: anim, opening: opening };
    faqAnims.set(d, state);
    if (opening) {
      var p = d.querySelector('p');
      if (p && p.animate) {
        p.animate({ opacity: [0.35, 1], translate: ['0 -6px', '0 0'] },
          { duration: 420, easing: 'cubic-bezier(.22,1,.36,1)' });
      }
    }
    anim.onfinish = function () {
      if (faqAnims.get(d) !== state) return;
      faqAnims.delete(d);
      if (!opening) d.open = false;
      d.classList.remove('lm-closing');
      d.style.removeProperty('height');
      d.style.removeProperty('overflow');
    };
    anim.oncancel = function () {
      if (faqAnims.get(d) === state) faqAnims.delete(d);
      d.classList.remove('lm-closing');
    };
  }

  /* ---------------- scroll-linked layers ---------------- */

  /* ---------------- words: headings rise word by word, the statement brightens with scroll ---------------- */

  function splitWords(el, cls) {
    if (!el || el.getAttribute('data-split')) return [];
    var text = el.textContent;
    var parts = text.split(/(\s+)/);
    el.textContent = '';
    var spans = [];
    parts.forEach(function (w) {
      if (!w) return;
      if (/^\s+$/.test(w)) { el.appendChild(document.createTextNode(' ')); return; }
      var sp = document.createElement('span');
      sp.className = cls;
      sp.textContent = w;
      sp.style.setProperty('--i', spans.length);
      el.appendChild(sp);
      spans.push(sp);
    });
    el.setAttribute('data-split', '1');
    return spans;
  }

  function setupHeadings() {
    if (!('IntersectionObserver' in window)) return;
    var vh = window.innerHeight || 0;
    var hs = all('.lm-h').filter(function (h) { return vh > 0 && h.getBoundingClientRect().top > vh; });
    if (!hs.length) return;
    var ob = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        var h = en.target;
        ob.unobserve(h);
        requestAnimationFrame(function () {
          h.classList.add('lm-hin');
          var n = h.querySelectorAll('.hw').length;
          setTimeout(function () { h.classList.remove('lm-hpre', 'lm-hin'); }, 1000 + n * 45);
        });
      });
    }, { rootMargin: '0px 0px -8% 0px' });
    hs.forEach(function (h) {
      splitWords(h, 'hw');
      h.classList.add('lm-hpre');
      ob.observe(h);
    });
    window.addEventListener('beforeprint', function () {
      hs.forEach(function (h) { h.classList.remove('lm-hpre', 'lm-hin'); });
    });
  }

  /* ---------------- live: previews, icons and the timer run only while on screen ---------------- */

  var timers = [];
  function setupLive() {
    var els = all('[data-live]');
    if (!els.length) return;
    function set(el, on) {
      if (on) el.classList.add('is-played');
      el.classList.toggle('is-live', on);
      timers.forEach(function (t) { if (t.card === el) t.run(on); });
    }
    all('[data-timer]').forEach(function (card) {
      var tEl = card.querySelector('.timer'), bar = card.querySelector('.prog i');
      if (!tEl) return;
      var rem = parseInt(tEl.getAttribute('data-rem'), 10), round = parseInt(tEl.getAttribute('data-round'), 10) || 1500;
      if (!isFinite(rem)) return;
      var iv = 0;
      function paint() {
        tEl.textContent = Math.floor(rem / 60) + ':' + String(rem % 60).padStart(2, '0');
        if (bar) bar.style.transform = 'scaleX(' + (1 - rem / round).toFixed(4) + ')';
      }
      timers.push({ card: card, run: function (on) {
        clearInterval(iv); iv = 0;
        if (on && rem > 0) iv = setInterval(function () {
          if (document.hidden) return;
          rem -= 1; paint();
          if (rem <= 0) { clearInterval(iv); iv = 0; }
        }, 1000);
      } });
    });
    if (!('IntersectionObserver' in window)) { els.forEach(function (el) { el.classList.add('is-played'); }); return; }
    els.forEach(function (el) { el.classList.add('lm-wait'); });
    var ob = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { set(en.target, en.isIntersecting); });
    }, { threshold: 0.35 });
    els.forEach(function (el) { ob.observe(el); });
    window.addEventListener('beforeprint', function () { els.forEach(function (el) { el.classList.add('is-played'); }); });
  }

  /* ---------------- scroll-linked layers ---------------- */

  function setupScroll() {
    var hero = document.querySelector('.hero');
    var heroWrap = hero ? hero.querySelector('.wrap') : null;
    var screen = document.querySelector('.mac .screen');
    var wall = screen ? screen.querySelector('.wall') : null;
    var sheen = screen ? screen.querySelector('.sheen') : null;
    var say = document.querySelector('[data-say]');
    var words = say ? splitWords(say, 'sw') : [];
    var lit = -1;
    var glassy = all('.glassy');
    var dl = document.querySelector('.dl');
    var pill = document.querySelector('.npill');
    var cssDrift = cssSupports('animation-timeline', 'view()');
    var nudged = false;
    var queued = false;
    var heroDirty = false;
    if (say && words.length) say.classList.add('lm-say');

    // the screen's tilt follows scroll on a spring (response .6 s, damping .78: a hair of overshoot, then still)
    var K = Math.pow(2 * Math.PI / 0.6, 2), C = 2 * 0.78 * (2 * Math.PI / 0.6);
    var tx = 1, tv = 0, tt = 1, tRaf = 0, tLast = 0, tFirst = true;
    function paintTilt() {
      if (!screen) return;
      if (tx === 1) { screen.style.removeProperty('transform'); return; }
      var u = 1 - tx;
      screen.style.transform = 'translate3d(0,' + (u * 30).toFixed(2) + 'px,0) rotateX(' + (u * 10).toFixed(3) + 'deg) scale(' + (0.96 + 0.04 * tx).toFixed(4) + ')';
    }
    function tiltFrame(now) {
      var dt = Math.min(1 / 30, Math.max(0.001, (now - tLast) / 1000)); tLast = now;
      var n = Math.max(1, Math.round(dt * 240)), h = dt / n;
      while (n--) { var a = -K * (tx - tt) - C * tv; tv += a * h; tx += tv * h; }
      if (Math.abs(tx - tt) < 0.0005 && Math.abs(tv) < 0.002) { tx = tt; tv = 0; tRaf = 0; paintTilt(); return; }
      paintTilt();
      tRaf = requestAnimationFrame(tiltFrame);
    }
    function setTilt(target) {
      if (tFirst) { tFirst = false; tt = tx = target; tv = 0; paintTilt(); return; }
      if (target === tt && !tRaf) return;
      tt = target;
      if (!tRaf) { tLast = performance.now(); tRaf = requestAnimationFrame(tiltFrame); }
    }

    function update() {
      queued = false;
      var y = window.pageYOffset || document.documentElement.scrollTop || 0;
      var vh = window.innerHeight || 1;

      // menu pill: once, on the first scroll
      if (!nudged && pill && y > 4) {
        nudged = true;
        pill.classList.add('lm-nudge');
      }

      // reads first, then writes
      var heroH = hero ? hero.offsetHeight : 0;
      var sr = screen ? screen.getBoundingClientRect() : null;
      var yr = (say && words.length) ? say.getBoundingClientRect() : null;
      var dr = (dl && !cssDrift) ? dl.getBoundingClientRect() : null;
      var gr = cssDrift ? [] : glassy.map(function (g) { return g.getBoundingClientRect(); });

      // hero: content drifts down a little slower than the page and fades as it leaves.
      // Not while the 3D scroll scene runs (html.m3d): hero.js moves the hero's words there.
      var scene3d = document.documentElement.classList.contains('m3d');
      if (scene3d && heroDirty) {
        heroWrap.style.removeProperty('transform');
        heroWrap.style.removeProperty('opacity');
        heroDirty = false;
      }
      if (heroWrap && heroH && !scene3d) {
        var p = clamp(y / heroH, 0, 1);
        if (p > 0 && p < 1) {
          heroWrap.style.transform = 'translate3d(0,' + (p * heroH * 0.18).toFixed(1) + 'px,0)';
          heroWrap.style.opacity = (1 - 0.5 * p).toFixed(3);
          heroDirty = true;
        } else if (heroDirty && p === 0) {
          heroWrap.style.removeProperty('transform');
          heroWrap.style.removeProperty('opacity');
          heroDirty = false;
        }
      }

      // statement: words brighten from .35 to full as it moves up the screen
      if (yr) {
        var q = clamp((vh * 0.9 - yr.top) / (vh * 0.5), 0, 1);
        var n = Math.ceil(q * words.length);
        if (n !== lit) {
          for (var k = 0; k < words.length; k++) words[k].classList.toggle('lit', k < n);
          lit = n;
        }
      }

      // the Mac: the lid settles from a slight tilt as it rises; the wallpaper and the glass sheen move at their own pace
      if (screen && sr) {
        var t = clamp((vh - sr.top) / (vh * 0.75), 0, 1);
        setTilt(easeOutCubic(t));
        if (sr.bottom > -40 && sr.top < vh + 40) {
          var mid = sr.top + sr.height / 2 - vh / 2;
          if (wall) wall.style.transform = 'translate3d(0,' + clamp(-mid * 0.07, -44, 44).toFixed(1) + 'px,0)';
          if (sheen) sheen.style.transform = 'translate3d(' + clamp(mid * 0.05, -48, 48).toFixed(1) + 'px,0,0)';
        }
      }

      // glassy washes (no scroll timelines): drift slower than the page
      gr.forEach(function (r, i) {
        if (r.bottom > 0 && r.top < vh) {
          var m = r.top + r.height / 2 - vh / 2;
          glassy[i].style.setProperty('--lm-par', clamp(-m * 0.06, -48, 48).toFixed(1) + 'px');
        }
      });

      // download band (no scroll timelines): meadow drifts slower than the page
      if (dl && dr && dr.bottom > 0 && dr.top < vh) {
        var dmid = dr.top + dr.height / 2 - vh / 2;
        var off = clamp(-dmid * 0.08, -56, 56);
        dl.style.setProperty('--lm-dl', off.toFixed(1) + 'px');
      }
    }

    function onScroll() {
      if (queued) return;
      queued = true;
      requestAnimationFrame(update);
    }

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    update();
  }

  /* ---------------- start ---------------- */

  function init() {
    if (started) return;
    started = true;
    try {
      if (reducedMotion()) return;
      document.documentElement.classList.add('lm');
      setupEntering();
      setupHeadings();
      setupLive();
      setupCounters();
      setupDetails();
      setupScroll();
    } catch (err) {
      try {
        all('.lm-pre').forEach(finishReveal);
        all('.lm-hpre').forEach(function (h) { h.classList.remove('lm-hpre', 'lm-hin'); });
        all('[data-live]').forEach(function (el) { el.classList.add('is-played'); });
        all('.lm-say').forEach(function (el) { el.classList.remove('lm-say'); });
        if (window.console && console.warn) console.warn('LacyMotion off:', err);
      } catch (e2) { /* never throw */ }
    }
  }

  window.LacyMotion = { init: init };
})();
