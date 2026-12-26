# PSX Retro 3D Engine - Comprehensive Code Review

## Summary
- **Total JS LOC**: ~9,712 lines across 10 files
- **Architecture**: IIFE pattern with global objects, Three.js r128
- **Critical Bugs**: 3 | **Major Issues**: 12 | **Minor Issues**: 15 | **Missing Features**: 10+

---

## 1. RENDERER ISSUES (psx-renderer.js)

### CRITICAL: Frame rate limiter returns without rendering (Line 412-414)
```js
if (elapsed < this.frameInterval) {
  return;  // BUG: Returns without rendering - first frames are black
}
```
**Issue**: When the frame rate limiter skips a frame, it returns early without rendering anything. On the first frame, `lastFrameTime` is 0, so `elapsed` is huge and the first render happens, but subsequent frames that are skipped cause the display to freeze on the last rendered frame. More critically, if the tab is backgrounded and returns, `elapsed` is huge, `lastFrameTime` is set to `now - (elapsed % frameInterval)`, but the render still happens. The real issue is that when `elapsed < frameInterval`, the function returns without rendering, so the canvas doesn't update - this is actually correct behavior for frame limiting, BUT the `lastFrameTime` is NOT updated on skipped frames, so the next frame's `elapsed` will be even larger, causing a burst of rendered frames to "catch up."

**Fix**: Update `lastFrameTime` even when skipping:
```js
if (elapsed < this.frameInterval) {
  this.lastFrameTime = now; // Still update to prevent catch-up burst
  return;
}
```

### MAJOR: applyPSXEffects permanently modifies geometry (Lines 302-337)
```js
applyPSXEffects: function(geometry) {
  // Stores original but never restores
  this.originalPositions = new Float32Array(positions.array);
  // Vertex snapping modifies positions in-place
  positions.setX(i, Math.round(x * snapRes / 10) / (snapRes / 10));
  // Polygon jitter ADDS random offset every call
  positions.setX(i, positions.getX(i) + (Math.random() - 0.5) * jitterAmount);
}
```
**Issue**: `applyPSXEffects` is called from `createPSXMesh` (line 372) every time a mesh is created. Since geometries are often shared (e.g., `BoxGeometry` instances), this modifies the geometry data permanently. The jitter accumulates if the same geometry is reused. The `originalPositions` is stored but never used for restoration.

**Fix**: 
1. Clone geometry before applying effects, OR
2. Store original positions and restore before re-applying, OR
3. Apply effects only once at creation time and cache the result

### MAJOR: Stats read after setRenderTarget(null) (Lines 429-435)
```js
this.renderer.setRenderTarget(null);
this.renderer.render(this.postScene, this.postCamera);
// Stats are read AFTER the post-processing render
this.stats.drawCalls = this.renderer.info.render.calls;
```
**Issue**: `renderer.info.render` is reset at the start of each `render()` call. Reading it after the second render gives stats for the post-processing pass (1 quad, 2 triangles), not the actual scene render.

**Fix**: Read stats between the two renders:
```js
this.renderer.setRenderTarget(this.renderTarget);
this.renderer.render(this.scene, this.camera);
// Read stats HERE for scene render
this.stats.drawCalls = this.renderer.info.render.calls;
this.stats.triangles = this.renderer.info.render.triangles;
this.renderer.setRenderTarget(null);
this.renderer.render(this.postScene, this.postCamera);
```

### MINOR: No LOD system implemented
**Issue**: All buildings render full detail at all distances. The `lodBias` config exists but is never used.

### MINOR: No instancing for repeated geometry
**Issue**: Rain particles use `Points` (good), but buildings, windows, and street props all create individual meshes. No `InstancedMesh` or geometry merging is used.

### MINOR: Shadow maps disabled (Line 99)
```js
this.renderer.shadowMap.enabled = false;
```
**Issue**: All `castShadow`/`receiveShadow` flags on objects are useless. The demo level sets `castShadow = true` on buildings but shadows are never rendered.

---

## 2. SCENE MANAGEMENT (psx-scene-manager.js)

### MAJOR: checkCollision calls setFromObject every frame for every collider (Line 341)
```js
checkCollision: function(position, radius) {
  for (let i = 0; i < this.colliders.length; i++) {
    const col = this.colliders[i];
    col.box.setFromObject(col.object);  // EXPENSIVE: recomputes AABB every frame
    if (playerBox.intersectsBox(col.box)) {
```
**Issue**: `setFromObject()` traverses the entire object hierarchy and computes the bounding box from scratch. With ~15+ colliders (6 buildings + 3 cars + props), this runs every frame for the player AND every zombie. This is the single biggest performance bottleneck.

**Fix**: Cache the AABB and only recompute when the object moves:
```js
// In setupColliders, store the initial box
this.colliders.push({
  object: obj,
  box: new THREE.Box3().setFromObject(obj),
  isDirty: false  // Set to true when object moves
});

// In checkCollision, only recompute dirty boxes
if (col.isDirty) {
  col.box.setFromObject(col.object);
  col.isDirty = false;
}
```

### MAJOR: updateCameraTransition uses fixed 1/60 instead of deltaTime (Line 313)
```js
updateCameraTransition: function() {
  t.time += 1 / 60;  // BUG: Should use actual deltaTime
```
**Issue**: Camera transitions will run faster/slower than intended on non-60fps displays. The function is called from `update()` which receives `deltaTime` but doesn't pass it through.

**Fix**: Pass deltaTime through:
```js
updateCameraTransition: function(deltaTime) {
  t.time += deltaTime;
```

### MAJOR: No spatial partitioning for collision detection
**Issue**: Every collision check iterates ALL colliders. With many objects this becomes O(n) per check.

**Fix**: Use a simple grid or quadtree for broad-phase collision detection.

### MINOR: clearScene disposes shared materials (Lines 125-138)
```js
clearScene: function() {
  while (this.scene.children.length > 0) {
    const obj = this.scene.children[0];
    this.scene.remove(obj);
    if (obj.geometry) obj.geometry.dispose();
    if (obj.material) {
      if (Array.isArray(obj.material)) {
        obj.material.forEach(m => m.dispose());
      } else {
        obj.material.dispose();
      }
    }
  }
```
**Issue**: This disposes ALL geometries and materials, including potentially shared ones. If any material is reused across objects (e.g., from a material cache), it will be disposed while still in use elsewhere.

### MINOR: Fog zone update only applies the last matching zone (Lines 429-439)
```js
updateFog: function(position) {
  this.fogZones.forEach((zone) => {
    if (this.pointInBounds(position, zone.bounds)) {
      this.scene.fog.color.set(zone.color);
      // ...overwrites previous zone's fog
    }
  });
}
```
**Issue**: If fog zones overlap, the last one in the array wins. No priority system.

---

## 3. CHARACTER SYSTEM (psx-character.js)

### MAJOR: createHumanoid creates ~50+ separate BoxGeometry meshes (Lines 14-482)
**Issue**: Each character is a group of 50+ individual `Mesh` objects, each with its own `BoxGeometry`. This means:
- 50+ draw calls per character
- No geometry merging
- High CPU overhead for scene graph traversal
- With 10+ zombies, that's 500+ draw calls just for characters

**Fix**: Use `BufferGeometryUtils.mergeGeometries()` to merge all box geometries into a single mesh per material group, or use `InstancedMesh` for repeated body parts.

### MAJOR: updateFallingLimbs iterates ALL scene children every frame (Lines 1716-1744)
```js
updateFallingLimbs: function(scene) {
  scene.children.forEach((child) => {
    if (child.userData && child.userData.physics && !child.userData.physics.grounded) {
```
**Issue**: This iterates every child of the scene (100+ objects) to find falling limbs. Should maintain a separate array of active falling limbs.

**Fix**: Keep a `fallingLimbs` array and only iterate that.

### MAJOR: AI zigzag uses Date.now() instead of accumulated time (Line 1393)
```js
const zigzag = Math.sin(Date.now() * 0.003 + charPos.x) * 0.3;
```
**Issue**: Using `Date.now()` means the zigzag pattern is tied to wall-clock time, not game time. If the game is paused, zombies still zigzag. If the frame rate drops, the zigzag speed changes.

**Fix**: Use accumulated AI time:
```js
ai.zigzagTime = (ai.zigzagTime || 0) + deltaTime;
const zigzag = Math.sin(ai.zigzagTime * 3 + charPos.x) * 0.3;
```

### MINOR: No animation blending system
**Issue**: Animations switch instantly with no cross-fading. The `blendFactor` in `animState` is never used.

### MINOR: No crouch, jump, or dodge animations
**Issue**: The animation system has idle, walk, run, attack, hurt, death, zombie variants, reload, melee, use, pickup, aim, and shoot - but no crouch, jump, dodge, or evasion moves.

### MINOR: Death animation rotates the root group (Lines 1006-1052)
```js
character.rotation.x = -fall * (Math.PI / 2) * 0.92;
```
**Issue**: The death animation permanently modifies the character's root rotation. If the character is reused (e.g., respawned), the rotation persists. Also, the death animation doesn't account for the character's current rotation.

---

## 4. GAME LOGIC (psx-game.js)

### MAJOR: No physics system - simple AABB collision only
**Issue**: The game uses `checkCollision()` which is a simple AABB test. There's no:
- Gravity
- Ragdoll physics
- Object interaction physics
- Momentum or inertia

### MAJOR: Shooting raycast uses camera direction, not crosshair (Lines 1673-1679)
```js
const aimDir = new THREE.Vector3();
this.camera.getWorldDirection(aimDir);
const origin = this.player.position.clone();
origin.y += 1.4;
```
**Issue**: The shot originates from the player's position but uses the camera's direction. In third person, the camera is behind the player, so the shot direction may not match where the crosshair points. The ray can hit objects behind the player.

**Fix**: Raycast from the camera through the crosshair, or use a ray from the player to a point far along the camera direction.

### MAJOR: No weapon spread, recoil accumulation, or reload mechanics
**Issue**: The weapon system is very basic:
- No bullet spread/recoil pattern
- No reload animation or mechanic (R key just adds ammo)
- No weapon switching
- No melee attack (only shooting)
- No weapon degradation

### MAJOR: Player movement has no acceleration/deceleration (Lines 1253-1262)
```js
const newPos = this.player.position.clone().add(moveDir.multiplyScalar(speed * deltaTime));
```
**Issue**: Movement is instant - the player immediately moves at full speed with no acceleration or deceleration. This feels unnatural.

### MINOR: No footstep sound variation
**Issue**: All footsteps use the same sound at the same volume regardless of surface type.

### MINOR: Camera collision raycast is expensive (Lines 1430-1450)
```js
const raycaster = new THREE.Raycaster(cameraTarget, cameraRay, 0.18, desiredDistance);
const hits = raycaster.intersectObjects(blockers, true);
```
**Issue**: This raycasts against all colliders every frame. The `blockers` array is rebuilt every frame.

### MINOR: No head bob when walking
**Issue**: The first-person viewmodel has bob, but the third-person camera doesn't bob, making walking feel static.

### MINOR: updateWeaponVisibility is called every frame (Line 1153)
```js
this.updateWeaponVisibility();
```
**Issue**: This function iterates all bones and toggles visibility every frame. It should only be called when the camera mode changes.

---

## 5. DEMO LEVEL (psx-demo-level.js)

### MAJOR: Rain updates 500 particles on CPU every frame (Lines 755-766)
```js
for (let i = 0; i < positions.length; i += 3) {
  positions[i + 1] -= deltaTime * 15;
  if (positions[i + 1] < 0) {
    positions[i + 1] = 20;
    positions[i] = (Math.random() - 0.5) * 40;
    positions[i + 2] = (Math.random() - 0.5) * 40;
  }
}
```
**Issue**: 500 particles × 3 components = 1,500 floating-point operations per frame, plus random number generation. This should be done in a vertex shader.

**Fix**: Use a custom shader material for rain that animates positions in the vertex shader.

### MAJOR: Lightning creates new Color objects every flash (Lines 789-793)
```js
if (this.lightningFlash > 0) {
  this.scene.background = new THREE.Color(0x2a2a4a);  // New object every frame
} else {
  this.scene.background = new THREE.Color(0x0a0a12);  // New object every frame
}
```
**Issue**: Creates new `Color` objects every frame during lightning. Should reuse cached colors.

### MAJOR: No building variety - all buildings are boxes (Lines 176-189)
```js
const buildingPositions = [
  { x: -12, z: -20, w: 8, h: 12, d: 10, color: 0x3a3a3a },
  // ... all are simple boxes
];
```
**Issue**: All 6 buildings are identical box shapes with different sizes. No:
- Unique architectural features
- Rooftop details (AC units, antennas, water towers)
- Building awnings or signage
- Varied window patterns
- Interior spaces

### MAJOR: No dynamic weather - rain is always on, fog is static
**Issue**: The `isRaining` flag exists but is never toggled. Rain is always falling. Fog density never changes.

### MINOR: Item glow creates 500+ extra meshes (Lines 557-566)
```js
const glowGeo = new THREE.BoxGeometry(0.4, 0.3, 0.4);
const glowMat = new THREE.MeshBasicMaterial({...});
const glow = new THREE.Mesh(glowGeo, glowMat);
```
**Issue**: Each item creates an extra glow mesh. With many items, this doubles the draw calls for items.

### MINOR: Wave system spawns all zombies at once (Lines 829-844)
**Issue**: All zombies in a wave spawn simultaneously, making waves feel artificial. No staggered spawning.

### MINOR: No breakable objects or environmental interaction
**Issue**: Barrels, crates, and windows are all static. None can be broken, opened, or interacted with beyond simple pickup.

---

## 6. UI/UX (psx-ui.js)

### MAJOR: Minimap redraws every frame (Lines 857-941)
```js
drawMinimap: function() {
  // Redraws entire minimap every frame
  ctx.fillRect(0, 0, W, H);
  // ... draws grid, buildings, items, enemies, player
}
```
**Issue**: The minimap is redrawn every frame with all buildings, items, and enemies. The `new THREE.Box3().setFromObject()` call for every collider every frame is especially expensive.

**Fix**: Cache the static minimap layer (buildings, grid) to an offscreen canvas and only redraw dynamic elements (enemies, player).

### MAJOR: Settings panel reads/writes DOM directly (Lines 603-760)
**Issue**: The settings system directly reads from and writes to DOM elements. There's no data binding, so if the DOM structure changes, settings break silently.

### MINOR: No gamepad support
**Issue**: Only keyboard/mouse input is supported. No gamepad/controller support.

### MINOR: No subtitles or accessibility options
**Issue**: No subtitle support, colorblind mode, or other accessibility features.

### MINOR: HUD elements are queried by ID every frame (Lines 814-852)
```js
updateHUD: function() {
  const healthFill = document.getElementById('hud-health-fill');
  const ammoCount = document.getElementById('hud-ammo-count');
  // ... queries DOM every frame
}
```
**Issue**: DOM queries are cached nowhere. Should cache element references at init time.

---

## 7. EDITOR (psx-editor.js)

### MAJOR: Editor camera doesn't use the main renderer (Line 57)
```js
this.editorCamera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 1000);
```
**Issue**: The editor has its own camera but renders to the same canvas. The editor camera is never used for rendering - the main game camera is always used. The editor is just an overlay.

### MAJOR: No animation editing capabilities
**Issue**: Despite being called an "animation editor" in the task description, the editor has:
- No animation timeline
- No keyframe editing
- No animation preview
- No bone manipulation tools
- Only position/rotation/scale editing

### MAJOR: saveScene/loadScene only saves basic object data (Lines 837-990)
**Issue**: The save system only saves position, rotation, scale, geometry type, and material color. It doesn't save:
- User data (colliders, interactivity, etc.)
- Animation states
- AI states
- Light properties
- Camera settings
- Trigger volumes

### MINOR: No undo/redo for object creation/deletion
**Issue**: Undo/redo only works for position/rotation/scale changes, not for adding or removing objects.

### MINOR: No drag-and-drop from asset browser
**Issue**: Assets must be double-clicked to add. No drag-and-drop support.

---

## 8. AUDIO (psx-audio.js)

### MAJOR: No spatial audio for zombie sounds
**Issue**: Zombie groans and hits play at fixed volume regardless of distance. The `playSound` function supports positional audio (line 212-226) but it's never used for zombie sounds.

### MAJOR: Music system uses setInterval which drifts (Line 291)
```js
const interval = setInterval(playNote, notes.length * noteDuration * 1000);
```
**Issue**: `setInterval` is not precise and will drift over time. The music will gradually fall out of sync. Also, the oscillators are never stopped individually - only the interval is cleared.

### MINOR: No sound variety - each sound is a single buffer
**Issue**: Each sound effect is a single pre-generated buffer. No random variations, so every gunshot sounds identical.

### MINOR: No dynamic music system
**Issue**: The music is a single loop that doesn't change based on gameplay (combat, exploration, etc.).

### MINOR: Ambient sounds are generated once and looped (Lines 349-367)
**Issue**: The ambient wind sound is a 5-second buffer that loops. This creates an audible loop point.

---

## 9. TEXTURE SYSTEM (psx-texture.js)

### MAJOR: generateWood and generateRust are per-pixel (Lines 223-260, 489-516)
```js
generateWood: function(ctx, w, h, opts) {
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) {
      // Per-pixel fillRect - extremely slow for 128x128 textures
      ctx.fillRect(x, y, 1, 1);
    }
  }
}
```
**Issue**: `fillRect(x, y, 1, 1)` per pixel is extremely slow. For a 128×128 texture, that's 16,384 individual `fillRect` calls. This happens during level loading and causes a noticeable hitch.

**Fix**: Use `ImageData` and write pixels directly to the buffer, then `putImageData` once.

### MAJOR: No texture variety - only 12 texture types
**Issue**: The texture system generates: checker, noise, brick, concrete, wood, metal, asphalt, grass, tile, door, window, blood, rust. Missing:
- Car paint textures
- Skin/cloth textures
- Signage/advertising textures
- Interior textures (carpet, wallpaper)
- Nature textures (tree bark, leaves)

### MINOR: Texture cache key doesn't include options (Line 593)
```js
const cacheKey = key + '_' + width + 'x' + height + '_' + type;
```
**Issue**: The cache key doesn't include the options object, so two textures with the same type but different colors will collide.

### MINOR: No mipmap generation despite PSX aesthetic
**Issue**: All textures have `generateMipmaps = false`. While this is authentic to PSX, it causes aliasing at distance.

---

## 10. OVERALL ARCHITECTURE

### MAJOR: IIFE pattern with global objects - no module system
```js
(function(global) {
  // ...
  global.PSXRenderer = PSXRenderer;
})(typeof window !== 'undefined' ? window : this);
```
**Issue**: All modules attach to the global scope. This makes:
- Dependency tracking impossible
- Tree-shaking impossible
- Testing difficult
- Naming collisions likely
- Code organization harder

**Fix**: Use ES6 modules or at least a namespace pattern with explicit dependencies.

### MAJOR: No dependency injection - modules reference each other directly
```js
// In psx-scene-manager.js
if (global.PSXCharacter) {
  global.PSXCharacter.updateAI(enemy, deltaTime, playerPosition, this);
}
```
**Issue**: Modules directly reference `global.PSXCharacter`, `global.PSXGame`, etc. This creates tight coupling and makes unit testing impossible.

### MAJOR: No event system
**Issue**: Modules communicate through direct function calls. There's no event bus for:
- Game state changes
- Object creation/destruction
- Collision events
- Animation events

### MINOR: No save/load system for game state
**Issue**: The `quickSave`/`quickLoad` functions in main.js only save player position, health, ammo, and score. They don't save:
- Enemy positions and states
- Open/closed doors
- Collected items
- Wave progress
- World state

### MINOR: Fixed timestep not used in main loop
```js
// main.js line 15
fixedDelta: 1 / 30, // 30 FPS fixed timestep
// ... but gameLoop uses variable deltaTime
let deltaTime = (currentTime - this.lastTime) / 1000;
```
**Issue**: The `fixedDelta` is defined but never used. The game uses variable delta time, which can cause physics inconsistencies.

---

## MISSING FEATURES

### 1. Physics System
- Ragdoll physics for zombie deaths
- Object interaction physics (pushing, throwing)
- Gravity and momentum
- Breakable objects

### 2. Better Zombie AI
- Flanking behavior (zombies circle around the player)
- Crawling under obstacles
- Varied behaviors (some zombies are fast, some are tanky)
- Horde behavior (zombies attract other zombies)
- Environmental awareness (zombies avoid light, attracted to sound)

### 3. More Animation States
- Crouch (stealth, hiding)
- Jump (obstacle clearing)
- Dodge/evasion (quick sidestep)
- Melee attacks (knife, bat, etc.)
- Climbing (over obstacles)
- Swimming (water areas)

### 4. Better Weapon System
- Weapon recoil patterns (each gun has a unique spray pattern)
- Bullet spread (accuracy decreases while moving/firing)
- Reload animations (currently R just adds ammo)
- Weapon switching (pistol, shotgun, rifle, etc.)
- Melee weapons
- Weapon degradation/jamming

### 5. Environmental Interaction
- Breakable windows and doors
- Pushable objects (chairs, boxes)
- Usable objects (light switches, levers, valves)
- Destructible cover
- Interactive vehicles (enter/exit, hotwire)

### 6. Dynamic Weather
- Fog density changes (thicker fog at night/rain)
- Wind direction and intensity
- Rain intensity variation
- Thunder and lightning storms
- Day/night cycle with sun position

### 7. Better Lighting
- Dynamic shadows (at least blob shadows)
- Light maps for static geometry
- Volumetric fog
- Emergency lighting (red flashing lights)
- Fire/explosion lighting

### 8. Save System Improvements
- Multiple save slots
- Save screenshots
- Auto-save on level transition
- Save all world state (doors, items, enemies)
- Save player progression (unlocks, stats)

### 9. Performance Optimizations
- InstancedMesh for repeated objects (buildings, windows, props)
- LOD system for distant objects
- Frustum culling (already in Three.js but not configured)
- Occlusion culling for buildings
- Geometry merging for static level geometry
- Shader-based particle systems (rain, snow)

### 10. Additional Features
- Stealth system (zombies detect sound/light)
- Inventory management UI
- Map/level selection
- Difficulty settings that affect AI
- Photo mode
- Replay/recording system
- Mod support

---

## PERFORMANCE BOTTLENECKS (Ranked by Impact)

1. **Collision detection** - `setFromObject()` every frame for every collider
2. **Character geometry** - 50+ meshes per character, no merging
3. **Rain particles** - 500 particles updated on CPU every frame
4. **Minimap** - Full redraw with `Box3.setFromObject()` every frame
5. **Camera collision** - Raycast against all colliders every frame
6. **Texture generation** - Per-pixel `fillRect` during loading
7. **Falling limbs** - Iterates all scene children every frame
8. **Shadow maps** - Disabled, but all objects still have castShadow flags

---

## RECOMMENDATIONS (Priority Order)

### Immediate (Critical Bugs)
1. Fix frame rate limiter to update `lastFrameTime` on skipped frames
2. Fix `applyPSXEffects` to not permanently modify shared geometry
3. Fix stats reading to happen before post-processing render
4. Cache collision AABBs and only recompute when objects move

### Short-term (Major Performance)
5. Implement geometry merging for characters (BufferGeometryUtils.mergeGeometries)
6. Move rain particle update to vertex shader
7. Cache minimap static layer
8. Cache falling limbs in a separate array
9. Fix camera transition to use deltaTime

### Medium-term (Features)
10. Implement proper save/load system
11. Add weapon spread, recoil patterns, and reload mechanics
12. Add crouch, jump, and dodge animations
13. Improve zombie AI with flanking and varied behaviors
14. Add spatial audio for zombie sounds
15. Add gamepad support

### Long-term (Polish)
16. Implement LOD system
17. Add dynamic weather system
18. Add breakable objects and environmental interaction
19. Refactor to ES6 modules with dependency injection
20. Add event system for decoupled communication
