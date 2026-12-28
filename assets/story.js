/* Lacy: the scroll story. One number, p (0..1 down #day), moves everything:
   the hour in the meadow, the page the notch opens to, the words, the track, the flight and the moon that becomes the page.
   The notch never takes over scrolling: the wheel, the keyboard and the skip link work as on any page. */
{
const M = [ // p: where on the scroll · t: the hour in the meadow · min: the clock · page: the notch page (-1 closed)
 { p: .145, t: .17, min: 581,  page: 2,  time: '9:41 AM',  h: 'Your week, one glance up.', s: 'The next event and the days around it. No window to open.' },
 { p: .275, t: .34, min: 800,  page: 3,  time: '1:20 PM',  h: 'Park files in the notch.',  s: 'Drop them on it, carry on, then drag the whole stack out.' },
 { p: .405, t: .50, min: 905,  page: 4,  time: '3:05 PM',  h: 'Ask without switching.',    s: 'Type the question and send it to the AI app you already use.' },
 { p: .535, t: .67, min: 1092, page: 0,  time: '6:12 PM',  h: 'Pink hour has a song.',     s: 'The cover leads, and its colour tints the glass.' },
 { p: .675, t: .90, min: 1428, page: -1, time: '11:48 PM', h: 'Then it goes quiet.',       s: '0.0% CPU when nothing is happening. The moon is back where it started.' }];
const FLY = [.745, .925], IRIS = [.9, .97], STUDIO = .55;
const $ = (i) => document.getElementById(i), root = document.documentElement;
const day = $('day'), world = $('world'), iris = $('iris'), words = $('words'), rail = $('rail'), track = $('track'), files = $('files');
const quiet = $('quiet'), late = $('late'), studio = $('studio'), dl = $('download'), tile = $('tile'), take = $('take'), dawn = $('dawn');
const cl = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, ss = (a, b, x) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
if (still) root.classList.add('still');

/* words rise one by one */
const split = (el) => { let i = 0; el.querySelectorAll('h1,h2,p,.acts>*').forEach((n) => {
  if (n.matches('.btn')) { n.classList.add('x'); n.style.setProperty('--i', i + 2); i++; return; }
  if (n.matches('p.s')) { n.innerHTML = `<span class="x" style="--i:${i + 1}">${n.innerHTML}</span>`; i += 2; return; }
  n.innerHTML = n.textContent.split(' ').map((w) => `<span class="x" style="--i:${i++}">${w}</span>`).join(' '); }); };
M.forEach((m, i) => {
  const d = document.createElement('div'); d.className = 'w pre';
  d.innerHTML = `<p class="t">${m.time}</p><h2>${m.h}</h2><p class="s">${m.s}</p>`; words.append(d); m.el = d;
  const b = document.createElement('button'); b.type = 'button'; b.dataset.go = i; b.style.setProperty('--at', (m.p / M[4].p * 100).toFixed(2) + '%'); b.setAttribute('aria-label', `${m.time}: ${m.h}`); rail.append(b);
});
const first = words.querySelector('.first');
if (still) { /* the same day as a plain list, under a still first view */
  root.classList.add('past'); first.classList.add('on'); M.forEach((m) => m.el.remove());
  const c = document.createElement('div'); c.className = 'calm wrap'; c.innerHTML = M.map((m) => `<div><p class="t">${m.time}</p><h2>${m.h}</h2><p>${m.s}</p></div>`).join(''); day.append(c);
  document.querySelector('.first [data-go]').remove();
} else [first, ...M.map((m) => m.el)].forEach(split);

/* the page's own notch */
const api = LacyNotch($('notch'), { auto: false, tabs: false });
window.LacyTop = api;
window.LacyDay = { t: .02, cam: 0, intro: 0, song: false, vel: 0, low: -1, turn: 0, frames: 0, visible: true, moon: null, wake() {}, snap() {} };
const D = window.LacyDay;

/* the clock holds still at each stop */
const KM = [[0, 480]], KT = [[0, .02]];
M.forEach((m) => { KM.push([m.p - .028, m.min], [m.p + .03, m.min]); KT.push([m.p, m.t]); });
KM.push([.74, 1439], [1, 1439]); KT.push([FLY[0], .92], [1, .92]);
const along = (K, p) => { let i = 0; while (i < K.length - 2 && p > K[i + 1][0]) i++; const [a, x] = K[i], [b, y] = K[i + 1]; return x + (y - x) * cl((p - a) / (b - a)); };
const clock = (m) => { m = Math.round(m); const h = Math.floor(m / 60); return `${h % 12 || 12}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };
const now = rail.querySelector('.clk'), nowT = now.querySelector('b');

/* files fly up into the shelf */
const FILES = [['pdf', -34, 74, -26], ['pic', 30, 88, 22], ['pdf', -8, 96, 12], ['pdf', 44, 70, -14]];
function fly() {
  if (still || !files.animate) return; files.textContent = '';
  const W = innerWidth, H = innerHeight;
  FILES.forEach(([k, x, y, r], i) => {
    const f = document.createElement('div'); f.className = 'fly ' + k; f.innerHTML = k === 'pdf' ? '<i style="top:12px"></i><i style="top:20px"></i><i style="top:28px;right:20px"></i><b>PDF</b>' : ''; files.append(f);
    const X = x / 100 * Math.min(W, 1100), Y = y / 100 * H;
    f.animate([
      { transform: `translate(${X}px,${Y + 60}px) rotate(${r * 1.6}deg) scale(.8)`, opacity: 0 },
      { transform: `translate(${X}px,${Y - 40}px) rotate(${r}deg) scale(1.12)`, opacity: 1, offset: .3, easing: 'cubic-bezier(.55,0,.2,1)' },
      { transform: `translate(${X * .12}px,${H * .1}px) rotate(${r * .2}deg) scale(.5)`, opacity: 1, offset: .9 },
      { transform: `translate(0px,${H * .05}px) rotate(0deg) scale(.25)`, opacity: 0 }], { duration: 1250, delay: 120 + i * 130, easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'both' });
  });
}

let page = null, beat = -2, raf = 0, lastY = scrollY, lastT = 0;
const span = () => day.offsetHeight - innerHeight, prog = () => cl((scrollY - day.offsetTop) / Math.max(1, span()));
const dark = () => getComputedStyle(root).getPropertyValue('--night').trim() === '1';
const cls = (c, on) => { if (root.classList.contains(c) !== on) root.classList.toggle(c, on); };

function draw() {
  raf = 0; if (still) return;
  const W = innerWidth, H = innerHeight, p = prog(), t0 = performance.now(), dy = Math.abs(scrollY - lastY);
  if (t0 - lastT < 200) D.vel = Math.min(1.6, Math.max(D.vel, dy / Math.max(8, t0 - lastT) * .35)); lastY = scrollY; lastT = t0;
  const dr = dl.getBoundingClientRect(), homing = dr.top < H;
  cls('past', p >= .945);

  if (!homing) {
    /* ---- the day ---- */
    D.t = along(KT, p); D.cam = ss(FLY[0], FLY[1], p) * .6 + cl((p - FLY[0]) / (FLY[1] - FLY[0])) * .4;
    root.style.setProperty('--n', ss(.74, .88, D.t).toFixed(3)); cls('night', D.t > .79 && p < .94);
    const b = p < .07 ? -1 : M.findIndex((m) => p >= m.p - .052 && p <= m.p + .066);
    const id = p < .07 ? -1 : b < 0 ? -2 : b;
    if (id !== beat) {
      beat = id; first.classList.toggle('on', id === -1); if (id !== -1) first.classList.remove('pre');
      M.forEach((m, i) => { m.el.classList.toggle('on', i === id); m.el.classList.toggle('pre', p < m.p); });
      const pg = id >= 0 ? M[id].page : -1;
      const pk = id === 4 ? -3 : pg;
      if (pk !== page) { page = pk; pg >= 0 ? api.show(pg) : api.close({ rest: id === 4 || p > .6 }); cls('nopen', pg >= 0); }
      D.song = id === 3; if (id === 1) fly(); if (id === 3 || id === 4) { clearTimeout(D.rest); D.wake(7000); }
      if (window.LacySound && id >= 0) LacySound.chime();
    }
    /* the track is the day; the moon on it is now */
    const q = cl(p / M[4].p), tr = 1 - ss(.715, .75, p); rail.style.setProperty('--f', q.toFixed(4)); now.style.left = (q * 100).toFixed(2) + '%';
    nowT.textContent = clock(along(KM, p)); const rw = rail.clientWidth, x = q * rw, half = 36; nowT.style.setProperty('--sh', (x < half ? half - x : x > rw - half ? rw - half - x : 0).toFixed(1) + 'px');
    track.style.opacity = tr; track.style.visibility = tr > .01 ? 'visible' : 'hidden'; root.style.setProperty('--tr', tr.toFixed(3));
    /* without 3D the picture itself comes closer */
    if (!root.classList.contains('live')) { world.style.transformOrigin = '50% 68%'; world.style.transform = D.cam ? `scale(${(1 + 7 * D.cam * D.cam).toFixed(3)})` : 'none'; }
    else world.style.transform = 'none';
    world.style.clipPath = 'none'; world.style.opacity = 1; world.style.visibility = p > .985 ? 'hidden' : 'visible';
    /* the moon becomes the page */
    const k = ss(IRIS[0], IRIS[1], p), m = D.moon || { x: W / 2, y: H / 2 };
    iris.style.visibility = k > 0 ? 'visible' : 'hidden'; iris.style.opacity = Math.min(1, k * 9).toFixed(3);
    if (!dark()) { const c = ss(.3, 1, k); iris.style.backgroundColor = k >= 1 ? '' : `rgb(255 ${(255 - 4 * c).toFixed(1)} ${(255 - 7 * c).toFixed(1)})`; } else iris.style.backgroundColor = '';
    if (k > 0) { const j = ss(.5, 1, k), cx = m.x + (W / 2 - m.x) * j, cy = m.y + (H / 2 - m.y) * j; iris.style.clipPath = k >= 1 ? 'none' : `circle(${(k * k * Math.hypot(W, H) * .62).toFixed(1)}px at ${cx.toFixed(1)}px ${cy.toFixed(1)}px)`; }
    D.visible = p < .985;
    /* ---- under the cards the page opens onto the meadow again, low in the grass, from dusk into night ---- */
    const qr = quiet.getBoundingClientRect(), sr = studio.getBoundingClientRect(), lt = late.getBoundingClientRect().top, u = cl((H - qr.top) / (qr.height + H * .4));
    if (p >= 1 && qr.top < H * 1.5 && lt > -H * .62) {
      if (!(D.low >= 0) || D.turn) { D.low = u; D.turn = 0; D.t = (dark() ? .8 : .72) + u * .1; D.snap(); }
      D.low = u; D.t = (dark() ? .8 : .72) + (dark() ? .1 : .18) * ss(.12, .8, u); D.cam = 0; D.song = false; D.visible = true;
      iris.style.visibility = 'hidden'; world.style.visibility = 'visible'; world.style.transform = 'none'; root.style.setProperty('--n', ss(.2, .7, u).toFixed(3));
    } else if (sr.top < H && sr.bottom > H) { /* Pill Studio hangs over the same meadow, at the pink hour */
      D.t = dark() ? .7 : .6; if (D.low !== STUDIO) { D.low = STUDIO; D.turn = 3; D.snap(); }
      D.cam = 0; D.song = false; D.visible = true; iris.style.visibility = 'hidden'; world.style.visibility = 'visible'; world.style.transform = 'none'; root.style.setProperty('--n', 0);
    } else D.low = -1;
  } else {
    /* ---- morning: the meadow comes back, then becomes the app ---- */
    const q = cl(-dr.top / Math.max(1, dl.offsetHeight - H)), k = ss(.22, .74, q);
    D.low = -1; D.t = 1; D.cam = 0; D.song = false; if (iris.style.visibility !== 'hidden') { iris.style.visibility = 'hidden'; } if (dr.top > H * .6) D.snap();
    root.style.setProperty('--n', 0); cls('night', false);
    const S = Math.min(H * .76, W * .96), top = H * .6 - S * .48, side = (W - S) / 2, fs = Math.min(200, W * .42, H * .25), sc = 1 + (fs / S - 1) * k, cy = top + S / 2, ty = (H * .31 - cy) * k;
    world.style.clipPath = k ? `inset(${(top * k).toFixed(1)}px ${(side * k).toFixed(1)}px ${((world.offsetHeight - top - S) * k).toFixed(1)}px round ${(S * .225 * k).toFixed(1)}px)` : 'none';
    world.style.transformOrigin = `50% ${cy.toFixed(1)}px`; world.style.transform = k ? `translateY(${ty.toFixed(1)}px) scale(${sc.toFixed(4)})` : 'none';
    const s = ss(.74, .8, q); tile.style.width = tile.style.height = fs + 'px'; tile.style.top = H * .31 + 'px'; tile.style.opacity = s; tile.style.transform = `translate(-50%,-50%) scale(${(1 + .06 * Math.sin(Math.PI * ss(.74, .92, q))).toFixed(4)})`;
    world.style.opacity = 1 - ss(.79, .83, q); world.style.visibility = q > .84 ? 'hidden' : 'visible'; D.visible = q < .84;
    const d = 1 - ss(.14, .24, q), dn = ss(-.3, .0, -dr.top / H + .15); dawn.style.opacity = (d * dn).toFixed(3); dawn.style.visibility = d > .01 ? 'visible' : 'hidden'; dawn.style.transform = `translateY(${(-26 * (1 - d)).toFixed(1)}px)`;
    const e = ss(.7, .86, q); take.style.opacity = e.toFixed(3); take.style.visibility = e > .01 ? 'visible' : 'hidden'; take.style.transform = `translateY(${(24 * (1 - e)).toFixed(1)}px)`; take.style.top = (H * .31 + fs / 2 + Math.min(34, H * .04)) + 'px';
  }
  D.wake();
}
const ask = () => { if (!raf) raf = requestAnimationFrame(draw); };
addEventListener('scroll', ask, { passive: true }); addEventListener('resize', ask); addEventListener('lacy:live', ask);
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-go]'); if (!b) return; const p = M[+b.dataset.go].p;
  scrollTo({ top: day.offsetTop + p * span(), behavior: still || Math.abs(p - prog()) > .3 ? 'auto' : 'smooth' });
});

/* the first second: the notch drops in, the moon rises out of the opening, the words follow */
if (!still) {
  const t0 = performance.now(), D0 = 1500;
  const rise = (t) => { const x = cl((t - t0 - 250) / D0); D.intro = 1 - Math.pow(1 - x, 3); D.wake(); if (x < 1) requestAnimationFrame(rise); };
  requestAnimationFrame(rise); draw(); if (beat === -1) { first.classList.remove('on'); setTimeout(() => { if (beat === -1) first.classList.add('on'); }, 260); }
} else { D.intro = 1; }
window.LacyStory = { M, prog };
}
