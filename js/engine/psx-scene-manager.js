/* ============================================================
   PSX RETRO 3D ENGINE - Scene Manager
   Level loading, camera zones, fog, triggers
   ============================================================ */
(function(global) {
  'use strict';

  const PSXSceneManager = {
    scene: null,
    camera: null,
    currentLevel: null,
    levels: new Map(),
    cameraZones: [],
    triggerVolumes: [],
    fogZones: [],
    interactiveObjects: [],
    enemies: [],
    animatedObjects: [],
    doors: [],
    lights: [],
    ambientSounds: [],
    fixedCameras: [],
    activeCamera: null,
    cameraTransition: null,
    player: null,
    colliders: [],
    navGrid: null,

    // --- Climbable surfaces -------------------------------------------------
    // Boxes the player (and zombies) can stand ON TOP OF: crates, car roofs,
    // dumpsters, benches. A normal collider is a solid wall; a platform is a
    // solid wall only while you are BELOW its top edge, and becomes floor once
    // your feet are above it. That single rule is what makes jumping onto a
    // crate and vaulting a barricade work without a physics engine.
    platforms: [],
    PLATFORM_STEP: 0.06,   // feet must clear the top by this much to treat it as floor

    /**
     * Initialize scene manager
     */
    init: function(scene, camera) {
      this.scene = scene;
      this.camera = camera;
      this.activeCamera = camera;
      console.log('[PSX] Scene manager initialized');
    },

    /**
     * Create a new level
     */
    createLevel: function(name, config) {
      config = config || {};
      const level = {
        name: name,
        objects: [],
        lights: [],
        cameras: [],
        triggers: [],
        fog: {
          enabled: true,
          color: 0x0a0a12,
          near: 8,
          far: 110,
          density: 0.02,
        },
        ambient: {
          color: 0x1a1a2e,
          intensity: 0.3,
        },
        skybox: null,
        groundSize: 190,
        bounds: {
          minX: -55, maxX: 135,
          minZ: -75, maxZ: 75,
        },
        spawnPoint: new THREE.Vector3(0, 0, 0),
        config: config,
      };

      this.levels.set(name, level);
      return level;
    },

    /**
     * Load a level into the scene
     */
    loadLevel: function(name) {
      const level = this.levels.get(name);
      if (!level) {
        console.warn('[PSX] Level not found:', name);
        return false;
      }

      // Clear current scene
      this.clearScene();

      // Set fog
      if (level.fog.enabled) {
        this.scene.fog = new THREE.FogExp2(level.fog.color, level.fog.density);
      } else {
        this.scene.fog = null;
      }

      // Set ambient light
      const ambient = new THREE.AmbientLight(level.ambient.color, level.ambient.intensity);
      this.scene.add(ambient);
      this.lights.push(ambient);

      // Set background
      this.scene.background = new THREE.Color(level.fog.color);

      // Add level objects
      level.objects.forEach((obj) => {
        this.scene.add(obj);
      });

      // Setup cameras
      this.setupCameras(level.cameras);

      // Setup triggers
      this.setupTriggers(level.triggers);

      // Setup colliders
      this.setupColliders(level.objects);

      this.currentLevel = level;
      console.log('[PSX] Level loaded:', name);
      return true;
    },

    /**
     * Clear current scene
     */
    clearScene: function() {
      // Track which materials we have already disposed. The demo level shares
      // materials across dozens of meshes (one material per surface type), so
      // disposing each one per-mesh freed textures that later meshes still use.
      const disposedMaterials = [];
      const disposedGeometries = [];

      // Remove all objects
      while (this.scene.children.length > 0) {
        const obj = this.scene.children[0];
        this.scene.remove(obj);
        if (obj.geometry && disposedGeometries.indexOf(obj.geometry) === -1) {
          disposedGeometries.push(obj.geometry);
          obj.geometry.dispose();
        }
        if (obj.material) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (let mi = 0; mi < mats.length; mi++) {
            if (disposedMaterials.indexOf(mats[mi]) === -1) {
              disposedMaterials.push(mats[mi]);
              mats[mi].dispose();
            }
          }
        }
      }

      // Reset arrays
      this.cameraZones = [];
      this.triggerVolumes = [];
      this.fogZones = [];
      this.interactiveObjects = [];
      this.enemies = [];
      this.animatedObjects = [];
      this.doors = [];
      this.lights = [];
      this.fixedCameras = [];
      this.colliders = [];
      // Any cached collision box belongs to the old level geometry
      this._collisionBox = null;
      this.platforms = [];
    },

    /**
     * Add object to current level
     */
    addObject: function(object, levelName) {
      const level = levelName ? this.levels.get(levelName) : this.currentLevel;
      if (!level) return;

      level.objects.push(object);
      this.scene.add(object);

      // Check if interactive
      if (object.userData && object.userData.interactive) {
        this.interactiveObjects.push(object);
      }

      // Check if door
      if (object.userData && object.userData.type === 'door') {
        this.doors.push(object);
      }

      // Check if enemy
      if (object.userData && object.userData.type === 'enemy') {
        this.enemies.push(object);
      }

      // Check if animated
      if (object.userData && object.userData.animated) {
        this.animatedObjects.push(object);
      }

      // Add collider if has collision
      if (object.userData && object.userData.collider) {
        this.colliders.push(object);
      }
    },

    /**
     * Remove object from level
     */
    removeObject: function(object) {
      this.scene.remove(object);
      if (this.currentLevel) {
        const idx = this.currentLevel.objects.indexOf(object);
        if (idx >= 0) this.currentLevel.objects.splice(idx, 1);
      }
    },

    /**
     * Setup camera zones
     */
    setupCameras: function(cameras) {
      this.fixedCameras = cameras || [];
      this.cameraZones = [];

      this.fixedCameras.forEach((cam) => {
        this.cameraZones.push({
          bounds: cam.bounds,
          camera: cam.camera,
          priority: cam.priority || 0,
        });
      });
    },

    /**
     * Setup trigger volumes
     */
    setupTriggers: function(triggers) {
      this.triggerVolumes = triggers || [];
    },

    /**
     * Setup colliders from level objects
     */
    setupColliders: function(objects) {
      this.colliders = [];
      objects.forEach((obj) => {
        if (obj.userData && obj.userData.collider !== false && obj.geometry) {
          obj.updateMatrixWorld(true);
          this.colliders.push({
            object: obj,
            box: new THREE.Box3().setFromObject(obj),
          });
        }
      });
    },

    /**
     * Update camera based on position (for fixed camera zones)
     */
    updateCamera: function(position) {
      if (this.cameraTransition) {
        this.updateCameraTransition();
        return;
      }

      // Check camera zones
      let bestZone = null;
      let bestPriority = -1;

      this.cameraZones.forEach((zone) => {
        if (this.pointInBounds(position, zone.bounds)) {
          if (zone.priority > bestPriority) {
            bestPriority = zone.priority;
            bestZone = zone;
          }
        }
      });

      if (bestZone && this.activeCamera !== bestZone.camera) {
        this.transitionToCamera(bestZone.camera);
      }
    },

    /**
     * Return the fixed camera zone covering a position (or null).
     * Used by the game when it drives the camera itself (RE-style mode).
     */
    getActiveCameraZone: function(position) {
      let bestZone = null;
      let bestPriority = -1;

      for (let i = 0; i < this.cameraZones.length; i++) {
        const zone = this.cameraZones[i];
        if (this.pointInBounds(position, zone.bounds) && zone.priority > bestPriority) {
          bestPriority = zone.priority;
          bestZone = zone;
        }
      }

      return bestZone;
    },

    /**
     * Check if point is in bounds
     */
    pointInBounds: function(point, bounds) {
      return point.x >= bounds.minX && point.x <= bounds.maxX &&
             point.z >= bounds.minZ && point.z <= bounds.maxZ;
    },

    /**
     * Transition to camera
     */
    transitionToCamera: function(targetCamera, duration) {
      duration = duration || 1.5;
      this.cameraTransition = {
        from: this.activeCamera.clone(),
        to: targetCamera.clone(),
        time: 0,
        duration: duration,
      };
    },

    /**
     * Update camera transition
     */
    updateCameraTransition: function(deltaTime) {
      if (!this.cameraTransition) return;

      const t = this.cameraTransition;
      t.time += deltaTime || 1 / 60;

      if (t.time >= t.duration) {
        this.activeCamera = t.to;
        this.cameraTransition = null;
        return;
      }

      const alpha = t.time / t.duration;
      // Smooth step
      const smooth = alpha * alpha * (3 - 2 * alpha);

      this.activeCamera.position.lerpVectors(t.from.position, t.to.position, smooth);
      this.activeCamera.quaternion.slerpQuaternions(t.from.quaternion, t.to.quaternion, smooth);
    },

    /**
     * Check collision at position.
     * Uses a reusable Box3 — allocating a fresh one per call meant two garbage
     * Box3 objects per moving entity per frame.
     *
     * A platform collider is only solid from BELOW: if the mover's feet are at
     * or above the platform's top surface it is floor, not wall, so you can
     * stand on a crate and walk off it. That is what makes vaulting work.
     */
    checkCollision: function(position, radius) {
      radius = radius || 0.5;
      if (!this._collisionBox) this._collisionBox = new THREE.Box3();
      const playerBox = this._collisionBox;
      playerBox.min.set(position.x - radius, position.y, position.z - radius);
      playerBox.max.set(position.x + radius, position.y + 1.8, position.z + radius);

      for (let i = 0; i < this.colliders.length; i++) {
        const col = this.colliders[i];
        // Walkable ramps provide height through getGroundHeight and must not act as box walls.
        if (col.slope) continue;
        // An open door must stop blocking. Its collider entry is tagged with
        // a `door` reference so the swing state can retire it at runtime.
        if (col.door && col.door.userData && col.door.userData.isOpen) continue;
        // Standing on top of a climbable box: it is floor now, not an obstacle.
        // `topY` is the surface you stand on, which is not always the top of
        // the bounding box (a bench's backrest sits above its seat).
        if (col.platform && col.box && position.y >= (col.topY !== undefined ? col.topY : col.box.max.y) - 0.06) continue;
        // Box3 is precomputed in setupColliders() - no need to recompute
        // unless the object moved (which static level geometry doesn't)
        if (playerBox.intersectsBox(col.box)) {
          return col.object;
        }
      }
      return null;
    },

    /**
     * Height of the highest surface under a point (crate top, car roof, street).
     * Returns 0 for open ground. Used by the jump/landing code so the player
     * lands on objects instead of sinking through them.
     */
    getGroundHeight: function(x, z, fromY) {
      let best = 0;
      const feet = (fromY === undefined) ? Infinity : fromY;
      for (let i = 0; i < this.platforms.length; i++) {
        const p = this.platforms[i];
        const b = p.box;
        const top = p.slope ? p.slope.heightAt(x,z) : ((p.topY !== undefined) ? p.topY : b.max.y);
        if (top === null || top === undefined) continue;
        if (x < b.min.x - 0.15 || x > b.max.x + 0.15) continue;
        if (z < b.min.z - 0.15 || z > b.max.z + 0.15) continue;
        // Only surfaces the mover can actually be standing on count.
        if (top > feet + (p.slope ? 0.38 : 0.05)) continue;
        if (top > best) best = top;
      }
      return best;
    },

    /**
     * Register a box the player can climb onto (crate, car, dumpster...).
     * `object` is the mesh/group; its world box is computed once here.
     *
     * `topY` is the height of the surface you actually stand ON. It defaults
     * to the top of the bounding box, which is right for a crate or a car —
     * but a bench (seat at 0.55, backrest at 0.98) or a multi-level scaffold
     * must pass the standable height explicitly, otherwise standing on the
     * seat would still be blocked by the backrest above your head.
     */
    addSlopePlatform: function(object, bounds, heightAt) {
      if (!object || !bounds || typeof heightAt !== 'function') return null;
      object.updateMatrixWorld(true);
      const entry={object:object,box:new THREE.Box3(new THREE.Vector3(bounds.minX,0,bounds.minZ),new THREE.Vector3(bounds.maxX,4,bounds.maxZ)),platform:true,slope:{heightAt:heightAt}};
      this.platforms.push(entry);
      return entry;
    },

    addPlatform: function(object, topY) {
      if (!object) return null;
      object.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(object);
      const entry = {
        object: object,
        box: box,
        platform: true,
        topY: (typeof topY === 'number') ? topY : box.max.y,
      };
      this.platforms.push(entry);
      return entry;
    },

    /**
     * Register a climbable collider in one step: the object blocks from the
     * side/below, and becomes floor once your feet reach `topY`.
     * Returns the collider entry.
     */
    addPlatformCollider: function(object, topY) {
      if (!object) return null;
      object.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(object);
      const entry = {
        object: object,
        box: box,
        platform: true,
        topY: (typeof topY === 'number') ? topY : box.max.y,
      };
      this.colliders.push(entry);
      this.platforms.push(entry);
      return entry;
    },

    /**
     * Raycast for interaction
     */
    raycastInteraction: function(origin, direction, maxDist) {
      maxDist = maxDist || 3;
      const raycaster = new THREE.Raycaster(origin, direction, 0.1, maxDist);

      for (let i = 0; i < this.interactiveObjects.length; i++) {
        const obj = this.interactiveObjects[i];
        const intersects = raycaster.intersectObject(obj, true);
        if (intersects.length > 0) {
          return {
            object: obj,
            distance: intersects[0].distance,
            point: intersects[0].point,
          };
        }
      }
      return null;
    },

    /**
     * Update triggers
     */
    updateTriggers: function(playerPosition) {
      this.triggerVolumes.forEach((trigger) => {
        if (this.pointInBounds(playerPosition, trigger.bounds)) {
          if (!trigger.activated) {
            trigger.activated = true;
            if (trigger.onEnter) trigger.onEnter();
          }
        } else {
          if (trigger.activated) {
            trigger.activated = false;
            if (trigger.onExit) trigger.onExit();
          }
        }
      });
    },

    /**
     * Update animated objects
     */
    updateAnimatedObjects: function(deltaTime) {
      this.animatedObjects.forEach((obj) => {
        if (obj.userData.update) {
          obj.userData.update(deltaTime);
        }
      });
    },

    /**
     * Update enemies
     */
    updateEnemies: function(deltaTime, playerPosition) {
      this.enemies.forEach((enemy) => {
        if (!enemy.userData.ai) return;

        // Reset the once-per-frame guards before running this enemy's AI
        enemy.userData.ai._limbsUpdated = false;

        // Custom per-enemy update hook (optional)
        if (typeof enemy.userData.ai.update === 'function') {
          enemy.userData.ai.update(deltaTime, playerPosition);
        }

        // Dead enemies only play their death animation
        if (enemy.userData.ai.state === 'dead') {
          if (global.PSXCharacter) global.PSXCharacter.animate(enemy, deltaTime);
          return;
        }

        // Run the shared AI (idle / patrol / chase / attack) and animation
        if (global.PSXCharacter) {
          global.PSXCharacter.updateAI(enemy, deltaTime, playerPosition, this);
          global.PSXCharacter.animate(enemy, deltaTime);
        }
      });
    },

    /**
     * Update fog based on position
     */
    updateFog: function(position) {
      this.fogZones.forEach((zone) => {
        if (this.pointInBounds(position, zone.bounds)) {
          if (this.scene.fog) {
            this.scene.fog.color.set(zone.color);
            this.scene.fog.near = zone.near;
            this.scene.fog.far = zone.far;
          }
        }
      });
    },

    /**
     * Create fixed camera
     */
    createFixedCamera: function(position, lookAt, bounds) {
      const cam = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 180);
      cam.position.copy(position);
      cam.lookAt(lookAt);

      return {
        camera: cam,
        bounds: bounds || {
          minX: position.x - 5, maxX: position.x + 5,
          minZ: position.z - 5, maxZ: position.z + 5,
        },
        priority: 0,
      };
    },

    /**
     * Create trigger volume
     */
    createTrigger: function(bounds, onEnter, onExit) {
      return {
        bounds: bounds,
        onEnter: onEnter,
        onExit: onExit,
        activated: false,
      };
    },

    /**
     * Create fog zone
     */
    createFogZone: function(bounds, color, near, far) {
      return {
        bounds: bounds,
        color: color,
        near: near,
        far: far,
      };
    },

    /**
     * Get all colliders
     */
    getColliders: function() {
      return this.colliders;
    },

    /**
     * Get interactive objects
     */
    getInteractiveObjects: function() {
      return this.interactiveObjects;
    },

    /**
     * Get doors
     */
    getDoors: function() {
      return this.doors;
    },

    /**
     * Get enemies
     */
    getEnemies: function() {
      return this.enemies;
    },

    /**
     * Get current level
     */
    getCurrentLevel: function() {
      return this.currentLevel;
    },

    /**
     * Update scene manager
     */
    update: function(deltaTime, playerPosition) {
      if (playerPosition) {
        this.updateCamera(playerPosition);
        this.updateTriggers(playerPosition);
        this.updateFog(playerPosition);
      }
      this.updateAnimatedObjects(deltaTime);
      this.updateEnemies(deltaTime, playerPosition);

      // Update camera transition
      if (this.cameraTransition) {
        this.updateCameraTransition(deltaTime);
      }
    },
  };

  global.PSXSceneManager = PSXSceneManager;

})(typeof window !== 'undefined' ? window : this);
