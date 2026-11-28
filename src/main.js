// Punch Rider: boot, render loop, game states and scoring.
// First-person motorcycle combat on an endless seeded highway.
// States: menu -> playing <-> paused, playing -> dying -> gameover.

import * as THREE from 'three';
import { SparkRenderer } from '@sparkjsdev/spark';
import { Road, chunkIndexForZ } from './road.js';
import {
  Rider, RIDER_SPEED, MAX_HEALTH,
  LENS_EPSILON, easeLens, lensPose, lensCurve, lensOverscan, anchorNdc,
} from './rider.js';
import { Traffic } from './traffic.js';
import { AbsurdPhysics } from './physics.js';
import { SplatManager } from './splats.js';
import { Atmosphere, particleCount, sunState, setTimeOfDay, SUN_DISTANCE } from './atmosphere.js';

const HUD_UPDATE_MS = 100;
const COMBO_WINDOW = 3; // seconds between landed punches to keep the combo
const BEST_KEY = 'punchrider_best';

function readSeed() {
  const raw = new URLSearchParams(window.location.search).get('seed');
  const parsed = raw !== null ? parseInt(raw, 10) : NaN;
  if (Number.isFinite(parsed)) return parsed >>> 0;
  return (Math.random() * 0xffffffff) >>> 0;
}

function fmtSeed(seed) {
  return seed.toString(16).padStart(8, '0');
}

// Time of day for evidence captures: ?tod=sunset, read once at boot.
function readTimeOfDay() {
  const tod = new URLSearchParams(window.location.search).get('tod');
  if (tod === null || tod === 'default') return;
  if (tod === 'sunset') setTimeOfDay('sunset');
  else console.warn(`[punch-rider] ignoring unknown ?tod=${tod} (expected default or sunset)`);
}

// Rider-locked fisheye, final pass (spec cloud-pass-ride-feel R8). Barrel
// formula ported from MengTo/Skills (MIT); mirrors barrelSample() in
// rider.js, keep the two in sync. The source is the overscanned render
// target, so output uv s maps to source uv (s - 0.5) / overscan + 0.5.
function makeLensPass() {
  const material = new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: {
      tSource: { value: null },
      center: { value: new THREE.Vector2(0.5, 0.5) },
      curve: { value: 0 },
      aspect: { value: 1 },
      overscan: { value: 1 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }`,
    fragmentShader: `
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
      }`,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  quad.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(quad);
  return { scene, camera: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), uniforms: material.uniforms };
}

async function main() {
  const seed = readSeed();
  readTimeOfDay();
  const canvas = document.getElementById('scene');

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x2b1f33, 80, 420);
  scene.fog.color = sunState.fog; // shared weather state, by reference
  const camera = new THREE.PerspectiveCamera(74, window.innerWidth / window.innerHeight, 0.1, 900);
  scene.add(camera); // cockpit meshes are parented to the camera

  // dusk vibe lighting
  scene.add(new THREE.HemisphereLight(0x4a5a8a, 0x1a1410, 0.75));
  // The sun light reads the shared sun state by reference (spec R14): its
  // colour is the sunState colour object and its direction is placed from
  // sunState.direction around the rider every frame.
  const sun = new THREE.DirectionalLight(0xff9a5c, 1.3);
  sun.color = sunState.color;
  scene.add(sun);
  scene.add(sun.target);

  // rider headlight
  const headlight = new THREE.SpotLight(0xfff2d0, 80, 130, 0.55, 0.45, 1.2);
  headlight.position.set(0, -0.2, -0.4);
  const headTarget = new THREE.Object3D();
  headTarget.position.set(0, -2.5, -40);
  camera.add(headTarget);
  headlight.target = headTarget;
  camera.add(headlight);

  // Spark handles gaussian splat sorting/rendering alongside normal meshes.
  const spark = new SparkRenderer({ renderer });
  scene.add(spark);

  const road = new Road(scene, seed);
  const rider = new Rider(camera, canvas, road);
  const traffic = new Traffic(scene, road, seed);
  const physics = new AbsurdPhysics(scene, road);
  const splats = new SplatManager(scene, road);
  await splats.init();
  const atmosphere = new Atmosphere(scene, road, particleCount({
    coarsePointer: window.matchMedia('(pointer: coarse)').matches,
    screenWidth: window.screen.width,
    screenHeight: window.screen.height,
  }));

  function placeSun() {
    sun.target.position.set(rider.x, 0, rider.z);
    sun.position.copy(sun.target.position).addScaledVector(sunState.direction, SUN_DISTANCE);
  }

  // ---- game state ---------------------------------------------------------
  let state = 'menu';
  let score = 0;
  let punches = 0;
  let combo = 0;
  let maxCombo = 0;
  let lastPunchT = -Infinity;
  let hitStopT = 0;
  let slowT = 0;
  let floaterT = 0;
  let gameTime = 0;

  const overlayStart = document.getElementById('overlay-start');
  const overlayPause = document.getElementById('overlay-pause');
  const overlayOver = document.getElementById('overlay-gameover');
  const show = (el, visible) => el.classList.toggle('hidden', !visible);

  function startGame() {
    state = 'playing';
    show(overlayStart, false);
    show(overlayPause, false);
    show(overlayOver, false);
  }

  function pauseGame() {
    if (state !== 'playing') return;
    state = 'paused';
    show(overlayPause, true);
  }

  function resumeGame() {
    if (state !== 'paused') return;
    state = 'playing';
    show(overlayPause, false);
  }

  function startDying() {
    state = 'dying';
    rider.startWipeout();
    atmosphere.resetHistory();
  }

  function showGameOver() {
    state = 'gameover';
    const best = Math.max(score | 0, parseInt(localStorage.getItem(BEST_KEY) || '0', 10));
    localStorage.setItem(BEST_KEY, String(best));
    document.getElementById('go-distance').textContent = Math.round(rider.travel).toLocaleString('en-US');
    document.getElementById('go-punches').textContent = punches;
    document.getElementById('go-combo').textContent = 'x' + Math.min(maxCombo, 5);
    document.getElementById('go-score').textContent = Math.round(score).toLocaleString('en-US');
    document.getElementById('go-best').textContent = best.toLocaleString('en-US');
    show(overlayOver, true);
  }

  function restart() {
    rider.reset();
    traffic.reset();
    physics.reset();
    score = 0;
    punches = 0;
    combo = 0;
    maxCombo = 0;
    lastPunchT = -Infinity;
    hitStopT = 0;
    slowT = 0;
    gameTime = 0;
    atmosphere.resetHistory();
    startGame();
  }

  document.getElementById('btn-start').addEventListener('click', startGame);
  document.getElementById('btn-resume').addEventListener('click', resumeGame);
  document.getElementById('btn-restart').addEventListener('click', restart);
  document.getElementById('btn-newseed').addEventListener('click', () => {
    const next = (Math.random() * 0xffffffff) >>> 0;
    window.location.search = `?seed=${next}`;
  });
  window.addEventListener('keydown', (e) => {
    if (e.code === 'KeyP' || e.code === 'Escape') {
      if (state === 'playing') pauseGame();
      else if (state === 'paused') resumeGame();
    }
    if (e.code === 'Enter' && state === 'gameover') restart();
  });

  // physics feedback: hit-stop + shake on every connected punch
  physics.onLaunch = (mag) => {
    hitStopT = 0.09;
    rider.addTrauma(0.45 * mag);
    rider.fovKick = 8;
  };

  // ---- HUD -----------------------------------------------------------------
  document.getElementById('hud-seed').textContent = fmtSeed(seed);
  const elSpeed = document.getElementById('hud-speed');
  const elScore = document.getElementById('hud-score');
  const elCombo = document.getElementById('hud-combo');
  const elHearts = document.getElementById('hud-hearts');
  const elFloater = document.getElementById('hud-floater');
  let lastHud = 0;

  function floater(text) {
    elFloater.textContent = text;
    elFloater.classList.remove('hidden');
    floaterT = 1.1;
  }

  function updateHud(now) {
    if (now - lastHud < HUD_UPDATE_MS) return;
    lastHud = now;
    elSpeed.textContent = Math.round(RIDER_SPEED * 3.6);
    elScore.textContent = Math.round(score).toLocaleString('en-US');
    elCombo.textContent = combo > 1 ? 'x' + Math.min(combo, 5) : '';
    elCombo.classList.toggle('hot', combo >= 3);
    let hearts = '';
    for (let i = 0; i < MAX_HEALTH; i++) hearts += i < rider.health ? '❤' : '🖤';
    elHearts.textContent = hearts;
    if (floaterT > 0) {
      floaterT -= HUD_UPDATE_MS / 1000;
      if (floaterT <= 0) elFloater.classList.add('hidden');
    }
  }

  // ---- combat --------------------------------------------------------------
  function processPunches() {
    for (const side of rider.consumePunches()) {
      const box = rider.hitbox(side);
      const cars = traffic.carsInHitbox(box);
      if (cars.length === 0) continue; // whiff: swing animates, cooldown applies
      const car = cars[0];
      const mesh = traffic.launchCar(car);
      const dzAhead = rider.z - car.z;
      const quality = Math.max(0.2, Math.min(1, 1 - Math.abs(dzAhead - 3) / 5));
      physics.launch(mesh, side, quality);

      punches++;
      const now = gameTime;
      combo = now - lastPunchT < COMBO_WINDOW ? combo + 1 : 1;
      lastPunchT = now;
      maxCombo = Math.max(maxCombo, combo);
      const mult = Math.min(combo, 5);
      score += 150 * mult;
      if (mult > 1) floater(`PUNCH x${mult}`);
    }
  }

  function processTrafficEvents() {
    for (const e of traffic.consumeEvents()) {
      if (e.type === 'hit') {
        slowT = 0.55;
        if (rider.damage() <= 0) {
          startDying();
        } else {
          floater('HIT!');
        }
      } else if (e.type === 'nearmiss') {
        score += 50;
        floater('NEAR MISS +50');
      }
    }
  }

  // ---- resize ---------------------------------------------------------------
  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  // ---- lens render path --------------------------------------------------------
  // The rider camera keeps the saved pose (rider.js owns it). When w > 0 a
  // separate lens camera is rebuilt from that pose every frame, so the lens
  // never writes rider camera state and cannot accumulate error. The cockpit
  // is parented to the rider camera, so it stays at its saved world pose.
  const lensCam = new THREE.PerspectiveCamera();
  const lensTarget = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
  const lensPass = makeLensPass();
  const bufferSize = new THREE.Vector2();
  const DEG = Math.PI / 180;

  function renderFrame(rawDt) {
    rider.lensW = easeLens(rider.lensW, rider.lensTarget, rawDt);
    const w = rider.lensW;
    if (w < LENS_EPSILON) {
      renderer.render(scene, camera);
      return;
    }
    const pose = lensPose({ position: camera.position, quaternion: camera.quaternion, fov: camera.fov }, w);
    const aspect = camera.aspect;
    const curve = lensCurve(w);
    const ndc = anchorNdc(camera.fov, aspect);
    const center = { x: (ndc.x + 1) / 2, y: (ndc.y + 1) / 2 };
    const overscan = lensOverscan(curve, center, aspect);

    lensCam.position.set(pose.position.x, pose.position.y, pose.position.z);
    lensCam.quaternion.set(pose.quaternion.x, pose.quaternion.y, pose.quaternion.z, pose.quaternion.w);
    lensCam.near = camera.near;
    lensCam.far = camera.far;
    lensCam.aspect = aspect;
    // widen the frustum by the overscan so the target covers every corner sample
    lensCam.fov = (2 * Math.atan(overscan * Math.tan((pose.fov * DEG) / 2))) / DEG;
    lensCam.updateProjectionMatrix();
    // NDC shift that keeps the cockpit anchor on its w = 0 screen point,
    // scaled into the overscanned frustum: clip.xy += shift * clip.w
    const m = lensCam.projectionMatrix.elements;
    m[8] -= pose.shift.x / overscan;
    m[9] -= pose.shift.y / overscan;
    lensCam.projectionMatrixInverse.copy(lensCam.projectionMatrix).invert();
    lensCam.updateMatrixWorld();

    renderer.getDrawingBufferSize(bufferSize);
    const tw = Math.min(4096, Math.ceil(bufferSize.x * overscan));
    const th = Math.min(4096, Math.ceil(bufferSize.y * overscan));
    if (lensTarget.width !== tw || lensTarget.height !== th) lensTarget.setSize(tw, th);
    renderer.setRenderTarget(lensTarget);
    renderer.render(scene, lensCam);
    renderer.setRenderTarget(null);

    const u = lensPass.uniforms;
    u.tSource.value = lensTarget.texture;
    u.center.value.set(center.x, center.y);
    u.curve.value = curve;
    u.aspect.value = aspect;
    u.overscan.value = overscan;
    renderer.render(lensPass.scene, lensPass.camera); // HTML HUD composites on top, undistorted
  }

  // ---- main loop -------------------------------------------------------------
  const clock = new THREE.Clock();
  road.update(0);
  rider.update(0.0001);
  placeSun();
  atmosphere.follow(rider);

  renderer.setAnimationLoop(() => {
    const rawDt = Math.min(clock.getDelta(), 0.05);
    let dt = rawDt;
    if (hitStopT > 0) {
      hitStopT -= rawDt;
      dt = 0;
    } else if (slowT > 0) {
      slowT -= rawDt;
      dt *= 0.35;
    }

    rider.lensEnabled = state === 'playing'; // lens input only while riding

    if (state === 'playing') {
      gameTime += dt;
      const travelBefore = rider.travel;
      rider.update(dt);
      const aggression = Math.min(0.12 + (rider.travel / 6000) * 0.3, 0.5);
      road.update(rider.z);
      traffic.update(dt, rider, aggression);
      physics.update(dt);
      splats.update(rider.z);
      processPunches();
      processTrafficEvents();
      score += rider.travel - travelBefore; // 1 pt per meter, from the travel station
      if (gameTime - lastPunchT >= COMBO_WINDOW) combo = 0;
      // sky, vista, clouds and particles follow the rider; sun light too
      atmosphere.update(gameTime, rider, camera);
      placeSun();
      updateHud(performance.now());
    } else if (state === 'dying') {
      if (rider.updateWipeout(rawDt)) showGameOver();
      physics.update(rawDt);
    } else if (state === 'menu') {
      atmosphere.follow(rider);
    }

    renderFrame(rawDt);
  });
}

main().catch((err) => {
  console.error('[punch-rider] fatal boot error:', err);
  const p = document.querySelector('#overlay-start .card p');
  if (p) p.textContent = 'Something went wrong while starting the ride. Please reload the page.';
});
