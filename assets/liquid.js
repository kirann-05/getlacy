/* Lacy liquid surfaces.
   The same cursor ripple as the hero (meadow3d.js, "liquid trail (cursor)") for any element marked
   [data-liquid data-liquid-day="…" data-liquid-night="…"]: a canvas behind the element's content
   draws its picture (cover, like the CSS), and a small velocity field stirred by the pointer bends it,
   with a colour fringe and a faint sheen. Raw WebGL1, no libraries. Defines only window.LacyLiquid.

   Optional attributes
     data-liquid-day-narrow / data-liquid-night-narrow   pictures for narrow windows (data-liquid-narrow, default "(max-width: 860px)")
     data-liquid-position   background-position as two percentages, e.g. "50% 100%" (default 50% 50%, the band 50% 100%)
     data-liquid-drift      parallax in px across the element's pass through the viewport (the band: 48, like motion.css)
     data-liquid-overscan   extra px above and below the element for the drift (the band: 64, like motion.css's inset)
     data-liquid-layer="before"   the CSS picture lives on ::before (the band does when motion.css runs)

   The CSS picture stays until the canvas has drawn its first frame; then the element gets .has-liquid and
   liquid.css hides the CSS picture. If WebGL fails or the context is lost, .has-liquid goes and the CSS shows again.
   Only on devices with a fine hovering pointer and with motion welcome; elsewhere the CSS picture is left as it is. */
(function () {
  'use strict';
  if (window.LacyLiquid) return;

  /* ---------- the hero's constants ---------- */
  var RADIUS = 0.075, FORCE = 38, DECAY = 0.955, LIFE = 2600;
  var BEND = 0.055, FRINGE = 0.012, SHEEN = 0.04, VMAX = 1.6;
  var DPR_CAP = 1.5;

  var instances = [];            // live surfaces
  var byEl = typeof WeakMap === 'function' ? new WeakMap() : null;
  var imageCache = {};           // url -> { img, ok, failed, waiters }
  var liquidSeen = null;         // IntersectionObserver
  var sizeWatch = null;          // ResizeObserver
  var domWatch = null;           // MutationObserver
  var shared = false;

  function mm(q) { try { return window.matchMedia ? window.matchMedia(q) : null; } catch (e) { return null; } }
  var mqReduce = mm('(prefers-reduced-motion: reduce)');
  var mqFine = mm('(hover: hover) and (pointer: fine)');
  var mqDark = mm('(prefers-color-scheme: dark)');

  function allowed() {
    if (!mqFine || !mqFine.matches) return false;
    if (mqReduce && mqReduce.matches) return false;
    return !!window.WebGLRenderingContext;
  }
  function onMq(q, fn) {
    if (!q) return;
    try { if (q.addEventListener) q.addEventListener('change', fn); else if (q.addListener) q.addListener(fn); } catch (e) { /* ignore */ }
  }
  function cssSupports(p, v) { try { return !!(window.CSS && CSS.supports && CSS.supports(p, v)); } catch (e) { return false; } }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function now() { return (window.performance && performance.now) ? performance.now() : Date.now(); }
  function isNight() {
    try { return getComputedStyle(document.documentElement).getPropertyValue('--night').trim() === '1'; } catch (e) { return false; }
  }

  /* ---------- images, shared between surfaces ---------- */
  function loadImage(url, cb) {
    var rec = imageCache[url];
    if (!rec) {
      rec = imageCache[url] = { img: new Image(), ok: false, failed: false, waiters: [] };
      rec.img.decoding = 'async';
      rec.img.onload = function () {
        rec.ok = true;
        var w = rec.waiters; rec.waiters = [];
        for (var i = 0; i < w.length; i++) { try { w[i](rec); } catch (e) { /* keep going */ } }
      };
      rec.img.onerror = function () { rec.failed = true; rec.waiters = []; };
      rec.img.src = url;
    }
    if (rec.ok) { if (cb) cb(rec); }
    else if (!rec.failed && cb) rec.waiters.push(cb);
    return rec;
  }
  function firstUrl(bg) {
    var m = /url\((['"]?)(.*?)\1\)/.exec(bg || '');
    return m ? m[2] : '';
  }

  /* ---------- shaders ---------- */
  var VERT = 'attribute vec2 aPos; varying vec2 vUv; void main(){ vUv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }';
  var PREC = '#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\n';

  // the hero's field, with an optional 8-bit encoding (velocity stored around 0.5) and a floor that
  // takes the last step to zero when 8 bits can't hold the decay
  var SIM = PREC + [
    'uniform sampler2D tPrev; uniform vec2 uPtr; uniform vec2 uLast; uniform float uAspect;',
    'uniform float uRadius; uniform float uForce; uniform float uDecay; uniform vec2 uTexel;',
    'uniform float uEnc; uniform float uFloor;',
    'varying vec2 vUv;',
    'vec2 rd(vec2 p){ vec2 t = texture2D(tPrev, p).xy; return uEnc > 0.5 ? (t - 0.5) * 3.2 : t; }',
    'float segDist(vec2 p, vec2 a, vec2 b){ vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0); return length(pa - ba * h); }',
    'void main(){',
    '  vec2 v = rd(vUv);',
    '  vec2 adv = rd(vUv - v * uTexel * 3.0);',                          // carried along by itself
    '  vec2 n = (rd(vUv + vec2(uTexel.x, 0.0)) + rd(vUv - vec2(uTexel.x, 0.0))',
    '         + rd(vUv + vec2(0.0, uTexel.y)) + rd(vUv - vec2(0.0, uTexel.y))) * 0.25;',
    '  vec2 vel = mix(adv, n, 0.22) * uDecay;',                           // spreads a little, then fades
    '  vel = sign(vel) * max(abs(vel) - uFloor, 0.0);',
    '  vec2 s = vec2(uAspect, 1.0);',
    '  float d = segDist(vUv * s, uLast * s, uPtr * s);',
    '  float f = exp(-(d * d) / (uRadius * uRadius));',
    '  vel += (uPtr - uLast) * s * f * uForce;',
    '  float m = length(vel); if (m > ' + VMAX.toFixed(2) + ') vel *= ' + VMAX.toFixed(2) + ' / m;',
    '  gl_FragColor = uEnc > 0.5 ? vec4(vel / 3.2 + 0.5, 0.5, 1.0) : vec4(vel, 0.0, 1.0);',
    '}'
  ].join('\n');

  // the picture, cover-fitted through uMap, bent by the field like the hero's final pass
  var DRAW = PREC + [
    'uniform sampler2D tImg; uniform sampler2D tLiq; uniform vec4 uMap; uniform float uLiquid; uniform float uEnc;',
    'varying vec2 vUv;',
    'vec3 img(vec2 s){ return texture2D(tImg, vec2(s.x * uMap.x + uMap.y, (1.0 - s.y) * uMap.z + uMap.w)).rgb; }',
    'void main(){',
    '  vec2 lv = vec2(0.0);',
    '  if (uLiquid > 0.5) { vec2 t = texture2D(tLiq, vUv).xy; lv = uEnc > 0.5 ? (t - 0.5) * 3.2 : t; }',
    '  float lm = length(lv);',
    '  vec2 uv = vUv - lv * ' + BEND.toFixed(3) + ';',
    '  vec2 loff = lv * ' + FRINGE.toFixed(3) + ';',
    '  vec3 col = vec3(img(uv + loff).r, img(uv).g, img(uv - loff).b);',
    '  col += vec3(1.0, 0.96, 0.98) * smoothstep(0.15, 1.2, lm) * ' + SHEEN.toFixed(3) + ';',   // a faint sheen on the ripple
    '  gl_FragColor = vec4(col, 1.0);',
    '}'
  ].join('\n');

  function compile(gl, type, src) {
    var s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('liquid shader: ' + gl.getShaderInfoLog(s));
    return s;
  }
  function program(gl, fs, names) {
    var p = gl.createProgram();
    gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, VERT));
    gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, fs));
    gl.bindAttribLocation(p, 0, 'aPos');
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('liquid link: ' + gl.getProgramInfoLog(p));
    var u = {};
    for (var i = 0; i < names.length; i++) u[names[i]] = gl.getUniformLocation(p, names[i]);
    return { p: p, u: u };
  }

  /* ---------- one surface ---------- */
  function Surface(el) {
    this.el = el;
    this.canvas = null;
    this.gl = null;
    this.visible = false;
    this.raf = 0;
    this.drawn = false;
    this.dead = false;
    this.until = 0;
    this.have = false;
    this.cur = [-9, -9];
    this.last = [-9, -9];
    this.url = '';
    this.texUrl = '';
    this.texW = 0;
    this.cw = 0; this.ch = 0;
    this.bound = [];
    this.frame = this.frame.bind(this);
  }

  Surface.prototype.opt = function (name, fallback) {
    var v = this.el.getAttribute(name);
    if (v === null || v === '') return fallback;
    var n = parseFloat(v);
    return isFinite(n) ? n : fallback;
  };

  Surface.prototype.isBand = function () { return this.el.classList.contains('dl'); };

  // which picture the theme wants now
  Surface.prototype.pick = function () {
    var el = this.el, night = isNight();
    var narrowQ = el.getAttribute('data-liquid-narrow') || '(max-width: 860px)';
    var narrowMq = mm(narrowQ), narrow = !!(narrowMq && narrowMq.matches);
    var u = '';
    if (narrow) u = el.getAttribute(night ? 'data-liquid-night-narrow' : 'data-liquid-day-narrow') || '';
    if (!u && narrow && this.isBand()) u = this.cssPicture();   // the band's CSS swaps to a tall picture there
    if (!u) u = el.getAttribute(night ? 'data-liquid-night' : 'data-liquid-day') || el.getAttribute('data-liquid-day') || '';
    if (!u) u = this.cssPicture();
    return u;
  };

  // the picture the CSS would show (read with .has-liquid off for a moment; no paint happens in between)
  Surface.prototype.cssPicture = function () {
    var el = this.el, had = el.classList.contains('has-liquid'), u = '';
    try {
      if (had) el.classList.remove('has-liquid');
      u = firstUrl(getComputedStyle(el, '::before').backgroundImage) || firstUrl(getComputedStyle(el).backgroundImage);
    } catch (e) { u = ''; }
    if (had) el.classList.add('has-liquid');
    return u;
  };

  // background-position as fractions
  Surface.prototype.position = function () {
    var a = (this.el.getAttribute('data-liquid-position') || '').trim().split(/\s+/);
    var px = 0.5, py = this.isBand() ? 1 : 0.5;
    function f(s, d) {
      if (!s) return d;
      if (s === 'left' || s === 'top') return 0;
      if (s === 'right' || s === 'bottom') return 1;
      if (s === 'center') return 0.5;
      var n = parseFloat(s); return isFinite(n) ? clamp(n / 100, 0, 1) : d;
    }
    if (a[0]) { px = f(a[0], px); py = f(a[1] || 'center', py); }
    return [px, py];
  };

  // parallax: offset in CSS px and the overscan it needs, matching motion.css / motion.js for the band
  Surface.prototype.drift = function () {
    var band = this.isBand();
    var root = document.documentElement;
    var layer = band ? root.classList.contains('lm') : true;          // the band drifts only while motion.css runs
    var amp = this.opt('data-liquid-drift', band ? 48 : 0);
    var over = this.opt('data-liquid-overscan', band ? 64 : (amp ? amp + 16 : 0));
    if (!layer) return { off: 0, over: 0 };
    if (!amp) return { off: 0, over: over };
    var r = this.el.getBoundingClientRect(), vh = window.innerHeight || 1, off;
    if (band && !cssSupports('animation-timeline', 'view()')) {
      // motion.js's fallback: --lm-dl
      var mid = r.top + r.height / 2 - vh / 2;
      off = clamp(-mid * 0.08, -56, 56);
    } else {
      // view() timeline over the "cover" range: -amp when the top enters, +amp when the bottom leaves
      // (for the band the timeline's subject is the ::before layer, which reaches `over` px past each edge)
      var top = band ? r.top - over : r.top, hh = band ? r.height + 2 * over : r.height;
      var p = clamp((vh - top) / (vh + hh), 0, 1);
      off = -amp + 2 * amp * p;
    }
    return { off: off, over: over };
  };

  Surface.prototype.start = function () {
    var el = this.el, self = this;
    var c = document.createElement('canvas');
    c.className = 'lacy-liquid';
    c.setAttribute('aria-hidden', 'true');
    this.canvas = c;
    el.insertBefore(c, el.firstChild);

    function on(t, type, fn, o) { t.addEventListener(type, fn, o); self.bound.push([t, type, fn, o]); }
    on(c, 'webglcontextlost', function (e) {
      try { e.preventDefault(); } catch (x) { /* ignore */ }
      self.gl = null; self.drawn = false; self.texUrl = '';
      el.classList.remove('has-liquid');
      if (self.raf) { cancelAnimationFrame(self.raf); self.raf = 0; }
    }, false);
    on(c, 'webglcontextrestored', function () {
      try { self.setup(); self.request(); } catch (e) { self.fail(); }
    }, false);
    on(el, 'pointermove', function (e) {
      if (e.pointerType === 'touch') return;
      var r = el.getBoundingClientRect();
      if (!r.width || !r.height) return;
      self.cur[0] = clamp((e.clientX - r.left) / r.width, 0, 1);
      self.cur[1] = clamp(1 - (e.clientY - r.top) / r.height, 0, 1);
      if (!self.have) { self.last[0] = self.cur[0]; self.last[1] = self.cur[1]; self.have = true; }
      self.until = now() + LIFE;
      self.request();
    }, { passive: true });
    on(el, 'pointerleave', function () { self.have = false; }, { passive: true });

    this.setup();
    this.refresh();
  };

  Surface.prototype.setup = function () {
    var c = this.canvas;
    var gl = c.getContext('webgl', { alpha: false, antialias: false, depth: false, stencil: false, premultipliedAlpha: false, preserveDrawingBuffer: false, powerPreference: 'low-power' }) ||
             c.getContext('experimental-webgl', { alpha: false, antialias: false, depth: false, stencil: false });
    if (!gl) throw new Error('no webgl');
    this.gl = gl;
    this.drawn = false;
    this.texUrl = '';
    this.fields = null;
    this.cw = 0; this.ch = 0;   // the first frame sizes the field

    var buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);

    this.drawProg = program(gl, DRAW, ['tImg', 'tLiq', 'uMap', 'uLiquid', 'uEnc']);
    this.imgTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.imgTex);
    this.texParams(gl.LINEAR);

    // the velocity field: half float if it can be rendered to and filtered, else 8 bits around 0.5
    this.sim = null;
    this.enc = 1;
    try { this.sim = program(gl, SIM, ['tPrev', 'uPtr', 'uLast', 'uAspect', 'uRadius', 'uForce', 'uDecay', 'uTexel', 'uEnc', 'uFloor']); } catch (e) { this.sim = null; }
    if (this.sim) {
      var hf = gl.getExtension('OES_texture_half_float');
      var hfl = gl.getExtension('OES_texture_half_float_linear');
      gl.getExtension('EXT_color_buffer_half_float');
      this.fields = null;
      if (hf && hfl) {
        this.fieldType = hf.HALF_FLOAT_OES; this.enc = 0;
        if (!this.makeFields(32, 32)) this.fields = null;
      }
      if (!this.fields) {
        this.fieldType = gl.UNSIGNED_BYTE; this.enc = 1;
        if (!this.makeFields(32, 32)) { this.fields = null; this.sim = null; }
      }
    }
  };

  Surface.prototype.texParams = function (filter) {
    var gl = this.gl;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  };

  // two ping-pong targets; false if this type can't be rendered to
  Surface.prototype.makeFields = function (w, h) {
    var gl = this.gl, f = [];
    for (var i = 0; i < 2; i++) {
      var t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      this.texParams(gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, this.fieldType, null);
      var fb = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      var ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
      if (!ok || gl.getError() !== gl.NO_ERROR) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.deleteFramebuffer(fb); gl.deleteTexture(t);
        for (var j = 0; j < f.length; j++) { gl.deleteFramebuffer(f[j].fb); gl.deleteTexture(f[j].t); }
        return false;
      }
      f.push({ t: t, fb: fb });
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (this.fields) for (var k = 0; k < this.fields.length; k++) { gl.deleteFramebuffer(this.fields[k].fb); gl.deleteTexture(this.fields[k].t); }
    this.fields = f; this.fw = w; this.fh = h;
    this.clearFields();
    return true;
  };

  Surface.prototype.clearFields = function () {
    var gl = this.gl;
    if (!this.fields) return;
    gl.clearColor(this.enc ? 0.5 : 0, this.enc ? 0.5 : 0, 0, 1);
    for (var i = 0; i < 2; i++) { gl.bindFramebuffer(gl.FRAMEBUFFER, this.fields[i].fb); gl.clear(gl.COLOR_BUFFER_BIT); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.clearColor(0, 0, 0, 1);
    this.src = 0;
    this.have = false;
  };

  // theme, size or attribute change: pick the picture again and draw
  Surface.prototype.refresh = function () {
    if (this.dead) return;
    var self = this, url = this.pick();
    this.url = url;
    if (!url) { this.el.classList.remove('has-liquid'); return; }
    var rec = loadImage(url, function () { if (!self.dead && self.url === url) self.request(); });
    if (rec.failed) { this.el.classList.remove('has-liquid'); return; }
    if (!rec.ok) this.el.classList.remove('has-liquid');   // the CSS shows the right picture until it has loaded
    // load the other theme's picture too, so a theme switch is instant
    var other = this.el.getAttribute(isNight() ? 'data-liquid-day' : 'data-liquid-night');
    if (other) loadImage(other, null);
    this.request();
  };

  Surface.prototype.request = function () {
    if (this.dead || this.raf || !this.visible || !this.gl) return;
    this.raf = requestAnimationFrame(this.frame);
  };

  // put the picture in the texture at about the size it is drawn, so a big picture isn't sampled with gaps
  Surface.prototype.upload = function (rec, need) {
    var gl = this.gl, img = rec.img, iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
    var maxT = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 4096;
    var w = Math.min(iw, Math.ceil(need), maxT), h = Math.max(1, Math.round(ih * w / iw));
    if (h > maxT) { h = maxT; w = Math.max(1, Math.round(iw * h / ih)); }
    var source = img;
    if (w < iw) {
      var c2 = document.createElement('canvas');
      c2.width = w; c2.height = h;
      var x = c2.getContext('2d');
      if (x) {
        x.imageSmoothingEnabled = true;
        try { x.imageSmoothingQuality = 'high'; } catch (e) { /* ignore */ }
        x.drawImage(img, 0, 0, w, h);
        source = c2;
      } else { w = iw; h = ih; }
    }
    gl.bindTexture(gl.TEXTURE_2D, this.imgTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, source);
    this.texUrl = this.url; this.texW = w; this.texIW = iw;
  };

  Surface.prototype.frame = function () {
    this.raf = 0;
    if (this.dead || !this.visible) return;
    var gl = this.gl;
    if (!gl || gl.isContextLost()) return;
    var rec = this.url ? imageCache[this.url] : null;
    if (!rec || !rec.ok) return;   // drawn when it loads
    var t = now(), again = false;
    try {
      var el = this.el;
      var w = el.clientWidth, h = el.clientHeight;
      if (!w || !h) return;
      var dpr = Math.min(window.devicePixelRatio || 1, DPR_CAP);
      var bw = Math.max(1, Math.round(w * dpr)), bh = Math.max(1, Math.round(h * dpr));
      var c = this.canvas;
      if (c.width !== bw || c.height !== bh) { c.width = bw; c.height = bh; }
      if (this.cw !== w || this.ch !== h) {
        this.cw = w; this.ch = h;
        if (this.sim) {
          var lw = Math.max(32, Math.round(w / 4)), lh = Math.max(32, Math.round(h / 4));
          if (lw !== this.fw || lh !== this.fh) {
            if (!this.makeFields(lw, lh)) { this.sim = null; this.fields = null; }
          }
        }
      }

      // cover-fit, like background-size:cover on a box that may be taller than the element and drifts
      var d = this.drift(), pos = this.position();
      var img = rec.img, iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
      var boxH = h + 2 * d.over;
      var s = Math.max(w / iw, boxH / ih), dw = iw * s, dh = ih * s;
      var left = (w - dw) * pos[0], top = -d.over + d.off + (boxH - dh) * pos[1];

      var need = dw * dpr;
      if (this.texUrl !== this.url || (need > this.texW * 1.15 && this.texW < this.texIW) || need < this.texW * 0.5) this.upload(rec, need);

      // liquid
      var live = !!(this.sim && this.fields && t < this.until);
      if (live) {
        var sim = this.sim, f = this.fields, src = f[this.src], dst = f[1 - this.src];
        var moved = this.have ? Math.hypot(this.cur[0] - this.last[0], this.cur[1] - this.last[1]) : 0;
        gl.useProgram(sim.p);
        gl.bindFramebuffer(gl.FRAMEBUFFER, dst.fb);
        gl.viewport(0, 0, this.fw, this.fh);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, src.t);
        gl.uniform1i(sim.u.tPrev, 0);
        gl.uniform2f(sim.u.uPtr, this.have ? this.cur[0] : this.last[0], this.have ? this.cur[1] : this.last[1]);
        gl.uniform2f(sim.u.uLast, this.last[0], this.last[1]);
        gl.uniform1f(sim.u.uAspect, w / h);
        gl.uniform1f(sim.u.uRadius, RADIUS);
        gl.uniform1f(sim.u.uForce, this.have && moved > 0 ? FORCE : 0);
        gl.uniform1f(sim.u.uDecay, DECAY);
        gl.uniform2f(sim.u.uTexel, 1 / this.fw, 1 / this.fh);
        gl.uniform1f(sim.u.uEnc, this.enc);
        gl.uniform1f(sim.u.uFloor, this.enc ? 3.2 / 255 : 0);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        this.src = 1 - this.src;
        if (this.have) { this.last[0] = this.cur[0]; this.last[1] = this.cur[1]; }
        again = true;
      } else if (this.fields && this.until && t >= this.until) {
        this.until = 0;
        this.clearFields();
      }

      // picture
      var dp = this.drawProg;
      gl.useProgram(dp.p);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, bw, bh);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.imgTex);
      gl.uniform1i(dp.u.tImg, 0);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, live ? this.fields[this.src].t : null);
      gl.uniform1i(dp.u.tLiq, 1);
      gl.activeTexture(gl.TEXTURE0);
      gl.uniform1f(dp.u.uLiquid, live ? 1 : 0);
      gl.uniform1f(dp.u.uEnc, this.enc);
      // canvas uv -> picture uv: x = (vUv.x*w - left)/dw ; y from the top = ((1-vUv.y)*h - top)/dh
      gl.uniform4f(dp.u.uMap, w / dw, -left / dw, h / dh, -top / dh);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      if (!this.drawn) {
        if (gl.getError() !== gl.NO_ERROR || gl.isContextLost()) { this.fail(); return; }
        this.drawn = true;
      }
      // only now does liquid.css hide the CSS picture (again, after a theme switch waited for a picture)
      if (!el.classList.contains('has-liquid')) el.classList.add('has-liquid');
    } catch (e) {
      this.fail();
      return;
    }
    if (again) this.request();
  };

  // give the picture back to the CSS for good
  Surface.prototype.fail = function () {
    var el = this.el;
    this.destroy();
    if (byEl) byEl.set(el, 'failed'); else el.__lacyLiquid = 'failed';
  };

  Surface.prototype.destroy = function () {
    if (this.dead) return;
    this.dead = true;
    if (this.raf) { try { cancelAnimationFrame(this.raf); } catch (e) { /* ignore */ } this.raf = 0; }
    try { this.el.classList.remove('has-liquid'); } catch (e) { /* ignore */ }
    for (var i = 0; i < this.bound.length; i++) {
      var b = this.bound[i];
      try { b[0].removeEventListener(b[1], b[2], b[3]); } catch (e) { /* ignore */ }
    }
    this.bound = [];
    try { if (liquidSeen) liquidSeen.unobserve(this.el); } catch (e) { /* ignore */ }
    try { if (sizeWatch) sizeWatch.unobserve(this.el); } catch (e) { /* ignore */ }
    try {
      if (this.gl) {
        var lose = this.gl.getExtension('WEBGL_lose_context');
        if (lose) lose.loseContext();
      }
    } catch (e) { /* ignore */ }
    this.gl = null;
    try { if (this.canvas && this.canvas.parentNode) this.canvas.parentNode.removeChild(this.canvas); } catch (e) { /* ignore */ }
    this.canvas = null;
    var k = instances.indexOf(this);
    if (k >= 0) instances.splice(k, 1);
    if (byEl) byEl.delete(this.el); else this.el.__lacyLiquid = null;
  };

  /* ---------- page-wide wiring ---------- */
  function find(el) { return byEl ? byEl.get(el) : el.__lacyLiquid; }

  function each(fn) {
    var list = instances.slice();
    for (var i = 0; i < list.length; i++) { try { fn(list[i]); } catch (e) { /* keep going */ } }
  }

  function setupShared() {
    if (shared) return;
    shared = true;
    if ('IntersectionObserver' in window) {
      liquidSeen = new IntersectionObserver(function (entries) {
        for (var i = 0; i < entries.length; i++) {
          var s = find(entries[i].target);
          if (!s || s === 'failed') continue;
          s.visible = entries[i].isIntersecting;
          if (s.visible) s.request();
          else if (s.raf) { cancelAnimationFrame(s.raf); s.raf = 0; }
        }
      }, { rootMargin: '120px 0px' });
    }
    if ('ResizeObserver' in window) {
      sizeWatch = new ResizeObserver(function () { each(function (s) { s.refresh(); }); });
    }
    window.addEventListener('scroll', function () {
      each(function (s) { if (s.visible && (s.isBand() || s.el.hasAttribute('data-liquid-drift'))) s.request(); });
    }, { passive: true });
    window.addEventListener('resize', function () { each(function (s) { s.refresh(); }); }, { passive: true });
    window.addEventListener('lacy:theme', function () { each(function (s) { s.refresh(); }); });
    onMq(mqDark, function () { each(function (s) { s.refresh(); }); });
    onMq(mqReduce, rescan);
    onMq(mqFine, rescan);
  }

  function attach(el) {
    try {
      if (!el || el.nodeType !== 1 || !el.hasAttribute('data-liquid')) return null;
      var have = find(el);
      if (have) return have === 'failed' ? null : have;
      if (!allowed()) return null;
      setupShared();
      var s = new Surface(el);
      if (byEl) byEl.set(el, s); else el.__lacyLiquid = s;
      instances.push(s);
      try {
        s.visible = !liquidSeen;   // without an observer, always drawn
        s.start();
      } catch (e) {
        s.fail();
        return null;
      }
      if (liquidSeen) liquidSeen.observe(el);
      if (sizeWatch) sizeWatch.observe(el);
      return s;
    } catch (e) {
      return null;
    }
  }

  function detach(el) {
    try {
      var s = find(el);
      if (s && s !== 'failed') s.destroy();
      else if (s === 'failed') { if (byEl) byEl.delete(el); else el.__lacyLiquid = null; }
    } catch (e) { /* ignore */ }
  }

  function rescan() {
    try {
      if (!allowed()) { each(function (s) { s.destroy(); }); return; }
      each(function (s) { if (!document.documentElement.contains(s.el) || !s.el.hasAttribute('data-liquid')) s.destroy(); });
      var els = document.querySelectorAll('[data-liquid]');
      for (var i = 0; i < els.length; i++) attach(els[i]);
    } catch (e) { /* ignore */ }
  }

  function watchDom() {
    if (domWatch || !('MutationObserver' in window)) return;
    var queued = false;
    domWatch = new MutationObserver(function (records) {
      var attrs = [];
      for (var i = 0; i < records.length; i++) {
        var r = records[i];
        if (r.type === 'attributes') attrs.push(r.target);
        else if (r.addedNodes.length || r.removedNodes.length) {
          // our own canvas going in or out is no news
          var ours = true, n, j;
          for (j = 0; j < r.addedNodes.length; j++) { n = r.addedNodes[j]; if (!(n.classList && n.classList.contains('lacy-liquid'))) ours = false; }
          for (j = 0; j < r.removedNodes.length; j++) { n = r.removedNodes[j]; if (!(n.classList && n.classList.contains('lacy-liquid'))) ours = false; }
          if (!ours) queued = true;
        }
      }
      for (var k = 0; k < attrs.length; k++) {
        var s = find(attrs[k]);
        if (s && s !== 'failed') { if (attrs[k].hasAttribute('data-liquid')) s.refresh(); else s.destroy(); }
        else if (attrs[k].hasAttribute('data-liquid')) queued = true;
      }
      if (queued) { queued = false; rescan(); }
    });
    domWatch.observe(document.documentElement, {
      childList: true, subtree: true, attributes: true,
      attributeFilter: ['data-liquid', 'data-liquid-day', 'data-liquid-night', 'data-liquid-day-narrow', 'data-liquid-night-narrow', 'data-liquid-position']
    });
  }

  function boot() {
    try {
      watchDom();
      if (allowed()) rescan();
      else { setupShared(); }   // listens for the media queries changing
    } catch (e) { /* the CSS picture stays */ }
  }

  window.LacyLiquid = {
    attach: attach,
    detach: detach,
    refresh: function () { each(function (s) { s.refresh(); }); },
    rescan: rescan
  };

  try {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  } catch (e) { /* ignore */ }
})();
