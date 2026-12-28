/* Lacy site: ambient sound (off by default).
 *
 * An original ambient piece made live with the Web Audio API, no audio files:
 *  - warm pads: two detuned voices per note through a slow, breathing low-pass filter,
 *    moving through four soft chords, 9.6 s each, cross-faded;
 *  - air: filtered noise like wind over the meadow, swelling slowly;
 *  - bells: an occasional quiet bell from a pentatonic set, panned across the room,
 *    following the pointer a little;
 *  - a shared reverb made from a generated impulse.
 * window.LacySound.chime() rings one soft bell, for the notch demo's page changes.
 * On by default (Kiran, 21 Dec): browsers allow sound only after a click, tap or key press,
 * so it starts on the visitor's first one anywhere on the page. The Sound button turns it
 * off (before that first gesture too, so nothing ever plays). It fades in over 2.5 s and
 * out over 1.2 s, suspends when the tab is hidden, and remembers nothing between visits.
 */
(function () {
  'use strict';
  var api = { on: false, chime: function () {}, toggle: function () {} };
  window.LacySound = api;
  try {
    var AC = window.AudioContext || window.webkitAudioContext;
    var btn = document.querySelector('.sound-btn');
    if (!AC || !btn) { if (btn) btn.hidden = true; return; }

    var ctx = null, master = null, wet = null, dry = null, padBus = null, bellBus = null;
    var chordTimer = 0, bellTimer = 0, airGain = null, padVoices = [], panX = 0, lastChime = 0;
    var wanted = true;   // what the switch shows; sound follows on the first gesture

    // D major colours: Dmaj9, Bm9, Gmaj9, Asus2 (MIDI note numbers)
    var CHORDS = [[50, 57, 61, 64, 66], [47, 54, 57, 61, 66], [43, 50, 54, 57, 62], [45, 52, 57, 59, 64]];
    var BELLS = [74, 76, 78, 81, 83, 86, 88];   // D major pentatonic, upper octave
    var chordIx = 0;
    function hz(m) { return 440 * Math.pow(2, (m - 69) / 12); }

    function impulse(seconds, decay) {
      var rate = ctx.sampleRate, len = Math.floor(rate * seconds), buf = ctx.createBuffer(2, len, rate);
      for (var c = 0; c < 2; c++) {
        var d = buf.getChannelData(c);
        for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
      }
      return buf;
    }

    function build() {
      ctx = new AC();
      master = ctx.createGain(); master.gain.value = 0;
      var comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -18; comp.ratio.value = 3;
      master.connect(comp); comp.connect(ctx.destination);
      var verb = ctx.createConvolver(); verb.buffer = impulse(4.5, 2.6);
      wet = ctx.createGain(); wet.gain.value = 0.55;
      dry = ctx.createGain(); dry.gain.value = 0.6;
      verb.connect(wet); wet.connect(master); dry.connect(master);
      padBus = ctx.createGain(); padBus.gain.value = 0.16;
      padBus.connect(dry); padBus.connect(verb);
      bellBus = ctx.createGain(); bellBus.gain.value = 0.12;
      bellBus.connect(dry); bellBus.connect(verb);

      // air: noise through a band-pass, swelling with a slow LFO
      var nbuf = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate), nd = nbuf.getChannelData(0), last = 0;
      for (var i = 0; i < nd.length; i++) { last = 0.97 * last + 0.03 * (Math.random() * 2 - 1); nd[i] = last * 3; }
      var noise = ctx.createBufferSource(); noise.buffer = nbuf; noise.loop = true;
      var bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 700; bp.Q.value = 0.6;
      airGain = ctx.createGain(); airGain.gain.value = 0.05;
      var lfo = ctx.createOscillator(); lfo.frequency.value = 0.05;
      var lfoAmt = ctx.createGain(); lfoAmt.gain.value = 0.035;
      lfo.connect(lfoAmt); lfoAmt.connect(airGain.gain);
      noise.connect(bp); bp.connect(airGain); airGain.connect(dry); airGain.connect(verb);
      noise.start(); lfo.start();
    }

    function padChord(notes, t, len) {
      var out = [];
      notes.forEach(function (m, k) {
        var g = ctx.createGain(); g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(0.22 / notes.length * (k === 0 ? 1.6 : 1), t + 3.2);
        g.gain.setValueAtTime(0.22 / notes.length * (k === 0 ? 1.6 : 1), t + len - 1);
        g.gain.linearRampToValueAtTime(0, t + len + 3.2);
        var f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 0.4;
        f.frequency.setValueAtTime(500, t);
        f.frequency.linearRampToValueAtTime(1100 + 200 * Math.random(), t + len * 0.5);
        f.frequency.linearRampToValueAtTime(600, t + len + 3);
        [['triangle', -5], ['sine', 6]].forEach(function (v) {
          var o = ctx.createOscillator(); o.type = v[0]; o.frequency.value = hz(m); o.detune.value = v[1];
          o.connect(f); o.start(t); o.stop(t + len + 3.4); out.push(o);
        });
        f.connect(g); g.connect(padBus);
      });
      return out;
    }

    function nextChord() {
      if (!ctx) return;
      var t = ctx.currentTime + 0.05, len = 9.6;
      padVoices = padChord(CHORDS[chordIx], t, len);
      chordIx = (chordIx + 1) % CHORDS.length;
      chordTimer = setTimeout(nextChord, len * 1000);
    }

    function bell(m, level, pan) {
      if (!ctx) return;
      var t = ctx.currentTime + 0.02, f0 = hz(m);
      var p = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      var g = ctx.createGain(); g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(level, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 3.6);
      [[1, 1], [2.76, 0.28], [5.4, 0.08]].forEach(function (h) {
        var o = ctx.createOscillator(), og = ctx.createGain();
        o.type = 'sine'; o.frequency.value = f0 * h[0]; og.gain.value = h[1];
        o.connect(og); og.connect(g); o.start(t); o.stop(t + 3.7);
      });
      if (p) { p.pan.value = Math.max(-0.8, Math.min(0.8, pan)); g.connect(p); p.connect(bellBus); }
      else g.connect(bellBus);
    }

    function nextBell() {
      if (!ctx) return;
      bell(BELLS[Math.floor(Math.random() * BELLS.length)], 0.5 + Math.random() * 0.3, panX * 0.6 + (Math.random() - 0.5) * 0.6);
      bellTimer = setTimeout(nextBell, 3200 + Math.random() * 4800);
    }

    function start() {
      try {
        if (!ctx) build();
        if (ctx.state === 'suspended') ctx.resume();
        var t = ctx.currentTime;
        master.gain.cancelScheduledValues(t);
        master.gain.setValueAtTime(master.gain.value, t);
        master.gain.linearRampToValueAtTime(0.9, t + 2.5);
        clearTimeout(chordTimer); clearTimeout(bellTimer);
        nextChord();
        bellTimer = setTimeout(nextBell, 2600);
        api.on = true; paint();
      } catch (e) { api.on = false; wanted = false; paint(); }
    }

    function stop() {
      api.on = false; paint();
      clearTimeout(chordTimer); clearTimeout(bellTimer);
      if (!ctx) return;
      var t = ctx.currentTime;
      master.gain.cancelScheduledValues(t);
      master.gain.setValueAtTime(master.gain.value, t);
      master.gain.linearRampToValueAtTime(0, t + 1.2);
      setTimeout(function () { if (!api.on && ctx) ctx.suspend(); }, 1400);
    }

    function paint() {
      btn.setAttribute('aria-pressed', wanted ? 'true' : 'false'); btn.setAttribute('aria-label', wanted ? 'Sound on' : 'Sound off');
      var s = btn.querySelector('.state'); if (s) s.textContent = wanted ? 'on' : 'off';
    }

    api.toggle = function () {
      if (wanted) { wanted = false; stop(); } else { wanted = true; start(); }
    };

    // First gesture anywhere but the switch starts the sound the switch already shows.
    // Safari may refuse a context made on pointerdown; it then resumes on the next gesture.
    var gestures = ['pointerdown', 'keydown', 'touchend', 'click'];
    function firstGesture(e) {
      if (btn.contains(e.target)) return;
      if (wanted && !api.on) start();
      else if (ctx && wanted && ctx.state === 'suspended' && !document.hidden) ctx.resume();
      if (!wanted || (ctx && ctx.state === 'running')) {
        gestures.forEach(function (n) { document.removeEventListener(n, firstGesture, true); });
      }
    }
    gestures.forEach(function (n) { document.addEventListener(n, firstGesture, true); });
    api.chime = function () {
      if (!api.on || !ctx) return;
      var now = Date.now(); if (now - lastChime < 400) return; lastChime = now;
      bell(BELLS[2 + Math.floor(Math.random() * 3)], 0.7, panX * 0.5);
    };
    btn.addEventListener('click', api.toggle);
    window.addEventListener('pointermove', function (e) {
      panX = ((e.clientX / (window.innerWidth || 1)) * 2 - 1);
    }, { passive: true });
    document.addEventListener('visibilitychange', function () {
      if (!ctx) return;
      if (document.hidden) { clearTimeout(chordTimer); clearTimeout(bellTimer); ctx.suspend(); }
      else if (api.on) { ctx.resume(); clearTimeout(chordTimer); clearTimeout(bellTimer); nextChord(); bellTimer = setTimeout(nextBell, 2600); }
    });
    paint();
  } catch (e) { /* never break the page */ }
})();
