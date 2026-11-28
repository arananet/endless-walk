// Atmosphere: distant vista loop, windborne particles, layered sky and clouds
// under one shared sun (spec cloud-pass-ride-feel R3, R4, R11 to R14).
//
// Techniques adapted from MengTo/Skills (MIT License):
//   agent-skills/3d/endless-riding-parallax   (vista loop on one landscape transform)
//   agent-skills/3d/ride-particles-and-clouds (corridor recycled particles, shared sun)
// Every ported formula below carries its own credit comment.
//
// Ownership: this module never moves the road, chunks, traffic or splat
// corridors. Only the landscape group receives the vista loop offset.
// Full volumetric raymarched clouds are out of scope (spec scoping decision);
// the cloud layer is a stack of lit, depth-tested sheets instead.

import * as THREE from 'three';
import { hashInts, mulberry32 } from './rng.js';

// ---------------------------------------------------------------- vista loop
export const VISTA_PERIOD = 140; // seconds per finite loop
export const VISTA_SWAY_X = 1.2;
export const VISTA_SWAY_Z = 12;
export const VISTA_NEAR = 340; // m, beyond the last generated chunk (5 x 60 m)
export const VISTA_FAR = 840; // m, inside the 900 m far plane

// Ported from MengTo/Skills (MIT), endless-riding-parallax:
// x = 1.2 * (1 - cos(a)), z = 12 * sin(a), a = 2 pi (t % 140) / 140.
// Both components and their derivatives match at t = 0 and t = 140, so the
// join is continuous in position and velocity.
export function vistaOffset(t) {
  const a = (2 * Math.PI * (((t % VISTA_PERIOD) + VISTA_PERIOD) % VISTA_PERIOD)) / VISTA_PERIOD;
  return { x: VISTA_SWAY_X * (1 - Math.cos(a)), z: VISTA_SWAY_Z * Math.sin(a) };
}

// ---------------------------------------------------------------- particles
export const PARTICLES_DESKTOP = 920;
export const PARTICLES_SMALL = 425;
export const CORRIDOR_LENGTH = 34; // units along z
export const CORRIDOR_AHEAD = 24; // corridor runs rider.z - 24 .. rider.z + 10
const WRAP_FADE = 3;
const SIDE_SPREAD = 14; // m either side of the road centre
const HEIGHT_MIN = 0.3;
const HEIGHT_MAX = 4.8;

// Smaller device: coarse pointer or a short screen side under 768 px.
export function particleCount({ coarsePointer, screenWidth, screenHeight }) {
  const small = coarsePointer || Math.min(screenWidth, screenHeight) < 768;
  return small ? PARTICLES_SMALL : PARTICLES_DESKTOP;
}

// Ported from MengTo/Skills (MIT), ride-particles-and-clouds: positive modulo
// over the corridor so negative travel sums still land in [0, 34).
export function corridorU(s) {
  return ((s % CORRIDOR_LENGTH) + CORRIDOR_LENGTH) % CORRIDOR_LENGTH;
}

export function particleLap(s) {
  return Math.floor(s / CORRIDOR_LENGTH);
}

const ramp = (x, a, b) => Math.min(1, Math.max(0, (x - a) / (b - a)));

// 0 at both wrap ends, 1 inside [3, 31]: the recycle jump is never visible.
export function wrapFade(u) {
  return Math.min(ramp(u, 0, WRAP_FADE), 1 - ramp(u, CORRIDOR_LENGTH - WRAP_FADE, CORRIDOR_LENGTH));
}

// 0 at camera depth <= 0.3 m, 1 from 1.5 to 18 m, 0 at >= 24 m.
export function depthFade(d) {
  return Math.min(ramp(d, 0.3, 1.5), 1 - ramp(d, 18, 24));
}

export function particleAlpha(u, cameraDepth) {
  return wrapFade(u) * depthFade(cameraDepth);
}

// Sideways seed offset for particle i on lap `lap`: changes at the hidden
// boundary so a recycled particle does not retrace the same line.
export function sideOffset(i, lap) {
  return (hashInts(0x51de, i, lap) / 4294967296 - 0.5) * 2 * SIDE_SPREAD;
}

// A camera cut, seek or restart moves travel by more than one corridor in a
// frame; streak history must not span that jump.
export function needsHistoryReset(prevTravel, travel) {
  return Math.abs(travel - prevTravel) > CORRIDOR_LENGTH;
}

// Streak screen length (R13): the distance between a particle's previous and
// current projected positions, or 0 under prefers-reduced-motion, so the
// particle is drawn at its current position only. The particle shader
// applies the same rule through its streakGain uniform.
export function streakLength(prevNdc, curNdc, reducedMotion) {
  if (reducedMotion) return 0;
  return Math.hypot(curNdc.x - prevNdc.x, curNdc.y - prevNdc.y);
}

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

// ---------------------------------------------------------------- clouds
// Ported from MengTo/Skills (MIT), ride-particles-and-clouds: Beer-Lambert
// transmittance per step. The cloud fragment shader below mirrors this
// formula; keep the two in sync.
export function cloudTransmittance(density, stepLength) {
  return Math.exp(-density * stepLength);
}

// ---------------------------------------------------------------- shared sun
// One sun and weather state. Sky, cloud and particle uniforms and the scene
// DirectionalLight in main.js hold these very objects, so a preset change
// mutates them in place and every reader sees it on the next frame.
const SUN_OFFSET_DEFAULT = [-60, 35, 80]; // the original light offset from the rider
export const SUN_DISTANCE = Math.hypot(...SUN_OFFSET_DEFAULT);
const PRESETS = {
  default: {
    direction: SUN_OFFSET_DEFAULT,
    color: 0xff9a5c,
    density: 0.55,
    top: 0x0d1530, mid: 0x3a2a52, horizon: 0xff7a3c, fog: 0x2b1f33,
  },
  sunset: {
    direction: [-30, 6, -100], // low, ahead and left of the rider
    color: 0xff6a2a,
    density: 0.7,
    top: 0x141432, mid: 0x5a2a4e, horizon: 0xff5a1e, fog: 0x3a2230,
  },
};

export const sunState = {
  direction: new THREE.Vector3(),
  color: new THREE.Color(),
  timeOfDay: 'default',
  density: 0.55,
  sky: { top: new THREE.Color(), mid: new THREE.Color(), horizon: new THREE.Color() },
  fog: new THREE.Color(),
};

export function setTimeOfDay(name) {
  const p = PRESETS[name];
  if (!p) throw new Error(`setTimeOfDay: unknown time of day "${name}" (expected ${Object.keys(PRESETS).join(' or ')})`);
  const [x, y, z] = p.direction;
  const len = Math.hypot(x, y, z);
  sunState.direction.set(x / len, y / len, z / len);
  sunState.color.setHex(p.color);
  sunState.timeOfDay = name;
  sunState.density = p.density;
  sunState.sky.top.setHex(p.top);
  sunState.sky.mid.setHex(p.mid);
  sunState.sky.horizon.setHex(p.horizon);
  sunState.fog.setHex(p.fog);
}
setTimeOfDay('default');

// ---------------------------------------------------------------- scene parts
function makeSky(uniforms) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      top: { value: sunState.sky.top },
      mid: { value: sunState.sky.mid },
      horizon: { value: sunState.sky.horizon },
      sunDir: uniforms.sunDir,
      sunColor: uniforms.sunColor,
    },
    vertexShader: `
      varying vec3 vPos;
      void main() {
        vPos = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 top; uniform vec3 mid; uniform vec3 horizon;
      uniform vec3 sunDir; uniform vec3 sunColor;
      varying vec3 vPos;
      void main() {
        vec3 d = normalize(vPos);
        float h = d.y;
        vec3 c = h > 0.25 ? mix(mid, top, smoothstep(0.25, 0.8, h))
                          : mix(horizon, mid, smoothstep(-0.05, 0.25, h));
        float s = max(dot(d, sunDir), 0.0);
        c += sunColor * (pow(s, 900.0) * 3.0 + pow(s, 24.0) * 0.35);
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(700, 32, 16), mat);
  sky.renderOrder = -2;
  return sky;
}

// Jagged ring silhouette at `radius`, base well below the horizon so road
// elevation never reveals its bottom edge.
function silhouetteRing(rng, radius, segments, hMin, hMax, roughness) {
  const pos = [];
  let h = (hMin + hMax) / 2;
  const heights = [];
  for (let i = 0; i < segments; i++) {
    h += (rng() - 0.5) * roughness;
    h = Math.min(hMax, Math.max(hMin, h));
    heights.push(h);
  }
  for (let i = 0; i < segments; i++) {
    const a0 = (i / segments) * Math.PI * 2;
    const a1 = ((i + 1) / segments) * Math.PI * 2;
    const h0 = heights[i], h1 = heights[(i + 1) % segments];
    const x0 = Math.sin(a0) * radius, z0 = Math.cos(a0) * radius;
    const x1 = Math.sin(a1) * radius, z1 = Math.cos(a1) * radius;
    pos.push(x0, -60, z0, x1, -60, z1, x1, h1, z1, x0, -60, z0, x1, h1, z1, x0, h0, z0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return g;
}

// City skyline: a band of flat building silhouettes in the sector ahead.
function skylineGeometry(rng, radius) {
  const pos = [];
  let a = -0.55;
  while (a < 0.55) {
    const w = 0.004 + rng() * 0.012;
    const h = 8 + rng() * rng() * 46;
    const a0 = Math.PI + a, a1 = Math.PI + a + w;
    const x0 = Math.sin(a0) * radius, z0 = Math.cos(a0) * radius;
    const x1 = Math.sin(a1) * radius, z1 = Math.cos(a1) * radius;
    pos.push(x0, -60, z0, x1, -60, z1, x1, h, z1, x0, -60, z0, x1, h, z1, x0, h, z0);
    a += w + rng() * 0.004;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return g;
}

// Vista colours sit between the fog and the horizon so silhouettes read
// against the sky without competing with the play layer.
function makeVista() {
  const landscape = new THREE.Group(); // the one landscape transform
  landscape.name = 'landscape';
  const rng = mulberry32(0xc10d);
  const layers = [
    { geo: silhouetteRing(rng, VISTA_FAR, 180, 18, 92, 14), color: 0x2a2140 },
    { geo: silhouetteRing(rng, 620, 140, 6, 52, 11), color: 0x1f1830 },
    { geo: skylineGeometry(rng, 460), color: 0x18121f },
    { geo: silhouetteRing(rng, VISTA_NEAR, 120, -2, 22, 7), color: 0x140f1a },
  ];
  for (const l of layers) {
    const m = new THREE.Mesh(l.geo, new THREE.MeshBasicMaterial({ color: l.color, fog: false, side: THREE.DoubleSide }));
    m.renderOrder = -1;
    m.frustumCulled = false; // follows the camera; always around it
    landscape.add(m);
  }
  return landscape;
}

const CLOUD_LAYERS = [
  { height: 150, thickness: 1.6, scale: 0.0022, wind: [3.2, 1.1], cover: 0.5 },
  { height: 230, thickness: 2.4, scale: 0.0014, wind: [1.6, 0.4], cover: 0.45 },
];

function makeCloudLayer(layer, i, uniforms) {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthTest: true,
    depthWrite: false,
    fog: false,
    side: THREE.DoubleSide,
    uniforms: {
      sunDir: uniforms.sunDir,
      sunColor: uniforms.sunColor,
      shadeColor: { value: sunState.sky.mid },
      horizonColor: { value: sunState.sky.horizon },
      density: uniforms.density,
      time: uniforms.time,
      thickness: { value: layer.thickness },
      scale: { value: layer.scale },
      wind: { value: new THREE.Vector2(layer.wind[0], layer.wind[1]) },
      cover: { value: layer.cover },
      seed: { value: i * 17.31 },
    },
    vertexShader: `
      varying vec3 vWorld;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWorld = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: `
      uniform vec3 sunDir; uniform vec3 sunColor; uniform vec3 shadeColor; uniform vec3 horizonColor;
      uniform float density; uniform float time; uniform float thickness; uniform float scale;
      uniform vec2 wind; uniform float cover; uniform float seed;
      varying vec3 vWorld;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7)) + seed) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
                   mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
      }
      float fbm(vec2 p) {
        float v = 0.0, a = 0.5;
        for (int k = 0; k < 4; k++) { v += a * noise(p); p *= 2.03; a *= 0.5; }
        return v;
      }
      void main() {
        vec2 p = (vWorld.xz + wind * time) * scale;
        float n = fbm(p);
        float coverage = smoothstep(cover, cover + 0.35, n);
        // Beer-Lambert per layer: transmittance = exp(-density * stepLength),
        // mirrors cloudTransmittance() in atmosphere.js (MengTo/Skills, MIT).
        float stepLength = coverage * thickness;
        float transmittance = exp(-density * stepLength);
        vec3 toCam = normalize(cameraPosition - vWorld);
        float lit = 0.35 + 0.65 * clamp(sunDir.y * 2.5 + 0.3, 0.0, 1.0) * (1.0 - coverage * 0.5);
        float forward = pow(max(dot(-toCam, sunDir), 0.0), 6.0);
        vec3 col = mix(shadeColor * 0.75, sunColor, lit * 0.3 + forward * 0.55);
        float dist = length(vWorld.xz - cameraPosition.xz);
        float horizonFade = 1.0 - smoothstep(380.0, 820.0, dist);
        col = mix(horizonColor * 0.7, col, horizonFade * 0.6 + 0.4);
        gl_FragColor = vec4(col, (1.0 - transmittance) * horizonFade);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1800, 1800, 1, 1), mat);
  mesh.rotation.x = Math.PI / 2;
  mesh.userData.height = layer.height;
  mesh.renderOrder = 1 + i;
  mesh.frustumCulled = false;
  return mesh;
}

// Particle streak quad: endpoints are the previous and current world
// positions, each projected through its own frame's view-projection matrix
// (motion streaks, ported from MengTo/Skills, MIT).
const PARTICLE_VERT = `
  attribute vec3 aCur;
  attribute vec3 aPrev;
  attribute float aAlpha;
  attribute float aSize;
  uniform mat4 prevViewProj;
  uniform vec2 viewport;
  uniform vec3 sunDir;
  uniform float streakGain; // 0 under prefers-reduced-motion, else 1
  varying float vAlpha;
  varying vec2 vQuad;
  varying float vSun;
  void main() {
    vec4 cur = projectionMatrix * viewMatrix * vec4(aCur, 1.0);
    vec4 prev = prevViewProj * vec4(aPrev, 1.0);
    vQuad = position.xy * 2.0;
    vec3 toCam = normalize(cameraPosition - aCur);
    vSun = pow(max(dot(-toCam, sunDir), 0.0), 3.0);
    if (cur.w <= 0.05 || prev.w <= 0.05 || aAlpha <= 0.001) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
    vec2 sc = cur.xy / cur.w * viewport * 0.5;
    vec2 sp = prev.xy / prev.w * viewport * 0.5;
    vec2 axis = sc - sp;
    float len = length(axis);
    len = min(len, 28.0) * streakGain;
    vec2 dir = len > 0.001 ? normalize(axis) : vec2(1.0, 0.0);
    vec2 nrm = vec2(-dir.y, dir.x);
    float r = clamp(aSize * viewport.y / cur.w, 0.6, 4.0);
    // a longer streak spreads the same light over more pixels
    vAlpha = aAlpha * clamp(3.0 * r / (len + 3.0 * r), 0.2, 1.0);
    // position.x: -0.5 at the previous end, +0.5 at the current end
    vec2 s = sc + dir * ((position.x - 0.5) * len + position.x * 2.0 * r) + nrm * position.y * 2.0 * r;
    gl_Position = vec4(s / (viewport * 0.5) * cur.w, cur.z, cur.w);
  }`;

const PARTICLE_FRAG = `
  uniform vec3 sunColor;
  uniform vec3 baseColor;
  varying float vAlpha;
  varying vec2 vQuad;
  varying float vSun;
  void main() {
    float edge = 1.0 - smoothstep(0.4, 1.0, abs(vQuad.y));
    vec3 c = baseColor + sunColor * (0.2 + 0.9 * vSun);
    gl_FragColor = vec4(c * edge * vAlpha * 0.7, 1.0);
  }`;

// ---------------------------------------------------------------- Atmosphere
export class Atmosphere {
  constructor(scene, road, count) {
    this.road = road;
    this.count = count;

    // Shared uniform holders: the values ARE the sunState objects.
    this.uniforms = {
      sunDir: { value: sunState.direction },
      sunColor: { value: sunState.color },
      density: { value: sunState.density },
      time: { value: 0 },
    };

    this.sky = makeSky(this.uniforms);
    scene.add(this.sky);

    this.landscape = makeVista();
    scene.add(this.landscape);

    this.clouds = CLOUD_LAYERS.map((l, i) => makeCloudLayer(l, i, this.uniforms));
    for (const c of this.clouds) scene.add(c);

    this.buildParticles(scene);
    this.prevTravel = 0;
    this.historyValid = false;
  }

  buildParticles(scene) {
    const n = this.count;
    const quad = new THREE.PlaneGeometry(1, 1);
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = quad.index;
    geo.setAttribute('position', quad.getAttribute('position'));
    geo.instanceCount = n;
    this.cur = new Float32Array(n * 3);
    this.prev = new Float32Array(n * 3);
    this.alpha = new Float32Array(n);
    const size = new Float32Array(n);
    // per particle seeds: corridor depth, height offset, flutter phase/rate
    this.seedZ = new Float32Array(n);
    this.seedH = new Float32Array(n);
    this.seedP = new Float32Array(n);
    this.seedF = new Float32Array(n);
    const rng = mulberry32(0xa7e05);
    for (let i = 0; i < n; i++) {
      this.seedZ[i] = rng() * CORRIDOR_LENGTH;
      this.seedH[i] = HEIGHT_MIN + rng() * (HEIGHT_MAX - HEIGHT_MIN);
      this.seedP[i] = rng() * Math.PI * 2;
      this.seedF[i] = 0.6 + rng() * 1.4;
      size[i] = 0.012 + rng() * 0.02;
    }
    const dyn = (arr, k) => new THREE.InstancedBufferAttribute(arr, k).setUsage(THREE.DynamicDrawUsage);
    this.aCur = dyn(this.cur, 3);
    this.aPrev = dyn(this.prev, 3);
    this.aAlpha = dyn(this.alpha, 1);
    geo.setAttribute('aCur', this.aCur);
    geo.setAttribute('aPrev', this.aPrev);
    geo.setAttribute('aAlpha', this.aAlpha);
    geo.setAttribute('aSize', new THREE.InstancedBufferAttribute(size, 1));

    this.particleUniforms = {
      prevViewProj: { value: new THREE.Matrix4() },
      viewport: { value: new THREE.Vector2(1, 1) },
      sunDir: this.uniforms.sunDir,
      sunColor: this.uniforms.sunColor,
      baseColor: { value: new THREE.Color(0x3a3448) },
      streakGain: { value: 1 },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.particleUniforms,
      vertexShader: PARTICLE_VERT,
      fragmentShader: PARTICLE_FRAG,
      transparent: true,
      depthTest: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    });
    // One fixed pool, allocated once, drawn in one instanced draw call.
    this.particles = new THREE.InstancedMesh(geo, mat, n);
    this.particles.frustumCulled = false;
    this.particles.renderOrder = 5;
    const lastViewProj = new THREE.Matrix4();
    const viewProj = new THREE.Matrix4();
    const size2 = new THREE.Vector2();
    this.particles.onBeforeRender = (renderer, _scene, camera) => {
      viewProj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      // no valid previous matrix: draw zero-length streaks this frame
      this.particleUniforms.prevViewProj.value.copy(this.vpValid ? lastViewProj : viewProj);
      lastViewProj.copy(viewProj);
      this.vpValid = true;
      const target = renderer.getRenderTarget(); // the overscanned lens target when w > 0
      if (target) size2.set(target.width, target.height);
      else renderer.getDrawingBufferSize(size2);
      this.particleUniforms.viewport.value.copy(size2);
    };
    this.vpValid = false;
    scene.add(this.particles);
    this.watchReducedMotion();
  }

  // prefers-reduced-motion: read now and on every change, so toggling the OS
  // setting mid-run takes effect on the next frame without a reload.
  watchReducedMotion() {
    const mm = typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia : null;
    const mql = mm ? mm.call(window, REDUCED_MOTION_QUERY) : null;
    this.setReducedMotion(Boolean(mql && mql.matches));
    if (!mql) return;
    const onChange = (e) => this.setReducedMotion(Boolean(e && e.matches));
    if (typeof mql.addEventListener === 'function') mql.addEventListener('change', onChange);
    else if (typeof mql.addListener === 'function') mql.addListener(onChange);
  }

  setReducedMotion(on) {
    this.reducedMotion = on;
    this.particleUniforms.streakGain.value = on ? 0 : 1;
  }

  streakLength(prevNdc, curNdc) {
    return streakLength(prevNdc, curNdc, this.reducedMotion);
  }

  // Zero-length streaks next frame: restart, wipeout start, camera cut.
  resetHistory() {
    this.historyValid = false;
    this.vpValid = false;
  }

  // Keep the backdrop around the rider in menus and on the death cam.
  follow(rider) {
    this.sky.position.set(rider.x, 0, rider.z);
    const o = vistaOffset(this.time || 0);
    this.landscape.position.set(rider.x + o.x, 0, rider.z + o.z);
    for (const c of this.clouds) c.position.set(rider.x, c.userData.height, rider.z);
  }

  // t: game time (s), stops during pause and hit-stop. camera: the rider
  // camera (its saved pose), used for the depth fade.
  update(t, rider, camera) {
    this.time = t;
    this.uniforms.time.value = t;
    this.uniforms.density.value = sunState.density;
    this.follow(rider);

    const travel = rider.travel;
    if (needsHistoryReset(this.prevTravel, travel)) this.resetHistory();
    this.prevTravel = travel;

    camera.updateMatrixWorld(); // this frame's saved pose, not last frame's
    const cam = camera.position;
    const e = camera.matrixWorld.elements; // camera forward is -Z column
    const fx = -e[8], fy = -e[9], fz = -e[10];
    const road = this.road;
    const n = this.count;
    const keep = this.historyValid;
    for (let i = 0; i < n; i++) {
      const flutter = 0.6 * Math.sin(t * this.seedF[i] + this.seedP[i]);
      const s = this.seedZ[i] + travel + flutter;
      // Ported from MengTo/Skills (MIT): z = mod(seedZ + travel + flutter, 34) - 24.
      const u = corridorU(s);
      const z = rider.z + u - CORRIDOR_AHEAD;
      const x = road.centerX(z) + sideOffset(i, particleLap(s)) + 0.4 * Math.sin(t * 0.7 + this.seedP[i] * 3);
      const y = road.heightAt(x, z) + this.seedH[i] + 0.25 * Math.sin(t * this.seedF[i] * 1.3 + this.seedP[i]);
      const j = i * 3;
      const newLap = keep && Math.abs(this.cur[j + 2] - z) > CORRIDOR_LENGTH * 0.5;
      if (keep && !newLap) {
        this.prev[j] = this.cur[j]; this.prev[j + 1] = this.cur[j + 1]; this.prev[j + 2] = this.cur[j + 2];
      } else {
        this.prev[j] = x; this.prev[j + 1] = y; this.prev[j + 2] = z;
      }
      this.cur[j] = x; this.cur[j + 1] = y; this.cur[j + 2] = z;
      const depth = (x - cam.x) * fx + (y - cam.y) * fy + (z - cam.z) * fz;
      this.alpha[i] = particleAlpha(u, depth);
    }
    this.historyValid = true;
    this.aCur.needsUpdate = true;
    this.aPrev.needsUpdate = true;
    this.aAlpha.needsUpdate = true;
  }
}
