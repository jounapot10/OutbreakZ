/* Level structural smoke test.
 *
 *   node smoke_level.js
 *
 * Loads the demo level under a stubbed THREE and verifies the structural
 * contracts the game depends on: hinged doors, doorway collision, facade
 * orientation, reachable interior items, and clean reload behaviour.
 * It does NOT check pixels — browser testing is left to the user. */
'use strict';

const fs = require('fs');
const path = require('path');

// ---- minimal THREE stub ------------------------------------------------
function Vec3(x, y, z) { this.x = x || 0; this.y = y || 0; this.z = z || 0; }
Vec3.prototype.set = function (x, y, z) { this.x = x; this.y = y; this.z = z; return this; };
Vec3.prototype.copy = function (v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; };
Vec3.prototype.clone = function () { return new Vec3(this.x, this.y, this.z); };
Vec3.prototype.add = function (v) { this.x += v.x; this.y += v.y; this.z += v.z; return this; };
Vec3.prototype.sub = function (v) { this.x -= v.x; this.y -= v.y; this.z -= v.z; return this; };
Vec3.prototype.multiplyScalar = function (s) { this.x *= s; this.y *= s; this.z *= s; return this; };
Vec3.prototype.length = function () { return Math.hypot(this.x, this.y, this.z); };
Vec3.prototype.normalize = function () { const l = this.length() || 1; return this.multiplyScalar(1 / l); };

function Color(c) { this.r = 1; this.g = 1; this.b = 1; if (c !== undefined) this.setHex(c); }
Color.prototype.setHex = function (h) {
  this.r = ((h >> 16) & 255) / 255; this.g = ((h >> 8) & 255) / 255; this.b = (h & 255) / 255;
  return this;
};
Color.prototype.getHex = function () {
  return (Math.round(this.r * 255) << 16) | (Math.round(this.g * 255) << 8) | Math.round(this.b * 255);
};
Color.prototype.clone = function () { const c = new Color(); c.r = this.r; c.g = this.g; c.b = this.b; return c; };
Color.prototype.setHSL = function (h, s, l) { this.r = l; this.g = l; this.b = l; return this; };
Color.prototype.multiplyScalar = function (s) { this.r *= s; this.g *= s; this.b *= s; return this; };

function Euler(x, y, z) { this.x = x || 0; this.y = y || 0; this.z = z || 0; }
Euler.prototype.set = function (x, y, z) { this.x = x; this.y = y; this.z = z; return this; };
Euler.prototype.copy = function (e) { this.x = e.x; this.y = e.y; this.z = e.z; return this; };

class Obj3D {
  constructor() {
    this.position = new Vec3();
    this.rotation = new Euler();
    this.scale = new Vec3(1, 1, 1);
    this.children = [];
    this.parent = null;
    this.userData = {};
    this.visible = true;
    this.isMesh = false;
    this.isGroup = false;
    this.castShadow = false;
    this.receiveShadow = false;
  }
  add(o) { o.parent = this; this.children.push(o); return this; }
  remove(o) { const i = this.children.indexOf(o); if (i >= 0) this.children.splice(i, 1); return this; }
  updateMatrixWorld() {}
  getWorldPosition(v) { return worldPosOf(this); }
  getWorldDirection(v) { return v || new Vec3(); }
  traverse(cb) { cb(this); this.children.slice().forEach(c => c.traverse(cb)); }
}

// World position by walking up the parent chain, applying each ancestor's
// Y rotation then its translation. Only Y rotation is modelled, which is all
// the level geometry uses for these tests.
function worldPosOf(obj) {
  const chain = [];
  let cur = obj;
  while (cur) { chain.push(cur); cur = cur.parent; }
  let x = obj.position.x, y = obj.position.y, z = obj.position.z;
  for (let i = 1; i < chain.length; i++) {
    const n = chain[i];
    const cos = Math.cos(n.rotation.y), sin = Math.sin(n.rotation.y);
    const rx = x * cos + z * sin;
    const rz = -x * sin + z * cos;
    x = rx + n.position.x;
    y = y + n.position.y;
    z = rz + n.position.z;
  }
  return new Vec3(x, y, z);
}

class Mesh extends Obj3D {
  constructor(geo, mat) { super(); this.geometry = geo; this.material = mat; this.isMesh = true; }
  clone() {
    const m = new Mesh(this.geometry, this.material);
    m.position.copy(this.position);
    m.rotation.copy(this.rotation);
    m.scale.copy(this.scale);
    m.visible = this.visible;
    m.castShadow = this.castShadow;
    m.receiveShadow = this.receiveShadow;
    return m;
  }
}
class Group extends Obj3D { constructor() { super(); this.isGroup = true; } }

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
  setFromObject(obj) {
    this.makeEmpty();
    obj.traverse(child => {
      if (!child.isMesh || !child.geometry || !child.geometry.parameters) return;
      const p = child.geometry.parameters;
      const hw = (p.width || 0.5) / 2, hh = (p.height || 0.5) / 2, hd = (p.depth || 0.5) / 2;
      const wp = worldPosOf(child);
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
  setFromCenterAndSize(c, s) {
    this.min.set(c.x - s.x / 2, c.y - s.y / 2, c.z - s.z / 2);
    this.max.set(c.x + s.x / 2, c.y + s.y / 2, c.z + s.z / 2);
    return this;
  }
  intersectsBox(b) {
    return this.min.x <= b.max.x && this.max.x >= b.min.x &&
           this.min.y <= b.max.y && this.max.y >= b.min.y &&
           this.min.z <= b.max.z && this.max.z >= b.min.z;
  }
}

function geoStub(name) {
  return { type: name, attributes: { position: { count: 0, array: [] } }, userData: {}, dispose() {} };
}
// Must be real function declarations — arrow functions cannot be `new`-ed.
function mkGeo(prefix) {
  return function GeoStub() {
    const args = Array.prototype.slice.call(arguments);
    const g = geoStub(prefix + args.join(','));
    // Mirrors three.js bounding boxes — see smoke_all.js for the full note.
    if (prefix === 'box:') {
      g.parameters = { width: args[0] || 1, height: args[1] || 1, depth: args[2] || 1 };
    } else if (prefix === 'cyl:' || prefix === 'cone:') {
      const r = args[0] || 0.5;
      g.parameters = { width: r * 2, height: args[2] || 1, depth: r * 2 };
    } else if (prefix === 'sphere:') {
      const r = args[0] || 0.5;
      g.parameters = { width: r * 2, height: r * 2, depth: r * 2 };
    } else if (prefix === 'torus:' || prefix === 'ring:') {
      const r = args[0] || 0.5;
      const tube = args[1] || 0.1;
      g.parameters = { width: (r + tube) * 2, height: tube * 2, depth: (r + tube) * 2 };
    } else if (prefix === 'circle:' || prefix === 'plane:') {
      const w = prefix === 'circle:' ? (args[0] || 0.5) * 2 : (args[0] || 1);
      const h = prefix === 'circle:' ? (args[0] || 0.5) * 2 : (args[1] || 1);
      g.parameters = { width: w, height: h, depth: 0.01 };
    } else {
      g.parameters = { width: args[0] || 1, height: args[1] || 1, depth: args[2] || 1 };
    }
    return g;
  };
}
const geoFactory = () => ({
  BoxGeometry: mkGeo('box:'), PlaneGeometry: mkGeo('plane:'), CylinderGeometry: mkGeo('cyl:'),
  SphereGeometry: mkGeo('sphere:'), ConeGeometry: mkGeo('cone:'), TorusGeometry: mkGeo('torus:'),
  CircleGeometry: mkGeo('circle:'), RingGeometry: mkGeo('ring:'), LatheGeometry: mkGeo('lathe:'),
  TubeGeometry: mkGeo('tube:'), TetrahedronGeometry: mkGeo('tetra:'), OctahedronGeometry: mkGeo('octa:'),
  IcosahedronGeometry: mkGeo('icosa:'), DodecahedronGeometry: mkGeo('dodeca:'),
  TorusKnotGeometry: mkGeo('knot:'), ExtrudeGeometry: mkGeo('extrude:'),
});

function matStub() { return { dispose() {}, needsUpdate: false }; }

const THREE = Object.assign({
  Vector3: Vec3, Color, Euler, Object3D: Obj3D, Mesh, Group, Box3,
  MeshLambertMaterial: function (o) { return Object.assign(matStub(), o || {}); },
  MeshPhongMaterial: function (o) { return Object.assign(matStub(), o || {}); },
  MeshBasicMaterial: function (o) { return Object.assign(matStub(), o || {}); },
  ShaderMaterial: function (o) { return Object.assign(matStub(), o || {}); },
  PointsMaterial: function (o) { return Object.assign(matStub(), o || {}); },
  Points: class extends Obj3D { constructor(g, m) { super(); this.geometry = g; this.material = m; } },
  Scene: class extends Obj3D { constructor() { super(); this.fog = null; this.background = null; } },
  PerspectiveCamera: class extends Obj3D { constructor() { super(); } updateProjectionMatrix() {} lookAt() {} },
  OrthographicCamera: class extends Obj3D { constructor() { super(); } },
  AmbientLight: class extends Obj3D { constructor(c, i) { super(); this.color = new Color(c); this.intensity = i; } },
  HemisphereLight: class extends Obj3D { constructor() { super(); } },
  DirectionalLight: class extends Obj3D { constructor(c, i) { super(); this.color = new Color(c); this.intensity = i; } },
  PointLight: class extends Obj3D { constructor(c, i, d) { super(); this.color = new Color(c); this.intensity = i; } },
  SpotLight: class extends Obj3D { constructor(c, i) { super(); this.color = new Color(c); this.intensity = i; } },
  FogExp2: class { constructor(c, d) { this.color = new Color(c); this.density = d; } },
  Fog: class { constructor(c) { this.color = new Color(c); } },
  BufferGeometry: class { constructor() { this.attributes = {}; } setAttribute(k, v) { this.attributes[k] = v; } },
  BufferAttribute: class { constructor(a, s) { this.array = a; this.itemSize = s; } },
  CanvasTexture: class { constructor() { this.wrapS = 0; this.wrapT = 0; this.repeat = new Vec3(1, 1, 1); } },
  RepeatWrapping: 1000, NearestFilter: 1003, DoubleSide: 2, FrontSide: 0, AdditiveBlending: 2,
  PCFSoftShadowMap: 2,
  WebGLRenderTarget: class { constructor() { this.texture = {}; } setSize() {} dispose() {} },
  Raycaster: class { constructor() { this.intersectObject = () => []; } },
  Clock: class { constructor() { this.getDelta = () => 0.016; } },
}, geoFactory());

global.THREE = THREE;
global.window = global;
global.performance = global.performance || { now: () => Date.now() };
global.requestAnimationFrame = () => 0;
global.localStorage = { getItem: () => null, setItem: () => {} };
try { global.navigator = { userAgent: 'node' }; } catch (e) { /* read-only in Node 26 */ }

function ctxStub() {
  const noop = () => {};
  return {
    fillStyle: '', strokeStyle: '', lineWidth: 1, globalAlpha: 1,
    fillRect: noop, strokeRect: noop, clearRect: noop, beginPath: noop, closePath: noop,
    moveTo: noop, lineTo: noop, arc: noop, fill: noop, stroke: noop, save: noop, restore: noop,
    translate: noop, rotate: noop, scale: noop, drawImage: noop, putImageData: noop,
    createLinearGradient: () => ({ addColorStop: noop }),
    createRadialGradient: () => ({ addColorStop: noop }),
    getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
    fillText: noop, measureText: () => ({ width: 0 }),
  };
}
global.document = {
  createElement: () => ({ getContext: () => ctxStub(), style: {}, width: 0, height: 0 }),
  getElementById: () => null,
  addEventListener: () => {},
  body: { appendChild: () => {}, removeChild: () => {} },
  readyState: 'complete',
};

// ---- load the modules in dependency order ------------------------------
const root = process.cwd();
function load(rel) {
  const src = fs.readFileSync(path.join(root, rel), 'utf8');
  new Function('window', 'THREE', src)(global, THREE);
}
load('js/engine/psx-texture.js');
load('js/engine/psx-scene-manager.js');
load('js/engine/psx-audio.js');
load('js/engine/psx-character.js');
load('js/game/psx-demo-level.js');

let failures = 0;
function check(name, cond, detail) {
  if (cond) { console.log('  PASS  ' + name); }
  else { failures++; console.log('  FAIL  ' + name + (detail ? '  -> ' + detail : '')); }
}

// ---- build a fake game shell and load the level ------------------------
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera();
const sceneManager = global.PSXSceneManager;
sceneManager.init(scene, camera);
sceneManager.colliders = [];
sceneManager.interactiveObjects = [];
sceneManager.doors = [];
sceneManager.enemies = [];

const game = {
  getScene: () => scene,
  getCamera: () => camera,
  getSceneManager: () => sceneManager,
  getPlayer: () => {
    const p = new THREE.Group();
    p.position.set(0, 0, 10);
    p.visible = true;
    return p;
  },
  showMessage: () => {}, addScore: () => {}, isRaining: false, isPaused: false, onLevelComplete: null,
};

// Keep the test structural: neutralise waves, enemies, audio and weather.
global.PSXDemoLevel.startWaves = function () {
  this.wave = 0; this.waveTimer = 5; this.waveActive = false;
  this.waveEnemiesRemaining = 0; this.maxWaves = 5; this.totalKills = 0;
};
global.PSXDemoLevel.setupEnemies = function () {};
global.PSXDemoLevel.setupAudio = function () {};
global.PSXDemoLevel.setupRain = function () {};
global.PSXDemoLevel.setupCameras = function () {};
global.PSXDemoLevel.setupTriggers = function () {};
global.PSXDemoLevel.setupVehicles = function () {};
global.PSXDemoLevel.setupProps = function () {};
global.PSXDemoLevel.setupStreet = function () {};

console.log('\n=== Loading demo level ===');
global.PSXDemoLevel.load(game);
const level = global.PSXDemoLevel;

console.log('\n=== Buildings & doors ===');
const enterableCount = 4;
check('level reports loaded', level.isLoaded === true);
check('door count matches enterable buildings (' + enterableCount + ')',
  level.doors.length === enterableCount, 'got ' + level.doors.length);

let allRegistered = true;
level.doors.forEach(d => {
  if (sceneManager.doors.indexOf(d) === -1) allRegistered = false;
  if (sceneManager.interactiveObjects.indexOf(d) === -1) allRegistered = false;
  if (d.userData.type !== 'door' || !d.userData.interactive) allRegistered = false;
});
check('every door registered + typed + interactive', allRegistered);

let pivotOk = true;
level.doors.forEach(d => {
  if (d.children.filter(c => c.isGroup || c.isMesh).length === 0) pivotOk = false;
  if (Math.abs(d.position.x) < 0.1) pivotOk = false;   // pivot must sit on a jamb
});
check('door pivots are offset to a hinge (not centred)', pivotOk);

let anglesOk = true;
level.doors.forEach(d => {
  const ud = d.userData;
  if (typeof ud.closedRotY !== 'number' || typeof ud.openRotY !== 'number') anglesOk = false;
  if (ud.openRotY === ud.closedRotY || ud.isOpen !== false) anglesOk = false;
});
check('swing angles prepared and doors start closed', anglesOk);

const lockedDoors = level.doors.filter(d => d.userData.locked);
check('exactly one locked door', lockedDoors.length === 1, 'got ' + lockedDoors.length);
if (lockedDoors.length) {
  check('locked door names its key', lockedDoors[0].userData.requiresKey === 'key_-4_20',
    'got ' + lockedDoors[0].userData.requiresKey);
  check('locked door has a label', !!lockedDoors[0].userData.doorLabel);
}

console.log('\n=== Collision ===');
let doorColliderTagged = false;
sceneManager.colliders.forEach(c => {
  if (c.door && c.door.userData && c.door.userData.type === 'door') doorColliderTagged = true;
});
check('door collider tagged with a door reference', doorColliderTagged);

function boxIsClear(box) {
  const probe = { min: new THREE.Vector3(box[0], box[1], box[2]), max: new THREE.Vector3(box[3], box[4], box[5]) };
  for (let i = 0; i < sceneManager.colliders.length; i++) {
    const c = sceneManager.colliders[i];
    if (c.door && c.door.userData && c.door.userData.isOpen) continue;
    if (probe.min.x <= c.box.max.x && probe.max.x >= c.box.min.x &&
        probe.min.y <= c.box.max.y && probe.max.y >= c.box.min.y &&
        probe.min.z <= c.box.max.z && probe.max.z >= c.box.min.z) return false;
  }
  return true;
}

const testDoor = level.doors[0];
const doorEntry = sceneManager.colliders.find(c => c.door === testDoor);
const db = doorEntry.box;
check('door collider box has real extent',
  db.max.x > db.min.x && db.max.y > db.min.y && db.max.z > db.min.z);

const mid = new THREE.Vector3((db.min.x + db.max.x) / 2, 0, (db.min.z + db.max.z) / 2);
const gap = [mid.x - 0.2, 0.9, mid.z - 0.2, mid.x + 0.2, 1.4, mid.z + 0.2];
check('doorway blocked while the door is closed', boxIsClear(gap) === false);

testDoor.userData.isOpen = true;
check('doorway clear once the door is open', boxIsClear(gap) === true);
testDoor.userData.isOpen = false;
check('doorway blocked again after closing', boxIsClear(gap) === false);

testDoor.userData.isOpen = true;
testDoor.rotation.y = testDoor.userData.openRotY;
level.refreshDoorCollider(testDoor);
check('collider recomputed after the swing', boxIsClear(gap) === true);

testDoor.userData.isOpen = false;
testDoor.rotation.y = testDoor.userData.closedRotY;
level.refreshDoorCollider(testDoor);
check('collider recomputed after closing', boxIsClear(gap) === false);

const gapBlockedByWall = sceneManager.colliders.filter(c => !c.door).some(c =>
  mid.x - 0.25 <= c.box.max.x && mid.x + 0.25 >= c.box.min.x &&
  0.85 <= c.box.max.y && 1.45 >= c.box.min.y &&
  mid.z - 0.25 <= c.box.max.z && mid.z + 0.25 >= c.box.min.z);
check('doorway gap is free of wall colliders', gapBlockedByWall === false);

console.log('\n=== Facades ===');
let facadesOk = true, totalWindows = 0, entrances = 0, facingOk = true;
level.scene.children.forEach(g => {
  if (!g.isGroup || !g.userData.collider) return;
  const f = g.children.filter(c => c.isGroup);
  if (f.length < 4) facadesOk = false;
  const want = g.position.x < 0 ? Math.PI / 2 : -Math.PI / 2;
  if (!g.children.some(c => c.isGroup && Math.abs(c.rotation.y - want) < 1e-6)) facingOk = false;
  f.forEach(facade => {
    facade.children.filter(c => c.isGroup && !c.userData.type).forEach(w => {
      totalWindows++;
      if (!w.children.some(c => c.isMesh)) facadesOk = false;
    });
  });
  if (g.userData.doorPivot) entrances++;
});
check('every building has 4 facade groups', facadesOk);
check('street-facing facade is oriented toward the road', facingOk);
check('every facade carries windows (' + totalWindows + ' total)', totalWindows > 20);
check('enterable buildings have an entrance pivot (' + entrances + ')', entrances === enterableCount);

console.log('\n=== Interior ===');
let interiors = 0;
level.scene.children.forEach(g => {
  if (!g.isGroup || !g.userData.collider) return;
  if (g.children.some(c => c.isGroup && c.children.some(k => k.isMesh && /plane:/.test(k.geometry && k.geometry.type || '')))) {
    interiors++;
  }
});
check('enterable buildings are furnished (' + interiors + ')', interiors === enterableCount);

console.log('\n=== Items inside buildings are reachable ===');
[
  { x: -10.5, z: -19, label: 'ammo in apartment 1' },
  { x: 10.5, z: -21, label: 'health in warehouse' },
  { x: -10.5, z: 21, label: 'ammo in apartment 3' },
  { x: 10.5, z: 21, label: 'health in locked shop' },
].forEach(function (it) {
  const probe = {
    min: new THREE.Vector3(it.x - 0.3, 0.2, it.z - 0.3),
    max: new THREE.Vector3(it.x + 0.3, 0.9, it.z + 0.3),
  };
  let blocked = false;
  for (let i = 0; i < sceneManager.colliders.length; i++) {
    const c = sceneManager.colliders[i];
    if (probe.min.x <= c.box.max.x && probe.max.x >= c.box.min.x &&
        probe.min.y <= c.box.max.y && probe.max.y >= c.box.min.y &&
        probe.min.z <= c.box.max.z && probe.max.z >= c.box.min.z) { blocked = true; break; }
  }
  check('item reachable: ' + it.label, blocked === false);
});

console.log('\n=== Reset/restart hygiene ===');
const collidersBefore = sceneManager.colliders.length;
const doorsBefore = level.doors.length;
global.PSXDemoLevel.load(game);
check('reload keeps the same door count', level.doors.length === doorsBefore,
  doorsBefore + ' -> ' + level.doors.length);
check('reload does not grow the colliders', sceneManager.colliders.length === collidersBefore,
  'grew by ' + (sceneManager.colliders.length - collidersBefore));

console.log('\n=================================');
if (failures) { console.log(failures + ' CHECK(S) FAILED'); process.exit(1); }
console.log('ALL CHECKS PASSED');
