/* Lacy: opening it the first time. Five steps, one Mac desktop. It plays through once when it comes on screen, then rests.
   Press a step to see it again, or press the marked button in the picture yourself: the right one goes on, the wrong one says so.
   The windows are drawings of the ones in macOS 26. Nothing in here reads, asks for or sends anything. */
(function () {
  'use strict';
  var box = document.getElementById('fo'); if (!box) return;
  var still = document.documentElement.classList.contains('still'), W0 = 1120, H0 = 660;
  /* small signs for the settings list: [name, tile, drawing] */
  var P = {
    hand: '<path d="M4.6 8V4.2M7 7.4V2.6M9.4 7.4V3.2M11.6 8.4V5M4.6 8 3.4 7M4.6 8v1.6a3.8 3.8 0 0 0 7 1.8V8.4" stroke-width="2"/>',
    bell: '<path class="f" d="M7 1.6a3.8 3.8 0 0 1 3.8 3.8c0 3 1.2 3.8 1.2 4.8H2c0-1 1.2-1.8 1.2-4.8A3.8 3.8 0 0 1 7 1.6ZM5.4 11.2h3.2a1.6 1.6 0 0 1-3.2 0Z"/>',
    snd: '<path class="f" d="M2 5.2h2.2L7.4 2.6v8.8L4.2 8.8H2z"/><path d="M9.4 5a3 3 0 0 1 0 4M11.2 3.2a5.4 5.4 0 0 1 0 7.6"/>',
    moon: '<path class="f" d="M11.8 8.6A5.2 5.2 0 1 1 5.6 2.2a4.3 4.3 0 0 0 6.2 6.4Z"/>', hour: '<path d="M4 2h6M4 12h6M4.6 2c0 3 4.8 3.4 4.8 5S4.6 9 4.6 12M9.4 2C9.4 5 4.6 5.4 4.6 7s4.8 2 4.8 5"/>',
    lock: '<rect class="f" x="3.2" y="6.2" width="7.6" height="5.6" rx="1.4"/><path d="M4.8 6V4.4a2.2 2.2 0 0 1 4.4 0V6"/>', two: '<circle class="f" cx="5" cy="5" r="2"/><circle class="f" cx="9.8" cy="5.4" r="1.6"/><path class="f" d="M1.4 11c0-2.4 1.6-3.6 3.6-3.6S8.6 8.6 8.6 11zM9.4 11c0-1.400-.3-2.400-.9-3.200 2.400-.6 4.300.7 4.300 3.200z"/>',
    dot: '<circle cx="7" cy="7" r="4"/>', at: '<circle cx="7" cy="7" r="2.2"/><path d="M9.200 4.800V8a1.500 1.500 0 0 0 3 0V7a5.200 5.200 0 1 0-2 4.100"/>', cloud: '<path class="f" d="M4.200 10.800a2.600 2.600 0 0 1-.3-5.200 3.500 3.500 0 0 1 6.700.6 2.300 2.300 0 0 1-.2 4.600z"/>',
    card: '<rect x="2" y="3.400" width="10" height="7.200" rx="1.400"/><path d="M2 6h10"/>', pic: '<path d="M2.400 10.600 5.600 6.400l2.200 2.600 1.600-1.800 2.400 3.400"/><circle class="f" cx="9.400" cy="4.200" r="1.100"/>',
    eye: '<path d="M1.800 7S3.700 3.600 7 3.600 12.200 7 12.200 7 10.300 10.400 7 10.400 1.800 7 1.800 7Z"/><circle class="f" cx="7" cy="7" r="1.500"/>', no: '<circle cx="7" cy="7" r="4.600"/><path d="M3.800 3.800l6.400 6.400"/>',
    bars: '<path d="M3.600 11V7.600M7 11V3.400M10.400 11V6" stroke-width="2.200"/>', horn: '<path class="f" d="M2 5.600h2.400l5-2.800v8.400l-5-2.800H2z"/><path d="M11.600 5.600v2.800"/>', home: '<path class="f" d="M7 2 1.800 6.600h1.400V12h7.600V6.600h1.400z"/>',
    plug: '<rect x="2" y="5" width="10" height="4" rx="2"/>', shield: '<path class="f" d="M7 1.600 11.800 3.400v3.400c0 2.800-2 4.600-4.800 5.600-2.800-1-4.800-2.800-4.800-5.600V3.400z"/>', go: '<path class="f" d="M12 2 7.800 12 6.600 7.400 2 6.200z"/>',
    cal: '<rect x="2.400" y="3" width="9.200" height="8.600" rx="1.400"/><path d="M2.400 5.800h9.200"/>', man: '<circle class="f" cx="7" cy="4.800" r="2.200"/><path class="f" d="M2.800 11.800c0-2.800 1.800-4 4.200-4s4.200 1.200 4.200 4z"/>', fold: '<path class="f" d="M1.800 3.400h3.600l1.200 1.400h5.600v6.200H1.800z"/>', disk: '<rect x="2" y="7" width="10" height="4" rx="1.200"/><path d="M2.400 7 4 3.200h6L11.600 7"/>',
    list: '<path d="M5.600 4h6M5.600 7h6M5.600 10h6M2.400 4h.1M2.400 7h.1M2.400 10h.1"/>', cam: '<rect class="f" x="1.600" y="4" width="7.400" height="6" rx="1.400"/><path class="f" d="m9.800 6.400 2.800-1.800v4.800L9.800 7.600z"/>', mic: '<rect class="f" x="5.200" y="1.800" width="3.600" height="6.400" rx="1.800"/><path d="M3.400 7a3.600 3.600 0 0 0 7.200 0M7 10.600v1.800"/>',
    finger: '<path d="M3.200 9c.4-1.400.2-2.200.4-3a3.500 3.500 0 0 1 6.900.8c0 1.400-.1 2.600-.5 3.800M5.200 10.800c.8-1.600.5-3 .6-4a1.300 1.300 0 0 1 2.600.2c0 1.600-.2 3-.9 4.400" stroke-width="1.100"/>'
  };
  var B = '#2F86F6', G = '#8E8E93', gl = function (k, c, g) { return '<span class="gl" style="--c:' + c + (g ? ';--g:' + g : '') + '"><svg viewBox="0 0 14 14">' + P[k] + '</svg></span>'; };
  var side = [['Wallpaper', 'pic', '#3DB9E8', 0, 'wp'], ['Notifications', 'bell', '#F0443E', 1], ['Sound', 'snd', '#F23A62'], ['Focus', 'moon', '#5E54D9'], ['Screen Time', 'hour', '#5E54D9'], ['Lock Screen', 'lock', '#1C1C1E', 1], ['Privacy &amp; Security', 'hand', B, 0, 1], ['Touch ID &amp; Password', 'finger', '#fff', 0, 0, '#E0506A'], ['Users &amp; Groups', 'two', B], ['Internet Accounts', 'at', B, 1], ['Game Center', 'dot', '#fff', 0, 0, '#E0506A'], ['iCloud', 'cloud', '#fff', 0, 0, '#3E9BF5'], ['Wallet', 'card', '#1C1C1E']];
  var ch = '<svg class="ch" viewBox="0 0 6 10"><path d="M1 1l4 4-4 4"/></svg>';
  var rw = function (n, k, c, v, two) { return '<div class="rw' + (two ? ' two' : '') + '">' + gl(k, c) + '<span>' + n + (two ? '<small>' + two + '</small>' : '') + '</span><em>' + (v || '') + '</em>' + ch + '</div>'; }, gp = function () { return '<div class="gp">' + [].slice.call(arguments).join('') + '</div>'; };
  var pane = gp('<div class="rw two" style="min-height:66px">' + gl('hand', B) + '<span>Privacy<small>Control which apps can access your data, location, camera, and microphone, and manage safety protections.</small></span></div>') +
    gp(rw('Location Services', 'go', B, '3')) + gp(rw('Calendars', 'cal', '#F0443E', '', '1 full access'), rw('Contacts', 'man', '#A39A8C', '', 'None'), rw('Files &amp; Folders', 'fold', '#3DB9E8', '', '4 apps'), rw('Full Disk Access', 'disk', G, '', '1 full access'), rw('Photos', 'pic', '#E8963A', '', 'None'), rw('Reminders', 'list', '#5A7DF0', '', 'None')) +
    gp(rw('Accessibility', 'man', B, '2'), rw('Camera', 'cam', G, '1'), rw('Microphone', 'mic', '#F0443E', '2')) + gp(rw('Sensitive Content Warning', 'eye', B, 'Off')) + gp(rw('Blocked Contacts', 'no', '#E8453C')) + gp(rw('Analytics &amp; Improvements', 'bars', B), rw('Apple Advertising', 'horn', B)) +
    '<div class="sec">Security</div>' + gp('<div class="rw">Allow applications from<span class="sw">App Store &amp; Known Developers<i><svg viewBox="0 0 9 12"><path d="M2 4l2.500-2.500L7 4M2 8l2.500 2.500L7 8"/></svg></i></span></div>') +
    gp('<div class="rw" style="min-height:44px">“Lacy” was blocked to protect your Mac.<span class="kb" data-k="any">Open Anyway</span></div><div class="note">Apple could not verify “Lacy” is free of malware that may harm your Mac or compromise your privacy.</div>') +
    gp(rw('FileVault', 'home', G, 'On'), rw('Accessories', 'plug', G, 'Ask for new accessories'), rw('Lockdown Mode', 'hand', B, 'Off'), rw('Background Security Improvements', 'shield', B)) + '<div style="display:flex;padding:4px 0 22px"><span class="kb">Advanced…</span></div>';
  var warn = '<svg class="ico" viewBox="0 0 58 58" aria-hidden="true"><path d="M26 7.500 4.500 45.500A4.600 4.600 0 0 0 8.500 52.500h41a4.600 4.600 0 0 0 4-7L32 7.500a3.500 3.500 0 0 0-6 0Z" fill="#F5C518" stroke="#fff" stroke-width="2.500"/><path d="M29 20v16" stroke="#fff" stroke-width="5" stroke-linecap="round"/><path d="M29 44.500h.01" stroke="#fff" stroke-width="6" stroke-linecap="round"/></svg>';
  var touch = '<svg class="ico" viewBox="0 0 58 58" aria-hidden="true"><circle cx="27" cy="27" r="26" fill="#fff" stroke="rgba(0,0,0,.12)"/><g fill="none" stroke="#DB3F6B" stroke-width="2.300" stroke-linecap="round"><path d="M12 30c1-3 .5-5 1-8a14 14 0 0 1 27 1c.5 3 .5 6 0 9M16 36c2-5 1-9 1.500-13a10 10 0 0 1 19 1c.4 5 0 10-1.500 14M20.500 40c2.500-6 1-12 1.500-15a5.500 5.500 0 0 1 10.500.500c.3 6-.5 11-2.500 16M27 26c.3 6-.3 11-2.500 16"/></g><rect x="33" y="33" width="24" height="24" rx="6.500" fill="#2F86F6"/><g transform="translate(37 37) scale(1.150)" fill="none" stroke="#fff" stroke-linecap="round" stroke-linejoin="round">' + P.hand + '</g></svg>';
  box.innerHTML = '<div class="desk0"><div class="wall"></div><div class="mb"><b>Finder</b><span>File</span><span>Edit</span><span>View</span><span>Go</span><span>Window</span><i></i><span>Sun 9:41 AM</span></div>' +
    '<div class="nt"><img src="assets/wordmark_letters_reversed.svg" alt=""></div>' +
    '<div class="wn dmg"><div class="bar"><span class="tl"><i></i><i></i><i></i></span><b>Lacy</b></div><div class="bg"><div class="ap fld" style="left:453px;top:174px"><svg viewBox="0 0 104 104"><path d="M8 26a7 7 0 0 1 7-7h21l9 9h44a7 7 0 0 1 7 7v44a8 8 0 0 1-8 8H16a8 8 0 0 1-8-8z" fill="#3E9BE0"/><path d="M8 40h88v40a8 8 0 0 1-8 8H16a8 8 0 0 1-8-8z" fill="#69BDF2"/><g fill="#3E93D2"><rect x="38" y="50" width="12" height="12" rx="3.500"/><rect x="54" y="50" width="12" height="12" rx="3.500"/><rect x="38" y="66" width="12" height="12" rx="3.500"/><rect x="54" y="66" width="12" height="12" rx="3.500"/></g></svg></div><div class="ap" style="left:302px;top:311px"><svg viewBox="0 0 104 104"><path d="M28 14h33l17 17v55a5 5 0 0 1-5 5H28a5 5 0 0 1-5-5V19a5 5 0 0 1 5-5z" fill="#fff" stroke="rgba(0,0,0,.14)"/><path d="M61 14v13a4 4 0 0 0 4 4h13z" fill="#E6E6EA"/><path d="M32 42h36M32 50h36M32 58h30M32 66h34M32 74h20" stroke="#B9B9C0" stroke-width="2.400"/></svg></div><span style="left:151px;top:234px">Lacy</span><span style="left:453px;top:234px">Applications</span><span style="left:302px;top:371px">Open Me First.txt</span></div></div>' +
    '<div class="ap lacyi"><img src="assets/icon.webp" alt=""></div>' +
    '<div class="wn sys"><div class="side"><span class="tl"><i></i><i></i><i></i></span><div class="srch"><svg viewBox="0 0 13 13"><circle cx="5.500" cy="5.500" r="4"/><path d="M8.600 8.600 12 12"/></svg>Search</div>' + side.map(function (s) { return '<p class="' + (s[3] ? 'gap' : '') + '"' + (s[4] === 1 ? ' data-k="priv"' : s[4] ? ' data-w' : '') + '>' + gl(s[1], s[2], s[5]) + s[0] + '</p>'; }).join('') + '</div>' +
    '<div class="pane p0"><div class="hd"><b>Wallpaper</b></div><div class="gp" style="margin:64px 20px 0 12px"><div class="rw" style="height:150px;gap:16px"><span class="th"><span class="wall"></span></span><span><b>Meadow</b><small>Fill screen</small></span></div></div><div class="gp" style="margin:11px 20px 0 12px"><div class="rw">Show on all Spaces<em>On</em></div><div class="rw">Clock appearance<em>Automatic</em></div></div></div>' +
    '<div class="pane"><div class="hd"><span class="nv"><svg viewBox="0 0 8 12"><path d="M6.500 1l-5 5 5 5"/></svg><svg viewBox="0 0 8 12" style="opacity:.35"><path d="M1.500 1l5 5-5 5"/></svg></span><b>Privacy &amp; Security</b></div><div class="scr">' + pane + '</div></div></div>' +
    '<div class="wn al a1"><span class="q">?</span>' + warn + '<b>“Lacy” Not Opened</b><p>Apple could not verify “Lacy” is free of malware that may harm your Mac or compromise your privacy.</p><div class="k bl" data-k="trash1">Move to Trash</div><div class="k" data-k="done">Done</div></div>' +
    '<div class="wn al a2"><span class="q">?</span>' + warn + '<b>Open “Lacy”?</b><p>Apple is not able to verify that it is free from malware that could harm your Mac or compromise your privacy. Don’t open this unless you are certain it is from a trustworthy source.</p><div class="k bl" data-k="trash2">Move to Trash</div><div class="k" data-k="any2">Open Anyway</div><div class="k" data-k="done2">Done</div></div>' +
    '<div class="wn al a3">' + touch + '<b>Privacy &amp; Security</b><p>You are attempting to open an app that may cause harm to your Mac or compromise your privacy</p><p>Touch ID or enter your password to allow this.</p><div class="k bl" data-k="pass">Use Password…</div><div class="k" data-k="cancel">Cancel</div></div>' +
    '<div class="ring"></div><div class="tag"></div><svg class="cu" viewBox="0 0 21 28"><path d="M2 1.600v20l4.700-4.300 3.200 7.700 3.700-1.600-3.200-7.500h6.400z" fill="#000" stroke="#fff" stroke-width="1.700" stroke-linejoin="round"/></svg></div>';

  var q = function (s) { return box.querySelector(s); }, desk = q('.desk0'), cu = q('.cu'), ring = q('.ring'), tag = q('.tag'), icon = q('.lacyi'), sys = q('.sys'), scr = q('.scr'), pn = q('.pane:not(.p0)'), dmg = q('.dmg'), li = [].slice.call(document.querySelectorAll('.fs li'));
  var run = 0, at = -1, need = '', foc = null, cx = 700, cy = 560, ix = 0, iy = 0, last = null, view = { x: 0, y: 0, w: W0, h: H0 };
  var wait = function (ms, id) { return new Promise(function (ok, no) { setTimeout(function () { id === run ? ok() : no(0); }, still ? 0 : ms); }); };
  var spot = function (el) { var a = el.getBoundingClientRect(), d = desk.getBoundingClientRect(), k = d.width / W0; return { x: (a.left - d.left) / k, y: (a.top - d.top) / k, w: a.width / k, h: a.height / k }; };
  /* on a wide page the whole desktop fits; on a phone it moves in on the window that matters */
  function look(f) {
    if (f) foc = f; var w = box.clientWidth, h = box.clientHeight; if (!w) return; var r = w > 700 || !foc ? { x: 0, y: 0, w: W0, h: H0 } : foc;
    var k = Math.max(w / W0, h / H0, Math.min(w / r.w, h / r.h)), x = r.x + r.w / 2 - w / k / 2, y = r.y + r.h / 2 - h / k / 2;
    x = Math.max(0, Math.min(W0 - w / k, x)); y = Math.max(0, Math.min(H0 - h / k, y)); view = { x: x, y: y, w: w / k, h: h / k };
    desk.style.transform = 'scale(' + k.toFixed(4) + ') translate(' + (-x).toFixed(1) + 'px,' + (-y).toFixed(1) + 'px)';
  }
  var F = { dmg: { x: 262, y: 60, w: 596, h: 436 }, a1: { x: 396, y: 130, w: 330, h: 330 }, a2: { x: 396, y: 84, w: 330, h: 380 }, a3: { x: 396, y: 100, w: 330, h: 380 }, side: { x: 196, y: 70, w: 420, h: 420 }, sec: { x: 440, y: 190, w: 480, h: 420 } };
  function put(x, y) { cx = x; cy = y; cu.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px)'; }
  function seat(x, y) { ix = x; iy = y; icon.style.left = x + 'px'; icon.style.top = y + 'px'; }
  function move(x, y, ms, carry) {   // an arc, quick at first, slow at the end, like a hand
    if (still) { put(x, y); if (carry) seat(x, y); return Promise.resolve(); }
    var id = run, x0 = cx, y0 = cy, t0 = performance.now(), bend = Math.min(60, Math.hypot(x - x0, y - y0) * .14);
    return new Promise(function (ok, no) { (function f(t) { if (id !== run) return no(0); var k = Math.max(0, Math.min(1, (t - t0) / ms)), e = k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; put(x0 + (x - x0) * e, y0 + (y - y0) * e - Math.sin(Math.PI * e) * bend); if (carry) seat(cx, cy); k < 1 ? requestAnimationFrame(f) : ok(); })(t0); });
  }
  function mark(el, words, pad) { var s = spot(el), p = pad == null ? 5 : pad; ring.style.cssText = 'left:' + (s.x - p) + 'px;top:' + (s.y - p) + 'px;width:' + (s.w + p * 2) + 'px;height:' + (s.h + p * 2) + 'px;border-radius:' + Math.min(19, (s.h + p * 2) / 2) + 'px'; ring.classList.add('on');
    last = s; label(words); }
  /* beside the button where there is room, under it on a phone, and always inside what you can see */
  function label(words) { var s = last, p = 5; tag.textContent = words; var tw = tag.offsetWidth, wide = box.clientWidth > 700, right = s.x + s.w + p + (wide ? 14 : 9), room = wide || right + tw < view.x + view.w - 4, x = !room ? s.x + s.w / 2 - tw / 2 : !wide || right + tw < W0 - 10 ? right : s.x - p - 14 - tw;
    tag.style.left = Math.max(view.x + 8, Math.min(view.x + view.w - tw - 8, x)) + 'px'; tag.style.top = (room ? s.y + s.h / 2 : s.y + s.h + p + 28) + 'px'; tag.classList.add('on'); }
  function clear() { ring.classList.remove('on'); tag.classList.remove('on', 'no'); need = ''; }
  function show() { var a = [].slice.call(arguments); [['.dmg'], ['.sys'], ['.a1'], ['.a2'], ['.a3']].forEach(function (s) { q(s[0]).classList.toggle('on', a.indexOf(s[0]) >= 0); }); }
  function press(el) { el.classList.add('dn'); setTimeout(function () { el.classList.remove('dn'); }, 170); if (window.LacySound && LacySound.chime) LacySound.chime(); }
  function pick(on) { q('[data-k=priv]').classList.toggle('sel', on); q('[data-w]').classList.toggle('sel', !on); }
  var bottom = function () { return Math.max(0, scr.offsetHeight + 64 - pn.clientHeight); };
  function scroll(y, ms) { scr.style.transition = ms && !still ? 'transform ' + ms + 'ms cubic-bezier(.4,0,.1,1)' : 'none'; scr.style.transform = 'translateY(' + -y + 'px)'; }
  var L0 = { x: 409, y: 268 }, L1 = { x: 711, y: 268 };
  async function go(el, words, ms, pad) { var s = spot(el), id = run; await move(s.x + s.w * .62, s.y + s.h * .6, ms); if (id !== run) throw 0; mark(el, words, pad); }

  var STEP = [
    async function (id) { show('.dmg'); icon.style.opacity = 1; dmg.classList.remove('over'); seat(L0.x, L0.y); look(F.dmg); need = 'drag'; await wait(350, id); await move(L0.x + 14, L0.y + 16, 700); await wait(200, id); var dx = cx - ix, dy = cy - iy; await carry(L1.x, L1.y, dx, dy, 1150); dmg.classList.add('over'); mark(q('.fld'), 'Drop it here', 0); },
    async function (id) { show('.dmg', '.a1'); icon.style.opacity = 0; dmg.classList.remove('over'); look(F.a1); await wait(520, id); await go(q('[data-k=done]'), 'Press Done', 800); need = 'done'; },
    async function (id) { show('.sys'); icon.style.opacity = 0; scroll(0); pick(false); pn.style.opacity = 0; look(F.side); await wait(560, id); await go(q('[data-k=priv]'), 'Choose this', 850, 2); await wait(650, id); press(q('[data-k=priv]')); pick(true); pn.style.opacity = 1; clear(); look(F.sec); await wait(420, id); move(700, 420, 500).catch(function () {}); await wait(520, id); scroll(bottom(), 1500); await wait(1600, id); await go(q('[data-k=any]'), 'Press Open Anyway', 650); need = 'any'; },
    async function (id) { show('.sys', '.a2'); icon.style.opacity = 0; pick(true); pn.style.opacity = 1; scroll(bottom()); look(F.a2); await wait(520, id); await go(q('[data-k=any2]'), 'Press Open Anyway', 800); need = 'any2'; },
    async function (id) { show('.sys', '.a3'); icon.style.opacity = 0; pick(true); pn.style.opacity = 1; scroll(bottom()); look(F.a3); await wait(520, id); var i = q('.a3 .ico'); await go(i, 'Touch ID or password', 700, 4); need = 'pass'; }
  ];
  async function carry(x, y, dx, dy, ms) { var id = run, x0 = ix, y0 = iy; if (still) { seat(x, y); put(x + dx, y + dy); return; } var t0 = performance.now(); await new Promise(function (ok, no) { (function f(t) { if (id !== run) return no(0); var k = Math.max(0, Math.min(1, (t - t0) / ms)), e = k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2, X = x0 + (x - x0) * e, Y = y0 + (y - y0) * e - Math.sin(Math.PI * e) * 26; seat(X, Y); put(X + dx, Y + dy); k < 1 ? requestAnimationFrame(f) : ok(); })(t0); }); }
  function finish(id) { clear(); at = 5; box.dataset.at = 5; show(); look({ x: 330, y: 0, w: 460, h: 420 }); li.forEach(function (x) { x.classList.remove('on'); x.classList.add('was'); }); li[4].classList.add('on'); }
  async function play(i, chain) {
    var id = ++run; clear(); at = i; box.dataset.at = i; li.forEach(function (x, k) { x.classList.toggle('on', k === i); x.classList.toggle('was', k < i); x.querySelector('button').setAttribute('aria-pressed', k === i); });
    try { await STEP[i](id); if (!chain || still) return; await wait(1900, id); hit(true); } catch (e) { if (e) console.error(e); }
  }
  /* the right button was pressed: on to the next window */
  async function hit(chain) {
    var id = run, el = need === 'drag' ? null : q('[data-k=' + need + ']'); if (el && at < 4) press(el);
    try { await wait(el ? 260 : 120, id); } catch (e) { return; }
    if (at < 4) play(at + 1, chain); else finish();
  }
  var NO = { trash1: 'Not that one: it deletes Lacy', trash2: 'Not that one: it deletes Lacy', done2: 'Close. The one above it', cancel: 'That one stops here' };
  box.addEventListener('click', function (e) {
    if (at === 5) return play(0, false); if (at === 0) return hit(false);
    var b = e.target.closest('[data-k]'), k = b && b.dataset.k; if (!k) return; if (k === need || (k === 'any' && at === 2)) { need = k; return hit(false); }
    if (NO[k]) { ++run; if (last) label(NO[k]); tag.classList.remove('no'); void tag.offsetWidth; tag.classList.add('no'); }
  });
  li.forEach(function (x, i) { x.querySelector('button').addEventListener('click', function () { play(i, false); }); });
  /* on a Mac, one link opens the right page of System Settings */
  var mac = /Mac/.test(navigator.platform || '') && !(navigator.maxTouchPoints > 1), open = document.getElementById('foOpen'); if (open) open.hidden = !mac;
  look(); show('.dmg'); seat(L0.x, L0.y); put(cx, cy); requestAnimationFrame(function () { box.classList.add('cam'); });
  addEventListener('resize', function () { look(); });
  if (still || !('IntersectionObserver' in window)) { play(0, false); return; }
  var seen = new IntersectionObserver(function (es) { if (es.some(function (e) { return e.isIntersecting; })) { seen.disconnect(); if (at < 0) play(0, true); } }, { threshold: .55 }); seen.observe(box);
})();
