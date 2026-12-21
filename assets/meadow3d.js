/*
 * Lacy hero: fly into the meadow (three.js r170, ES module).
 *
 * A pink sky over a real-feeling meadow that rises to a soft crest. A notch
 * opening (the a's counter: 258 x 144, round bottom, rounded shoulders) is cut
 * down through the crest, the sky continues through it, and a small glowing
 * moon sits inside. Scrolling the hero flies the camera forward, up to the lip
 * of the opening, through it and on toward the moon until it nearly fills the
 * view; the page then washes to its own ground colour (done in CSS by hero.js).
 *
 * Brand motion: idle means still. The loop only runs while scrolling, while the
 * pointer moves, while springs settle and for about 4 s after (wind and drift
 * ease out to nothing), then requestAnimationFrame stops completely. Off-screen
 * or in a hidden tab nothing runs. prefers-reduced-motion gets one still frame.
 *
 * Failure is quiet: if WebGL2, a shader or anything else fails, the hero keeps
 * its CSS meadow images (.bgimg) and hero.js puts the hero back to normal height.
 *
 * Reads: window.LacyHero (assets/hero.js) for the smoothed scroll progress.
 * Writes: class "is-3d" on .hero once the first frame is on screen.
 */
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

/* ------------------------------------------------------------------ */
/* World (units are about a metre)                                    */
/* ------------------------------------------------------------------ */

export const WORLD = {
  eye: 0.9,        // camera height at the start, above the field
  crest: 30,       // distance from the start camera to the crest line
  rise: 4.5,       // the meadow rises to the crest over this distance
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
export const FLOOR = WORLD.top - WORLD.depth;   // 1.2, above the eye: from the start the cut's floor is never seen

const TAU = Math.PI * 2;
const DEG = Math.PI / 180;

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function sstep(e0, e1, x) { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); }

function topY(x) { return WORLD.top + 0.15 * Math.sin(0.21 * x + 1.3) * sstep(7, 14, Math.abs(x)); }
function undulate(x, z) {
  return 0.09 * Math.sin(0.37 * x + 0.2) * Math.sin(0.29 * z + 0.4) + 0.05 * Math.sin(0.13 * x - 0.7) * Math.cos(0.17 * z);
}

/** Meadow height before the opening is cut. */
export function ridgeY(x, z) {
  const r = -z, a = WORLD.crest - WORLD.rise;
  const und = undulate(x, z) * (1 - sstep(a - 2.5, a, r));
  if (r <= a) return und;
  const T = topY(x);
  if (r <= WORLD.crest) { const t = (r - a) / WORLD.rise; return T * t * t * (3 - 2 * t); }
  const t = Math.min(1, (r - WORLD.crest) / WORLD.fall);
  return T + (WORLD.drop - T) * t * t * (3 - 2 * t);
}

/** The opening's profile across x: round-bottomed U with rounded shoulders. Infinity outside it. */
export function notchY(x) {
  const ax = Math.abs(x), hw = WORLD.halfW, cr = WORLD.cornerR, sr = WORLD.shoulderR;
  if (ax <= hw - cr) return FLOOR;
  if (ax <= hw) { const u = ax - (hw - cr); return FLOOR + cr - Math.sqrt(Math.max(0, cr * cr - u * u)); }
  if (ax <= hw + sr) { const u = hw + sr - ax; return WORLD.top - sr + Math.sqrt(Math.max(0, sr * sr - u * u)); }
  return Infinity;
}

export function terrainY(x, z) { return Math.min(ridgeY(x, z), notchY(x)); }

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

/** Grass blade roots and parameters. Blades never poke into the opening as seen from the start. */
export function makeBlades(count, halfK) {
  const rnd = mulberry32(7);
  const root = new Float32Array(count * 3);
  const param = new Float32Array(count * 4);
  const a = WORLD.crest - WORLD.rise;
  const nField = Math.round(count * 0.52);
  let n = 0, guard = 0;
  while (n < count && guard < count * 8) {
    guard++;
    const field = n < nField;
    let r, x, h, w;
    if (field) {
      r = 1.2 + rnd() * (a - 1.2 + 0.8);                 // uniform in r: denser near, as the eye needs
      x = (rnd() * 2 - 1) * (r * halfK + 2.0);
      h = 0.26 + rnd() * 0.34;
      w = 0.03 + rnd() * 0.03;
    } else {
      r = a - 0.6 + rnd() * (WORLD.crest + 1.8 - (a - 0.6));
      x = (rnd() * 2 - 1) * (r * halfK + 3.0);
      h = 0.34 + rnd() * 0.42;
      w = 0.045 + rnd() * 0.035;
    }
    const z = -r;
    const y = terrainY(x, z);
    if (y < WORLD.drop + 1) continue;
    const seed = rnd(), angle = rnd() * TAU;
    if (r > 15 && Math.abs(x / r) < SKY_TAN) {
      // the tip can lean (and sway) sideways by about this much
      const lean = Math.abs((seed - 0.5) * 0.7 + 0.12) * h + 0.2 * h;
      const e = skylineMin((x - lean) / r, (x + lean) / r);
      const crestE = (WORLD.top - WORLD.eye) / WORLD.crest;
      if (e < crestE - 0.004) {
        const maxTip = WORLD.eye + (e + 0.0008) * r;
        h = Math.min(h, maxTip - y);
        if (h < 0.05) continue;
      }
    }
    root[n * 3] = x; root[n * 3 + 1] = y; root[n * 3 + 2] = z;
    param[n * 4] = h; param[n * 4 + 1] = w; param[n * 4 + 2] = angle; param[n * 4 + 3] = seed;
    n++;
  }
  return { root, param, count: n };
}

/** Ground: a height field, dense where the opening and the crest need detail. */
export function makeGroundGeometry(dense) {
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
  const dz = dense ? 0.07 : 0.11;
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

export function makePath() {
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
export function framing(aspect) {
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
uniform float uNight;
varying vec3 vW;
varying vec3 vN;
varying float vFog;
${NOISE}
void main() {
  float f = smoothstep(3.0, 30.0, -vW.z);
  vec3 col = mix(uMoss, uMeadow, smoothstep(0.0, 0.5, f));
  col = mix(col, uSunlit, smoothstep(0.5, 1.0, f));
  float n = vnoise(vW.xz * 0.12) * 0.6 + vnoise(vW.xz * 0.5 + 7.0) * 0.4;
  col *= (0.72 + 0.4 * n) * 0.62;
  // the cut faces of the opening: darker, with a fine root texture
  float steep = 1.0 - clamp(normalize(vN).y, 0.0, 1.0);
  float fine = vnoise(vec2(vW.x * 3.0 + vW.z * 3.0, vW.y * 9.0));
  col = mix(col, uMoss * (0.42 + 0.25 * fine), smoothstep(0.6, 0.9, steep));
  col *= mix(vec3(1.0), uNightTint, uNight);
  col = mix(col, uFogCol, vFog);
  gl_FragColor = vec4(col, 1.0);
}
`;

const GRASS_VERT = /* glsl */`
attribute vec3 aRoot;
attribute vec4 aParam;   // height, width, facing angle, seed
uniform float uTime;
uniform float uWind;
uniform vec3 uPtr;
uniform float uPtrAmt;
uniform float uPtrRad;
uniform float uFogDensity;
uniform float uFogMax;
varying float vT;
varying float vSeed;
varying float vFar;
varying float vFog;
varying float vSide;
void main() {
  float t = position.y;
  float h = aParam.x;
  float w = aParam.y;
  float seed = aParam.w;
  float ca = cos(aParam.z);
  float sa = sin(aParam.z);
  vec3 p = vec3(position.x * w * (1.0 - t * 0.92), t * h, 0.0);
  float lean = (seed - 0.5) * 0.7 + 0.12;
  p.z += lean * t * t * h;
  vec3 q = vec3(p.x * ca - p.z * sa, p.y, p.x * sa + p.z * ca);
  vec3 wp = aRoot + q;
  float bend = t * t * h;
  // wind (uTime only advances while the scene is awake, so at rest the pose holds)
  float ph = dot(aRoot.xz, vec2(0.23, 0.31)) + uTime * 1.35 + seed * 2.0;
  float gust = 0.55 + 0.45 * sin(dot(aRoot.xz, vec2(0.05, 0.07)) + uTime * 0.37);
  float sway = (sin(ph) * 0.65 + sin(ph * 2.1 + seed * 5.0) * 0.25) * uWind * gust;
  wp.x += sway * bend * 0.32;
  wp.z += sway * bend * 0.12;
  // the pointer parts the grass
  vec2 d = aRoot.xz - uPtr.xz;
  float dist = length(d);
  float push = uPtrAmt * (1.0 - smoothstep(0.0, uPtrRad, dist));
  vec2 away = d / max(dist, 0.0001);
  wp.xz += away * push * bend * 1.1;
  wp.y -= push * bend * 0.45;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  gl_Position = projectionMatrix * mv;
  vFog = uFogMax * (1.0 - exp(mv.z * uFogDensity));
  vT = t;
  vSeed = seed;
  vFar = smoothstep(3.0, 30.0, -aRoot.z);
  vSide = position.x;
}
`;

const GRASS_FRAG = /* glsl */`
uniform vec3 uMoss;
uniform vec3 uMeadow;
uniform vec3 uSunlit;
uniform vec3 uFogCol;
uniform vec3 uNightTint;
uniform float uNight;
varying float vT;
varying float vSeed;
varying float vFar;
varying float vFog;
varying float vSide;
void main() {
  vec3 rootCol = mix(uMoss, uMeadow, vFar * 0.5) * 0.55;
  vec3 tipCol = mix(uMeadow, uSunlit, 0.3 + 0.7 * vFar);
  vec3 col = mix(rootCol, tipCol, smoothstep(0.0, 0.95, vT));
  col *= 0.84 + 0.3 * fract(vSeed * 17.31);
  col = mix(col, uSunlit * 1.15, step(0.9, fract(vSeed * 7.13)) * 0.45 * vT);
  col *= 0.92 + 0.16 * (vSide + 0.5);
  col += uSunlit * 0.07 * vT * vT * (1.0 - uNight);
  col *= mix(vec3(1.0), uNightTint, uNight);
  col = mix(col, uFogCol, vFog);
  gl_FragColor = vec4(col, 1.0);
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

/* ------------------------------------------------------------------ */
/* Palette (sRGB hex from the brand kit, converted to linear)         */
/* ------------------------------------------------------------------ */

function lin(hex) { const c = new THREE.Color(hex); return new THREE.Vector3(c.r, c.g, c.b); }

const PAL = {
  // day sky, bottom to top (see palette.md: Rose Sky, #EECCD6, Haze; opening Haze to #ECC6D0)
  day: ['#E2B4C6', '#ECC6D0', '#F7E3DF', '#EECCD6', '#E2B4C6', '#DDAEC1'],
  // night: Ink at the top, a dusky rose-plum near the horizon
  night: ['#3E2C38', '#664A5A', '#5A4552', '#33282F', '#1E1A20', '#17151A'],
  deepDay: '#DBA6BB', deepNight: '#4A3442',
  glowDay: '#FFFBF8', glowNight: '#8A5F72',
  fogDay: '#F2DADF', fogNight: '#33292F',
  moss: '#5A6931', meadow: '#86964A', sunlit: '#9CA855',
  moon: '#FFFBF8', moonGlowDay: '#FFFBF8', moonGlowNight: '#F0C9D6',
  dustDay: '#FFFBF8', dustNight: '#E9C9D4',
  iriA: '#F3C9D8', iriB: '#D9CCF0', iriC: '#CDEBE0'   // pink, lilac, mint: no warm hues
};

/* ------------------------------------------------------------------ */
/* Boot                                                               */
/* ------------------------------------------------------------------ */

function boot() {
  const H = window.LacyHero || null;
  const hero = document.querySelector('.hero');
  const canvas = hero && hero.querySelector('canvas.meadow');
  if (!hero || !canvas) return;
  if (H && H.failed) return;
  try {
    start(H, hero, canvas);
  } catch (err) {
    giveUp(H, hero, canvas, err);
  }
}

function giveUp(H, hero, canvas, err) {
  try {
    hero.classList.remove('is-3d');
    canvas.style.display = 'none';
    if (H && H.fail) H.fail(err);
    if (window.console && console.warn) console.warn('Lacy meadow off:', err);
  } catch (e) { /* never throw */ }
}

function start(H, hero, canvas) {
  const mm = (q) => { try { return !!(window.matchMedia && window.matchMedia(q).matches); } catch (e) { return false; } };
  const reduced = mm('(prefers-reduced-motion: reduce)');
  const live = document.documentElement.classList.contains('m3d-live') || !!(H && H.active);
  const scrolling = live && !reduced;      // the scene is live (pointer, wind); the scroll fly-through only when H.active
  const finePointer = mm('(hover: hover) and (pointer: fine)');
  const vw = window.innerWidth || 1280, vh = window.innerHeight || 800;
  const dpr = window.devicePixelRatio || 1;
  const small = Math.min(vw, vh) < 600 || (mm('(pointer: coarse)') && vw < 1100) || (dpr > 2 && vw < 900);
  const pin = hero.querySelector('.hero-pin') || hero;

  /* ---------- renderer ---------- */
  const renderer = new THREE.WebGLRenderer({
    canvas, antialias: false, alpha: false, depth: true, stencil: false, powerPreference: 'high-performance'
  });
  let shaderFailed = false;
  renderer.debug.onShaderError = function (gl, program, vs, fs) {
    shaderFailed = true;
    try { console.error('Lacy meadow shader:', gl.getProgramInfoLog(program), gl.getShaderInfoLog(vs), gl.getShaderInfoLog(fs)); } catch (e) { /* ignore */ }
  };
  renderer.setPixelRatio(Math.min(dpr, 1.5));
  renderer.autoClear = true;
  if (H && H.ready) H.ready();   // the context exists: hero.js stops its fallback timer

  /* ---------- shared uniforms ---------- */
  const U = {
    uNight: { value: 0 },
    uTime: { value: 0 },
    uWind: { value: 1 },
    uFogCol: { value: lin(PAL.fogDay) },
    uFogDensity: { value: 0.028 },
    uFogMax: { value: 0.85 },
    uNightTint: { value: new THREE.Vector3(0.30, 0.30, 0.38) },
    uMoss: { value: lin(PAL.moss) },
    uMeadow: { value: lin(PAL.meadow) },
    uSunlit: { value: lin(PAL.sunlit) },
    uPtr: { value: new THREE.Vector3(0, 0, 999) },
    uPtrAmt: { value: 0 },
    uPtrRad: { value: 1.6 }
  };

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, vw / vh, 0.06, 900);
  camera.rotation.order = 'YXZ';

  /* ---------- sky ---------- */
  const skyU = { uNight: U.uNight, uDeep: { value: 0 }, uGlowDir: { value: new THREE.Vector3(0, 0.07, -1).normalize() } };
  PAL.day.forEach((h, i) => { skyU['uD' + i] = { value: lin(h) }; });
  PAL.night.forEach((h, i) => { skyU['uN' + i] = { value: lin(h) }; });
  skyU.uDeepDay = { value: lin(PAL.deepDay) };
  skyU.uDeepNight = { value: lin(PAL.deepNight) };
  skyU.uGlowDay = { value: lin(PAL.glowDay) };
  skyU.uGlowNight = { value: lin(PAL.glowNight) };
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(500, 48, 24),
    new THREE.ShaderMaterial({ uniforms: skyU, vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, side: THREE.BackSide, depthWrite: false })
  );
  sky.renderOrder = -2;
  sky.frustumCulled = false;
  scene.add(sky);

  /* ---------- ground ---------- */
  const ground = new THREE.Mesh(
    makeGroundGeometry(!small),
    new THREE.ShaderMaterial({
      uniforms: {
        uNight: U.uNight, uFogCol: U.uFogCol, uFogDensity: U.uFogDensity, uFogMax: U.uFogMax,
        uNightTint: U.uNightTint, uMoss: U.uMoss, uMeadow: U.uMeadow, uSunlit: U.uSunlit
      },
      vertexShader: GROUND_VERT, fragmentShader: GROUND_FRAG
    })
  );
  ground.frustumCulled = false;
  scene.add(ground);

  /* ---------- grass ---------- */
  const fr0 = framing(vw / vh);
  const halfK = Math.max(Math.tan(fr0.vfov / 2) * (vw / vh), 0.35) * 1.15;
  const blades = makeBlades(small ? 7000 : 25000, halfK);
  const SEG = 5;
  const bp = [], bi = [];
  for (let i = 0; i < SEG; i++) { const t = i / SEG; bp.push(-0.5, t, 0, 0.5, t, 0); }
  bp.push(0, 1, 0);
  for (let i = 0; i < SEG - 1; i++) {
    const a = i * 2;
    bi.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const tip = SEG * 2, last = (SEG - 1) * 2;
  bi.push(last, last + 1, tip);
  const bladeGeo = new THREE.InstancedBufferGeometry();
  bladeGeo.setAttribute('position', new THREE.Float32BufferAttribute(bp, 3));
  bladeGeo.setIndex(bi);
  bladeGeo.setAttribute('aRoot', new THREE.InstancedBufferAttribute(blades.root.subarray(0, blades.count * 3), 3));
  bladeGeo.setAttribute('aParam', new THREE.InstancedBufferAttribute(blades.param.subarray(0, blades.count * 4), 4));
  bladeGeo.instanceCount = blades.count;
  const grassMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: U.uTime, uWind: U.uWind, uPtr: U.uPtr, uPtrAmt: U.uPtrAmt, uPtrRad: U.uPtrRad,
      uFogDensity: U.uFogDensity, uFogMax: U.uFogMax, uFogCol: U.uFogCol, uNight: U.uNight,
      uNightTint: U.uNightTint, uMoss: U.uMoss, uMeadow: U.uMeadow, uSunlit: U.uSunlit
    },
    vertexShader: GRASS_VERT, fragmentShader: GRASS_FRAG, side: THREE.DoubleSide
  });
  // an InstancedMesh, whose instanceMatrix stays identity: the blades are placed by aRoot
  const grass = new THREE.InstancedMesh(bladeGeo, grassMat, blades.count);
  grass.frustumCulled = false;
  scene.add(grass);

  /* ---------- moon ---------- */
  const M = WORLD.moon;
  const moonU = {
    uCenter: { value: new THREE.Vector3(M.x, M.y, M.z) }, uR: { value: M.r },
    uMoon: { value: lin(PAL.moon) }, uGlow: { value: lin(PAL.moonGlowDay) },
    uBoost: { value: 1.55 }, uGlowAmt: { value: 0.22 }
  };
  const moon = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.ShaderMaterial({
      uniforms: moonU, vertexShader: MOON_VERT, fragmentShader: MOON_FRAG,
      transparent: true, depthWrite: false, premultipliedAlpha: true,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor
    })
  );
  moon.frustumCulled = false;
  moon.renderOrder = 1;
  scene.add(moon);

  /* ---------- dust and pollen ---------- */
  const dustN = small ? 320 : 760;
  const rnd = mulberry32(21);
  const dpos = new Float32Array(dustN * 3), dsize = new Float32Array(dustN), dseed = new Float32Array(dustN);
  for (let i = 0; i < dustN; i++) {
    let x, y, z;
    do {
      x = (rnd() * 2 - 1) * (3 + 11 * rnd());
      y = 0.25 + Math.pow(rnd(), 1.5) * 9;
      z = 1.5 - rnd() * 80;
    } while (Math.hypot(x, y - WORLD.eye, z) < 0.8);
    dpos[i * 3] = x; dpos[i * 3 + 1] = y; dpos[i * 3 + 2] = z;
    dsize[i] = rnd() < 0.12 ? 0.06 + rnd() * 0.05 : 0.016 + rnd() * 0.03;
    dseed[i] = rnd();
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dpos, 3));
  dustGeo.setAttribute('aSize', new THREE.BufferAttribute(dsize, 1));
  dustGeo.setAttribute('aSeed', new THREE.BufferAttribute(dseed, 1));
  const dustU = {
    uTime: U.uTime, uPx: { value: 800 }, uFocus: { value: 30 }, uMaxPx: { value: 90 },
    uRayO: { value: new THREE.Vector3(0, -50, 0) }, uRayD: { value: new THREE.Vector3(0, 1, 0) }, uPush: { value: 0 },
    uDust: { value: lin(PAL.dustDay) }
  };
  const dust = new THREE.Points(dustGeo, new THREE.ShaderMaterial({
    uniforms: dustU, vertexShader: DUST_VERT, fragmentShader: DUST_FRAG,
    transparent: true, depthWrite: false, premultipliedAlpha: true,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor
  }));
  dust.frustumCulled = false;
  dust.renderOrder = 3;
  scene.add(dust);

  /* ---------- soap bubbles ---------- */
  const refCam = new THREE.PerspectiveCamera(36, 16 / 9, 0.06, 900);
  refCam.rotation.order = 'YXZ';
  const fRef = framing(16 / 9);
  refCam.fov = fRef.vfov / DEG; refCam.updateProjectionMatrix();
  refCam.position.set(0, WORLD.eye, 0); refCam.rotation.set(fRef.pitch, 0, 0); refCam.updateMatrixWorld(true);
  const tanRef = Math.tan(fRef.vfov / 2);
  // where hero_wide.jpg has them: [ndc x, ndc y, distance, radius as a share of the screen height]
  const onScreen = [[-0.64, 0.30, 18, 0.049], [0.6, 0.5, 22, 0.021], [0.32, 0.12, 26, 0.012], [-0.30, 0.62, 24, 0.015], [0.86, 0.06, 16, 0.03]];
  const bubbleSpots = onScreen.map(([nx, ny, d, rr]) => {
    const v = new THREE.Vector3(nx, ny, 0.5).unproject(refCam).sub(refCam.position).normalize();
    return { p: refCam.position.clone().addScaledVector(v, d), r: d * rr * 2 * tanRef };
  }).concat([
    { p: new THREE.Vector3(1.6, 2.3, -12), r: 0.22 },
    { p: new THREE.Vector3(-2.3, 3.7, -38), r: 0.5 },
    { p: new THREE.Vector3(2.7, 5.8, -53), r: 0.6 }
  ]);
  const bubbleGeo = new THREE.IcosahedronGeometry(1, small ? 3 : 4);
  const bubbleShared = {
    uIriA: { value: lin(PAL.iriA) }, uIriB: { value: lin(PAL.iriB) }, uIriC: { value: lin(PAL.iriC) },
    uLight: { value: new THREE.Vector3(-0.4, 0.8, 0.45).normalize() }, uNight: U.uNight
  };
  const bubbles = bubbleSpots.map((b, i) => {
    const mat = new THREE.ShaderMaterial({
      uniforms: Object.assign({ uSeed: { value: i * 0.37 }, uFade: { value: 1 } }, bubbleShared),
      vertexShader: BUBBLE_VERT, fragmentShader: BUBBLE_FRAG,
      transparent: true, depthWrite: false, premultipliedAlpha: true,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor
    });
    const mesh = new THREE.Mesh(bubbleGeo, mat);
    mesh.scale.setScalar(b.r);
    mesh.position.copy(b.p);
    mesh.renderOrder = 2;
    mesh.frustumCulled = false;
    scene.add(mesh);
    return { mesh, base: b.p.clone(), r: b.r, seed: i * 1.7 + 0.3 };
  });

  /* ---------- post ---------- */
  // MSAA on the scene pass keeps thin blades from shimmering (desktop only, and only where float targets can multisample)
  const msaa = !small && renderer.capabilities.isWebGL2 !== false && renderer.extensions.has('EXT_color_buffer_float') ? 4 : 0;
  const rt = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, samples: msaa });
  const composer = new EffectComposer(renderer, rt);
  composer.setPixelRatio(renderer.getPixelRatio());
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.32, 0.55, 1.0);  // threshold 1: only the HDR moon and bubble glints
  composer.addPass(bloom);
  const finalPass = new ShaderPass(FINAL_SHADER);
  composer.addPass(finalPass);

  /* ---------- liquid trail (cursor) ---------- */
  // A small velocity field at quarter resolution: the pointer stirs it, it carries itself along
  // and fades, and the final pass bends the picture by it. Runs only while it is still moving.
  const liquid = (function () {
    if (!(finePointer && scrolling)) return null;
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
        if (now >= until) { finalPass.uniforms.uLiquid.value = 0; return; }
        const moved = have ? cur.distanceTo(last) : 0;
        mat.uniforms.tPrev.value = src.texture;
        mat.uniforms.uPtr.value.copy(have ? cur : last);
        mat.uniforms.uLast.value.copy(last);
        mat.uniforms.uForce.value = have && moved > 0 ? 38 : 0;   // a 1% move of the cursor gives a velocity of about 0.4
        const prev = renderer.getRenderTarget();
        renderer.setRenderTarget(dst); quad.render(renderer); renderer.setRenderTarget(prev);
        const t = src; src = dst; dst = t;
        if (have) last.copy(cur);
        finalPass.uniforms.tLiquid.value = src.texture;
        finalPass.uniforms.uLiquid.value = 1;
      },
      size
    };
  })();

  /* ---------- state ---------- */
  const path = makePath();
  const moonPos = new THREE.Vector3(M.x, M.y, M.z);
  const tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3(), tmpC = new THREE.Vector3();
  const startDir = new THREE.Vector3();
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  let frame = framing(vw / vh);

  const fogDay = lin(PAL.fogDay), fogNight = lin(PAL.fogNight);
  const glowDay = lin(PAL.moonGlowDay), glowNight = lin(PAL.moonGlowNight);
  const dustDay = lin(PAL.dustDay), dustNight = lin(PAL.dustNight);

  function Spring(response, damping) {
    this.x = 0; this.v = 0; this.t = 0;
    this.k = Math.pow(TAU / response, 2);
    this.c = 4 * Math.PI * damping / response;
  }
  Spring.prototype.step = function (dt) {
    const n = Math.max(1, Math.ceil(dt / 0.004)), h = dt / n;
    for (let i = 0; i < n; i++) {
      const acc = this.k * (this.t - this.x) - this.c * this.v;
      this.v += acc * h; this.x += this.v * h;
    }
    if (Math.abs(this.t - this.x) < 1e-4 && Math.abs(this.v) < 1e-3) { this.x = this.t; this.v = 0; return true; }
    return false;
  };
  const ptrX = new Spring(0.35, 1), ptrZ = new Spring(0.35, 1), ptrAmt = new Spring(0.5, 0.75);
  const leanX = new Spring(0.9, 0.9), leanY = new Spring(0.9, 0.9), push = new Spring(0.6, 0.85);

  const ptr = { inside: false, nx: 0, ny: 0, seen: false };
  let night = readNight(), nightTarget = night;
  let lastP = -1, lastActive = performance.now(), motion = scrolling ? 1 : 0, warpTime = 0;
  let running = false, raf = 0, lastNow = 0, visible = true, lost = false;

  function readNight() {
    try { return parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--night')) > 0.5 ? 1 : 0; }
    catch (e) { return 0; }
  }

  function progress() {
    if (!scrolling || !H) return 0;
    const p = +H.p;
    return isFinite(p) ? clamp(p, 0, 1) : 0;
  }

  /* camera from scroll progress and pointer lean */
  function placeCamera(p) {
    path.curve.getPointAt(clamp(path.along(p), 0, 1), tmpA);
    camera.position.copy(tmpA);
    startDir.set(0, Math.sin(frame.pitch), -Math.cos(frame.pitch));
    tmpB.copy(moonPos).sub(tmpA).normalize();
    const w = sstep(0.12, 0.7, p);
    tmpC.copy(startDir).lerp(tmpB, w).normalize();
    camera.lookAt(tmpC.add(tmpA));
    camera.rotateY(-leanX.x * 1.5 * DEG);
    camera.rotateX(leanY.x * 1.0 * DEG);
    camera.updateMatrixWorld(true);
  }

  function hitTerrain(o, d, out) {
    let prev = 0;
    for (let t = 0.3; t < 90; t += 0.12 + t * 0.02) {
      const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t;
      if (y < terrainY(x, z)) {
        let lo = prev, hi = t;
        for (let i = 0; i < 8; i++) {
          const m = (lo + hi) / 2;
          if (o.y + d.y * m < terrainY(o.x + d.x * m, o.z + d.z * m)) hi = m; else lo = m;
        }
        out.set(o.x + d.x * hi, o.y + d.y * hi, o.z + d.z * hi);
        return true;
      }
      prev = t;
    }
    return false;
  }

  function setTheme(n) {
    U.uNight.value = n;
    U.uFogCol.value.copy(fogDay).lerp(fogNight, n);
    moonU.uGlow.value.copy(glowDay).lerp(glowNight, n);
    dustU.uDust.value.copy(dustDay).lerp(dustNight, n);
    bloom.strength = 0.32 + 0.45 * n;
    finalPass.uniforms.uVig.value = 0.1 + 0.12 * n;
  }

  function resize() {
    const w = Math.max(1, canvas.clientWidth || pin.clientWidth || vw);
    const h = Math.max(1, canvas.clientHeight || pin.clientHeight || vh);
    renderer.setSize(w, h, false);
    composer.setSize(w, h);
    frame = framing(w / h);
    camera.aspect = w / h;
    camera.fov = frame.vfov / DEG;
    camera.updateProjectionMatrix();
    const bufH = h * renderer.getPixelRatio();
    dustU.uPx.value = bufH / (2 * Math.tan(frame.vfov / 2));
    dustU.uMaxPx.value = 90 * renderer.getPixelRatio();
    finalPass.uniforms.uRes.value.set(w * renderer.getPixelRatio(), bufH);
    if (liquid) liquid.size(w, h);
  }

  /* advance everything by dt; returns true while anything is still moving */
  function step(dt, now) {
    let busy = false;
    const p = progress();
    if (Math.abs(p - lastP) > 1e-5) { if (lastP >= 0) lastActive = now; busy = true; }
    lastP = p;

    // theme cross-fade
    if (night !== nightTarget) {
      night += (nightTarget - night) * (1 - Math.exp(-dt / 0.18));
      if (Math.abs(nightTarget - night) < 0.002) night = nightTarget;
      busy = true;
    }
    setTheme(night);

    // pointer and lean
    if (finePointer && scrolling) {
      if (ptr.inside) {
        leanX.t = ptr.nx; leanY.t = ptr.ny;
      } else { leanX.t = 0; leanY.t = 0; }
      busy = !leanX.step(dt) || busy;
      busy = !leanY.step(dt) || busy;
    }
    placeCamera(p);
    if (finePointer && scrolling) {
      let hit = false;
      if (ptr.inside) {
        ndc.set(ptr.nx, ptr.ny);
        raycaster.setFromCamera(ndc, camera);
        dustU.uRayO.value.copy(raycaster.ray.origin);
        dustU.uRayD.value.copy(raycaster.ray.direction);
        hit = hitTerrain(raycaster.ray.origin, raycaster.ray.direction, tmpA);
        if (hit) {
          if (!ptr.seen) { ptrX.x = tmpA.x; ptrZ.x = tmpA.z; ptr.seen = true; }
          ptrX.t = tmpA.x; ptrZ.t = tmpA.z;
        }
      }
      ptrAmt.t = ptr.inside && hit ? 1 : 0;
      push.t = ptr.inside ? 1 : 0;
      busy = !ptrX.step(dt) || busy;
      busy = !ptrZ.step(dt) || busy;
      busy = !ptrAmt.step(dt) || busy;
      busy = !push.step(dt) || busy;
      if (ptrAmt.x < 1e-3 && ptrAmt.t === 0) ptr.seen = false;
      U.uPtr.value.set(ptrX.x, 0, ptrZ.x);
      U.uPtrAmt.value = Math.max(0, ptrAmt.x);
      dustU.uPush.value = Math.max(0, push.x);
    }

    // wind and drift: awake while there is activity, then ease out to stillness over about 4 s
    if (scrolling) {
      const awake = now - lastActive < 1500;
      if (awake) motion += (1 - motion) * (1 - Math.exp(-dt / 0.5));
      else motion = Math.max(0, motion - dt / 4);
      const m = motion * motion * (3 - 2 * motion);
      warpTime += dt * m;
      U.uTime.value = warpTime;
      if (awake || motion > 0) busy = true;
    }

    // moon: brighter at night, calmer bloom as it fills the view
    moonU.uBoost.value = (1.55 + 0.65 * night) * (1 - 0.32 * sstep(0.72, 1, p));
    moonU.uGlowAmt.value = (0.22 + 0.38 * night) * (1 - 0.5 * sstep(0.8, 1, p));
    skyU.uDeep.value = sstep(0.55, 0.92, p);
    dustU.uFocus.value = clamp(camera.position.distanceTo(moonPos) * 0.45, 3, 30);

    // bubbles drift with the warped clock (so they hold still at rest)
    for (let i = 0; i < bubbles.length; i++) {
      const b = bubbles[i];
      b.mesh.position.set(
        b.base.x + Math.sin(warpTime * 0.17 + b.seed * 3.0) * 0.35,
        b.base.y + Math.sin(warpTime * 0.25 + b.seed * 6.0) * 0.25,
        b.base.z
      );
      const gap = b.mesh.position.distanceTo(camera.position) - b.r;
      b.mesh.material.uniforms.uFade.value = sstep(0.3, 1.6, gap);
    }

    if (motion > 0) finalPass.uniforms.uSeed.value = (finalPass.uniforms.uSeed.value + 0.6180339) % 1;
    if (liquid && liquid.busy(now)) busy = true;
    return busy;
  }

  function render() {
    sky.position.copy(camera.position);
    if (liquid) liquid.step(performance.now());
    composer.render();
  }

  function loop(now) {
    raf = 0;
    if (!visible || document.hidden || lost) { running = false; return; }
    const dt = clamp((now - lastNow) / 1000, 0.001, 0.05);
    lastNow = now;
    let busy = false;
    try {
      busy = step(dt, now);
      render();
    } catch (err) {
      running = false;
      giveUp(H, hero, canvas, err);
      return;
    }
    if (busy) raf = requestAnimationFrame(loop);
    else running = false;
  }

  function kick() {
    if (running || !visible || lost || (typeof document.hidden === 'boolean' && document.hidden)) return;
    if (!scrolling) { stillFrame(); return; }
    running = true;
    lastNow = performance.now();
    raf = requestAnimationFrame(loop);
  }

  function stillFrame() {
    if (lost) return;
    try {
      night = nightTarget;
      step(0.016, performance.now());
      render();
    } catch (err) { giveUp(H, hero, canvas, err); }
  }

  /* ---------- events ---------- */
  function onTheme() {
    nightTarget = readNight();
    if (!scrolling) night = nightTarget;
    kick();
  }
  window.addEventListener('lacy:theme', onTheme);
  try {
    const dark = window.matchMedia('(prefers-color-scheme: dark)');
    if (dark.addEventListener) dark.addEventListener('change', onTheme);
    else if (dark.addListener) dark.addListener(onTheme);
  } catch (e) { /* no media queries */ }

  if (scrolling && H && H.on) H.on(function () { lastActive = performance.now(); kick(); });

  if (finePointer && scrolling) {
    pin.addEventListener('pointermove', function (e) {
      if (e.pointerType === 'touch') return;
      const r = canvas.getBoundingClientRect();
      if (!r.width || !r.height) return;
      ptr.nx = clamp(((e.clientX - r.left) / r.width) * 2 - 1, -1, 1);
      ptr.ny = clamp(-(((e.clientY - r.top) / r.height) * 2 - 1), -1, 1);
      ptr.inside = true;
      lastActive = performance.now();
      if (liquid) liquid.move((ptr.nx + 1) / 2, (ptr.ny + 1) / 2, lastActive);
      kick();
    }, { passive: true });
    pin.addEventListener('pointerleave', function () { ptr.inside = false; if (liquid) liquid.leave(); kick(); }, { passive: true });
  }

  const canvasResizer = new ResizeObserver(function () {
    try { resize(); } catch (e) { /* keep going */ }
    if (running) return;
    if (scrolling) kick(); else stillFrame();
  });
  canvasResizer.observe(canvas);

  const heroWatcher = new IntersectionObserver(function (entries) {
    visible = entries[entries.length - 1].isIntersecting;
    if (visible) kick();
  });
  heroWatcher.observe(hero);

  document.addEventListener('visibilitychange', function () { if (!document.hidden) kick(); });

  canvas.addEventListener('webglcontextlost', function (e) {
    e.preventDefault();
    lost = true;
    if (raf) cancelAnimationFrame(raf);
    raf = 0; running = false;
    hero.classList.remove('is-3d');   // the CSS meadow shows again
  });
  canvas.addEventListener('webglcontextrestored', function () {
    lost = false;
    try { resize(); } catch (e) { /* keep going */ }
    if (scrolling) kick(); else stillFrame();
    requestAnimationFrame(function () { if (!lost && !shaderFailed) hero.classList.add('is-3d'); });
  });

  /* ---------- first frame ---------- */
  resize();
  setTheme(night);
  lastP = progress();
  step(0.016, performance.now());
  render();
  if (shaderFailed) throw new Error('shader compile failed');
  requestAnimationFrame(function () {
    if (shaderFailed) { giveUp(H, hero, canvas, new Error('shader compile failed')); return; }
    if (!lost) hero.classList.add('is-3d');
    kick();   // wind settles after load, then the loop stops
  });
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') boot();
