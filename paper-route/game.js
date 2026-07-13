import * as THREE from './vendor/three.module.min.js';

// ============================================================
// palette
// ============================================================
const SKY_TOP = '#8fd8cf';
const SKY_HORIZON = '#e9f5ee';
const FOG_COLOR = '#cfe9dd';
const ROAD_COLOR = 0xb7c0ac;
const PATH_STRIPE = 0xdadfc9;
const BUILDING_COLORS = [0xc9a06b, 0x8fa38f, 0xb98a86, 0x7f97a3, 0xd9c48a];

const CHAR = {
  jacket: 0x3fa9a0,
  jacketDark: 0x2f8078,
  pack: 0xe0a83f,
  pants: 0x33363b,
  skin: 0xf0c9a3,
  hair: 0x352a3d,
  shoe: 0xf4f1e6,
};

// ============================================================
// path (waypoints the alley follows) + corridor width
// ============================================================
const PATH = [
  { x: 0, z: 0 },
  { x: 1.6, z: -15 },
  { x: 1.6, z: -29 },
  { x: -2.6, z: -41 },
  { x: -2.6, z: -57 },
  { x: 3.6, z: -69 },
  { x: 3.6, z: -90 },
];
const CORRIDOR_HALF = 3.4;
const BAG_MAX = 5;

// smooth curve through PATH (arc-length sampled), used to drive both the
// character and the road/building placement so corners are continuous
// curves rather than sharp polyline joins with a position discontinuity
const routeCurve = new THREE.CatmullRomCurve3(
  PATH.map(p => new THREE.Vector3(p.x, 0, p.z)), false, 'catmullrom', 0.4
);
routeCurve.arcLengthDivisions = 300;
const PATH_TOTAL_LEN = routeCurve.getLength();
function samplePath(t) {
  const u = Math.max(0, Math.min(1, t / PATH_TOTAL_LEN));
  const pos = routeCurve.getPointAt(u);
  const tangent = routeCurve.getTangentAt(u);
  tangent.y = 0;
  if (tangent.lengthSq() > 0.0001) tangent.normalize();
  return { pos, tangent };
}

// ============================================================
// boot
// ============================================================
const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(FOG_COLOR, 24, 85);

const camera = new THREE.PerspectiveCamera(52, 1, 0.1, 500);

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);

// ---- sky dome ----
function makeSkyTexture() {
  const c = document.createElement('canvas');
  c.width = 1; c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, SKY_TOP);
  g.addColorStop(1, SKY_HORIZON);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
const skyDome = new THREE.Mesh(
  new THREE.SphereGeometry(300, 16, 16),
  new THREE.MeshBasicMaterial({ map: makeSkyTexture(), side: THREE.BackSide, fog: false })
);
scene.add(skyDome);
scene.background = new THREE.Color(SKY_HORIZON);

// ---- lights ----
const hemi = new THREE.HemisphereLight(0xbfeee2, 0x9a8a72, 0.95);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff3d6, 1.5);
sun.position.set(14, 22, 10);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.camera.left = -30; sun.shadow.camera.right = 30;
sun.shadow.camera.top = 30; sun.shadow.camera.bottom = -30;
sun.shadow.camera.near = 1; sun.shadow.camera.far = 70;
sun.shadow.bias = -0.0025;
scene.add(sun);
const sunTarget = new THREE.Object3D();
scene.add(sunTarget);
sun.target = sunTarget;

// ---- toon shading helper ----
function toonGradient(steps = 4) {
  const c = document.createElement('canvas');
  c.width = steps; c.height = 1;
  const ctx = c.getContext('2d');
  for (let i = 0; i < steps; i++) {
    const v = Math.round(255 * ((i + 1) / steps));
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(i, 0, 1, 1);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  return tex;
}
const gradientMap = toonGradient(4);
function toonMat(color) {
  return new THREE.MeshToonMaterial({ color, gradientMap });
}

function addOutline(mesh, factor = 1.06, color = 0x14140f) {
  const outline = new THREE.Mesh(mesh.geometry, new THREE.MeshBasicMaterial({ color, side: THREE.BackSide, fog: true }));
  outline.scale.setScalar(factor);
  mesh.add(outline);
  return outline;
}

function box(w, h, d, color, outline = true) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), toonMat(color));
  m.castShadow = true; m.receiveShadow = true;
  if (outline) addOutline(m);
  return m;
}
function cyl(rt, rb, h, color, segs = 8, outline = true) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, segs), toonMat(color));
  m.castShadow = true; m.receiveShadow = true;
  if (outline) addOutline(m);
  return m;
}
function cone(r, h, color, segs = 8, outline = true) {
  const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, segs), toonMat(color));
  m.castShadow = true; m.receiveShadow = true;
  if (outline) addOutline(m);
  return m;
}
function sphere(r, color, segs = 10, outline = true) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, segs, Math.max(6, segs - 4)), toonMat(color));
  m.castShadow = true; m.receiveShadow = true;
  if (outline) addOutline(m);
  return m;
}

// ============================================================
// ground / road ribbon along the path
// ============================================================
const world = new THREE.Group();
scene.add(world);

{
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(260, 260),
    toonMat(0xdfe6d4)
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, -0.02, -45);
  ground.receiveShadow = true;
  world.add(ground);
}

// builds a flat triangle-strip mesh of constant half-width that follows the
// route curve, so the road surface stays continuous through corners
function buildRibbon(halfWidth, y, step = 1.5) {
  const n = Math.max(2, Math.ceil(PATH_TOTAL_LEN / step));
  const positions = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const p = routeCurve.getPointAt(u);
    const tan = routeCurve.getTangentAt(u); tan.y = 0; tan.normalize();
    const perp = new THREE.Vector3(-tan.z, 0, tan.x);
    positions.push(p.x + perp.x * halfWidth, y, p.z + perp.z * halfWidth);
    positions.push(p.x - perp.x * halfWidth, y, p.z - perp.z * halfWidth);
  }
  const idx = [];
  for (let i = 0; i < n; i++) {
    const a = i * 2, b = i * 2 + 1, c = (i + 1) * 2, d = (i + 1) * 2 + 1;
    idx.push(a, c, b, b, c, d);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

const road = new THREE.Mesh(buildRibbon(CORRIDOR_HALF + 0.75, 0), toonMat(ROAD_COLOR));
road.receiveShadow = true;
world.add(road);
const stripe = new THREE.Mesh(buildRibbon(0.17, 0.01), new THREE.MeshBasicMaterial({ color: PATH_STRIPE, fog: true }));
world.add(stripe);

// ============================================================
// props
// ============================================================
function tree(x, z) {
  const g = new THREE.Group();
  const trunk = cyl(0.16, 0.22, 2.1, 0x6b4a34, 6);
  trunk.position.y = 1.05;
  g.add(trunk);
  const cCols = [0x5f8f5a, 0x4a7548];
  for (let i = 0; i < 3; i++) {
    const s = sphere(0.85 - i * 0.14, cCols[i % 2], 8);
    s.position.set((Math.random() - 0.5) * 0.4, 2.1 + i * 0.55, (Math.random() - 0.5) * 0.4);
    g.add(s);
  }
  g.position.set(x, 0, z);
  world.add(g);
}

function pole(x, z) {
  const g = new THREE.Group();
  const post = cyl(0.09, 0.11, 5.6, 0x777267, 6);
  post.position.y = 2.8;
  g.add(post);
  const arm = box(1.6, 0.08, 0.08, 0x777267);
  arm.position.set(0.7, 5.1, 0);
  g.add(arm);
  g.position.set(x, 0, z);
  world.add(g);
}

function mailbox(x, z, id) {
  const g = new THREE.Group();
  const post = cyl(0.08, 0.1, 0.9, 0xe7e2d3, 6);
  post.position.y = 0.45;
  g.add(post);
  const body = box(0.5, 0.42, 0.34, 0xc1443a);
  body.position.y = 1.05;
  g.add(body);
  const lid = cyl(0.25, 0.25, 0.34, 0xa8362e, 8);
  lid.rotation.z = Math.PI / 2;
  lid.position.set(0, 1.26, 0);
  lid.scale.set(1, 0.72, 1);
  g.add(lid);
  g.position.set(x, 0, z);
  g.userData.isMailbox = true;
  g.userData.id = id;
  g.userData.filled = true;
  world.add(g);
  return g;
}

function depotStack(x, z) {
  const g = new THREE.Group();
  const crate = box(0.7, 0.5, 0.5, 0x8a6a44);
  crate.position.y = 0.25;
  g.add(crate);
  for (let i = 0; i < 4; i++) {
    const p = box(0.42, 0.05, 0.3, 0xf3ecd9, false);
    p.position.set(0, 0.53 + i * 0.06, 0);
    p.rotation.y = (Math.random() - 0.5) * 0.3;
    g.add(p);
  }
  g.position.set(x, 0, z);
  world.add(g);
}

function paperStackOnBack(count) {
  const g = new THREE.Group();
  for (let i = 0; i < count; i++) {
    const p = box(0.28, 0.045, 0.2, 0xf3ecd9, false);
    p.position.set(0, i * 0.05, 0);
    g.add(p);
  }
  return g;
}

// buildings + street furniture sampled along the route curve, so placement
// stays consistent with the actual (curved) road surface through corners
const buildingRand = (() => { let s = 42; return () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return (s / 0x7fffffff); }; })();
const BUILDING_STEP = 7;
const buildingSteps = Math.max(1, Math.round(PATH_TOTAL_LEN / BUILDING_STEP));
for (let s = 0; s < buildingSteps; s++) {
  const u = (s + 0.5) / buildingSteps;
  const center = routeCurve.getPointAt(u);
  const tan = routeCurve.getTangentAt(u); tan.y = 0; tan.normalize();
  const perp = new THREE.Vector3(-tan.z, 0, tan.x);
  const yaw = Math.atan2(tan.x, tan.z);
  for (const side of [-1, 1]) {
    if (buildingRand() < 0.18) continue; // occasional gap
    const offset = CORRIDOR_HALF + 1.6 + buildingRand() * 1.2;
    const bx = center.x + perp.x * offset * side, bz = center.z + perp.z * offset * side;
    const h = 3 + buildingRand() * 3.4;
    const w = 3.2 + buildingRand() * 1.6;
    const d = 3.2 + buildingRand() * 1.6;
    const color = BUILDING_COLORS[Math.floor(buildingRand() * BUILDING_COLORS.length)];
    const bld = box(w, h, d, color, false);
    bld.position.set(bx, h / 2, bz);
    bld.rotation.y = yaw + (buildingRand() - 0.5) * 0.15;
    world.add(bld);
    const roof = box(w * 1.06, 0.35, d * 1.06, 0x555049, false);
    roof.position.set(bx, h + 0.17, bz);
    roof.rotation.y = bld.rotation.y;
    world.add(roof);
  }
  if (s % 3 === 0) tree(center.x + perp.x * (CORRIDOR_HALF + 0.6), center.z + perp.z * (CORRIDOR_HALF + 0.6));
  if (s % 4 === 2) pole(center.x - perp.x * (CORRIDOR_HALF + 0.2), center.z - perp.z * (CORRIDOR_HALF + 0.2));
}

depotStack(-1.3, -1.6);
const mailboxes = [
  mailbox(1.6 + CORRIDOR_HALF - 0.6, -22, 0),
  mailbox(-2.6 - CORRIDOR_HALF + 0.6, -50, 1),
  mailbox(3.6 + CORRIDOR_HALF - 0.6, -80, 2),
];

// ============================================================
// character
// ============================================================
const player = new THREE.Group();
world.add(player);

const bodyPivot = new THREE.Group();
player.add(bodyPivot);

const torso = box(0.46, 0.56, 0.3, CHAR.jacket);
torso.position.y = 0.98;
bodyPivot.add(torso);

const backpack = box(0.34, 0.4, 0.2, CHAR.pack);
backpack.position.set(0, 0.98, -0.24);
bodyPivot.add(backpack);

let paperStack = paperStackOnBack(BAG_MAX);
paperStack.position.set(0, 1.2, -0.24);
bodyPivot.add(paperStack);

const head = sphere(0.27, CHAR.skin, 12);
head.position.y = 1.5;
bodyPivot.add(head);

const hair = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.62), toonMat(CHAR.hair));
hair.castShadow = true;
addOutline(hair);
hair.position.y = 1.55;
bodyPivot.add(hair);

function limb(color, len) {
  const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, len, 3, 6), toonMat(color));
  m.castShadow = true;
  addOutline(m, 1.08);
  return m;
}

const armL = limb(CHAR.jacketDark, 0.44);
armL.position.set(-0.3, 1.12, 0);
bodyPivot.add(armL);
const armR = limb(CHAR.jacketDark, 0.44);
armR.position.set(0.3, 1.12, 0);
bodyPivot.add(armR);

const legL = limb(CHAR.pants, 0.5);
legL.position.set(-0.13, 0.55, 0);
bodyPivot.add(legL);
const legR = limb(CHAR.pants, 0.5);
legR.position.set(0.13, 0.55, 0);
bodyPivot.add(legR);

const shoeL = box(0.16, 0.12, 0.24, CHAR.shoe);
shoeL.position.set(-0.13, 0.08, 0.05);
bodyPivot.add(shoeL);
const shoeR = box(0.16, 0.12, 0.24, CHAR.shoe);
shoeR.position.set(0.13, 0.08, 0.05);
bodyPivot.add(shoeR);

// soft blob shadow beneath character (extra readability on top of real shadow)
const blob = new THREE.Mesh(
  new THREE.CircleGeometry(0.42, 16),
  new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.22, fog: false })
);
blob.rotation.x = -Math.PI / 2;
blob.position.y = 0.015;
player.add(blob);

// ============================================================
// particles (delivered-paper toss)
// ============================================================
const particles = [];
function tossPaper(from, to) {
  const m = box(0.22, 0.03, 0.16, 0xf3ecd9, false);
  m.position.copy(from);
  m.position.y += 1.1;
  world.add(m);
  particles.push({ mesh: m, from: from.clone().setY(from.y + 1.1), to: to.clone().setY(1.0), t: 0, dur: 0.5 });
}
function updateParticles(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.t += dt / p.dur;
    if (p.t >= 1) { world.remove(p.mesh); particles.splice(i, 1); continue; }
    p.mesh.position.lerpVectors(p.from, p.to, p.t);
    p.mesh.position.y += Math.sin(p.t * Math.PI) * 1.1;
    p.mesh.rotation.y += dt * 10;
    p.mesh.rotation.x += dt * 6;
  }
}

// ============================================================
// input: joystick + keyboard
// ============================================================
const stickBase = document.getElementById('stickBase');
const stickKnob = document.getElementById('stickKnob');
let stickActive = false, stickId = null, stickOriginX = 0, stickOriginY = 0;
let inputX = 0, inputY = 0;
const STICK_MAX = 46;

function stickStart(id, x, y) {
  stickActive = true; stickId = id; stickOriginX = x; stickOriginY = y;
  stickBase.style.left = (x - 58) + 'px';
  stickBase.style.top = (y - 58) + 'px';
  stickBase.classList.remove('hidden');
  stickKnob.style.transform = 'translate(0px,0px)';
}
function stickMove(x, y) {
  if (!stickActive) return;
  let dx = x - stickOriginX, dy = y - stickOriginY;
  const d = Math.hypot(dx, dy);
  if (d > STICK_MAX) { dx = dx / d * STICK_MAX; dy = dy / d * STICK_MAX; }
  stickKnob.style.transform = `translate(${dx}px,${dy}px)`;
  inputX = dx / STICK_MAX;
  inputY = -dy / STICK_MAX;
}
function stickEnd() {
  stickActive = false; stickId = null;
  stickBase.classList.add('hidden');
  inputX = 0; inputY = 0;
}

canvas.addEventListener('touchstart', e => {
  if (gameState !== 'playing') return;
  for (const t of e.changedTouches) {
    if (!stickActive && t.clientY > window.innerHeight * 0.18) {
      stickStart(t.identifier, t.clientX, t.clientY);
      break;
    }
  }
}, { passive: true });
canvas.addEventListener('touchmove', e => {
  for (const t of e.changedTouches) if (t.identifier === stickId) stickMove(t.clientX, t.clientY);
}, { passive: true });
canvas.addEventListener('touchend', e => {
  for (const t of e.changedTouches) if (t.identifier === stickId) stickEnd();
}, { passive: true });
canvas.addEventListener('touchcancel', () => stickEnd(), { passive: true });

let mouseDown = false;
canvas.addEventListener('mousedown', e => { if (gameState === 'playing') { mouseDown = true; stickStart('mouse', e.clientX, e.clientY); } });
window.addEventListener('mousemove', e => { if (mouseDown) stickMove(e.clientX, e.clientY); });
window.addEventListener('mouseup', () => { if (mouseDown) { mouseDown = false; stickEnd(); } });

const keys = {};
window.addEventListener('keydown', e => { keys[e.key.toLowerCase()] = true; });
window.addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });
function keyboardInput() {
  let x = 0, y = 0;
  if (keys['arrowleft'] || keys['a']) x -= 1;
  if (keys['arrowright'] || keys['d']) x += 1;
  if (keys['arrowup'] || keys['w']) y += 1;
  if (keys['arrowdown'] || keys['s']) y -= 1;
  return { x, y };
}

// ============================================================
// camera rig + movement
// ============================================================
let facing = new THREE.Vector3(0, 0, -1);
let pathT = 0, lateral = 0;
const camPos = new THREE.Vector3(0, 3.4, 6.2);
const camLook = new THREE.Vector3(0, 1.4, 0);
camera.position.copy(camPos);

const FORWARD_SPEED = 6.5;
const LATERAL_SPEED = 5.5;
let walkT = 0;
let lean = 0;
let bag = BAG_MAX, delivered = 0;
let toastTimer = 0;

const $ = id => document.getElementById(id);
const bagCountEl = $('bagCount');
const deliveredCountEl = $('deliveredCount');
const toastEl = $('toast');

function showToast(text) {
  toastEl.textContent = text;
  toastEl.classList.remove('hidden');
  toastEl.style.opacity = '1';
  toastTimer = 1.4;
}

function refreshHud() {
  bagCountEl.textContent = bag;
  deliveredCountEl.textContent = delivered;
}

function updatePlayer(dt) {
  const kb = keyboardInput();
  const ix = stickActive ? inputX : kb.x;
  const iy = stickActive ? inputY : kb.y;
  const rawMag = Math.hypot(ix, iy);
  const mag = Math.min(1, rawMag);
  const mvx = rawMag > 1 ? ix / rawMag : ix;
  const mvy = rawMag > 1 ? iy / rawMag : iy;

  if (mag > 0.05) {
    pathT = Math.max(0, Math.min(PATH_TOTAL_LEN, pathT + FORWARD_SPEED * mvy * dt));
    lateral = Math.max(-(CORRIDOR_HALF - 0.4), Math.min(CORRIDOR_HALF - 0.4, lateral + LATERAL_SPEED * mvx * dt));
    walkT += dt * (5 + mag * 5);
  } else {
    walkT += dt * 1.2;
  }

  const sample = samplePath(pathT);
  const perp = new THREE.Vector3(-sample.tangent.z, 0, sample.tangent.x);
  player.position.copy(sample.pos).addScaledVector(perp, lateral);

  const prevYaw = Math.atan2(facing.x, facing.z);
  if (mag > 0.05) {
    facing.lerp(sample.tangent, 1 - Math.pow(0.00003, dt));
    if (facing.lengthSq() > 0.0001) facing.normalize();
  }
  const yaw = Math.atan2(facing.x, facing.z);
  player.rotation.y = yaw;

  let yawDelta = yaw - prevYaw;
  if (yawDelta > Math.PI) yawDelta -= Math.PI * 2;
  if (yawDelta < -Math.PI) yawDelta += Math.PI * 2;
  const turnRate = dt > 0 ? yawDelta / dt : 0;
  const targetLean = Math.max(-0.5, Math.min(0.5, turnRate * 0.09));
  lean += (targetLean - lean) * Math.min(1, dt * 6);
  bodyPivot.rotation.z = lean;

  const swing = mag > 0.05 ? Math.sin(walkT) * 0.62 * mag : Math.sin(walkT) * 0.05;
  legL.rotation.x = swing;
  legR.rotation.x = -swing;
  armL.rotation.x = -swing * 0.9;
  armR.rotation.x = swing * 0.9;
  bodyPivot.position.y = Math.abs(Math.sin(walkT)) * 0.05 * (mag > 0.05 ? 1 : 0.3);

  // mailbox delivery
  for (const mb of mailboxes) {
    const d = Math.hypot(player.position.x - mb.position.x, player.position.z - mb.position.z);
    if (d < 1.3 && mb.userData.filled && bag > 0) {
      mb.userData.filled = false;
      bag--; delivered++;
      tossPaper(player.position, mb.position);
      paperStack.children.forEach((c, idx) => c.visible = idx < bag);
      refreshHud();
      showToast('Delivered!');
    }
  }
  // depot refill
  const dDep = Math.hypot(player.position.x - (-1.3), player.position.z - (-1.6));
  if (dDep < 1.4 && bag < BAG_MAX) {
    bag = BAG_MAX;
    paperStack.children.forEach(c => c.visible = true);
    refreshHud();
  }
}

function updateCamera(dt) {
  const back = facing.clone().multiplyScalar(-4.6);
  const desiredPos = player.position.clone().add(back).add(new THREE.Vector3(0, 3.1, 0));
  const desiredLook = player.position.clone().add(facing.clone().multiplyScalar(3)).add(new THREE.Vector3(0, 1.3, 0));

  camPos.lerp(desiredPos, 1 - Math.pow(0.0003, dt));
  camLook.lerp(desiredLook, 1 - Math.pow(0.0003, dt));
  camera.position.copy(camPos);
  camera.lookAt(camLook);

  sunTarget.position.copy(player.position);
  sun.position.copy(player.position).add(new THREE.Vector3(14, 22, 10));
}

// ============================================================
// game state / UI wiring
// ============================================================
let gameState = 'start'; // start | dialogue | playing
const startScreen = $('startScreen');
const dialogueScreen = $('dialogueScreen');
const hud = $('hud');
const playBtn = $('playBtn');
const advanceBtn = $('advanceBtn');

playBtn.addEventListener('click', () => {
  startScreen.classList.add('hidden');
  dialogueScreen.classList.remove('hidden');
  gameState = 'dialogue';
});
advanceBtn.addEventListener('click', () => {
  dialogueScreen.classList.add('hidden');
  hud.classList.remove('hidden');
  gameState = 'playing';
  refreshHud();
});

window.__PR = {
  get pos() { return { x: player.position.x, z: player.position.z }; },
  get bag() { return bag; },
  get delivered() { return delivered; },
  mailboxPositions: mailboxes.map(m => ({ x: m.position.x, z: m.position.z, id: m.userData.id })),
};
window.__gameLoaded = true;

const timer = new THREE.Timer();
timer.connect(document);
function animate() {
  requestAnimationFrame(animate);
  timer.update();
  const dt = Math.min(0.05, timer.getDelta());
  if (gameState === 'playing') updatePlayer(dt);
  updateCamera(dt);
  updateParticles(dt);
  if (toastTimer > 0) {
    toastTimer -= dt;
    if (toastTimer <= 0) toastEl.classList.add('hidden');
  }
  renderer.render(scene, camera);
}
resize();
animate();
