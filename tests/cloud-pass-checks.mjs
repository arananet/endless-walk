#!/usr/bin/env node
// Cloud Pass ride feel checks (spec .openspec/specs/cloud-pass-ride-feel/spec.md).
// Plain node, no dependencies. Prints one line per check and a total count,
// exits non-zero on any failure.
//
// Credit: the vista loop continuity, depth parallax ratio, fisheye subject
// scale invariance, optical anchor, corner coverage, particle wrap visibility
// and cloud transmittance checks are ports of the examples/check.mjs files in
// MengTo/Skills (MIT License), agent-skills/3d/endless-riding-parallax,
// agent-skills/3d/scroll-fisheye-dolly-zoom and
// agent-skills/3d/ride-particles-and-clouds.
//
// The game modules import 'three' and '@sparkjsdev/spark' through the page
// importmap, which node cannot resolve. This file registers an in-process
// module hook that resolves those bare specifiers to a stub (a universal
// proxy, plus small working Vector3 and Color classes) so the REAL
// src/atmosphere.js and src/rider.js load headless and their exported pure
// functions are exercised directly. Nothing in this file reimplements the
// functions under test; the pinhole projection below is the test oracle.
//
// Module contract these checks hold the build to (names are the contract):
//
// src/atmosphere.js
//   VISTA_PERIOD = 140 (written literally as `VISTA_PERIOD = 140`)
//   VISTA_NEAR, VISTA_FAR              vista distance band in metres
//   vistaOffset(t) -> { x, z }         R4 loop offset for game time t (s)
//   particleCount({ coarsePointer, screenWidth, screenHeight }) -> 920 | 425
//   CORRIDOR_LENGTH = 34, CORRIDOR_AHEAD = 24
//   corridorU(s) -> positive modulo of s over 34
//   wrapFade(u), depthFade(cameraDepth), particleAlpha(u, cameraDepth)
//   particleLap(s) -> floor(s / 34)
//   sideOffset(i, lap) -> number, deterministic from (i, lap) via hashInts
//   needsHistoryReset(prevTravel, travel) -> true when |jump| > 34
//   cloudTransmittance(density, stepLength) -> exp(-density * stepLength)
//   sunState { direction {x,y,z} unit, color (hex number or Color), timeOfDay, density }
//   setTimeOfDay('default' | 'sunset')  mutates sunState IN PLACE (same objects)
//   class Atmosphere with resetHistory()
//
// src/rider.js
//   COCKPIT_ANCHOR = { x: 0, y: -0.30, z: -0.55 } (camera local)
//   lensSpread(w), lensCurve(w), easeLens(w, wTarget, dt)
//   lensPose(saved, w) -> { position, quaternion, fov, anchor, shift }
//     saved = { position {x,y,z}, quaternion {x,y,z,w}, fov (deg) }; never
//     mutates saved; shift {x,y} is an NDC offset added after projection
//     (0,0 when absent) that keeps the anchor at its w = 0 screen point.
//   barrelSample(uv, center, curve, aspect) -> {x,y}
//     delta = uv - center, r2 = (delta.x*aspect)^2 + delta.y^2,
//     sample = center + delta * (1 + curve*r2) / (1 + curve)
//   lensOverscan(curve, center, aspect) -> o >= 1; source uv s is inside the
//     overscanned target when |s - 0.5| <= o / 2 on both axes.
//   Rider instance: travel (single station), z === -travel, lensTarget,
//     lensW, lensEnabled (main.js sets it true only while playing); wheel,
//     lens keys and two-touch pinch update lensTarget.
//   Digit0 / Numpad0 keydown sets lensTarget 0 (lens reset, S6.6).
//   LENS_PASS_FRAG: the final-pass fragment shader source, the one home of
//     the GLSL barrel line; main.js imports it (S8.4).
//
// src/atmosphere.js (loopback 1)
//   streakLength(prevNdc, curNdc, reducedMotion) -> screen length of a
//     particle streak in NDC units, 0 when reducedMotion (S13.3).
//   Atmosphere instance: reducedMotion (read from
//     matchMedia('(prefers-reduced-motion: reduce)') at construction and on
//     its change event), streakLength(prevNdc, curNdc) using that flag.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import url from 'node:url';
import { spawnSync } from 'node:child_process';
import * as nodeModule from 'node:module';

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const SRC = path.resolve(process.env.CLOUD_PASS_SRC_DIR || path.join(ROOT, 'src'));
const IS_CHILD = process.env.CLOUD_PASS_CHILD === '1';
const THIS_ORDER = process.env.ANVIL_WORK_ORDER_ID === 'wo-gh-1';

// ---------------------------------------------------------------- stub setup
const universalStore = new WeakMap();
function universal() {
  const target = function () {};
  const store = Object.create(null);
  const proxy = new Proxy(target, {
    get(_t, p) {
      if (p === Symbol.toPrimitive) return () => 0;
      if (p === Symbol.iterator) return function* () {};
      if (p === 'then') return undefined;
      if (p in store) return store[p];
      if (p === 'length') return 0;
      const v = universal();
      store[p] = v;
      return v;
    },
    set(_t, p, v) { store[p] = v; return true; },
    has(_t, p) { return p in store; },
    apply() { return universal(); },
    construct() { return universal(); },
  });
  universalStore.set(proxy, store);
  return proxy;
}
function withFallback(obj) {
  return new Proxy(obj, {
    get(t, p, r) {
      if (p in t || typeof p === 'symbol' || p === 'then') return Reflect.get(t, p, r);
      return universal();
    },
  });
}
class Vector3 {
  constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; this.isVector3 = true; return withFallback(this); }
  set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
  copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
  clone() { return new Vector3(this.x, this.y, this.z); }
  add(v) { this.x += v.x; this.y += v.y; this.z += v.z; return this; }
  sub(v) { this.x -= v.x; this.y -= v.y; this.z -= v.z; return this; }
  addScaledVector(v, s) { this.x += v.x * s; this.y += v.y * s; this.z += v.z * s; return this; }
  multiplyScalar(s) { this.x *= s; this.y *= s; this.z *= s; return this; }
  divideScalar(s) { return this.multiplyScalar(1 / s); }
  dot(v) { return this.x * v.x + this.y * v.y + this.z * v.z; }
  lengthSq() { return this.dot(this); }
  length() { return Math.sqrt(this.lengthSq()); }
  normalize() { return this.divideScalar(this.length() || 1); }
  lerp(v, a) { this.x += (v.x - this.x) * a; this.y += (v.y - this.y) * a; this.z += (v.z - this.z) * a; return this; }
  setFromSphericalCoords(r, phi, theta) {
    const s = Math.sin(phi) * r;
    this.x = s * Math.sin(theta); this.y = Math.cos(phi) * r; this.z = s * Math.cos(theta); return this;
  }
}
class Color {
  constructor(a, g, b) { this.r = 1; this.g = 1; this.b = 1; this.isColor = true; if (a !== undefined) this.set(a, g, b); return withFallback(this); }
  setHex(h) { h = Math.floor(h); this.r = ((h >> 16) & 255) / 255; this.g = ((h >> 8) & 255) / 255; this.b = (h & 255) / 255; return this; }
  getHex() { return (Math.round(this.r * 255) << 16) ^ (Math.round(this.g * 255) << 8) ^ Math.round(this.b * 255); }
  setRGB(r, g, b) { this.r = r; this.g = g; this.b = b; return this; }
  set(a, g, b) {
    if (g !== undefined) return this.setRGB(a, g, b);
    if (typeof a === 'number') return this.setHex(a);
    if (a && a.isColor) return this.copy(a);
    return this;
  }
  copy(c) { this.r = c.r; this.g = c.g; this.b = c.b; return this; }
  clone() { return new Color(this.r, this.g, this.b); }
  lerp(c, a) { this.r += (c.r - this.r) * a; this.g += (c.g - this.g) * a; this.b += (c.b - this.b) * a; return this; }
}
// Recording stubs (S11.2): materials keep their constructor parameters over
// the three.js defaults (depthTest true, depthWrite true), and every
// InstancedMesh records (geometry, material, count), so a check can read the
// flags off the particle material itself instead of searching source text.
const recorded = { instanced: [], materials: [] };
class Material {
  constructor(params = {}) {
    this.depthTest = true; this.depthWrite = true; this.transparent = false;
    Object.assign(this, params);
    this.isMaterial = true;
    recorded.materials.push(this);
    return withFallback(this);
  }
  setValues(p) { Object.assign(this, p); }
  dispose() {}
}
class ShaderMaterial extends Material {}
class RawShaderMaterial extends Material {}
class MeshBasicMaterial extends Material {}
class InstancedMesh {
  constructor(geometry, material, count) {
    this.geometry = geometry; this.material = material; this.count = count; this.isInstancedMesh = true;
    recorded.instanced.push(this);
    return withFallback(this);
  }
}
const RECORDING = { ShaderMaterial, RawShaderMaterial, MeshBasicMaterial, InstancedMesh };
globalThis.__cloudPassStub = { universal, Vector3, Color, ...RECORDING };

// Export names each bare specifier needs, collected from the source tree.
function bareExports() {
  const map = new Map();
  const add = (spec, name) => { if (!map.has(spec)) map.set(spec, new Set()); if (name) map.get(spec).add(name); };
  let files = [];
  try { files = fs.readdirSync(SRC).filter((f) => f.endsWith('.js')); } catch { files = []; }
  for (const f of files) {
    const text = fs.readFileSync(path.join(SRC, f), 'utf8');
    for (const m of text.matchAll(/import\s+([^'";]*?)\s+from\s+['"]([^'".][^'"]*)['"]/g)) {
      const clause = m[1], spec = m[2];
      add(spec);
      const named = clause.match(/\{([^}]*)\}/);
      if (named) for (const part of named[1].split(',')) {
        const name = part.trim().split(/\s+as\s+/)[0].trim();
        if (name) add(spec, name);
      }
      const ns = clause.match(/\*\s+as\s+(\w+)/);
      if (ns) for (const u of text.matchAll(new RegExp('\\b' + ns[1] + '\\.([A-Za-z_$][\\w$]*)', 'g'))) add(spec, u[1]);
    }
  }
  for (const n of ['Vector3', 'Color', ...Object.keys(RECORDING)]) add('three', n);
  return map;
}
const BARE = bareExports();
function stubSource(spec) {
  const names = [...(BARE.get(spec) || [])].filter((n) => n !== 'default');
  const lines = ['const S = globalThis.__cloudPassStub;'];
  for (const n of names) {
    if (spec === 'three' && (n === 'Vector3' || n === 'Color' || n in RECORDING)) lines.push(`export const ${n} = S.${n};`);
    else lines.push(`export const ${n} = S.universal();`);
  }
  lines.push('export default S.universal();');
  return lines.join('\n');
}
const isBare = (s) => !s.startsWith('.') && !s.startsWith('/') && !s.startsWith('node:') && !s.startsWith('file:') && !s.startsWith('data:') && !nodeModule.builtinModules.includes(s);
if (typeof nodeModule.registerHooks === 'function') {
  nodeModule.registerHooks({
    resolve(specifier, context, next) {
      if (isBare(specifier)) return { url: 'cloudpass-stub:' + encodeURIComponent(specifier), shortCircuit: true };
      return next(specifier, context);
    },
    load(u, context, next) {
      if (u.startsWith('cloudpass-stub:')) {
        return { format: 'module', source: stubSource(decodeURIComponent(u.slice('cloudpass-stub:'.length))), shortCircuit: true };
      }
      return next(u, context);
    },
  });
} else {
  console.error('FAIL: node with module.registerHooks (>= 22.15) is required');
  process.exit(1);
}

// Fake browser globals the modules may read at load or construction.
function fakeTarget(extra = {}) {
  const listeners = {};
  return Object.assign({
    listeners,
    addEventListener(type, fn, opts) { (listeners[type] ||= []).push({ fn, opts }); },
    removeEventListener(type, fn) { listeners[type] = (listeners[type] || []).filter((l) => l.fn !== fn); },
  }, extra);
}
globalThis.window = fakeTarget({ innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1, location: { search: '' }, matchMedia: () => ({ matches: false, addEventListener() {} }) });
globalThis.screen ??= { width: 1920, height: 1080 };
globalThis.document ??= fakeTarget({ createElement: () => universal(), getElementById: () => universal() });
globalThis.matchMedia ??= window.matchMedia;

// ---------------------------------------------------------------- harness
const results = [];
async function check(name, fn) {
  try {
    const r = await fn();
    if (r === 'skip') { results.push({ name, status: 'SKIP' }); console.log(`SKIP ${name}`); return; }
    results.push({ name, status: 'PASS' }); console.log(`PASS ${name}`);
  } catch (e) {
    results.push({ name, status: 'FAIL' }); console.log(`FAIL ${name}: ${e && e.message ? e.message : e}`);
  }
}
function assert(cond, msg) { if (!cond) throw new Error(msg); }
function near(a, b, tol, msg) {
  if (!(Number.isFinite(a) && Math.abs(a - b) <= tol)) throw new Error(`${msg}: got ${a}, want ${b} +/- ${tol}`);
}
function fn(mod, name, file) {
  if (!mod) throw new Error(`${file} did not load`);
  if (typeof mod[name] !== 'function') throw new Error(`${file} does not export function ${name}`);
  return mod[name];
}
const srcText = (f) => { try { return fs.readFileSync(path.join(SRC, f), 'utf8'); } catch { return null; } };
const rootText = (f) => { try { return fs.readFileSync(path.join(ROOT, f), 'utf8'); } catch { return null; } };

async function load(file) {
  try { return { mod: await import(url.pathToFileURL(path.join(SRC, file)).href), err: null }; }
  catch (e) { return { mod: null, err: e }; }
}
const A = await load('atmosphere.js');
const R = await load('rider.js');
const ROAD = await load('road.js');
const atm = A.mod, rid = R.mod;
const need = (m, file) => { if (!m.mod) throw new Error(`${file} failed to load: ${m.err && m.err.message}`); return m.mod; };

// ---------------------------------------------------------------- math oracle
function qRotate(q, v) {
  const { x: qx, y: qy, z: qz, w: qw } = q;
  const ix = qw * v.x + qy * v.z - qz * v.y;
  const iy = qw * v.y + qz * v.x - qx * v.z;
  const iz = qw * v.z + qx * v.y - qy * v.x;
  const iw = -qx * v.x - qy * v.y - qz * v.z;
  return {
    x: ix * qw + iw * -qx + iy * -qz - iz * -qy,
    y: iy * qw + iw * -qy + iz * -qx - ix * -qz,
    z: iz * qw + iw * -qz + ix * -qy - iy * -qx,
  };
}
const qConj = (q) => ({ x: -q.x, y: -q.y, z: -q.z, w: q.w });
function qFromEuler(x, y, z) { // XYZ order, as three.js Euler default
  const c1 = Math.cos(x / 2), c2 = Math.cos(y / 2), c3 = Math.cos(z / 2);
  const s1 = Math.sin(x / 2), s2 = Math.sin(y / 2), s3 = Math.sin(z / 2);
  return { x: s1 * c2 * c3 + c1 * s2 * s3, y: c1 * s2 * c3 - s1 * c2 * s3, z: c1 * c2 * s3 + s1 * s2 * c3, w: c1 * c2 * c3 - s1 * s2 * s3 };
}
// Pinhole projection of a world point through a pose, returns NDC.
function project(p, pose, aspect) {
  const rel = { x: p.x - pose.position.x, y: p.y - pose.position.y, z: p.z - pose.position.z };
  const c = qRotate(qConj(pose.quaternion), rel);
  const t = Math.tan((pose.fov * Math.PI) / 360);
  const sh = pose.shift || { x: 0, y: 0 };
  return { x: c.x / -c.z / (t * aspect) + sh.x, y: c.y / -c.z / t + sh.y };
}
const addV = (a, b) => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
const W_SET = [0, 0.25, 0.5, 0.75, 1];
const ASPECT = 16 / 9;
function savedPose(fov = 74) {
  return { position: { x: 1.7, y: 1.35, z: -120 }, quaternion: qFromEuler(-0.04, 0.3, 0.1), fov };
}
function deepFreeze(o) { for (const v of Object.values(o)) if (v && typeof v === 'object') deepFreeze(v); return Object.freeze(o); }

// ---------------------------------------------------------------- rider harness
function fakeCamera() {
  const v = () => ({ x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } });
  return { position: v(), rotation: v(), quaternion: { x: 0, y: 0, z: 0, w: 1 }, fov: 74, aspect: ASPECT,
    add() {}, lookAt() {}, updateProjectionMatrix() {}, updateMatrixWorld() {} };
}
function fakeRoad() {
  return { centerX: () => 0, roadY: () => 0, pathX: () => 0, heightAt: () => 0, laneCenterX: () => 0 };
}
function makeRider() {
  const mod = need(R, 'src/rider.js');
  assert(typeof mod.Rider === 'function', 'src/rider.js does not export Rider');
  globalThis.window.listeners && Object.keys(globalThis.window.listeners).forEach((k) => delete globalThis.window.listeners[k]);
  const canvas = fakeTarget({ clientWidth: 1280, clientHeight: 720, getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 720 }) });
  const rider = new mod.Rider(fakeCamera(), canvas, fakeRoad());
  return { rider, canvas };
}
function makeEvent(type, props) {
  return Object.assign({ type, defaultPrevented: false, repeat: false, button: 0,
    preventDefault() { this.defaultPrevented = true; }, stopPropagation() {} }, props);
}
function dispatch(canvas, type, ev) {
  for (const l of canvas.listeners[type] || []) l.fn(ev);
  for (const l of window.listeners[type] || []) l.fn(ev);
}
const touch = (x, y, id = 0) => ({ identifier: id, clientX: x, clientY: y });

// ================================================================ R1 / C1
await check('S1.1 travel station: 120 frames at 38 m/s give travel 76.0 and rider.z -76.0', () => {
  const { rider } = makeRider();
  assert(typeof rider.travel === 'number', 'rider.travel is not a number (single travel station missing)');
  near(rider.travel, 0, 0, 'travel at start');
  rider.speed = 38;
  for (let i = 0; i < 120; i++) rider.update(1 / 60);
  near(rider.travel, 76, 1e-9, 'travel after 120 frames');
  near(rider.z, -76, 1e-9, 'rider.z after 120 frames');
  assert(Object.is(rider.z, -rider.travel), 'rider.z must equal -travel exactly');
});
await check('S1.1 travel readers: main.js reads rider.travel for score, road, splats and #go-distance', () => {
  const main = srcText('main.js');
  assert(main, 'src/main.js missing');
  assert(/travel/.test(main), 'main.js never reads travel');
  const goLine = main.split('\n').find((l) => l.includes("'go-distance'"));
  assert(goLine && /travel/.test(goLine), '#go-distance readout does not derive from travel');
  assert(!/rider\.distance\b/.test(main), 'main.js still reads rider.distance (second accumulator)');
});
await check('S1.2 distance score: sum of per-frame travel deltas over 120 frames equals 76 points, as speed*dt did', () => {
  const { rider } = makeRider();
  rider.speed = 38;
  let score = 0, legacy = 0;
  for (let i = 0; i < 120; i++) {
    const before = rider.travel;
    rider.update(1 / 60);
    score += rider.travel - before;
    legacy += rider.speed * (1 / 60);
  }
  near(score, 76, 1e-9, 'distance score from travel deltas');
  near(score, legacy, 1e-9, 'travel delta score vs legacy speed*dt score');
});
await check('S1.3 one accumulator: exactly one `+=`/`-=` of speed * dt across main, rider, road, atmosphere', () => {
  const hits = [];
  for (const f of ['main.js', 'rider.js', 'road.js', 'atmosphere.js']) {
    const t = srcText(f);
    if (t === null) throw new Error(`src/${f} missing`);
    t.split('\n').forEach((line, i) => {
      const code = line.replace(/\/\/.*$/, '');
      if (/(\+=|-=)[^;]*\bspeed\s*\*\s*dt\b/.test(code)) hits.push(`${f}:${i + 1}`);
    });
  }
  assert(hits.length === 1, `expected 1 travel advance, found ${hits.length}: ${hits.join(', ')}`);
});
await check('S1.4 restart: travel 500 then reset() gives travel 0, rider.z 0, next frame delta from 0', () => {
  const { rider } = makeRider();
  rider.speed = 38;
  while (rider.travel < 500) rider.update(1 / 60);
  assert(rider.travel >= 500, 'travel did not reach 500');
  rider.reset();
  near(rider.travel, 0, 0, 'travel after reset');
  assert(rider.z === 0, `rider.z after reset is ${rider.z}`);
  const main = srcText('main.js') || '';
  const restartBody = (main.match(/function restart\(\)\s*\{[\s\S]*?\n  \}/) || [''])[0];
  assert(/rider\.reset\(\)/.test(restartBody), 'restart() does not call rider.reset()');
});

// ================================================================ R2 / C2
await check('S2.1 road constants: CHUNK_LENGTH 60, CHUNKS_AHEAD 5, CHUNKS_BEHIND 2', () => {
  const m = need(ROAD, 'src/road.js');
  assert(m.CHUNK_LENGTH === 60 && m.CHUNKS_AHEAD === 5 && m.CHUNKS_BEHIND === 2,
    `got ${m.CHUNK_LENGTH}/${m.CHUNKS_AHEAD}/${m.CHUNKS_BEHIND}`);
});
await check('S2.1 chunk generation unchanged vs base ref (run evidence, wo-gh-1 only)', () => {
  if (!THIS_ORDER || IS_CHILD) return 'skip';
  const candidates = [process.env.ANVIL_BASE_REF, 'origin/main', 'main', '595f2cd'].filter(Boolean);
  let base = null;
  for (const ref of candidates) {
    const r = spawnSync('git', ['show', `${ref}:src/road.js`], { cwd: ROOT, encoding: 'utf8' });
    if (r.status === 0) { base = r.stdout; break; }
  }
  assert(base, 'no base ref found to compare src/road.js against');
  const now = rootText('src/road.js');
  const gen = (t) => t.slice(t.indexOf('  buildChunk(i) {'));
  const consts = (t) => t.split('\n').filter((l) => /^export const (CHUNK_LENGTH|CHUNKS_AHEAD|CHUNKS_BEHIND|LANES|LANE_WIDTH|ROAD_HALF|SHOULDER)\b/.test(l)).join('\n');
  assert(gen(base) === gen(now), 'src/road.js chunk generation (buildChunk onward) changed');
  assert(consts(base) === consts(now), 'src/road.js chunk constants changed');
});

// ================================================================ R3 / C3
await check('S3.1 landscape transform: offset at t 35 is (1.2, 12); only atmosphere.js applies it', () => {
  const m = need(A, 'src/atmosphere.js');
  const o = fn(m, 'vistaOffset', 'src/atmosphere.js')(35);
  near(o.x, 1.2, 1e-9, 'x at t 35'); near(o.z, 12, 1e-9, 'z at t 35');
  for (const f of ['road.js', 'traffic.js', 'splats.js']) {
    const t = srcText(f) || '';
    assert(!/vistaOffset|landscape|atmosphere/i.test(t), `src/${f} references the vista loop`);
  }
  const main = srcText('main.js') || '';
  assert(!/vistaOffset/.test(main), 'main.js applies vistaOffset itself; only the landscape group may receive it');
  assert(typeof m.VISTA_NEAR === 'number' && typeof m.VISTA_FAR === 'number', 'VISTA_NEAR / VISTA_FAR not exported');
  assert(m.VISTA_NEAR >= 300 && m.VISTA_FAR <= 880 && m.VISTA_NEAR < m.VISTA_FAR, `vista band ${m.VISTA_NEAR}..${m.VISTA_FAR} outside 300..880`);
});

// ================================================================ R4 / C4
await check('S4.1 vista loop: position and velocity continuous across the 140 s join', () => {
  const m = need(A, 'src/atmosphere.js');
  const off = fn(m, 'vistaOffset', 'src/atmosphere.js');
  assert(m.VISTA_PERIOD === 140, `VISTA_PERIOD is ${m.VISTA_PERIOD}`);
  const a = off(139.99), b = off(140.01);
  assert(Math.abs(a.x - b.x) < 0.02 && Math.abs(a.z - b.z) < 0.02, `jump across join (${a.x},${a.z}) -> (${b.x},${b.z})`);
  const h = 1e-3;
  const vel = (t) => { const p = off(t + h), q = off(t - h); return { x: (p.x - q.x) / (2 * h), z: (p.z - q.z) / (2 * h) }; };
  const vl = vel(140 - 2 * h), vr = vel(140 + 2 * h);
  assert(Math.abs(vl.x - vr.x) < 1e-3 && Math.abs(vl.z - vr.z) < 1e-3, `velocity jump (${vl.x},${vl.z}) vs (${vr.x},${vr.z})`);
  const v0 = vel(70);
  assert(Math.abs(v0.z) > 0.1, 'vista loop does not move (z velocity at t 70 is ~0)');
});
await check('S4.2 vista loop: t 0, 35, 70, 105 give (0,0), (1.2,12), (2.4,0), (1.2,-12)', () => {
  const off = fn(need(A, 'src/atmosphere.js'), 'vistaOffset', 'src/atmosphere.js');
  const want = [[0, 0, 0], [35, 1.2, 12], [70, 2.4, 0], [105, 1.2, -12], [140, 0, 0], [175, 1.2, 12]];
  for (const [t, x, z] of want) { const o = off(t); near(o.x, x, 1e-9, `x at t ${t}`); near(o.z, z, 1e-9, `z at t ${t}`); }
});

// ================================================================ R5 / C5
await check('S5.1 depth parallax: 10 unit marker moves ~10x the 100 unit marker for a 1 unit sideways move (fov 74, 16:9)', () => {
  const lensPose = fn(need(R, 'src/rider.js'), 'lensPose', 'src/rider.js');
  const base = { position: { x: 0, y: 0, z: 0 }, quaternion: { x: 0, y: 0, z: 0, w: 1 }, fov: 74 };
  const moved = { position: { x: 1, y: 0, z: 0 }, quaternion: { x: 0, y: 0, z: 0, w: 1 }, fov: 74 };
  const p0 = lensPose(base, 0), p1 = lensPose(moved, 0);
  near(p0.fov, 74, 1e-9, 'w 0 render fov');
  const near10 = { x: 0, y: 0, z: -10 }, far100 = { x: 0, y: 0, z: -100 };
  const dNear = Math.abs(project(near10, p1, ASPECT).x - project(near10, p0, ASPECT).x);
  const dFar = Math.abs(project(far100, p1, ASPECT).x - project(far100, p0, ASPECT).x);
  const ratio = dNear / dFar;
  assert(ratio >= 9.9 && ratio <= 10.1, `ratio ${ratio}`);
});

// ================================================================ R6 / C6
await check('S6.1 lens input: two wheel notches from 0.95 clamp to 1.0; two Equal keys from 0.05 clamp to 0.0', () => {
  const { rider, canvas } = makeRider();
  rider.lensEnabled = true;
  rider.lensTarget = 0.95;
  for (let i = 0; i < 2; i++) dispatch(canvas, 'wheel', makeEvent('wheel', { deltaY: 100, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, target: canvas }));
  near(rider.lensTarget, 1, 1e-12, 'lensTarget after wheel');
  rider.lensTarget = 0.05;
  for (let i = 0; i < 2; i++) dispatch(canvas, 'keydown', makeEvent('keydown', { code: 'Equal', key: '=' }));
  near(rider.lensTarget, 0, 1e-12, 'lensTarget after Equal keys');
  rider.lensTarget = 0.5;
  dispatch(canvas, 'keydown', makeEvent('keydown', { code: 'Minus', key: '-' }));
  near(rider.lensTarget, 0.6, 1e-9, 'lensTarget after Minus key');
  const wheelL = (canvas.listeners.wheel || []).concat(window.listeners.wheel || [])[0];
  assert(wheelL && wheelL.opts && wheelL.opts.passive === false, 'wheel listener must be registered with { passive: false }');
});
await check('R6 lens input: two-touch pinch in by 40 px widens by 0.1 (fingers together = wider)', () => {
  const { rider, canvas } = makeRider();
  rider.lensEnabled = true;
  rider.lensTarget = 0.2;
  const a0 = touch(500, 300, 0), b0 = touch(700, 300, 1);
  dispatch(canvas, 'touchstart', makeEvent('touchstart', { touches: [a0, b0], changedTouches: [b0], target: canvas }));
  const a1 = touch(520, 300, 0), b1 = touch(680, 300, 1);
  dispatch(canvas, 'touchmove', makeEvent('touchmove', { touches: [a1, b1], changedTouches: [a1, b1], target: canvas }));
  near(rider.lensTarget, 0.3, 1e-9, 'lensTarget after pinch in 40 px');
});
await check('S6.2 lens easing: w reaches >= 0.95 in 0.45 s and is frame-rate independent at 30/60/144 Hz', () => {
  const ease = fn(need(R, 'src/rider.js'), 'easeLens', 'src/rider.js');
  const run = (hz) => {
    let w = 0, t = 0; const dt = 1 / hz;
    while (t + dt <= 0.45 + 1e-12) { w = ease(w, 1, dt); t += dt; }
    if (0.45 - t > 1e-12) w = ease(w, 1, 0.45 - t);
    return w;
  };
  const w60 = run(60), w30 = run(30), w144 = run(144);
  assert(w60 >= 0.95, `w after 0.45 s at 60 Hz is ${w60}`);
  assert(w60 <= 1, `w overshoots: ${w60}`);
  assert(Math.abs(w30 - w60) < 0.01 && Math.abs(w144 - w60) < 0.01, `30/60/144 Hz give ${w30}/${w60}/${w144}`);
  near(ease(0.4, 0.4, 1 / 60), 0.4, 1e-12, 'easing at target stays put');
});
await check('S6.3 modified wheel: ctrlKey wheel leaves lensTarget and defaultPrevented false', () => {
  const { rider, canvas } = makeRider();
  rider.lensEnabled = true;
  rider.lensTarget = 0.4;
  for (const mod of ['ctrlKey', 'metaKey', 'altKey', 'shiftKey']) {
    const ev = makeEvent('wheel', { deltaY: 100, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, [mod]: true, target: canvas });
    dispatch(canvas, 'wheel', ev);
    near(rider.lensTarget, 0.4, 0, `lensTarget after ${mod} wheel`);
    assert(ev.defaultPrevented === false, `${mod} wheel was preventDefault-ed`);
  }
  const plain = makeEvent('wheel', { deltaY: 100, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, target: canvas });
  dispatch(canvas, 'wheel', plain);
  assert(plain.defaultPrevented === true, 'unmodified wheel was not preventDefault-ed');
});
await check('S6.4 one-touch steer: 90 px drag gives touchSteer 1 and lensTarget unchanged', () => {
  const { rider, canvas } = makeRider();
  rider.lensEnabled = true;
  rider.lensTarget = 0.3;
  const t0 = touch(400, 400);
  dispatch(canvas, 'touchstart', makeEvent('touchstart', { touches: [t0], changedTouches: [t0], target: canvas }));
  const t1 = touch(490, 400);
  dispatch(canvas, 'touchmove', makeEvent('touchmove', { touches: [t1], changedTouches: [t1], target: canvas }));
  near(rider.touchSteer, 1, 1e-12, 'touchSteer');
  near(rider.lensTarget, 0.3, 0, 'lensTarget');
});
await check('S6.5 lens input ignored outside play: lensEnabled false blocks wheel, keys and pinch; main.js gates it', () => {
  const { rider, canvas } = makeRider();
  rider.lensEnabled = false;
  rider.lensTarget = 0.5;
  dispatch(canvas, 'wheel', makeEvent('wheel', { deltaY: 100, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, target: canvas }));
  dispatch(canvas, 'keydown', makeEvent('keydown', { code: 'Minus' }));
  dispatch(canvas, 'keydown', makeEvent('keydown', { code: 'NumpadAdd' }));
  const a0 = touch(500, 300, 0), b0 = touch(700, 300, 1);
  dispatch(canvas, 'touchstart', makeEvent('touchstart', { touches: [a0, b0], changedTouches: [b0], target: canvas }));
  const a1 = touch(560, 300, 0), b1 = touch(640, 300, 1);
  dispatch(canvas, 'touchmove', makeEvent('touchmove', { touches: [a1, b1], changedTouches: [a1, b1], target: canvas }));
  near(rider.lensTarget, 0.5, 0, 'lensTarget while disabled');
  const main = srcText('main.js') || '';
  assert(/lensEnabled\s*=/.test(main), 'main.js never sets rider.lensEnabled from the game state');
});

// ================================================================ R7 / C7
await check('S7.1 dolly zoom: handlebar projected width within 1% of w 0 for w 0..1 (savedFov 74)', () => {
  const lensPose = fn(need(R, 'src/rider.js'), 'lensPose', 'src/rider.js');
  const saved = deepFreeze(savedPose(74));
  const anchorW = addV(saved.position, qRotate(saved.quaternion, { x: 0, y: -0.30, z: -0.55 }));
  const half = qRotate(saved.quaternion, { x: 0.31, y: 0, z: 0 });
  const left = { x: anchorW.x - half.x, y: anchorW.y - half.y, z: anchorW.z - half.z };
  const right = addV(anchorW, half);
  const width = (w) => { const p = lensPose(saved, w); return Math.hypot(project(right, p, ASPECT).x - project(left, p, ASPECT).x, project(right, p, ASPECT).y - project(left, p, ASPECT).y); };
  const w0 = width(0);
  assert(w0 > 0.1, `w 0 handlebar width ${w0} implausible`);
  for (const w of W_SET) { const r = width(w) / w0; assert(Math.abs(r - 1) <= 0.01, `w ${w}: width ratio ${r}`); }
});
await check('S7.2 dolly zoom: spread 1, 1.18, 1.36, 1.54, 1.72 and anchor NDC fixed within 1e-6 (optical anchor)', () => {
  const m = need(R, 'src/rider.js');
  const spread = fn(m, 'lensSpread', 'src/rider.js');
  const lensPose = fn(m, 'lensPose', 'src/rider.js');
  const want = [1, 1.18, 1.36, 1.54, 1.72];
  W_SET.forEach((w, i) => near(spread(w), want[i], 1e-9, `spread(${w})`));
  assert(m.COCKPIT_ANCHOR && m.COCKPIT_ANCHOR.x === 0 && m.COCKPIT_ANCHOR.y === -0.30 && m.COCKPIT_ANCHOR.z === -0.55, 'COCKPIT_ANCHOR is not (0, -0.30, -0.55)');
  const saved = deepFreeze(savedPose(74));
  const anchorW = addV(saved.position, qRotate(saved.quaternion, m.COCKPIT_ANCHOR));
  const a0 = project(anchorW, lensPose(saved, 0), ASPECT);
  for (const w of W_SET) {
    const p = lensPose(saved, w);
    const t0 = Math.tan((saved.fov * Math.PI) / 360);
    near(Math.tan((p.fov * Math.PI) / 360), spread(w) * t0, 1e-9, `tan(fov/2) at w ${w}`);
    const want = { x: anchorW.x + (saved.position.x - anchorW.x) / spread(w), y: anchorW.y + (saved.position.y - anchorW.y) / spread(w), z: anchorW.z + (saved.position.z - anchorW.z) / spread(w) };
    near(p.position.x, want.x, 1e-9, `camera x at w ${w}`); near(p.position.y, want.y, 1e-9, `camera y at w ${w}`); near(p.position.z, want.z, 1e-9, `camera z at w ${w}`);
    const a = project(anchorW, p, ASPECT);
    assert(Math.abs(a.x - a0.x) <= 1e-6 && Math.abs(a.y - a0.y) <= 1e-6, `w ${w}: anchor NDC (${a.x}, ${a.y}) vs w 0 (${a0.x}, ${a0.y})`);
  }
});
await check('S7.3 dolly zoom: savedFov 82 (punch kick) at w 1 keeps render fov finite and below 179', () => {
  const p = fn(need(R, 'src/rider.js'), 'lensPose', 'src/rider.js')(deepFreeze(savedPose(82)), 1);
  assert(Number.isFinite(p.fov) && p.fov < 179 && p.fov > 82, `render fov ${p.fov}`);
});

// ================================================================ R8 / C8
await check('S8.1 barrel pass: curve 0, 0.01875, 0.075, 0.16875, 0.30 and all four corners inside the overscan', () => {
  const m = need(R, 'src/rider.js');
  const curveOf = fn(m, 'lensCurve', 'src/rider.js');
  const sample = fn(m, 'barrelSample', 'src/rider.js');
  const overscan = fn(m, 'lensOverscan', 'src/rider.js');
  const lensPose = fn(m, 'lensPose', 'src/rider.js');
  const want = [0, 0.01875, 0.075, 0.16875, 0.30];
  W_SET.forEach((w, i) => near(curveOf(w), want[i], 1e-9, `curve(${w})`));
  const saved = deepFreeze(savedPose(74));
  const anchorW = addV(saved.position, qRotate(saved.quaternion, { x: 0, y: -0.30, z: -0.55 }));
  const ndc = project(anchorW, lensPose(saved, 0), ASPECT);
  const center = { x: (ndc.x + 1) / 2, y: (ndc.y + 1) / 2 };
  for (const w of W_SET) {
    const c = curveOf(w);
    const o = overscan(c, center, ASPECT);
    assert(Number.isFinite(o) && o >= 1, `w ${w}: overscan ${o}`);
    for (const corner of [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }]) {
      const s = sample(corner, center, c, ASPECT);
      assert(Math.abs(s.x - 0.5) <= o / 2 + 1e-9 && Math.abs(s.y - 0.5) <= o / 2 + 1e-9,
        `w ${w}: corner (${corner.x},${corner.y}) samples (${s.x}, ${s.y}) outside overscan ${o}`);
    }
  }
  const s = sample({ x: 1, y: 1 }, { x: 0.5, y: 0.5 }, 0.3, 1);
  near(s.x, 0.5 + 0.5 * (1.15 / 1.3), 1e-9, 'formula sample x at aspect 1');
  near(s.y, 0.5 + 0.5 * (1.15 / 1.3), 1e-9, 'formula sample y at aspect 1');
});
await check('S8.2 barrel pass: output uv at the center samples the center (anchored on the rider subject)', () => {
  const sample = fn(need(R, 'src/rider.js'), 'barrelSample', 'src/rider.js');
  for (const c of [{ x: 0.5, y: 0.138 }, { x: 0.31, y: 0.77 }]) {
    for (const curve of [0.01875, 0.3]) {
      const s = sample({ x: c.x, y: c.y }, c, curve, ASPECT);
      near(s.x, c.x, 1e-12, 'sample x'); near(s.y, c.y, 1e-12, 'sample y');
    }
  }
});

// ================================================================ R9 / C9
await check('S9.1 w 0 unchanged: lensPose(saved, 0) returns the saved pose bit-identical and never mutates it', () => {
  const lensPose = fn(need(R, 'src/rider.js'), 'lensPose', 'src/rider.js');
  for (const fov of [74, 82, 55, 63.3]) { // base, punch fovKick 8, wipeout lerp target, mid lerp
    const saved = deepFreeze(savedPose(fov));
    const p = lensPose(saved, 0);
    assert(p.position.x === saved.position.x && p.position.y === saved.position.y && p.position.z === saved.position.z, `w 0 position changed at fov ${fov}`);
    assert(p.fov === saved.fov, `w 0 fov ${p.fov} != ${saved.fov}`);
    const q = p.quaternion;
    assert(q.x === saved.quaternion.x && q.y === saved.quaternion.y && q.z === saved.quaternion.z && q.w === saved.quaternion.w, 'w 0 quaternion changed');
    const sh = p.shift || { x: 0, y: 0 };
    assert(sh.x === 0 && sh.y === 0, 'w 0 has a projection shift');
    lensPose(saved, 1); // frozen input: any write would throw in strict mode
  }
  const main = srcText('main.js') || '';
  assert(main.includes('renderer.render(scene, camera)'), 'main.js no longer renders the rider camera directly at w 0');
});
await check('S9.2 no accumulated error: 1000 random-w frames then easing to 0 leave the next pose identical to a no-input run', () => {
  const m = need(R, 'src/rider.js');
  const lensPose = fn(m, 'lensPose', 'src/rider.js');
  const ease = fn(m, 'easeLens', 'src/rider.js');
  let seed = 7;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const saved = deepFreeze(savedPose(74));
  let w = 0;
  for (let i = 0; i < 1000; i++) { w = ease(w, rnd(), 1 / 60); lensPose(saved, w); }
  let n = 0;
  while (w >= 1e-4 && n++ < 10000) w = ease(w, 0, 1 / 60);
  assert(w < 1e-4, `w did not ease below 1e-4 (${w})`);
  const lensed = lensPose(saved, 0), clean = lensPose(deepFreeze(savedPose(74)), 0);
  near(lensed.position.x, clean.position.x, 1e-9, 'x'); near(lensed.position.y, clean.position.y, 1e-9, 'y');
  near(lensed.position.z, clean.position.z, 1e-9, 'z'); near(lensed.fov, clean.fov, 1e-9, 'fov');
});

// ================================================================ R11 / C11
await check('S11.1 particle pool: 920 on desktop, 425 on a smaller device (coarse pointer or min side < 768)', () => {
  const count = fn(need(A, 'src/atmosphere.js'), 'particleCount', 'src/atmosphere.js');
  const cases = [
    [{ coarsePointer: false, screenWidth: 1920, screenHeight: 1080 }, 920],
    [{ coarsePointer: false, screenWidth: 1024, screenHeight: 768 }, 920],
    [{ coarsePointer: false, screenWidth: 1024, screenHeight: 767 }, 425],
    [{ coarsePointer: true, screenWidth: 1920, screenHeight: 1080 }, 425],
    [{ coarsePointer: false, screenWidth: 390, screenHeight: 844 }, 425],
  ];
  for (const [arg, want] of cases) { const got = count(arg); assert(got === want, `${JSON.stringify(arg)} -> ${got}, want ${want}`); }
});
await check('S11.2 particle pool (inspection part): one InstancedMesh, depthTest true, depthWrite false in atmosphere.js', () => {
  const t = srcText('atmosphere.js');
  assert(t, 'src/atmosphere.js missing');
  const n = (t.match(/new\s+THREE\.InstancedMesh\s*\(|new\s+InstancedMesh\s*\(/g) || []).length;
  assert(n === 1, `expected one InstancedMesh construction, found ${n}`);
  assert(/depthWrite\s*:\s*false/.test(t) && /depthTest\s*:\s*true/.test(t), 'particle material must set depthTest: true and depthWrite: false');
});

// ================================================================ R12 / C12
await check('S12.1 corridor recycling: positive modulo maps -5 to 29 and 69 to 1 over the 34 unit corridor', () => {
  const m = need(A, 'src/atmosphere.js');
  const u = fn(m, 'corridorU', 'src/atmosphere.js');
  assert(m.CORRIDOR_LENGTH === 34 && m.CORRIDOR_AHEAD === 24, `corridor ${m.CORRIDOR_LENGTH}/${m.CORRIDOR_AHEAD}`);
  near(u(-5), 29, 1e-12, 'u(-5)'); near(u(69), 1, 1e-12, 'u(69)');
  near(u(0), 0, 1e-12, 'u(0)'); near(u(34), 0, 1e-12, 'u(34)'); near(u(-34 * 1000 - 0.5), 33.5, 1e-9, 'u far negative');
  for (const s of [-1e5, -33.9, -0.1, 0, 12.3, 1e5 + 0.7]) { const v = u(s); assert(v >= 0 && v < 34, `u(${s}) = ${v} outside [0, 34)`); }
});
await check('S12.2 wrap visibility: alpha 0 at u 0 and 34 (and 1e-6 inside), 1 at u 17 with camera depth 10', () => {
  const m = need(A, 'src/atmosphere.js');
  const alpha = fn(m, 'particleAlpha', 'src/atmosphere.js');
  const wrap = fn(m, 'wrapFade', 'src/atmosphere.js');
  for (const uu of [0, 1e-6, 34 - 1e-6, 34]) near(alpha(uu, 10), 0, 1e-5, `alpha(u ${uu})`);
  near(alpha(17, 10), 1, 1e-12, 'alpha(17, 10)');
  near(wrap(1.5), 0.5, 1e-9, 'wrapFade(1.5)'); near(wrap(32.5), 0.5, 1e-9, 'wrapFade(32.5)');
  near(wrap(3), 1, 1e-9, 'wrapFade(3)'); near(wrap(31), 1, 1e-9, 'wrapFade(31)');
});
await check('S12.3 depth fade: alpha 0 at camera depth 0.2 and 30; ramps 0.3..1.5 and 18..24', () => {
  const m = need(A, 'src/atmosphere.js');
  const alpha = fn(m, 'particleAlpha', 'src/atmosphere.js');
  const depth = fn(m, 'depthFade', 'src/atmosphere.js');
  near(alpha(17, 0.2), 0, 1e-12, 'alpha at depth 0.2'); near(alpha(17, 30), 0, 1e-12, 'alpha at depth 30');
  const want = [[0.3, 0], [0.9, 0.5], [1.5, 1], [18, 1], [21, 0.5], [24, 0], [-2, 0]];
  for (const [d, v] of want) near(depth(d), v, 1e-9, `depthFade(${d})`);
});

// ================================================================ R13 / C13
await check('S13.1 wrap reseed: >= 99% of 920 particles change sideways offset from lap k to k+1; same (i, lap) repeats', () => {
  const m = need(A, 'src/atmosphere.js');
  const side = fn(m, 'sideOffset', 'src/atmosphere.js');
  const lap = fn(m, 'particleLap', 'src/atmosphere.js');
  assert(lap(33.9) === 0 && lap(34) === 1 && lap(-0.1) === -1 && lap(69) === 2, 'particleLap is not floor(s / 34)');
  for (const k of [0, 7, -3]) {
    let changed = 0;
    for (let i = 0; i < 920; i++) {
      const a = side(i, k), b = side(i, k + 1);
      assert(Number.isFinite(a) && Number.isFinite(b), `non-finite offset for (${i}, ${k})`);
      assert(a === side(i, k), `sideOffset(${i}, ${k}) not deterministic`);
      if (a !== b) changed++;
    }
    assert(changed / 920 >= 0.99, `lap ${k}: only ${changed}/920 changed`);
  }
  const t = srcText('atmosphere.js') || '';
  assert(/hashInts/.test(t), 'sideOffset must use src/rng.js hashInts');
});
await check('S13.2 history reset: a 100 unit travel jump forces reset, a normal frame does not; restart resets history', () => {
  const m = need(A, 'src/atmosphere.js');
  const reset = fn(m, 'needsHistoryReset', 'src/atmosphere.js');
  assert(reset(500, 600) === true, '100 unit jump');
  assert(reset(600, 500) === true, '100 unit jump backwards');
  assert(reset(500, 500 + 38 / 60) === false, 'normal frame');
  assert(reset(0, 34) === false && reset(0, 34.001) === true, '34 unit boundary');
  assert(typeof m.Atmosphere === 'function' && typeof m.Atmosphere.prototype.resetHistory === 'function', 'Atmosphere.prototype.resetHistory missing');
  const main = srcText('main.js') || '';
  const restartBody = (main.match(/function restart\(\)\s*\{[\s\S]*?\n  \}/) || [''])[0];
  assert(/resetHistory\(\)/.test(restartBody), 'restart() does not reset the streak history');
  const n = (main.match(/resetHistory\(\)/g) || []).length;
  assert(n >= 2, `resetHistory() called ${n} time(s) in main.js; restart and wipeout start both need it`);
});

// ================================================================ R14 / C14
await check('S14.1 shared sun: setTimeOfDay mutates one sunState in place; default matches the current palette', () => {
  const m = need(A, 'src/atmosphere.js');
  const set = fn(m, 'setTimeOfDay', 'src/atmosphere.js');
  const sun = m.sunState;
  assert(sun && sun.direction, 'sunState.direction not exported');
  const dirRef = sun.direction, colRef = sun.color;
  const hex = (c) => (typeof c === 'number' ? c : c && typeof c.getHex === 'function' ? c.getHex() : NaN);
  const unit = (d) => Math.hypot(d.x, d.y, d.z);
  set('default');
  const L = Math.hypot(-60, 35, 80);
  near(dirRef.x, -60 / L, 1e-9, 'default sun x'); near(dirRef.y, 35 / L, 1e-9, 'default sun y'); near(dirRef.z, 80 / L, 1e-9, 'default sun z');
  assert(hex(sun.color) === 0xff9a5c, `default sun colour ${hex(sun.color).toString(16)}`);
  assert(sun.timeOfDay === 'default', `timeOfDay ${sun.timeOfDay}`);
  const y0 = dirRef.y;
  set('sunset');
  assert(sun.direction === dirRef, 'setTimeOfDay replaced the direction object (copies would desync readers)');
  if (colRef && typeof colRef === 'object') assert(sun.color === colRef, 'setTimeOfDay replaced the colour object');
  near(unit(dirRef), 1, 1e-9, 'sunset direction length');
  assert(dirRef.y < y0 && dirRef.y > -0.2, `sunset elevation ${dirRef.y} not lower than default ${y0}`);
  assert(sun.timeOfDay === 'sunset', `timeOfDay ${sun.timeOfDay}`);
  const c = hex(sun.color), gOverR = (h) => ((h >> 8) & 255) / Math.max(1, (h >> 16) & 255);
  assert(gOverR(c) < gOverR(0xff9a5c), `sunset colour ${c.toString(16)} is not warmer`);
  set('default');
  near(dirRef.y, y0, 1e-12, 'default restored');
  const main = srcText('main.js') || '';
  assert(/sunState/.test(main), 'main.js DirectionalLight does not read sunState');
  assert(/[?&]?tod/.test(main) && /setTimeOfDay\(/.test(main), "main.js does not read ?tod and call setTimeOfDay");
});
await check('S14.2 cloud transmittance: 4 steps of 0.5 at density 0.8 multiply to exp(-1.6)', () => {
  const tr = fn(need(A, 'src/atmosphere.js'), 'cloudTransmittance', 'src/atmosphere.js');
  let prod = 1;
  for (let i = 0; i < 4; i++) prod *= tr(0.8, 0.5);
  near(prod, Math.exp(-0.8 * 2.0), 1e-9, 'product of per-step transmittance');
  near(tr(0, 0.5), 1, 1e-12, 'zero density'); near(tr(0.8, 2.0), Math.exp(-1.6), 1e-12, 'single 2.0 step');
});

// ================================================================ R16 to R18
await check('S16.1 wiring: scripts/test.sh runs these checks and scans the new spec files and tests for dashes', () => {
  const t = rootText('scripts/test.sh');
  assert(t && /node\s+tests\/cloud-pass-checks\.mjs/.test(t), 'scripts/test.sh does not run tests/cloud-pass-checks.mjs');
  for (const p of ["'.openspec/specs/cloud-pass-ride-feel.spec.yaml'", "'.openspec/specs/cloud-pass-ride-feel/spec.md'", "'tests'"]) {
    assert(t.includes(p), `em dash scan list missing ${p}`);
  }
});
await check('S16.2 self test: a copy of src with VISTA_PERIOD 139 makes these checks exit non-zero', () => {
  if (IS_CHILD) return 'skip';
  const real = srcText('atmosphere.js');
  assert(real, 'src/atmosphere.js missing');
  assert(/VISTA_PERIOD\s*=\s*140\b/.test(real), 'atmosphere.js must declare VISTA_PERIOD = 140 literally');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cloud-pass-'));
  try {
    for (const f of fs.readdirSync(SRC)) if (f.endsWith('.js')) fs.copyFileSync(path.join(SRC, f), path.join(tmp, f));
    fs.writeFileSync(path.join(tmp, 'atmosphere.js'), real.replace(/VISTA_PERIOD\s*=\s*140\b/, 'VISTA_PERIOD = 139'));
    const r = spawnSync(process.execPath, [url.fileURLToPath(import.meta.url)], {
      env: { ...process.env, CLOUD_PASS_SRC_DIR: tmp, CLOUD_PASS_CHILD: '1', ANVIL_WORK_ORDER_ID: '' }, encoding: 'utf8',
    });
    assert(r.status !== 0, 'checks passed against a broken vista period');
    assert(/FAIL S4\./.test(r.stdout), 'broken period was not caught by an S4 check');
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});
await check('S17.1 README: ANVIL attribution link and MengTo/Skills MIT credit', () => {
  const t = rootText('README.md') || '';
  assert(t.includes('[Made with ANVIL, an open source software factory.](https://anvil.arananet.net)'), 'ANVIL attribution line missing');
  assert(/MengTo\/Skills[^\n]*MIT|MIT[^\n]*MengTo\/Skills/.test(t), 'MengTo/Skills MIT credit missing');
});
await check('S18.1 guardrails: no npm dependencies, no bundler config, no em or en dash in the write set', () => {
  const pkg = JSON.parse(rootText('package.json'));
  for (const k of ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies']) {
    assert(!pkg[k] || Object.keys(pkg[k]).length === 0, `package.json gained ${k}`);
  }
  assert(!pkg.scripts || !pkg.scripts.build, 'package.json gained a build script');
  for (const f of ['vite.config.js', 'vite.config.mjs', 'webpack.config.js', 'rollup.config.js', 'esbuild.config.js']) {
    assert(!fs.existsSync(path.join(ROOT, f)), `bundler config ${f} added`);
  }
  const files = ['src/atmosphere.js', 'src/main.js', 'src/rider.js', 'src/road.js', 'index.html', 'tests/cloud-pass-checks.mjs',
    'scripts/test.sh', 'README.md', '.openspec/specs/cloud-pass-ride-feel/spec.md', '.openspec/specs/cloud-pass-ride-feel.spec.yaml'];
  const bad = [];
  for (const f of files) {
    const t = rootText(f);
    if (t === null) { bad.push(`${f} (missing)`); continue; }
    if (/[\u2013\u2014]/.test(t)) bad.push(f);
  }
  assert(bad.length === 0, `dash or missing file: ${bad.join(', ')}`);
});

// ================================================================ loopback 1 (L1 to L4)
// Runs this file against a mutated copy of src (CLOUD_PASS_SRC_DIR) and
// returns the child result. mutate(files) edits { name: text } in place.
function runMutated(mutate) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cloud-pass-mut-'));
  try {
    const files = {};
    for (const f of fs.readdirSync(SRC)) if (f.endsWith('.js')) files[f] = fs.readFileSync(path.join(SRC, f), 'utf8');
    mutate(files);
    for (const [f, text] of Object.entries(files)) fs.writeFileSync(path.join(tmp, f), text);
    return spawnSync(process.execPath, [url.fileURLToPath(import.meta.url)], {
      env: { ...process.env, CLOUD_PASS_SRC_DIR: tmp, CLOUD_PASS_CHILD: '1', ANVIL_WORK_ORDER_ID: '' }, encoding: 'utf8',
    });
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}
// Spans [start, end) of every `new THREE.<ctor>(...)` call, parens matched.
function callSpans(text, ctor) {
  const spans = [];
  const re = new RegExp('new\\s+(?:THREE\\.)?' + ctor + '\\s*\\(', 'g');
  for (const m of text.matchAll(re)) {
    const open = m.index + m[0].length - 1;
    let depth = 0, i = open;
    for (; i < text.length; i++) {
      if (text[i] === '(') depth++;
      else if (text[i] === ')' && --depth === 0) break;
    }
    spans.push({ start: m.index, open, close: i });
  }
  return spans;
}
// Wraps the parameter object of the chosen material calls so the given
// flags override whatever the source sets: new X(__cpMut(<params>, flags)).
function overrideMaterials(text, pick, flags) {
  const spans = ['ShaderMaterial', 'RawShaderMaterial', 'MeshBasicMaterial']
    .flatMap((c) => callSpans(text, c)).sort((a, b) => b.open - a.open);
  const inst = text.search(/new\s+(?:THREE\.)?InstancedMesh\s*\(/);
  const shader = spans.filter((s) => /ShaderMaterial\s*\($/.test(text.slice(s.start, s.open + 1)) && s.start < inst);
  const particle = shader.sort((a, b) => b.start - a.start)[0];
  let out = text, n = 0;
  for (const s of spans.sort((a, b) => b.open - a.open)) {
    if (!pick(s === particle)) continue;
    out = out.slice(0, s.open + 1) + '__cpMut(' + out.slice(s.open + 1, s.close) + ', ' + JSON.stringify(flags) + ')' + out.slice(s.close);
    n++;
  }
  if (!particle || n === 0) throw new Error('could not locate the particle material call before new THREE.InstancedMesh in atmosphere.js');
  return out + '\nfunction __cpMut(p, f) { return Object.assign({}, p, f); }\n';
}
// Controllable matchMedia for '(prefers-reduced-motion: reduce)'.
function installMatchMedia(reduced) {
  const mql = { matches: reduced, media: '(prefers-reduced-motion: reduce)', listeners: [],
    addEventListener(type, f) { if (type === 'change') this.listeners.push(f); },
    removeEventListener() {}, addListener(f) { this.listeners.push(f); }, removeListener() {} };
  const idle = { matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} };
  const mm = (q) => (/prefers-reduced-motion\s*:\s*reduce/.test(q) ? mql : idle);
  window.matchMedia = mm; globalThis.matchMedia = mm;
  return mql;
}
function makeAtmosphere({ reduced = false } = {}) {
  const m = need(A, 'src/atmosphere.js');
  assert(typeof m.Atmosphere === 'function', 'src/atmosphere.js does not export Atmosphere');
  const mql = installMatchMedia(reduced);
  recorded.instanced.length = 0; recorded.materials.length = 0;
  const scene = { children: [], add(o) { this.children.push(o); } };
  const count = fn(m, 'particleCount', 'src/atmosphere.js')({ coarsePointer: false, screenWidth: 1920, screenHeight: 1080 });
  const atmo = new m.Atmosphere(scene, { centerX: () => 0, roadY: () => 0, heightAt: () => 0, pathX: () => 0 }, count);
  return { atmo, mql, count, instanced: recorded.instanced.slice() };
}

await check('S6.6 lens reset: Digit0 and Numpad0 set lensTarget 0 while playing; w eases from 0.7 below 1e-4 in 1.5 s and main.js then renders directly', () => {
  const m = need(R, 'src/rider.js');
  for (const code of ['Digit0', 'Numpad0']) {
    const { rider, canvas } = makeRider();
    rider.lensEnabled = true;
    rider.lensTarget = 0.7;
    dispatch(canvas, 'keydown', makeEvent('keydown', { code, key: '0' }));
    assert(rider.lensTarget === 0, `${code}: lensTarget ${rider.lensTarget}, want 0`);
    rider.lensEnabled = false;
    rider.lensTarget = 0.7;
    dispatch(canvas, 'keydown', makeEvent('keydown', { code, key: '0' }));
    assert(rider.lensTarget === 0.7, `${code} outside play changed lensTarget to ${rider.lensTarget}`);
  }
  const ease = fn(m, 'easeLens', 'src/rider.js');
  assert(m.LENS_EPSILON === 1e-4, `LENS_EPSILON ${m.LENS_EPSILON}, want 1e-4`);
  let w = 0.7;
  for (let i = 0; i < 90; i++) w = ease(w, 0, 1 / 60);
  assert(w < m.LENS_EPSILON && w >= 0, `w after 1.5 s is ${w}, want below 1e-4`);
  near(w, 0.7 * Math.exp(-10), 1e-6, 'w after 1.5 s');
  const main = srcText('main.js') || '';
  assert(/if\s*\(\s*w\s*<\s*LENS_EPSILON\s*\)\s*\{\s*renderer\.render\(scene,\s*camera\);/.test(main),
    'main.js does not render renderer.render(scene, camera) directly when w < LENS_EPSILON');
});

const BARREL_LINE = 'vec2 s = center + d * (1.0 + curve * r2) / (1.0 + curve);';
await check('S8.4 one barrel source: LENS_PASS_FRAG in rider.js carries the sampling line once, main.js imports it, barrelSample matches the reference', () => {
  const m = need(R, 'src/rider.js');
  const frag = m.LENS_PASS_FRAG;
  assert(typeof frag === 'string', 'src/rider.js does not export LENS_PASS_FRAG as a string');
  assert(frag.split(BARREL_LINE).length - 1 === 1, `LENS_PASS_FRAG must contain \`${BARREL_LINE}\` exactly once`);
  for (const u of ['center', 'curve']) assert(new RegExp('uniform\\s+\\w+\\s+' + u + '\\b').test(frag), `LENS_PASS_FRAG lacks uniform ${u}`);
  const main = srcText('main.js') || '';
  assert(/import\s*\{[^}]*\bLENS_PASS_FRAG\b[^}]*\}\s*from\s*['"]\.\/rider\.js['"]/.test(main), 'main.js does not import LENS_PASS_FRAG from ./rider.js');
  assert(/fragmentShader\s*:\s*LENS_PASS_FRAG\b/.test(main), 'main.js distortion pass does not use fragmentShader: LENS_PASS_FRAG');
  for (const f of fs.readdirSync(SRC).filter((x) => x.endsWith('.js'))) {
    const n = srcText(f).split('(1.0 + curve * r2)').length - 1;
    assert(f === 'rider.js' ? n === 1 : n === 0, `${f} contains (1.0 + curve * r2) ${n} time(s)`);
  }
  const sample = fn(m, 'barrelSample', 'src/rider.js');
  const curve = 0.30, center = { x: 0.5, y: 0.42 }, aspect = 16 / 9, uv = { x: 0, y: 0 };
  const dx = uv.x - center.x, dy = uv.y - center.y;
  const r2 = (dx * aspect) ** 2 + dy ** 2;
  const k = (1 + curve * r2) / (1 + curve);
  const s = sample(uv, center, curve, aspect);
  near(s.x, center.x + dx * k, 1e-9, 'barrelSample x'); near(s.y, center.y + dy * k, 1e-9, 'barrelSample y');
});
await check('S8.4 mutation probe: LENS_PASS_FRAG changed to (1.0 + 2.0 * curve * r2) turns the suite red', () => {
  if (IS_CHILD) return 'skip';
  const r = runMutated((files) => {
    assert(files['rider.js'] && files['rider.js'].includes('(1.0 + curve * r2)'), 'rider.js has no (1.0 + curve * r2) to mutate');
    files['rider.js'] = files['rider.js'].replace('(1.0 + curve * r2)', '(1.0 + 2.0 * curve * r2)');
  });
  assert(r.status !== 0, 'checks passed against a mutated barrel line');
  assert(/FAIL S8\.4 one barrel source/.test(r.stdout), 'mutated barrel line was not caught by S8.4');
});

await check('S11.2 particle material: the pool InstancedMesh material has depthTest true and depthWrite false', () => {
  const { count, instanced } = makeAtmosphere();
  const pool = instanced.filter((im) => im.count === count);
  assert(pool.length === 1, `expected one InstancedMesh with count ${count}, found ${pool.length} (of ${instanced.length})`);
  const mat = pool[0].material;
  assert(mat && mat.isMaterial, 'particle InstancedMesh has no recorded material');
  assert(typeof mat.vertexShader === 'string' && typeof mat.fragmentShader === 'string', 'particle material is not a shader material');
  assert(mat.depthTest === true, `particle material depthTest ${mat.depthTest}, want true`);
  assert(mat.depthWrite === false, `particle material depthWrite ${mat.depthWrite}, want false`);
});
await check('S11.3 mutation probes: particle depthWrite true or depthTest false fails S11.2; sky and cloud materials changed do not', () => {
  if (IS_CHILD) return 'skip';
  for (const flags of [{ depthWrite: true }, { depthTest: false }]) {
    const r = runMutated((files) => { files['atmosphere.js'] = overrideMaterials(files['atmosphere.js'], (isParticle) => isParticle, flags); });
    assert(r.status !== 0, `particle material ${JSON.stringify(flags)} passed the suite`);
    assert(/FAIL S11\.2 particle material/.test(r.stdout), `particle material ${JSON.stringify(flags)} not caught by S11.2`);
  }
  const r = runMutated((files) => { files['atmosphere.js'] = overrideMaterials(files['atmosphere.js'], (isParticle) => !isParticle, { depthWrite: true }); });
  assert(/PASS S11\.2 particle material/.test(r.stdout), 'sky or cloud material change (depthWrite true) broke the S11.2 particle check');
});

await check('S13.3 reduced motion: streak length 0 under prefers-reduced-motion, 0.05 otherwise; a change event flips it', () => {
  const m = need(A, 'src/atmosphere.js');
  const len = fn(m, 'streakLength', 'src/atmosphere.js');
  const prev = { x: 0.1, y: -0.2 }, cur = { x: 0.13, y: -0.24 }; // moves 0.05 NDC
  assert(len(prev, cur, true) === 0, `reduced motion streak ${len(prev, cur, true)}`);
  near(len(prev, cur, false), 0.05, 1e-9, 'full motion streak');
  near(len(cur, cur, false), 0, 1e-12, 'no motion streak');
  const off = makeAtmosphere({ reduced: false });
  assert(off.atmo.reducedMotion === false, `reducedMotion ${off.atmo.reducedMotion} with the preference off`);
  near(off.atmo.streakLength(prev, cur), 0.05, 1e-9, 'instance streak with motion allowed');
  assert(off.mql.listeners.length >= 1, 'Atmosphere does not listen for the reduced motion change event');
  off.mql.matches = true;
  for (const l of off.mql.listeners) l({ matches: true, media: off.mql.media });
  assert(off.atmo.reducedMotion === true, 'change event did not turn reduced motion on');
  assert(off.atmo.streakLength(prev, cur) === 0, 'after the change event streaks are not zero length');
  const on = makeAtmosphere({ reduced: true });
  assert(on.atmo.reducedMotion === true, 'reduced motion preference not read at construction');
  assert(on.atmo.streakLength(prev, cur) === 0, 'reduced motion at construction still draws streaks');
  assert(on.instanced.filter((im) => im.count === on.count).length === 1, 'reduced motion changed the particle pool');
});

await check('S17.1 README lens copy: direction sentence, pinch line and 0 reset present; old ambiguous wording gone', () => {
  const t = rootText('README.md') || '';
  for (const s of ['Minus or wheel down widens the fisheye, Equal/plus or wheel up narrows it.',
    'pinch two fingers together to widen the fisheye and apart to narrow it', '0 resets the lens']) {
    assert(t.includes(s), `README.md missing: ${s}`);
  }
  assert(!t.includes('widen or narrow the fisheye lens'), 'README.md still says "widen or narrow the fisheye lens"');
});

const html = () => rootText('index.html') || '';
const hintText = () => ((html().match(/<div id="hint">([\s\S]*?)<\/div>/) || [])[1] || '').trim();
const keysText = () => ((html().match(/<p class="keys">([\s\S]*?)<\/p>/) || [])[1] || '');
await check('S19.1 in-game lens copy: #hint and the start card .keys teach widen, narrow and reset', () => {
  const hint = hintText();
  const want = 'A/D or arrows to steer &middot; Q/E or click left/right half to punch &middot; Minus/wheel down widens fisheye, Equal/wheel up narrows, 0 resets &middot; P pause';
  for (const s of ['Minus/wheel down widens fisheye', 'Equal/wheel up narrows', '0 resets']) assert(hint.includes(s), `#hint missing: ${s}`);
  assert(hint === want, `#hint text is "${hint}"`);
  const keys = keysText();
  for (const s of ['Minus or wheel down widens the fisheye, Equal/plus or wheel up narrows it, 0 resets it.',
    'pinch two fingers together to widen the fisheye and apart to narrow it.']) assert(keys.includes(s), `.keys missing: ${s}`);
  const [desktop, mobile] = keys.split(/<br\s*\/?>/);
  assert(desktop && desktop.includes('Minus or wheel down widens'), 'lens direction sentence is not on the Desktop line');
  assert(mobile && mobile.includes('pinch two fingers together'), 'pinch sentence is not on the Mobile line');
});
await check('S19.2 existing copy kept: steer, punch, pause, hits and near miss text still present', () => {
  const hint = hintText(), keys = keysText();
  for (const s of ['A/D or arrows to steer', 'Q/E or click left/right half to punch', 'P pause']) assert(hint.includes(s), `#hint lost: ${s}`);
  for (const s of ['Desktop: A/D or arrows to steer, Q/E or click left/right half to punch.', 'Mobile: drag to steer, tap left/right half to punch.',
    '3 hits and you wipe out. Near misses pay +50.']) assert(keys.includes(s), `.keys lost: ${s}`);
});
await check('R19 hint layout: #hint keeps 12px and pointer-events none, wraps (white-space normal) inside calc(100vw - 24px)', () => {
  const rule = (html().match(/#hint\s*\{([^}]*)\}/) || [])[1];
  assert(rule, 'no #hint CSS rule in index.html');
  const decl = (p) => ((rule.match(new RegExp('(?:^|[;\\s])' + p + '\\s*:\\s*([^;]+)')) || [])[1] || '').trim();
  assert(decl('font-size') === '12px', `font-size ${decl('font-size')}`);
  assert(decl('pointer-events') === 'none', `pointer-events ${decl('pointer-events')}`);
  assert(decl('white-space') === 'normal', `white-space ${decl('white-space') || '(unset)'}, want normal`);
  assert(/^calc\(\s*100vw\s*-\s*24px\s*\)$/.test(decl('max-width')), `max-width ${decl('max-width') || '(unset)'}`);
});

await check('S20.1 decision record: 0001 records lensPose, LENS_PASS_FRAG, sunState and setTimeOfDay with context, decision, consequences', () => {
  const t = rootText('brain/decisions/0001-cloud-pass-lens-and-shared-sun.md');
  assert(t !== null, 'brain/decisions/0001-cloud-pass-lens-and-shared-sun.md missing');
  for (const s of ['Context', 'Decision', 'Consequences']) assert(new RegExp('^\\s*(#+\\s*|\\*\\*)?' + s + '\\b', 'm').test(t), `heading or label ${s} missing`);
  for (const s of ['lensPose', 'LENS_PASS_FRAG', 'sunState', 'setTimeOfDay', 'wo-gh-1']) assert(t.includes(s), `term ${s} missing`);
  assert(/status\W*accepted/i.test(t), 'status accepted missing');
  assert(!/[\u2013\u2014]/.test(t), 'em or en dash in the decision record');
});

// Manual or capture-only scenarios (evidence, never a check; see builder report):
// S3.2, S8.3, S9.3, S10.1, S14.3 (captures), S11.2 draw-call count, S15.1 (frame timing).

// ---------------------------------------------------------------- summary
const pass = results.filter((r) => r.status === 'PASS').length;
const fail = results.filter((r) => r.status === 'FAIL').length;
const skip = results.filter((r) => r.status === 'SKIP').length;
console.log(`cloud-pass checks: ${results.length} total, ${pass} passed, ${fail} failed, ${skip} skipped`);
process.exit(fail ? 1 : 0);
