/* ============================================================
 * PSX Retro Engine — Town District
 * ------------------------------------------------------------
 * A whole small town around the demo level's main street: roads,
 * a park, a playground, a school, a hospital, a police station,
 * a fire station, eight shops and six houses.
 *
 * DESIGN RULE: the town never builds its own parallel world. Every
 * door, item, light, solid, climbable, spawn point and trigger is
 * registered into the SAME registries the demo level uses, so the
 * town talks to the game instead of sitting beside it:
 *
 *   doors      -> sceneManager.doors + interactiveObjects  (E opens)
 *   items      -> sceneManager.interactiveObjects          (E picks up)
 *   lights     -> level.lights                            (lightning/day-night)
 *   solids     -> sceneManager.colliders                  (they block movement)
 *   climbs     -> sceneManager.platforms                  (you can jump on them)
 *   spawns     -> town.spawnPoints                        (zombies come from town)
 *   triggers   -> sceneManager.triggerVolumes             (walking in fires)
 *
 * COLLISION RULE (learned the hard way): a collider is measured from the
 * object that is actually the wall, never from the group that CONTAINS the
 * wall. A building group also holds its awning, porch steps, signage and
 * door leaf, all of which reach past the wall — a group-wide box therefore
 * produces an invisible skirt that stops the player walking up to the
 * building. Every building here registers per-wall boxes derived from the
 * shell mesh's WORLD bounds, so a building rotated 90 degrees still collides
 * correctly, and the doorway is left open with the door leaf as its own
 * collider.
 * ============================================================ */
(function(global) {
  'use strict';

  const PSXTown = {
    built: false,

    // Registries the town owns. `reset()` clears them all, which is what
    // stops a restart doubling the town.
    scene: null,
    sm: null,
    level: null,
    doors: [],
    items: [],
    interiors: [],
    platforms: [],
    spawnPoints: [],
    triggers: [],

    /**
     * Track what this build registered, so reset() removes exactly that and
     * nothing the demo level registered.
     */
    _registered: null,

    reset: function() {
      const r = this._registered;
      if (!r) {
        this.built = false;
        return;
      }
      // Doors: drop from the shared registry, then dispose the meshes.
      r.doors.forEach(function(d) {
        const i = this.sm.doors.indexOf(d);
        if (i !== -1) this.sm.doors.splice(i, 1);
        const j = this.sm.interactiveObjects.indexOf(d);
        if (j !== -1) this.sm.interactiveObjects.splice(j, 1);
      }.bind(this));
      r.items.forEach(function(it) {
        const i = this.sm.interactiveObjects.indexOf(it);
        if (i !== -1) this.sm.interactiveObjects.splice(i, 1);
      }.bind(this));
      r.lights.forEach(function(l) {
        const i = this.level.lights.indexOf(l);
        if (i !== -1) this.level.lights.splice(i, 1);
      }.bind(this));
      r.triggers.forEach(function(t) {
        const i = this.sm.triggerVolumes.indexOf(t);
        if (i !== -1) this.sm.triggerVolumes.splice(i, 1);
      }.bind(this));
      // Colliders and platforms are filtered by object identity, so removing
      // one entry never disturbs the demo level's own entries.
      this.sm.colliders = this.sm.colliders.filter(function(c) {
        return r.objects.indexOf(c.object) === -1;
      });
      this.sm.platforms = this.sm.platforms.filter(function(p) {
        return r.objects.indexOf(p.object) === -1;
      });
      // Remove every town-owned scene object as well as its registry entries.
      // Previously reset() cleared registries but left decorative meshes behind,
      // so rebuilding the town could duplicate buildings, props and lights.
      // Detach first, then release geometry/material resources owned by this town.
      // Textures are intentionally not disposed: PSXTexture may cache/share them.
      const disposedGeometries = new Set();
      const disposedMaterials = new Set();
      r.objects.forEach(function(object) {
        if (!object) return;
        if (object.parent) object.parent.remove(object);
        if (typeof object.traverse === 'function') {
          object.traverse(function(node) {
            if (node.geometry && !disposedGeometries.has(node.geometry)) {
              disposedGeometries.add(node.geometry);
              if (node.geometry.dispose) node.geometry.dispose();
            }
            const materials = Array.isArray(node.material) ? node.material : (node.material ? [node.material] : []);
            materials.forEach(function(material) {
              if (material && !disposedMaterials.has(material)) {
                disposedMaterials.add(material);
                if (material.dispose) material.dispose();
              }
            });
          });
        } else {
          if (object.geometry && !disposedGeometries.has(object.geometry)) {
            disposedGeometries.add(object.geometry);
            if (object.geometry.dispose) object.geometry.dispose();
          }
          const mats = Array.isArray(object.material) ? object.material : (object.material ? [object.material] : []);
          mats.forEach(function(material) {
            if (material && !disposedMaterials.has(material)) {
              disposedMaterials.add(material);
              if (material.dispose) material.dispose();
            }
          });
        }
      });

      // Spawn points are plain vectors.
      r.spawnPoints.forEach(function(sp) {
        const i = this.level.spawnPoints ? this.level.spawnPoints.indexOf(sp) : -1;
        if (i !== -1) this.level.spawnPoints.splice(i, 1);
      }.bind(this));

      this.doors = []; this.items = []; this.interiors = [];
      this.platforms = []; this.spawnPoints = []; this.triggers = [];
      this._registered = null;
      this.built = false;
    },

    /**
     * Build the town onto a loaded demo level.
     */
    build: function(level) {
      if (this.built) this.reset();
      this.level = level;
      this.scene = level.scene;
      this.sm = level.sceneManager;

      this._registered = {
        doors: [], items: [], lights: [], triggers: [],
        objects: [], spawnPoints: [],
      };

      // --- roads ---------------------------------------------------------
      this.buildRoads();

      // --- the four landmarks --------------------------------------------
      this.buildPark();
      this.buildPlayground();
      this.buildSchool();
      this.buildHospital();
      this.buildPoliceStation();
      this.buildFireStation();

      // --- shops and houses lining the new roads -------------------------
      this.buildShops();
      this.buildHouses();

      // --- street furniture, vehicles, signs -----------------------------
      this.buildTownProps();
      this.buildTownVehicles();
      this.buildSignage();

      // Town spawn points must also be visible to the main level's spawn system.
      // Keep exact references so reset() removes only this district's entries.
      if (!Array.isArray(this.level.spawnPoints)) this.level.spawnPoints = [];
      this.spawnPoints.forEach(function(sp) {
        if (this.level.spawnPoints.indexOf(sp) === -1) this.level.spawnPoints.push(sp);
        if (this._registered.spawnPoints.indexOf(sp) === -1) this._registered.spawnPoints.push(sp);
      }.bind(this));

      this.validateRegistries(false);
      this.built = true;
      console.log('[PSX] Town district built: ' +
        this.doors.length + ' doors, ' +
        this.items.length + ' items, ' +
        this.interiors.length + ' interiors, ' +
        this.platforms.length + ' climbables, ' +
        this.spawnPoints.length + ' spawn points');
    },


    // ================================================================
    // helpers
    // ================================================================

    /**
     * A material whose texture repeat is derived from the REAL size of the
     * surface it goes on, so a brick course stays the same physical size no
     * matter how big the building is.
     *
     * A fixed repeat on a 16 m school wall stretches one 64 px texture across
     * the whole facade — that is the "the texture is far too big" look.
     */
    matSized: function(key, size, type, color, worldW, worldH, tileM, extra) {
      const tile = tileM || 2;
      const rx = Math.max(1, Math.round(worldW / tile));
      const ry = Math.max(1, Math.round(worldH / tile));
      const t = PSXTexture.getTexture(key, size, size, type, { color: color });
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(rx, ry);
      const m = new THREE.MeshLambertMaterial(
        Object.assign({ map: t }, extra || {})
      );
      return m;
    },

    /** Plain textured material with an explicit repeat. */
    mat: function(key, size, type, color, repeat, extra) {
      const t = PSXTexture.getTexture(key, size, size, type, { color: color });
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      if (repeat) t.repeat.set(repeat[0], repeat[1]);
      const m = new THREE.MeshLambertMaterial(
        Object.assign({ map: t }, extra || {})
      );
      return m;
    },

    /** Flat-coloured material (PSX hardware rarely had much else). */
    flat: function(color) {
      return new THREE.MeshLambertMaterial({ color: color, flatShading: true });
    },

    /** Add and track a town-owned mesh so reset() can remove it cleanly. */
    add: function(mesh) {
      this._track(mesh);
      this.scene.add(mesh);
      return mesh;
    },

    /**
     * Register a solid box that blocks movement.
     *
     * The box is given EXPLICITLY, in world coordinates. Deriving it from the
     * object's geometry is only safe for props whose whole shape is solid —
     * for buildings see registerBuildingSolid().
     */
    solid: function(object, min, max) {
      this._track(object);
      this.sm.colliders.push({
        object: object,
        box: new THREE.Box3(new THREE.Vector3(min[0], min[1], min[2]),
                            new THREE.Vector3(max[0], max[1], max[2])),
      });
      return object;
    },

    /** Register a solid box measured from an object's own geometry. */
    solidFrom: function(object) {
      this._track(object);
      object.updateMatrixWorld(true);
      this.sm.colliders.push({
        object: object,
        box: new THREE.Box3().setFromObject(object),
      });
      return object;
    },

    /**
     * Remember that this object got a collider, so reset() removes exactly the
     * entries the town added and never disturbs the demo level's own.
     */
    _track: function(object) {
      if (this._registered && object &&
          this._registered.objects.indexOf(object) === -1) {
        this._registered.objects.push(object);
      }
      return object;
    },

    /** Register a climbable surface. `topY` is the height you stand on. */
    climb: function(object, topY) {
      this._track(object);
      const entry = this.sm.addPlatformCollider(object, topY);
      this.platforms.push(object);
      return entry;
    },

    /** Register a light so lightning + day/night drive it. */
    light: function(l) {
      this._track(l);
      this.scene.add(l);
      if (this.level.lights) this.level.lights.push(l);
      this._registered.lights.push(l);
      return l;
    },

    /**
     * Register a pick-up item.
     *
     * It lives in the scene at its world position, NOT parented to a building:
     * a child of a disposed group would leak, and the demo level floats/spins
     * `level.items`, which is a different list.
     */
    addItem: function(x, y, z, itemType, amount, color) {
      let geo;
      if (itemType === 'health') geo = new THREE.BoxGeometry(0.3, 0.2, 0.3);
      else if (itemType === 'ammo') geo = new THREE.BoxGeometry(0.25, 0.15, 0.2);
      else geo = new THREE.BoxGeometry(0.12, 0.06, 0.16);

      const item = new THREE.Mesh(geo, this.flat(color));
      item.position.set(x, y, z);
      item.userData = {
        type: 'item', itemType: itemType, amount: amount,
        displayName: itemType === 'health' ? 'Lékárnička' : itemType === 'ammo' ? 'Munice' : itemType === 'key' ? 'Klíč' : 'Předmět',
        interactive: true,
        itemId: itemType + '_town_' + x.toFixed(1) + '_' + z.toFixed(1),
      };
      this._track(item);
      this.scene.add(item);
      this.sm.interactiveObjects.push(item);
      this.items.push(item);
      this._registered.items.push(item);
      this._track(item);

      // Glow so it is findable in the dark.
      const glow = new THREE.Mesh(
        new THREE.BoxGeometry(0.4, 0.3, 0.4),
        new THREE.MeshBasicMaterial({ color: color, transparent: true, opacity: 0.22 })
      );
      glow.position.copy(item.position);
      this._track(glow);
      this.scene.add(glow);
      item.userData.glow = glow;
      return item;
    },

    /** A procedural sign texture. */
    signTexture: function(text, color, w, h) {
      const key = 'townsign_' + text + '_' + w + 'x' + h;
      const t = PSXTexture.getTexture(key, w, h, 'signage', {
        color: color, text: text,
      });
      return t;
    },

    /** A sign board, drawn with a canvas texture. */
    buildSign: function(parent, x, y, z, w, h, text, color) {
      const canvas = document.createElement('canvas');
      canvas.width = 256; canvas.height = 64;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, 256, 64);
      ctx.fillStyle = '#' + ('000000' + (color || 0xffffff).toString(16)).slice(-6);
      ctx.font = 'bold 40px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, 128, 34);
      const tex = new THREE.CanvasTexture(canvas);
      tex.magFilter = THREE.NearestFilter;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.generateMipmaps = true;
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(w, h),
        new THREE.MeshBasicMaterial({ map: tex })
      );
      m.position.set(x, y, z);
      (parent || this.scene).add(m);
      return m;
    },

    /**
     * Register the solid parts of a building, in WORLD space.
     *
     * THE CORE COLLISION RULE. The old town built each box in the building's
     * LOCAL frame and pushed it through applyMatrix4(). That is only correct
     * while the building faces +Z: a house rotated 90 degrees swaps its X and Z
     * extents, so a box sized (w, h, d/2) landed across the front wall instead
     * of behind it and gave the player a ~2 m invisible wall to walk into.
     *
     * This measures the SHELL MESH (not the group — the group also holds the
     * awning, steps, signage and door leaf, all of which stick out past the
     * wall) and derives per-wall boxes from its real world bounds, leaving the
     * doorway open.
     *
     * Returns the wall top so callers can add a roof collider.
     */
    registerBuildingSolid: function(group, shell, doorW, doorH) {
      shell.updateMatrixWorld(true);
      const sb = new THREE.Box3().setFromObject(shell);   // world bounds of the wall
      const cx = (sb.min.x + sb.max.x) / 2;
      const cz = (sb.min.z + sb.max.z) / 2;
      const w = sb.max.x - sb.min.x;
      const dd = sb.max.z - sb.min.z;
      const top = sb.max.y;
      const bot = sb.min.y;

      // The door is on the building's local +Z. In world space that is +Z when
      // rotY=0, -X when rotY=+pi/2, -Z at pi, +X at -pi/2.
      const r = group.rotation.y;
      let doorAxis = 'z', doorSign = 1;
      if (Math.abs(r) < 0.01) { doorAxis = 'z'; doorSign = 1; }
      else if (r > Math.PI / 2 - 0.01 && r < Math.PI / 2 + 0.01) { doorAxis = 'x'; doorSign = -1; }
      else if (Math.abs(r - Math.PI) < 0.01) { doorAxis = 'z'; doorSign = -1; }
      else if (r < -Math.PI / 2 + 0.01 && r > -Math.PI / 2 - 0.01) { doorAxis = 'x'; doorSign = 1; }

      const t = 0.24;   // wall thickness
      function push(minx, miny, minz, maxx, maxy, maxz) {
        this.solid(group, [minx, miny, minz], [maxx, maxy, maxz]);
      }
      push = push.bind(this);

      if (doorAxis === 'z') {
        const dz = cz + doorSign * (dd / 2);
        const pierW = (w - doorW) / 2;
        if (pierW > 0.05) {
          push(sb.min.x, bot, dz - t, sb.min.x + pierW, top, dz + t);      // left pier
          push(sb.max.x - pierW, bot, dz - t, sb.max.x, top, dz + t);      // right pier
          push(cx - doorW / 2, bot + doorH, dz - t, cx + doorW / 2, top, dz + t); // header
        }
        // Back wall and both side walls.
        push(sb.min.x, bot, sb.min.z - t, sb.max.x, top, sb.min.z + t);
        push(sb.min.x - t, bot, sb.min.z, sb.min.x + t, top, sb.max.z);
        push(sb.max.x - t, bot, sb.min.z, sb.max.x + t, top, sb.max.z);
      } else {
        const dx = cx + doorSign * (w / 2);
        const pierW = (dd - doorW) / 2;
        if (pierW > 0.05) {
          push(dx - t, bot, sb.min.z, dx + t, top, sb.min.z + pierW);      // left pier
          push(dx - t, bot, sb.max.z - pierW, dx + t, top, sb.max.z);      // right pier
          push(dx - t, bot + doorH, cz - doorW / 2, dx + t, top, cz + doorW / 2); // header
        }
        // Back wall and both side walls.
        push(sb.min.x - t, bot, sb.min.z, sb.max.x + t, top, sb.min.z + t);
        push(sb.min.x - t, bot, sb.min.z, sb.min.x + t, top, sb.max.z);
        push(sb.min.x - t, bot, sb.max.z - t, sb.max.x + t, top, sb.max.z);
      }
      return { top: top, bounds: sb, cx: cx, cz: cz, w: w, d: dd };
    },

    /**
     * Register a door that E opens.
     *
     * Registered into the SHARED scene manager so E works and the swing retires
     * its collider — but NOT into level.doors, which is the demo level's own
     * registry of main-street buildings. The town prepares its own swing angles
     * here, so it has no need of that list.
     */
    addDoor: function(pivot, label) {
      const ud = pivot.userData;
      if (ud.closedRotY === undefined) ud.closedRotY = pivot.rotation.y;
      if (ud.openRotY === undefined) ud.openRotY = pivot.rotation.y + Math.PI * 0.55 * 1.12;
      ud.isOpen = false;
      ud.type = 'door';
      ud.interactive = true;
      ud.doorLabel = label || 'Door';
      ud.pivot = pivot;

      this.sm.doors.push(pivot);
      this.sm.interactiveObjects.push(pivot);
      this.doors.push(pivot);
      this._registered.doors.push(pivot);

      // The door leaf is its own collider, tagged with the door reference so
      // the swing can retire it. Without this an open door still blocks.
      pivot.updateMatrixWorld(true);
      this._track(pivot);
      this.sm.colliders.push({
        object: pivot,
        door: pivot,
        box: new THREE.Box3().setFromObject(pivot),
      });
      return pivot;
    },


    // ================================================================
    // roads
    // ================================================================

    /**
     * The town's road grid.
     *
     * The demo level already built the main avenue along z=0 (asphalt, kerbs,
     * pavements, lane markings). This adds the crossing roads that turn the
     * surrounding grass into blocks: a side street at x=+20 and x=-20 running
     * north-south, and a ring road at z=+40 and z=-40 running east-west. The
     * four intersections get zebra crossings.
     */
    buildRoads: function() {
      const self = this;
      const asphalt = this.mat('town_asphalt', 64, 'asphalt', 0x2a2a2c, [6, 24]);
      const kerbMat = this.mat('town_kerb', 32, 'concrete', 0x4a4a50, [2, 8]);
      const paveMat = this.matSized('town_pave', 64, 'concrete', 0x5a5a58, 6, 40, 2);
      const lineMat = new THREE.MeshBasicMaterial({ color: 0x8a8a5a });
      const zebraMat = new THREE.MeshBasicMaterial({ color: 0x9a9a8a });

      function roadAlongZ(x) {
        // North-south road at world x.
        const r = new THREE.Mesh(new THREE.PlaneGeometry(8, 80), asphalt);
        r.rotation.x = -Math.PI / 2;
        r.position.set(x, 0.005, 0);
        r.receiveShadow = true;
        self.add(r);
        // Kerbs + pavements on both sides.
        [-1, 1].forEach(function(sgn) {
          const kerb = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.18, 80), kerbMat);
          kerb.position.set(x + sgn * 4.15, 0.09, 0);
          self.add(kerb);
          self.solid(kerb, [x + sgn * 4.15 - 0.15, 0, -40], [x + sgn * 4.15 + 0.15, 0.18, 40]);
          const pave = new THREE.Mesh(new THREE.PlaneGeometry(3, 80), paveMat);
          pave.rotation.x = -Math.PI / 2;
          pave.position.set(x + sgn * 5.65, 0.02, 0);
          self.add(pave);
        });
        // Dashed centre line.
        for (let z = -38; z < 38; z += 6) {
          const line = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 3), lineMat);
          line.rotation.x = -Math.PI / 2;
          line.position.set(x, 0.012, z);
          self.add(line);
        }
      }

      function roadAlongX(z) {
        // East-west road at world z.
        const r = new THREE.Mesh(new THREE.PlaneGeometry(80, 8), asphalt);
        r.rotation.x = -Math.PI / 2;
        r.position.set(0, 0.005, z);
        r.receiveShadow = true;
        self.add(r);
        [-1, 1].forEach(function(sgn) {
          const kerb = new THREE.Mesh(new THREE.BoxGeometry(80, 0.18, 0.3), kerbMat);
          kerb.position.set(0, 0.09, z + sgn * 4.15);
          self.add(kerb);
          self.solid(kerb, [-40, 0, z + sgn * 4.15 - 0.15], [40, 0.18, z + sgn * 4.15 + 0.15]);
          const pave = new THREE.Mesh(new THREE.PlaneGeometry(80, 3), paveMat);
          pave.rotation.x = -Math.PI / 2;
          pave.position.set(0, 0.02, z + sgn * 5.65);
          self.add(pave);
        });
        for (let x = -38; x < 38; x += 6) {
          const line = new THREE.Mesh(new THREE.PlaneGeometry(3, 0.2), lineMat);
          line.rotation.x = -Math.PI / 2;
          line.position.set(x, 0.012, z);
          self.add(line);
        }
      }

      roadAlongZ(-20);
      roadAlongZ(20);
      roadAlongX(-40);
      roadAlongX(40);

      // Zebra crossings at each junction.
      [[-20, -40], [-20, 40], [20, -40], [20, 40]].forEach(function(j) {
        for (let i = -3; i <= 3; i++) {
          const stripe = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 3), zebraMat);
          stripe.rotation.x = -Math.PI / 2;
          stripe.position.set(j[0] + i * 0.8, 0.013, j[1]);
          self.add(stripe);
        }
      });

      // Street lamps: a pole, an arm, a housing and a real PointLight.
      const poleMat = this.mat('town_pole', 32, 'metalPanel', 0x3a3a40, [1, 2]);
      [-20, 20].forEach(function(x) {
        [-24, -8, 8, 24].forEach(function(z) {
          const g = new THREE.Group();
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 4.2, 8), poleMat);
          pole.position.y = 2.1;
          g.add(pole);
          const arm = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.08, 0.08), poleMat);
          arm.position.set(0.5, 4.16, 0);
          g.add(arm);
          const housing = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.14, 0.28), poleMat);
          housing.position.set(1.0, 4.1, 0);
          g.add(housing);
          const lamp = new THREE.Mesh(
            new THREE.BoxGeometry(0.4, 0.06, 0.22),
            new THREE.MeshBasicMaterial({ color: 0xffe9b0 })
          );
          lamp.position.set(1.0, 4.0, 0);
          g.add(lamp);
          g.position.set(x, 0, z);
          self.add(g);
          // Trunk-only collision: the arm and housing reach ~1 m sideways, and
          // a group-wide box would put an invisible wall across the pavement.
          self.solid(g, [x - 0.2, 0, z - 0.2], [x + 0.2, 4.2, z + 0.2]);
          const light = new THREE.PointLight(0xffd9a0, 0.8, 14, 2);
          light.position.set(x + 1.0, 4.0, z);
          self.light(light);
        });
      });
      // Lamps on the ring road too.
      [-40, 40].forEach(function(z) {
        [-16, -8, 0, 8, 16].forEach(function(x) {
          const g = new THREE.Group();
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 4.2, 8), poleMat);
          pole.position.y = 2.1;
          g.add(pole);
          g.position.set(x, 0, z);
          self.add(g);
          self.solid(g, [x - 0.2, 0, z - 0.2], [x + 0.2, 4.2, z + 0.2]);
          const light = new THREE.PointLight(0xffd9a0, 0.8, 14, 2);
          light.position.set(x, 4.0, z);
          self.light(light);
        });
      });
    },


    // ================================================================
    // generic civic building
    // ================================================================

    /**
     * One civic building: school, hospital, police, fire.
     *
     * `opts`:
     *   name, x, z, w, h, d, color, wallType, roof ('flat'|'gable'), roofColor,
     *   sign, signColor, doorColor, interior, interiorStyle, fireEscape, loot,
     *   face (which way the door faces: 1 = +Z, -1 = -Z), rot
     */
    buildCivic: function(opts) {
      const self = this;
      const w = opts.w, h = opts.h, d = opts.d;
      const group = new THREE.Group();

      // Repeat derived from the wall's real size: a brick course should stay
      // ~0.6 m tall whether the building is a shop or a 16 m school.
      const wallMat = this.matSized(
        'civic_' + opts.name, 128, opts.wallType || 'concrete', opts.color, w, h, 1.6
      );

      // --- Shell --------------------------------------------------------
      const shell = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
      shell.position.y = h / 2;
      shell.castShadow = true;
      shell.receiveShadow = true;
      group.add(shell);

      // --- Roof ---------------------------------------------------------
      let ridge = h;
      if (opts.roof === 'flat') {
        const parapet = new THREE.Mesh(
          new THREE.BoxGeometry(w + 0.2, 0.4, d + 0.2),
          this.matSized('civic_parapet', 64, 'concrete', 0x333338, w, 0.4, 1.0)
        );
        parapet.position.y = h + 0.2;
        group.add(parapet);
        const plant = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.7, 1.4), this.flat(0x4a4a52));
        plant.position.set(w * 0.22, h + 0.75, -d * 0.15);
        group.add(plant);
        ridge = h + 0.4;
      } else if (opts.roof === 'gable') {
        // Pitched roof: two tilted slabs forming a ridge.
        ridge = h + d * 0.26;
        [-1, 1].forEach(function(sgn) {
          const slope = new THREE.Mesh(
            new THREE.BoxGeometry(w + 0.3, 0.18, d * 0.62),
            self.matSized('civic_roof', 64, 'woodPlank', opts.roofColor || 0x4a2a1a, w, d * 0.62, 1.2)
          );
          slope.position.set(0, h + d * 0.26, sgn * d * 0.26);
          slope.rotation.x = sgn * 0.72;
          group.add(slope);
        });
      }

      group.position.set(opts.x, 0, opts.z);
      group.rotation.y = opts.rot || 0;
      this._track(group);
      this.scene.add(group);
      group.userData.collider = true;
      group.userData.civic = opts.name;

      // --- Solid collider, from the shell's WORLD bounds ----------------
      // The shell mesh only, never the whole group: the group also holds the
      // parapet, the rooftop plant and the door leaf, all of which reach past
      // the wall. A group-wide box is the invisible skirt that stopped the
      // player walking up to a wall.
      const geom = this.registerBuildingSolid(group, shell, 1.5, 2.4);

      // A pitched roof is walkable, so it gets a collider of its own that
      // starts at the wall top rather than at ground level. Without this the
      // roof is solid air.
      if (opts.roof === 'gable') {
        this.solid(group,
          [geom.bounds.min.x - 0.15, geom.top, geom.bounds.min.z - 0.2],
          [geom.bounds.max.x + 0.15, ridge, geom.bounds.max.z + 0.2]);
      }
      this.climb(group, h);   // you can get on the roof

      // --- Windows ------------------------------------------------------
      const winY = 1.1;
      const winCount = Math.max(2, Math.floor(w / 3));
      for (let i = 0; i < winCount; i++) {
        const wx = -w / 2 + (w / winCount) * (i + 0.5);
        // Skip the window that would sit on the door.
        if (Math.abs(wx) < 1.4) continue;
        const win = new THREE.Mesh(
          new THREE.BoxGeometry(w / winCount - 0.5, 1.3, 0.1),
          new THREE.MeshPhongMaterial({
            color: 0x1a2a33, transparent: true, opacity: 0.45,
            shininess: 90, specular: 0x8899aa, side: THREE.DoubleSide,
          })
        );
        win.position.set(wx, winY + 0.9, d / 2 + 0.02);
        group.add(win);
        const frame = new THREE.Mesh(
          new THREE.BoxGeometry(w / winCount - 0.35, 1.45, 0.06),
          this.flat(0x3a3a42)
        );
        frame.position.set(wx, winY + 0.9, d / 2 - 0.01);
        group.add(frame);
        // Mullions
        const mull = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.3, 0.07), this.flat(0x2a2a30));
        mull.position.set(wx, winY + 0.9, d / 2 + 0.03);
        group.add(mull);
      }

      // --- Entrance: porch, frame, door --------------------------------
      const faceSign = opts.face || 1;
      const doorW = 1.5, doorH = 2.4;
      const doorZ = faceSign * (d / 2);

      // Jambs and header around the doorway.
      const pierW = (w - doorW) / 2;
      [-1, 1].forEach(function(sgn) {
        if (pierW <= 0.05) return;
        const jamb = new THREE.Mesh(new THREE.BoxGeometry(pierW, doorH, 0.2), this.flat(0x4a4a52));
        jamb.position.set(sgn * (doorW / 2 + pierW / 2), doorH / 2, doorZ);
        group.add(jamb);
      }.bind(this));
      const head = new THREE.Mesh(new THREE.BoxGeometry(doorW, h - doorH, 0.2), this.flat(0x4a4a52));
      head.position.set(0, doorH + (h - doorH) / 2, doorZ);
      group.add(head);

      // Steps up to the door — decorative, and NOT part of the wall collider.
      const step = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.25, 0.7), this.flat(0x5a5a5e));
      step.position.set(0, 0.125, doorZ + faceSign * 0.35);
      group.add(step);
      this.climb(step, 0.25);

      // The door leaf, hinged at the jamb. Its own collider, tagged so the
      // swing retires it.
      const pivot = new THREE.Group();
      pivot.position.set(-doorW / 2, 0, doorZ);
      const leaf = new THREE.Mesh(
        new THREE.BoxGeometry(doorW, doorH, 0.12),
        this.mat('civic_door_' + opts.name, 32, 'door', opts.doorColor || 0x4a3020, [1, 1])
      );
      leaf.position.set(doorW / 2, doorH / 2, 0);
      pivot.add(leaf);
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.12), this.flat(0xbba944));
      handle.position.set(doorW - 0.25, doorH / 2, 0.1);
      pivot.add(handle);
      group.add(pivot);
      this.addDoor(pivot, opts.name.toUpperCase());

      // Name sign above the door.
      this.buildSign(group, 0, 3.2, doorZ + faceSign * 0.12, w * 0.55, 0.6,
                     opts.sign || opts.name.toUpperCase(), opts.signColor || 0xdddddd);

      // --- Fire escape --------------------------------------------------
      if (opts.fireEscape) this.buildFireEscape(group, w, h, d);

      // --- Interior + loot ----------------------------------------------
      if (opts.interior) {
        const inner = this.buildCivicInterior(group, w, h, d, opts);
        if (inner) this.interiors.push({ group: group, inner: inner, name: opts.name, style: opts.interiorStyle });
        (opts.loot || []).forEach(function(l) {
          self.addItem(opts.x + l.x, 0.5, opts.z + l.z, l.type, l.amount, l.color);
        });
      }
      return group;
    },

    /** A climbable fire escape up the side of a civic building. */
    buildFireEscape: function(group, w, h, d) {
      const steel = this.flat(0x4a4a52);
      const landings = Math.floor(h / 3);
      for (let i = 0; i < landings; i++) {
        const y = 2.4 + i * 3;
        if (y > h - 0.5) break;
        // Landing platform on the outside of the east wall.
        const platform = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.08, 1.0), steel);
        platform.position.set(w / 2 + 0.7, y, 0);
        group.add(platform);
        this.climb(platform, y);
        // Railing
        [-0.5, 0.5].forEach(function(sgn) {
          const rail = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.05, 0.05), steel);
          rail.position.set(w / 2 + 0.7, y + 0.9, sgn);
          group.add(rail);
          this.climb(rail, y + 0.9);
        }.bind(this));
        for (let j = -1; j <= 1; j++) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.9, 0.06), steel);
          post.position.set(w / 2 + 0.7, y + 0.45, j * 0.5);
          group.add(post);
        }
        // Ladder between landings.
        const rungCount = 6;
        for (let r = 0; r < rungCount; r++) {
          const rung = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.05, 0.05), steel);
          rung.position.set(w / 2 + 0.7, y - 0.25 - r * 0.42, 0);
          group.add(rung);
          this.climb(rung, y - 0.25 - r * 0.42);
        }
        // Rails up the side
        [-0.2, 0.2].forEach(function(sgn) {
          const sideRail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 2.6, 0.05), steel);
          sideRail.position.set(w / 2 + 0.7 + sgn, y - 1.3, 0);
          group.add(sideRail);
        });
      }
    },


    // ================================================================
    // the four landmarks
    // ================================================================

    buildSchool: function() {
      const built = this.buildCivic({
        name: 'school',
        x: -35, z: -20, w: 16, h: 7, d: 12,
        color: 0x8a6a4a, wallType: 'brick', roof: 'gable', roofColor: 0x3a2a1a,
        sign: 'SCHOOL', signColor: 0x3355aa,
        doorColor: 0x4a3020, interior: true, interiorStyle: 'school',
        fireEscape: true,
        loot: [
          { x: -6, z: 4, type: 'ammo', amount: 20, color: 0x445544 },
          { x: 6, z: -4, type: 'health', amount: 25, color: 0xaa2222 },
        ],
      });
      this.buildSchoolYard(-35, -20, 16, 12);
      return built;
    },

    /** Fenced school yard with bins and a bike rack. */
    buildSchoolYard: function(cx, cz, w, d) {
      const fenceMat = this.flat(0x3a4a3a);
      const zFront = cz + d / 2 + 3;
      // Low railing fence around the front yard.
      for (let x = -w / 2 - 2; x <= w / 2 + 2; x += 1.6) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.0, 0.08), fenceMat);
        post.position.set(cx + x, 0.5, zFront);
        this.add(post);
        this.solid(post, [cx + x - 0.04, 0, zFront - 0.04], [cx + x + 0.04, 1.0, zFront + 0.04]);
        if (x < w / 2 + 2) {
          const rail = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.06, 0.05), fenceMat);
          rail.position.set(cx + x + 0.8, 0.85, zFront);
          this.add(rail);
          this.solid(rail, [cx + x, 0, zFront - 0.03], [cx + x + 1.6, 0.88, zFront + 0.03]);
          const rail2 = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.06, 0.05), fenceMat);
          rail2.position.set(cx + x + 0.8, 0.5, zFront);
          this.add(rail2);
        }
      }
      // Bins
      for (let i = 0; i < 3; i++) {
        const bin = new THREE.Mesh(
          new THREE.CylinderGeometry(0.3, 0.26, 0.85, 8),
          this.mat('school_bin', 32, 'metalPanel', 0x2a4a2a, [1, 1])
        );
        bin.position.set(cx - 5 + i * 1.2, 0.42, zFront + 1.5);
        this.add(bin);
        this.solidFrom(bin);
        this.climb(bin, 0.85);
      }
      // Bike rack with bikes
      for (let i = 0; i < 4; i++) {
        const bike = new THREE.Group();
        const frameMat = this.flat(0x333338);
        [-0.4, 0.4].forEach(function(wx) {
          const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.03, 5, 10), frameMat);
          wheel.rotation.x = Math.PI / 2;
          wheel.position.set(wx, 0.3, 0);
          bike.add(wheel);
        });
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.05, 0.05), frameMat);
        bar.position.y = 0.5;
        bike.add(bar);
        bike.position.set(cx + 4 + i * 0.9, 0, zFront + 1.2);
        bike.rotation.y = Math.PI / 2;
        this.add(bike);
      }
      this.spawnPoints.push(new THREE.Vector3(cx, 0, zFront + 2));
    },

    buildHospital: function() {
      const built = this.buildCivic({
        name: 'hospital',
        x: 35, z: -20, w: 18, h: 11, d: 14,
        color: 0xb8b8b0, wallType: 'concrete', roof: 'flat',
        sign: 'HOSPITAL', signColor: 0xcc2222,
        doorColor: 0x8899aa, interior: true, interiorStyle: 'hospital',
        fireEscape: true,
        loot: [
          { x: -7, z: 5, type: 'health', amount: 40, color: 0xaa2222 },
          { x: 7, z: -5, type: 'health', amount: 40, color: 0xaa2222 },
          { x: 0, z: 0, type: 'ammo', amount: 30, color: 0x445544 },
          { x: -5, z: -4, type: 'key', amount: 0, color: 0xaa9944 },
        ],
      });
      this.buildAmbulance(35, -20, 14);
      return built;
    },

    /** Ambulance parked in the bay outside the hospital. */
    buildAmbulance: function(cx, cz, d) {
      const white = this.flat(0xdddddd);
      const amb = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(2.3, 2.0, 5.2), white);
      body.position.y = 1.3;
      amb.add(body);
      const cab = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.2, 1.5), white);
      cab.position.set(0, 2.6, 1.7);
      amb.add(cab);
      const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(2.34, 0.3, 5.2),
        new THREE.MeshBasicMaterial({ color: 0xcc2222 })
      );
      stripe.position.y = 1.2;
      amb.add(stripe);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.14, 0.3),
        new THREE.MeshBasicMaterial({ color: 0x2244ff }));
      bar.position.set(0, 3.28, 1.7);
      amb.add(bar);
      [[-1.15, 1.7], [1.15, 1.7], [-1.15, -1.7], [1.15, -1.7]].forEach(function(p) {
        const wheel = new THREE.Mesh(
          new THREE.CylinderGeometry(0.42, 0.42, 0.28, 10), this.flat(0x111111)
        );
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(p[0], 0.42, p[1]);
        amb.add(wheel);
      }.bind(this));
      amb.position.set(cx, 0, cz + d / 2 + 4);
      amb.rotation.y = Math.PI;
      this.add(amb);
      this.solid(amb,
        [cx - 1.3, 0, cz + d / 2 + 4 - 2.8],
        [cx + 1.3, 3.4, cz + d / 2 + 4 + 2.8]);
      this.climb(amb, 2.3);
      this.spawnPoints.push(new THREE.Vector3(cx - 4, 0, cz + d / 2 + 6));
    },

    buildPoliceStation: function() {
      const built = this.buildCivic({
        name: 'police',
        x: 35, z: 20, w: 14, h: 8, d: 11,
        color: 0x6a7a8a, wallType: 'concrete', roof: 'flat',
        sign: 'POLICE', signColor: 0x2244aa,
        doorColor: 0x3a3a44, interior: true, interiorStyle: 'police',
        loot: [
          { x: -5, z: 4, type: 'ammo', amount: 30, color: 0x445544 },
          { x: 5, z: -4, type: 'health', amount: 20, color: 0xaa2222 },
        ],
      });
      this.buildCruiser(35, 20, 11);
      return built;
    },

    /** Police cruiser with a light bar. */
    buildCruiser: function(cx, cz, d) {
      const car = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.7, 4.4), this.flat(0x1a2a4a));
      body.position.y = 0.75;
      car.add(body);
      const cab = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.6, 2.2), this.flat(0x1a2a4a));
      cab.position.set(0, 1.4, -0.2);
      car.add(cab);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.12, 0.24),
        new THREE.MeshBasicMaterial({ color: 0xcc2222 }));
      bar.position.set(0, 1.76, -0.2);
      car.add(bar);
      [[-1.05, 1.5], [1.05, 1.5], [-1.05, -1.5], [1.05, -1.5]].forEach(function(p) {
        const wheel = new THREE.Mesh(
          new THREE.CylinderGeometry(0.38, 0.38, 0.26, 10), this.flat(0x111111)
        );
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(p[0], 0.38, p[1]);
        car.add(wheel);
      }.bind(this));
      car.position.set(cx + 4, 0, cz + d / 2 + 5);
      this.add(car);
      this.solid(car,
        [cx + 4 - 1.2, 0, cz + d / 2 + 5 - 2.4],
        [cx + 4 + 1.2, 1.9, cz + d / 2 + 5 + 2.4]);
      this.climb(car, 1.15);
      this.spawnPoints.push(new THREE.Vector3(cx + 4, 0, cz + d / 2 + 8));
    },

    buildFireStation: function() {
      const built = this.buildCivic({
        name: 'fire',
        x: -35, z: 20, w: 16, h: 8, d: 12,
        color: 0x9a3a2a, wallType: 'brick', roof: 'gable', roofColor: 0x4a1a1a,
        sign: 'FIRE', signColor: 0xddcc22,
        doorColor: 0x5a2a20, interior: true, interiorStyle: 'fire',
        loot: [
          { x: -6, z: 5, type: 'health', amount: 30, color: 0xaa2222 },
          { x: 6, z: 0, type: 'ammo', amount: 20, color: 0x445544 },
        ],
      });
      this.buildFireEngine(-35, 20, 12);
      this.buildLadderTruck(-35 + 8, 20, 12);
      return built;
    },

    /** Fire engine in the bay — climbable roof, hose reel, lockers, pole. */
    buildFireEngine: function(cx, cz, d) {
      const red = this.flat(0xaa2222);
      const eng = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.4, 6.4), red);
      body.position.y = 1.1;
      eng.add(body);
      const cab = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.4, 1.6), red);
      cab.position.set(0, 1.6, 2.6);
      eng.add(cab);
      const winGlass = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.7, 0.1),
        new THREE.MeshPhongMaterial({ color: 0x1a2a33, transparent: true, opacity: 0.5 }));
      winGlass.position.set(0, 1.8, 3.42);
      eng.add(winGlass);
      [[-1.35, 2.2], [1.35, 2.2], [-1.35, -2.2], [1.35, -2.2]].forEach(function(p) {
        const wheel = new THREE.Mesh(
          new THREE.CylinderGeometry(0.5, 0.5, 0.3, 10), this.flat(0x111111)
        );
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(p[0], 0.5, p[1]);
        eng.add(wheel);
      }.bind(this));
      // Ladder on the roof — climbable.
      const ladder = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.06, 5.0), this.flat(0xbba944));
      ladder.position.set(0, 1.86, 0);
      eng.add(ladder);
      this.climb(ladder, 1.9);
      eng.position.set(cx - 4, 0, cz + d / 2 + 5);
      this.add(eng);
      this.solid(eng,
        [cx - 4 - 1.5, 0, cz + d / 2 + 5 - 3.4],
        [cx - 4 + 1.5, 2.5, cz + d / 2 + 5 + 3.4]);
      this.climb(eng, 1.9);

      // Hose reel, lockers and the traditional pole inside the bay.
      const reel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.4, 0.4, 1.0, 10),
        this.mat('fire_reel', 32, 'metal', 0xcc4422, [1, 1])
      );
      reel.position.set(cx + 5, 0.5, cz + d / 2 + 2);
      this.add(reel);
      this.solidFrom(reel);
      this.climb(reel, 1.0);

      for (let i = 0; i < 4; i++) {
        const locker = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.8, 0.5),
          this.mat('fire_locker', 32, 'metalPanel', 0x3a4a5a, [1, 1]));
        locker.position.set(cx + 2 + i * 0.6, 0.9, cz - d / 2 + 1);
        this.add(locker);
        this.solidFrom(locker);
        this.climb(locker, 1.8);
        const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6),
          this.flat(0xddcc22));
        helmet.position.set(cx + 2 + i * 0.6, 1.95, cz - d / 2 + 1);
        this.add(helmet);
      }
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 4.0, 8),
        this.flat(0xbba944));
      pole.position.set(cx + 5, 2.0, cz - d / 2 + 1);
      this.add(pole);
      this.climb(pole, 4.0);
      this.spawnPoints.push(new THREE.Vector3(cx, 0, cz + d / 2 + 9));
    },

    /** Ladder truck whose roof ladder is climbable. */
    buildLadderTruck: function(cx, cz, d) {
      const truck = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(2.5, 1.6, 7.0), this.flat(0xcc4422));
      body.position.y = 1.3;
      truck.add(body);
      const cab = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.2, 1.5), this.flat(0xcc4422));
      cab.position.set(0, 2.2, 3.0);
      truck.add(cab);
      [[-1.3, 2.6], [1.3, 2.6], [-1.3, -2.6], [1.3, -2.6]].forEach(function(p) {
        const wheel = new THREE.Mesh(
          new THREE.CylinderGeometry(0.5, 0.5, 0.3, 10), this.flat(0x111111)
        );
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(p[0], 0.5, p[1]);
        truck.add(wheel);
      }.bind(this));
      // Roof ladder: three rungs, each its own platform.
      for (let i = 0; i < 3; i++) {
        const rung = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.06, 6.0), this.flat(0xbba944));
        rung.position.set(0, 2.2 + i * 0.4, 0);
        truck.add(rung);
        this.climb(rung, 2.24 + i * 0.4);
      }
      truck.position.set(cx + 5, 0, cz + d / 2 + 5);
      this.add(truck);
      this.solid(truck,
        [cx + 5 - 1.5, 0, cz + d / 2 + 5 - 3.8],
        [cx + 5 + 1.5, 3.32, cz + d / 2 + 5 + 3.8]);
      this.climb(truck, 3.32);
      this.spawnPoints.push(new THREE.Vector3(cx + 5, 0, cz + d / 2 + 10));
    },


    // ================================================================
    // park + playground
    // ================================================================

    buildPark: function() {
      const self = this;
      // The south-west block: a grass rectangle with crossing paths, a pond,
      // trees, benches, flowerbeds and bins.
      const px = -20, pz = 0;   // block centre
      const pw = 36, pd = 36;   // block size

      const grass = this.matSized('park_grass', 64, 'grass', 0x2e4a24, pw, pd, 1.5);
      const g = new THREE.Mesh(new THREE.PlaneGeometry(pw, pd), grass);
      g.rotation.x = -Math.PI / 2;
      g.position.set(px, 0.004, pz);
      g.receiveShadow = true;
      this.add(g);

      // Crossing paths.
      const pathMat = this.matSized('park_path', 64, 'concrete', 0x6a5f4e, pw, 2.2, 1.0);
      [[0, 'x'], [0, 'z']].forEach(function(p) {
        const path = new THREE.Mesh(
          p[1] === 'x' ? new THREE.PlaneGeometry(pw, 2.2) : new THREE.PlaneGeometry(2.2, pd),
          pathMat
        );
        path.rotation.x = -Math.PI / 2;
        path.position.set(px, 0.008, pz);
        this.add(path);
      }.bind(this));

      // Pond with a stone rim, and ducks.
      const rimMat = this.flat(0x6a6a60);
      const pondX = px - 9, pondZ = pz + 9;
      for (let a = 0; a < 16; a++) {
        const ang = (a / 16) * Math.PI * 2;
        const stone = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.3, 0.5), rimMat);
        stone.position.set(pondX + Math.cos(ang) * 2.6, 0.15, pondZ + Math.sin(ang) * 2.6);
        this.add(stone);
        this.solidFrom(stone);
      }
      const water = new THREE.Mesh(
        new THREE.CircleGeometry(2.5, 16),
        new THREE.MeshLambertMaterial({ color: 0x1a3a4a, flatShading: true })
      );
      water.rotation.x = -Math.PI / 2;
      water.position.set(pondX, 0.02, pondZ);
      this.add(water);
      for (let i = 0; i < 3; i++) {
        const duck = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.15, 0.4), this.flat(0xccaa33));
        duck.position.set(pondX + (Math.random() - 0.5) * 2, 0.1, pondZ + (Math.random() - 0.5) * 2);
        this.add(duck);
      }

      // Trees. The trunk is the collider, never the canopy.
      const trees = [
        { x: px - 12, z: pz - 12, s: 1.0 }, { x: px - 6, z: pz - 14, s: 1.2 },
        { x: px + 6, z: pz - 12, s: 0.9 },  { x: px + 12, z: pz - 10, s: 1.1 },
        { x: px - 14, z: pz + 4, s: 1.3 },  { x: px + 13, z: pz + 6, s: 1.0 },
        { x: px - 4, z: pz + 14, s: 1.1 },  { x: px + 5, z: pz + 14, s: 0.95 },
      ];
      trees.forEach(function(t) {
        const tree = new THREE.Group();
        const trunk = new THREE.Mesh(
          new THREE.CylinderGeometry(0.18 * t.s, 0.26 * t.s, 2.4 * t.s, 8),
          this.mat('park_trunk', 32, 'woodPlank', 0x5a4030, [1, 2])
        );
        trunk.position.y = 1.2 * t.s;
        tree.add(trunk);
        // Canopy: three spheres so it reads as foliage, not a ball.
        const leafMat = this.flat(0x2e5a2a);
        [[0, 3.0 * t.s, 0, 1.4 * t.s], [0.9 * t.s, 2.5 * t.s, 0.2 * t.s, 1.0 * t.s],
         [-0.8 * t.s, 2.6 * t.s, -0.3 * t.s, 1.1 * t.s]].forEach(function(c) {
          const blob = new THREE.Mesh(new THREE.SphereGeometry(c[3], 8, 6), leafMat);
          blob.position.set(c[0], c[1], c[2]);
          tree.add(blob);
        });
        tree.position.set(t.x, 0, t.z);
        this.add(tree);
        // TRUNK-ONLY collision. Measuring the whole group would give the canopy
        // (a ~3 m sphere) a collider, leaving an invisible 3 m wall around every
        // tree that the player cannot walk past.
        this.solid(tree,
          [t.x - 0.2 * t.s, 0, t.z - 0.2 * t.s],
          [t.x + 0.2 * t.s, 2.4 * t.s, t.z + 0.2 * t.s]);
        // Low branches are climbable — a way onto the canopy.
        this.climb(tree, 2.4 * t.s);
      }.bind(this));

      // Benches, flowerbeds, bins.
      [[-14, -6], [-6, 8], [10, -8], [12, 10]].forEach(function(b) {
        const bench = new THREE.Group();
        const wood = this.mat('park_bench', 32, 'woodPlank', 0x6b4423, [1, 1]);
        const seat = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.08, 0.5), wood);
        seat.position.y = 0.5;
        bench.add(seat);
        const back = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.4, 0.06), wood);
        back.position.set(0, 0.7, -0.22);
        bench.add(back);
        [-0.7, 0.7].forEach(function(lx) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.5, 0.4), this.flat(0x3a3a40));
          leg.position.set(lx, 0.25, 0);
          bench.add(leg);
        }.bind(this));
        bench.position.set(px + b[0], 0, pz + b[1]);
        this.add(bench);
        this.solidFrom(bench);
        this.climb(bench, 0.54);
      }.bind(this));

      for (let i = 0; i < 4; i++) {
        const bed = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.4, 0.8), this.flat(0x4a3a2a));
        bed.position.set(px - 12 + i * 1.5, 0.2, pz - 4);
        this.add(bed);
        this.solidFrom(bed);
        this.climb(bed, 0.4);
        // Flowers
        for (let f = 0; f < 5; f++) {
          const flower = new THREE.Mesh(
            new THREE.SphereGeometry(0.08, 6, 4),
            this.flat([0xcc4444, 0xcccc44, 0xcc88cc][f % 3])
          );
          flower.position.set(px - 12 + i * 1.5 - 0.8 + f * 0.4, 0.45, pz - 4);
          this.add(flower);
        }
      }

      for (let i = 0; i < 3; i++) {
        const bin = new THREE.Mesh(
          new THREE.CylinderGeometry(0.32, 0.28, 0.9, 8),
          this.mat('park_bin', 32, 'metalPanel', 0x2a3a2a, [1, 1])
        );
        bin.position.set(px + 10, 0.45, pz - 8 + i * 2);
        this.add(bin);
        this.solidFrom(bin);
        this.climb(bin, 0.9);
      }

      // A park entrance trigger.
      const parkTrigger = this.sm.createTrigger(
        { minX: px - 18, maxX: px + 18, minZ: pz - 18, maxZ: pz + 18 },
        function() {
          console.log('[PSX] Entered the park');
        },
        function() {
          console.log('[PSX] Left the park');
        }
      );
      this.triggers.push(parkTrigger);
      this.sm.triggerVolumes.push(parkTrigger);
      this._registered.triggers.push(parkTrigger);
      this.spawnPoints.push(new THREE.Vector3(px, 0, pz - 14));
    },

    buildPlayground: function() {
      const self = this;
      const px = 20, pz = 0;

      // Swing frame.
      const swingMat = this.flat(0xcc4422);
      [[-2, -1.5], [2, -1.5], [-2, 1.5], [2, 1.5]].forEach(function(p) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.6, 0.12), swingMat);
        leg.position.set(px + p[0], 1.3, pz + p[1]);
        this.add(leg);
        this.solidFrom(leg);
        this.climb(leg, 2.6);
      }.bind(this));
      const topBar = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.12, 0.12), swingMat);
      topBar.position.set(px, 2.6, pz - 1.5);
      this.add(topBar);
      this.climb(topBar, 2.6);
      for (let i = -1; i <= 1; i += 2) {
        const rope = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.6, 0.04), this.flat(0x3a3a40));
        rope.position.set(px + i * 0.8, 1.8, pz - 1.5);
        this.add(rope);
        const seat = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.06, 0.25), this.flat(0x3a3a40));
        seat.position.set(px + i * 0.8, 1.0, pz - 1.5);
        this.add(seat);
        this.solidFrom(seat);
        this.climb(seat, 1.03);
      }

      // Slide with rails.
      const slideMat = this.flat(0xccaa33);
      const slideDeck = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.1, 1.2), slideMat);
      slideDeck.position.set(px + 6, 1.4, pz - 2);
      this.add(slideDeck);
      this.solidFrom(slideDeck);
      this.climb(slideDeck, 1.45);
      // Ladder up to the deck.
      for (let i = 0; i < 5; i++) {
        const rung = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.05, 0.05), slideMat);
        rung.position.set(px + 6, 0.3 + i * 0.28, pz - 1.3);
        this.add(rung);
        this.climb(rung, 0.33 + i * 0.28);
      }
      // The chute, tilted.
      const chute = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.06, 3.0), slideMat);
      chute.position.set(px + 6, 0.8, pz + 0.6);
      chute.rotation.x = 0.45;
      this.add(chute);
      this.solid(chute,
        [px + 6 - 0.5, 0, pz - 0.9], [px + 6 + 0.5, 1.6, pz + 2.1]);
      this.climb(chute, 0.85);
      // Rails on the chute.
      [-0.45, 0.45].forEach(function(sgn) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.5, 3.0), slideMat);
        rail.position.set(px + 6 + sgn, 1.1, pz + 0.6);
        rail.rotation.x = 0.45;
        this.add(rail);
      }.bind(this));

      // Seesaw.
      const plank = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.12, 0.4), slideMat);
      plank.position.set(px - 6, 0.6, pz);
      plank.rotation.z = 0.12;
      this.add(plank);
      this.solidFrom(plank);
      this.climb(plank, 0.68);
      const fulcrum = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.6, 0.4), this.flat(0x3a3a40));
      fulcrum.position.set(px - 6, 0.3, pz);
      this.add(fulcrum);

      // Roundabout.
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 0.16, 12), slideMat);
      disc.position.set(px, 0.48, pz + 4);
      this.add(disc);
      this.solidFrom(disc);
      this.climb(disc, 0.56);
      for (let i = 0; i < 4; i++) {
        const ang = (i / 4) * Math.PI * 2;
        const grip = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.5, 0.08), this.flat(0x3a3a40));
        grip.position.set(px + Math.cos(ang) * 1.1, 0.75, pz + 4 + Math.sin(ang) * 1.1);
        this.add(grip);
      }

      // Three-level climbing frame — each level its own platform.
      for (let lvl = 0; lvl < 3; lvl++) {
        const y = 0.86 + lvl * 0.9;
        // Frame posts
        [[-2, -2], [2, -2], [-2, 2], [2, 2]].forEach(function(p) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.9, 0.1), swingMat);
          post.position.set(px - 12 + p[0], y + 0.45, pz + p[1]);
          this.add(post);
        }.bind(this));
        // Deck
        const deck = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.1, 4.2), slideMat);
        deck.position.set(px - 12, y, pz);
        this.add(deck);
        this.solidFrom(deck);
        this.climb(deck, y + 0.05);
        // Rung to the next level
        if (lvl < 2) {
          const rung = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.05, 0.05), slideMat);
          rung.position.set(px - 12 + 2.1, y + 0.45, pz + 2.1);
          this.add(rung);
          this.climb(rung, y + 0.48);
        }
      }

      // Sandbox.
      const sand = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.3, 2.4), this.flat(0x8a7a5a));
      sand.position.set(px + 8, 0.15, pz + 8);
      this.add(sand);
      this.solidFrom(sand);
      this.climb(sand, 0.3);

      this.spawnPoints.push(new THREE.Vector3(px, 0, pz - 6));
      this.spawnPoints.push(new THREE.Vector3(px - 12, 0, pz));
    },


    // ================================================================
    // shops
    // ================================================================

    buildShops: function() {
      const self = this;
      // Eight shops along the avenue, four on each side, facing the road.
      const shops = [
        { name: 'GENERAL STORE', x: -12, z: 7.5,  rot: 0,      color: 0x4a6a8a, item: 'ammo',   amount: 20 },
        { name: 'PHARMACY',      x: -6,  z: 7.5,  rot: 0,      color: 0x8a4a6a, item: 'health', amount: 25 },
        { name: 'GUN SHOP',      x: 6,   z: 7.5,  rot: 0,      color: 0x6a4a3a, item: 'ammo',   amount: 30 },
        { name: 'HARDWARE',      x: 12,  z: 7.5,  rot: 0,      color: 0x5a5a4a, item: 'ammo',   amount: 15 },
        { name: 'DINER',         x: -12, z: -7.5, rot: Math.PI, color: 0x8a6a3a, item: 'health', amount: 20 },
        { name: 'BOOKS',         x: -6,  z: -7.5, rot: Math.PI, color: 0x3a5a4a, item: 'ammo',   amount: 10 },
        { name: 'CLOTHES',       x: 6,   z: -7.5, rot: Math.PI, color: 0x5a3a6a, item: 'health', amount: 15 },
        { name: 'PETROL',        x: 12,  z: -7.5, rot: Math.PI, color: 0x4a4a5a, item: 'ammo',   amount: 25 },
      ];

      shops.forEach(function(s) {
        const w = 5, h = 4, d = 6;
        const group = new THREE.Group();
        group.position.set(s.x, 0, s.z);
        group.rotation.y = s.rot;
        this._track(group);
        this.scene.add(group);
        group.userData.collider = true;
        group.userData.shop = s.name;

        // --- Shell ------------------------------------------------------
        const wallMat = this.matSized('shop_' + s.name, 64, 'brick', s.color, w, h, 1.0);
        const shell = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
        shell.position.y = h / 2;
        shell.castShadow = true;
        group.add(shell);

        // Parapet.
        const parapet = new THREE.Mesh(
          new THREE.BoxGeometry(w + 0.2, 0.3, d + 0.2),
          this.matSized('shop_parapet', 32, 'concrete', 0x38383e, w, 0.3, 0.8)
        );
        parapet.position.y = h + 0.15;
        group.add(parapet);

        // --- Shopfront window + awning ----------------------------------
        const glassMat = new THREE.MeshPhongMaterial({
          color: 0x1a2a33, transparent: true, opacity: 0.4,
          shininess: 90, specular: 0x8899aa, side: THREE.DoubleSide,
        });
        const shopfront = new THREE.Mesh(new THREE.BoxGeometry(w - 1.6, 1.8, 0.08), glassMat);
        shopfront.position.set(0, 1.2, d / 2 + 0.02);
        group.add(shopfront);
        // Awning — striped, and NOT part of the collider.
        const awning = new THREE.Group();
        for (let i = 0; i < 6; i++) {
          const stripe = new THREE.Mesh(
            new THREE.BoxGeometry(w / 6, 0.06, 1.4),
            this.flat(i % 2 ? 0xcc4444 : 0xcccccc)
          );
          stripe.position.set(-w / 2 + (w / 6) * (i + 0.5), 0, 0.7);
          stripe.rotation.x = -0.35;
          awning.add(stripe);
        }
        awning.position.set(0, 2.5, d / 2 + 0.3);
        group.add(awning);
        // Awning rods.
        [-w / 2, 0, w / 2].forEach(function(rx) {
          const rod = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.2, 0.05), this.flat(0x3a3a40));
          rod.position.set(rx, 3.0, d / 2 + 1.1);
          group.add(rod);
        }.bind(this));

        // --- Entrance ---------------------------------------------------
        const doorW = 1.1, doorH = 2.2;
        const pivot = new THREE.Group();
        pivot.position.set(-doorW / 2, 0, d / 2);
        const leaf = new THREE.Mesh(
          new THREE.BoxGeometry(doorW, doorH, 0.1),
          this.mat('shop_door_' + s.name, 32, 'door', 0x4a6a7a, [1, 1])
        );
        leaf.position.set(doorW / 2, doorH / 2, 0);
        pivot.add(leaf);
        group.add(pivot);
        this.addDoor(pivot, s.name);

        // Steps.
        const step = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.22, 0.5), this.flat(0x5a5a5e));
        step.position.set(0, 0.11, d / 2 + 0.25);
        group.add(step);
        this.climb(step, 0.22);

        // --- Solid collider from the shell's WORLD bounds ---------------
        // The awning, its rods and the sign all hang outside the wall; a
        // group-wide box would put an invisible wall across the pavement.
        const geom = this.registerBuildingSolid(group, shell, doorW, doorH);
        // The parapet lip, so you can stand on the roof edge.
        this.solid(group,
          [geom.bounds.min.x - 0.05, geom.top, geom.bounds.min.z - 0.05],
          [geom.bounds.max.x + 0.05, geom.top + 0.3, geom.bounds.max.z + 0.05]);
        this.climb(group, h);

        // Name sign above the awning.
        this.buildSign(group, 0, 3.3, d / 2 + 0.12, w * 0.75, 0.45, s.name, 0xffcc44);

        // --- Interior ---------------------------------------------------
        const inner = this.buildShopInterior(group, w, h, d, s);
        this.interiors.push({ group: group, inner: inner, name: s.name, style: 'shop' });
        // The stock: a visible box behind the counter, plus the real pick-up
        // registered in the scene (see addItem for why it is not parented here).
        const stockBox = new THREE.Mesh(
          new THREE.BoxGeometry(0.3, 0.22, 0.3),
          this.flat(s.item === 'health' ? 0xaa2222 : 0x445544)
        );
        stockBox.position.set(0, 0.11, -d / 2 + 1.6);
        inner.add(stockBox);
        this.solidFrom(stockBox);
        this.climb(stockBox, 0.22);
        this.addItem(s.x, 0.5, s.z - d / 2 + 1.6, s.item, s.amount,
                     s.item === 'health' ? 0xaa2222 : 0x445544);
      }.bind(this));
    },

    /** Shop interior: shelves, a counter and a till. */
    buildShopInterior: function(group, w, h, d, s) {
      const inner = new THREE.Group();
      group.add(inner);

      const floorMat = this.matSized('shop_floor_' + s.name, 64, 'tile', 0x5a5044, w - 0.4, d - 0.4, 1.5);
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.4, d - 0.4), floorMat);
      floor.rotation.x = -Math.PI / 2;
      floor.position.y = 0.01;
      inner.add(floor);

      // Shelves along the back wall.
      for (let i = 0; i < 3; i++) {
        const shelf = new THREE.Mesh(
          new THREE.BoxGeometry(w - 1.2, 0.06, 0.4),
          this.mat('shop_shelf', 32, 'woodPlank', 0x6b4423, [1, 1])
        );
        shelf.position.set(0, 0.5 + i * 0.6, -d / 2 + 0.4);
        inner.add(shelf);
        this.solidFrom(shelf);
        this.climb(shelf, 0.53 + i * 0.6);
        // Goods on the shelf.
        for (let g = 0; g < 6; g++) {
          const good = new THREE.Mesh(
            new THREE.BoxGeometry(0.2, 0.25, 0.2),
            this.flat([0xcc4444, 0xcccc44, 0x4488cc, 0x88cc44][g % 4])
          );
          good.position.set(-(w - 1.2) / 2 + 0.3 + g * ((w - 1.2) / 6), 0.68 + i * 0.6, -d / 2 + 0.4);
          inner.add(good);
        }
      }

      // Counter.
      const counter = new THREE.Mesh(
        new THREE.BoxGeometry(2.2, 0.9, 0.7),
        this.mat('shop_counter', 32, 'woodPlank', 0x5a4030, [1, 1])
      );
      counter.position.set(0, 0.45, -0.6);
      inner.add(counter);
      this.solidFrom(counter);
      this.climb(counter, 0.9);
      // Till.
      const till = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.2, 0.3), this.flat(0x2a2a30));
      till.position.set(0.4, 1.0, -0.6);
      inner.add(till);
      return inner;
    },

    // ================================================================
    // houses
    // ================================================================

    buildHouses: function() {
      const self = this;
      // Six houses on the side streets, facing the avenue.
      const houses = [
        { x: -18, z: 18, rot: 0,        color: 0x7a5a4a, loft: true },
        { x: -18, z: 26, rot: 0,        color: 0x6a5a5a, loft: false },
        { x: -18, z: 34, rot: 0,        color: 0x8a6a5a, loft: true },
        { x: 18,  z: 18, rot: Math.PI,  color: 0x5a6a5a, loft: false },
        { x: 18,  z: 26, rot: Math.PI,  color: 0x7a6a4a, loft: true },
        { x: 18,  z: 34, rot: Math.PI,  color: 0x6a4a5a, loft: false },
      ];

      houses.forEach(function(hd, idx) {
        const w = 7, h = 6.5, d = 8;
        const group = new THREE.Group();
        group.position.set(hd.x, 0, hd.z);
        group.rotation.y = hd.rot;
        this._track(group);
        this.scene.add(group);
        group.userData.collider = true;
        group.userData.house = true;

        // --- Shell ------------------------------------------------------
        const wallMat = this.matSized('house_' + idx, 64, 'brick', hd.color, w, h, 1.2);
        const shell = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
        shell.position.y = h / 2;
        shell.castShadow = true;
        group.add(shell);

        // Gable roof, overhanging by 0.4 m on each side.
        const ridge = h + d * 0.26;
        [-1, 1].forEach(function(sgn) {
          const slope = new THREE.Mesh(
            new THREE.BoxGeometry(w + 0.8, 0.2, d * 0.62),
            this.matSized('house_roof_' + idx, 64, 'woodPlank', 0x3a2a1a, w, d * 0.62, 1.0)
          );
          slope.position.set(0, h + d * 0.26, sgn * d * 0.26);
          slope.rotation.x = sgn * 0.72;
          group.add(slope);
        }.bind(this));

        // Chimney.
        const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.6, 0.6),
          this.flat(0x5a4a44));
        chimney.position.set(w / 2 - 1.2, h + d * 0.26 + 0.8, -d / 4);
        group.add(chimney);
        this.solidFrom(chimney);

        // Mullioned windows.
        [-1, 1].forEach(function(sgn) {
          const win = new THREE.Mesh(
            new THREE.BoxGeometry(1.2, 1.3, 0.1),
            new THREE.MeshPhongMaterial({
              color: 0x1a2a33, transparent: true, opacity: 0.45,
              shininess: 90, specular: 0x8899aa, side: THREE.DoubleSide,
            })
          );
          win.position.set(sgn * (w / 2 - 1.5), 3.2, d / 2 + 0.02);
          group.add(win);
          const mull = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.3, 0.07), this.flat(0x2a2a30));
          mull.position.set(sgn * (w / 2 - 1.5), 3.2, d / 2 + 0.04);
          group.add(mull);
          // Ground floor window
          const win2 = new THREE.Mesh(
            new THREE.BoxGeometry(1.1, 1.1, 0.1),
            new THREE.MeshPhongMaterial({
              color: 0x1a2a33, transparent: true, opacity: 0.45,
              shininess: 90, specular: 0x8899aa, side: THREE.DoubleSide,
            })
          );
          win2.position.set(sgn * (w / 2 - 1.2), 1.3, d / 2 + 0.02);
          group.add(win2);
        }.bind(this));

        // --- Entrance ---------------------------------------------------
        const doorW = 1.0, doorH = 2.2;
        const pivot = new THREE.Group();
        pivot.position.set(-doorW / 2, 0, d / 2);
        const leaf = new THREE.Mesh(
          new THREE.BoxGeometry(doorW, doorH, 0.1),
          this.mat('house_door_' + idx, 32, 'door', 0x4a3020, [1, 1])
        );
        leaf.position.set(doorW / 2, doorH / 2, 0);
        pivot.add(leaf);
        group.add(pivot);

        // Porch step.
        const step = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.25, 0.6), this.flat(0x5a5a5e));
        step.position.set(0, 0.125, d / 2 + 0.3);
        group.add(step);
        this.climb(step, 0.25);

        // --- Solid collider from the shell's WORLD bounds ---------------
        // The gable roof overhangs by 0.4 m and the porch step sticks out
        // 0.6 m, neither of which should block the pavement.
        const geom = this.registerBuildingSolid(group, shell, doorW, doorH);
        // The roof, as its own box starting at the wall top.
        this.solid(group,
          [geom.bounds.min.x - 0.4, geom.top, geom.bounds.min.z - 0.4],
          [geom.bounds.max.x + 0.4, ridge, geom.bounds.max.z + 0.4]);
        this.climb(group, h);
        this.addDoor(pivot, 'House ' + (idx + 1));

        // --- Interior ---------------------------------------------------
        const inner = this.buildHouseInterior(group, w, h, d, idx, hd.loft);
        this.interiors.push({ group: group, inner: inner, name: 'house_' + idx, style: 'house' });
      }.bind(this));
    },

    /** House interior: stairs, furniture, and a loft with loot on some. */
    buildHouseInterior: function(group, w, h, d, idx, loft) {
      const inner = new THREE.Group();
      group.add(inner);

      const floorMat = this.matSized('house_floor_' + idx, 64, 'woodPlank', 0x6a4e30, w - 0.4, d - 0.4, 1.5);
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.4, d - 0.4), floorMat);
      floor.rotation.x = -Math.PI / 2;
      floor.position.y = 0.01;
      inner.add(floor);

      // Stairs up to the loft.
      for (let i = 0; i < 8; i++) {
        const stair = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.2, 0.3),
          this.mat('house_stair', 32, 'woodPlank', 0x5a4030, [1, 1]));
        stair.position.set(-w / 2 + 1.0, 0.1 + i * 0.26, -d / 2 + 1.0 + i * 0.3);
        inner.add(stair);
        this.solidFrom(stair);
        this.climb(stair, 0.2 + i * 0.26);
      }

      // Loft landing + bed.
      if (loft) {
        const landing = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 2.2),
          this.matSized('house_loft', 64, 'woodPlank', 0x6a4e30, 2.2, 2.2, 1.0));
        landing.rotation.x = -Math.PI / 2;
        landing.position.set(w / 2 - 1.8, 2.18, -d / 2 + 4.2);
        inner.add(landing);
        this.solid(landing,
          [w / 2 - 2.9, 2.16, -d / 2 + 3.1], [w / 2 - 0.7, 2.2, -d / 2 + 5.3]);
        this.climb(landing, 2.2);

        const bed = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.35, 1.8), this.flat(0x8a8a8a));
        bed.position.set(w / 2 - 1.8, 2.35, -d / 2 + 4.2);
        inner.add(bed);
        this.solidFrom(bed);
        this.climb(bed, 2.53);
        const lootTypes = ['ammo', 'health', 'ammo'];
        // A visible box on the bedside table, plus the real pick-up registered
        // in the scene (see addItem for why it is not parented here).
        const lootBox = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.2, 0.26), this.flat(0xaa9944));
        lootBox.position.set(w / 2 - 1.8 - 1.2, 2.83, -d / 2 + 4.2);
        inner.add(lootBox);
        this.solidFrom(lootBox);
        this.climb(lootBox, 2.93);
        this.addItem(group.position.x + (w / 2 - 1.8 - 1.2), 2.93, group.position.z - d / 2 + 4.2,
                     lootTypes[idx % 3], 20, 0xaa9944);
      }

      // Sofa.
      const sofa = new THREE.Group();
      const seat = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.4, 0.8), this.flat(0x6a3a4a));
      seat.position.y = 0.2;
      sofa.add(seat);
      const back = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.5, 0.15), this.flat(0x6a3a4a));
      back.position.set(0, 0.55, -0.32);
      sofa.add(back);
      sofa.position.set(0, 0, d / 2 - 1.6);
      inner.add(sofa);
      this.solidFrom(sofa);
      this.climb(sofa, 0.4);

      // Table.
      const table = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.06, 0.8),
        this.mat('house_table', 32, 'woodPlank', 0x5a4030, [1, 1]));
      table.position.set(1.4, 0.5, 0);
      inner.add(table);
      this.solidFrom(table);
      this.climb(table, 0.53);

      // Kitchen counter + fridge.
      const counter = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.85, 0.6), this.flat(0x5a5a5e));
      counter.position.set(-w / 2 + 1.0, 0.42, 1.2);
      inner.add(counter);
      this.solidFrom(counter);
      this.climb(counter, 0.85);
      const fridge = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.6, 0.6), this.flat(0xcccccc));
      fridge.position.set(-w / 2 + 0.4, 0.8, -d / 2 + 0.5);
      inner.add(fridge);
      this.solidFrom(fridge);
      this.climb(fridge, 1.6);

      return inner;
    },


    // ================================================================
    // civic interiors
    // ================================================================

    buildCivicInterior: function(group, w, h, d, opts) {
      const inner = new THREE.Group();
      group.add(inner);
      const style = opts.interiorStyle;

      const floorMat = this.matSized('civic_floor_' + opts.name, 64, 'tile', 0x5a5044, w - 0.4, d - 0.4, 2);
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.4, d - 0.4), floorMat);
      floor.rotation.x = -Math.PI / 2;
      floor.position.y = 0.01;
      inner.add(floor);

      // Large civic buildings get real, visible upper storeys. Keep a stairwell
      // along one side so the player can climb between floors instead of seeing
      // a tall empty shell. The slabs are registered as walkable platforms.
      const storeyHeight = 3.2;
      const storeys = Math.max(1, Math.floor((h - 1.0) / storeyHeight));
      for (let level = 1; level < storeys; level++) {
        const y = level * storeyHeight;
        const upperFloorMat = this.matSized('civic_floor_' + opts.name + '_L' + level, 64, 'tile', 0x62594d, w - 0.45, d - 0.45, 2);
        // Leave a stairwell opening near the right-hand wall by using two floor wings.
        const wingW = Math.max(1.5, (w - 2.2) / 2);
        const leftWing = new THREE.Mesh(new THREE.BoxGeometry(wingW, 0.16, Math.max(3, d - 0.45)), upperFloorMat);
        leftWing.position.set(-w / 2 + wingW / 2, y, 0);
        inner.add(leftWing);
        this.solidFrom(leftWing); this.climb(leftWing, y + 0.08);
        const rightWing = new THREE.Mesh(new THREE.BoxGeometry(wingW, 0.16, Math.max(3, d - 0.45)), upperFloorMat);
        rightWing.position.set(w / 2 - wingW / 2, y, 0);
        inner.add(rightWing);
        this.solidFrom(rightWing); this.climb(rightWing, y + 0.08);
        // Stair flights are broad low-step ramps, PSX-style, and climbable.
        const stair = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.22, storeyHeight * 1.65), this.mat('civic_stairs_' + opts.name, 32, 'woodPlank', 0x66503b, [1, 3]));
        stair.position.set(w / 2 - 1.35, y / 2, -d / 2 + 1.7 + (level - 1) * 1.1);
        stair.rotation.x = -Math.atan2(storeyHeight, storeyHeight * 1.65);
        inner.add(stair);
        this.solidFrom(stair); this.climb(stair, y);
      }

      if (style === 'school') {
        // Blackboard with chalk writing.
        const board = new THREE.Mesh(new THREE.BoxGeometry(4.0, 1.4, 0.08), this.flat(0x1a2a1a));
        board.position.set(0, 2.0, -d / 2 + 0.2);
        inner.add(board);
        this.solidFrom(board);
        for (let i = 0; i < 5; i++) {
          const chalk = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.04, 0.02),
            this.flat(0xdddddd));
          chalk.position.set(-1.4 + i * 0.7, 2.2 + (i % 2) * 0.2, -d / 2 + 0.26);
          inner.add(chalk);
        }
        // Teacher's desk.
        const tDesk = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.75, 0.7), this.flat(0x6b4423));
        tDesk.position.set(0, 0.37, -d / 2 + 2.0);
        inner.add(tDesk);
        this.solidFrom(tDesk);
        this.climb(tDesk, 0.75);
        // A grid of desks with chairs and books.
        for (let r = 0; r < 3; r++) {
          for (let c = 0; c < 4; c++) {
            const dx = -w / 2 + 2.5 + c * 3.0;
            const dz = -d / 2 + 4.5 + r * 2.6;
            const desk = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.7, 0.6), this.flat(0x8a6a3a));
            desk.position.set(dx, 0.35, dz);
            inner.add(desk);
            this.solidFrom(desk);
            this.climb(desk, 0.7);
            const chair = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.45, 0.5), this.flat(0x5a4030));
            chair.position.set(dx, 0.22, dz - 0.7);
            inner.add(chair);
            this.solidFrom(chair);
            this.climb(chair, 0.45);
            const book = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.06, 0.22),
              this.flat([0xcc4444, 0x4488cc, 0x88cc44][(r + c) % 3]));
            book.position.set(dx + 0.2, 0.73, dz);
            inner.add(book);
          }
        }
        // Wall clock.
        const clock = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.08, 12),
          this.flat(0xdddddd));
        clock.rotation.x = Math.PI / 2;
        clock.position.set(w / 2 - 0.4, 3.5, 0);
        inner.add(clock);
      }

      else if (style === 'hospital') {
        // Beds down both sides with privacy screens and drip stands.
        for (let i = 0; i < 4; i++) {
          [-1, 1].forEach(function(sgn) {
            const bx = sgn * (w / 2 - 1.4);
            const bz = -d / 2 + 2.5 + i * 2.8;
            const bed = new THREE.Group();
            const frame = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.5, 2.0), this.flat(0xaaaaaa));
            frame.position.y = 0.45;
            bed.add(frame);
            const mattress = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.12, 1.9), this.flat(0xdddddd));
            mattress.position.y = 0.76;
            bed.add(mattress);
            const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.1, 0.4), this.flat(0xffffff));
            pillow.position.set(0, 0.85, -0.7);
            bed.add(pillow);
            [[-0.5, -0.9], [0.5, -0.9], [-0.5, 0.9], [0.5, 0.9]].forEach(function(p) {
              const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.06, 8), this.flat(0x333333));
              wheel.rotation.z = Math.PI / 2;
              wheel.position.set(p[0], 0.1, p[1]);
              bed.add(wheel);
            }.bind(this));
            bed.position.set(bx, 0, bz);
            inner.add(bed);
            this.solidFrom(bed);
            this.climb(bed, 0.66);
            // Privacy screen.
            const screen = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.4, 1.6),
              this.flat([0x4a8a6a, 0x6a8a4a][i % 2]));
            screen.position.set(bx + sgn * -0.5, 0.7, bz);
            inner.add(screen);
            this.solidFrom(screen);
            this.climb(screen, 1.4);
            // Drip stand.
            const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.5, 6), this.flat(0xcccccc));
            stand.position.set(bx, 0.75, bz + 1.1);
            inner.add(stand);
            this.solidFrom(stand);
            this.climb(stand, 1.5);
          }.bind(this));
        }
        // Reception desk with a monitor.
        const reception = new THREE.Mesh(new THREE.BoxGeometry(4.0, 1.0, 0.7), this.flat(0x8a8a7a));
        reception.position.set(0, 0.5, -d / 2 + 2.5);
        inner.add(reception);
        this.solidFrom(reception);
        this.climb(reception, 1.0);
        const monitor = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.45, 0.06),
          new THREE.MeshBasicMaterial({ color: 0x2a4a5a }));
        monitor.position.set(0, 1.35, -d / 2 + 2.6);
        inner.add(monitor);
        // Wheelchair.
        const chair = new THREE.Group();
        const cSeat = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.06, 0.5), this.flat(0x333333));
        cSeat.position.y = 0.5;
        chair.add(cSeat);
        const cBack = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.06), this.flat(0x333333));
        cBack.position.set(0, 0.75, -0.22);
        chair.add(cBack);
        [[-0.35, 0.25], [0.35, 0.25]].forEach(function(p) {
          const w2 = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.03, 5, 10), this.flat(0x222222));
          w2.rotation.x = Math.PI / 2;
          w2.position.set(p[0], 0.25, p[1]);
          chair.add(w2);
        }.bind(this));
        chair.position.set(2.5, 0, d / 2 - 3.0);
        inner.add(chair);
        this.solidFrom(chair);
        this.climb(chair, 0.53);
      }

      else if (style === 'police') {
        // Front counter with radio and paperwork.
        const counter = new THREE.Mesh(new THREE.BoxGeometry(5.0, 1.1, 0.7), this.flat(0x5a6a7a));
        counter.position.set(0, 0.55, -d / 2 + 3.0);
        inner.add(counter);
        this.solidFrom(counter);
        this.climb(counter, 1.1);
        const radio = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.2, 0.3), this.flat(0x2a2a30));
        radio.position.set(-1.5, 1.3, -d / 2 + 3.0);
        inner.add(radio);
        for (let i = 0; i < 4; i++) {
          const paper = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.02, 0.35), this.flat(0xdddddd));
          paper.position.set(0.5 + i * 0.3, 1.17, -d / 2 + 3.0);
          inner.add(paper);
        }
        // Cell block: bars, pillars, rails and bunks.
        for (let i = 0; i < 6; i++) {
          const bar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.2, 0.08), this.flat(0x4a4a52));
          bar.position.set(-3 + i * 1.2, 1.1, -d / 2 + 6.0);
          inner.add(bar);
          this.solidFrom(bar);
          this.climb(bar, 2.2);
        }
        const railTop = new THREE.Mesh(new THREE.BoxGeometry(7.0, 0.08, 0.08), this.flat(0x4a4a52));
        railTop.position.set(0, 2.2, -d / 2 + 6.0);
        inner.add(railTop);
        this.climb(railTop, 2.24);
        for (let i = 0; i < 3; i++) {
          const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.3, h - 0.4, 0.3), this.flat(0x4a4a52));
          pillar.position.set(-4 + i * 4, (h - 0.4) / 2, -d / 2 + 7.5);
          inner.add(pillar);
          this.solidFrom(pillar);
          this.climb(pillar, h - 0.4);
        }
        for (let i = 0; i < 2; i++) {
          const bunk = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.25, 0.8), this.flat(0x6a6a5a));
          bunk.position.set(-2.5 + i * 5, 0.4, -d / 2 + 8.5);
          inner.add(bunk);
          this.solidFrom(bunk);
          this.climb(bunk, 0.53);
        }
        // Evidence board with pinned photos and red string.
        const board = new THREE.Mesh(new THREE.BoxGeometry(3.0, 1.6, 0.06), this.flat(0x3a2a1a));
        board.position.set(2.5, 2.2, -d / 2 + 8.0);
        inner.add(board);
        this.solidFrom(board);
        for (let i = 0; i < 5; i++) {
          const photo = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.3), this.flat(0xdddddd));
          photo.position.set(1.8 + (i % 3) * 0.7, 2.5 - Math.floor(i / 3) * 0.6, -d / 2 + 7.95);
          inner.add(photo);
        }
        for (let i = 0; i < 4; i++) {
          const string = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.02, 0.02),
            new THREE.MeshBasicMaterial({ color: 0xcc2222 }));
          string.position.set(2.2 + i * 0.3, 2.4 - (i % 2) * 0.3, -d / 2 + 7.96);
          string.rotation.z = 0.15 * (i % 2 ? 1 : -1);
          inner.add(string);
        }
      }

      else if (style === 'fire') {
        // The pole and lockers are outside (see buildFireEngine); inside is a
        // watch room with a board and a bench.
        const board = new THREE.Mesh(new THREE.BoxGeometry(3.0, 1.2, 0.06), this.flat(0x1a2a3a));
        board.position.set(0, 2.2, -d / 2 + 1.0);
        inner.add(board);
        this.solidFrom(board);
        for (let i = 0; i < 4; i++) {
          const note = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.35, 0.02), this.flat(0xdddddd));
          note.position.set(-1.2 + (i % 2) * 2.4, 2.5 - Math.floor(i / 2) * 0.5, -d / 2 + 0.94);
          inner.add(note);
        }
        const bench = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.08, 0.6),
          this.mat('fire_bench', 32, 'woodPlank', 0x6b4423, [1, 1]));
        bench.position.set(0, 0.5, d / 2 - 3.0);
        inner.add(bench);
        this.solidFrom(bench);
        this.climb(bench, 0.54);
        // Boots by the bench.
        for (let i = 0; i < 3; i++) {
          const boot = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.3, 0.4), this.flat(0x1a1a1a));
          boot.position.set(-1 + i * 1.0, 0.15, d / 2 - 2.2);
          inner.add(boot);
        }
      }

      return inner;
    },


    // ================================================================
    // street furniture
    // ================================================================

    buildTownProps: function() {
      // Benches, bins, hydrants, bus stops, phone boxes, post boxes, cones and
      // avenue trees along the new roads.
      const self = this;

      // Benches on the pavements.
      [[-22, 12], [-22, 28], [22, 12], [22, 28]].forEach(function(b) {
        const bench = new THREE.Group();
        const wood = this.mat('town_bench', 32, 'woodPlank', 0x6b4423, [1, 1]);
        const seat = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.08, 0.5), wood);
        seat.position.y = 0.5;
        bench.add(seat);
        const back = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.4, 0.06), wood);
        back.position.set(0, 0.7, -0.22);
        bench.add(back);
        bench.position.set(b[0], 0, b[1]);
        this.add(bench);
        this.solidFrom(bench);
        this.climb(bench, 0.54);
      }.bind(this));

      // Litter bins.
      for (let i = 0; i < 6; i++) {
        const bin = new THREE.Mesh(
          new THREE.CylinderGeometry(0.32, 0.28, 0.9, 8),
          this.mat('town_bin', 32, 'metalPanel', 0x2a3a2a, [1, 1])
        );
        const x = -22 + (i % 2) * 44;
        const z = 6 + Math.floor(i / 2) * 14;
        bin.position.set(x, 0.45, z);
        this.add(bin);
        this.solidFrom(bin);
        this.climb(bin, 0.9);
      }

      // Fire hydrants.
      [[-19, 20], [19, 20], [-19, 32], [19, 32]].forEach(function(hy) {
        const hydrant = new THREE.Mesh(
          new THREE.CylinderGeometry(0.16, 0.18, 0.7, 8),
          this.mat('town_hydrant', 32, 'metal', 0xcc4422, [1, 1])
        );
        hydrant.position.set(hy[0], 0.35, hy[1]);
        this.add(hydrant);
        this.solidFrom(hydrant);
        this.climb(hydrant, 0.7);
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6),
          this.flat(0xcc4422));
        cap.position.set(hy[0], 0.72, hy[1]);
        this.add(cap);
      }.bind(this));

      // Two bus stops with glass shelters.
      [[-20, -46], [20, -46]].forEach(function(bs) {
        const g = new THREE.Group();
        const frameMat = this.flat(0x3a3a40);
        // Posts
        [[-1.5, -1.2], [1.5, -1.2], [-1.5, 1.2], [1.5, 1.2]].forEach(function(p) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.4, 0.1), frameMat);
          post.position.set(p[0], 1.2, p[1]);
          g.add(post);
          this.solidFrom(post);
          this.climb(post, 2.4);
        }.bind(this));
        // Glass roof and back
        const roof = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.06, 2.6),
          new THREE.MeshPhongMaterial({ color: 0x1a2a33, transparent: true, opacity: 0.3 }));
        roof.position.y = 2.45;
        g.add(roof);
        this.climb(roof, 2.48);
        const back = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.6, 0.06),
          new THREE.MeshPhongMaterial({ color: 0x1a2a33, transparent: true, opacity: 0.3 }));
        back.position.set(0, 1.4, 1.2);
        g.add(back);
        this.solidFrom(back);
        // Bench inside
        const bench = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.08, 0.5), this.flat(0x5a5a5e));
        bench.position.y = 0.5;
        g.add(bench);
        this.solidFrom(bench);
        this.climb(bench, 0.54);
        // Sign
        this.buildSign(g, 0, 2.0, -1.28, 1.2, 0.4, 'BUS', 0xffffff);
        g.position.set(bs[0], 0, bs[1]);
        this.add(g);
        this.spawnPoints.push(new THREE.Vector3(bs[0], 0, bs[1] + 4));
      }.bind(this));

      // Phone boxes.
      [[-16, -8], [16, -8]].forEach(function(ph) {
        const g = new THREE.Group();
        const frameMat = this.flat(0x3a3a40);
        const body = new THREE.Mesh(new THREE.BoxGeometry(1.0, 2.3, 1.0), frameMat);
        body.position.y = 1.15;
        g.add(body);
        const glass = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.8, 0.9),
          new THREE.MeshPhongMaterial({ color: 0x2a4a5a, transparent: true, opacity: 0.45,
            shininess: 90, specular: 0x8899aa, side: THREE.DoubleSide }));
        glass.position.y = 1.15;
        g.add(glass);
        const roof = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.1, 1.1), frameMat);
        roof.position.y = 2.35;
        g.add(roof);
        this.climb(roof, 2.4);
        g.position.set(ph[0], 0, ph[1]);
        this.add(g);
        this.solid(g, [ph[0] - 0.5, 0, ph[1] - 0.5], [ph[0] + 0.5, 2.3, ph[1] + 0.5]);
      }.bind(this));

      // Post boxes.
      [[-18, 4], [18, 4], [-18, -4], [18, -4]].forEach(function(pb) {
        const box = new THREE.Mesh(
          new THREE.CylinderGeometry(0.28, 0.28, 0.9, 8),
          this.mat('town_postbox', 32, 'metal', 0xcc2222, [1, 1])
        );
        box.position.set(pb[0], 0.45, pb[1]);
        this.add(box);
        this.solidFrom(box);
        this.climb(box, 0.9);
      }.bind(this));

      // Traffic cones.
      for (let i = 0; i < 8; i++) {
        const cone = new THREE.Mesh(
          new THREE.ConeGeometry(0.22, 0.6, 8),
          this.flat(0xcc6622)
        );
        const x = -16 + i * 4;
        const z = -6 + (i % 2) * 12;
        cone.position.set(x, 0.3, z);
        this.add(cone);
        this.solidFrom(cone);
        this.climb(cone, 0.6);
      }

      // Avenue trees on the new roads — trunk-only collision.
      [-20, 20].forEach(function(x) {
        [-30, -10, 10, 30].forEach(function(z) {
          const tree = new THREE.Group();
          const trunk = new THREE.Mesh(
            new THREE.CylinderGeometry(0.2, 0.28, 2.8, 8),
            this.mat('town_trunk', 32, 'woodPlank', 0x5a4030, [1, 2])
          );
          trunk.position.y = 1.4;
          tree.add(trunk);
          const leafMat = this.flat(0x2e5a2a);
          [[0, 3.4, 0, 1.3], [0.8, 2.9, 0.2, 1.0], [-0.7, 3.0, -0.2, 1.05]].forEach(function(c) {
            const blob = new THREE.Mesh(new THREE.SphereGeometry(c[3], 8, 6), leafMat);
            blob.position.set(c[0], c[1], c[2]);
            tree.add(blob);
          });
          tree.position.set(x + (x < 0 ? -5.6 : 5.6), 0, z);
          this.add(tree);
          // Trunk-only collision, as in the park (see buildPark).
          this.solid(tree,
            [x + (x < 0 ? -5.6 : 5.6) - 0.22, 0, z - 0.22],
            [x + (x < 0 ? -5.6 : 5.6) + 0.22, 2.8, z + 0.22]);
          this.climb(tree, 2.8);
        }.bind(this));
      }.bind(this));
    },

    // ================================================================
    // vehicles
    // ================================================================

    /** A parked town car. */
    buildTownCar: function(x, z, rot, color, tipped) {
      const car = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.7, 4.2), this.flat(color));
      body.position.y = 0.75;
      car.add(body);
      const cab = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.6, 2.0), this.flat(color));
      cab.position.set(0, 1.4, -0.2);
      car.add(cab);
      const glass = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.5, 1.9),
        new THREE.MeshPhongMaterial({ color: 0x1a2a33, transparent: true, opacity: 0.5,
          shininess: 90, specular: 0x8899aa, side: THREE.DoubleSide }));
      glass.position.set(0, 1.4, -0.2);
      car.add(glass);
      [[-1.05, 1.4], [1.05, 1.4], [-1.05, -1.4], [1.05, -1.4]].forEach(function(p) {
        const wheel = new THREE.Mesh(
          new THREE.CylinderGeometry(0.38, 0.38, 0.26, 10), this.flat(0x111111)
        );
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(p[0], 0.38, p[1]);
        car.add(wheel);
      }.bind(this));
      car.position.set(x, 0, z);
      car.rotation.y = rot;
      if (tipped) car.rotation.z = 1.2;
      this.add(car);
      car.updateMatrixWorld(true);
      // An explicit box, not setFromObject: a tipped car's rotated geometry
      // gives a wildly wrong bounding box.
      if (tipped) {
        this.solid(car, [x - 2.1, 0, z - 1.2], [x + 2.1, 1.9, z + 1.2]);
      } else {
        this.solid(car, [x - 1.15, 0, z - 2.3], [x + 1.15, 1.9, z + 2.3]);
      }
      this.climb(car, tipped ? 1.6 : 1.15);
      return car;
    },

    buildTownVehicles: function() {
      // Twelve parked cars along the new roads, including a burnt-out one and
      // an overturned one you can vault.
      this.buildTownCar(-16, -30, 0, 0x4a4a52, false);
      this.buildTownCar(-10, -30, 0, 0x6a4a3a, false);
      this.buildTownCar(16, -30, Math.PI, 0x3a4a5a, false);
      this.buildTownCar(10, -30, Math.PI, 0x5a5a4a, false);
      this.buildTownCar(-16, 30, 0, 0x2a2a2a, true);    // burnt-out / tipped
      this.buildTownCar(-10, 30, 0, 0x8a6a4a, false);
      this.buildTownCar(16, 30, Math.PI, 0x4a3a5a, false);
      this.buildTownCar(10, 30, Math.PI, 0x6a6a3a, false);
      this.buildTownCar(-20, 8, Math.PI / 2, 0x5a4a4a, false);
      this.buildTownCar(-20, 32, Math.PI / 2, 0x3a5a3a, false);
      this.buildTownCar(20, 8, -Math.PI / 2, 0x4a4a6a, false);
      this.buildTownCar(20, 32, -Math.PI / 2, 0x7a5a3a, false);
    },

    // ================================================================
    // runtime integration, diagnostics and extensibility
    // ================================================================

    /**
     * Check the town/shared-game registry contract. Returns a report and can
     * optionally throw in development builds; it never mutates demo entries.
     */
    validateRegistries: function(throwOnError) {
      const errors = [];
      const warnings = [];
      if (!this.sm) errors.push('sceneManager is missing');
      else {
        ['doors', 'interactiveObjects', 'colliders', 'platforms', 'triggerVolumes'].forEach(function(key) {
          if (!Array.isArray(this.sm[key])) errors.push('sceneManager.' + key + ' must be an array');
        }.bind(this));
      }
      if (!this.scene) errors.push('level.scene is missing');
      if (!this.level) errors.push('level is missing');
      if (this.sm && Array.isArray(this.sm.doors)) {
        this.doors.forEach(function(d) {
          if (this.sm.doors.indexOf(d) === -1) warnings.push('Town door is not registered: ' + (d.userData.doorLabel || 'unnamed'));
        }.bind(this));
      }
      if (this.sm && Array.isArray(this.sm.interactiveObjects)) {
        this.items.forEach(function(it) {
          if (this.sm.interactiveObjects.indexOf(it) === -1) warnings.push('Town item is not interactive: ' + (it.userData.displayName || 'item'));
        }.bind(this));
      }
      const report = { ok: errors.length === 0, errors: errors, warnings: warnings,
        doors: this.doors.length, items: this.items.length, interiors: this.interiors.length,
        platforms: this.platforms.length, spawnPoints: this.spawnPoints.length };
      if (errors.length) console.error('[PSX] Town registry validation failed', report);
      else if (warnings.length) console.warn('[PSX] Town registry warnings', report);
      if (throwOnError && errors.length) throw new Error(errors.join('; '));
      return report;
    },

    /** Compact live stats for a debug overlay or developer console. */
    getStats: function() {
      const objects = this._registered ? this._registered.objects : [];
      return {
        built: this.built,
        sceneObjects: objects.length,
        doors: this.doors.length,
        items: this.items.length,
        interiors: this.interiors.length,
        climbables: this.platforms.length,
        spawnPoints: this.spawnPoints.length,
        colliders: this.sm && Array.isArray(this.sm.colliders)
          ? this.sm.colliders.filter(function(c) { return objects.indexOf(c.object) !== -1; }).length : 0,
        lights: this._registered ? this._registered.lights.length : 0,
        validation: this.validateRegistries(false)
      };
    },

    /** Find a usable town spawn near a world position, with optional exclusions. */
    findNearestSpawn: function(position, minDistance) {
      if (!position || !Number.isFinite(position.x) || !Number.isFinite(position.z)) return null;
      const minimum = Number.isFinite(minDistance) ? minDistance : 0;
      let best = null, bestDistance = Infinity;
      this.spawnPoints.forEach(function(point) {
        const distance = Math.hypot(point.x - position.x, point.z - position.z);
        if (distance >= minimum && distance < bestDistance) {
          best = point;
          bestDistance = distance;
        }
      });
      return best ? { point: best, distance: bestDistance } : null;
    },

    /** Add a spawn point in both town and level registries. */
    addSpawnPoint: function(x, y, z, metadata) {
      if (![x, y, z].every(Number.isFinite)) throw new TypeError('Spawn coordinates must be finite numbers');
      const point = new THREE.Vector3(x, y, z);
      if (metadata) point.userData = Object.assign({}, metadata);
      this.spawnPoints.push(point);
      if (this.level) {
        if (!Array.isArray(this.level.spawnPoints)) this.level.spawnPoints = [];
        this.level.spawnPoints.push(point);
        if (this._registered) this._registered.spawnPoints.push(point);
      }
      return point;
    },

    /** Register a trigger volume in the shared scene manager. */
    addTrigger: function(x, y, z, width, height, depth, callback, id) {
      if (![x, y, z, width, height, depth].every(Number.isFinite) ||
          width <= 0 || height <= 0 || depth <= 0) {
        throw new TypeError('Trigger requires finite coordinates and positive dimensions');
      }
      const trigger = {
        id: id || ('town_trigger_' + this.triggers.length),
        object: null,
        box: new THREE.Box3(
          new THREE.Vector3(x - width / 2, y - height / 2, z - depth / 2),
          new THREE.Vector3(x + width / 2, y + height / 2, z + depth / 2)),
        callback: typeof callback === 'function' ? callback : null,
        userData: { townOwned: true, type: 'trigger' }
      };
      this.sm.triggerVolumes.push(trigger);
      this.triggers.push(trigger);
      this._registered.triggers.push(trigger);
      return trigger;
    },

    /** Spawn a small, fully registered barricade that blocks movement. */
    addBarricade: function(x, z, width, height, depth, color) {
      const w = width || 2, h = height || 1.1, d = depth || 0.25;
      if (![x, z, w, h, d].every(Number.isFinite) || w <= 0 || h <= 0 || d <= 0) {
        throw new TypeError('Barricade dimensions and position must be valid');
      }
      const group = new THREE.Group();
      const plankMat = this.mat('town_barricade', 32, 'woodPlank', color || 0x795331, [2, 1]);
      const count = Math.max(2, Math.floor(w / 0.45));
      for (let i = 0; i < count; i++) {
        const plank = new THREE.Mesh(new THREE.BoxGeometry(w / count * 0.8, h, d), plankMat);
        plank.position.set(-w / 2 + (i + 0.5) * w / count, h / 2, 0);
        group.add(plank);
      }
      [-1, 1].forEach(function(side) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, h + 0.3, d + 0.12), this.flat(0x4a3020));
        leg.position.set(side * (w / 2 - 0.12), h / 2, 0);
        group.add(leg);
      }.bind(this));
      group.position.set(x, 0, z);
      group.userData.townProp = 'barricade';
      this.add(group);
      this.solid(group, [x - w / 2, 0, z - d / 2], [x + w / 2, h + 0.3, z + d / 2]);
      return group;
    },

    /** Place a searchable supply cache using the same pickup registry as the demo. */
    addSupplyCache: function(x, z, contents) {
      const cache = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.55, 0.65), this.mat('town_cache', 32, 'woodPlank', 0x665039, [1, 1]));
      body.position.y = 0.28;
      cache.add(body);
      const lid = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.12, 0.69), this.flat(0x8a7048));
      lid.position.y = 0.6;
      cache.add(lid);
      cache.position.set(x, 0, z);
      cache.userData = { type: 'supplyCache', interactive: true, displayName: 'Zásobovací bedna',
        contents: Array.isArray(contents) ? contents.slice() : [{ type: 'ammo', amount: 15 }] };
      this.add(cache);
      this.solid(cache, [x - 0.48, 0, z - 0.36], [x + 0.48, 0.72, z + 0.36]);
      this.sm.interactiveObjects.push(cache);
      this._registered.items.push(cache);
      this.items.push(cache);
      return cache;
    },

    /** Find an item by its stable ID without depending on array order. */
    findItem: function(itemId) {
      return this.items.find(function(item) {
        return item && item.userData && item.userData.itemId === itemId;
      }) || null;
    },

    /** Rebuild the world-space collider for a swinging door after it moves. */
    refreshDoorCollider: function(door) {
      if (!door || !this.sm) return false;
      door.updateMatrixWorld(true);
      const collider = this.sm.colliders.find(function(c) { return c.door === door; });
      if (!collider) return false;
      collider.box.setFromObject(door);
      return true;
    },

    /** Remove an item from every town-owned registry and the scene safely. */
    removeItem: function(item) {
      if (!item) return false;
      const idx = this.items.indexOf(item);
      if (idx < 0) return false;
      this.items.splice(idx, 1);
      if (this.sm && Array.isArray(this.sm.interactiveObjects)) {
        const i = this.sm.interactiveObjects.indexOf(item);
        if (i >= 0) this.sm.interactiveObjects.splice(i, 1);
      }
      if (this._registered) {
        const ri = this._registered.items.indexOf(item);
        if (ri >= 0) this._registered.items.splice(ri, 1);
        const oi = this._registered.objects.indexOf(item);
        if (oi >= 0) this._registered.objects.splice(oi, 1);
      }
      if (item.parent) item.parent.remove(item);
      return true;
    },

    /** Reset only the town district and leave all unrelated level data intact. */
    rebuild: function(level) {
      if (level && level !== this.level) {
        this.reset();
        return this.build(level);
      }
      this.reset();
      return this.build(level || this.level);
    },

    // ================================================================
    // wayfinding
    // ================================================================

    buildSignage: function() {
      // Road signs at the junction, drawn with canvas textures.
      [[-20, -40, 'PARK'], [-20, 40, 'TOWN'], [20, -40, 'SCHOOL'], [20, 40, 'HOSPITAL']]
        .forEach(function(s) {
          const g = new THREE.Group();
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.2, 6), this.flat(0x888888));
          post.position.y = 1.1;
          g.add(post);
          this.solidFrom(post);
          this.buildSign(g, 0, 2.0, 0, 1.6, 0.6, s[2], 0xffffff);
          g.position.set(s[0], 0, s[1]);
          this.add(g);
        }.bind(this));
    },
  };

  global.PSXTown = PSXTown;
})(typeof window !== 'undefined' ? window : global);
