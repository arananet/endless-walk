// First-person motorcycle rider: constant speed, lane steering, punch combat.
// The camera sits where the rider's head is; handlebars and arms are real
// meshes parented to the camera at the bottom of the frame. Punching is a
// procedural arm swing with a short active hitbox window.

import * as THREE from 'three';
import { clamp, lerp } from './rng.js';
import { ROAD_HALF } from './road.js';

export const RIDER_SPEED = 38; // m/s, reads like ~140 km/h with the FOV kick
export const EYE_HEIGHT = 1.35;
export const PUNCH_COOLDOWN = 0.35;
export const PUNCH_DURATION = 0.27;
export const PUNCH_LATERAL = 2.5; // hitbox reach on the punching side
export const PUNCH_AHEAD = 6; // hitbox forward extent (m)
export const PUNCH_BEHIND = 2; // hitbox rear extent (m)
export const MAX_HEALTH = 3;
export const INVULN_TIME = 1.5;

// ---------------------------------------------------------------------------
// Rider-locked fisheye dolly zoom (spec cloud-pass-ride-feel R6 to R9).
// Technique and formulas ported from MengTo/Skills (MIT License),
// agent-skills/3d/scroll-fisheye-dolly-zoom. These are pure functions: the
// lens never writes the rider camera; main.js builds a separate render camera
// from the saved pose every frame, so input never accumulates camera error.
// ---------------------------------------------------------------------------

// Camera-local handlebar centre: the subject the dolly zoom keeps fixed.
export const COCKPIT_ANCHOR = Object.freeze({ x: 0, y: -0.30, z: -0.55 });
export const LENS_SPREAD_MAX = 0.72;
export const LENS_CURVE_MAX = 0.30;
export const LENS_EASE_TAU = 0.15; // seconds
export const LENS_EPSILON = 1e-4; // w below this renders the original lens
export const LENS_WHEEL_GAIN = 0.001; // per deltaY unit: one 100 unit notch = 0.1
export const LENS_KEY_STEP = 0.1;
export const LENS_PINCH_PX = 400; // CSS px of finger travel for a full sweep

const DEG = Math.PI / 180;

// Ported from MengTo/Skills (MIT): spread = 1 + 0.72 * w.
export function lensSpread(w) {
  return 1 + LENS_SPREAD_MAX * w;
}

// Ported from MengTo/Skills (MIT): curve = 0.30 * w * w.
export function lensCurve(w) {
  return LENS_CURVE_MAX * w * w;
}

// Frame-rate independent exponential ease of w toward its target.
export function easeLens(w, wTarget, dt) {
  return w + (wTarget - w) * (1 - Math.exp(-dt / LENS_EASE_TAU));
}

function rotate(q, v) {
  const ix = q.w * v.x + q.y * v.z - q.z * v.y;
  const iy = q.w * v.y + q.z * v.x - q.x * v.z;
  const iz = q.w * v.z + q.x * v.y - q.y * v.x;
  const iw = -q.x * v.x - q.y * v.y - q.z * v.z;
  return {
    x: ix * q.w - iw * q.x - iy * q.z + iz * q.y,
    y: iy * q.w - iw * q.y - iz * q.x + ix * q.z,
    z: iz * q.w - iw * q.z - ix * q.y + iy * q.x,
  };
}

// Builds the render lens from the saved rider pose. Never mutates `saved`.
// The camera moves toward the cockpit anchor by 1/spread and tan(fov/2)
// grows by spread, so the cockpit keeps its projected size (ported from
// MengTo/Skills, MIT). Because the anchor sits below the optical axis, the
// dolly alone would slide it up the screen; `shift` is the NDC offset that
// puts it back on its w = 0 screen point. Only y is needed because the
// anchor has x = 0 (on the optical axis horizontally) for any aspect.
export function lensPose(saved, w) {
  const q = saved.quaternion;
  const out = {
    position: { x: saved.position.x, y: saved.position.y, z: saved.position.z },
    quaternion: { x: q.x, y: q.y, z: q.z, w: q.w },
    fov: saved.fov,
    anchor: null,
    shift: { x: 0, y: 0 },
  };
  const a = rotate(q, COCKPIT_ANCHOR);
  out.anchor = { x: saved.position.x + a.x, y: saved.position.y + a.y, z: saved.position.z + a.z };
  if (!(w >= LENS_EPSILON)) return out;
  const spread = lensSpread(w);
  out.position.x = out.anchor.x - a.x / spread;
  out.position.y = out.anchor.y - a.y / spread;
  out.position.z = out.anchor.z - a.z / spread;
  const t0 = Math.tan((saved.fov * DEG) / 2);
  out.fov = (2 * Math.atan(spread * t0)) / DEG;
  const slope = COCKPIT_ANCHOR.y / -COCKPIT_ANCHOR.z;
  out.shift.y = slope / t0 - slope / (spread * t0);
  return out;
}

// NDC of the cockpit anchor for a lens of this fov and aspect (the barrel
// distortion centre; identical for the saved and the lensed pose).
export function anchorNdc(fov, aspect) {
  const t = Math.tan((fov * DEG) / 2);
  const d = -COCKPIT_ANCHOR.z;
  return { x: COCKPIT_ANCHOR.x / d / (t * aspect), y: COCKPIT_ANCHOR.y / d / t };
}

// Barrel distortion sample position (ported from MengTo/Skills, MIT):
// sample = center + delta * (1 + curve * r2) / (1 + curve), with r2 in
// aspect-corrected uv units. This module is the one source of the barrel
// formula (spec R8, decision 0001): barrelSample() is the CPU form used for
// overscan, LENS_PASS_FRAG below is the GPU form main.js renders with, and
// tests/cloud-pass-checks.mjs checks the two against one reference.
export function barrelSample(uv, center, curve, aspect) {
  const dx = uv.x - center.x;
  const dy = uv.y - center.y;
  const r2 = dx * aspect * (dx * aspect) + dy * dy;
  const k = (1 + curve * r2) / (1 + curve);
  return { x: center.x + dx * k, y: center.y + dy * k };
}

// Final-pass fragment shader for the rider-locked fisheye (R8). The source
// is the overscanned render target, so output uv s maps to source uv
// (s - 0.5) / overscan + 0.5. Tone mapping and colour space conversion run
// here because the scene was rendered into a linear half-float target.
export const LENS_PASS_FRAG = `
  uniform sampler2D tSource; uniform vec2 center; uniform float curve;
  uniform float aspect; uniform float overscan;
  varying vec2 vUv;
  void main() {
    vec2 d = vUv - center;
    float r2 = d.x * aspect * d.x * aspect + d.y * d.y;
    vec2 s = center + d * (1.0 + curve * r2) / (1.0 + curve);
    gl_FragColor = texture2D(tSource, (s - 0.5) / overscan + 0.5);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

// Overscan factor o >= 1: the render target covers uv in
// [0.5 - o/2, 0.5 + o/2] on both axes, enough for every output corner.
export function lensOverscan(curve, center, aspect) {
  let o = 1;
  for (const x of [0, 1]) {
    for (const y of [0, 1]) {
      const s = barrelSample({ x, y }, center, curve, aspect);
      o = Math.max(o, 2 * Math.abs(s.x - 0.5), 2 * Math.abs(s.y - 0.5));
    }
  }
  return o;
}

export class Rider {
  constructor(camera, canvas, road) {
    this.camera = camera;
    this.canvas = canvas;
    this.road = road;

    this.travel = 0; // the single cumulative travel station (m); z is derived
    this.lateral = 0; // offset from road center
    this.lateralVel = 0;
    this.speed = RIDER_SPEED;
    this.health = MAX_HEALTH;
    this.invuln = 0;
    this.cooldown = 0;
    this.dead = false;

    this.keys = {};
    this.touchSteer = 0;
    this.punchQueue = []; // sides punched this frame: -1 left, +1 right

    this.punchT = -1; // -1 idle, else 0..1 progress
    this.punchSide = 0;
    this.fovKick = 0;
    this.trauma = 0;
    this.wipeT = -1;

    // fisheye lens control: input writes lensTarget, main.js eases lensW
    this.lensTarget = 0;
    this.lensW = 0;
    this.lensEnabled = false; // main.js enables it only while playing

    this.buildCockpit();
    this.bindInput();
  }

  // -- cockpit: handlebars and arms parented to the camera ------------------
  buildCockpit() {
    const dark = new THREE.MeshStandardMaterial({ color: 0x14151a, roughness: 0.6, metalness: 0.4 });
    const gripMat = new THREE.MeshStandardMaterial({ color: 0x0c0c0e, roughness: 0.95 });
    const gloveMat = new THREE.MeshStandardMaterial({ color: 0x8a2be2, roughness: 0.8 });
    const jacketMat = new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.85 });

    this.cockpit = new THREE.Group();

    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.62, 8), dark);
    bar.rotation.z = Math.PI / 2;
    bar.position.set(0, -0.30, -0.55);
    this.cockpit.add(bar);
    for (const s of [-1, 1]) {
      const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.12, 8), gripMat);
      grip.rotation.z = Math.PI / 2;
      grip.position.set(s * 0.28, -0.30, -0.55);
      grip.userData.side = s;
      grip.userData.isGrip = true;
      this.cockpit.add(grip);
      // mirror stalk + mirror
      const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.16, 6), dark);
      stalk.position.set(s * 0.24, -0.20, -0.55);
      stalk.rotation.z = s * -0.3;
      this.cockpit.add(stalk);
      const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.06, 0.02), dark);
      mirror.position.set(s * 0.28, -0.12, -0.55);
      this.cockpit.add(mirror);
    }
    // small windscreen
    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.5, 0.22),
      new THREE.MeshStandardMaterial({ color: 0x0a0f18, roughness: 0.15, metalness: 0.6, transparent: true, opacity: 0.85 })
    );
    screen.position.set(0, -0.18, -0.62);
    screen.rotation.x = -0.35;
    this.cockpit.add(screen);

    // arms: shoulder pivots at the bottom corners of the frame
    this.arms = {};
    for (const s of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(s * 0.30, -0.42, -0.25);
      const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.22, 4, 8), jacketMat);
      upper.position.set(0, 0.05, -0.12);
      upper.rotation.x = 1.1;
      pivot.add(upper);
      const fist = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), gloveMat);
      fist.position.set(0, 0.10, -0.28);
      fist.userData.isFist = true;
      fist.userData.side = s;
      pivot.add(fist);
      pivot.userData.restFist = fist.position.clone();
      pivot.userData.side = s;
      this.cockpit.add(pivot);
      this.arms[s] = { pivot, fist };
    }

    this.camera.add(this.cockpit);
  }

  // -- input ----------------------------------------------------------------
  nudgeLens(delta) {
    if (!this.lensEnabled) return;
    this.lensTarget = clamp(this.lensTarget + delta, 0, 1);
  }

  bindInput() {
    // Lens width: unmodified wheel over the canvas. Modified wheel gestures
    // (browser zoom, horizontal scroll) are left to the browser.
    this.canvas.addEventListener('wheel', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
      e.preventDefault();
      this.nudgeLens(e.deltaY * LENS_WHEEL_GAIN);
    }, { passive: false });
    window.addEventListener('keydown', (e) => {
      // lens keys repeat while held; combat keys below do not
      if (e.code === 'Minus' || e.code === 'NumpadSubtract') this.nudgeLens(LENS_KEY_STEP);
      if (e.code === 'Equal' || e.code === 'NumpadAdd') this.nudgeLens(-LENS_KEY_STEP);
      // lens reset (R6): w eases back to 0, then main.js renders directly
      if ((e.code === 'Digit0' || e.code === 'Numpad0') && this.lensEnabled) this.lensTarget = 0;
      if (e.repeat) return;
      this.keys[e.code] = true;
      if (e.code === 'KeyQ') this.tryPunch(-1);
      if (e.code === 'KeyE') this.tryPunch(1);
    });
    window.addEventListener('keyup', (e) => {
      this.keys[e.code] = false;
    });
    // Click left/right half of the canvas to punch that side.
    this.canvas.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      this.tryPunch(e.clientX < window.innerWidth / 2 ? -1 : 1);
    });
    // Touch: quick tap punches that half, drag steers, two-finger pinch
    // sets the lens width (fingers together = wider).
    let t0 = 0, x0 = 0, y0 = 0, dragging = false;
    let pinch = null; // { d0, base } while two touches are down
    const fingerGap = (touches) => Math.hypot(touches[0].clientX - touches[1].clientX, touches[0].clientY - touches[1].clientY);
    this.canvas.addEventListener('touchstart', (e) => {
      if (e.touches && e.touches.length === 2) {
        pinch = { d0: fingerGap(e.touches), base: this.lensTarget };
        dragging = true; // a pinch never ends as a tap punch
        this.touchSteer = 0;
        return;
      }
      const t = e.changedTouches[0];
      t0 = performance.now();
      x0 = t.clientX; y0 = t.clientY;
      dragging = false;
    }, { passive: true });
    this.canvas.addEventListener('touchmove', (e) => {
      if (pinch) {
        if (e.touches && e.touches.length === 2 && this.lensEnabled) {
          this.lensTarget = clamp(pinch.base + (pinch.d0 - fingerGap(e.touches)) / LENS_PINCH_PX, 0, 1);
        }
        return;
      }
      const t = e.changedTouches[0];
      const dx = t.clientX - x0;
      if (Math.abs(dx) > 24) dragging = true;
      if (dragging) this.touchSteer = clamp(dx / 90, -1, 1);
    }, { passive: true });
    const endTouch = (e) => {
      if (pinch) {
        if (!e.touches || e.touches.length === 0) { pinch = null; dragging = false; }
        this.touchSteer = 0;
        return;
      }
      const t = e.changedTouches[0];
      const dt = performance.now() - t0;
      const moved = Math.hypot(t.clientX - x0, t.clientY - y0);
      if (!dragging && dt < 220 && moved < 18) {
        this.tryPunch(t.clientX < window.innerWidth / 2 ? -1 : 1);
      }
      this.touchSteer = 0;
      dragging = false;
    };
    this.canvas.addEventListener('touchend', endTouch);
    this.canvas.addEventListener('touchcancel', endTouch);
  }

  tryPunch(side) {
    if (this.dead || this.cooldown > 0) return false;
    this.cooldown = PUNCH_COOLDOWN;
    this.punchT = 0;
    this.punchSide = side;
    this.punchQueue.push(side);
    return true;
  }

  consumePunches() {
    const q = this.punchQueue;
    this.punchQueue = [];
    return q;
  }

  // World-space hitbox for a punch on the given side.
  hitbox(side) {
    const x = this.road.centerX(this.z) + this.lateral;
    const x0 = side < 0 ? x - PUNCH_LATERAL - 0.4 : x + 0.3;
    const x1 = side < 0 ? x - 0.3 : x + PUNCH_LATERAL + 0.4;
    return { x0: Math.min(x0, x1), x1: Math.max(x0, x1), zNear: this.z - PUNCH_BEHIND, zFar: this.z - PUNCH_AHEAD };
  }

  damage() {
    if (this.dead || this.invuln > 0) return this.health;
    this.health -= 1;
    this.invuln = INVULN_TIME;
    this.trauma = 1;
    return this.health;
  }

  addTrauma(x) {
    this.trauma = clamp(this.trauma + x, 0, 1);
  }

  get z() {
    return -this.travel; // start z is 0, forward is -z
  }

  get x() {
    return this.road.centerX(this.z) + this.lateral;
  }

  reset() {
    this.travel = 0;
    this.lateral = 0;
    this.lateralVel = 0;
    this.health = MAX_HEALTH;
    this.invuln = 0;
    this.cooldown = 0;
    this.dead = false;
    this.punchT = -1;
    this.wipeT = -1;
    this.trauma = 0;
    this.fovKick = 0;
    this.punchQueue = [];
  }

  startWipeout() {
    this.dead = true;
    this.wipeT = 0;
  }

  // Returns true when the wipeout animation finished.
  updateWipeout(dt) {
    this.wipeT += dt;
    const t = clamp(this.wipeT / 1.4, 0, 1);
    const cx = this.road.centerX(this.z);
    const ry = this.road.roadY(this.z);
    // tumble: roll spins, camera drops toward the asphalt
    this.camera.position.set(cx + this.lateral * (1 - t), ry + lerp(EYE_HEIGHT, 0.45, t), this.z);
    this.camera.rotation.set(lerp(0, -0.9, t), 0, t * Math.PI * 3);
    this.camera.fov = lerp(this.camera.fov, 55, dt * 4);
    this.camera.updateProjectionMatrix();
    return t >= 1;
  }

  update(dt) {
    if (this.dead) return;
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.invuln = Math.max(0, this.invuln - dt);
    this.fovKick = Math.max(0, this.fovKick - dt * 6);
    this.trauma = Math.max(0, this.trauma - dt * 1.4);

    // steering
    let steer = 0;
    if (this.keys['KeyA'] || this.keys['ArrowLeft']) steer -= 1;
    if (this.keys['KeyD'] || this.keys['ArrowRight']) steer += 1;
    steer += this.touchSteer;
    steer = clamp(steer, -1, 1);
    const targetVel = steer * 9;
    this.lateralVel = lerp(this.lateralVel, targetVel, 1 - Math.exp(-dt * 8));
    this.lateral = clamp(this.lateral + this.lateralVel * dt, -(ROAD_HALF - 0.6), ROAD_HALF - 0.6);

    // forward motion: the one travel advance every distance reader derives from
    this.travel += this.speed * dt;

    // punch arm animation
    if (this.punchT >= 0) {
      this.punchT += dt / PUNCH_DURATION;
      if (this.punchT >= 1) {
        this.punchT = -1;
        this.resetArm(this.punchSide);
      } else {
        this.animateArm(this.punchSide, this.punchT);
      }
    }

    // camera follows the road
    const cx = this.road.centerX(this.z);
    const ry = this.road.roadY(this.z);
    const lookZ = this.z - 30;
    const lookX = this.road.centerX(lookZ) + this.lateral * 0.4;
    const lookY = this.road.roadY(lookZ) + 1.1;

    const sh = this.trauma * this.trauma;
    const shx = (Math.random() - 0.5) * 0.22 * sh;
    const shy = (Math.random() - 0.5) * 0.18 * sh + Math.sin(performance.now() * 0.045) * 0.012;
    this.camera.position.set(cx + this.lateral + shx, ry + EYE_HEIGHT + shy, this.z);
    this.camera.lookAt(lookX, lookY, lookZ);
    this.camera.rotation.z += -this.lateralVel * 0.018 + (Math.random() - 0.5) * 0.05 * sh;

    const targetFov = 68 + 6 + this.fovKick;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = lerp(this.camera.fov, targetFov, 1 - Math.exp(-dt * 10));
      this.camera.updateProjectionMatrix();
    }

    // invulnerability blink on the arms
    const blink = this.invuln > 0 && Math.floor(performance.now() / 120) % 2 === 0;
    this.cockpit.visible = !blink;
  }

  animateArm(side, t) {
    const arm = this.arms[side];
    if (!arm) return;
    // 0..0.45 extend, 0.45..1 retract
    const ext = t < 0.45 ? t / 0.45 : 1 - (t - 0.45) / 0.55;
    const e = ext * ext * (3 - 2 * ext); // smooth
    const fist = arm.fist;
    const rest = arm.pivot.userData.restFist;
    fist.position.set(
      rest.x + side * 0.55 * e,
      rest.y + 0.35 * e,
      rest.z - 0.75 * e
    );
    arm.pivot.rotation.y = side * -0.5 * e;
  }

  resetArm(side) {
    const arm = this.arms[side];
    if (!arm) return;
    arm.fist.position.copy(arm.pivot.userData.restFist);
    arm.pivot.rotation.y = 0;
  }
}
