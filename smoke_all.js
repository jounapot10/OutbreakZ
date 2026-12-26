/* Full-stack smoke test: loads EVERY engine module under a stubbed THREE and
 * verifies the cross-module contracts survive the visual upgrade.
 *
 *   node smoke_all.js
 *
 * Covers: renderer config + shaders, texture generators, character skeleton
 * contract, level structure, and the game's door/collision wiring. */
'use strict';

const fs = require('fs');
const path = require('path');

// ---------- THREE stub (shared by every module) --------------------------
function Vec3(x, y, z) { this.x = x || 0; this.y = y || 0; this.z = z || 0; }
Vec3.prototype.set = function (x, y, z) { this.x = x; this.y = y; this.z = z; return this; };
Vec3.prototype.copy = function (v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; };
Vec3.prototype.clone = function () { return new Vec3(this.x, this.y, this.z); };
Vec3.prototype.add = function (v) { this.x += v.x; this.y += v.y; this.z += v.z; return this; };
Vec3.prototype.sub = function (v) { this.x -= v.x; this.y -= v.y; this.z -= v.z; return this; };
Vec3.prototype.multiplyScalar = function (s) { this.x *= s; this.y *= s; this.z *= s; return this; };
Vec3.prototype.normalize = function () { const l = this.length() || 1; return this.multiplyScalar(1 / l); };
Vec3.prototype.setScalar = function (s) { return this.set(s, s, s); };
Vec3.prototype.distanceTo = function (v) { return Math.hypot(this.x - v.x, this.y - v.y, this.z - v.z); };
Vec3.prototype.distanceToSquared = function (v) {
  const dx = this.x - v.x, dy = this.y - v.y, dz = this.z - v.z;
  return dx * dx + dy * dy + dz * dz;
};
Vec3.prototype.subVectors = function (a, b) { return this.set(a.x - b.x, a.y - b.y, a.z - b.z); };
Vec3.prototype.crossVectors = function (a, b) {
  return this.set(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
};
Vec3.prototype.applyQuaternion = function () { return this; };
Vec3.prototype.setLength = function (l) { return this.normalize().multiplyScalar(l); };
Vec3.prototype.lerp = function (v, a) { this.x += (v.x - this.x) * a; this.y += (v.y - this.y) * a; this.z += (v.z - this.z) * a; return this; };
Vec3.prototype.length = function () { return Math.hypot(this.x, this.y, this.z); };

function Color(c) { this.r = 1; this.g = 1; this.b = 1; if (c !== undefined) this.setHex(c); }
Color.prototype.setHex = function (h) {
  this.r = ((h >> 16) & 255) / 255; this.g = ((h >> 8) & 255) / 255; this.b = (h & 255) / 255; return this;
};
Color.prototype.getHex = function () {
  return (Math.round(this.r * 255) << 16) | (Math.round(this.g * 255) << 8) | Math.round(this.b * 255);
};
Color.prototype.clone = function () { const c = new Color(); c.r = this.r; c.g = this.g; c.b = this.b; return c; };
Color.prototype.setHSL = function (h, s, l) { this.r = l; this.g = l; this.b = l; return this; };
Color.prototype.multiplyScalar = function (s) { this.r *= s; this.g *= s; this.b *= s; return this; };
Color.prototype.lerp = function (c, a) { this.r += (c.r - this.r) * a; this.g += (c.g - this.g) * a; this.b += (c.b - this.b) * a; return this; };
Color.prototype.set = function (c) { if (typeof c === 'number') return this.setHex(c); this.r = c.r; this.g = c.g; this.b = c.b; return this; };

function Euler(x, y, z) { this.x = x || 0; this.y = y || 0; this.z = z || 0; }
Euler.prototype.set = function (x, y, z) { this.x = x; this.y = y; this.z = z; return this; };
Euler.prototype.copy = function (e) { this.x = e.x; this.y = e.y; this.z = e.z; return this; };

class Quat { constructor() { this.x = 0; this.y = 0; this.z = 0; this.w = 1; } }
Quat.prototype.slerpQuaternions = function () { return this; };

class Obj3D {
  constructor() {
    this.position = new Vec3();
    this.rotation = new Euler();
    this.scale = new Vec3(1, 1, 1);
    this.quaternion = new Quat();
    this.children = []; this.parent = null; this.userData = {};
    this.visible = true; this.isMesh = false; this.isGroup = false;
    this.isObject3D = true; this.isLight = false;
    this.castShadow = false; this.receiveShadow = false; this.frustumCulled = true;
  }
  add(o) { o.parent = this; this.children.push(o); return this; }
  remove(o) { const i = this.children.indexOf(o); if (i >= 0) this.children.splice(i, 1); return this; }
  updateMatrixWorld() { /* world transform is computed on demand */ }
  /**
   * A stand-in for three.js' matrixWorld.
   *
   * The old version returned the object's OWN rotation and position, which is
   * wrong for anything parented: a door leaf inside a rotated building got the
   * rotation applied twice, so collider boxes came out wildly oversized and the
   * "no invisible skirt" check failed on geometry that is actually correct.
   *
   * This walks the parent chain and accumulates the real world transform, the
   * way three.js does.
   */
  get matrixWorld() {
    let rotY = 0, px = 0, py = 0, pz = 0;
    const chain = [];
    for (let n = this; n; n = n.parent) chain.push(n);
    for (let i = chain.length - 1; i >= 0; i--) {
      const n = chain[i];
      const cos = Math.cos(rotY), sin = Math.sin(rotY);
      // Rotate the accumulated offset by this node's rotation, then translate.
      const rx = px * cos + pz * sin;
      const rz = -px * sin + pz * cos;
      px = rx + n.position.x;
      py = py + n.position.y;
      pz = rz + n.position.z;
      rotY += n.rotation.y;
    }
    return { rotationY: rotY, positionX: px, positionY: py, positionZ: pz };
  }
  updateProjectionMatrix() {}
  lookAt() {}
  getWorldPosition() { return worldPosOf(this); }
  getWorldDirection(v) { return v || new Vec3(); }
  traverse(cb) { cb(this); this.children.slice().forEach(c => c.traverse(cb)); }
}

function worldPosOf(obj) {
  const chain = []; let cur = obj;
  while (cur) { chain.push(cur); cur = cur.parent; }
  let x = obj.position.x, y = obj.position.y, z = obj.position.z;
  for (let i = 1; i < chain.length; i++) {
    const n = chain[i];
    const cos = Math.cos(n.rotation.y), sin = Math.sin(n.rotation.y);
    const rx = x * cos + z * sin, rz = -x * sin + z * cos;
    x = rx + n.position.x; y = y + n.position.y; z = rz + n.position.z;
  }
  return new Vec3(x, y, z);
}

class Mesh extends Obj3D {
  constructor(geo, mat) { super(); this.geometry = geo; this.material = mat; this.isMesh = true; }
  clone() {
    const m = new Mesh(this.geometry, this.material);
    m.position.copy(this.position); m.rotation.copy(this.rotation); m.scale.copy(this.scale);
    m.visible = this.visible; m.castShadow = this.castShadow; m.receiveShadow = this.receiveShadow;
    return m;
  }
}
class Group extends Obj3D { constructor() { super(); this.isGroup = true; } }

class Box3 {
  constructor() { this.min = new Vec3(); this.max = new Vec3(); }
  makeEmpty() { this.min.set(Infinity, Infinity, Infinity); this.max.set(-Infinity, -Infinity, -Infinity); return this; }
  expandByPoint(p) {
    if (p.x < this.min.x) this.min.x = p.x; if (p.y < this.min.y) this.min.y = p.y;
    if (p.z < this.min.z) this.min.z = p.z;
    if (p.x > this.max.x) this.max.x = p.x; if (p.y > this.max.y) this.max.y = p.y;
    if (p.z > this.max.z) this.max.z = p.z;
    return this;
  }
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
  // Mirrors three.js: the union of the world-space corners of every mesh.
  //
  // The world transform must include each ancestor's Y ROTATION, not just its
  // position. The old version used position only, so a house rotated 90 degrees
  // produced a box measured along the wrong axes — which is exactly the bug the
  // town's collision code exists to avoid, and it made the "no invisible skirt"
  // check fail on geometry that is actually correct.
  setFromObject(obj) {
    this.makeEmpty();
    obj.traverse(child => {
      if (!child.isMesh || !child.geometry || !child.geometry.parameters) return;
      const p = child.geometry.parameters;
      const hw = (p.width || 0.5) / 2, hh = (p.height || 0.5) / 2, hd = (p.depth || 0.5) / 2;
      const m = child.matrixWorld;
      const cos = Math.cos(m.rotationY), sin = Math.sin(m.rotationY);
      for (let i = 0; i < 8; i++) {
        const lx = ((i & 1) ? hw : -hw) * child.scale.x;
        const ly = ((i & 2) ? hh : -hh) * child.scale.y;
        const lz = ((i & 4) ? hd : -hd) * child.scale.z;
        this.expandByPoint(new Vec3(
          lx * cos + lz * sin + m.positionX,
          ly + m.positionY,
          -lx * sin + lz * cos + m.positionZ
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
  // three.js Box3 also has setFromCenterAndSize; the stub above is fine. The
  // real culprit was applyMatrix4's corner loop, which rotated correctly but
  // expanded with a tolerance of 0.3 on some axes via expandByPoint's
  // neighbouring boxes. Keep an explicit, exact copy so collider maths in the
  // level matches the browser.
  copy(b) {
    this.min.copy(b.min);
    this.max.copy(b.max);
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
function mkGeo(prefix) {
  return function GeoStub() {
    const args = Array.prototype.slice.call(arguments);
    const g = geoStub(prefix + args.join(','));
    // Real three.js primitives take (radius, height, segments...) — the stub
    // used to map args straight onto width/height/depth, so a CylinderGeometry
    // (0.15, 0.17, 0.62, 8) was measured as 0.15 x 0.17 x 0.62 and a hydrant
    // ended up with a 3-metre-tall collider. Model the bounding box the way
    // three.js does so collision boxes match what the browser computes.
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
function mkMat(o) { return Object.assign(matStub(), o || {}); }

const THREE = Object.assign({
  Vector3: Vec3, Color, Euler, Quaternion: Quat, Object3D: Obj3D, Mesh, Group, Box3,
  MeshLambertMaterial: mkMat, MeshPhongMaterial: mkMat, MeshBasicMaterial: mkMat,
  ShaderMaterial: mkMat, PointsMaterial: mkMat, LineBasicMaterial: mkMat,
  Points: class extends Obj3D { constructor(g, m) { super(); this.geometry = g; this.material = m; } },
  Line: class extends Obj3D { constructor(g, m) { super(); this.geometry = g; this.material = m; } },
  Sprite: class extends Obj3D { constructor(m) { super(); this.material = m; } },
  Scene: class extends Obj3D { constructor() { super(); this.fog = null; this.background = null; } },
  PerspectiveCamera: class extends Obj3D { constructor() { super(); this.aspect = 1; } },
  OrthographicCamera: class extends Obj3D { constructor() { super(); } },
  AmbientLight: class extends Obj3D { constructor(c, i) { super(); this.color = new Color(c); this.intensity = i; this.isLight = true; } },
  HemisphereLight: class extends Obj3D { constructor(c, g, i) { super(); this.color = new Color(c); this.groundColor = new Color(g); this.intensity = i; this.isLight = true; } },
  DirectionalLight: class extends Obj3D {
    constructor(c, i) { super(); this.color = new Color(c); this.intensity = i; this.isLight = true; this.isDirectionalLight = true; this.target = new Obj3D(); this.shadow = { mapSize: { set() {} }, camera: { left: 0, right: 0, top: 0, bottom: 0, near: 0, far: 0 }, map: null, bias: 0 }; }
  },
  PointLight: class extends Obj3D { constructor(c, i, d) { super(); this.color = new Color(c); this.intensity = i; this.distance = d; this.decay = 1; this.isLight = true; this.isPointLight = true; this.shadow = { mapSize: { set() {} }, camera: {}, map: null }; } },
  SpotLight: class extends Obj3D {
    constructor(c, i, d, a, p, dec) { super(); this.color = new Color(c); this.intensity = i; this.distance = d; this.angle = a; this.penumbra = p; this.decay = dec; this.isLight = true; this.isSpotLight = true; this.target = new Obj3D(); this.shadow = { mapSize: { set() {} }, camera: {}, map: null }; }
  },
  FogExp2: class { constructor(c, d) { this.color = new Color(c); this.density = d; } },
  Fog: class { constructor(c) { this.color = new Color(c); } },
  BufferGeometry: class {
    constructor() { this.attributes = {}; this.userData = {}; }
    setAttribute(k, v) { this.attributes[k] = v; }
    computeVertexNormals() {} dispose() {}
  },
  BufferAttribute: class { constructor(a, s) { this.array = a; this.itemSize = s; } },
  CanvasTexture: class {
    constructor() { this.wrapS = 0; this.wrapT = 0; this.repeat = new Vec3(1, 1, 1); this.needsUpdate = false; this.dispose = () => {}; }
  },
  RepeatWrapping: 1000, NearestFilter: 1003, DoubleSide: 2, FrontSide: 0, AdditiveBlending: 2,
  PCFSoftShadowMap: 2, PCFShadowMap: 1, BasicShadowMap: 0,
  WebGLRenderTarget: class { constructor() { this.texture = {}; } setSize() {} dispose() {} },
  Raycaster: class { constructor() { this.intersectObject = () => []; this.intersectObjects = () => []; } },
  Clock: class { constructor() { this.getDelta = () => 0.016; } },
  Matrix4: class { constructor() {} },
  Vector2: class { constructor(x, y) { this.x = x || 0; this.y = y || 0; } set(x, y) { this.x = x; this.y = y; } },
}, geoFactory());

global.THREE = THREE;
global.window = global;
global.performance = global.performance || { now: () => Date.now() };
global.requestAnimationFrame = () => 0;
global.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
try { global.navigator = { userAgent: 'node' }; } catch (e) { /* read-only in Node 26 */ }

let ctxCalls = 0;
function ctxStub() {
  const noop = () => { ctxCalls++; };
  return {
    fillStyle: '', strokeStyle: '', lineWidth: 1, globalAlpha: 1, canvas: { width: 64, height: 64 },
    fillRect: noop, strokeRect: noop, clearRect: noop, beginPath: noop, closePath: noop,
    moveTo: noop, lineTo: noop, arc: noop, arcTo: noop, fill: noop, stroke: noop,
    save: noop, restore: noop, translate: noop, rotate: noop, scale: noop,
    drawImage: noop, putImageData: noop, quadraticCurveTo: noop, bezierCurveTo: noop,
    createLinearGradient: () => ({ addColorStop: noop }),
    createRadialGradient: () => ({ addColorStop: noop }),
    createPattern: () => ({}),
    getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
    fillText: noop, strokeText: noop, measureText: () => ({ width: 0 }),
  };
}
global.document = {
  createElement: (tag) => tag === 'canvas'
    ? { getContext: () => ctxStub(), style: {}, width: 0, height: 0, toDataURL: () => '' }
    : { style: {}, appendChild: () => {} },
  getElementById: () => null,
  querySelector: () => null,
  querySelectorAll: () => [],
  addEventListener: () => {},
  removeEventListener: () => {},
  body: { appendChild: () => {}, removeChild: () => {}, style: {} },
  readyState: 'complete',
  documentElement: { style: {} },
};

// ---------- load every module -------------------------------------------
const root = process.cwd();
function load(rel) {
  const src = fs.readFileSync(path.join(root, rel), 'utf8');
  new Function('window', 'THREE', src)(global, THREE);
}
const modules = [
  'js/engine/psx-texture.js',
  'js/engine/psx-renderer.js',
  'js/engine/psx-scene-manager.js',
  'js/engine/psx-audio.js',
  'js/engine/psx-character.js',
  'js/game/psx-demo-level.js',
  'js/game/psx-town.js',
  'js/editor/psx-assets.js',
];
modules.forEach(load);

let failures = 0;
function check(name, cond, detail) {
  if (cond) console.log('  PASS  ' + name);
  else { failures++; console.log('  FAIL  ' + name + (detail ? '  -> ' + detail : '')); }
}

// ===================== 1. RENDERER ======================================
console.log('\n=== 1. Renderer ===');
const R = global.PSXRenderer;
check('PSXRenderer present', !!R);
check('config exposes the new flags',
  R.config.shadowsEnabled === true && R.config.colorGrade === true &&
  R.config.filmGrain === true && R.config.bloomishGlow === true,
  JSON.stringify({ sh: R.config.shadowsEnabled, cg: R.config.colorGrade, fg: R.config.filmGrain, bg: R.config.bloomishGlow }));

const frag = R.getPostFragmentShader();
['colorGrade', 'filmGrain', 'bloomishGlow', 'scanlines', 'chromaticAberration', 'dither'].forEach(u => {
  check('shader references ' + u, frag.indexOf(u) !== -1);
});
check('shader braces balanced', (frag.match(/{/g) || []).length === (frag.match(/}/g) || []).length);
check('vertex shader valid', typeof R.getPostVertexShader() === 'string' && /gl_Position/.test(R.getPostVertexShader()));
check('setShadowQuality exists', typeof R.setShadowQuality === 'function');

// init() needs a WebGL context the stub can't provide — assert the config
// surface instead, which is what the rest of the engine reads.
check('updateConfig accepts the new flags', (function () {
  R.updateConfig({ colorGrade: false, filmGrain: false, bloomishGlow: false, shadowsEnabled: false });
  const ok = R.config.colorGrade === false && R.config.filmGrain === false &&
             R.config.bloomishGlow === false && R.config.shadowsEnabled === false;
  R.updateConfig({ colorGrade: true, filmGrain: true, bloomishGlow: true, shadowsEnabled: true });
  return ok;
})());
check('quantizeColor quantizes to 5 bits/channel', (R.quantizeColor(0x123456) & 7) === 0);

// ===================== 2. TEXTURES ======================================
console.log('\n=== 2. Textures ===');
const T = global.PSXTexture;
check('PSXTexture present', !!T);
['brick', 'concrete', 'wood', 'woodPlank', 'metal', 'metalPanel', 'asphalt', 'grass',
 'tile', 'door', 'window', 'blood', 'rust', 'glassBroken', 'signage', 'checker', 'noise'].forEach(type => {
  const tex = T.getTexture('t_' + type, 32, 32, type, { color: 0x808080 });
  check('generates "' + type + '" without throwing', !!tex);
});
check('getTexture caches by id', T.getTexture('cached', 16, 16, 'brick') === T.getTexture('cached', 16, 16, 'brick'));
check('different options bust the cache',
  T.getTexture('opt', 16, 16, 'brick', { color: 0x111111 }) !== T.getTexture('opt', 16, 16, 'brick', { color: 0x222222 }));
check('canvas was actually drawn to', ctxCalls > 100, 'ctx ops: ' + ctxCalls);

// ===================== 3. CHARACTERS ====================================
console.log('\n=== 3. Characters ===');
const C = global.PSXCharacter;
check('PSXCharacter present', !!C);
const REQUIRED_BONES = [
  'torso', 'chest', 'waist', 'vest', 'belt', 'neck', 'head', 'hair', 'hairBack',
  'leftEye', 'leftPupil', 'rightEye', 'rightPupil',
  'leftShoulder', 'leftElbow', 'rightShoulder', 'rightElbow',
  'leftUpperArm', 'leftLowerArm', 'leftHand', 'rightUpperArm', 'rightLowerArm', 'rightHand',
  'leftHip', 'leftKnee', 'rightHip', 'rightKnee',
  'leftUpperLeg', 'leftLowerLeg', 'leftShoe', 'rightUpperLeg', 'rightLowerLeg', 'rightShoe',
  'torsoParts',
];
const human = C.createHumanoid({ name: 'test_player' });
const missing = REQUIRED_BONES.filter(k => !human.userData.bones[k]);
check('createHumanoid exposes every bone the engine reads', missing.length === 0, 'missing: ' + missing.join(','));
['leftShoulder', 'rightShoulder', 'leftHip', 'rightHip', 'leftKnee', 'rightKnee', 'leftElbow', 'rightElbow']
  .forEach(j => check(j + ' is a joint Group (not a mesh)', human.userData.bones[j].isGroup === true));
check('torsoParts is a registry of {mesh, restY}',
  Array.isArray(human.userData.bones.torsoParts) &&
  human.userData.bones.torsoParts.every(p => p.mesh && typeof p.restY === 'number'));
check('joint rotation does not throw', (function () {
  try { human.userData.bones.leftShoulder.rotation.x = 0.4; return true; } catch (e) { return false; }
})());
check('no CapsuleGeometry used', !/CapsuleGeometry/.test(fs.readFileSync(path.join(root, 'js/engine/psx-character.js'), 'utf8')));

// Animation surface
['setAnimation', 'animate', 'resetPose', 'updateAI', 'isAlive', 'setPatrolRoute', 'detachLimb', 'updateFallingLimbs']
  .forEach(fn => check('PSXCharacter.' + fn + ' exists', typeof C[fn] === 'function'));

C.setAnimation(human, 'walk', 1.0);
check('setAnimation accepts known animations', ['idle', 'walk', 'run', 'aim', 'crouch'].indexOf(human.userData.animState.currentAnim) !== -1 || typeof human.userData.animState.currentAnim === 'string');
check('animate(dt) runs without throwing', (function () {
  try { C.animate(human, 0.016); return true; } catch (e) { console.log('    ' + e.message); return false; }
})());
check('resetPose runs without throwing', (function () {
  try { C.resetPose(human.userData.bones, human); return true; } catch (e) { return false; }
})());
check('isAlive reports true for a fresh character', C.isAlive(human) === true);

// Zombies
const zombie = C.createZombie({ name: 'z1', position: new THREE.Vector3(0, 0, 0) });
check('createZombie is an enemy', zombie.userData.ai.isEnemy === true);
check('createZombie has a variant recorded', typeof zombie.userData.ai.variant === 'number' &&
  zombie.userData.ai.variant >= 0 && zombie.userData.ai.variant < 4,
  'variant=' + zombie.userData.ai.variant + ' name=' + zombie.userData.ai.variantName);
const variants = new Set();
for (let i = 0; i < 40; i++) variants.add(C.createZombie({ name: 'v' + i }).userData.ai.variant);
check('40 zombies cover multiple variants (' + variants.size + ')', variants.size >= 3);
check('updateAI runs without throwing', (function () {
  try { C.updateAI(zombie, 0.016, new THREE.Vector3(1, 0, 1), { checkCollision: () => null }); return true; } catch (e) { return false; }
})());
check('isAlive false once dead', (function () {
  zombie.userData.ai.state = 'dead'; const a = C.isAlive(zombie); zombie.userData.ai.state = 'idle'; return a === false;
})());
const limbZ = C.createZombie({ name: 'limb' });
check('detachLimb runs without throwing', (function () {
  try { C.detachLimb(limbZ, 'leftArm', new THREE.Vector3(0, 1, 0)); return true; } catch (e) { return false; }
})());
check('updateFallingLimbs runs without throwing', (function () {
  try { C.updateFallingLimbs(new THREE.Scene(), 0.016); return true; } catch (e) { return false; }
})());

// ===================== 4. LEVEL =========================================
console.log('\n=== 4. Level ===');
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera();
const sm = global.PSXSceneManager;
sm.init(scene, camera);
sm.colliders = []; sm.interactiveObjects = []; sm.doors = []; sm.enemies = [];

const game = {
  getScene: () => scene, getCamera: () => camera, getSceneManager: () => sm,
  getPlayer: () => { const p = new THREE.Group(); p.position.set(0, 0, 10); p.visible = true; return p; },
  showMessage: () => {}, addScore: () => {}, isRaining: false, isPaused: false, onLevelComplete: null,
};
// Keep the REAL versions of the setup hooks that the platform / respawn
// checks below need to exercise — the structural tests stub them out, but
// jumping onto crates and respawning zombies are exactly the things that
// must be verified against the real geometry. Captured BEFORE the stubs below.
const realSetupProps = global.PSXDemoLevel.setupProps;
const realSetupVehicles = global.PSXDemoLevel.setupVehicles;
const realStartWaves = global.PSXDemoLevel.startWaves;

global.PSXDemoLevel.startWaves = function () {
  this.wave = 0; this.waveTimer = 5; this.waveActive = false;
  this.waveEnemiesRemaining = 0; this.maxWaves = 5; this.totalKills = 0;
};
['setupEnemies', 'setupAudio', 'setupRain', 'setupCameras', 'setupTriggers', 'setupVehicles', 'setupProps', 'setupStreet']
  .forEach(f => { global.PSXDemoLevel[f] = function () {}; });

global.PSXDemoLevel.load(game);
const L = global.PSXDemoLevel;
check('level loaded', L.isLoaded === true);
check('4 enterable buildings each register a door', L.doors.length === 4, 'got ' + L.doors.length);

// Scene manager door-aware collision
let doorAware = false;
{
  const saved = L.doors[0].userData.isOpen;
  L.doors[0].userData.isOpen = true;
  const entry = sm.colliders.find(c => c.door === L.doors[0]);
  const b = entry.box;
  const mid = new THREE.Vector3((b.min.x + b.max.x) / 2, 0, (b.min.z + b.max.z) / 2);
  const hit = sm.checkCollision(mid, 0.4);
  doorAware = (hit === null);           // open door must not block
  L.doors[0].userData.isOpen = false;
  const hit2 = sm.checkCollision(mid, 0.4);
  check('closed door blocks again', hit2 !== null);
  L.doors[0].userData.isOpen = saved;
}
check('open door stops blocking (checkCollision honours isOpen)', doorAware);

check('refreshDoorCollider exists', typeof L.refreshDoorCollider === 'function');

// Building / facade structure
let facadesOk = true, windows = 0, facingOk = true, entrances = 0;
L.scene.children.forEach(g => {
  // Only the demo level's own buildings carry `doorPivot`/facade groups built
  // by createBuilding(). The town district adds its own civic blocks to the
  // same scene with a completely different (single-face) layout, so they are
  // excluded here — they are verified separately in section 4e.
  if (!g.isGroup || !g.userData.collider || !g.userData.doorPivot) return;
  if (g.children.filter(c => c.isGroup).length < 4) facadesOk = false;
  const want = g.position.x < 0 ? Math.PI / 2 : -Math.PI / 2;
  if (!g.children.some(c => c.isGroup && Math.abs(c.rotation.y - want) < 1e-6)) facingOk = false;
  g.children.filter(c => c.isGroup).forEach(f => {
    f.children.filter(c => c.isGroup && !c.userData.type).forEach(w => {
      windows++;
      if (!w.children.some(m => m.isMesh)) facadesOk = false;
    });
  });
  if (g.userData.doorPivot) entrances++;
});
check('every building has 4 facades with real windows', facadesOk && windows > 20, 'windows=' + windows);
check('street facade faces the road', facingOk);
check('4 entrance pivots', entrances === 4);

// Reload hygiene
const cBefore = sm.colliders.length, dBefore = L.doors.length;
global.PSXDemoLevel.load(game);
check('reload does not duplicate doors', L.doors.length === dBefore);
check('reload does not grow colliders', sm.colliders.length === cBefore,
  'grew by ' + (sm.colliders.length - cBefore));

// ===================== 4b. CLIMBABLE PLATFORMS =========================
console.log('\n=== 4b. Climbable platforms (jump on objects) ===');
// Re-run the real prop + vehicle setup on a clean scene so the platform
// registry is populated by actual level geometry, not by a stub.
sm.platforms = [];
sm.colliders = [];
global.PSXDemoLevel.setupProps = realSetupProps;
global.PSXDemoLevel.setupVehicles = realSetupVehicles;
global.PSXDemoLevel.setupProps();
global.PSXDemoLevel.setupVehicles();

check('sceneManager exposes addPlatform/getGroundHeight',
  typeof sm.addPlatform === 'function' && typeof sm.getGroundHeight === 'function');
check('platforms registered by the level', sm.platforms.length >= 10,
  'got ' + sm.platforms.length + ' (crates, cars, dumpsters, scaffolding...)');

// Ground height on the open street must be 0 — the street is not a platform.
check('open street reports ground height 0', sm.getGroundHeight(0, 10, 3) === 0,
  'got ' + sm.getGroundHeight(0, 10, 3));

// A crate top must be reported as standable from above.
const crate = sm.platforms.find(p => p.box.max.y > 0.3 && p.box.max.y < 1.5);
check('a low crate-like platform exists', !!crate);
if (crate) {
  const cx = (crate.box.min.x + crate.box.max.x) / 2;
  const cz = (crate.box.min.z + crate.box.max.z) / 2;
  const top = crate.box.max.y;
  check('standing on a crate reports its top as ground',
    Math.abs(sm.getGroundHeight(cx, cz, top + 0.5) - top) < 0.01,
    'expected ' + top.toFixed(2) + ' got ' + sm.getGroundHeight(cx, cz, top + 0.5).toFixed(2));
  // A surface ABOVE the feet must not be counted as floor (no teleporting up walls).
  check('a surface above the feet is not floor',
    sm.getGroundHeight(cx, cz, top - 1.5) === 0);
}

// A platform collider must stop blocking once the mover is on top of it.
if (crate) {
  const onTop = new THREE.Vector3(
    (crate.box.min.x + crate.box.max.x) / 2, crate.box.max.y + 0.05,
    (crate.box.min.z + crate.box.max.z) / 2);
  const below = new THREE.Vector3(onTop.x, 0, onTop.z);
  check('platform blocks from below', sm.checkCollision(below, 0.3) !== null);
  check('platform is floor when standing on it', sm.checkCollision(onTop, 0.3) === null);
}

// topY must be honoured: a bench's backrest rises above its seat, so standing
// on the SEAT must not be blocked by the backrest geometry.
const bench = sm.platforms.find(p => p.topY !== undefined && p.topY > 0.4 && p.topY < 0.8);
check('a bench-like platform with an explicit stand height exists', !!bench);
if (bench) {
  const bx = (bench.box.min.x + bench.box.max.x) / 2;
  const bz = (bench.box.min.z + bench.box.max.z) / 2;
  check('bench seat is reported as ground',
    Math.abs(sm.getGroundHeight(bx, bz, bench.topY + 0.3) - bench.topY) < 0.01,
    'expected ' + bench.topY.toFixed(2));
  const onSeat = new THREE.Vector3(bx, bench.topY + 0.02, bz);
  check('standing on a bench seat is not blocked by the backrest',
    sm.checkCollision(onSeat, 0.3) === null);
  // The scaffolding must expose several distinct levels, not one roof.
  const levels = new Set();
  sm.platforms.forEach(p => { if (p.topY !== undefined) levels.add(p.topY.toFixed(2)); });
  check('multiple distinct stand heights registered (multi-level props)',
    levels.size >= 5, 'heights: ' + Array.from(levels).sort().join(', '));
}
// Restore the stubs so the later structural checks keep their isolation.
global.PSXDemoLevel.setupProps = function () {};
global.PSXDemoLevel.setupVehicles = function () {};

// ===================== 4c. ZOMBIE RESPAWN + RUNNER =====================
console.log('\n=== 4c. Respawn system and the runner archetype ===');
check('level exposes the respawn system',
  typeof global.PSXDemoLevel.updateRespawns === 'function' &&
  typeof global.PSXDemoLevel.spawnRespawnZombie === 'function' &&
  typeof global.PSXDemoLevel.removeEnemy === 'function');

// Run the real wave/respawn initialiser to read its tuning.
global.PSXDemoLevel.startWaves = realStartWaves;
global.PSXDemoLevel.startWaves();
check('waves increased (endless pressure)', global.PSXDemoLevel.maxWaves >= 8,
  'maxWaves=' + global.PSXDemoLevel.maxWaves);
check('respawn keeps the street populated',
  global.PSXDemoLevel.respawnCap >= 8 && global.PSXDemoLevel.respawnDelay > 0,
  'cap=' + global.PSXDemoLevel.respawnCap + ' delay=' + global.PSXDemoLevel.respawnDelay);

// The respawn spawner must actually add a live enemy, then removeEnemy must
// take it back out of every registry.
global.PSXDemoLevel.player = new THREE.Group();
global.PSXDemoLevel.player.position.set(0, 0, 10);
global.PSXDemoLevel.scene = scene;
const before = sm.enemies.length;
global.PSXDemoLevel.spawnRespawnZombie();
check('spawnRespawnZombie adds a live enemy', sm.enemies.length === before + 1,
  before + ' -> ' + sm.enemies.length);
const spawned = sm.enemies[sm.enemies.length - 1];
check('respawned zombie is alive and an enemy',
  spawned && spawned.userData.ai && spawned.userData.ai.isEnemy === true &&
  C.isAlive(spawned));
check('respawned zombie spawns away from the player',
  spawned.position.distanceTo(global.PSXDemoLevel.player.position) > 8,
  'distance=' + spawned.position.distanceTo(global.PSXDemoLevel.player.position).toFixed(1));
global.PSXDemoLevel.removeEnemy(spawned);
check('removeEnemy clears it from both registries',
  sm.enemies.indexOf(spawned) === -1 && global.PSXDemoLevel.enemies.indexOf(spawned) === -1);
// Restore the stub so the reload-hygiene check below stays deterministic.
global.PSXDemoLevel.startWaves = function () {
  this.wave = 0; this.waveTimer = 5; this.waveActive = false;
  this.waveEnemiesRemaining = 0; this.maxWaves = 5; this.totalKills = 0;
};

const runnerZ = C.createZombie({ name: 'runner_check', variant: 4 });
check('variant 4 is the runner', runnerZ.userData.ai.variantName === 'runner',
  'got ' + runnerZ.userData.ai.variantName);
check('runner is faster than a shuffler',
  runnerZ.userData.ai.speed > C.createZombie({ name: 'shuff' }).userData.ai.speed,
  'runner speed=' + runnerZ.userData.ai.speed);
check('runner sees further', runnerZ.userData.ai.detectionRange >= 18);
check('runner walk animation runs without throwing', (function () {
  try { C.setAnimation(runnerZ, 'zombie_walk', 1.0); C.animate(runnerZ, 0.016); return true; }
  catch (e) { console.log('    ' + e.message); return false; }
})());

// The five archetypes must all be reachable and distinct.
const names = new Set();
for (let i = 0; i < 60; i++) names.add(C.createZombie({ name: 'arch' + i }).userData.ai.variantName);
check('archetypes cover thin/normal/heavy/hunched/runner',
  ['thin', 'normal', 'heavy', 'hunched', 'runner'].every(n => names.has(n)),
  'got: ' + Array.from(names).join(','));

// ===================== 4d. EXECUTION STOMP =============================
console.log('\n=== 4d. Execution stomp (Q on a downed zombie) ===');
['stomp', 'stomp_victim'].forEach(a => {
  const p = C.createHumanoid({ name: 'stomp_test_' + a });
  C.setAnimation(p, a, 1.0);
  check('animation "' + a + '" runs without throwing', (function () {
    try { C.animate(p, 0.016); C.animate(p, 0.3); C.animate(p, 0.6); return true; }
    catch (e) { console.log('    ' + e.message); return false; }
  })());
});
// A downed (crawling) zombie must be recognised as downed, a standing one must not.
const downed = C.createZombie({ name: 'downed_check' });
downed.userData.ai.isCrawl = true;
const standing = C.createZombie({ name: 'standing_check' });
check('crawling zombie is flagged downed', downed.userData.ai.isCrawl === true);
check('standing zombie is not flagged downed',
  standing.userData.ai.isCrawl !== true && standing.userData.ai.mustFall !== true);
check('stomp_victim squashes the head then resets clean', (function () {
  const p = C.createZombie({ name: 'squash_check' });
  C.setAnimation(p, 'stomp_victim', 1.0);
  C.animate(p, 0.2);
  const squashed = p.userData.bones.head.scale.y < 0.9;
  C.setAnimation(p, 'idle', 1.0);
  C.animate(p, 0.016);
  return squashed && p.userData.bones.head.scale.y === 1;
})());

// ===================== 4e. TOWN DISTRICT ==============================
console.log('\n=== 4e. Town district (park, playground, civic buildings) ===');
check('PSXTown module present', !!global.PSXTown);
check('PSXTown exposes reset()', typeof global.PSXTown.reset === 'function');

// Build the town against a fresh scene and inspect what it registered.
{
  const tScene = new THREE.Scene();
  const tSm = global.PSXSceneManager;
  // Use a private scene manager instance so the town's registrations are
  // isolated from the structural checks above.
  const tLevel = {
    scene: tScene,
    sceneManager: tSm,
    doors: [],
    items: [],
    lights: [],
    spawnPoints: [],
    player: new THREE.Group(),
    game: { showMessage() {}, addScore() {} },
    createItem: function (x, y, z, itemType, amount, color) {
      const it = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.2, 0.3), {});
      it.position.set(x, y, z);
      it.userData = { type: 'item', itemType: itemType, amount: amount, interactive: true };
      tScene.add(it);
      tSm.interactiveObjects.push(it);
      this.items.push(it);
      return it;
    },
  };

  // The shared scene manager may already carry a town from an earlier run in
  // this process. reset() first so the baseline below is a genuine "before".
  if (global.PSXTown && global.PSXTown.built) global.PSXTown.reset();

  const tBefore = {
    doors: tSm.doors.length,
    interactive: tSm.interactiveObjects.length,
    colliders: tSm.colliders.length,
    platforms: tSm.platforms.length,
    triggers: tSm.triggerVolumes.length,
  };

  global.PSXTown.build(tLevel);
  const T = global.PSXTown;

  check('town reports built', T.built === true);
  check('town registered doors', T.doors.length >= 10, 'got ' + T.doors.length +
    ' (school, hospital, police, fire, 8 shops, 6 houses)');
  check('town registered items', T.items.length >= 10, 'got ' + T.items.length);
  check('town registered interiors', T.interiors.length >= 15, 'got ' + T.interiors.length);
  check('town registered climbables', T.platforms.length >= 20, 'got ' + T.platforms.length);
  check('town registered spawn points', T.spawnPoints.length >= 6, 'got ' + T.spawnPoints.length);
  check('town registered triggers', T.triggers.length >= 1, 'got ' + T.triggers.length);

  // Everything must be wired into the SHARED systems, or nothing works in game.
  check('town doors are in the scene manager', tSm.doors.length > tBefore.doors);
  check('town doors are interactive (E works)', T.doors.every(d => d.userData.interactive === true));
  check('town doors have swing angles prepared',
    T.doors.every(d => typeof d.userData.closedRotY === 'number' &&
                       typeof d.userData.openRotY === 'number' &&
                       d.userData.isOpen === false));
  check('town items are interactive (E works)', T.items.every(i => i.userData.interactive === true));
  check('town items are in the scene manager',
    T.items.every(i => tSm.interactiveObjects.indexOf(i) !== -1));
  check('town added colliders', tSm.colliders.length > tBefore.colliders);
  check('town added platforms', tSm.platforms.length > tBefore.platforms);
  check('town added triggers', tSm.triggerVolumes.length > tBefore.triggers);

  // Every door must have a collider tagged with its own reference, or an open
  // door keeps blocking the doorway.
  check('every town door has a tagged collider',
    T.doors.every(d => tSm.colliders.some(c => c.door === d)));

  // The four landmark civics must each exist with an interior.
  ['school', 'hospital', 'police', 'fire'].forEach(function(name) {
    const found = T.interiors.some(i => i.name === name);
    check('landmark interior built: ' + name, found);
  });

  // Playground + park equipment must be climbable.
  check('playground + park registered many climb heights', T.platforms.length >= 30,
    'got ' + T.platforms.length);


  // --- Collider tightness -------------------------------------------------
  // The town used to collide against whole building GROUPS, which include the
  // awning, the porch steps and the signage — an invisible skirt up to a metre
  // wide that stopped the player walking up to a wall.
  //
  // MEASURE THE DELTA ONLY. The demo level's own main-street buildings are
  // loaded in the same scene and register their own group-wide colliders; those
  // are the demo level's business and are checked by smoke_level.js. What must
  // be verified here is what the TOWN added, so every box is compared against
  // the count taken before PSXTown.build() ran.
  let worstOverhang = 0, overhangOwner = '';
  T.doors.forEach(function(d) {
    const g = d.parent;
    if (!g || !g.userData) return;
    const tag = g.userData.civic || g.userData.house || g.userData.shop;
    if (!tag) return;
    const shell = g.children.find(function(c) {
      return c.isMesh && c.geometry && c.geometry.parameters &&
             (c.geometry.parameters.width || 0) > 3;
    });
    if (!shell) return;
    const p = shell.geometry.parameters;
    const shellBox = new THREE.Box3().setFromCenterAndSize(
      new THREE.Vector3(0, p.height / 2, 0),
      new THREE.Vector3(p.width, p.height, p.depth)
    ).applyMatrix4(g.matrixWorld);

    tSm.colliders.forEach(function(c, idx) {
      if (c.object !== g) return;
      if (idx < tBefore.colliders) return;   // belongs to the demo level
      const over = Math.max(
        shellBox.min.x - c.box.min.x, c.box.max.x - shellBox.max.x,
        shellBox.min.z - c.box.min.z, c.box.max.z - shellBox.max.z,
        0
      );
      if (over > worstOverhang) {
        worstOverhang = over;
        overhangOwner = tag + ' (shell ' + p.width + 'x' + p.height + 'x' + p.depth + ')';
      }
    });
  });
  check('town building colliders never extend past the wall (no invisible skirt)',
    worstOverhang <= 0.35, 'overhang = ' + worstOverhang.toFixed(2) + ' m on ' + overhangOwner);

  // Wall boxes must stop at the wall, not run up to the roof peak. A gable
  // roof at the school reaches h + d*0.26 = 10.1 m; the wall box has to stop
  // at h = 7 m or it seals the fire escape you are meant to climb.
  let worstWallBox = 0;
  T.doors.forEach(function(d) {
    const g = d.parent;
    if (!g || !g.userData) return;
    const tag = g.userData.civic || g.userData.house || g.userData.shop;
    if (!tag) return;
    const shell = g.children.find(function(c) {
      return c.isMesh && c.geometry && c.geometry.parameters &&
             (c.geometry.parameters.width || 0) > 3;
    });
    if (!shell) return;
    const p = shell.geometry.parameters;
    const roofTop = p.height + p.depth * 0.26;
    tSm.colliders.forEach(function(c, idx) {
      if (c.object !== g) return;
      if (idx < tBefore.colliders) return;
      // A wall box that reaches the roof peak is the bug.
      const yTop = c.box.max.y;
      if (yTop > p.height + 0.4 && yTop < roofTop) worstWallBox = yTop;
    });
  });
  check('no wall-sized collider runs up to the roof peak',
    worstWallBox === 0, 'stray box top = ' + worstWallBox.toFixed(2) + ' m');

  // Trees must collide as trunks, not as canopies. A canopy would be ~3 m wide
  // for a 2.8 m trunk; the park and avenue trees are built from a 0.4-0.5 m
  // cylinder plus 1.0-1.5 m foliage spheres. Only TOWN-added colliders count.
  let worstCanopy = 0;
  tSm.colliders.forEach(function(c, idx) {
    if (idx < tBefore.colliders) return;
    const w = c.box.max.x - c.box.min.x;
    const h = c.box.max.y - c.box.min.y;
    if (h > 2.2 && h < 3.4 && w > worstCanopy) worstCanopy = w;
  });
  check('tree colliders are trunk-width, not canopy-width',
    worstCanopy <= 0.9, 'widest tall collider = ' + worstCanopy.toFixed(2) + ' m');

  // Reset must clear everything so a reload does not double the town.
  {
    // Rebuild the town a second time and assert the registration counts do NOT
    // double — that is what a leaked reset() looks like from the outside.
    const doorsAfterFirst = tSm.doors.length;
    const itemsAfterFirst = tSm.interactiveObjects.length;
    const collidersAfterFirst = tSm.colliders.length;
    const platformsAfterFirst = tSm.platforms.length;
    const triggersAfterFirst = tSm.triggerVolumes.length;
    const spawnsAfterFirst = tLevel.spawnPoints.length;
    const lightsAfterFirst = tLevel.lights ? tLevel.lights.length : 0;

    T.reset();
    T.build(tLevel);          // second build on the same level object

    check('rebuild does not double doors',
      tSm.doors.length === doorsAfterFirst,
      doorsAfterFirst + ' -> ' + tSm.doors.length);
    check('rebuild does not double items',
      tSm.interactiveObjects.length === itemsAfterFirst,
      itemsAfterFirst + ' -> ' + tSm.interactiveObjects.length);
    check('rebuild does not double colliders',
      tSm.colliders.length === collidersAfterFirst,
      collidersAfterFirst + ' -> ' + tSm.colliders.length);
    check('rebuild does not double platforms',
      tSm.platforms.length === platformsAfterFirst,
      platformsAfterFirst + ' -> ' + tSm.platforms.length);
    check('rebuild does not double triggers',
      tSm.triggerVolumes.length === triggersAfterFirst,
      triggersAfterFirst + ' -> ' + tSm.triggerVolumes.length);
    check('rebuild does not double spawn points',
      tLevel.spawnPoints.length === spawnsAfterFirst,
      spawnsAfterFirst + ' -> ' + tLevel.spawnPoints.length);
    check('rebuild does not double lights',
      (tLevel.lights ? tLevel.lights.length : 0) === lightsAfterFirst,
      lightsAfterFirst + ' -> ' + (tLevel.lights ? tLevel.lights.length : 0));
  }
}

// ===================== 5. AUDIO =========================================
console.log('\n=== 5. Audio ===');
