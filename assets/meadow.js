/* Lacy: the meadow that carries the page. three.js 0.170 (import map in index.html).
   story.js writes window.LacyDay and this file draws it:
     t        0..1 the day (0 first light, .67 pink hour, .92 night, 1 morning again)
     cam      0..1 the flight through the opening to the moon
     intro    0..1 the moon rising out of the opening when the page loads
     low      0..1 the quiet part: the camera sits down in the grass (-1: it doesn't)
     frames   how many frames have been drawn
     song     true while the player is open: the moon pulses and the wind picks up
     vel      0..1.6 a gust from fast scrolling, fades by itself
     visible  false while the page covers the meadow: nothing is drawn
   It draws only while something moves, then rests at 0 frames a second.
   No WebGL, or a lost context: html.live is missing and the CSS picture stays. */
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

/* ------------------------------------------------------------------ */
/* World (units are about a metre)                                    */
/* ------------------------------------------------------------------ */

const WORLD = {
  eye: 0.9,        // camera height at the start, above the field
  crest: 30,       // distance from the start camera to the crest line
  rise: 7.5,       // the meadow rises to the crest over this distance
  fall: 5,         // and falls away behind it over this
  top: 4.8,        // crest height
  drop: -9,        // where the far side falls to (sky below)
  // the opening, from the a's counter (258 x 144 units, bottom radius 72, shoulder fillet 21):
  // 1 unit = 6.1 / 258 (depth set a touch deeper than 144 so the projected U reads 258:144)
  halfW: 3.05,
  depth: 3.6,
  cornerR: 1.8,
  shoulderR: 0.5,
  moon: { x: 0, y: 6.3, z: -75, r: 1.77 },
  horizonNdc: -0.2  // crest line sits at 60% of the screen height at the start
};
const FLOOR = WORLD.top - WORLD.depth;   // 1.2, above the eye: from the start the cut's floor is never seen

const TAU = Math.PI * 2;
const DEG = Math.PI / 180;

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function sstep(e0, e1, x) { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); }

function topY(x) { return WORLD.top + 0.15 * Math.sin(0.21 * x + 1.3) * sstep(7, 14, Math.abs(x)); }
function undulate(x, z) {
  return 0.09 * Math.sin(0.37 * x + 0.2) * Math.sin(0.29 * z + 0.4) + 0.05 * Math.sin(0.13 * x - 0.7) * Math.cos(0.17 * z);
}

/** Meadow height before the opening is cut. */
function ridgeY(x, z) {
  const r = -z, a = WORLD.crest - WORLD.rise;
  const und = undulate(x, z) * (1 + 1.4 * sstep(6, 13, r)) * (1 - sstep(a - 2.5, a, r));
  if (r <= a) return und;
  const T = topY(x);
  if (r <= WORLD.crest) { const t = (r - a) / WORLD.rise; return T * t * t * (3 - 2 * t); }
  const t = Math.min(1, (r - WORLD.crest) / WORLD.fall);
  return T + (WORLD.drop - T) * t * t * (3 - 2 * t);
}

/** The opening's profile across x: round-bottomed U with rounded shoulders. Infinity outside it. */
function notchY(x) {
  const ax = Math.abs(x), hw = WORLD.halfW, cr = WORLD.cornerR, sr = WORLD.shoulderR;
  if (ax <= hw - cr) return FLOOR;
  if (ax <= hw) { const u = ax - (hw - cr); return FLOOR + cr - Math.sqrt(Math.max(0, cr * cr - u * u)); }
  if (ax <= hw + sr) { const u = hw + sr - ax; return WORLD.top - sr + Math.sqrt(Math.max(0, sr * sr - u * u)); }
  return Infinity;
}

function terrainY(x, z) { return Math.min(ridgeY(x, z), notchY(x)); }

/* the skyline seen from the start camera, as the tangent of its elevation per screen column
   (x / distance). Blades are kept below it so the opening reads as the brand shape. */
const SKY_TAN = 0.24, SKY_N = 961;
let skyTable = null;
function skylineTable() {
  if (skyTable) return skyTable;
  skyTable = new Float32Array(SKY_N);
  for (let i = 0; i < SKY_N; i++) {
    const sx = -SKY_TAN + (2 * SKY_TAN * i) / (SKY_N - 1);
    let e = -Infinity;
    for (let r = 18; r <= 40; r += 0.05) {
      const ee = (terrainY(sx * r, -r) - WORLD.eye) / r;
      if (ee > e) e = ee;
    }
    skyTable[i] = e;
  }
  return skyTable;
}
/** Lowest skyline elevation over screen columns [a, b]; Infinity outside the table. */
function skylineMin(a, b) {
  const t = skylineTable();
  const i0 = Math.floor(((a + SKY_TAN) / (2 * SKY_TAN)) * (SKY_N - 1));
  const i1 = Math.ceil(((b + SKY_TAN) / (2 * SKY_TAN)) * (SKY_N - 1));
  if (i1 < 0 || i0 > SKY_N - 1) return Infinity;
  let e = Infinity;
  for (let i = Math.max(0, i0); i <= Math.min(SKY_N - 1, i1); i++) if (t[i] < e) e = t[i];
  return e;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* smooth value noise, for patches of taller, paler and drier grass */
function h2(x, y) { let n = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; }
function noise2(x, y) {
  const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
  const a = h2(i, j), b = h2(i + 1, j), c = h2(i, j + 1), d = h2(i + 1, j + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
/** The tuft a blade belongs to: blades of one tuft lean the same way and share a height and a tone. */
function tuft(x, z, size, out) {
  const cx = Math.floor(x / size), cz = Math.floor(z / size); let best = 9e9;
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
    const gx = cx + i, gz = cz + j, px = (gx + 0.15 + 0.7 * h2(gx, gz)) * size, pz = (gz + 0.15 + 0.7 * h2(gx + 91, gz - 37)) * size;
    const d = (px - x) * (px - x) + (pz - z) * (pz - z);
    if (d < best) { best = d; out.x = px; out.z = pz; out.a = h2(gx - 17, gz + 53); out.b = h2(gx + 29, gz + 11); }
  }
  out.d = Math.sqrt(best) / size; return out;
}

/** Grass. near: long curved blades and seed heads close to the camera. Otherwise the field, the slope and the crest.
    Blades never poke into the opening as seen from the start. Any first part of the list is an even thinning of it. */
function makeBlades(count, halfK, near) {
  const rnd = mulberry32(near ? 7 : 19), c = {};
  const root = new Float32Array(count * 3), param = new Float32Array(count * 4), look = new Float32Array(count * 4);
  const a = WORLD.crest - WORLD.rise, crestE = (WORLD.top - WORLD.eye) / WORLD.crest;
  let n = 0, guard = 0;
  while (n < count && guard < count * 8) {
    guard++;
    const wall = !near && rnd() < 0.11, slope = wall || (!near && rnd() < 0.56);
    let r = near ? 2.3 + 9.7 * rnd() : slope ? a - 0.8 + rnd() * (WORLD.crest + 1.6 - (a - 0.8)) : 9.5 + rnd() * (a - 9.5);
    let x = (rnd() * 2 - 1) * (r * halfK + (near ? 1.2 : 2.6)), y;
    if (wall) {   // the inside of the opening: up the round foot, the sides and the shoulders
      const cr = WORLD.cornerR, sr = WORLD.shoulderR, s = rnd() * 4.92, sg = rnd() < 0.5 ? -1 : 1; r = a - 0.4 + rnd() * (WORLD.crest + 1.4 - a);
      if (s < 2.83) { const q = s / cr; x = WORLD.halfW - cr + cr * Math.sin(q); y = FLOOR + cr - cr * Math.cos(q); }
      else if (s < 4.13) { x = WORLD.halfW; y = FLOOR + cr + s - 2.83; }
      else { const q = (s - 4.13) / sr; x = WORLD.halfW + sr - sr * Math.cos(q); y = WORLD.top - sr + sr * Math.sin(q); }
      x *= sg; if (ridgeY(x, -r) < y) continue;
    } else y = terrainY(x, -r);
    const z = -r;
    if (y < WORLD.drop + 1) continue;
    tuft(x, z, near ? 0.26 : slope ? 0.5 : 0.55, c);
    const patch = noise2(x * 0.16 + 40, z * 0.22 + 9), fine = noise2(x * 0.9 - 7, z * 0.9 + 31), seed = rnd();
    let h = (near ? 0.33 : slope ? 0.24 : 0.26) * (0.62 + 0.75 * c.a + 0.5 * patch) * (0.72 + 0.56 * rnd()) * (1.12 - 0.42 * c.d);
    if (near) h *= 1 + 1.25 * Math.pow(noise2(x * 0.42 + 17, z * 0.5 + 2), 3) * sstep(3.2, 5, r);
    const w = 0.7 + 0.6 * rnd();
    let dry = clamp((noise2(x * 0.33 + 3, z * 0.4 - 20) - 0.5) * 0.55 + (rnd() - 0.86) * 1.9, 0, 1);
    let bend = 0.28 + 0.5 * rnd() + 0.22 * c.b, head = 0;
    if (near && r > 3.2 && rnd() < 0.008) { head = 1; h = 0.52 + rnd() * 0.3; dry = 0.75 + 0.25 * rnd(); bend = 0.16 + 0.22 * rnd(); }
    // lean out of the tuft's middle, a little along the prevailing wind, never quite the same twice
    let angle = Math.atan2(z - c.z, x - c.x) * 0.55 + c.b * TAU * 0.35 + (rnd() - 0.5) * (near ? 2.0 : 2.7);
    if (wall) { angle = (x > 0 ? Math.PI : 0) + (rnd() - 0.5) * 2.2; bend = 0.55 + 0.45 * rnd(); h *= 0.85; }
    if (r > 15 && Math.abs(x / r) < SKY_TAN) {
      const lean = (bend * 0.75 + 0.22) * h, e = skylineMin((x - lean) / r, (x + lean) / r);
      if (e < crestE - 0.004) {   // short in the opening at the start, full height once the flight begins
        const low = clamp(WORLD.eye + (e + 0.0006) * r - y, 0, h); head = -(h - low); h = low;
      }
    }
    root[n * 3] = x; root[n * 3 + 1] = y - 0.015; root[n * 3 + 2] = z;
    param[n * 4] = h; param[n * 4 + 1] = w; param[n * 4 + 2] = angle; param[n * 4 + 3] = seed;
    look[n * 4] = bend; look[n * 4 + 1] = clamp(0.5 * c.a + 0.35 * patch + 0.3 * fine - 0.08, 0, 1); look[n * 4 + 2] = dry; look[n * 4 + 3] = head;
    n++;
  }
  return { root, param, look, count: n };
}
/** One blade, seg pieces tall: x is the side (-1..1), y runs up the blade. */
function bladeGeometry(seg, b) {
  const p = [], q = [], g = new THREE.InstancedBufferGeometry();
  for (let i = 0; i < seg; i++) p.push(-1, i / seg, 0, 1, i / seg, 0);
  p.push(0, 1, 0);
  for (let i = 0; i < seg - 1; i++) { const a = i * 2; q.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  q.push(seg * 2 - 2, seg * 2 - 1, seg * 2);
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(q);
  g.setAttribute('aRoot', new THREE.InstancedBufferAttribute(b.root.subarray(0, b.count * 3), 3));
  g.setAttribute('aParam', new THREE.InstancedBufferAttribute(b.param.subarray(0, b.count * 4), 4));
  g.setAttribute('aLook', new THREE.InstancedBufferAttribute(b.look.subarray(0, b.count * 4), 4));
  g.instanceCount = b.count; return g;
}

/** Ground: a height field, dense where the opening and the crest need detail. */
function makeGroundGeometry(dense) {
  const xs = [];
  const dx = dense ? 0.025 : 0.04;
  const inner = WORLD.halfW + 1.4;
  for (let x = -inner; x <= inner + 1e-6; x += dx) xs.push(x);
  let step = dx * 2, x = inner;
  const right = [];
  while (x < 72) { x += step; step = Math.min(step * 1.12, 2.5); right.push(x); }
  const left = right.map((v) => -v).reverse();
  const X = left.concat(xs, right);

  const Z = [];
  const a = WORLD.crest - WORLD.rise;
  const r0 = a - 1.5, r1 = WORLD.crest + WORLD.fall + 0.6;
  const dz = dense ? 0.09 : 0.13;
  for (let r = -4; r < r0; r += 0.35) Z.push(-r);
  for (let r = r0; r <= r1 + 1e-6; r += dz) Z.push(-r);

  const nx = X.length, nz = Z.length;
  const pos = new Float32Array(nx * nz * 3);
  let k = 0;
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      pos[k++] = X[i]; pos[k++] = terrainY(X[i], Z[j]); pos[k++] = Z[j];
    }
  }
  const idx = new Uint32Array((nx - 1) * (nz - 1) * 6);
  k = 0;
  for (let j = 0; j < nz - 1; j++) {
    for (let i = 0; i < nx - 1; i++) {
      const p = j * nx + i, q = p + nx;
      // rows run toward -z, so this winding faces up
      idx[k++] = p; idx[k++] = p + 1; idx[k++] = q;
      idx[k++] = p + 1; idx[k++] = q + 1; idx[k++] = q;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeVertexNormals();
  return g;
}

/* ------------------------------------------------------------------ */
/* Camera path                                                        */
/* ------------------------------------------------------------------ */

function monotoneCubic(xs, ys) {
  const n = xs.length, d = [], m = new Array(n);
  for (let i = 0; i < n - 1; i++) d[i] = (ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]);
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = 0; m[i + 1] = 0; continue; }
    const al = m[i] / d[i], be = m[i + 1] / d[i], s = al * al + be * be;
    if (s > 9) { const t = 3 / Math.sqrt(s); m[i] = t * al * d[i]; m[i + 1] = t * be * d[i]; }
  }
  return function (x) {
    x = clamp(x, xs[0], xs[n - 1]);
    let i = 0;
    while (i < n - 2 && x > xs[i + 1]) i++;
    const h = xs[i + 1] - xs[i], t = (x - xs[i]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * m[i] +
      (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h * m[i + 1];
  };
}

function makePath() {
  const M = WORLD.moon;
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, WORLD.eye, 0),
    new THREE.Vector3(0, 1.6, -14),
    new THREE.Vector3(0, 2.3, -26.6),   // the lip of the opening (its floor is 1.2)
    new THREE.Vector3(0, 2.75, -31.5),  // through it
    new THREE.Vector3(0, 5.0, -52),
    new THREE.Vector3(M.x, M.y, M.z + 6.5)  // the moon nearly fills the view
  ], false, 'centripetal');
  curve.arcLengthDivisions = 600;
  // scroll progress -> distance along the path: slow at the start, slower again at the lip, fast to the moon
  const along = monotoneCubic([0, 0.45, 0.7, 0.92, 1], [0, 0.19, 0.42, 0.93, 1]);
  return { curve, along };
}

/** Field of view and start pitch for a given aspect, so the composition holds on any screen. */
function framing(aspect) {
  const vfov = Math.max(36 * DEG, 2 * Math.atan(Math.tan(16 * DEG) / Math.max(aspect, 0.2)));
  const crestElev = Math.atan((WORLD.top - WORLD.eye) / WORLD.crest);
  const pitch = crestElev - Math.atan(WORLD.horizonNdc * Math.tan(vfov / 2));
  return { vfov, pitch };
}

/* ------------------------------------------------------------------ */
/* Shaders (three.js ShaderMaterial conventions, WebGL2)              */
/* ------------------------------------------------------------------ */

const NOISE = /* glsl */`
float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
`;

const SKY_VERT = /* glsl */`
varying vec3 vDir;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vDir = wp.xyz - cameraPosition;
  gl_Position = projectionMatrix * viewMatrix * wp;
  gl_Position.z = gl_Position.w * 0.99999;
}
`;

const SKY_FRAG = /* glsl */`
uniform vec3 uD0; uniform vec3 uD1; uniform vec3 uD2; uniform vec3 uD3; uniform vec3 uD4; uniform vec3 uD5;
uniform vec3 uN0; uniform vec3 uN1; uniform vec3 uN2; uniform vec3 uN3; uniform vec3 uN4; uniform vec3 uN5;
uniform vec3 uDeepDay;
uniform vec3 uDeepNight;
uniform vec3 uGlowDay;
uniform vec3 uGlowNight;
uniform vec3 uGlowDir;
uniform float uNight;
uniform float uDeep;
varying vec3 vDir;

vec3 ramp(float e, vec3 c0, vec3 c1, vec3 c2, vec3 c3, vec3 c4, vec3 c5) {
  // stops: -0.25 below the crest, 0.02 the opening's foot, 0.12 the crest, 0.28, 0.46 top of screen, 1.0 zenith
  vec3 c = c0;
  c = mix(c, c1, smoothstep(-0.25, 0.02, e));
  c = mix(c, c2, smoothstep(0.02, 0.12, e));
  c = mix(c, c3, smoothstep(0.12, 0.28, e));
  c = mix(c, c4, smoothstep(0.28, 0.46, e));
  c = mix(c, c5, smoothstep(0.46, 1.0, e));
  return c;
}

void main() {
  vec3 dir = normalize(vDir);
  float e = dir.y;
  vec3 day = ramp(e, uD0, uD1, uD2, uD3, uD4, uD5);
  vec3 night = ramp(e, uN0, uN1, uN2, uN3, uN4, uN5);
  vec3 col = mix(day, night, uNight);
  // deeper back to rose as the camera goes through the opening, most below the horizon
  float deepAmt = uDeep * (0.35 + 0.45 * (1.0 - smoothstep(-0.2, 0.3, e)));
  col = mix(col, mix(uDeepDay, uDeepNight, uNight), deepAmt);
  // the haze glows a little behind the opening
  float g = max(dot(dir, uGlowDir), 0.0);
  float glow = pow(g, 60.0) * 0.20 + pow(g, 8.0) * 0.05;
  col += mix(uGlowDay, uGlowNight, uNight) * glow;
  gl_FragColor = vec4(col, 1.0);
}
`;

const GROUND_VERT = /* glsl */`
uniform float uFogDensity;
uniform float uFogMax;
varying vec3 vW;
varying vec3 vN;
varying float vFog;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vW = wp.xyz;
  vN = normal;
  vec4 mv = viewMatrix * wp;
  gl_Position = projectionMatrix * mv;
  vFog = uFogMax * (1.0 - exp(mv.z * uFogDensity));
}
`;

const GROUND_FRAG = /* glsl */`
uniform vec3 uMoss;
uniform vec3 uMeadow;
uniform vec3 uSunlit;
uniform vec3 uFogCol;
uniform vec3 uNightTint;
varying vec3 vW;
varying vec3 vN;
varying float vFog;
${NOISE}
void main() {
  // what shows between the blades: shaded stems and thatch, never a flat colour
  float n = vnoise(vW.xz * 0.16 + 4.0) * 0.6 + vnoise(vW.xz * 0.9 + 7.0) * 0.4;
  float th = vnoise(vec2(vW.x * 26.0, vW.y * 5.0 + vW.z * 7.0)) * 0.6 + vnoise(vec2(vW.x * 61.0, vW.y * 11.0 + vW.z * 15.0)) * 0.4;
  vec3 col = mix(uMoss * 0.30, uMeadow * 0.52, smoothstep(0.25, 0.85, th) * (0.45 + 0.55 * n));
  // the cut faces of the opening: earth, with fine roots hanging in it
  float steep = 1.0 - clamp(normalize(vN).y, 0.0, 1.0);
  float roots = vnoise(vec2(vW.z * 24.0 + vW.x * 9.0, vW.y * 3.0)) * 0.6 + vnoise(vec2(vW.z * 7.0, vW.y * 8.0)) * 0.4;
  col = mix(col, mix(uMoss * vec3(0.34, 0.27, 0.30), uMeadow * vec3(0.52, 0.42, 0.42), smoothstep(0.35, 0.8, roots)), smoothstep(0.62, 0.9, steep));
  col *= uNightTint;
  col = mix(col, uFogCol, vFog);
  gl_FragColor = vec4(col, 1.0);
}
`;

const GRASS_VERT = /* glsl */`
attribute vec3 aRoot;
attribute vec4 aParam;   // height, half width, the way it leans, seed
attribute vec4 aLook;    // how far it bends, tone, how dry, seed head
uniform float uTime;
uniform float uWind;
uniform float uThick;
uniform float uGrow;
uniform vec3 uPtr;
uniform float uPtrAmt;
uniform float uPtrRad;
uniform float uFogDensity;
uniform float uFogMax;
varying float vT;
varying float vSide;
varying float vFog;
varying float vGust;
varying vec3 vN;
varying vec3 vP;
varying vec4 vLook;
varying float vSeed;
${NOISE}
void main() {
  float t = position.y, h = aParam.x + max(-aLook.w, 0.0) * uGrow, seed = aParam.w;
  vec2 dir = vec2(cos(aParam.z), sin(aParam.z));
  // wind: slow gusts roll over the hill, each blade shivers in them (at rest the pose holds)
  float roll = vnoise(aRoot.xz * 0.21 + vec2(-uTime * 0.62, uTime * 0.18));
  float gust = smoothstep(0.28, 0.85, roll) * uWind;
  float shiver = sin(uTime * (2.1 + seed * 1.7) + seed * 40.0 + aRoot.x * 1.3) * (0.05 + 0.09 * gust);
  vec2 lean = dir * aLook.x * 0.72 + vec2(0.86, 0.22) * (0.30 * gust + shiver);
  // the pointer parts the grass
  vec2 d = aRoot.xz - uPtr.xz;
  float dist = length(d), push = uPtrAmt * (1.0 - smoothstep(0.0, uPtrRad, dist));
  lean += d / max(dist, 0.0001) * push * 1.5;
  float l = length(lean); lean *= min(1.0, 0.93 / max(l, 0.0001)); l = min(l, 0.93);
  // a curved blade of constant length: root, a stiff middle, a tip that droops
  float up = sqrt(1.0 - l * l);
  vec3 p1 = vec3(lean.x * 0.22, 0.30 + 0.34 * up, lean.y * 0.22) * h;
  vec3 p2 = vec3(lean.x, up, lean.y) * h;
  vec3 c = 2.0 * t * (1.0 - t) * p1 + t * t * p2;
  vec3 tan3 = normalize(2.0 * (1.0 - t) * p1 + 2.0 * t * (p2 - p1) + vec3(0.0, 0.0001, 0.0));
  // the flat side: across the lean, turned part of the way to the camera so no blade thins out to nothing
  vec3 view = normalize(cameraPosition - aRoot);
  vec3 side = normalize(vec3(-dir.y, 0.0, dir.x) + vec3(0.0001));
  vec3 cam = normalize(cross(view, vec3(0.0, 1.0, 0.0)));
  side = normalize(mix(side, cam * (dot(side, cam) < 0.0 ? -1.0 : 1.0), 0.55));
  float w = (0.62 + 0.75 * t - 1.37 * t * t * t);                                   // narrow foot, widest below the middle, fine tip
  float stem = 0.36 + 0.62 * smoothstep(0.55, 0.80, t) * (1.0 - smoothstep(0.86, 1.0, t));   // a seed head on a thin stem
  w = mix(w, stem, max(aLook.w, 0.0)) * aParam.y * uThick;
  // about a pixel or two wide wherever it stands, and finer as the camera comes near
  w *= (0.0032 + 0.00062 * mix(length(aRoot.xz), length(cameraPosition - aRoot), 0.5)) * smoothstep(0.0, 0.16, h);
  // nothing right against the lens
  float clear = smoothstep(0.45, 1.0, length(cameraPosition - aRoot)); c *= clear; w *= clear;
  vec3 wp = aRoot + c + side * position.x * w;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  gl_Position = projectionMatrix * mv;
  vFog = uFogMax * (1.0 - exp(mv.z * uFogDensity));
  vN = normalize(cross(side, tan3)) ; vN *= dot(vN, view) < 0.0 ? -1.0 : 1.0;
  vN = normalize(vN + side * position.x * 0.75);                                    // rounded, not a flat strip
  vT = t; vSide = position.x; vP = wp; vLook = aLook; vSeed = seed; vGust = gust;
}
`;

const GRASS_FRAG = /* glsl */`
uniform vec3 uMoss;
uniform vec3 uMeadow;
uniform vec3 uSunlit;
uniform vec3 uFogCol;
uniform vec3 uNightTint;
uniform vec3 uSun;       // where the light stands
uniform vec3 uSkyTop;    // the colour of the sky overhead, which fills the shade
uniform float uTime;
varying float vT;
varying float vSide;
varying float vFog;
varying float vGust;
varying vec3 vN;
varying vec3 vP;
varying vec4 vLook;
varying float vSeed;
${NOISE}
void main() {
  float tone = vLook.y, dry = vLook.z;
  // the blade's own colour: moss to fresh green, a few drying to straw from the tip down
  vec3 col = mix(uMoss * 0.92, uMeadow, tone);
  col = mix(col, uSunlit * vec3(0.98, 1.04, 0.86), 0.55 * vT * (0.35 + 0.65 * tone));
  float hue = fract(vSeed * 17.31) - 0.5;
  col *= vec3(0.96 + 0.20 * hue, 1.03, 0.96 - 0.30 * hue) * (0.80 + 0.40 * fract(vSeed * 7.13));
  vec3 straw = mix(uSunlit, uFogCol, 0.34) * vec3(1.0, 0.99, 0.72);
  col = mix(col, straw, clamp(dry * (0.18 + 0.95 * vT * vT), 0.0, 0.85));
  col *= 1.0 - 0.16 * (1.0 - smoothstep(0.0, 0.22, abs(vSide)));                     // the fold down the middle
  vec3 N = normalize(vN), V = normalize(cameraPosition - vP), L = normalize(uSun - vP);
  // clouds' shadows drift over the hill
  float cloud = smoothstep(0.30, 0.66, vnoise(vP.xz * 0.085 + vec2(-uTime * 0.045, 3.0)) * 0.7 + vnoise(vP.xz * 0.24 + 11.0) * 0.3);
  float sun = mix(0.46, 1.06, cloud);
  // shade gathers at the foot, deeper where the tuft is thick
  float ao = mix(0.20, 1.0, smoothstep(0.02, 0.74, vT)) ; ao *= 0.62 + 0.56 * tone;
  float dif = clamp(dot(N, L) * 0.55 + 0.45, 0.0, 1.0);
  float fillUp = 0.5 + 0.5 * N.y;
  float through = pow(clamp(dot(-V, L) * 0.5 + 0.5, 0.0, 1.0), 3.0) * smoothstep(0.25, 1.0, vT);   // light glowing through the tips
  float sheen = pow(clamp(dot(N, normalize(L + V)), 0.0, 1.0), 22.0) * vT;
  vec3 light = vec3(1.0, 0.965, 0.90) * dif * sun * 1.55 + uSkyTop * vec3(0.92, 1.08, 0.98) * (0.26 + 0.30 * fillUp);
  vec3 lit = col * light * ao;
  lit += col * vec3(0.98, 1.06, 0.46) * through * ao * sun * 1.15;
  lit += (vec3(1.0, 0.95, 0.92) * 0.075 + 0.05 * vGust) * sheen * sun;
  lit *= 1.0 + 0.10 * vGust * vT;
  lit *= mix(0.80, 1.22, smoothstep(0.3, 5.0, vP.y)) * mix(0.62, 1.0, smoothstep(2.5, 9.0, -vP.z));   // brighter up by the light, deeper at our feet
  lit *= uNightTint;
  gl_FragColor = vec4(mix(lit, uFogCol, vFog), 1.0);
}
`;

const MOON_VERT = /* glsl */`
uniform vec3 uCenter;
uniform float uR;
varying vec2 vUv;
void main() {
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  float size = uR * 9.0;
  vec3 wp = uCenter + (right * position.x + up * position.y) * size;
  vUv = position.xy * 9.0;   // in moon radii, -4.5..4.5
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}
`;

const MOON_FRAG = /* glsl */`
uniform vec3 uMoon;
uniform vec3 uGlow;
uniform float uBoost;
uniform float uGlowAmt;
varying vec2 vUv;
${NOISE}
void main() {
  float d = length(vUv);
  float aa = max(fwidth(d) * 1.5, 0.004);
  float disc = 1.0 - smoothstep(1.0 - aa, 1.0 + aa, d);
  float m = vnoise(vUv * 2.3 + 3.1) * 0.6 + vnoise(vUv * 5.0 + 1.7) * 0.4;
  float shade = 1.0 - 0.09 * smoothstep(0.5, 0.78, m);
  shade *= 1.0 - 0.06 * d * d;
  vec3 col = uMoon * uBoost * shade * disc;
  float halo = uGlowAmt * exp(-max(d - 1.0, 0.0) * 1.4) * (1.0 - disc) * (1.0 - smoothstep(3.2, 4.5, d));
  col += uGlow * halo;
  float alpha = disc + halo * 0.25;
  gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
}
`;

const DUST_VERT = /* glsl */`
attribute float aSize;
attribute float aSeed;
uniform float uTime;
uniform float uPx;
uniform float uFocus;
uniform float uMaxPx;
uniform vec3 uRayO;
uniform vec3 uRayD;
uniform float uPush;
uniform float uBlink;
varying float vAlpha;
varying float vSoft;
void main() {
  vec3 p = position;
  float ph = aSeed * 6.2832 + uTime * 0.35;
  p += vec3(sin(ph), sin(ph * 1.3 + 1.7) * 0.6, cos(ph * 0.9)) * 0.35;
  // nudged gently away from the pointer's line of sight
  vec3 w = p - uRayO;
  float along = max(dot(w, uRayD), 0.0);
  vec3 off = p - (uRayO + uRayD * along);
  float dd = length(off);
  float rad = 0.8 + along * 0.05;
  p += off / max(dd, 0.001) * uPush * (1.0 - smoothstep(0.0, rad, dd)) * 0.5;
  vec4 mv = viewMatrix * vec4(p, 1.0);
  float depth = max(-mv.z, 0.05);
  float blur = clamp(abs(depth - uFocus) / uFocus, 0.0, 1.0);
  gl_PointSize = clamp(aSize * uPx / depth * (1.0 + blur * 1.8), 1.0, uMaxPx);
  vSoft = blur;
  vAlpha = mix(0.6, 0.2, blur) * smoothstep(0.25, 1.2, depth) * (1.0 - smoothstep(45.0, 80.0, depth));
  vAlpha *= mix(1.0, 0.12 + 1.7 * pow(0.5 + 0.5 * sin(uTime * (0.9 + aSeed * 1.6) + aSeed * 40.0), 6.0), uBlink);
  gl_Position = projectionMatrix * mv;
}
`;

const DUST_FRAG = /* glsl */`
uniform vec3 uDust;
varying float vAlpha;
varying float vSoft;
void main() {
  vec2 c = gl_PointCoord * 2.0 - 1.0;
  float r2 = dot(c, c);
  if (r2 > 1.0) discard;
  float hard = 1.0 - smoothstep(0.35, 1.0, r2);
  float soft = (1.0 - r2) * (1.0 - r2);
  float a = mix(hard, soft, vSoft) * vAlpha;
  gl_FragColor = vec4(uDust * a, a);
}
`;

const BUBBLE_VERT = /* glsl */`
varying vec3 vN;
varying vec3 vV;
varying vec3 vObj;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vN = normalize(mat3(modelMatrix) * normal);
  vV = cameraPosition - wp.xyz;
  vObj = position;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const BUBBLE_FRAG = /* glsl */`
uniform vec3 uIriA;
uniform vec3 uIriB;
uniform vec3 uIriC;
uniform vec3 uLight;
uniform float uNight;
uniform float uSeed;
uniform float uFade;
varying vec3 vN;
varying vec3 vV;
varying vec3 vObj;
void main() {
  vec3 N = normalize(vN);
  vec3 V = normalize(vV);
  float f = 1.0 - clamp(abs(dot(N, V)), 0.0, 1.0);
  float rim = pow(f, 2.6);
  float band = fract(f * 1.7 + vObj.y * 0.35 + uSeed);
  vec3 lo = mix(uIriA, uIriB, clamp(band * 2.0, 0.0, 1.0));
  vec3 hi = mix(uIriB, uIriC, clamp(band * 2.0 - 1.0, 0.0, 1.0));
  vec3 film = mix(lo, hi, step(0.5, band));
  vec3 R = reflect(-V, N);
  float spec = pow(max(dot(R, uLight), 0.0), 80.0);
  float spec2 = pow(max(dot(R, normalize(uLight * vec3(-1.0, -0.4, 1.0))), 0.0), 30.0) * 0.3;
  vec3 col = film * rim * mix(1.1, 0.5, uNight) + vec3(spec * 1.6 + spec2) * mix(1.0, 0.7, uNight);
  float a = clamp(rim * 0.7 + spec + spec2, 0.0, 1.0) * uFade;
  gl_FragColor = vec4(col * uFade, a);
}
`;

const FINAL_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
    uRes: { value: new THREE.Vector2(1, 1) },
    uSeed: { value: 0 },
    uGrain: { value: 0.03 },
    uCA: { value: 1.0 },
    uVig: { value: 0.1 },
    tLiquid: { value: null },
    uLiquid: { value: 0 }
  },
  vertexShader: /* glsl */`
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`,
  fragmentShader: /* glsl */`
uniform sampler2D tDiffuse;
uniform vec2 uRes;
uniform float uSeed;
uniform float uGrain;
uniform float uCA;
uniform float uVig;
uniform sampler2D tLiquid;
uniform float uLiquid;
varying vec2 vUv;
float h12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
vec3 toSRGB(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  vec3 lo = c * 12.92;
  vec3 hi = 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055;
  return mix(lo, hi, step(vec3(0.0031308), c));
}
void main() {
  vec2 c = vUv - 0.5;
  vec2 dir = c * 2.0;
  float k = dot(dir, dir) * 0.5;               // 0 at the centre, about 1 in the corners
  vec2 off = dir * k * uCA / uRes;             // about 1 px of colour split at the edges
  // liquid: the cursor's trail bends the picture like water, with a colour fringe along it
  vec2 lv = vec2(0.0);
  if (uLiquid > 0.5) lv = texture2D(tLiquid, vUv).xy;
  float lm = length(lv);
  vec2 uv = vUv - lv * 0.055;
  vec2 loff = off + lv * 0.012;
  vec3 col;
  col.r = texture2D(tDiffuse, uv + loff).r;
  col.g = texture2D(tDiffuse, uv).g;
  col.b = texture2D(tDiffuse, uv - loff).b;
  col += vec3(1.0, 0.96, 0.98) * smoothstep(0.15, 1.2, lm) * 0.05;   // a faint sheen on the ripple
  col = toSRGB(col);
  float vig = smoothstep(0.4, 1.05, length(c * vec2(1.0, 0.82)) * 1.6);
  col *= 1.0 - uVig * vig;
  vec2 px = vUv * uRes;
  float g = h12(px + uSeed * 97.0) - 0.5;
  col += g * uGrain * (1.0 - 0.6 * dot(col, vec3(0.333)));
  col += (h12(px.yx + 13.7) - 0.5) / 255.0;
  gl_FragColor = vec4(col, 1.0);
}
`
};

function lin(hex) { const c = new THREE.Color(hex); return new THREE.Vector3(c.r, c.g, c.b); }
/* sky colours from below the crest to the zenith. Kit colours; night is the live site's night. */
const SKIES = [
  { t: 0.00, s: ['#E2B4C6', '#ECC6D0', '#F7E3DF', '#EECCD6', '#E2B4C6', '#DDAEC1'], fog: '#EECCD6', g: [1.02, 1.04, 0.98], n: 0 },
  { t: 0.18, s: ['#E2B4C6', '#ECC6D0', '#F7E3DF', '#ECC6D0', '#E2B4C6', '#DBA6BB'], fog: '#EECCD6', g: [1.10, 1.14, 1.00], n: 0 },
  { t: 0.44, s: ['#E2B4C6', '#EECCD6', '#FFFBF8', '#F7E3DF', '#EECCD6', '#E2B4C6'], fog: '#F7E3DF', g: [1.20, 1.24, 1.06], n: 0 },
  { t: 0.66, s: ['#C98AA5', '#DBA6BB', '#F7E3DF', '#DBA6BB', '#CF90AB', '#B96F90'], fog: '#DBA6BB', g: [1.02, 0.94, 0.86], n: 0.12 },
  { t: 0.88, s: ['#3E2C38', '#664A5A', '#5A4552', '#33282F', '#1E1A20', '#17151A'], fog: '#33292F', g: [0.32, 0.32, 0.40], n: 1 },
  { t: 0.94, s: ['#3E2C38', '#664A5A', '#5A4552', '#33282F', '#1E1A20', '#17151A'], fog: '#33292F', g: [0.32, 0.32, 0.40], n: 1 },
  { t: 1.00, s: ['#E2B4C6', '#ECC6D0', '#F7E3DF', '#EECCD6', '#E2B4C6', '#DDAEC1'], fog: '#F2DADF', g: [1.0, 1.0, 1.0], n: 0 }
].map((k) => ({ t: k.t, s: k.s.map(lin), fog: lin(k.fog), g: new THREE.Vector3(...k.g), n: k.n }));

function startDay(canvas) {
  const D = window.LacyDay, mm = (q) => matchMedia(q).matches;
  const reduced = mm('(prefers-reduced-motion: reduce)');
  const fine = mm('(hover: hover) and (pointer: fine)');
  const small = Math.min(innerWidth, innerHeight) < 600;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  let bad = false;
  renderer.debug.onShaderError = (gl, p, v, f) => { bad = true; console.error('shader', gl.getShaderInfoLog(v), gl.getShaderInfoLog(f)); };
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
  const v3 = () => new THREE.Vector3();
  const U = {
    uNight: { value: 0 }, uTime: { value: 0 }, uWind: { value: 1 }, uFogCol: { value: v3() }, uFogDensity: { value: 0.016 }, uFogMax: { value: 0.13 },
    uNightTint: { value: v3() }, uMoss: { value: lin('#5A6931') }, uMeadow: { value: lin('#86964A') }, uSunlit: { value: lin('#9CA855') },
    uPtr: { value: new THREE.Vector3(0, 0, 999) }, uPtrAmt: { value: 0 }, uPtrRad: { value: 1.5 }, uThick: { value: 1 }, uGrow: { value: 0 }, uSun: { value: v3() }, uSkyTop: { value: v3() }
  };
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(36, 1, 0.06, 900);
  camera.rotation.order = 'YXZ';
  const zero = { value: 0 };
  const skyU = { uNight: zero, uDeep: zero, uGlowDir: { value: new THREE.Vector3(0, 0.07, -1).normalize() }, uDeepDay: { value: v3() }, uDeepNight: { value: v3() }, uGlowDay: { value: lin('#FFFBF8') }, uGlowNight: { value: v3() } };
  for (let i = 0; i < 6; i++) { skyU['uD' + i] = { value: v3() }; skyU['uN' + i] = { value: v3() }; }
  const mk = (geo, mat, order) => { const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = order || 0; scene.add(m); return m; };
  const sky = mk(new THREE.SphereGeometry(500, 48, 24), new THREE.ShaderMaterial({ uniforms: skyU, vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, side: THREE.BackSide, depthWrite: false }), -2);
  // the light of the hour is a tint on the meadow (uNightTint carries it)
  const land = { uFogCol: U.uFogCol, uFogDensity: U.uFogDensity, uFogMax: U.uFogMax, uNightTint: U.uNightTint, uMoss: U.uMoss, uMeadow: U.uMeadow, uSunlit: U.uSunlit };
  mk(makeGroundGeometry(!small), new THREE.ShaderMaterial({ uniforms: land, vertexShader: GROUND_VERT, fragmentShader: GROUND_FRAG }));
  const aspect0 = clamp(innerWidth / innerHeight || 1.6, 0.3, 3), fr0 = framing(aspect0), wide = Math.max(Math.tan(fr0.vfov / 2) * aspect0, 0.35) * 1.15;
  const blade = new THREE.ShaderMaterial({ uniforms: Object.assign({ uTime: U.uTime, uWind: U.uWind, uPtr: U.uPtr, uPtrAmt: U.uPtrAmt, uPtrRad: U.uPtrRad, uThick: U.uThick, uGrow: U.uGrow, uSun: U.uSun, uSkyTop: U.uSkyTop }, land), vertexShader: GRASS_VERT, fragmentShader: GRASS_FRAG, side: THREE.DoubleSide });
  const lawns = [mk(bladeGeometry(3, makeBlades(small ? 34000 : 130000, wide, false)), blade), mk(bladeGeometry(small ? 4 : 5, makeBlades(small ? 19000 : 74000, wide, true)), blade)];
  /* fewer, slightly wider blades for a slow machine */
  function thin() { for (const l of lawns) l.geometry.instanceCount = Math.round(l.geometry.instanceCount * 0.45); U.uThick.value = 1.45; }
  const over = { transparent: true, depthWrite: false, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
  const moonU = { uCenter: { value: v3() }, uR: { value: WORLD.moon.r }, uMoon: { value: lin('#FFFBF8') }, uGlow: { value: lin('#FFFBF8') }, uBoost: { value: 1.55 }, uGlowAmt: { value: 0.22 } };
  mk(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial(Object.assign({ uniforms: moonU, vertexShader: MOON_VERT, fragmentShader: MOON_FRAG }, over)), 1);
  // pollen by day, fireflies' worth of light at night
  const N = small ? 260 : 620, rnd = mulberry32(21), P = new Float32Array(N * 3), SZ = new Float32Array(N), SD = new Float32Array(N);
  for (let i = 0; i < N; i++) { P[i * 3] = (rnd() * 2 - 1) * (3 + 11 * rnd()); P[i * 3 + 1] = 0.4 + Math.pow(rnd(), 1.5) * 9; P[i * 3 + 2] = -1.5 - rnd() * 76; SZ[i] = rnd() < 0.12 ? 0.05 + rnd() * 0.04 : 0.016 + rnd() * 0.03; SD[i] = rnd(); }
  const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(P, 3)); dg.setAttribute('aSize', new THREE.BufferAttribute(SZ, 1)); dg.setAttribute('aSeed', new THREE.BufferAttribute(SD, 1));
  const dustU = { uTime: U.uTime, uPx: { value: 800 }, uFocus: { value: 30 }, uMaxPx: { value: 20 }, uRayO: { value: new THREE.Vector3(0, -50, 0) }, uRayD: { value: new THREE.Vector3(0, 1, 0) }, uPush: { value: 0 }, uBlink: { value: 0 }, uDust: { value: v3() } };
  const dust = new THREE.Points(dg, new THREE.ShaderMaterial(Object.assign({ uniforms: dustU, vertexShader: DUST_VERT, fragmentShader: DUST_FRAG }, over)));
  dust.frustumCulled = false; dust.renderOrder = 3; scene.add(dust);

  const rt = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, samples: small ? 0 : 4 });
  const comp = new EffectComposer(renderer, rt); comp.setPixelRatio(renderer.getPixelRatio());
  comp.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.32, 0.55, 1.0); comp.addPass(bloom);
  const fin = new ShaderPass(FINAL_SHADER); fin.uniforms.uGrain.value = 0.02; comp.addPass(fin);

  /* ---------- liquid trail (cursor) ---------- */
  // A small velocity field at quarter resolution: the pointer stirs it, it carries itself along
  // and fades, and the final pass bends the picture by it. Runs only while it is still moving.
  const liquid = (function () {
    if (!fine || reduced) return null;
    const opts = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false };
    const a = new THREE.WebGLRenderTarget(2, 2, opts), b = new THREE.WebGLRenderTarget(2, 2, opts);
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        tPrev: { value: null }, uPtr: { value: new THREE.Vector2(-9, -9) }, uLast: { value: new THREE.Vector2(-9, -9) },
        uAspect: { value: 1 }, uRadius: { value: 0.075 }, uForce: { value: 0 }, uDecay: { value: 0.955 }, uTexel: { value: new THREE.Vector2(0.01, 0.01) }
      },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: [
        'uniform sampler2D tPrev; uniform vec2 uPtr; uniform vec2 uLast; uniform float uAspect;',
        'uniform float uRadius; uniform float uForce; uniform float uDecay; uniform vec2 uTexel;',
        'varying vec2 vUv;',
        'float segDist(vec2 p, vec2 a, vec2 b){ vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0); return length(pa - ba * h); }',
        'void main(){',
        '  vec2 v = texture2D(tPrev, vUv).xy;',
        '  vec2 back = vUv - v * uTexel * 3.0;',                       // carried along by itself
        '  vec2 adv = texture2D(tPrev, back).xy;',
        '  vec2 n = (texture2D(tPrev, vUv + vec2(uTexel.x, 0.0)).xy + texture2D(tPrev, vUv - vec2(uTexel.x, 0.0)).xy',
        '         + texture2D(tPrev, vUv + vec2(0.0, uTexel.y)).xy + texture2D(tPrev, vUv - vec2(0.0, uTexel.y)).xy) * 0.25;',
        '  vec2 vel = mix(adv, n, 0.22) * uDecay;',                    // spreads a little, then fades
        '  vec2 s = vec2(uAspect, 1.0);',
        '  float d = segDist(vUv * s, uLast * s, uPtr * s);',
        '  float f = exp(-(d * d) / (uRadius * uRadius));',
        '  vec2 dir = (uPtr - uLast) * s;',
        '  vel += dir * f * uForce;',
        '  float m = length(vel); if (m > 1.6) vel *= 1.6 / m;',
        '  gl_FragColor = vec4(vel, 0.0, 1.0);',
        '}'
      ].join('\n'),
      depthTest: false, depthWrite: false
    });
    const quad = new FullScreenQuad(mat);
    let src = a, dst = b, until = 0, have = false;
    const cur = new THREE.Vector2(-9, -9), last = new THREE.Vector2(-9, -9);
    function size(w, h) {
      const lw = Math.max(32, Math.round(w / 4)), lh = Math.max(32, Math.round(h / 4));
      a.setSize(lw, lh); b.setSize(lw, lh);
      mat.uniforms.uTexel.value.set(1 / lw, 1 / lh);
      mat.uniforms.uAspect.value = w / h;
      clear();
    }
    function clear() {
      const prev = renderer.getRenderTarget(), cc = new THREE.Color(), ca = renderer.getClearAlpha();
      renderer.getClearColor(cc);
      renderer.setClearColor(0x000000, 1);
      renderer.setRenderTarget(a); renderer.clear(); renderer.setRenderTarget(b); renderer.clear();
      renderer.setRenderTarget(prev); renderer.setClearColor(cc, ca);
      have = false;
    }
    return {
      move(u, v, now) { cur.set(u, v); if (!have) { last.copy(cur); have = true; } until = now + 2600; },
      leave() { have = false; },
      busy(now) { return now < until; },
      step(now) {
        if (now >= until) { fin.uniforms.uLiquid.value = 0; return; }
        const moved = have ? cur.distanceTo(last) : 0;
        mat.uniforms.tPrev.value = src.texture;
        mat.uniforms.uPtr.value.copy(have ? cur : last);
        mat.uniforms.uLast.value.copy(last);
        mat.uniforms.uForce.value = have && moved > 0 ? 38 : 0;   // a 1% move of the cursor gives a velocity of about 0.4
        const prev = renderer.getRenderTarget();
        renderer.setRenderTarget(dst); quad.render(renderer); renderer.setRenderTarget(prev);
        const t = src; src = dst; dst = t;
        if (have) last.copy(cur);
        fin.uniforms.tLiquid.value = src.texture;
        fin.uniforms.uLiquid.value = 1;
      },
      size
    };
  })();

  const path = makePath(), tmp = v3(), dirA = v3(), dirB = v3(), ray = new THREE.Raycaster(), nd = new THREE.Vector2();
  const night0 = lin('#F0C9D6'), white = lin('#FFFBF8'), dustDay = lin('#FFFBF8'), dustNight = lin('#E4E9B4');
  let frame = framing(1), W = 1, H = 1;
  function resize() {
    W = canvas.clientWidth || 1; H = canvas.clientHeight || 1;
    renderer.setSize(W, H, false); comp.setSize(W, H); frame = framing(W / H); lens = 0;
    camera.aspect = W / H; camera.fov = frame.vfov / DEG; camera.updateProjectionMatrix();
    dustU.uPx.value = H * renderer.getPixelRatio() / (2 * Math.tan(frame.vfov / 2));
    fin.uniforms.uRes.value.set(W * renderer.getPixelRatio(), H * renderer.getPixelRatio()); if (liquid) liquid.size(W, H); wake();
  }
  // the moon is the clock: out of the opening, round the sky once, and home again
  function moonAt(u, out) {
    const M = WORLD.moon, vh = Math.tan(frame.vfov / 2), rise = (1 - Math.cos(TAU * u)) / 2;
    const base = Math.tan(Math.asin(Math.sin(Math.atan2(M.y - WORLD.eye, -M.z) - frame.pitch))) / vh;
    const nx = Math.sin(TAU * u) * Math.min(0.74, 1.05 / Math.max(W / H, 0.6)), ny = base + (0.66 - base) * Math.pow(rise, 0.8);
    out.set(nx * vh * (W / H), ny * vh, -1).applyAxisAngle(new THREE.Vector3(1, 0, 0), frame.pitch).multiplyScalar(75);
    out.y += WORLD.eye; return out;
  }
  /* down in the grass: x, y, z, which way it looks (degrees right and up), how wide */
  const LOW = { x: 4, y: 0.24, z: -2.6, yaw: 12, up: 11.2, fov: 23, rise: 0.22, moonX: 9, moonY: 9.5 };
  let lens = 0;
  function sitDown(q) {
    const tall = W < H, v = Math.max(LOW.fov * DEG, 2 * Math.atan(Math.tan(10 * DEG) / Math.max(W / H, 0.2))), yaw = (LOW.yaw + (D.turn || 0)) * DEG, up = LOW.up * DEG;
    if (lens !== v) { lens = v; camera.fov = v / DEG; camera.updateProjectionMatrix(); }
    camera.position.set(Math.min(LOW.x, (wide - 0.2) * 7.9), LOW.y + LOW.rise * q, LOW.z - 0.7 * q);
    const half = Math.atan(Math.tan(v / 2) * W / H), mx = yaw + Math.min(LOW.moonX * DEG, half * 0.62), my = (LOW.moonY - (tall ? 2.5 : 0) + (tall ? 2.5 : 5) * q) * DEG;
    moonU.uCenter.value.set(Math.sin(mx) * Math.cos(my), Math.sin(my), -Math.cos(mx) * Math.cos(my)).multiplyScalar(75).add(camera.position);
    U.uSun.value.copy(moonU.uCenter.value); U.uSun.value.y += 16;
    camera.lookAt(tmp.set(Math.sin(yaw) * Math.cos(up), Math.sin(up), -Math.cos(yaw) * Math.cos(up)).add(camera.position));
  }
  const ptr = { x: 0, y: 0, on: false }, cur = { t: -1, lx: 0, ly: 0, amt: 0, px: 0, pz: 0 };
  let until = 0, raf = 0, last = 0, seen = true, slow = 0, run = 0, level = 0, wind = 1, songT = 0;
  /* a slow machine gets fewer pixels first, then fewer blades, then no bloom: the page should never stutter */
  function ease(dt) {
    if (dt > 0.2) return; run++; slow += (dt - slow) * 0.06;
    if (run > 70 && slow > 0.024 && level < 3) { level++; run = 0; slow = 0.016; if (level === 1) { renderer.setPixelRatio(1); comp.setPixelRatio(1); resize(); } else if (level === 2) thin(); else bloom.enabled = false; }
  }
  function wake(ms) { until = Math.max(until, performance.now() + (ms || 2600)); if (!raf && seen && D.visible && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(tick); } }
  function apply(t) {
    let i = 0; while (i < SKIES.length - 2 && t > SKIES[i + 1].t) i++;
    const a = SKIES[i], b = SKIES[i + 1], k = sstep(a.t, b.t, t);
    for (let j = 0; j < 6; j++) skyU['uD' + j].value.copy(a.s[j]).lerp(b.s[j], k);
    U.uFogCol.value.copy(a.fog).lerp(b.fog, k); U.uNightTint.value.copy(a.g).lerp(b.g, k);
    const n = a.n + (b.n - a.n) * k;
    skyU.uGlowDay.value.copy(white).multiplyScalar(0.34 - 0.10 * n);
    moonU.uGlow.value.copy(white).lerp(night0, n); moonU.uBoost.value = 1.25 + 0.95 * n; moonU.uGlowAmt.value = 0.10 + 0.5 * n;
    dustU.uDust.value.copy(dustDay).lerp(dustNight, n).multiplyScalar(1 + 1.1 * n); dustU.uBlink.value = n; bloom.strength = 0.16 + 0.5 * n; fin.uniforms.uVig.value = 0.06 + 0.12 * n;
    moonAt(clamp((t - 0.02) / 0.88, 0, 1), moonU.uCenter.value);
    // the light comes from the disc in the sky, held a little higher so the hill never goes flat
    U.uSun.value.copy(moonU.uCenter.value); U.uSun.value.y += 34; U.uSun.value.x -= 16; U.uSkyTop.value.copy(skyU.uD4.value).lerp(white, 0.35 * n);
  }
  const mv = v3();
  function moonOnScreen() {
    mv.copy(moonU.uCenter.value).applyMatrix4(camera.matrixWorldInverse); const z = Math.max(0.1, -mv.z), k = 1 / Math.tan(frame.vfov / 2);
    return { x: W * (0.5 + mv.x * k / z / (W / H) / 2), y: H * (0.5 - mv.y * k / z / 2), r: WORLD.moon.r * k / z * H / 2 };
  }
  function tick(now) {
    raf = 0; ease((now - last) / 1000); const dt = clamp((now - last) / 1000, 0.001, 0.05); last = now;
    const e = 1 - Math.exp(-dt / 0.16);
    if (cur.t < 0) cur.t = D.t;
    const gap = D.t - cur.t; cur.t += gap * e; if (Math.abs(gap) > 0.0004) until = Math.max(until, now + 2600); else cur.t = D.t;
    apply(cur.t);
    const intro = clamp(D.intro == null ? 1 : D.intro, 0, 1); moonU.uCenter.value.y -= (1 - intro) * 7.5;
    songT += dt; if (D.song) moonU.uGlowAmt.value += 0.16 * Math.pow(0.5 + 0.5 * Math.cos(songT * TAU * 1.6), 3);
    wind += ((1 + Math.min(1.6, D.vel || 0) + (D.song ? 0.7 : 0)) - wind) * (1 - Math.exp(-dt / 0.4)); U.uWind.value = wind; D.vel = (D.vel || 0) * Math.exp(-dt / 0.35);
    const calm = clamp((until - now) / 2200, 0, 1); U.uTime.value += dt * calm * calm * (3 - 2 * calm);
    cur.lx += ((ptr.on ? ptr.x : 0) - cur.lx) * (1 - Math.exp(-dt / 0.35)); cur.ly += ((ptr.on ? ptr.y : 0) - cur.ly) * (1 - Math.exp(-dt / 0.35));
    const c = clamp(D.cam || 0, 0, 1);
    path.curve.getPointAt(clamp(path.along(c), 0, 1), tmp); camera.position.copy(tmp);
    if (!c) { camera.position.z -= 1.6 * Math.sin(Math.PI * cur.t); camera.position.y += 0.22 * Math.sin(Math.PI * cur.t); }
    U.uGrow.value = sstep(0.03, 0.4, c);
    dirA.set(0, Math.sin(frame.pitch), -Math.cos(frame.pitch)); dirB.copy(moonU.uCenter.value).sub(camera.position).normalize();
    if (D.low >= 0) sitDown(D.low);
    else { if (lens) { lens = 0; camera.fov = frame.vfov / DEG; camera.updateProjectionMatrix(); } camera.lookAt(dirA.lerp(dirB, sstep(0.12, 0.7, c)).normalize().add(camera.position)); }
    camera.rotateY(-cur.lx * 1.6 * DEG); camera.rotateX(cur.ly * 1.0 * DEG); camera.updateMatrixWorld(true);
    let hit = false;
    if (ptr.on && fine && !c) {
      nd.set(ptr.x, ptr.y); ray.setFromCamera(nd, camera); const o = ray.ray.origin, d = ray.ray.direction;
      for (let s = 0.4; s < 40; s += 0.12 + s * 0.02) { const x = o.x + d.x * s, y = o.y + d.y * s, z = o.z + d.z * s; if (y < terrainY(x, z)) { if (cur.amt < 0.02) { cur.px = x; cur.pz = z; } cur.px += (x - cur.px) * e; cur.pz += (z - cur.pz) * e; hit = true; break; } }
    }
    cur.amt += ((hit ? 1 : 0) - cur.amt) * (1 - Math.exp(-dt / 0.25)); U.uPtr.value.set(cur.px, 0, cur.pz); U.uPtrAmt.value = cur.amt;
    sky.position.copy(camera.position); if (liquid) liquid.step(performance.now());
    D.moon = moonOnScreen(); fin.uniforms.uSeed.value = (fin.uniforms.uSeed.value + 0.618) % 1;
    comp.render(); D.frames = (D.frames || 0) + 1;
    if (now < until && seen && D.visible && !document.hidden && !reduced) raf = requestAnimationFrame(tick);
  }
  addEventListener('pointermove', (ev) => { if (ev.pointerType === 'touch') return; ptr.x = ev.clientX / innerWidth * 2 - 1; ptr.y = 1 - ev.clientY / innerHeight * 2; ptr.on = true; if (!D.visible) return; if (liquid) liquid.move(ev.clientX / innerWidth, 1 - ev.clientY / innerHeight, performance.now()); wake(); }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => { ptr.on = false; if (liquid) liquid.leave(); wake(); });
  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver((es) => { seen = es[es.length - 1].isIntersecting; if (seen) wake(); }).observe(canvas);
  document.addEventListener('visibilitychange', () => wake());
  canvas.addEventListener('webglcontextlost', (ev) => { ev.preventDefault(); seen = false; document.documentElement.classList.remove('live'); });
  D.wake = wake; resize(); last = performance.now(); tick(last);
  if (bad) throw new Error('shader');
  D.snap = () => { cur.t = D.t; };
  document.documentElement.classList.add('live'); dispatchEvent(new Event('lacy:live'));
}
try { startDay(document.getElementById('sky')); } catch (err) { console.warn('Lacy day: 3D off', err); }
