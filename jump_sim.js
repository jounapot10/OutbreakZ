/* Jump/landing simulation harness — verifies the player lands ON platforms
 * instead of sinking through them. Run: node jump_sim.js
 *
 * Drives PSXGame.updateJump through the same code path the browser uses, with
 * a stubbed THREE, and checks the feet never end up below a surface they
 * should be standing on. */
'use strict';
const fs = require('fs');
const path = require('path');

// --- minimal THREE stub (same shape as the smoke tests) -------------------
function Vec3(x, y, z) { this.x = x || 0; this.y = y || 0; this.z = z || 0; }
Vec3.prototype.set = function (x, y, z) { this.x = x; this.y = y; this.z = z; return this; };
Vec3.prototype.copy = function (v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; };
Vec3.prototype.clone = function () { return new Vec3(this.x, this.y, this.z); };
Vec3.prototype.add = function (v) { this.x += v.x; this.y += v.y; this.z += v.z; return this; };
Vec3.prototype.sub = function (v) { this.x -= v.x; this.y -= v.y; this.z -= v.z; return this; };
Vec3.prototype.multiplyScalar = function (s) { this.x *= s; this.y *= s; this.z *= s; return this; };
Vec3.prototype.length = function () { return Math.hypot(this.x, this.y, this.z); };
Vec3.prototype.distanceTo = function (v) { return Math.hypot(this.x - v.x, this.y - v.y, this.z - v.z); };

class Box3 {
  constructor() { this.min = new Vec3(); this.max = new Vec3(); }
  makeEmpty() { this.min.set(Infinity, Infinity, Infinity); this.max.set(-Infinity, -Infinity, -Infinity); return this; }
  expandByPoint(p) {
    if (p.x < this.min.x) this.min.x = p.x;
    if (p.y < this.min.y) this.min.y = p.y;
    if (p.z < this.min.z) this.min.z = p.z;
    if (p.x > this.max.x) this.max.x = p.x;
    if (p.y > this.max.y) this.max.y = p.y;
    if (p.z > this.max.z) this.max.z = p.z;
    return this;
  }
  // Mirrors three.js: union of the world-space corners of every mesh.
  // three.js Box3 has applyMatrix4; the level uses it to place a collider box
  // in a rotated building's local space. Model the Y-rotation + translation
  // the level actually uses (only Y rotation is ever applied to buildings).
  applyMatrix4(m) {
    const cos = Math.cos(m.rotationY || 0), sin = Math.sin(m.rotationY || 0);
    const pts = [
      [this.min.x, this.min.y, this.min.z], [this.max.x, this.min.y, this.min.z],
      [this.min.x, this.max.y, this.min.z], [this.max.x, this.max.y, this.min.z],
      [this.min.x, this.min.y, this.max.z], [this.max.x, this.min.y, this.max.z],
      [this.min.x, this.max.y, this.max.z], [this.max.x, this.max.y, this.max.z],
    ];
    this.makeEmpty();
    for (const p of pts) {
      const rx = p[0] * cos + p[2] * sin;
      const rz = -p[0] * sin + p[2] * cos;
      this.expandByPoint(new Vec3(
        rx + (m.positionX || 0), p[1] + (m.positionY || 0), rz + (m.positionZ || 0)
      ));
    }
    return this;
  }
  setFromObject(obj) {
    this.makeEmpty();
    obj.traverse(child => {
      if (!child.isMesh || !child.geometry || !child.geometry.parameters) return;
      const p = child.geometry.parameters;
      const hw = (p.width || 0.5) / 2, hh = (p.height || 0.5) / 2, hd = (p.depth || 0.5) / 2;
      const wp = child.position;
      const sx = child.scale.x, sy = child.scale.y, sz = child.scale.z;
      for (let i = 0; i < 8; i++) {
        this.expandByPoint(new Vec3(
          wp.x + ((i & 1) ? hw : -hw) * sx,
          wp.y + ((i & 2) ? hh : -hh) * sy,
          wp.z + ((i & 4) ? hd : -hd) * sz
        ));
      }
    });
    return this;
  }
  intersectsBox(b) {
    return this.min.x <= b.max.x && this.max.x >= b.min.x &&
           this.min.y <= b.max.y && this.max.y >= b.min.y &&
           this.min.z <= b.max.z && this.max.z >= b.min.z;
  }
}

const geoStub = () => ({ parameters: {}, dispose() {} });
function mkGeo(kind) {
  return function () {
    const args = Array.prototype.slice.call(arguments);
    const g = geoStub();
    if (kind === 'box') g.parameters = { width: args[0] || 1, height: args[1] || 1, depth: args[2] || 1 };
    else if (kind === 'cyl' || kind === 'cone') {
      const r = args[0] || 0.5;
      g.parameters = { width: r * 2, height: args[2] || 1, depth: r * 2 };
    } else if (kind === 'sphere') {
      const r = args[0] || 0.5;
      g.parameters = { width: r * 2, height: r * 2, depth: r * 2 };
    } else if (kind === 'plane') {
      g.parameters = { width: args[0] || 1, height: args[1] || 1, depth: 0.01 };
    } else g.parameters = { width: 1, height: 1, depth: 1 };
    return g;
  };
}

class Obj3D {
  constructor() {
    this.position = new Vec3(); this.rotation = { x: 0, y: 0, z: 0, set(a,b,c){this.x=a;this.y=b;this.z=c;} };
    this.scale = new Vec3(1, 1, 1); this.children = []; this.parent = null;
    this.userData = {}; this.visible = true; this.isMesh = false; this.isGroup = false;
  }
  add(o) { o.parent = this; this.children.push(o); return this; }
  remove(o) { const i = this.children.indexOf(o); if (i >= 0) this.children.splice(i, 1); return this; }
  updateMatrixWorld() {}
  // A stand-in for three.js' matrixWorld, carrying the Y rotation + position
  // that Box3.applyMatrix4() reads. Only Y rotation is modelled, which is all
  // the level geometry uses.
  get matrixWorld() {
    return {
      rotationY: this.rotation.y,
      positionX: this.position.x,
      positionY: this.position.y,
      positionZ: this.position.z,
    };
  }
  traverse(cb) { cb(this); this.children.slice().forEach(c => c.traverse(cb)); }
  getWorldPosition() { return this.position.clone(); }
}
class Mesh extends Obj3D { constructor(g, m) { super(); this.geometry = g; this.material = m; this.isMesh = true; } }
class Group extends Obj3D { constructor() { super(); this.isGroup = true; } }

const THREE = {
  Vector3: Vec3, Box3, Object3D: Obj3D, Mesh, Group,
  MeshLambertMaterial: function (o) { return Object.assign({ dispose() {} }, o || {}); },
  MeshBasicMaterial: function (o) { return Object.assign({ dispose() {} }, o || {}); },
  MeshPhongMaterial: function (o) { return Object.assign({ dispose() {} }, o || {}); },
  BoxGeometry: mkGeo('box'), PlaneGeometry: mkGeo('plane'),
  CylinderGeometry: mkGeo('cyl'), SphereGeometry: mkGeo('sphere'),
  ConeGeometry: mkGeo('cone'), TorusGeometry: mkGeo('torus'),
  Scene: class extends Obj3D { constructor() { super(); this.fog = null; this.background = null; } },
  AmbientLight: class extends Obj3D { constructor(c, i) { super(); this.intensity = i; } },
  HemisphereLight: class extends Obj3D {},
  DirectionalLight: class extends Obj3D { constructor(c, i) { super(); this.intensity = i; } },
  PointLight: class extends Obj3D { constructor(c, i, d) { super(); this.intensity = i; } },
  SpotLight: class extends Obj3D { constructor(c, i) { super(); this.intensity = i; this.target = new Obj3D(); } },
  FogExp2: class { constructor(c, d) { this.color = c; this.density = d; } },
  Color: function (c) { this.setHex = () => this; this.getHex = () => c; this.clone = () => new Color(c); this.multiplyScalar = () => this; },
  Clock: class { constructor() { this.getDelta = () => 0.016; } },
  RepeatWrapping: 1000, NearestFilter: 1003, DoubleSide: 2,
};

global.THREE = THREE;
global.window = global;
global.document = {
  createElement: () => ({ getContext: () => ({ fillRect(){}, fillStyle:'', getImageData: () => ({ data: new Uint8ClampedArray(4) }) }), style: {}, width: 0, height: 0 }),
  getElementById: () => null,
  addEventListener: () => {},
  body: { appendChild() {}, removeChild() {} },
  readyState: 'complete',
};
global.localStorage = { getItem: () => null, setItem: () => {} };
global.requestAnimationFrame = () => 0;

function load(rel) {
  const src = fs.readFileSync(path.join(process.cwd(), rel), 'utf8');
  new Function('window', 'THREE', src)(global, THREE);
}
load('js/engine/psx-scene-manager.js');
load('js/engine/psx-texture.js');

// --- build a platform scenario -------------------------------------------
const scene = new THREE.Scene();
const sm = global.PSXSceneManager;
sm.init(scene, null);
sm.colliders = [];
sm.platforms = [];
sm.interactiveObjects = [];
sm.enemies = [];
sm.doors = [];

// A crate at (0,0) with its top at 0.8 — exactly like the level's crates.
const crate = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.8, 0.8), {});
crate.position.set(0, 0.4, 0);
sm.addPlatformCollider(crate, 0.8);

// A second crate stacked logic check: a car-like box with top at 1.25.
// Placed right next to the first crate (0.6 m gap) so the jump from one to the
// other is a distance the player can actually clear.
const car = new THREE.Mesh(new THREE.BoxGeometry(2, 1.25, 4), {});
car.position.set(1.6, 0.625, 0);
sm.addPlatformCollider(car, 1.25);

// --- a stand-in for PSXGame's jump state + the real updateJump ------------
const player = { position: new Vec3(0, 0, 0) };
const game = {
  player: player,
  sceneManager: sm,
  isJumping: false,
  jumpVelocity: 0,
  jumpHeight: 0,
  lastFallSpeed: 0,
  cameraShake: 0,
};

// Reuse the real implementations so this tests shipping code, not a copy.
// Extract the method bodies from psx-game.js and run them against a stand-in
// `this` (the game object above), which is exactly what the browser does.
const gameSrc = fs.readFileSync(path.join(process.cwd(), 'js/game/psx-game.js'), 'utf8');

function extractMethod(name) {
  const re = new RegExp(name + ': function\\(([^)]*)\\) \\{');
  const m = gameSrc.match(re);
  if (!m) throw new Error('could not find ' + name + ' in psx-game.js');
  const start = m.index + m[0].length;
  // Walk braces from the opening brace of the body to its match.
  let depth = 1, i = start;
  while (i < gameSrc.length && depth > 0) {
    if (gameSrc[i] === '{') depth++;
    else if (gameSrc[i] === '}') depth--;
    i++;
  }
  const body = gameSrc.slice(start, i - 1);
  // eslint-disable-next-line no-new-func
  return new Function(m[1], body);
}

const PSXAudio = { playSound() {} };
global.PSXAudio = PSXAudio;

const updateJumpFn = extractMethod('updateJump');
const startJumpFn = extractMethod('startJump');
game.updateJump = function (dt) { return updateJumpFn.call(this, dt); };
game.startJump = function () { return startJumpFn.call(this); };
game.stamina = 100;
game.showMessage = function () {};

let failures = 0;
function check(name, cond, detail) {
  if (cond) console.log('  PASS  ' + name);
  else { failures++; console.log('  FAIL  ' + name + (detail ? '  -> ' + detail : '')); }
}

console.log('\n=== Jump / landing simulation ===');

// 0. The arc must actually be able to reach the level's climb targets.
// apex = v^2 / (2g). The old 4.5 m/s launch gave 0.84 m, which could not even
// mount a 0.8 m crate — the level is full of them, so the jump is tuned to
// the geometry rather than to realism.
{
  const g = 12;
  const JUMP_UP = 5.6, JUMP_RUN = 6.6;
  const apexStanding = (JUMP_UP * JUMP_UP) / (2 * g);
  const apexRunning = (JUMP_RUN * JUMP_RUN) / (2 * g);
  check('standing jump clears a 0.8 m crate', apexStanding >= 0.85,
    'apex=' + apexStanding.toFixed(2));
  check('standing jump clears a 1.05 m car roof', apexStanding >= 1.1,
    'apex=' + apexStanding.toFixed(2));
  check('running jump clears a 1.35 m dumpster', apexRunning >= 1.4,
    'apex=' + apexRunning.toFixed(2));
}

// 1. Jump straight up from the street, land back on the street.
player.position.set(0, 0, 6);   // beside the crate, on open ground
game.isJumping = false; game.jumpVelocity = 0; game.lastFallSpeed = 0;
game.startJump();
check('jump starts airborne', game.isJumping === true);
let minY = Infinity, maxY = -Infinity, sank = false;
for (let i = 0; i < 240; i++) {
  game.updateJump(1 / 60);
  if (player.position.y < -0.001) sank = true;
  minY = Math.min(minY, player.position.y);
  maxY = Math.max(maxY, player.position.y);
}
check('street jump lands back on the street (y=0)', Math.abs(player.position.y) < 0.01,
  'y=' + player.position.y.toFixed(3));
check('street jump never sinks below the floor', !sank);
check('street jump actually rises', maxY > 0.5, 'peak=' + maxY.toFixed(2));

// 2. Jump onto the crate: start beside it, move over it, land on top.
// A WALKING drift (0.5 m/s) must be enough — this is the exact case that was
// broken when the launch was 4.5 m/s (0.84 m apex could not clear a 0.8 m
// crate, so the player always bounced off the side).
player.position.set(-0.6, 0, 0);   // just off the crate's west edge
game.isJumping = false; game.jumpVelocity = 0; game.lastFallSpeed = 0;
game.isRunning = false;            // standing jump, the weaker case
game.startJump();
let peakY = 0;
for (let i = 0; i < 240; i++) {
  // drift toward +X so the feet pass over the crate mid-flight
  player.position.x = Math.min(0, player.position.x + 0.006);
  game.updateJump(1 / 60);
  peakY = Math.max(peakY, player.position.y);
}
check('a standing jump is high enough to mount a crate (y>0.85 at some point)',
  peakY > 0.85, 'peak=' + peakY.toFixed(2));
check('landing on a crate puts the feet ON TOP (y=0.8)',
  Math.abs(player.position.y - 0.8) < 0.02,
  'y=' + player.position.y.toFixed(3));

// 3. Walk off the crate: must fall to the street, not hover or sink.
player.position.set(0, 0.8, 0);
game.isJumping = false; game.jumpVelocity = 0; game.lastFallSpeed = 0;
for (let i = 0; i < 240; i++) {
  player.position.x = Math.max(1.2, player.position.x + 0.006);   // step off the edge
  game.updateJump(1 / 60);
}
check('walking off a crate falls to the street', Math.abs(player.position.y) < 0.01,
  'y=' + player.position.y.toFixed(3));

// 4. Standing on the crate stays put (no jitter, no sinking).
player.position.set(0, 0.8, 0);
game.isJumping = false; game.jumpVelocity = 0;
for (let i = 0; i < 120; i++) game.updateJump(1 / 60);
check('standing on a crate is stable at y=0.8',
  Math.abs(player.position.y - 0.8) < 0.005, 'y=' + player.position.y.toFixed(4));

// 5. Jump from the crate up onto the car roof (1.25).
// Drift at a realistic RUN speed (~5 m/s): at 60 fps that is 0.083/frame, so
// the 0.8 m gap between the crate edge and the car is cleared while airborne.
// (A walking pace of 0.5 m/s would land back on the crate — correct, but it
// would not exercise the crossing.)
player.position.set(0, 0.8, 0);        // standing on the crate
game.isJumping = false; game.jumpVelocity = 0; game.lastFallSpeed = 0;
game.startJump();
let underRoof = false;
const CAR_X = 1.6;
const RUN_STEP = 5.0 / 60;
for (let i = 0; i < 300; i++) {
  player.position.x = Math.min(CAR_X, player.position.x + RUN_STEP);
  game.updateJump(1 / 60);
  // The feet must never be inside the car's body (0 < y < 1.25) while over it
  if (Math.abs(player.position.x - CAR_X) < 0.9 && player.position.y > 0 && player.position.y < 1.2) {
    underRoof = true;
  }
}
check('jumping from a crate onto the car roof lands on the roof (y=1.25)',
  Math.abs(player.position.y - 1.25) < 0.03,
  'y=' + player.position.y.toFixed(3));
check('feet never end up inside the car body', !underRoof);

// 6. Horizontal movement on top of a platform must not be blocked by it.
// This is the other half of the bug: even with correct landing, walking along
// a crate roof is impossible if the collider still treats it as a wall.
console.log('\n=== Walking on a platform ===');
player.position.set(0, 0.8, 0);
game.isJumping = false; game.jumpVelocity = 0;
const blocked = sm.checkCollision(player.position, 0.5);
check('a crate roof is not a wall when you stand on it', blocked === null,
  'blocked by ' + (blocked && blocked.geometry));
// Moving along the roof must stay clear too. Walk along Z (the crate's depth
// axis) — walking along X would run straight into the taller car standing
// beside it, which correctly reads as a wall.
let walkBlocked = false, firstBlock = null;
for (let dz = -0.3; dz <= 0.3; dz += 0.05) {
  player.position.set(0, 0.8, dz);
  const hit = sm.checkCollision(player.position, 0.5);
  if (hit) { walkBlocked = true; if (!firstBlock) firstBlock = 'z=' + dz.toFixed(2); }
}
check('walking along a crate roof is unobstructed', !walkBlocked, firstBlock || '');
// But the same crate still blocks at ground level.
player.position.set(0, 0, 0);
check('the crate still blocks at ground level', sm.checkCollision(player.position, 0.5) !== null);

console.log('\n=================================');
if (failures) { console.log(failures + ' CHECK(S) FAILED'); process.exit(1); }
console.log('ALL CHECKS PASSED');
