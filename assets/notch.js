/* Lacy 2.1 notch demo for the site. Sample content only. Usage: LacyNotch(el, {tabsEl, onChange(i)})
   Follows the Lacy 2.1 UI overhaul, round 2 picks (21 Dec):
     closed rest, approach and hover lift  R2-11 option A (concentric lift)
     now playing ears and track peek       R2-12 option A, paused indicator from option B
     player                                R2-01 option A (cover-led, colour bleed)
     idle home                             R2-02 option B (today at a glance)
     calendar                              R2-03 option A (week strip) and option B (month), a toggle
     shelf                                 R2-04 option B (one stack you carry)
     ask                                   round 1 board 07
     tools                                 R2-05 option A (the tile stays, the card unfolds), grid from round 1 board 08
     banners                               R2-13 option A one line; charging, calendar and low battery use B's two-line glance
     volume HUD                            R2-14 option A in the ears, then option B's slider sheet, draggable
   Everything is drawn in pt like the mockups (179 x 33 notch, open pages at 0.94) on a stage that is scaled to the screen.
   Motion: the pill's ears, height, radius, halos and press scale run on damped springs (rAF, velocity kept across
   retargets) with the spec's tokens; the loop stops when everything settles. Content uses CSS transitions whose
   curves are sampled from the same springs. Only transform and opacity animate, except the pill body's own size,
   which is a plain black box: the glass inside it is a pre-blurred copy of the wallpaper (glass_day.jpg /
   glass_night.jpg, blur and saturate baked in) under the dark wash, so no filtered element ever animates.
   Pill Studio: set data-mat="glass" | "clear" | "black" on the root (notch.css keys the material on it). */
(function () {
  'use strict';
  var W = window;

  /* ---------- tokens (02_design_system.md, tokens.json) ---------- */
  var T = { moon: '#FFFBF8', ink: '#17151A', roseSky: '#E2B4C6', sunlit: '#9CA855', lacyRose: '#EE4F96', roseLight: '#F383B3',
    roseDusk: '#C33677', rosehip: '#F2646E', inkLift: '#3A383B' };
  var LEG = { sky: T.roseSky, rose: T.roseLight, sun: '#BCC487' }; // calendar colours lifted to 4.5:1
  function M(a) { return 'rgba(255,251,248,' + a + ')'; }
  function premix(hex, a) { var n = parseInt(hex.slice(1), 16); return 'rgb(' + Math.round((n >> 16) * a) + ',' + Math.round(((n >> 8) & 255) * a) + ',' + Math.round((n & 255) * a) + ')'; }
  function hexA(hex, a) { var n = parseInt(hex.slice(1), 16); return 'rgba(' + (n >> 16) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')'; }
  var NW = 179, NH = 33, HALF = NW / 2, SC = 0.94; // the 13" Air notch; open pill scale at Standard
  var ACC = '#F25C9F', C1 = '#F383B3', C2 = '#C33677'; // cover accent and its two sampled stops

  /* ---------- glyphs: the mockups' drawn stand-ins for SF Symbols ---------- */
  var ICONS = {
    'play.fill': { f: '<path d="M8 5.1C8 4.3 8.9 3.8 9.6 4.3L19.3 11.1C19.9 11.5 19.9 12.5 19.3 12.9L9.6 19.7C8.9 20.2 8 19.7 8 18.9Z"/>' },
    'pause.fill': { f: '<rect x="6.2" y="4.6" width="4.1" height="14.8" rx="1.3"/><rect x="13.7" y="4.6" width="4.1" height="14.8" rx="1.3"/>' },
    'backward.fill': { f: '<path d="M11 6.6L3.3 12L11 17.4ZM20.7 6.6L13 12L20.7 17.4Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>' },
    'forward.fill': { f: '<path d="M13 6.6L20.7 12L13 17.4ZM3.3 6.6L11 12L3.3 17.4Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>' },
    'heart': { s: '<path d="M12 19.6C7 16 3.6 12.9 3.6 9.2A4.4 4.4 0 0 1 12 7.2A4.4 4.4 0 0 1 20.4 9.2C20.4 12.9 17 16 12 19.6Z"/>' },
    'laptopcomputer': { s: '<rect x="5" y="6" width="14" height="9.6" rx="1.4"/><path d="M2.6 18.4H21.4"/>' },
    'bolt.fill': { f: '<path d="M13.6 2.8L5.8 13.3H11.4L10.4 21.2L18.2 10.7H12.6Z" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/>' },
    'airpods': { f: '<circle cx="6.4" cy="7.8" r="4.1"/><rect x="7.2" y="8.4" width="3.1" height="11.8" rx="1.55"/><circle cx="17.6" cy="7.8" r="4.1"/><rect x="13.7" y="8.4" width="3.1" height="11.8" rx="1.55"/>' },
    'moon.fill': { f: '<path d="M19.8 14.4A8.6 8.6 0 1 1 9.6 4.2A7 7 0 0 0 19.8 14.4Z"/>' },
    'calendar': { s: '<rect x="3.6" y="5" width="16.8" height="15.4" rx="3.2"/><path d="M8 3.2V6.4M16 3.2V6.4"/>', f: '<path d="M3.6 8.2A3.2 3.2 0 0 1 6.8 5H17.2A3.2 3.2 0 0 1 20.4 8.2V9.8H3.6Z"/><circle cx="8" cy="13.4" r="1.05"/><circle cx="12" cy="13.4" r="1.05"/><circle cx="16" cy="13.4" r="1.05"/><circle cx="8" cy="16.9" r="1.05"/><circle cx="12" cy="16.9" r="1.05"/>' },
    'speaker.wave.1.fill': { f: '<path d="M3.4 9.4H6.8L11.4 5.4V18.6L6.8 14.6H3.4Z" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/>', s: '<path d="M14.8 9.1C15.8 10.7 15.8 13.3 14.8 14.9"/>' },
    'speaker.wave.2.fill': { f: '<path d="M3.4 9.4H6.8L11.4 5.4V18.6L6.8 14.6H3.4Z" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/>', s: '<path d="M14.8 9.1C15.8 10.7 15.8 13.3 14.8 14.9"/><path d="M17.6 6.6C19.7 9.7 19.7 14.3 17.6 17.4"/>' },
    'speaker.wave.3.fill': { f: '<path d="M2.6 9.4H5.8L10.2 5.4V18.6L5.8 14.6H2.6Z" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/>', s: '<path d="M13.4 9.3C14.3 10.8 14.3 13.2 13.4 14.7"/><path d="M16.2 7.1C18 9.8 18 14.2 16.2 16.9"/><path d="M19 4.9C21.8 8.8 21.8 15.2 19 19.1"/>' },
    'speaker.slash.fill': { f: '<path d="M3.4 9.4H6.8L11.4 5.4V18.6L6.8 14.6H3.4Z" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/>', s: '<path d="M15 9.2L20.6 14.8M20.6 9.2L15 14.8"/>' },
    'chevron.left': { s: '<path d="M14.6 5.4L8 12L14.6 18.6"/>' },
    'chevron.right': { s: '<path d="M9.4 5.4L16 12L9.4 18.6"/>' },
    'arrow.uturn.backward': { s: '<path d="M8.8 4.8L4.4 9.2L8.8 13.6"/><path d="M4.4 9.2H14.6A5 5 0 0 1 14.6 19.2H11"/>' },
    'airdrop': { f: '<circle cx="6.8" cy="17.2" r="2.3"/>', s: '<path d="M6.8 11.4A5.8 5.8 0 0 1 12.6 17.2"/><path d="M6.8 6.6A10.6 10.6 0 0 1 17.4 17.2"/>' },
    'xmark': { s: '<path d="M6.6 6.6L17.4 17.4M17.4 6.6L6.6 17.4"/>' },
    'square.and.arrow.up': { s: '<path d="M8.4 9.2H6.6A2.4 2.4 0 0 0 4.2 11.6V18.2A2.4 2.4 0 0 0 6.6 20.6H17.4A2.4 2.4 0 0 0 19.8 18.2V11.6A2.4 2.4 0 0 0 17.4 9.2H15.6"/><path d="M12 14.4V3.4M8.6 6.6L12 3.2L15.4 6.6"/>' },
    'sparkle': { f: '<path d="M12 2.6C12.7 8.2 15.8 11.3 21.4 12C15.8 12.7 12.7 15.8 12 21.4C11.3 15.8 8.2 12.7 2.6 12C8.2 11.3 11.3 8.2 12 2.6Z"/>' },
    'stopwatch.fill': { f: '<circle cx="12" cy="13.6" r="7.8"/><rect x="9.8" y="2.4" width="4.4" height="2.4" rx="1.1"/><rect x="11.1" y="4" width="1.8" height="2.6"/>', cut: '<path d="M12 13.6V9.2" stroke="#000" stroke-width="2.2" stroke-linecap="round"/>' },
    'cup.and.saucer.fill': { f: '<path d="M4.8 6.8H16.2V12A5.7 5.7 0 0 1 4.8 12Z"/>', s: '<path d="M16.2 8.4H17.6A2.5 2.5 0 0 1 17.6 13.4H15.8"/><path d="M3.4 20.2H18.6"/>' },
    'doc.on.clipboard.fill': { f: '<rect x="4.8" y="4.4" width="14.4" height="17" rx="2.8"/>', cut: '<rect x="8.4" y="2.4" width="7.2" height="4" rx="1.6" fill="#000"/><path d="M8.6 12H15.4M8.6 15.6H13.6" stroke="#000" stroke-width="1.8" stroke-linecap="round"/>', f2: '<rect x="9.4" y="2.9" width="5.2" height="3" rx="1.2"/>' },
    'eyedropper.halffull': { f: '<g transform="rotate(45 12 12)"><rect x="9.7" y="1.4" width="4.6" height="5.4" rx="2.2"/><rect x="8.2" y="6.4" width="7.6" height="2" rx="1"/><path d="M10.2 13.4V17.2L12 21.4L13.8 17.2V13.4Z"/></g>', s: '<g transform="rotate(45 12 12)"><path d="M10.4 8.6V17.2L12 21L13.6 17.2V8.6"/></g>' },
    'person.crop.square.fill': { f: '<rect x="3.4" y="3.4" width="17.2" height="17.2" rx="4"/>', cut: '<circle cx="12" cy="10" r="3.3" fill="#000"/><path d="M6.4 20.6C7 16.6 9.2 14.8 12 14.8S17 16.6 17.6 20.6Z" fill="#000"/>' },
    'square.and.pencil': { s: '<path d="M12.2 4.6H7.2A3 3 0 0 0 4.2 7.6V16.8A3 3 0 0 0 7.2 19.8H16.4A3 3 0 0 0 19.4 16.8V11.8"/><path d="M17.8 3.6L20.4 6.2L12.4 14.2L9.2 14.8L9.8 11.6Z"/>' },
    'camera.fill': { f: '<path d="M4.6 7.4H7.6L9.2 5H14.8L16.4 7.4H19.4A2.2 2.2 0 0 1 21.6 9.6V17.6A2.2 2.2 0 0 1 19.4 19.8H4.6A2.2 2.2 0 0 1 2.4 17.6V9.6A2.2 2.2 0 0 1 4.6 7.4Z"/>', cut: '<circle cx="12" cy="13.4" r="4" fill="#000"/>', f2: '<circle cx="12" cy="13.4" r="2.4"/>' },
    'pip.exit': { s: '<path d="M10.6 4.8H6A2.8 2.8 0 0 0 3.2 7.6V16.4A2.8 2.8 0 0 0 6 19.2H18A2.8 2.8 0 0 0 20.8 16.4V13.4"/><path d="M14.6 3.8H20.4V9.6M20.4 3.8L13.2 11"/>' },
    'battery.25': { s: '<rect x="1.8" y="7" width="17.6" height="10" rx="3"/>', f: '<rect x="4" y="9.2" width="4.2" height="5.6" rx="1.2"/><path d="M21 10.2C22 10.5 22.4 11.1 22.4 12S22 13.5 21 13.8Z"/>' },
    'doc.on.doc': { s: '<rect x="8" y="7.4" width="11.6" height="13.6" rx="2.4"/><path d="M5.2 16.4V5.6A2.4 2.4 0 0 1 7.6 3.2H14.4"/>' },
    'return': { s: '<path d="M19 5.4V11.6A2.6 2.6 0 0 1 16.4 14.2H5.4M9.2 10.2L5.2 14.2L9.2 18.2"/>' },
    'arrow.up.left.and.arrow.down.right': { s: '<path d="M4.6 10.2V4.6H10.2M4.8 4.8L10 10M19.4 13.8V19.4H13.8M19.2 19.2L14 14"/>' },
    'bubble.left.fill': { f: '<path d="M12 4C17 4 20.6 7.2 20.6 11.2S17 18.4 12 18.4C11 18.4 10.1 18.3 9.3 18L5.2 20.2L6 16.4C4.3 15 3.4 13.2 3.4 11.2C3.4 7.2 7 4 12 4Z"/>' },
    'circle.hexagongrid': { f: '<circle cx="12" cy="12" r="2.4"/><circle cx="6.6" cy="9" r="2"/><circle cx="17.4" cy="9" r="2"/><circle cx="6.6" cy="15" r="2"/><circle cx="17.4" cy="15" r="2"/><circle cx="12" cy="5.8" r="2"/><circle cx="12" cy="18.2" r="2"/>' },
    'waveform': { s: '<path d="M3.4 10.6V13.4M7 7.6V16.4M10.6 4.4V19.6M14.2 8.6V15.4M17.8 6.4V17.6M21.2 10.6V13.4"/>' }
  };
  var SW = { regular: 1.7, medium: 2.0, semibold: 2.3, bold: 2.65 };
  var uidN = 0;
  function icon(name, pt, col, wt, cls) {
    var d = ICONS[name]; if (!d) return '';
    var box = +(pt * 1.1).toFixed(2), sw = SW[wt || 'semibold'] || 2.3, id = 'ndm' + (++uidN);
    var body = (d.s ? '<g fill="none" stroke="currentColor" stroke-width="' + sw + '" stroke-linecap="round" stroke-linejoin="round">' + d.s + '</g>' : '') + (d.f ? '<g fill="currentColor">' + d.f + '</g>' : '');
    var f2 = d.f2 ? '<g fill="currentColor">' + d.f2 + '</g>' : '';
    var inner = d.cut ? '<defs><mask id="' + id + '" maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24"><rect width="24" height="24" fill="#fff"/>' + d.cut + '</mask></defs><g mask="url(#' + id + ')">' + body + '</g>' + f2 : body + f2;
    return '<svg class="g' + (cls ? ' ' + cls : '') + '" width="' + box + '" height="' + box + '" viewBox="0 0 24 24" style="color:' + (col || 'currentColor') + '" aria-hidden="true" focusable="false">' + inner + '</svg>';
  }
  // palette symbol: fill layer in prim, stroke layer in sec (both opaque)
  function iconP(name, pt, prim, sec, wt) {
    var d = ICONS[name], box = +(pt * 1.1).toFixed(2), sw = SW[wt || 'semibold'] || 2.3;
    return '<svg class="g" width="' + box + '" height="' + box + '" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + (d.s ? '<g fill="none" stroke="' + sec + '" stroke-width="' + sw + '" stroke-linecap="round" stroke-linejoin="round">' + d.s + '</g>' : '') + (d.f ? '<g fill="' + prim + '" style="color:' + prim + '">' + d.f + '</g>' : '') + '</svg>';
  }
  function pal(n, pt, c) { return iconP(n, pt, c, premix(c, 0.5)); }

  /* ---------- small builders (base pt) ---------- */
  function at(x, y, html, extra, cls) { return '<div class="a' + (cls ? ' ' + cls : '') + '" style="left:' + x + 'px;top:' + y + 'px;' + (extra || '') + '">' + html + '</div>'; }
  function tx(cls, col, t, extra) { return '<div class="' + cls + ' nw" style="color:' + col + ';' + (extra || '') + '">' + t + '</div>'; }
  function sp(cls, col, t, extra) { return '<span class="' + cls + ' nw tn" style="color:' + col + ';' + (extra || '') + '">' + t + '</span>'; }
  function circleBtn(g, d, bg, col, gs, act, cls) { return '<div class="cb' + (cls ? ' ' + cls : '') + '"' + (act ? ' data-act="' + act + '"' : '') + ' style="width:' + d + 'px;height:' + d + 'px;border-radius:' + d / 2 + 'px;background:' + bg + '">' + icon(g, gs, col, 'bold') + '</div>'; }
  function mockCover(side, r, extra) {
    return '<div class="cov" style="width:' + side + 'px;height:' + side + 'px;border-radius:' + r + 'px;' + (extra || '') + '"><i style="width:' + side * 0.36 + 'px;height:' + side * 0.36 + 'px;left:' + side * 0.44 + 'px;top:' + side * 0.2 + 'px"></i></div>';
  }
  function glare(side, r) { return '<div class="a glare" style="left:0;top:0;width:' + side + 'px;height:' + side + 'px;border-radius:' + r + 'px"></div>'; }
  function bars(w, h, hs) {
    var n = hs.length, slot = w / (2 * n - 1), out = '';
    for (var i = 0; i < n; i++) out += '<i style="left:' + i * 2 * slot + 'px;width:' + slot + 'px;height:' + h + 'px;border-radius:' + slot / 2 + 'px;--h:' + hs[i] + ';--k:' + i + '"></i>';
    return '<div class="eq" style="width:' + w + 'px;height:' + h + 'px">' + out + '</div>';
  }
  // a flowing waveform: a periodic stroke twice the window wide, slid one period on a loop (paused when idle)
  function waveLine(w, h) {
    var id = 'ndw' + (++uidN), p = w, n = 4, step = p / n, amp = [0.45, 1, 0.6, 0.85], d = 'M0 ' + h / 2;
    for (var r = 0; r < 2; r++) for (var i = 0; i < n; i++) {
      var x0 = r * p + i * step, a = amp[i] * (h / 2 - 1.2) * (i % 2 ? -1 : 1);
      d += ' Q' + (x0 + step / 2).toFixed(2) + ' ' + (h / 2 - a * 1.9).toFixed(2) + ' ' + (x0 + step).toFixed(2) + ' ' + h / 2;
    }
    return '<div class="wave" style="width:' + w + 'px;height:' + h + 'px"><svg width="' + 2 * w + '" height="' + h + '" style="overflow:visible"><defs><linearGradient id="' + id + '" x1="0" x2="' + 2 * w + '" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="' + C1 + '"/><stop offset=".5" stop-color="' + C2 + '"/><stop offset="1" stop-color="' + C1 + '"/></linearGradient></defs><path d="' + d + '" fill="none" stroke="url(#' + id + ')" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg></div>';
  }
  function batteryNum(level, fill, num) {
    var w = 27, h = 13, fw = Math.max(4.8, w * level), ink = level > 0.45 ? '#000' : T.moon;
    return '<div class="bn" style="width:' + (w + 3) + 'px;height:' + h + 'px"><svg width="' + (w + 3) + '" height="' + h + '" aria-hidden="true"><rect width="' + w + '" height="' + h + '" rx="4" fill="' + M(0.26) + '"/><rect width="' + fw + '" height="' + h + '" rx="4" fill="' + fill + '"/><path d="M' + (w + 1) + ' ' + h * 0.33 + 'C' + (w + 2.6) + ' ' + h * 0.38 + ' ' + (w + 3) + ' ' + h * 0.44 + ' ' + (w + 3) + ' ' + h / 2 + 'S' + (w + 2.6) + ' ' + h * 0.62 + ' ' + (w + 1) + ' ' + h * 0.67 + 'Z" fill="' + M(0.26) + '"/></svg><b style="width:' + w + 'px;color:' + ink + '">' + num + '</b></div>';
  }
  function ring(d, frac, col, lw, inner) {
    var r = (d - lw) / 2, c = 2 * Math.PI * r;
    return '<div class="rg" style="width:' + d + 'px;height:' + d + 'px"><svg width="' + d + '" height="' + d + '" aria-hidden="true"><circle cx="' + d / 2 + '" cy="' + d / 2 + '" r="' + r + '" fill="none" stroke="' + M(0.15) + '" stroke-width="' + lw + '"/><circle class="rf" data-l="' + (c * frac).toFixed(2) + '" data-c="' + c.toFixed(2) + '" cx="' + d / 2 + '" cy="' + d / 2 + '" r="' + r + '" fill="none" stroke="' + col + '" stroke-width="' + lw + '" stroke-linecap="round" stroke-dasharray="' + (c * frac).toFixed(2) + ' ' + c.toFixed(2) + '" transform="rotate(-90 ' + d / 2 + ' ' + d / 2 + ')"/></svg><b>' + inner + '</b></div>';
  }
  function plateN(d, tint, glyph, a) { return '<div class="pn" style="width:' + d + 'px;height:' + d + 'px;background:' + premix(tint, a || 0.22) + '">' + glyph + '</div>'; }
  function capsule(w, h, frac, fill, track, cls) { return '<div class="cap ' + (cls || '') + '" style="width:' + w + 'px;height:' + h + 'px;border-radius:' + h / 2 + 'px;background:' + track + '"><i style="background:' + fill + ';border-radius:' + h / 2 + 'px;transform:scaleX(' + frac + ')"></i></div>'; }
  function fileThumb(kind) {
    var lines = function (n) { var s = ''; for (var i = 0; i < n; i++) s += '<i style="left:6px;right:' + (i % 3 === 2 ? 14 : 6) + 'px;top:' + (8 + i * 4.2) + 'px"></i>'; return s; };
    if (kind === 'img') return '<div class="ft"><div class="ftimg"><i></i><i></i></div></div>';
    if (kind === 'zip') return '<div class="ft"><div class="ftp" style="background:#EDEBEF"><b class="zip"></b><b class="zipk"></b></div></div>';
    return '<div class="ft"><div class="ftp">' + lines(6) + '<em>PDF</em></div></div>';
  }
  function bandTitle(t, band) { return at(24, (band - 15) / 2, tx('t-label', M(0.85), t)); }

  /* ---------- open page geometry: openPill() in the mockups ---------- */
  function geo(pw, ph) { var w = Math.max(pw * SC, NW + 160 * SC), h = NH + ph * SC; return { w: w, h: h, bw: w / SC, bh: h / SC, band: NH / SC }; }
  var G = { player: geo(350, 140), home: geo(340, 86), calA: geo(372, 146), calB: geo(372, 146), shelf: geo(470, 120), ask: geo(450, 106), tools: geo(480, 114) };

  /* ---------- R2-01 option A: player ---------- */
  function vPlayer() {
    var g = G.player, by = g.band / 2, x = 134, w = g.bw - 24 - x, cx = x + w / 2, h = '';
    h += at(24, by - 7.5, icon('heart', 13, M(0.62), 'semibold'));
    h += at(g.bw - 24 - 15, by - 7.5, icon('laptopcomputer', 14, M(0.62), 'medium'));
    h += at(22, 41, mockCover(96, 23, 'box-shadow:0 5px 16px rgba(0,0,0,.32)') + glare(96, 23), 'width:96px;height:96px', 'pa-cv');
    h += at(x, 44, '<div class="nw" style="font:600 17px/22px var(--nd-f);letter-spacing:-.25px;color:' + T.moon + '">Pink Hour</div><div class="t-sub nw" style="color:' + M(0.85) + ';margin-top:1px">Moon Fields</div>', 'width:' + (w - 20) + 'px');
    h += at(x + w - 14, 50, bars(14, 11, [0.55, 1, 0.72, 0.4]), '', '');
    h += at(x, 98, '<div class="scr" style="width:' + w + 'px"><i></i></div><div class="tn times" style="width:' + w + 'px"><span>1:24</span><span>-2:17</span></div>');
    h += at(cx - 58 - 10.5, 142 - 10.5, '<div class="tp" data-act="prev">' + icon('backward.fill', 19, T.moon) + '</div>');
    h += at(cx - 15.4, 142 - 15.4, '<div class="tp pp" data-act="pp"><span class="pp-pa">' + icon('pause.fill', 28, T.moon) + '</span><span class="pp-pl">' + icon('play.fill', 28, T.moon) + '</span></div>');
    h += at(cx + 58 - 10.5, 142 - 10.5, '<div class="tp" data-act="next">' + icon('forward.fill', 19, T.moon) + '</div>');
    return h;
  }
  /* ---------- R2-02 option B: today at a glance ---------- */
  function vHome() {
    var g = G.home, by = g.band / 2, top = 50, h = '';
    h += at(24, by - 7.5, tx('t-caps', M(0.85), 'SUN 20'));
    h += at(g.bw - 24 - 34, by - 7.5, tx('t-label tn', M(0.85), '9:41', 'width:34px;text-align:right'));
    h += at(24, top, '<div class="hm-ev" data-act="cal"><div class="nw" style="font:600 17px/22px var(--nd-f);letter-spacing:-.25px;color:' + T.moon + '">Design review</div><div class="t-labelM nw" style="color:' + M(0.85) + ';margin-top:3px">10:30 – 11:15 AM · <span style="color:' + T.roseLight + ';font-weight:600">in 49 min</span></div></div>');
    h += at(g.bw - 24 - 90, top, '<div class="tn" style="font:600 17px/22px var(--nd-f);letter-spacing:-.25px;color:' + T.moon + '">84%</div>' + tx('t-labelM', M(0.62), '5h 12m left', 'margin-top:3px'), 'width:90px;text-align:right');
    return h;
  }
  /* ---------- R2-03 calendar, option A: week strip and agenda ---------- */
  function todayBtn(act) { return '<div class="tdy" data-act="' + act + '">' + icon('arrow.uturn.backward', 8.5, T.roseLight, 'bold') + '<span>Today</span></div>'; }
  function chevs(mid, act) { return '<div class="chv"' + (act ? ' data-act="' + act + '"' : '') + ' style="gap:' + (mid ? 2 : 8) + 'px">' + icon('chevron.left', 9, M(0.85), 'bold') + (mid || '') + icon('chevron.right', 9, M(0.85), 'bold') + '</div>'; }
  function weekView(picked) {
    var g = G.calA, by = g.band / 2, x0 = 24, cw = (g.bw - 48) / 7, start = picked ? 21 : 14, ini = 'MTWTFSS', busy = picked ? [21, 23, 24, 26] : [14, 15, 17, 18, 20], h = '';
    h += at(0, by - (picked ? 9 : 6), picked ? todayBtn('wk-today') : chevs('', 'wk-next'), 'width:' + (g.bw - 24) + 'px;display:flex;justify-content:flex-end');
    for (var i = 0; i < 7; i++) {
      var d = start + i, cx = x0 + i * cw + cw / 2, we = i > 4, isT = d === 20, isP = picked && d === 23;
      h += at(cx - 10, 41, '<div class="t-tiny" style="width:20px;text-align:center;color:' + (we ? M(0.62) : M(0.85)) + '">' + ini[i] + '</div>');
      var bg = isT ? T.lacyRose : isP ? M(0.22) : 'transparent', col = isT ? '#000' : we ? M(0.62) : isP ? T.moon : M(0.9);
      h += at(cx - 13, 54, '<div class="tn wd" style="background:' + bg + ';font-weight:' + (isT || isP ? 700 : 500) + ';color:' + col + '">' + d + '</div>');
      if (busy.indexOf(d) >= 0 && !isT && !isP) h += at(cx - 1.5, 83, '<div style="width:3px;height:3px;border-radius:1.5px;background:' + M(0.62) + '"></div>');
    }
    var row = function (y, t, title, col, right, now, k) {
      return at(16, y, '<div class="ag' + (now ? ' now' : '') + '" style="width:' + (g.bw - 32) + 'px"><div class="t-capS tn nw" style="width:56px;color:' + (now ? T.moon : M(0.62)) + '">' + t + '</div><div class="t-event nw" style="flex:1;color:' + col + '">' + title + '</div><div class="t-capS tn nw" style="color:' + M(0.62) + '">' + right + '</div></div>', '--i:' + k, 'ln');
    };
    if (!picked) h += row(94, 'Now', 'Standup', LEG.sky, 'until 9:45', 1, 0) + row(120, '10:30 AM', 'Design review', LEG.rose, 'in 49m', 0, 1) + row(146, '6:30 PM', 'Evening run', LEG.sun, '1h', 0, 2);
    else h += at(24, 96, tx('t-capS', M(0.62), 'WEDNESDAY · IN 3 DAYS', 'letter-spacing:.5px'), '--i:0', 'ln') + row(112, 'All day', 'Studio day', LEG.sun, '', 0, 1) + row(138, '11:00 AM', 'Call Mira', LEG.sky, '30m', 0, 2);
    return h;
  }
  function vCalA() {
    var g = G.calA, by = g.band / 2;
    return at(24, by - 7.5, tx('t-caps', M(0.85), 'DEC')) +
      '<div class="cv cv-a on" data-cv="0">' + weekView(false) + '</div><div class="cv cv-b" data-cv="1">' + weekView(true) + '</div>';
  }
  /* ---------- R2-03 calendar, option B: next up, then the month ---------- */
  var CB_BUSY = [8, 11, 15, 17, 21, 22, 23, 29], CB_GX = G.calB.bw - 24 - 140, CB_GY = 40;
  function cbPos(d) { return { x: CB_GX + (d % 7) * 20, y: CB_GY + 16 + Math.floor(d / 7) * 17 }; }
  function vCalB() {
    var g = G.calB, by = g.band / 2, h = '', x = 24, w = g.bw - 24 - 140 - 16 - 24;
    h += '<div class="cv cv-a on" data-cv="0">' + at(24, by - 7.5, tx('t-caps', M(0.85), 'SUN 20')) + '</div><div class="cv cv-b" data-cv="1">' + at(24, by - 7.5, tx('t-caps', M(0.85), 'WED 23')) + '</div>';
    h += at(0, by - 8, chevs('<div class="t-caps" style="color:' + M(0.85) + ';padding:0 4px">DEC</div>'), 'width:' + (g.bw - 21) + 'px;display:flex;justify-content:flex-end');
    'MTWTFSS'.split('').forEach(function (k, j) { h += at(CB_GX + j * 20, CB_GY, '<div class="t-tiny" style="width:20px;text-align:center;color:' + (j > 4 ? M(0.62) : M(0.85)) + '">' + k + '</div>'); });
    var t = cbPos(20);
    h += at(t.x + 1, t.y - 1.5, '', 'width:18px;height:18px;border-radius:9px;background:' + T.moon);
    var p0 = cbPos(23);
    h += at(p0.x + 1, p0.y - 1.5, '', 'width:18px;height:18px;border-radius:9px;background:' + M(0.22), 'cb-pk');
    for (var d = 1; d <= 31; d++) {
      var q = cbPos(d), we = d % 7 > 4, isT = d === 20;
      var dot = CB_BUSY.indexOf(d) >= 0 && !isT ? '<i class="a cb-dot' + (d === 23 ? ' d23' : '') + '" style="left:8.5px;top:15.5px"></i>' : '';
      h += at(q.x, q.y, '<div class="a tn cb-n' + (d === 23 ? ' n23' : '') + '" style="left:0;top:0;width:20px;text-align:center;font-weight:' + (isT ? 700 : 500) + ';color:' + (isT ? '#000' : we ? M(0.62) : M(0.9)) + '">' + d + '</div>' + dot, 'width:20px;height:16px', (d === 23 ? 'cb-hit" data-act="cb-23' : d === 20 ? 'cb-hit" data-act="cb-today' : ''));
    }
    var chip = '<div class="chip tn">in 49 min</div>';
    var hero = function (t1, l2, c) { return at(x, 40, '<div class="nw" style="font:600 17px/22px var(--nd-f);letter-spacing:-.25px;color:' + T.moon + '">' + t1 + '</div><div class="t-labelM nw" style="color:' + M(0.85) + ';margin-top:3px">' + l2 + '</div>' + (c ? '<div style="margin-top:7px">' + c + '</div>' : ''), 'width:' + w + 'px;--i:0', 'ln'); };
    var then = function (rows) { return at(x, 120, '<div class="t-tiny" style="letter-spacing:.6px;color:' + M(0.62) + '">THEN</div>' + rows.map(function (r) { return '<div class="nw" style="display:flex;gap:8px;margin-top:5px"><span class="t-capS tn" style="width:50px;color:' + M(0.62) + '">' + r[0] + '</span><span class="t-labelM" style="color:' + M(0.85) + '">' + r[1] + '</span></div>'; }).join(''), 'width:' + w + 'px;--i:1', 'ln'); };
    h += '<div class="cv cv-a on" data-cv="0">' + hero('Design review', '<span style="color:' + LEG.sky + '">Work</span> · 10:30 – 11:15 AM', chip) + then([['6:30 PM', 'Evening run'], ['8:00 PM', 'Call Mira']]) + '</div>';
    h += '<div class="cv cv-b" data-cv="1">' + hero('Studio day', '<span style="color:' + LEG.sun + '">Home</span> · All day · in 3 days', todayBtn('cb-today')) + then([['11:00 AM', 'Call Mira']]) + '</div>';
    return h;
  }
  /* ---------- R2-04 option B: one stack you carry ---------- */
  function vShelf() {
    var g = G.shelf, cy = (g.band + 8 + g.bh - 20) / 2 + 2, h = bandTitle('Shelf', g.band);
    var big = function (k) { return '<div class="big">' + fileThumb(k) + '</div>'; };
    var cards = ['zip', 'img', 'pdf', 'pdf'].map(function (k, i) { return '<div class="a sh-c sh-c' + i + '">' + big(k) + '</div>'; }).join('');
    h += at(24, cy - 38, '<div class="sh-stk" data-act="noop">' + cards + '<div class="a sh-slot"></div></div>');
    h += at(138, cy - 26,
      '<div class="sh-t sh-t0"><div class="nw sh-n" style="font:600 15px/19px var(--nd-f);letter-spacing:-.13px;color:' + T.moon + '">4 files</div><div class="t-labelM nw sh-m" style="color:' + M(0.85) + ';margin-top:3px">Brief.pdf and 3 more</div><div class="t-capS nw tn sh-s" style="color:' + M(0.62) + ';margin-top:3px">12.4 MB · added today</div></div>' +
      '<div class="sh-t sh-t1"><div class="nw" style="font:600 15px/19px var(--nd-f);letter-spacing:-.13px;color:' + T.moon + '">Release to add</div><div class="t-labelM nw" style="color:' + M(0.85) + ';margin-top:3px">Joins Brief.pdf and 3 more</div><div class="t-capS nw" style="color:' + M(0.62) + ';margin-top:3px">Drop anywhere on the pill</div></div>');
    var act = function (gl, t) { return '<div class="sh-a">' + circleBtn(gl, 34, M(0.1), T.moon, 14, 'noop') + '<div class="nw" style="font:500 9.5px/12px var(--nd-f);color:' + M(0.62) + '">' + t + '</div></div>'; };
    h += at(g.bw - 24 - 148, cy - 26, '<div class="sh-acts">' + act('airdrop', 'AirDrop') + act('square.and.arrow.up', 'Share') + act('xmark', 'Clear') + '</div>');
    return h;
  }
  /* ---------- round 1 board 07: Ask ---------- */
  function vAsk() {
    var g = G.ask, x = 24, y = g.band + 8, w = g.bw - 48, h = bandTitle('Ask', g.band);
    h += at(x, y, '<div class="ask-f" style="width:' + w + 'px"><div class="ask-m">' + icon('sparkle', 15, 'currentColor', 'semibold') + '</div><div class="nw ask-t"><span class="t-sub ask-ph" style="color:' + M(0.62) + '">Ask Claude anything…</span><span class="t-sub ask-q" style="color:' + T.moon + '"></span><i class="ask-c"></i></div><span class="t-tiny tn ask-k" style="color:' + M(0.62) + '">⌃⌥Space</span><svg class="ask-s" width="23" height="23" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="' + T.lacyRose + '"/><path d="M12 16.6V7.8M8 11.6L12 7.6L16 11.6" fill="none" stroke="#000" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></div>');
    var prov = ['Claude', 'ChatGPT', 'Perplexity', 'Gemini'];
    var apps = [['linear-gradient(' + T.inkLift + ',' + T.ink + ')', 'sparkle', T.moon, 1], ['linear-gradient(#FFFFFF,#ECE8EA)', 'bubble.left.fill', T.ink, 1], ['linear-gradient(#E9E5EC,#CFCAD3)', 'circle.hexagongrid', T.ink, 0], ['linear-gradient(#5C5960,#2F2D31)', 'waveform', T.moon, 0]];
    h += at(x, y + 54, '<div class="ask-r" style="width:' + w + 'px"><div style="display:flex">' + prov.map(function (p, i) { return '<div class="t-cap ask-p' + (i ? '' : ' on') + '">' + p + '</div>'; }).join('') + '</div><div style="display:flex;gap:10px;align-items:center;padding-right:2px">' +
      apps.map(function (a) { return '<div class="ask-i"><div style="background:' + a[0] + '">' + icon(a[1], 13, a[2], 'semibold') + '</div>' + (a[3] ? '<i></i>' : '') + '</div>'; }).join('') + '</div></div>');
    return h;
  }
  /* ---------- R2-05 option A: the tile stays, the card unfolds (grid: round 1 board 08) ---------- */
  var TOOLS = [['stopwatch.fill', 'Timer'], ['cup.and.saucer.fill', 'Keep Awake'], ['doc.on.clipboard.fill', 'Clipboard'], ['eyedropper.halffull', 'Color'], ['person.crop.square.fill', 'Mirror'], ['square.and.pencil', 'Note'], ['camera.fill', 'Screenshot']];
  var TG = (function () { var g = G.tools, y = g.band + 8, ah = g.bh - 20 - y; return { y: y, ah: ah, cy: y + ah / 2, tw: (g.bw - 48 - 24) / 7 }; })();
  var CLIPS = ['Can we move the review to Thursday afternoon? Mira is out on Wednesday.', '#EE4F96', 'Shipping 2.1 this week. Release notes are in the shared doc.'];
  function preview(w, h, r) {
    return '<div class="mir" style="width:' + w + 'px;height:' + h + 'px;border-radius:' + r + 'px"><i style="left:' + (w / 2 - h * 0.2) + 'px;top:' + h * 0.22 + 'px;width:' + h * 0.4 + 'px;height:' + h * 0.46 + 'px;border-radius:50%;background:linear-gradient(#4A434C,#2A262C)"></i><i style="left:' + (w / 2 - h * 0.55) + 'px;top:' + h * 0.68 + 'px;width:' + h * 1.1 + 'px;height:' + h * 0.7 + 'px;border-radius:50% 50% 0 0;background:linear-gradient(#433C45,#241F25)"></i><i style="left:' + w * 0.08 + 'px;top:' + h * 0.12 + 'px;width:' + w * 0.16 + 'px;height:' + h * 0.5 + 'px;border-radius:6px;background:rgba(226,180,198,.12)"></i></div>';
  }
  function vTools() {
    var g = G.tools, h = bandTitle('Tools', g.band), x = 100, w = g.bw - 24 - x, cy = TG.cy, top = TG.y + (TG.ah - 66) / 2;
    TOOLS.forEach(function (t, i) {
      var left = 24 + i * (TG.tw + 4);
      h += at(left, top, '<div class="tl-p">' + icon(t[0], 18, 'currentColor', 'medium') + '</div><div class="t-micro nw tl-l">' + t[1] + '</div>', 'width:' + TG.tw + 'px;--dx:' + (24 + (58 - TG.tw) / 2 - left) + 'px', 'tl' + (i === 1 ? ' act' : '') + '" data-act="tool" data-t="' + i);
    });
    var card = function (k, html) { return '<div class="tc" data-k="' + k + '">' + html + '</div>'; };
    // timer
    h += card(0, at(x, cy - 36, '<div class="t-clock tm-t" style="color:' + T.moon + '">7:12</div>') +
      at(x, cy + 16, '<div class="cap tm-b" style="width:188px;height:4px;border-radius:2px;background:' + M(0.15) + '"><i style="background:' + T.lacyRose + ';transform:scaleX(.72)"></i></div><div class="t-capS nw tn" style="margin-top:7px;color:' + M(0.62) + '">of 10 min · ends at 9:48</div>') +
      at(g.bw - 24 - 140, cy - 20, '<div style="display:flex;gap:10px;justify-content:flex-end">' + circleBtn('xmark', 40, M(0.1), T.moon, 14, 'noop') + circleBtn('pip.exit', 40, M(0.1), T.moon, 14, 'noop') + '<div class="cb tm-p" data-act="tpause" style="width:40px;height:40px;border-radius:20px;background:' + T.lacyRose + '"><span class="pp-pa">' + icon('pause.fill', 15, '#000', 'bold') + '</span><span class="pp-pl">' + icon('play.fill', 15, '#000', 'bold') + '</span></div></div>', 'width:140px'));
    // clipboard
    var rows = [[CLIPS[0], '2m', 1], ['#EE4F96', '14m', 0, 1], [CLIPS[2], '1h', 0]];
    h += card(2, at(x - 8, TG.y - 3, rows.map(function (r) {
      return '<div class="cl' + (r[2] ? ' hi' : '') + '" style="width:' + (w + 8) + 'px">' + (r[3] ? '<div style="width:12px;height:12px;border-radius:3.5px;background:' + T.lacyRose + ';flex:none"></div>' : icon('doc.on.doc', 11, M(0.62), 'semibold')) +
        '<div class="nw" style="flex:1;overflow:hidden;text-overflow:ellipsis;font:500 12.5px/15px var(--nd-f);color:' + (r[2] ? T.moon : M(0.85)) + '">' + r[0] + '</div>' +
        (r[2] ? '<div class="t-capS" style="display:flex;align-items:center;gap:4px;color:' + M(0.85) + '">' + icon('return', 10, M(0.85), 'bold') + 'Copy</div>' : '<div class="t-capS tn" style="color:' + M(0.62) + '">' + r[1] + '</div>') + '</div>';
    }).join('')));
    // mirror (a drawn stand-in for the camera)
    h += card(4, at(x, TG.y - 1, '<div style="position:relative">' + preview(206, 88, 16) + '<div class="a" style="right:6px;top:6px">' + circleBtn('arrow.up.left.and.arrow.down.right', 26, 'rgba(0,0,0,.45)', T.moon, 11) + '</div></div>') +
      at(x + 222, cy - 26, '<div class="t-bodyS" style="color:' + T.moon + '">Looking good</div><div class="t-labelM" style="width:' + (w - 222) + 'px;color:' + M(0.62) + ';margin-top:4px">The camera turns off when you leave this card.</div>'));
    // note
    h += card(5, at(x, TG.y + 1, '<div class="nw" style="font:600 15px/19px var(--nd-f);letter-spacing:-.13px;color:' + T.moon + '">Friday offsite</div><div class="t-body" style="color:' + M(0.85) + ';line-height:19px;margin-top:4px">Book the room for twelve<br>Send Mira the invite list<i class="caret"></i></div>') +
      at(g.bw - 24 - 60, TG.y + 2, tx('t-capS', M(0.62), 'Saved'), 'width:60px;text-align:right'));
    return h;
  }

  /* ---------- closed surfaces: ears, banners, HUD ---------- */
  function earL(le, html, top, hh) { return '<div class="ear" style="left:0;top:' + (top || 0) + 'px;width:' + le + 'px;height:' + (hh || NH) + 'px">' + html + '</div>'; }
  function earR(le, re, html, o) { o = o || {}; return '<div class="ear' + (o.start ? ' st' : '') + '" style="left:' + (le + NW) + 'px;top:0;width:' + re + 'px;height:' + NH + 'px;gap:' + (o.gap == null ? 6 : o.gap) + 'px;' + (o.pad ? 'padding:0 ' + o.pad + 'px' : '') + '">' + html + '</div>'; }
  var SURF = {
    np: { le: 41, re: 41, h: 33, r: 16.5 },
    chg: { le: 59, re: 59, h: 76, r: 24 }, pods: { le: 41, re: 132, h: 33, r: 16.5 }, focus: { le: 41, re: 80, h: 33, r: 16.5 },
    calb: { le: 59, re: 59, h: 76, r: 24 }, low: { le: 59, re: 59, h: 76, r: 24 }, huda: { le: 41, re: 76, h: 33, r: 16.5 }, hudb: { le: 62.5, re: 62.5, h: 67, r: 23 }
  };
  function sNP() {
    var s = SURF.np;
    return earL(s.le, '<div class="np-cv">' + mockCover(21, 5.5) + '</div>') +
      '<div class="ear np-r" style="left:' + (s.le + NW) + 'px;top:0;width:' + s.re + 'px;height:' + NH + 'px"><span class="np-w">' + waveLine(19, 12) + '</span><span class="np-pz">' + icon('pause.fill', 12, M(0.7), 'semibold') + '</span></div>' +
      '<div class="ear st np-pk" style="left:' + (s.le + NW) + 'px;top:0;width:164px;height:' + NH + 'px;padding:0 12px;gap:5px"><span class="t-label nw" style="color:' + T.moon + '">Pink Hour</span><span class="t-labelR nw" style="color:' + M(0.62) + ';margin-left:-1px">Moon Fields</span></div>';
  }
  function glance(s, plate, right, title, detail) {
    return earL(s.le, plate) + earR(s.le, s.re, right) +
      '<div class="a" style="left:16.5px;right:16.5px;top:' + (NH + 5) + 'px"><div class="t-bodyS nw ln" style="color:' + T.moon + ';line-height:17px;--i:0">' + title + '</div><div class="nw ln" style="font:500 11.5px/15px var(--nd-f);margin-top:2px;color:' + M(0.62) + ';--i:1">' + detail + '</div></div>';
  }
  function lineA(s, left, right) { return earL(s.le, left) + earR(s.le, s.re, right, { gap: 7, start: 1, pad: 12 }); }
  function hudGlyph(v) { return v <= 0 ? 'speaker.slash.fill' : v < 34 ? 'speaker.wave.1.fill' : v < 67 ? 'speaker.wave.2.fill' : 'speaker.wave.3.fill'; }
  var SURF_HTML = {
    np: sNP,
    chg: function () { return glance(SURF.chg, plateN(26, T.sunlit, icon('bolt.fill', 13, T.sunlit)), ring(24, 0.84, T.sunlit, 2.6, '84'), 'Charging', 'Full in 35 min'); },
    pods: function () { return lineA(SURF.pods, icon('airpods', 14, T.moon), sp('t-label', T.moon, 'AirPods Pro') + batteryNum(0.84, T.moon, '84')); },
    focus: function () { return lineA(SURF.focus, icon('moon.fill', 14, T.roseSky), sp('t-label', T.moon, 'Work') + sp('t-label', T.roseSky, 'On')); },
    calb: function () { return glance(SURF.calb, plateN(26, T.lacyRose, pal('calendar', 13, T.lacyRose)), ring(24, 0.67, T.lacyRose, 2.6, '5m'), 'Design review', '10:30 to 11:15 AM · Studio'); },
    low: function () { return glance(SURF.low, plateN(26, T.rosehip, pal('battery.25', 13, T.rosehip)), ring(24, 0.18, T.rosehip, 2.6, '18'), 'Low Battery', '18% · about 40 min left'); },
    huda: function () { var s = SURF.huda; return lineA(s, '<span class="hud-g">' + iconP('speaker.wave.2.fill', 14, T.moon, premix('#FFFBF8', 0.5)) + '</span>', capsule(26, 5, 0.5, T.moon, M(0.2), 'hud-c') + sp('t-label', T.moon, '50', '', '') .replace('class="t-label', 'class="t-label hud-v')); },
    hudb: function () {
      var s = SURF.hudb, w = NW + s.le + s.re, sw = w - 36;
      return earL(s.le, icon('airpods', 14, M(0.85), 'semibold')) + earR(s.le, s.re, sp('t-bodyS', T.moon, '60').replace('class="t-bodyS', 'class="t-bodyS hb-v')) +
        '<div class="a hb-s" data-act="slider" style="left:18px;top:' + (NH + 7) + 'px;width:' + sw + 'px"><div class="hb-f" style="width:' + (sw * 0.6) + 'px"></div><div class="hb-g">' + icon('speaker.wave.2.fill', 10, '#000', 'bold') + '</div></div>';
    }
  };
  var BANNERS = ['chg', 'pods', 'focus', 'calb', 'low', 'huda', 'hudb'];
  var BANNER_MS = { chg: 2600, pods: 2000, focus: 2000, calb: 2600, low: 2600, huda: 2600, hudb: 3600 };

  /* ---------- the demo ---------- */
  function build(root, opt) {
    var doc = root.ownerDocument || document;
    var P = [
      { id: 'player', label: 'Now Playing' }, { id: 'home', label: 'Home' }, { id: 'cal', label: 'Calendar' }, { id: 'shelf', label: 'Shelf' },
      { id: 'ask', label: 'Ask' }, { id: 'live', label: 'Live Activities', live: true }, { id: 'tools', label: 'Tools' }
    ];
    var VIEWS = { player: vPlayer, home: vHome, calA: vCalA, calB: vCalB, shelf: vShelf, ask: vAsk, tools: vTools };
    var unders = '', views = '', surfs = '';
    Object.keys(VIEWS).forEach(function (k) {
      var g = G[k];
      unders += '<div class="nd-un" data-v="' + k + '" style="left:' + (-g.w / 2) + 'px;width:' + g.w + 'px;height:' + g.h + 'px">' + (k === 'player' ? '<i class="pb" style="background:radial-gradient(circle at ' + 70 * SC + 'px ' + 90 * SC + 'px,rgba(242,92,159,.52) 0,rgba(242,92,159,.26) ' + 110 * SC + 'px,rgba(242,92,159,0) ' + 270 * SC + 'px)"></i>' : '') + '</div>';
      views += '<div class="nd-pg" data-v="' + k + '" style="left:' + (-g.w / 2) + 'px;width:' + g.w + 'px;height:' + g.h + 'px"><div class="nd-pc v-' + k + '" style="width:' + g.bw + 'px;height:' + g.bh + 'px">' + VIEWS[k]() + '</div></div>';
    });
    Object.keys(SURF_HTML).forEach(function (k) {
      var s = SURF[k];
      surfs += '<div class="nd-sf s-' + k + '" data-s="' + k + '" style="left:' + (-HALF - s.le) + 'px;width:' + (NW + s.le + s.re) + 'px;height:' + s.h + 'px">' + SURF_HTML[k]() + '</div>';
    });
    var tabsHTML = '<div class="nd-tabs" role="group" aria-label="Lacy pages"><span class="nd-ind" aria-hidden="true"></span>' + P.map(function (p, i) { return '<button type="button" data-i="' + i + '" aria-pressed="false">' + p.label + '</button>'; }).join('') + '</div>' +
      '<div class="nd-sub" role="group" aria-label="Calendar layout" hidden><span>Layout</span><button type="button" data-cv="A" aria-pressed="true">Week and agenda</button><button type="button" data-cv="B" aria-pressed="false">Next up and month</button></div>';
    root.classList.add('nd');
    root.innerHTML = '<div class="nd-stage" aria-hidden="false">' +
      '<div class="nd-pill"><div class="nd-body" tabindex="0" role="button" aria-label="Lacy pill. Click to open or close.">' +
      '<div class="nd-anchor"><div class="nd-glass"><div class="nd-gimg"></div><div class="nd-wash"></div><div class="nd-gc">' + unders + '</div><div class="nd-band"></div></div>' +
      '<div class="nd-content" aria-hidden="true">' + views + surfs + '</div></div><div class="nd-rim"></div></div></div>' +
      '<div class="nd-hw" aria-hidden="true"></div>' +
      '<div class="nd-ghost" aria-hidden="true"><div class="nd-gf">' + fileThumb('pdf') + '</div><svg class="nd-cur" width="14" height="20" viewBox="0 0 14 20"><path d="M1 1L1 16L4.6 12.6L7.2 18.6L9.6 17.6L7.1 11.8L12.2 11.8Z" fill="#000" stroke="#fff" stroke-width="1.2" stroke-linejoin="round"/></svg></div>' +
      '</div>' + (opt.tabs === false || opt.tabsEl ? '' : tabsHTML);
    if (opt.tabsEl) opt.tabsEl.innerHTML = tabsHTML;
    var tb = opt.tabsEl || root;
    var q1 = function (s, el) { return (el || root).querySelector(s); }, qa = function (s, el) { return Array.prototype.slice.call((el || root).querySelectorAll(s)); };
    var stage = q1('.nd-stage'), pill = q1('.nd-pill'), body = q1('.nd-body'), anchor = q1('.nd-anchor'), glass = q1('.nd-glass'), gc = q1('.nd-gc'), gimg = q1('.nd-gimg'), hw = q1('.nd-hw'), ghost = q1('.nd-ghost');
    var tabs = q1('.nd-tabs', tb), ind = tabs && q1('.nd-ind', tabs), sub = q1('.nd-sub', tb);
    var pgEl = {}, unEl = {}, sfEl = {};
    qa('.nd-pg').forEach(function (e) { pgEl[e.dataset.v] = e; });
    qa('.nd-un').forEach(function (e) { unEl[e.dataset.v] = e; });
    qa('.nd-sf').forEach(function (e) { sfEl[e.dataset.s] = e; });
    var screenEl = root.parentElement;

    /* ---------- environment ---------- */
    var now = function () { return (W.performance && typeof performance.now === 'function') ? performance.now() : Date.now(); };
    var raf = typeof W.requestAnimationFrame === 'function' ? function (f) { return W.requestAnimationFrame(f); } : function (f) { return setTimeout(function () { f(now()); }, 16); };
    var mq = null; try { mq = typeof W.matchMedia === 'function' ? W.matchMedia('(prefers-reduced-motion: reduce)') : null; } catch (e) { mq = null; }
    var still = !!(mq && mq.matches), visible = true;
    var hidden = function () { return !!doc.hidden; };

    /* ---------- springs: SwiftUI duration/bounce, mass 1 (motion_spec.md) ---------- */
    function spr(r, b) { var w = 2 * Math.PI / r; return { k: w * w, c: 2 * (1 - b) * w }; }
    var SP = { open: spr(0.5, 0.22), close: spr(0.36, 0), peek: spr(0.32, 0.15), lift: spr(0.3, 0.3), press: spr(0.25, 0.25), ind: spr(0.36, 0.15) };
    function mk(x, eps) { return { x: x, v: 0, t: x, k: SP.open.k, c: SP.open.c, e: eps || 0.02 }; }
    var S = { L: mk(HALF), R: mk(HALF), H: mk(NH), Rd: mk(9), sx: mk(1, 0.0004), sy: mk(1, 0.0004) };
    var HS = [{ a: mk(0, 0.002), r: mk(26), y: mk(8) }, { a: mk(0, 0.002), r: mk(3), y: mk(1.5) }];
    var I = { x: mk(0), y: mk(0), w: mk(0), h: mk(0) };
    var ALL = [S.L, S.R, S.H, S.Rd, S.sx, S.sy, HS[0].a, HS[0].r, HS[0].y, HS[1].a, HS[1].r, HS[1].y, I.x, I.y, I.w, I.h];
    var Hs = 1 / 240;
    function step(s, dt) {
      var n = Math.max(1, Math.round(dt / Hs)), h = dt / n;
      while (n--) { var a = -s.k * (s.x - s.t) - s.c * s.v; s.v += a * h; s.x += s.v * h; }
      if (Math.abs(s.x - s.t) < s.e && Math.abs(s.v) < s.e * 15) { s.x = s.t; s.v = 0; return true; }
      return false;
    }
    function to(s, t, p, instant) { s.t = t; s.k = p.k; s.c = p.c; if (instant) { s.x = t; s.v = 0; } }

    /* ---------- spring curves for CSS transitions ---------- */
    try {
      if (W.CSS && typeof CSS.supports === 'function' && CSS.supports('transition-timing-function', 'linear(0, 1)')) {
        var CURVES = { content: [0.32, 0], page: [0.36, 0.15], peek: [0.32, 0.15], lift: [0.3, 0.3], settle: [0.4, 0], press: [0.25, 0.25], level: [0.32, 0.25], card: [0.38, 0.14], close: [0.36, 0] };
        Object.keys(CURVES).forEach(function (n) {
          var p = spr(CURVES[n][0], CURVES[n][1]), x = 0, v = 0, t = 0, h = 1 / 600, D = 0;
          var sx = 0, sv = 0; // find the settle time
          for (var tt = 0; tt < 2.4; tt += h) { var a = -p.k * (sx - 1) - p.c * sv; sv += a * h; sx += sv * h; if (Math.abs(sx - 1) > 0.002 || Math.abs(sv) > 0.02) D = tt; }
          D = Math.max(0.12, D);
          var N = 32, pts = [];
          for (var k = 0; k <= N; k++) { var Tk = D * k / N; while (t < Tk) { var a2 = -p.k * (x - 1) - p.c * v; v += a2 * h; x += v * h; t += h; } pts.push(+x.toFixed(4)); }
          pts[N] = 1;
          root.style.setProperty('--nd-e-' + n, 'linear(' + pts.join(',') + ')');
          root.style.setProperty('--nd-d-' + n, D.toFixed(3) + 's');
        });
      }
    } catch (e) { }

    /* ---------- layout: the stage is drawn in pt and scaled to the screen ---------- */
    var DW = 820, SH = 512, k = 1, cx = 410;
    function fit() {
      var w = root.clientWidth || 0, h = (screenEl && screenEl.clientHeight) || 0;
      if (!w) w = 820;
      var f = Math.min(1, Math.max(0, (w - 350) / 630));
      DW = 520 + 300 * f; k = w / DW; cx = DW / 2;
      SH = h ? h / k : DW * 0.625;
      stage.style.width = DW + 'px'; stage.style.height = SH + 'px'; stage.style.transform = 'scale(' + k.toFixed(4) + ')';
      glass.style.left = -cx + 'px'; glass.style.width = DW + 'px'; glass.style.height = SH + 'px';
      gc.style.left = cx + 'px';
      gimg.style.top = (-48 / k) + 'px'; gimg.style.height = (SH + 96 / k) + 'px';
      hw.style.left = (cx - HALF) + 'px';
      if (screenEl && screenEl.style) screenEl.style.setProperty('--nd-k', k.toFixed(4));
      menuFit();
      applyAll();
      if (curTab >= 0) moveInd(curTab, true);
    }
    // menu bar titles that would sit under the pill's left ear are hidden
    function menuFit() {
      var mb = screenEl && screenEl.querySelector ? screenEl.querySelector('.menubar .mb-l') : null;
      if (!mb) return;
      var items = Array.prototype.slice.call(mb.children), lim = (cx - HALF - 41 - 12) * k;
      items.forEach(function (e) { e.style.display = ''; });
      var sr = root.getBoundingClientRect(), sx = sr.width && root.offsetWidth ? sr.width / root.offsetWidth : 1;
      items.forEach(function (e, i) {
        if (!i) return;
        var r = e.getBoundingClientRect();
        if (r.width && (r.right - sr.left) / sx > lim) e.style.display = 'none';
      });
    }

    /* ---------- paint ---------- */
    var lastPill = '', lastSh = '';
    function applyAll() {
      var L = S.L.x, R = S.R.x, H = Math.max(0, S.H.x), r = Math.max(0, Math.min(S.Rd.x, H / 2, (L + R) / 2));
      var left = cx - L, wd = Math.max(0, L + R);
      body.style.left = left.toFixed(2) + 'px'; body.style.width = wd.toFixed(2) + 'px'; body.style.height = H.toFixed(2) + 'px';
      body.style.borderRadius = '0 0 ' + r.toFixed(2) + 'px ' + r.toFixed(2) + 'px';
      anchor.style.left = L.toFixed(2) + 'px';
      var ps = 'scale(' + S.sx.x.toFixed(4) + ',' + S.sy.x.toFixed(4) + ')';
      if (ps !== lastPill) { pill.style.transform = ps; lastPill = ps; }
      pill.style.transformOrigin = cx + 'px 0';
      // halos: two static-per-state shadows on the plain body (blur = r, as the mockups' haloSVG), riding the shape spring
      var sh = [];
      for (var i = 0; i < 2; i++) { var hh = HS[i], a = Math.max(0, hh.a.x); if (a >= 0.003) sh.push('0 ' + hh.y.x.toFixed(2) + 'px ' + Math.max(0, hh.r.x).toFixed(2) + 'px rgba(0,0,0,' + a.toFixed(3) + ')'); }
      var shs = sh.join(',') || 'none';
      if (shs !== lastSh) { body.style.boxShadow = shs; lastSh = shs; }
      if (ind) { ind.style.width = Math.max(0, I.w.x).toFixed(2) + 'px'; ind.style.height = Math.max(0, I.h.x).toFixed(2) + 'px'; ind.style.transform = 'translate(' + I.x.x.toFixed(2) + 'px,' + I.y.x.toFixed(2) + 'px)'; }
    }
    var running = false, last = 0;
    function frame(t) {
      var tt = typeof t === 'number' && t > 0 ? t : now();
      var dt = Math.min(1 / 30, Math.max(0, (tt - last) / 1000)); last = tt;
      var done = true;
      for (var i = 0; i < ALL.length; i++) { var s = ALL[i]; if (s.x !== s.t || s.v !== 0) { if (!step(s, dt || 1 / 60)) done = false; } }
      applyAll();
      if (done) { running = false; return; }
      raf(frame);
    }
    function kick() { if (running) return; running = true; last = now(); raf(frame); }

    /* ---------- state ---------- */
    var curTab = -1;      // pressed tab, -1 closed
    var view = null;      // open page id, or null when closed
    var surf = 'np';      // closed surface: 'np', a banner, or null (rest)
    var npPeek = false, playing = true, lift = 0, pressed = false, dropTarget = false, calVar = 'A';

    function shapeNow() {
      if (view) { var g = G[view], e = g.w / 2 - HALF; return { le: e, re: e, h: g.h, r: 30 }; }
      var b = surf ? SURF[surf] : { le: 0, re: 0, h: NH, r: 9 };
      b = { le: b.le, re: (surf === 'np' && npPeek) ? 164 : b.re, h: b.h, r: b.r };
      if (lift && (surf === null || (surf === 'np' && !npPeek))) {
        if (!surf) b = lift === 1 ? { le: 3, re: 3, h: 36, r: 12 } : { le: 8, re: 8, h: 40, r: 16 }; // R2-11 A: 185 x 36 r12, 195 x 40 r16
        else b = lift === 1 ? { le: b.le + 3, re: b.re + 3, h: b.h + 3, r: b.r } : { le: b.le + 8, re: b.re + 8, h: b.h + 7, r: b.r + 3.5 };
      }
      return b;
    }
    function retarget(kind, instant) {
      var s = shapeNow(), L = HALF + s.le, R = HALF + s.re;
      var grow = (L + R) * s.h > (S.L.t + S.R.t) * S.H.t + 0.5;
      // growing uses the given spring (open by default), shrinking always closes (S1 / S2); lift and press are their own
      var p = (kind === 'lift' || kind === 'press') ? SP[kind] : grow ? (SP[kind] || SP.open) : SP.close, inst = instant || still;
      to(S.L, L, p, inst); to(S.R, R, p, inst); to(S.H, s.h, p, inst); to(S.Rd, s.r, p, inst);
      // halos ride the shape (02 section 7): open, hover lift, press
      var h0 = [0, 26, 8], h1 = [0, 3, 1.5];
      if (view) h0 = [0.34, 26, 8];
      else if (pressed) { h0 = [0.16, 14, 5]; h1 = [0.34, 2, 1]; }
      else if (lift === 2 && (surf === null || (surf === 'np' && !npPeek))) { h0 = [0.22, 26, 10]; h1 = [0.3, 3, 1.5]; }
      [h0, h1].forEach(function (v, i) { to(HS[i].a, v[0], p, inst); to(HS[i].r, v[1], p, inst); to(HS[i].y, v[2], p, inst); });
      var sx = pressed ? 0.975 : dropTarget ? 1.015 : 1, sy = pressed ? 0.93 : dropTarget ? 1.015 : 1;
      var pp = pressed ? SP.press : dropTarget ? SP.lift : (S.sx.t !== 1 ? SP.press : p);
      to(S.sx, sx, pp, inst); to(S.sy, sy, pp, inst);
      if (inst) applyAll(); else kick();
    }

    /* content in and out (S12 / S13 / S15): classes plus a per-element start offset */
    function reflow(el) { return el && el.offsetWidth; }
    function enter(el, from) {
      if (!el) return;
      el.classList.remove('on');
      el.style.setProperty('--px', (from && from.x || 0) + 'px'); el.style.setProperty('--ps', from && from.s != null ? from.s : 0.92);
      el.classList.add('pre'); reflow(el); el.classList.remove('pre'); el.classList.add('on');
    }
    function leave(el, toX) {
      if (!el || !el.classList.contains('on')) return;
      el.style.setProperty('--px', (toX || 0) + 'px'); el.style.setProperty('--ps', toX ? 1 : 0.96);
      el.classList.remove('on');
    }
    function setRings(el) {
      qa('.rf', el).forEach(function (c) {
        var l = c.getAttribute('data-l'), cc = c.getAttribute('data-c');
        c.classList.add('pre'); c.style.strokeDasharray = '0 ' + cc;
        if (c.getBoundingClientRect) c.getBoundingClientRect();
        c.classList.remove('pre'); c.style.strokeDasharray = l + ' ' + cc;
      });
    }
    var ORDER = ['player', 'home', 'calA', 'calB', 'shelf', 'ask', 'tools'];
    function setView(v, instant) {
      var prev = view; view = v;
      root.classList.toggle('open', !!v);
      if (v) {
        root.classList.remove('banner');
        if (prev && prev !== v) {
          var dir = ORDER.indexOf(v) > ORDER.indexOf(prev) ? 1 : -1;
          root.style.setProperty('--nd-b', '0ms'); root.style.setProperty('--nd-pt', 'var(--nd-d-page,.36s) var(--nd-e-page,cubic-bezier(.3,1.15,.4,1))');
          leave(pgEl[prev], -40 * dir); enter(pgEl[v], { x: 40 * dir, s: 1 });
        } else if (!prev) {
          root.style.setProperty('--nd-b', '70ms'); root.style.setProperty('--nd-pt', 'var(--nd-d-content,.32s) var(--nd-e-content,ease-out)');
          enter(pgEl[v], { s: 0.92 });
        }
        Object.keys(unEl).forEach(function (k2) { unEl[k2].classList.toggle('on', k2 === v); });
        if (surf) { leave(sfEl[surf]); }
      } else {
        if (prev) leave(pgEl[prev]);
        Object.keys(unEl).forEach(function (k2) { unEl[k2].classList.remove('on'); });
      }
      if (instant) root.classList.add('inst'); else root.classList.remove('inst');
    }
    function setSurf(sid, instant) {
      var prev = surf; surf = sid;
      if (prev && prev !== sid) leave(sfEl[prev]);
      if (sid && !view && !sfEl[sid].classList.contains('on')) { enter(sfEl[sid], { s: 1 }); setRings(sfEl[sid]); }
      root.classList.toggle('banner', !!sid && sid !== 'np');
      void instant;
    }

    /* ---------- scene timers (cleared when the page changes) ---------- */
    var scene = [];
    function later(f, ms) { var id = setTimeout(function () { scene.splice(scene.indexOf(id), 1); try { f(); } catch (e) { } }, ms); scene.push(id); return id; }
    function clearScene() { scene.forEach(clearTimeout); scene = []; stopTick(); stopType(); resetShelf(); setPeek(false, true); }

    /* ---------- player and the closed ears ---------- */
    var TOTAL = 221, el = 84, tick = null;
    var scrub = q1('.v-player .scr i'), tms = qa('.v-player .times span');
    var fmt = function (s) { return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
    function paintScrub() { if (scrub) scrub.style.transform = 'scaleX(' + (el / TOTAL).toFixed(4) + ')'; if (tms[0]) tms[0].textContent = fmt(el); if (tms[1]) tms[1].textContent = '-' + fmt(TOTAL - el); }
    function startTick() { stopTick(); if (!playing) return; tick = setInterval(function () { if (!visible || hidden()) return; el = el + 1 >= TOTAL ? 0 : el + 1; paintScrub(); }, 1000); }
    function stopTick() { clearInterval(tick); tick = null; clearInterval(tmTick); tmTick = null; }
    function setPlaying(on) {
      playing = on; root.classList.toggle('paused', !on);
      if (view === 'player') { if (on) startTick(); else stopTick(); }
    }
    function setPeek(on, quiet) {
      if (npPeek === on) return; npPeek = on;
      root.classList.toggle('np-peek', on);
      if (!quiet && !view && surf === 'np') retarget(on ? 'peek' : 'close');
    }

    /* ---------- Home and Calendar ---------- */
    function setCalView(which, picked) {
      var pg = pgEl[which]; if (!pg) return;
      var a = q1('.cv-a', pg) ? qa('.cv-a', pg) : [], b = qa('.cv-b', pg);
      var dir = picked ? 1 : -1, isA = which === 'calA';
      (picked ? a : b).forEach(function (e) { leave(e, isA ? -24 * dir : 0); });
      (picked ? b : a).forEach(function (e) { enter(e, { x: isA ? 24 * dir : 0, s: 1 }); });
      pg.classList.toggle('picked', !!picked);
    }

    /* ---------- Shelf (R2-04 B): a file dragged over the pill, then dropped on the stack ---------- */
    var shelfN = 4;
    function resetShelf() {
      var pg = pgEl.shelf; if (!pg) return;
      pg.classList.remove('target', 'dropped'); dropTarget = false; root.classList.remove('rim', 'ghosting', 'ghost-in', 'ghost-drop');
      shelfN = 4; var n = q1('.sh-n', pg), m = q1('.sh-m', pg), s = q1('.sh-s', pg);
      if (n) n.textContent = '4 files'; if (m) m.textContent = 'Brief.pdf and 3 more'; if (s) s.textContent = '12.4 MB · added today';
    }
    function shelfScene() {
      var pg = pgEl.shelf, g = G.shelf;
      ghost.style.setProperty('--gx0', (cx + g.w / 2 + 60) + 'px'); ghost.style.setProperty('--gy0', (g.h + 110) + 'px');
      ghost.style.setProperty('--gx1', (cx - g.w / 2 + 56) + 'px'); ghost.style.setProperty('--gy1', (NH + 26) + 'px');
      later(function () { root.classList.add('ghosting'); reflow(ghost); root.classList.add('ghost-in'); }, 900);
      later(function () { pg.classList.add('target'); dropTarget = true; root.classList.add('rim'); retarget('lift'); }, 1750);
      later(function () {
        root.classList.add('ghost-drop'); pg.classList.remove('target'); pg.classList.add('dropped'); dropTarget = false; root.classList.remove('rim'); retarget('lift');
        shelfN = 5; var n = q1('.sh-n', pg), m = q1('.sh-m', pg), s = q1('.sh-s', pg);
        if (n) n.textContent = '5 files'; if (m) m.textContent = 'Brief.pdf and 4 more'; if (s) s.textContent = 'Added today';
      }, 3100);
      later(function () { root.classList.remove('ghosting', 'ghost-in', 'ghost-drop'); }, 3600);
    }

    /* ---------- Ask: focus, then the question types in ---------- */
    var typeT = null, Q = 'why is the sky so pink today';
    var askPg = pgEl.ask, askQ = askPg && q1('.ask-q', askPg);
    function stopType() { clearTimeout(typeT); typeT = null; if (askPg) askPg.classList.remove('focus', 'typing', 'sent'); if (askQ) askQ.textContent = ''; }
    function typeAsk() {
      stopType(); if (!askQ) return;
      if (still) { askPg.classList.add('focus', 'typing', 'sent'); askQ.textContent = Q; return; }
      later(function () {
        askPg.classList.add('focus');
        var n = 0;
        var t1 = function () { n++; askPg.classList.add('typing'); askQ.textContent = Q.slice(0, n); if (n < Q.length) typeT = setTimeout(t1, Q[n - 1] === ' ' ? 80 : 32 + Math.random() * 38); else askPg.classList.add('sent'); };
        typeT = setTimeout(t1, 380);
      }, 360);
    }

    /* ---------- Tools (R2-05 A) ---------- */
    var toolsPg = pgEl.tools, tmLeft = 432, tmRun = true, tmTick = null;
    var tmT = toolsPg && q1('.tm-t', toolsPg), tmB = toolsPg && q1('.tm-b i', toolsPg);
    function paintTimer() { if (tmT) tmT.textContent = fmt(tmLeft); if (tmB) tmB.style.transform = 'scaleX(' + (tmLeft / 600).toFixed(4) + ')'; }
    function openTool(i) {
      if (!toolsPg) return;
      var card = q1('.tc[data-k="' + i + '"]', toolsPg);
      if (!card) { // tools without a card: Keep Awake toggles, the others answer the press
        var t = q1('.tl[data-t="' + i + '"]', toolsPg);
        if (i === 1 && t) t.classList.toggle('act');
        if (t) { t.classList.remove('tap'); reflow(t); t.classList.add('tap'); }
        return;
      }
      toolsPg.classList.add('carded'); toolsPg.dataset.k = i;
      qa('.tl', toolsPg).forEach(function (t2) { t2.classList.toggle('held', +t2.dataset.t === i); });
      qa('.tc', toolsPg).forEach(function (c) { c.classList.toggle('on', c === card); });
      if (i === 0) { tmRun = true; toolsPg.classList.remove('tm-paused'); paintTimer(); clearInterval(tmTick); tmTick = setInterval(function () { if (!visible || hidden() || !tmRun) return; tmLeft = tmLeft > 1 ? tmLeft - 1 : 600; paintTimer(); }, 1000); }
    }
    function toolsBack() {
      if (!toolsPg) return;
      toolsPg.classList.remove('carded'); qa('.tl', toolsPg).forEach(function (t2) { t2.classList.remove('held'); }); qa('.tc', toolsPg).forEach(function (c) { c.classList.remove('on'); });
      clearInterval(tmTick); tmTick = null;
    }

    /* ---------- Live Activities: banners, then the HUD ---------- */
    var bIdx = 0, bHold = false, hudLevel = 60, hudT = null;
    var hudA = sfEl.huda, hudB = sfEl.hudb;
    function paintHudA(v) {
      if (!hudA) return;
      var c = q1('.hud-c i', hudA), n = q1('.hud-v', hudA), gl = q1('.hud-g', hudA);
      if (c) c.style.transform = 'scaleX(' + (v / 100) + ')'; if (n) n.textContent = String(v);
      if (gl) gl.innerHTML = iconP(hudGlyph(v), 14, T.moon, premix('#FFFBF8', 0.5));
    }
    function paintHudB(v, dragging) {
      if (!hudB) return;
      var s = q1('.hb-s', hudB), f = q1('.hb-f', hudB), n = q1('.hb-v', hudB), gl = q1('.hb-g', hudB);
      var sw = parseFloat(s.style.width) || 268, fw = v > 0 ? Math.max(28, sw * v / 100) : 0;
      hudB.classList.toggle('drag', !!dragging);
      f.style.width = fw.toFixed(1) + 'px';
      n.textContent = v > 0 ? String(v) : 'Muted'; n.style.color = v > 0 ? T.moon : M(0.62);
      var g2 = hudGlyph(v), key = g2 + (v > 0);
      if (gl.dataset.g !== key) { gl.dataset.g = key; gl.innerHTML = icon(g2, 10, v > 0 ? '#000' : M(0.62), 'bold'); }
    }
    function showBanner(i) {
      bIdx = i; var id = BANNERS[i];
      setSurf(id); retarget(SURF[id].h > NH ? 'open' : 'peek');
      clearTimeout(hudT);
      if (id === 'huda') { paintHudA(50); hudT = later(function () { paintHudA(55); later(function () { paintHudA(60); }, 380); }, 650); }
      if (id === 'hudb') paintHudB(hudLevel);
    }
    function liveScene(loop) {
      showBanner(0);
      var t = 0;
      BANNERS.forEach(function (id, i) {
        if (i) later(function () { if (!bHold) showBanner(i); }, t);
        t += BANNER_MS[id];
      });
      if (loop) later(function () { if (!bHold) liveScene(true); }, t);
      return t;
    }

    /* ---------- tab indicator ---------- */
    function moveInd(i, instant) {
      if (!ind || !tabs) return;
      var b = i >= 0 && tabs.querySelector('button[data-i="' + i + '"]');
      if (!b) { ind.classList.remove('on'); return; }
      var w = b.offsetWidth, h = b.offsetHeight; if (!w) return;
      tabs.classList.add('has-ind');
      var first = !ind.classList.contains('on'), tg = { x: b.offsetLeft, y: b.offsetTop, w: w, h: h };
      for (var kk in tg) to(I[kk], tg[kk], SP.ind, instant || still || first);
      ind.classList.add('on'); applyAll(); if (!(instant || still || first)) kick();
    }
    function pressTabs(i) {
      qa('.nd-tabs button', tb).forEach(function (b) { b.setAttribute('aria-pressed', String(+b.dataset.i === i)); });
      if (sub) { sub.hidden = i !== 2; qa('button', sub).forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.cv === calVar)); }); }
    }

    /* ---------- show a tab ---------- */
    function show(i, o) {
      o = o || {};
      var p = P[i]; if (!p) return;
      clearScene(); bHold = false;
      curTab = i; pressTabs(i); moveInd(i, o.instant);
      lift = 0; pressed = false;
      if (p.live) {
        setView(null); surf = null;
        Object.keys(sfEl).forEach(function (k2) { leave(sfEl[k2]); });
        liveScene(!o.auto);
      } else {
        var v = p.id === 'cal' ? 'cal' + calVar : p.id;
        if (v === 'calA' || v === 'calB') setCalView(v, false);
        if (v === 'tools') toolsBack();
        setView(v, o.instant);
        retarget(null, o.instant);
        if (v === 'player') { paintScrub(); if (playing) startTick(); if (o.auto) { later(function () { setPlaying(false); }, 1800); later(function () { setPlaying(true); }, 3000); } }
        if (v === 'shelf') shelfScene();
        if (v === 'ask') typeAsk();
        if (v === 'tools' && o.auto) later(function () { openTool(0); }, 1300);
      }
      if (opt.onChange) opt.onChange(i);
    }
    function close(o) {
      o = o || {};
      clearScene(); curTab = -1; pressTabs(-1); moveInd(-1);
      setView(null);
      Object.keys(sfEl).forEach(function (k2) { if (k2 !== 'np' || o.rest) leave(sfEl[k2]); });
      surf = null; setSurf(o.rest ? null : 'np');
      retarget(null, o.instant);
      if (o.peek) { later(function () { setPeek(true); }, 600); later(function () { setPeek(false); }, 3600); }
      if (opt.onChange) opt.onChange(-1);
    }
    function setCal(which, fromUser) {
      calVar = which; pressTabs(curTab);
      if (curTab === 2 && view) { var v = 'cal' + which; setCalView(v, false); setView(v); retarget(null); }
      void fromUser;
    }

    /* ---------- auto-cycle until the visitor interacts ---------- */
    var autoT = null, autoOn = false;
    var STEPS = [
      { d: 2600, f: function () { close({ rest: true }); } },            // rest: exactly the notch; the pointer lifts it
      { d: 3900, f: function () { close({ peek: true }); } },            // a track starts: the ears, then the peek
      { d: 4200, f: function () { calVar = 'A'; show(0, { auto: 1 }); } },
      { d: 3400, f: function () { show(1, { auto: 1 }); } },
      { d: 3400, f: function () { calVar = 'A'; show(2, { auto: 1 }); } },
      { d: 3400, f: function () { setCal('B'); } },
      { d: 4400, f: function () { show(3, { auto: 1 }); } },
      { d: 4300, f: function () { show(4, { auto: 1 }); } },
      { d: 0, f: function () { show(5, { auto: 1 }); } },
      { d: 4800, f: function () { show(6, { auto: 1 }); } }
    ];
    STEPS[8].d = BANNERS.reduce(function (a, id) { return a + BANNER_MS[id]; }, 0);
    var stepI = 0;
    function runStep() {
      autoT = null; if (!autoOn) return;
      if (!visible || hidden()) { autoT = setTimeout(runStep, 900); return; }
      var s = STEPS[stepI]; stepI = (stepI + 1) % STEPS.length;
      try { s.f(); } catch (e) { }
      autoT = setTimeout(runStep, s.d);
    }
    function stopAuto() { autoOn = false; clearTimeout(autoT); autoT = null; }

    /* ---------- input ---------- */
    function act(name, t) {
      stopAuto();
      if (name === 'pp') { setPlaying(!playing); return; }
      if (name === 'cal') { calVar = calVar || 'A'; show(2); return; }
      if (name === 'wk-next') { setCalView('calA', true); return; }
      if (name === 'wk-today') { setCalView('calA', false); return; }
      if (name === 'cb-23') { pgEl.calB.classList.contains('picked') || setCalView('calB', true); return; }
      if (name === 'cb-today') { if (pgEl.calB.classList.contains('picked')) setCalView('calB', false); return; }
      if (name === 'tool') { var i = +t.dataset.t; if (toolsPg.classList.contains('carded') && +toolsPg.dataset.k === i) toolsBack(); else if (!toolsPg.classList.contains('carded')) openTool(i); return; }
      if (name === 'tpause') { tmRun = !tmRun; toolsPg.classList.toggle('tm-paused', !tmRun); return; }
    }
    body.addEventListener('click', function (e) {
      var t = e.target && e.target.closest ? e.target.closest('[data-act]') : null;
      if (t && body.contains(t)) {
        var a = t.getAttribute('data-act'); e.stopPropagation();
        if (a === 'slider') return;
        if (a !== 'noop') act(a, t); else stopAuto();
        return;
      }
      stopAuto();
      if (view) close(); else show(0);
    });
    body.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); stopAuto(); if (view) close(); else show(0); return; }
      if (surf === 'hudb' && !view && (e.key === 'ArrowRight' || e.key === 'ArrowLeft' || e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
        e.preventDefault(); stopAuto(); bHold = true; clearScene(); bHold = true;
        hudLevel = Math.max(0, Math.min(100, hudLevel + ((e.key === 'ArrowRight' || e.key === 'ArrowUp') ? 5 : -5))); paintHudB(hudLevel);
      }
    });
    // press (R2-11 A): 0.975 x 0.93 anchored top, then open
    body.addEventListener('pointerdown', function (e) {
      if (e.target && e.target.closest && e.target.closest('[data-act="slider"]')) return;
      if (view || (surf && surf !== 'np')) return;
      pressed = true; retarget('press');
    });
    var release = function () { if (!pressed) return; pressed = false; if (!view) retarget('lift'); };
    body.addEventListener('pointerup', release); body.addEventListener('pointercancel', release); body.addEventListener('pointerleave', release);
    // HUD B slider: drag with the mouse
    if (hudB) {
      var sl = q1('.hb-s', hudB), dragging = false;
      var setFrom = function (e) { var r = sl.getBoundingClientRect(); if (!r.width) return; var f = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)); hudLevel = Math.round(f * 100); paintHudB(hudLevel, true); };
      sl.addEventListener('pointerdown', function (e) {
        e.stopPropagation(); e.preventDefault && e.preventDefault(); stopAuto(); clearScene(); bHold = true; dragging = true;
        try { sl.setPointerCapture(e.pointerId); } catch (er) { }
        setFrom(e);
      });
      sl.addEventListener('pointermove', function (e) { if (dragging) setFrom(e); });
      var end = function () { if (!dragging) return; dragging = false; paintHudB(hudLevel, false); };
      sl.addEventListener('pointerup', end); sl.addEventListener('pointercancel', end);
    }
    // approach and hover lift: the pointer near the closed pill (passive, reads only on move)
    if (screenEl && screenEl.addEventListener) {
      var onMove = function (e) {
        if (view || !(surf === null || surf === 'np') || npPeek) { if (lift) { lift = 0; } return; }
        var rr = root.getBoundingClientRect(); if (!rr.width) return;
        var f = DW / rr.width, x = (e.clientX - rr.left) * f, y = (e.clientY - rr.top) * f;
        var s = surf ? SURF[surf] : { le: 0, re: 0, h: NH }, L = cx - HALF - s.le, R = cx + HALF + s.re;
        var nl = (x > L - 4 && x < R + 4 && y < s.h + 8) ? 2 : (x > L - 70 && x < R + 70 && y < s.h + 60) ? 1 : 0;
        if (nl !== lift) { lift = nl; retarget(nl > 0 ? (nl === 2 ? 'lift' : 'open') : 'close'); }
      };
      screenEl.addEventListener('pointermove', onMove, { passive: true });
      screenEl.addEventListener('pointerleave', function () { if (lift) { lift = 0; if (!view) retarget('close'); } }, { passive: true });
    }
    qa('.nd-tabs button', tb).forEach(function (b) { b.addEventListener('click', function () { stopAuto(); show(+b.dataset.i); }); });
    if (sub) qa('button', sub).forEach(function (b) { b.addEventListener('click', function () { stopAuto(); setCal(b.dataset.cv, true); }); });

    /* ---------- watchers ---------- */
    if (typeof W.ResizeObserver === 'function') { try { var ro = new ResizeObserver(fit); ro.observe(root); if (tabs && !root.contains(tabs)) ro.observe(tabs); } catch (e) { } }
    W.addEventListener('resize', fit);
    if (typeof W.IntersectionObserver === 'function') { try { new IntersectionObserver(function (es) { es.forEach(function (e) { visible = e.isIntersecting; root.classList.toggle('nd-off', !visible); }); }).observe(root); } catch (e) { } }
    if (doc.fonts && doc.fonts.ready && typeof doc.fonts.ready.then === 'function') doc.fonts.ready.then(function () { menuFit(); if (curTab >= 0) moveInd(curTab, true); }, function () { });
    if (mq) {
      var onMq = function () { still = !!mq.matches; root.classList.toggle('still', still); if (still) { stopAuto(); for (var i = 0; i < ALL.length; i++) { ALL[i].x = ALL[i].t; ALL[i].v = 0; } applyAll(); } };
      if (typeof mq.addEventListener === 'function') mq.addEventListener('change', onMq); else if (typeof mq.addListener === 'function') mq.addListener(onMq);
    }
    root.classList.toggle('still', still);

    /* ---------- start: the closed notch with now playing ears, then the tour ---------- */
    fit(); paintScrub(); paintTimer(); paintHudB(hudLevel);
    if (still) { show(0, { instant: true }); }
    else {
      close({ instant: true, rest: true });
      if (opt.auto !== false) { autoOn = true; stepI = 1; autoT = setTimeout(runStep, 1800); }
    }
    return { show: function (i) { stopAuto(); show(i); }, close: function (o) { stopAuto(); close(o); }, pages: P, icon: icon, isOpen: function () { return !!view; } };
  }

  W.LacyNotch = function (root, opt) {
    try { return build(root, opt || {}); } catch (e) {
      try { console.error('LacyNotch', e); } catch (er) { }
      return { show: function () { }, close: function () { }, pages: [], icon: icon, isOpen: function () { return false; } };
    }
  };
  W.LacyNotch.icon = icon;
})();
