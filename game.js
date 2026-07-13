import * as THREE from './vendor/three.module.min.js';

// ============================================================
// setup
// ============================================================
const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

const scene = new THREE.Scene();
scene.background = makeSkyTexture();
scene.fog = new THREE.Fog(0x8fe0d1, 42, 92);

const camera = new THREE.PerspectiveCamera(52, 1, 0.1, 200);
const CAM_HEIGHT = 4.4, CAM_DIST = 6.4;

scene.add(new THREE.HemisphereLight(0xeafaf2, 0x9fae95, 1.15));
const sun = new THREE.DirectionalLight(0xfff3d6, 1.15);
sun.position.set(-6, 12, 6);
scene.add(sun);

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

function makeSkyTexture() {
  const c = document.createElement('canvas'); c.width = 8; c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, '#1c7d78');
  g.addColorStop(0.55, '#57c9bb');
  g.addColorStop(1, '#bdeee0');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 8, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ============================================================
// toon shading helpers
// ============================================================
const toonGradient = (() => {
  const c = document.createElement('canvas'); c.width = 4; c.height = 1;
  const ctx = c.getContext('2d');
  const shades = [70, 140, 200, 255];
  for (let i = 0; i < 4; i++) { ctx.fillStyle = `rgb(${shades[i]},${shades[i]},${shades[i]})`; ctx.fillRect(i, 0, 1, 1); }
  const tex = new THREE.CanvasTexture(c);
  tex.minFilter = tex.magFilter = THREE.NearestFilter;
  return tex;
})();

function toonMat(color) {
  return new THREE.MeshToonMaterial({ color, gradientMap: toonGradient });
}

function outline(mesh, thickness = 0.045, color = 0x1a2230) {
  const m = new THREE.Mesh(mesh.geometry, new THREE.MeshBasicMaterial({ color, side: THREE.BackSide }));
  m.scale.setScalar(1 + thickness);
  mesh.add(m);
  return mesh;
}

function box(w, h, d, color) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), toonMat(color));
  outline(m);
  return m;
}

function blobShadow(radius, opacity = 0.28) {
  const m = new THREE.Mesh(
    new THREE.CircleGeometry(radius, 16),
    new THREE.MeshBasicMaterial({ color: 0x0a1410, transparent: true, opacity })
  );
  m.rotation.x = -Math.PI / 2;
  return m;
}

// ============================================================
// character
// ============================================================
function buildCharacter() {
  const root = new THREE.Group(); // logical position (ground level, no bob)
  root.add(blobShadow(0.62));

  const rig = new THREE.Group(); // visual rig (bob / squash)
  root.add(rig);

  const SKIN = 0xf3c9a8, SHIRT = 0xf2ecd8, SKIRT = 0x2c2f38, HAIR = 0x20202a, SHOE = 0xf5f5f2, BAG = 0x4b4f58;

  const hips = new THREE.Group();
  hips.position.y = 0.92;
  rig.add(hips);

  const torso = box(0.46, 0.5, 0.28, SHIRT);
  torso.position.y = 0.32;
  hips.add(torso);

  const skirt = box(0.5, 0.28, 0.32, SKIRT);
  skirt.position.y = 0.02;
  hips.add(skirt);

  const backpack = box(0.34, 0.4, 0.2, BAG);
  backpack.position.set(0, 0.34, -0.22);
  hips.add(backpack);

  const neck = new THREE.Group();
  neck.position.set(0, 0.58, 0);
  hips.add(neck);

  const head = box(0.32, 0.3, 0.3, SKIN);
  head.position.y = 0.2;
  neck.add(head);

  const hair = box(0.35, 0.18, 0.34, HAIR);
  hair.position.set(0, 0.32, -0.02);
  neck.add(hair);
  const hairBack = box(0.34, 0.34, 0.1, HAIR);
  hairBack.position.set(0, 0.2, -0.15);
  neck.add(hairBack);

  function limb(w, h, d, color, isArm) {
    const pivot = new THREE.Group();
    const mesh = box(w, h, d, color);
    mesh.position.y = -h / 2;
    pivot.add(mesh);
    return pivot;
  }

  const armL = limb(0.13, 0.42, 0.13, SHIRT, true);
  armL.position.set(0.32, 0.5, 0);
  hips.add(armL);
  const armR = limb(0.13, 0.42, 0.13, SHIRT, true);
  armR.position.set(-0.32, 0.5, 0);
  hips.add(armR);

  const legL = limb(0.16, 0.5, 0.16, SKIN, false);
  legL.position.set(0.14, -0.12, 0);
  hips.add(legL);
  const legR = limb(0.16, 0.5, 0.16, SKIN, false);
  legR.position.set(-0.14, -0.12, 0);
  hips.add(legR);

  const shoeL = box(0.18, 0.1, 0.24, SHOE); shoeL.position.set(0, -0.55, 0.03); legL.add(shoeL);
  const shoeR = box(0.18, 0.1, 0.24, SHOE); shoeR.position.set(0, -0.55, 0.03); legR.add(shoeR);

  let phase = 0;
  function update(dt, speedFrac, moving) {
    if (moving) phase += dt * (4.2 + speedFrac * 5.2);
    else phase += dt * 1.2; // settle
    const amt = moving ? 0.55 : 0.0;
    const s = Math.sin(phase) * amt;
    legL.rotation.x = s;
    legR.rotation.x = -s;
    armL.rotation.x = -s * 0.9;
    armR.rotation.x = s * 0.9;
    rig.position.y = moving ? Math.abs(Math.sin(phase)) * 0.05 : 0;
  }

  return { root, update, handAnchor: armR };
}

// ============================================================
// world generation
// ============================================================
const CORRIDOR_HALF = 4.0;
const BUILD_X = 5.6;
const SEG_LEN = 11;

const PALETTES = [0xe3a98d, 0xead9b8, 0x9fb5ad, 0x92a9c4, 0xd7c0c9];
const worldGroup = new THREE.Group();
scene.add(worldGroup);

const groundMat = toonMat(0xd8e6cf);
const groundGeo = new THREE.PlaneGeometry(BUILD_X * 2, SEG_LEN);

let targets = [];      // {mesh, marker, x, z, delivered}
let refills = [];      // {mesh, x, z, active}
let props = [];
let finishMesh = null;
let routeLength = 0;
let currentDaySegments = [];

function clearWorld() {
  while (worldGroup.children.length) worldGroup.remove(worldGroup.children[0]);
  targets = []; refills = []; props = [];
}

function buildFacade(side, kind, colorSeed) {
  const g = new THREE.Group();
  const dir = side; // -1 left, +1 right
  const color = PALETTES[colorSeed % PALETTES.length];
  const wall = box(2.6, 3.4, 0.4, color);
  wall.position.set(0, 1.7, 0);
  g.add(wall);

  if (kind !== 'plain') {
    const door = box(0.7, 1.5, 0.08, 0x2b2c30);
    door.position.set(0, 0.75, 0.22);
    g.add(door);
    const win = box(0.55, 0.55, 0.06, 0x274451);
    win.position.set(0.85 * -dir, 1.9, 0.22);
    g.add(win);
    const ac = box(0.5, 0.3, 0.3, 0x9aa2a8);
    ac.position.set(0.85 * dir, 2.6, 0.3);
    g.add(ac);
    if (kind === 'shop') {
      const awn = box(1.4, 0.14, 0.7, 0x3d7d8f);
      awn.position.set(0, 2.15, 0.5);
      awn.rotation.x = -0.12;
      g.add(awn);
    }
  } else {
    const win = box(0.5, 0.5, 0.06, 0x274451);
    win.position.set(0, 1.9, 0.22);
    g.add(win);
  }

  g.position.x = dir * BUILD_X;
  g.rotation.y = dir > 0 ? Math.PI : 0;
  return g;
}

function markerSprite() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ffcf4a'; ctx.beginPath(); ctx.roundRect(6, 10, 52, 40, 8); ctx.fill();
  ctx.strokeStyle = '#7a5b06'; ctx.lineWidth = 3; ctx.stroke();
  ctx.fillStyle = '#7a5b06';
  ctx.fillRect(14, 20, 36, 4); ctx.fillRect(14, 28, 36, 4); ctx.fillRect(14, 36, 22, 4);
  const tex = new THREE.CanvasTexture(c);
  const mat = new THREE.SpriteMaterial({ map: tex, depthTest: true });
  const s = new THREE.Sprite(mat);
  s.scale.set(0.55, 0.55, 1);
  return s;
}

function paperDecal() {
  const g = new THREE.PlaneGeometry(0.32, 0.42);
  const m = new THREE.MeshBasicMaterial({ color: 0xfaf7ee, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(g, m);
  mesh.rotation.x = -Math.PI / 2;
  mesh.rotation.z = Math.random() * Math.PI;
  return mesh;
}

function makeCone() {
  const g = new THREE.Group();
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.5, 10), toonMat(0xe4622f));
  cone.position.y = 0.25; outline(cone, 0.06);
  g.add(cone); g.add(blobShadow(0.3));
  return g;
}
function makePole() {
  const g = new THREE.Group();
  const pole = box(0.12, 3.2, 0.12, 0x6b6f73);
  pole.position.y = 1.6;
  g.add(pole); g.add(blobShadow(0.2));
  return g;
}
function makePlant() {
  const g = new THREE.Group();
  const pot = box(0.32, 0.3, 0.32, 0xa9714f); pot.position.y = 0.15;
  const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.26, 8, 6), toonMat(0x4f8f4a));
  leaf.position.y = 0.5; outline(leaf, 0.08);
  g.add(pot, leaf); g.add(blobShadow(0.28));
  return g;
}
function makeMailbox() {
  const g = new THREE.Group();
  const post = box(0.1, 0.9, 0.1, 0x8a8d90); post.position.y = 0.45;
  const box2 = box(0.34, 0.3, 0.24, 0xb1362f); box2.position.y = 0.95;
  const lid = box(0.36, 0.06, 0.26, 0x8f2b25); lid.position.set(0, 1.13, 0); lid.rotation.x = -0.35;
  g.add(post, box2, lid); g.add(blobShadow(0.3));
  return g;
}
const PROP_FNS = [makeCone, makePole, makePlant, makeMailbox];

function buildStack() {
  const g = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const p = box(0.36, 0.06, 0.26, i % 2 ? 0xf2ede0 : 0xe9dfc4);
    p.position.y = 0.05 + i * 0.07;
    p.rotation.y = (Math.random() - 0.5) * 0.3;
    g.add(p);
  }
  g.add(blobShadow(0.34, 0.22));
  return g;
}

function makeFinish() {
  const g = new THREE.Group();
  const postL = box(0.16, 3.6, 0.16, 0x2c2f38); postL.position.set(-BUILD_X + 0.6, 1.8, 0);
  const postR = box(0.16, 3.6, 0.16, 0x2c2f38); postR.position.set(BUILD_X - 0.6, 1.8, 0);
  const bar = box(BUILD_X * 2 - 1.2, 0.5, 0.16, 0xffcf4a);
  bar.position.set(0, 3.2, 0);
  g.add(postL, postR, bar);
  return g;
}

function targetChanceForDay(day) { return Math.min(0.72, 0.5 + day * 0.02); }

function startDay(day) {
  clearWorld();
  routeLength = Math.min(760, 260 + (day - 1) * 55);
  const nSeg = Math.round(routeLength / SEG_LEN);
  const tChance = targetChanceForDay(day);
  let colorSeed = Math.floor(Math.random() * 5);

  for (let i = 0; i < nSeg; i++) {
    const z = -i * SEG_LEN - SEG_LEN / 2;
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, 0, z);
    worldGroup.add(ground);

    [-1, 1].forEach((side) => {
      const isTarget = Math.random() < tChance;
      const kind = isTarget ? (Math.random() < 0.4 ? 'shop' : 'house') : 'plain';
      colorSeed++;
      const facade = buildFacade(side, kind, colorSeed);
      facade.position.z = z;
      worldGroup.add(facade);

      if (isTarget) {
        const marker = markerSprite();
        marker.position.set(side * (BUILD_X - 1.5), 2.35, z);
        worldGroup.add(marker);
        targets.push({ x: side * (BUILD_X - 1.6), z, delivered: false, marker });
      }

      if (!isTarget && Math.random() < 0.55) {
        const prop = PROP_FNS[Math.floor(Math.random() * PROP_FNS.length)]();
        prop.position.set(side * (BUILD_X - 0.9), 0, z + (Math.random() - 0.5) * 3);
        worldGroup.add(prop);
      }
    });

    if (i > 0 && i % 5 === 0) {
      const stack = buildStack();
      const x = (Math.random() - 0.5) * (CORRIDOR_HALF * 1.2);
      stack.position.set(x, 0, z);
      worldGroup.add(stack);
      refills.push({ mesh: stack, x, z, active: true });
    }
  }

  finishMesh = makeFinish();
  finishMesh.position.z = -routeLength - 1;
  worldGroup.add(finishMesh);
}

// ============================================================
// player + input
// ============================================================
const player = buildCharacter();
scene.add(player.root);
player.root.position.set(0, 0, 0);
let facingAngle = 0;

const PLAYER_SPEED = 6.6;
const keys = { f: false, b: false, l: false, r: false };
window.addEventListener('keydown', (e) => {
  if (e.code === 'Space') { e.preventDefault(); throwPaper(); }
  setKey(e.code, true);
});
window.addEventListener('keyup', (e) => setKey(e.code, false));
function setKey(code, val) {
  if (code === 'ArrowUp' || code === 'KeyW') keys.f = val;
  if (code === 'ArrowDown' || code === 'KeyS') keys.b = val;
  if (code === 'ArrowLeft' || code === 'KeyA') keys.l = val;
  if (code === 'ArrowRight' || code === 'KeyD') keys.r = val;
}

const stickZone = document.getElementById('stick-zone');
const stickKnob = document.getElementById('stick-knob');
let stickVec = { x: 0, z: 0 };
let stickActive = false, stickId = null, stickCenter = { x: 0, y: 0 };
const STICK_R = 46;

function stickStart(e) {
  stickActive = true; stickId = e.pointerId;
  const r = stickZone.getBoundingClientRect();
  stickCenter = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  stickZone.setPointerCapture(e.pointerId);
}
function stickMove(e) {
  if (!stickActive || e.pointerId !== stickId) return;
  let dx = e.clientX - stickCenter.x, dy = e.clientY - stickCenter.y;
  const mag = Math.hypot(dx, dy);
  const clamped = Math.min(mag, STICK_R);
  if (mag > 0) { dx = dx / mag * clamped; dy = dy / mag * clamped; }
  stickKnob.style.transform = `translate(${dx}px,${dy}px)`;
  stickVec.x = dx / STICK_R; stickVec.z = dy / STICK_R;
}
function stickEnd(e) {
  if (e.pointerId !== stickId) return;
  stickActive = false; stickVec = { x: 0, z: 0 };
  stickKnob.style.transform = `translate(0,0)`;
}
stickZone.addEventListener('pointerdown', stickStart);
window.addEventListener('pointermove', stickMove);
window.addEventListener('pointerup', stickEnd);
window.addEventListener('pointercancel', stickEnd);

document.getElementById('throwBtn').addEventListener('pointerdown', (e) => { e.preventDefault(); throwPaper(); });

function inputVector() {
  let x = stickVec.x, z = stickVec.z;
  if (keys.f) z -= 1;
  if (keys.b) z += 1;
  if (keys.l) x -= 1;
  if (keys.r) x += 1;
  const mag = Math.hypot(x, z);
  if (mag > 1) { x /= mag; z /= mag; }
  return { x, z, mag: Math.min(mag, 1) };
}

// ============================================================
// papers / throwing
// ============================================================
let papers = [];
const FLIGHT_TIME = 0.42;
const THROW_RANGE = 9.5;

function bezier(p0, p1, p2, t) {
  const u = 1 - t;
  return new THREE.Vector3(
    u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x,
    u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y,
    u * u * p0.z + 2 * u * t * p1.z + t * t * p2.z
  );
}

function findTarget() {
  let best = null, bestD = Infinity;
  for (const t of targets) {
    if (t.delivered) continue;
    const dz = player.root.position.z - t.z;
    if (dz < -1.5 || dz > THROW_RANGE) continue;
    const d = Math.abs(dz);
    if (d < bestD) { bestD = d; best = t; }
  }
  return best;
}

function throwPaper() {
  if (state.phase !== 'playing') return;
  if (state.bag <= 0) { showToast('Out of papers!'); return; }
  state.bag--; updateHud();

  const start = new THREE.Vector3(player.root.position.x, 1.25, player.root.position.z);
  const target = findTarget();
  let end;
  if (target) end = new THREE.Vector3(target.x, 0.05, target.z);
  else {
    const fx = Math.sin(facingAngle), fz = -Math.cos(facingAngle);
    end = new THREE.Vector3(start.x + fx * 4.5, 0.05, start.z + fz * 4.5);
  }
  const control = new THREE.Vector3((start.x + end.x) / 2, Math.max(start.y, end.y) + 1.6, (start.z + end.z) / 2);

  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.4), new THREE.MeshBasicMaterial({ color: 0xfaf7ee, side: THREE.DoubleSide }));
  mesh.position.copy(start);
  scene.add(mesh);

  papers.push({ mesh, start, control, end, t: 0, target, done: false });
}

function updatePapers(dt) {
  for (let i = papers.length - 1; i >= 0; i--) {
    const p = papers[i];
    p.t += dt / FLIGHT_TIME;
    if (p.t >= 1) {
      p.mesh.position.copy(p.end);
      p.mesh.rotation.set(-Math.PI / 2, 0, Math.random() * Math.PI);
      scene.remove(p.mesh);
      const decal = paperDecal();
      decal.position.copy(p.end); decal.position.y = 0.03;
      worldGroup.add(decal);
      if (p.target) deliver(p.target);
      papers.splice(i, 1);
      continue;
    }
    const pos = bezier(p.start, p.control, p.end, p.t);
    p.mesh.position.copy(pos);
    p.mesh.rotation.x += dt * 14;
    p.mesh.rotation.y += dt * 9;
  }
}

function deliver(target) {
  target.delivered = true;
  worldGroup.remove(target.marker);
  state.score += 100;
  state.delivered++;
  updateHud();
  showToast('+100 Delivered!');
}

// ============================================================
// game state
// ============================================================
const state = { phase: 'start', day: 1, score: 0, bag: 0, bagMax: 12, delivered: 0, dayStartScore: 0 };
const HIGH_KEY = 'paperRouteHighScore';

function bagMaxForDay(day) { return 10 + Math.min(10, day) * 1; }

function updateHud() {
  document.getElementById('hudDay').textContent = state.day;
  document.getElementById('hudScore').textContent = state.score;
  document.getElementById('hudPapers').textContent = state.bag;
}

let toastTimer = null;
function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 1100);
}

function showDayBanner(day) {
  const el = document.getElementById('dayBanner');
  document.getElementById('dayBannerNum').textContent = day;
  el.classList.add('show');
  setTimeout(() => el.classList.remove('show'), 1400);
}

function beginDay(day) {
  state.day = day;
  state.bagMax = bagMaxForDay(day);
  state.bag = Math.min(state.bagMax, (state.phase === 'start' ? state.bagMax : state.bag) + (day > 1 ? 8 : 0));
  if (day === 1) state.bag = state.bagMax;
  state.delivered = 0;
  state.dayStartScore = state.score;
  startDay(day);
  player.root.position.set(0, 0, 0);
  facingAngle = 0;
  papers.forEach(p => scene.remove(p.mesh));
  papers = [];
  state.phase = 'playing';
  updateHud();
  updateProgress(0);
  showDayBanner(day);
}

function updateProgress(frac) {
  document.getElementById('progressFill').style.width = `${Math.min(100, frac * 100).toFixed(1)}%`;
  const label = document.getElementById('progressLabel');
  if (frac >= 1) label.textContent = 'Route finished';
  else if (frac < 0.02) label.textContent = 'Start of route';
  else label.textContent = `${Math.round(frac * 100)}% of route`;
}

function endDay() {
  state.phase = 'dayEnd';
  const dayScore = state.score - state.dayStartScore;
  const high = Math.max(Number(localStorage.getItem(HIGH_KEY) || 0), state.score);
  localStorage.setItem(HIGH_KEY, String(high));

  document.getElementById('endTitle').textContent = `Day ${state.day} Complete`;
  document.getElementById('endDelivered').textContent = `${state.delivered}/${targets.length}`;
  document.getElementById('endDayScore').textContent = dayScore;
  document.getElementById('endTotalScore').textContent = state.score;
  const allDelivered = targets.length > 0 && state.delivered === targets.length;
  document.getElementById('endSub').textContent = allDelivered
    ? 'Every paper landed right where it should. Perfect route!'
    : state.delivered === 0
      ? 'Route finished, but no papers delivered. Try aiming closer to the doors next time.'
      : 'Route finished. Keep an eye out for the yellow mail markers.';
  document.getElementById('endHigh').textContent = `High score: ${high}`;
  document.getElementById('endOverlay').classList.remove('hidden');
}

document.getElementById('startBtn').addEventListener('click', () => {
  document.getElementById('startOverlay').classList.add('hidden');
  beginDay(1);
});
document.getElementById('nextBtn').addEventListener('click', () => {
  document.getElementById('endOverlay').classList.add('hidden');
  beginDay(state.day + 1);
});
{
  const high = Number(localStorage.getItem(HIGH_KEY) || 0);
  if (high > 0) document.getElementById('startHigh').textContent = `High score: ${high}`;
}

// ============================================================
// main loop
// ============================================================
let last = performance.now();
function tick(now) {
  requestAnimationFrame(tick);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;

  if (state.phase === 'playing') {
    const inp = inputVector();
    const moving = inp.mag > 0.05;
    const speed = PLAYER_SPEED * inp.mag;
    player.root.position.x += inp.x * speed * dt;
    player.root.position.z += inp.z * speed * dt;
    player.root.position.x = Math.max(-CORRIDOR_HALF, Math.min(CORRIDOR_HALF, player.root.position.x));
    player.root.position.z = Math.min(0, player.root.position.z);

    if (moving) {
      const target = Math.atan2(inp.x, -inp.z);
      let diff = target - facingAngle;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      facingAngle += diff * Math.min(1, dt * 10);
    }
    player.root.rotation.y = facingAngle;
    player.update(dt, inp.mag, moving);

    for (const r of refills) {
      if (!r.active) continue;
      const d = Math.hypot(player.root.position.x - r.x, player.root.position.z - r.z);
      if (d < 0.9) {
        r.active = false;
        worldGroup.remove(r.mesh);
        state.bag = Math.min(state.bagMax, state.bag + 6);
        updateHud();
        showToast('+6 papers restocked');
      }
    }

    updatePapers(dt);
    updateProgress(-player.root.position.z / routeLength);

    const camTargetX = player.root.position.x * 0.5;
    camera.position.lerp(new THREE.Vector3(camTargetX, CAM_HEIGHT, player.root.position.z + CAM_DIST), 1 - Math.pow(0.0008, dt));
    camera.lookAt(camTargetX, 1.2, player.root.position.z - 5);

    if (-player.root.position.z >= routeLength) endDay();
  } else {
    updatePapers(dt);
  }

  renderer.render(scene, camera);
}
requestAnimationFrame(tick);
