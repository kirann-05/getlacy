/* Lacy: everything after the day. The demo, The live pill, the timer, Pill Studio, the frame counter. */
{
const $ = (i) => document.getElementById(i), $$ = (s) => [...document.querySelectorAll(s)];
const still = matchMedia('(prefers-reduced-motion: reduce)').matches, fine = matchMedia('(hover:hover) and (pointer:fine)').matches;
const root = document.documentElement, demo = $('demo'), rows = $$('#list li');

/* ---- the demo ---- */
let cur = 0;
const api = LacyNotch(demo, { tabs: false, onChange: (i) => {
  cur = i; rows.forEach((x, k) => { x.classList.toggle('on', k === i); x.firstChild.setAttribute('aria-pressed', k === i); });
  if (window.LacySound && i >= 0) LacySound.chime();
} });
rows.forEach((x, k) => {
  const b = x.firstChild; let t = 0; b.addEventListener('click', () => { if (cur !== k) api.show(k); });
  if (fine) { b.addEventListener('pointerenter', () => { t = setTimeout(() => { if (cur !== k) api.show(k); }, 110); }); b.addEventListener('pointerleave', () => clearTimeout(t)); }
});

/* ---- New in Lacy 2.1: the app's own pictures. The pill takes each one's size, and a feature with several plays through them ---- */
{
  const scr = $('newscreen'), app = scr.querySelector('.app'), names = $$('#news li'), pics = [...app.children]; let row = 0, step = 0, t = 0, seen = false;
  const fit = () => { const w = scr.clientWidth, k = w / (520 + 300 * Math.min(1, Math.max(0, (w - 350) / 630))); scr.style.setProperty('--nd-k', k.toFixed(4)); app.style.setProperty('--k', k.toFixed(4)); };   // the demo's own scale
  const paint = () => {
    const own = pics.filter((p) => +p.dataset.row === row), pic = own[step % own.length], v = pic.dataset.p.split(' ');
    pics.forEach((p) => p.classList.toggle('on', p === pic)); ['--x', '--w', '--h', '--r'].forEach((n, i) => app.style.setProperty(n, v[i]));
    clearTimeout(t); if (seen && !still) t = setTimeout(() => { step++; paint(); }, 3200);
  };
  const pick = (k) => { if (k === row) return; row = k; step = 0; names.forEach((x, i) => { x.classList.toggle('on', i === k); x.firstChild.setAttribute('aria-pressed', i === k); }); paint(); if (window.LacySound) LacySound.chime(); };
  names.forEach((x, k) => {
    const b = x.firstChild; let h = 0; b.addEventListener('click', () => pick(k));
    if (fine) { b.addEventListener('pointerenter', () => { h = setTimeout(() => pick(k), 110); }); b.addEventListener('pointerleave', () => clearTimeout(h)); }
  });
  new ResizeObserver(fit).observe(scr); fit();
  new IntersectionObserver((e) => { seen = e[e.length - 1].isIntersecting; seen ? paint() : clearTimeout(t); }).observe(scr);
}

/* ---- the live pill at the top: it names the part you are in, and answers a download ---- */
const pill = document.querySelector('.pill'), at = pill.querySelector('.at b'), ring = pill.querySelector('.ring'), small = matchMedia('(max-width:640px)');
const SIZE = { rest: [186, 34, 118, 30], at: [236, 40, 134, 32], get: [272, 76, 226, 70], tm: [286, 34, 190, 30] };
let rest = 0, busy = false, idle = 'rest';   // idle: what the pill goes back to; a running timer takes it over
function state(s, ms) {
  pill.dataset.s = s; const z = SIZE[s], k = small.matches ? 2 : 0; pill.style.setProperty('--pw', z[k] + 'px'); pill.style.setProperty('--ph', z[k + 1] + 'px');
  clearTimeout(rest); if (ms) rest = setTimeout(() => { busy = false; state(idle); }, ms);
}
state('rest');
// on a phone the header has no room and hides during the day, so the sound switch moves to the bottom left corner
const snd = document.querySelector('.sound-btn'), sndHome = snd.parentNode, seatSound = () => (small.matches ? document.body.append(snd) : sndHome.prepend(snd));
small.addEventListener('change', seatSound); seatSound();
const secs = $$('[data-name]'), links = $$('.links a[href^="#"]');
let here = null;
function where() {
  const y = innerHeight * .42; let s = null; for (const x of secs) { const r = x.getBoundingClientRect(); if (r.top <= y && r.bottom > y) s = x; }
  const max = root.scrollHeight - innerHeight; ring.style.strokeDashoffset = (1 - Math.min(1, scrollY / Math.max(1, max))).toFixed(3);
  if (s === here) return; here = s;
  links.forEach((a) => a.setAttribute('aria-current', !!s && a.hash === '#' + s.id));
  if (s && !busy && root.classList.contains('past')) { at.textContent = s.dataset.name; if (s.dataset.name === 'Lacy') state(idle); else state('at', 2200); }
}
let q = 0; addEventListener('scroll', () => { if (!q) q = requestAnimationFrame(() => { q = 0; where(); }); }, { passive: true });
pill.addEventListener('pointerenter', () => { if (!busy && here) { at.textContent = here.dataset.name; state('at', 2600); } });
pill.addEventListener('click', () => scrollTo({ top: 0, behavior: 'auto' }));
$$('[data-dl]').forEach((a) => a.addEventListener('click', () => { busy = true; root.classList.add('past'); state('get', 4200); }));

/* ---- one more round: a real timer. It counts in the page's pill, or in a small window you can throw to an edge ---- */
const box = $('round'), big = $('big'), fl = $('float'), sayT = box.querySelector('.say'), tb = pill.querySelector('.tm b'), fb = fl.querySelector('b');
const lefts = [pill.querySelector('.left'), fl.querySelector('.left')], fmt = (s) => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
const tm = { on: false, held: false, out: false, focus: false, brk: false, round: 1, len: 1500, left: 1500, end: 0, id: 0 };
const fill = (sec, f) => { big.textContent = fmt(sec); big.style.setProperty('--e', (f * 100).toFixed(2) + '%'); };
function paintT() {
  fill(tm.left, tm.left / tm.len); tb.textContent = fb.textContent = fmt(tm.left); lefts.forEach((x) => { x.style.strokeDashoffset = (1 - tm.left / tm.len).toFixed(4); });
}
function look() {
  box.dataset.on = tm.on ? 1 : 0; [pill, fl].forEach((x) => { x.classList.toggle('held', tm.held); x.classList.toggle('brk', tm.brk); });
  const p = box.querySelector('[data-t=pause]'); p.textContent = tm.held ? 'Carry on' : 'Pause'; fl.querySelector('[data-t=pause]').setAttribute('aria-label', tm.held ? 'Carry on' : 'Pause');
  box.querySelector('[data-t=pop]').textContent = tm.out ? 'Put it back' : 'Pop it out';
  sayT.textContent = !tm.on ? '' : tm.out ? 'Drag it to a side and it sticks.' : tm.focus ? (tm.brk ? 'Break' : 'Focus') + ', round ' + tm.round + ' of 4' : '';
  idle = tm.on && !tm.out ? 'tm' : 'rest'; if (pill.dataset.s === 'rest' || pill.dataset.s === 'tm') state(idle);
}
function tell(t) { at.textContent = t; busy = true; state('at', 4200); if (window.LacySound) LacySound.chime(); }
function tickT() {   // one wake-up a second, only while a timer runs
  clearTimeout(tm.id); if (!tm.on || tm.held) return;
  const ms = tm.end - Date.now(), l = Math.max(0, Math.ceil(ms / 1000)); if (l !== tm.left) { tm.left = l; paintT(); }
  if (l > 0) { tm.id = setTimeout(tickT, ms - (l - 1) * 1000 + 4); return; }
  if (!tm.focus) { tm.on = false; back(); look(); fill(tm.len, 1); tell('Timer finished'); return; }
  if (tm.brk) { tm.brk = false; tm.round = tm.round % 4 + 1; begin(25); tell('Back to it'); }
  else { tm.brk = true; begin(tm.round === 4 ? 15 : 5); tell(tm.round === 4 ? 'Long break' : 'Short break'); }
}
function begin(min) { tm.on = true; tm.held = false; tm.len = tm.left = min * 60; tm.end = Date.now() + tm.len * 1000; paintT(); look(); clearTimeout(tm.id); tm.id = setTimeout(tickT, 1000); }
/* the digits run to the length you point at */
let shownS = 1500, rollId = 0;
function roll(to) {
  cancelAnimationFrame(rollId); const from = shownS, t0 = performance.now(); if (still) { shownS = to; fill(to, 1); return; }
  const f = (t) => { const k = Math.min(1, (t - t0) / 420), e = 1 - Math.pow(1 - k, 4); shownS = Math.round((from + (to - from) * e) / 60) * 60; if (k === 1) shownS = to; fill(shownS, 1); if (k < 1) rollId = requestAnimationFrame(f); };
  rollId = requestAnimationFrame(f);
}
box.querySelectorAll('[data-min]').forEach((b) => {
  const m = +b.dataset.min; if (fine) b.addEventListener('pointerenter', () => { if (!tm.on) roll(m * 60); });
  b.addEventListener('focus', () => { if (!tm.on) roll(m * 60); });
  b.addEventListener('click', () => { cancelAnimationFrame(rollId); tm.focus = 'focus' in b.dataset; tm.brk = false; tm.round = 1; shownS = m * 60; busy = false; begin(m); state('tm'); if (window.LacySound) LacySound.chime(); });
});

/* the little window */
const FW = 216, FD = 112, FH = 48; let fx = 0, fy = 0, dockAt = '';
const place = () => { fl.style.transform = `translate3d(${fx.toFixed(1)}px,${fy.toFixed(1)}px,0)`; };
const wide = () => !dockAt || fl.classList.contains('wide') ? FW : FD, vw = () => root.clientWidth;
function glide(x, y, ms, ease) {
  const a = fl.getBoundingClientRect(); fx = x; fy = y; place(); if (still || !fl.animate) return;
  fl.animate([{ transform: `translate3d(${a.left}px,${a.top}px,0)` }, { transform: `translate3d(${x}px,${y}px,0)` }], { duration: ms, easing: ease || 'cubic-bezier(.2,.9,.3,1)' });
}
function dock(side) { dockAt = side; if (side) fl.dataset.dock = side; else delete fl.dataset.dock; fl.classList.remove('wide'); }
const seat = () => { fy = Math.max(8, Math.min(innerHeight - FH - 8, fy)); fx = dockAt === 'left' ? 0 : dockAt === 'right' ? vw() - wide() : Math.max(8, Math.min(vw() - FW - 8, fx)); };
function out() {
  tm.out = true; dock(''); fl.hidden = false; if (small.matches) dock('right');   // a phone has no room beside the notch
  const r = pill.getBoundingClientRect(), x = small.matches ? vw() - FD : vw() - FW - 14, y = small.matches ? innerHeight * .6 : 84; look();
  fx = x; fy = y; place(); if (still || !fl.animate) return;
  const x0 = r.left + r.width / 2 - FW / 2;   // it drops out of the notch, then swings to the corner
  fl.animate([{ transform: `translate3d(${x0}px,-14px,0) scale(.8,.5)`, opacity: 0 }, { transform: `translate3d(${x0}px,64px,0) scale(1.03)`, opacity: 1, offset: .42, easing: 'cubic-bezier(.5,0,.15,1)' }, { transform: `translate3d(${x}px,${y}px,0)` }], { duration: 950, easing: 'cubic-bezier(.2,.8,.3,1)' });
}
function back() {
  if (!tm.out) return; tm.out = false; const done = () => { fl.hidden = true; };
  if (still || !fl.animate) return done();
  const a = fl.getBoundingClientRect(), x = vw() / 2 - a.width / 2; fl.animate([{ transform: `translate3d(${a.left}px,${a.top}px,0)` }, { transform: `translate3d(${x}px,-10px,0) scale(.8,.5)`, opacity: .2 }], { duration: 380, easing: 'cubic-bezier(.5,0,.2,1)', fill: 'forwards' }).onfinish = (e) => { e.target.cancel(); done(); };
}
const ACT = {
  pause() { if (tm.held) { tm.held = false; tm.end = Date.now() + tm.left * 1000; tickT(); } else { tm.held = true; clearTimeout(tm.id); } look(); },
  pop() { tm.out ? back() : out(); look(); }, dock() { back(); look(); },
  stop() { tm.on = false; tm.held = tm.brk = false; clearTimeout(tm.id); back(); look(); shownS = tm.left; roll(1500); }
};
document.querySelectorAll('#round [data-t],#float [data-t]').forEach((b) => b.addEventListener('click', () => ACT[b.dataset.t]()));
{
  let d = null, tr = [];
  fl.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) return; const a = fl.getBoundingClientRect(); fl.getAnimations().forEach((x) => { if (!x.transitionProperty) x.cancel(); }); fx = a.left; fy = a.top; d = { x: e.clientX - fx, y: e.clientY - fy, sx: e.clientX, sy: e.clientY, was: dockAt, moved: false }; tr = [[e.clientX, e.clientY, e.timeStamp]]; fl.setPointerCapture(e.pointerId); });
  fl.addEventListener('pointermove', (e) => {
    if (!d) return; if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 4) return;
    if (!d.moved) { d.moved = true; fl.classList.add('drag'); if (dockAt) { d.x = dockAt === 'right' ? FW * .4 : d.x; dock(''); } }
    fx = e.clientX - d.x; fy = e.clientY - d.y; place(); tr.push([e.clientX, e.clientY, e.timeStamp]); if (tr.length > 6) tr.shift();
  });
  const up = (e) => {
    if (!d) return; const c = d; d = null; fl.classList.remove('drag');
    if (!c.moved) { if (c.was && e.pointerType !== 'mouse') { fl.classList.toggle('wide'); seat(); place(); } return; }
    const a = tr[0], b = tr[tr.length - 1], dt = Math.max(16, b[2] - a[2]), late = e.timeStamp - b[2] > 90, vx = late ? 0 : (b[0] - a[0]) / dt, vy = late ? 0 : (b[1] - a[1]) / dt;
    fx += vx * 170; fy += vy * 170;   // a throw carries on
    const L = fx < 56, R = fx + FW > vw() - 56; dock(L ? 'left' : R ? 'right' : ''); seat(); glide(fx, fy, dockAt ? 280 : 420);
  };
  fl.addEventListener('pointerup', up); fl.addEventListener('pointercancel', up);
  if (fine) { fl.addEventListener('pointerenter', () => { if (dockAt && !d) { fl.classList.add('wide'); seat(); glide(fx, fy, 200); } }); fl.addEventListener('pointerleave', () => { if (dockAt && !d) { fl.classList.remove('wide'); seat(); glide(fx, fy, 200); } }); }
  fl.addEventListener('focusin', () => { if (dockAt && !fl.classList.contains('wide')) { fl.classList.add('wide'); seat(); place(); } });
  addEventListener('resize', () => { if (tm.out) { seat(); place(); } });
}
roll(1500); cancelAnimationFrame(rollId); fill(1500, 1);

/* ---- Pill Studio: the page's own notch opens here, and a sentence changes it ---- */
const nt = $('notch'), studio = $('studio'), sheet = document.querySelector('.paper'), mix = $('mix');
const W = { size: [['large', 'large'], ['small', 'small'], ['standard', 'standard']],
  mat: [['glass', 'Liquid Glass'], ['clear', 'clear glass'], ['black', 'black']],
  tint: [['song', 'tinted by the song'], ['rose', 'tinted Lacy Rose'], ['sky', 'tinted Rose Sky'], ['sunlit', 'tinted Sunlit'], ['moss', 'tinted Moss'], ['moon', 'tinted Moon'], ['none', 'with no tint']] };
const pickd = { size: 'large', mat: 'glass', tint: 'song' }, NAMES = { size: 'Size', mat: 'Material', tint: 'Tint' };
function dress() {
  nt.dataset.size = pickd.size; [nt, demo].forEach((x) => { x.dataset.mat = pickd.mat; x.dataset.tint = pickd.tint; });
  mix.querySelector('.tn').hidden = pickd.mat === 'black';   // black takes no tint
  mix.querySelectorAll('button').forEach((b) => { const k = b.dataset.w, w = W[k].find((x) => x[0] === pickd[k])[1]; b.firstChild.textContent = w; b.setAttribute('aria-label', `${NAMES[k]}: ${w}. Press for the next one`); });
}
try { const o = JSON.parse(localStorage.getItem('lacy-pill') || '{}'); for (const k in W) if (W[k].some((x) => x[0] === o[k])) pickd[k] = o[k]; } catch (e) {}
dress();
mix.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return; const k = b.dataset.w, i = W[k].findIndex((x) => x[0] === pickd[k]); pickd[k] = W[k][(i + 1) % W[k].length][0]; dress();
  try { localStorage.setItem('lacy-pill', JSON.stringify(pickd)); } catch (er) {}
  if (!still && b.firstChild.animate) b.firstChild.animate([{ transform: 'translateY(.32em)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 380, easing: 'cubic-bezier(.2,.9,.3,1)' });
});
let inS = false;
function atStudio() {
  const H = innerHeight, on = studio.getBoundingClientRect().top < H * .1 && sheet.getBoundingClientRect().top > H * .42;
  if (on === inS || !window.LacyTop) return; inS = on;
  if (on) { root.classList.add('studio'); LacyTop.show(0); } else { LacyTop.close({ rest: true }); setTimeout(() => { if (!inS) root.classList.remove('studio'); }, still ? 0 : 420); }
}
addEventListener('scroll', atStudio, { passive: true }); addEventListener('resize', atStudio); atStudio();

/* ---- how much the meadow draws, as it happens: it counts real frames, and rests when they do ---- */
const meter = document.querySelector('.meter'), g = meter.querySelector('canvas').getContext('2d'), num = meter.querySelector('b');
const N = 56, hist = new Array(N).fill(0); let seenM = false, mt = 0, lastF = 0, lastT = 0, zeros = 0, shown = -1, fpsv = 0;
function count() {
  const now = performance.now(), f = (window.LacyDay && LacyDay.frames) || 0, dt = now - lastT, v = Math.min(1.15, (f - lastF) / dt * 1000 / 60); lastF = f; lastT = now;
  fpsv = f && v > 0 ? fpsv + (v - fpsv) * .5 : 0; hist.push(v); hist.shift(); zeros = v ? 0 : zeros + 1;
  const n = v ? Math.round(fpsv * 6) * 10 : 0; if (n !== shown) { shown = n; num.textContent = n; }
  const c = g.canvas, r = Math.min(devicePixelRatio || 1, 2), w = 168, h = 30; if (c.width !== w * r) { c.width = w * r; c.height = h * r; } g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, w, h);
  const y = (k) => h - 5 - (h - 11) * Math.min(1, hist[k]), x = (k) => 2 + k * (w - 9) / (N - 1);
  g.beginPath(); g.moveTo(x(0), y(0)); for (let k = 1; k < N; k++) g.lineTo(x(k), y(k)); g.strokeStyle = 'rgba(255,251,248,.85)'; g.lineWidth = 1.75; g.lineJoin = 'round'; g.stroke();
  g.beginPath(); g.arc(x(N - 1), y(N - 1), 3.6, 0, 7); g.fillStyle = '#EE4F96'; g.fill();
  if (seenM && zeros < N) mt = setTimeout(count, 100); else mt = 0;   // flat all the way across: this stops too
}
const goM = () => { if (!mt && seenM && root.classList.contains('live')) { lastT = performance.now() - 100; lastF = LacyDay.frames || 0; zeros = 0; mt = setTimeout(count, 100); } };
if (!still) { new IntersectionObserver((e) => { seenM = e[e.length - 1].isIntersecting; goM(); }).observe(meter); addEventListener('scroll', goM, { passive: true }); addEventListener('pointermove', goM, { passive: true }); }

if (window.LacyMotion) LacyMotion.init();
where();
}
