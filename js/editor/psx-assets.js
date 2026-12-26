/* ============================================================
   PSX RETRO 3D ENGINE - Editor Asset Library
   Procedural, dependency-free props / architecture / gameplay
   objects for the level editor's asset browser.

   Every entry is { name, category, icon, tags, create() }.
   create() must return a THREE.Object3D positioned at the origin
   with its base on y=0, so the editor can drop it anywhere.

   userData conventions understood by the engine:
     userData.collider   -> solid, blocks the player
     userData.interactive-> can be used with E
     userData.type       -> 'door' | 'item' | 'enemy' | 'switch'
   ============================================================ */
(function(global) {
  'use strict';

  const PSXAssets = {
    assets: [],

    /** Register one asset definition. */
    define: function(def) {
      if (!def || !def.name || typeof def.create !== 'function') return;
      this.assets.push(def);
      return def;
    },

    /** All assets, optionally filtered by category or free-text query. */
    list: function(category, query) {
      const q = (query || '').trim().toLowerCase();
      return this.assets.filter(function(a) {
        if (category && category !== 'all' && a.category !== category) return false;
        if (!q) return true;
        const hay = (a.name + ' ' + (a.tags || []).join(' ') + ' ' + a.category).toLowerCase();
        return hay.indexOf(q) !== -1;
      });
    },

    /** Category list in display order. */
    categories: function() {
      const seen = [];
      this.assets.forEach(function(a) { if (seen.indexOf(a.category) === -1) seen.push(a.category); });
      return seen;
    },

    find: function(name) {
      return this.assets.find(function(a) { return a.name === name; }) || null;
    },

    // ---------- helpers -------------------------------------------------
    mesh: function(geo, color, opts) {
      const mat = new THREE.MeshLambertMaterial(Object.assign({ color: color, flatShading: true }, opts || {}));
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = true;
      m.receiveShadow = true;
      return m;
    },

    /** Mark an object as a solid collider. */
    solid: function(obj) {
      obj.userData.collider = true;
      return obj;
    },

    // ================= PRIMITIVES =====================================
    registerPrimitives: function() {
      const self = this;
      const prims = [
        { name: 'Cube', icon: '🔶', tags: ['box', 'block'], make: function() { return new THREE.BoxGeometry(1, 1, 1); } },
        { name: 'Sphere', icon: '⚪', tags: ['ball'], make: function() { return new THREE.SphereGeometry(0.5, 8, 6); } },
        { name: 'Cylinder', icon: '🥫', tags: ['tube'], make: function() { return new THREE.CylinderGeometry(0.5, 0.5, 1, 10); } },
        { name: 'Cone', icon: '🔺', tags: ['spike'], make: function() { return new THREE.ConeGeometry(0.5, 1, 8); } },
        { name: 'Torus', icon: '🍩', tags: ['ring'], make: function() { return new THREE.TorusGeometry(0.4, 0.15, 6, 12); } },
        { name: 'Plane', icon: '▭', tags: ['floor', 'ground'], make: function() { return new THREE.PlaneGeometry(4, 4); } },
        { name: 'Tetrahedron', icon: '🔻', tags: ['rock'], make: function() { return new THREE.TetrahedronGeometry(0.6); } },
        { name: 'Icosahedron', icon: '⬢', tags: ['rock', 'crystal'], make: function() { return new THREE.IcosahedronGeometry(0.55, 0); } },
      ];
      prims.forEach(function(p) {
        self.define({
          name: p.name, category: 'Primitives', icon: p.icon, tags: p.tags,
          create: function() {
            const m = self.mesh(p.make(), 0x8a9bb5);
            m.name = p.name;
            if (p.name === 'Plane') { m.rotation.x = -Math.PI / 2; m.material.side = THREE.DoubleSide; }
            if (p.name === 'Torus' || p.name === 'Icosahedron' || p.name === 'Tetrahedron') m.position.y = 0.55;
            return m;
          },
        });
      });
    },

    // ================= PROPS ==========================================
    registerProps: function() {
      const self = this;

      // Barrel
      this.define({
        name: 'Barrel', category: 'Props', icon: '🛢', tags: ['drum', 'fuel', 'explosive'],
        create: function() {
          const g = new THREE.Group();
          const body = self.mesh(new THREE.CylinderGeometry(0.4, 0.4, 1.1, 10), 0x5a4a2a);
          body.position.y = 0.55;
          g.add(body);
          [-0.35, 0, 0.35].forEach(function(y) {
            const ring = self.mesh(new THREE.TorusGeometry(0.41, 0.03, 5, 10), 0x777066);
            ring.rotation.x = Math.PI / 2;
            ring.position.y = 0.55 + y;
            g.add(ring);
          });
          const lid = self.mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.06, 10), 0x6a5a3a);
          lid.position.y = 1.12;
          g.add(lid);
          g.name = 'Barrel';
          return self.solid(g);
        },
      });

      // Crate
      this.define({
        name: 'Crate', category: 'Props', icon: '📦', tags: ['box', 'wood', 'cargo'],
        create: function() {
          const g = new THREE.Group();
          const box = self.mesh(new THREE.BoxGeometry(0.85, 0.85, 0.85), 0x6a5a3a);
          box.position.y = 0.425;
          g.add(box);
          // Frame edges
          const frameMat = new THREE.MeshLambertMaterial({ color: 0x4a3d24, flatShading: true });
          [[0.85, 0.07, 0.07], [0.07, 0.07, 0.85]].forEach(function(dim, i) {
            [-0.425, 0.425].forEach(function(off) {
              const bar = new THREE.Mesh(new THREE.BoxGeometry(dim[0], dim[1], dim[2]), frameMat);
              bar.position.set(i === 0 ? 0 : off, 0.425, i === 0 ? off : 0);
              g.add(bar);
            });
          });
          g.name = 'Crate';
          return self.solid(g);
        },
      });

      // Dumpster
      this.define({
        name: 'Dumpster', category: 'Props', icon: '🗑', tags: ['trash', 'container', 'cover'],
        create: function() {
          const g = new THREE.Group();
          const body = self.mesh(new THREE.BoxGeometry(1.9, 1.25, 1.25), 0x2a4a2a);
          body.position.y = 0.62;
          g.add(body);
          const lid = self.mesh(new THREE.BoxGeometry(1.95, 0.1, 1.3), 0x1e3a1e);
          lid.position.y = 1.29;
          lid.rotation.z = 0.04;
          g.add(lid);
          [-0.85, 0.85].forEach(function(x) {
            const wheel = self.mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.08, 8), 0x1a1a1a);
            wheel.rotation.z = Math.PI / 2;
            wheel.position.set(x, 0.12, 0.66);
            g.add(wheel);
          });
          g.name = 'Dumpster';
          return self.solid(g);
        },
      });

      // Trash bag
      this.define({
        name: 'Trash Bag', category: 'Props', icon: '🛍', tags: ['garbage', 'litter'],
        create: function() {
          const g = new THREE.Group();
          const bag = self.mesh(new THREE.SphereGeometry(0.28, 7, 5), 0x1a1a1a);
          bag.position.y = 0.2;
          bag.scale.y = 0.75;
          g.add(bag);
          const knot = self.mesh(new THREE.SphereGeometry(0.09, 5, 4), 0x222222);
          knot.position.y = 0.42;
          g.add(knot);
          g.name = 'Trash Bag';
          return g;
        },
      });

      // Police barricade
      this.define({
        name: 'Barricade', category: 'Props', icon: '🚧', tags: ['police', 'block', 'road'],
        create: function() {
          const g = new THREE.Group();
          const mat = new THREE.MeshLambertMaterial({ color: 0xcccccc, flatShading: true });
          const top = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.16, 0.1), mat);
          top.position.y = 0.85;
          g.add(top);
          const mid = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.14, 0.09), mat);
          mid.position.y = 0.55;
          g.add(mid);
          [-0.85, 0.85].forEach(function(x) {
            const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.85, 0.45), mat);
            leg.position.set(x, 0.42, 0);
            g.add(leg);
          });
          const stripeMat = new THREE.MeshBasicMaterial({ color: 0xcc6600 });
          for (let i = 0; i < 5; i++) {
            const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.11, 0.12), stripeMat);
            stripe.position.set(-0.8 + i * 0.4, 0.85, 0);
            stripe.rotation.z = 0.35;
            g.add(stripe);
          }
          g.name = 'Barricade';
          return self.solid(g);
        },
      });

      // Rubble pile
      this.define({
        name: 'Rubble Pile', category: 'Props', icon: '🧱', tags: ['debris', 'broken', 'wall'],
        create: function() {
          const g = new THREE.Group();
          const mat = new THREE.MeshLambertMaterial({ color: 0x4a4a4a, flatShading: true });
          for (let i = 0; i < 9; i++) {
            const s = 0.18 + Math.random() * 0.3;
            const rock = new THREE.Mesh(new THREE.BoxGeometry(s, s * 0.6, s * 0.9), mat);
            const a = (i / 9) * Math.PI * 2;
            rock.position.set(Math.cos(a) * (0.3 + Math.random() * 0.5), 0.08 + Math.random() * 0.35, Math.sin(a) * (0.3 + Math.random() * 0.5));
            rock.rotation.set(Math.random() * 0.5, Math.random() * Math.PI, Math.random() * 0.5);
            g.add(rock);
          }
          g.name = 'Rubble Pile';
          return g;
        },
      });

      // Bench
      this.define({
        name: 'Bench', category: 'Props', icon: '🪑', tags: ['seat', 'street', 'wood'],
        create: function() {
          const g = new THREE.Group();
          const mat = new THREE.MeshLambertMaterial({ color: 0x5a3a1a, flatShading: true });
          const seat = new THREE.Mesh(new THREE.BoxGeometry(2, 0.1, 0.5), mat);
          seat.position.y = 0.5;
          g.add(seat);
          const back = new THREE.Mesh(new THREE.BoxGeometry(2, 0.45, 0.08), mat);
          back.position.set(0, 0.75, -0.22);
          g.add(back);
          [-0.85, 0.85].forEach(function(x) {
            const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.5, 0.48), mat);
            leg.position.set(x, 0.25, 0);
            g.add(leg);
          });
          g.name = 'Bench';
          return self.solid(g);
        },
      });

      // Fire hydrant
      this.define({
        name: 'Fire Hydrant', category: 'Props', icon: '🚒', tags: ['street', 'red'],
        create: function() {
          const g = new THREE.Group();
          const body = self.mesh(new THREE.CylinderGeometry(0.16, 0.19, 0.62, 8), 0xaa2222);
          body.position.y = 0.31;
          g.add(body);
          const cap = self.mesh(new THREE.SphereGeometry(0.16, 8, 6), 0xbb3333);
          cap.position.y = 0.62;
          g.add(cap);
          [-0.2, 0.2].forEach(function(x) {
            const nozzle = self.mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.16, 6), 0x992222);
            nozzle.rotation.z = Math.PI / 2;
            nozzle.position.set(x, 0.42, 0);
            g.add(nozzle);
          });
          const base = self.mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.08, 8), 0x881111);
          base.position.y = 0.04;
          g.add(base);
          g.name = 'Fire Hydrant';
          return self.solid(g);
        },
      });

      // Trash can
      this.define({
        name: 'Trash Can', category: 'Props', icon: '🥫', tags: ['bin', 'street'],
        create: function() {
          const g = new THREE.Group();
          const body = self.mesh(new THREE.CylinderGeometry(0.32, 0.27, 0.85, 9), 0x444444);
          body.position.y = 0.42;
          g.add(body);
          const rim = self.mesh(new THREE.TorusGeometry(0.33, 0.035, 5, 10), 0x555555);
          rim.rotation.x = Math.PI / 2;
          rim.position.y = 0.85;
          g.add(rim);
          const lid = self.mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.06, 9), 0x333333);
          lid.position.y = 0.9;
          g.add(lid);
          g.name = 'Trash Can';
          return self.solid(g);
        },
      });

      // Street lamp (pole + fixture + light)
      this.define({
        name: 'Street Lamp', category: 'Props', icon: '💡', tags: ['light', 'pole', 'street'],
        create: function() {
          const g = new THREE.Group();
          const pole = self.mesh(new THREE.CylinderGeometry(0.06, 0.08, 4.2, 6), 0x333333);
          pole.position.y = 2.1;
          g.add(pole);
          const arm = self.mesh(new THREE.BoxGeometry(0.7, 0.07, 0.07), 0x333333);
          arm.position.set(0.32, 4.15, 0);
          g.add(arm);
          const fixture = self.mesh(new THREE.BoxGeometry(0.34, 0.12, 0.34), new THREE.MeshBasicMaterial({ color: 0xffaa44 }));
          fixture.position.set(0.62, 4.08, 0);
          g.add(fixture);
          const light = new THREE.PointLight(0xffcc66, 1.1, 16);
          light.position.set(0.62, 4.0, 0);
          light.castShadow = true;
          g.add(light);
          g.name = 'Street Lamp';
          return g;
        },
      });

      // Fence segment
      this.define({
        name: 'Fence', category: 'Props', icon: '⛓', tags: ['barrier', 'wire', 'metal'],
        create: function() {
          const g = new THREE.Group();
          const mat = new THREE.MeshLambertMaterial({ color: 0x6a6a6a, flatShading: true });
          [-1, 1].forEach(function(x) {
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.6, 0.09), mat);
            post.position.set(x, 0.8, 0);
            g.add(post);
          });
          [0.35, 0.85, 1.35].forEach(function(y) {
            const rail = new THREE.Mesh(new THREE.BoxGeometry(2, 0.05, 0.05), mat);
            rail.position.set(0, y, 0);
            g.add(rail);
          });
          const wireMat = new THREE.MeshBasicMaterial({ color: 0x8a8a8a, wireframe: true });
          const meshPanel = new THREE.Mesh(new THREE.PlaneGeometry(2, 1.3, 6, 4), wireMat);
          meshPanel.position.set(0, 0.85, 0);
          g.add(meshPanel);
          g.name = 'Fence';
          return g;
        },
      });

      // Road sign
      this.define({
        name: 'Road Sign', category: 'Props', icon: '🪧', tags: ['sign', 'street', 'text'],
        create: function() {
          const g = new THREE.Group();
          const post = self.mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.8, 6), 0x888888);
          post.position.y = 0.9;
          g.add(post);
          const plate = self.mesh(new THREE.BoxGeometry(0.7, 0.45, 0.04), 0x2233aa);
          plate.position.y = 1.95;
          g.add(plate);
          const stripe = self.mesh(new THREE.BoxGeometry(0.72, 0.08, 0.045), 0xdddddd);
          stripe.position.y = 1.95;
          g.add(stripe);
          g.name = 'Road Sign';
          return g;
        },
      });

      // Wood pallet
      this.define({
        name: 'Pallet', category: 'Props', icon: '🟫', tags: ['wood', 'cargo', 'crate'],
        create: function() {
          const g = new THREE.Group();
          const mat = new THREE.MeshLambertMaterial({ color: 0x8a6a3a, flatShading: true });
          for (let i = 0; i < 4; i++) {
            const slat = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.05, 0.13), mat);
            slat.position.set(0, 0.09, -0.42 + i * 0.28);
            g.add(slat);
          }
          [-0.45, 0.45].forEach(function(z) {
            [ -0.42, 0.42 ].forEach(function(x) {
              const block = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.09, 0.14), mat);
              block.position.set(x, 0.045, z);
              g.add(block);
            });
          });
          g.name = 'Pallet';
          return g;
        },
      });

      // Blood decal
      this.define({
        name: 'Blood Decal', category: 'Props', icon: '🩸', tags: ['gore', 'ground', 'decoration'],
        create: function() {
          const tex = (global.PSXTexture && global.PSXTexture.getTexture)
            ? global.PSXTexture.getTexture('blood_asset_' + Math.random().toFixed(4), 32, 32, 'blood')
            : null;
          const mat = new THREE.MeshBasicMaterial({
            color: tex ? 0xffffff : 0x661111, map: tex || null,
            transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false,
          });
          const decal = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.4), mat);
          decal.rotation.x = -Math.PI / 2;
          decal.position.y = 0.02;
          decal.name = 'Blood Decal';
          return decal;
        },
      });

      // Scattered papers
      this.define({
        name: 'Papers', category: 'Props', icon: '📄', tags: ['litter', 'ground'],
        create: function() {
          const g = new THREE.Group();
          const mat = new THREE.MeshLambertMaterial({ color: 0xccccaa, side: THREE.DoubleSide });
          for (let i = 0; i < 5; i++) {
            const paper = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.21), mat);
            paper.rotation.x = -Math.PI / 2;
            paper.rotation.z = Math.random() * Math.PI;
            paper.position.set((Math.random() - 0.5) * 1.1, 0.012, (Math.random() - 0.5) * 1.1);
            g.add(paper);
          }
          g.name = 'Papers';
          return g;
        },
      });
    },

    // ================= ARCHITECTURE ===================================
    registerArchitecture: function() {
      const self = this;

      // Wall segment (with optional doorway gap)
      this.define({
        name: 'Wall', category: 'Architecture', icon: '🧱', tags: ['blockout', 'room', 'brick'],
        create: function() {
          const g = new THREE.Group();
          let tex = null;
          if (global.PSXTexture && global.PSXTexture.getTexture) {
            tex = global.PSXTexture.getTexture('editor_wall', 64, 64, 'brick', { color: 0x6a5a52 });
            tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
            tex.repeat.set(2, 2);
          }
          const mat = new THREE.MeshLambertMaterial({ map: tex, color: tex ? 0xffffff : 0x6a5a52, flatShading: true });
          const wall = new THREE.Mesh(new THREE.BoxGeometry(4, 3, 0.3), mat);
          wall.position.y = 1.5;
          wall.castShadow = true; wall.receiveShadow = true;
          g.add(wall);
          const trim = self.mesh(new THREE.BoxGeometry(4.06, 0.14, 0.36), 0x3c3c42);
          trim.position.y = 3.02;
          g.add(trim);
          g.name = 'Wall';
          return self.solid(g);
        },
      });

      // Wall with a doorway
      this.define({
        name: 'Wall + Doorway', category: 'Architecture', icon: '🚪', tags: ['blockout', 'opening', 'room'],
        create: function() {
          const g = new THREE.Group();
          const mat = new THREE.MeshLambertMaterial({ color: 0x6a5a52, flatShading: true });
          const sideW = 1.35, doorW = 1.3;
          [-1, 1].forEach(function(s) {
            const part = new THREE.Mesh(new THREE.BoxGeometry(sideW, 3, 0.3), mat);
            part.position.set(s * (doorW / 2 + sideW / 2), 1.5, 0);
            part.castShadow = true; part.receiveShadow = true;
            g.add(part);
            const lintel = new THREE.Mesh(new THREE.BoxGeometry(sideW, 0.7, 0.3), mat);
            lintel.position.set(s * (doorW / 2 + sideW / 2), 2.65, 0);
            g.add(lintel);
          });
          const header = new THREE.Mesh(new THREE.BoxGeometry(doorW, 0.25, 0.34), mat);
          header.position.y = 2.95;
          g.add(header);
          g.name = 'Wall + Doorway';
          return self.solid(g);
        },
      });

      // Hinged interactive door (registered as a real game door)
      this.define({
        name: 'Door', category: 'Architecture', icon: '🚪', tags: ['interactive', 'open', 'close', 'hinge'],
        create: function() {
          const pivot = new THREE.Group();
          const leafMat = new THREE.MeshLambertMaterial({ color: 0x5a3a22, flatShading: true });
          const leaf = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.2, 0.08), leafMat);
          leaf.position.set(0.6, 1.1, 0);
          leaf.castShadow = true; leaf.receiveShadow = true;
          pivot.add(leaf);
          const handle = self.mesh(new THREE.SphereGeometry(0.05, 6, 5), new THREE.MeshBasicMaterial({ color: 0xbbaa66 }));
          handle.position.set(1.1, 1.05, 0.08);
          pivot.add(handle);
          pivot.name = 'Door';
          pivot.userData = {
            type: 'door',
            isOpen: false,
            interactive: true,
            locked: false,
            requiresKey: null,
            doorLabel: 'Door',
            pivot: pivot,
            collider: true,
            openAngle: -Math.PI * 0.55,
            closedAngle: 0,
          };
          return pivot;
        },
      });

      // Window
      this.define({
        name: 'Window', category: 'Architecture', icon: '🪟', tags: ['glass', 'facade'],
        create: function() {
          const g = new THREE.Group();
          const frame = self.mesh(new THREE.BoxGeometry(1.3, 1.3, 0.16), 0x22242a);
          frame.position.y = 1.5;
          g.add(frame);
          const glass = self.mesh(
            new THREE.BoxGeometry(1.1, 1.1, 0.05),
            0x16222e, { transparent: true, opacity: 0.45, flatShading: false }
          );
          glass.position.y = 1.5;
          g.add(glass);
          const mullionV = self.mesh(new THREE.BoxGeometry(0.06, 1.14, 0.2), 0x2c2e36);
          mullionV.position.y = 1.5;
          g.add(mullionV);
          const mullionH = self.mesh(new THREE.BoxGeometry(1.14, 0.06, 0.2), 0x2c2e36);
          mullionH.position.y = 1.5;
          g.add(mullionH);
          const sill = self.mesh(new THREE.BoxGeometry(1.5, 0.1, 0.3), 0x3c3c42);
          sill.position.y = 0.82;
          g.add(sill);
          g.name = 'Window';
          return self.solid(g);
        },
      });

      // Stairs
      this.define({
        name: 'Stairs', category: 'Architecture', icon: '🪜', tags: ['steps', 'climb', 'level'],
        create: function() {
          const g = new THREE.Group();
          const mat = new THREE.MeshLambertMaterial({ color: 0x555a60, flatShading: true });
          for (let i = 0; i < 7; i++) {
            const step = new THREE.Mesh(new THREE.BoxGeometry(2, 0.18, 0.32), mat);
            step.position.set(0, 0.09 + i * 0.18, i * 0.32);
            step.castShadow = true; step.receiveShadow = true;
            g.add(step);
          }
          g.name = 'Stairs';
          return self.solid(g);
        },
      });

      // Pillar
      this.define({
        name: 'Pillar', category: 'Architecture', icon: '🏛', tags: ['column', 'support'],
        create: function() {
          const g = new THREE.Group();
          const shaft = self.mesh(new THREE.CylinderGeometry(0.35, 0.4, 3.2, 8), 0x8a8578);
          shaft.position.y = 1.6;
          g.add(shaft);
          const base = self.mesh(new THREE.BoxGeometry(1, 0.3, 1), 0x6a655a);
          base.position.y = 0.15;
          g.add(base);
          const cap = self.mesh(new THREE.BoxGeometry(1.05, 0.25, 1.05), 0x7a756a);
          cap.position.y = 3.28;
          g.add(cap);
          g.name = 'Pillar';
          return self.solid(g);
        },
      });

      // Floor tile patch
      this.define({
        name: 'Floor', category: 'Architecture', icon: '⬜', tags: ['ground', 'tile', 'room'],
        create: function() {
          let tex = null;
          if (global.PSXTexture && global.PSXTexture.getTexture) {
            tex = global.PSXTexture.getTexture('editor_floor', 64, 64, 'tile', { color: 0x4a4034 });
            tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
            tex.repeat.set(3, 3);
          }
          const floor = new THREE.Mesh(
            new THREE.PlaneGeometry(6, 6),
            new THREE.MeshLambertMaterial({ map: tex, color: tex ? 0xffffff : 0x4a4034, side: THREE.DoubleSide })
          );
          floor.rotation.x = -Math.PI / 2;
          floor.receiveShadow = true;
          floor.name = 'Floor';
          return floor;
        },
      });

      // Building shell (uses the demo level's building generator when present)
      this.define({
        name: 'Building', category: 'Architecture', icon: '🏢', tags: ['house', 'facade', 'windows', 'apartment'],
        create: function() {
          const L = global.PSXDemoLevel;
          if (L && typeof L.createBuilding === 'function') {
            const built = L.createBuilding(0, 0, 8, 9, 9, 0x4a4640, 'apartment', {});
            const group = built && built.group ? built.group : built;
            if (group) {
              group.name = 'Building';
              return group;
            }
          }
          // Fallback: plain blockout shell
          const g = new THREE.Group();
          const shell = self.mesh(new THREE.BoxGeometry(8, 6, 8), 0x4a4640);
          shell.position.y = 3;
          g.add(shell);
          const roof = self.mesh(new THREE.BoxGeometry(8.4, 0.3, 8.4), 0x33333a);
          roof.position.y = 6.1;
          g.add(roof);
          g.name = 'Building';
          return self.solid(g);
        },
      });

      // Shop building (enterable, with a door)
      this.define({
        name: 'Shop (enterable)', category: 'Architecture', icon: '🏪', tags: ['store', 'interior', 'door'],
        create: function() {
          const L = global.PSXDemoLevel;
          if (L && typeof L.createBuilding === 'function') {
            const built = L.createBuilding(0, 0, 9, 6, 8, 0x5a5048, 'shop', { enterable: true, doorLabel: 'Shop' });
            const group = built && built.group ? built.group : built;
            if (group) {
              group.name = 'Shop';
              return group;
            }
          }
          const g = new THREE.Group();
          const shell = self.mesh(new THREE.BoxGeometry(9, 4.5, 8), 0x5a5048);
          shell.position.y = 2.25;
          g.add(shell);
          g.name = 'Shop';
          return self.solid(g);
        },
      });

      // Warehouse
      this.define({
        name: 'Warehouse', category: 'Architecture', icon: '🏭', tags: ['industrial', 'big', 'metal'],
        create: function() {
          const L = global.PSXDemoLevel;
          if (L && typeof L.createBuilding === 'function') {
            const built = L.createBuilding(0, 0, 14, 8, 12, 0x4a4a4a, 'warehouse', { enterable: true, doorLabel: 'Warehouse' });
            const group = built && built.group ? built.group : built;
            if (group) { group.name = 'Warehouse'; return group; }
          }
          const g = new THREE.Group();
          const shell = self.mesh(new THREE.BoxGeometry(14, 7, 12), 0x4a4a4a);
          shell.position.y = 3.5;
          g.add(shell);
          g.name = 'Warehouse';
          return self.solid(g);
        },
      });
    },

    // ================= ITEMS / GAMEPLAY ===============================
    registerGameplay: function() {
      const self = this;

      const item = function(name, icon, itemType, color, size, amount, tags) {
        self.define({
          name: name, category: 'Items', icon: icon, tags: tags || ['pickup'],
          create: function() {
            const mesh = self.mesh(new THREE.BoxGeometry(size[0], size[1], size[2]), color);
            mesh.position.y = 0.5;
            mesh.name = name;
            mesh.userData = {
              type: 'item', itemType: itemType, amount: amount,
              interactive: true, itemId: itemType + '_editor_' + Math.random().toFixed(5),
            };
            const glow = new THREE.Mesh(
              new THREE.BoxGeometry(size[0] * 1.5, size[1] * 1.5, size[2] * 1.5),
              new THREE.MeshBasicMaterial({ color: color, transparent: true, opacity: 0.18 })
            );
            glow.position.y = 0.5;
            mesh.userData.glow = glow;
            const g = new THREE.Group();
            g.add(mesh);
            g.add(glow);
            g.name = name;
            g.userData = mesh.userData;
            g.userData.itemMesh = mesh;
            return g;
          },
        });
      };

      item('Health Pack', '💊', 'health', 0xaa2222, [0.3, 0.2, 0.3], 25, ['heal', 'first aid']);
      item('Ammo Box', '🔫', 'ammo', 0x445544, [0.28, 0.18, 0.22], 15, ['bullets', 'reload']);
      item('Key', '🔑', 'key', 0xaa9944, [0.12, 0.06, 0.18], 0, ['unlock', 'door']);

      // Enemy spawn (a real, AI-driven zombie)
      this.define({
        name: 'Zombie Spawn', category: 'Characters', icon: '🧟', tags: ['enemy', 'ai', 'monster'],
        create: function() {
          const C = global.PSXCharacter;
          if (C && typeof C.createZombie === 'function') {
            const z = C.createZombie({ name: 'zombie_editor_' + Math.random().toFixed(4), position: new THREE.Vector3(0, 0, 0) });
            z.name = 'Zombie';
            return z;
          }
          const g = new THREE.Group();
          const body = self.mesh(new THREE.BoxGeometry(0.5, 1.2, 0.3), 0x5a6a4a);
          body.position.y = 0.6;
          g.add(body);
          g.name = 'Zombie';
          g.userData = { type: 'enemy', ai: { state: 'idle', health: 100, isEnemy: true, speed: 1.4 }, collider: true };
          return g;
        },
      });

      // Player spawn marker
      this.define({
        name: 'Player Spawn', category: 'Gameplay', icon: '🎯', tags: ['start', 'marker', 'logic'],
        create: function() {
          const g = new THREE.Group();
          const cone = new THREE.Mesh(
            new THREE.ConeGeometry(0.35, 0.9, 4),
            new THREE.MeshBasicMaterial({ color: 0x44aaff, wireframe: true })
          );
          cone.rotation.x = Math.PI;
          cone.position.y = 0.45;
          g.add(cone);
          const ring = new THREE.Mesh(
            new THREE.RingGeometry(0.4, 0.55, 16),
            new THREE.MeshBasicMaterial({ color: 0x44aaff, transparent: true, opacity: 0.6, side: THREE.DoubleSide })
          );
          ring.rotation.x = -Math.PI / 2;
          ring.position.y = 0.03;
          g.add(ring);
          g.name = 'Player Spawn';
          g.userData = { psxEntity: 'playerSpawn', enabled: true };
          return g;
        },
      });

      // Trigger volume
      this.define({
        name: 'Trigger Volume', category: 'Gameplay', icon: '📦', tags: ['logic', 'event', 'zone'],
        create: function() {
          const obj = new THREE.Mesh(
            new THREE.BoxGeometry(2.5, 2.5, 2.5),
            new THREE.MeshBasicMaterial({ color: 0x28d7a0, wireframe: true, transparent: true, opacity: 0.55 })
          );
          obj.position.y = 1.25;
          obj.name = 'Trigger Volume';
          obj.userData = { psxEntity: 'trigger', event: 'onEnter', enabled: true };
          return obj;
        },
      });

      // Fixed camera zone
      this.define({
        name: 'Fixed Camera', category: 'Gameplay', icon: '🎥', tags: ['camera', 'resident evil', 'zone'],
        create: function() {
          const g = new THREE.Group();
          const body = self.mesh(new THREE.BoxGeometry(0.4, 0.28, 0.55), 0x2a2a2a);
          body.position.y = 0.14;
          g.add(body);
          const lens = self.mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.18, 8), 0x111111);
          lens.rotation.x = Math.PI / 2;
          lens.position.set(0, 0.14, 0.32);
          g.add(lens);
          const frustum = new THREE.Mesh(
            new THREE.ConeGeometry(2.2, 5, 4, 1, true),
            new THREE.MeshBasicMaterial({ color: 0xffcc44, wireframe: true, transparent: true, opacity: 0.25, side: THREE.DoubleSide })
          );
          frustum.rotation.x = -Math.PI / 2;
          frustum.position.set(0, 0.14, 2.8);
          g.add(frustum);
          g.name = 'Fixed Camera';
          g.userData = { psxEntity: 'fixedCamera', enabled: true, lookAtY: 1.0, zoneSize: 8 };
          return g;
        },
      });

      // Light switch
      this.define({
        name: 'Light Switch', category: 'Gameplay', icon: '🔘', tags: ['interactive', 'switch', 'light'],
        create: function() {
          const g = new THREE.Group();
          const plate = self.mesh(new THREE.BoxGeometry(0.16, 0.22, 0.04), 0xcccccc);
          plate.position.set(0, 1.2, 0.02);
          g.add(plate);
          const toggle = self.mesh(new THREE.BoxGeometry(0.06, 0.09, 0.03), new THREE.MeshBasicMaterial({ color: 0xeeaa33 }));
          toggle.position.set(0, 1.24, 0.05);
          g.add(toggle);
          g.name = 'Light Switch';
          g.userData = { type: 'switch', interactive: true, isOn: false };
          return g;
        },
      });
    },

    // ================= LIGHTS =========================================
    registerLights: function() {
      const self = this;

      this.define({
        name: 'Point Light', category: 'Lights', icon: '🔆', tags: ['lamp', 'bulb', 'warm'],
        create: function() {
          const light = new THREE.PointLight(0xffd7a0, 1.2, 14);
          light.position.y = 2.2;
          light.castShadow = true;
          light.name = 'Point Light';
          const bulb = self.mesh(new THREE.SphereGeometry(0.12, 6, 5), new THREE.MeshBasicMaterial({ color: 0xffd7a0 }));
          light.add(bulb);
          return light;
        },
      });

      this.define({
        name: 'Spot Light', category: 'Lights', icon: '🔦', tags: ['cone', 'flashlight', 'stage'],
        create: function() {
          const light = new THREE.SpotLight(0xfff0d0, 2.0, 22, Math.PI / 6, 0.4, 1.2);
          light.position.y = 3.2;
          light.castShadow = true;
          light.name = 'Spot Light';
          const target = new THREE.Object3D();
          target.position.set(0, 0, -3);
          light.add(target);
          light.target = target;
          const housing = self.mesh(new THREE.CylinderGeometry(0.14, 0.2, 0.36, 8), 0x2a2a2a);
          light.add(housing);
          return light;
        },
      });

      this.define({
        name: 'Directional Light', category: 'Lights', icon: '🌞', tags: ['sun', 'moon', 'shadow'],
        create: function() {
          const light = new THREE.DirectionalLight(0xbfd0ff, 0.7);
          light.position.set(4, 8, 3);
          light.castShadow = true;
          light.name = 'Directional Light';
          if (light.shadow && light.shadow.camera) {
            light.shadow.camera.left = -18; light.shadow.camera.right = 18;
            light.shadow.camera.top = 18; light.shadow.camera.bottom = -18;
            light.shadow.camera.near = 0.5; light.shadow.camera.far = 60;
          }
          return light;
        },
      });

      this.define({
        name: 'Ambient Light', category: 'Lights', icon: '🌫', tags: ['fill', 'flat', 'global'],
        create: function() {
          const light = new THREE.AmbientLight(0x445577, 0.4);
          light.name = 'Ambient Light';
          return light;
        },
      });
    },

    // ================= VEHICLES =======================================
    registerVehicles: function() {
      const self = this;
      this.define({
        name: 'Car', category: 'Vehicles', icon: '🚗', tags: ['vehicle', 'street', 'cover'],
        create: function() {
          const L = global.PSXDemoLevel;
          if (L && typeof L.createCar === 'function') {
            // createCar adds itself to the scene, so build the same silhouette
            // through the public API and re-parent it for the editor.
            const before = L.scene ? L.scene.children.slice() : [];
            L.createCar(0, 0, 0, 0x4a4a5a);
            const added = before.length ? L.scene.children.filter(function(c) { return before.indexOf(c) === -1; }) : [];
            const car = added.length ? added[added.length - 1] : null;
            if (car) {
              // createCar registers a collider of its own; the editor's
              // registerGameplayObject() de-duplicates, so that is safe.
              car.name = 'Car';
              return car;
            }
          }
          const g = new THREE.Group();
          const body = self.mesh(new THREE.BoxGeometry(2, 0.6, 4), 0x4a4a5a);
          body.position.y = 0.5;
          g.add(body);
          const cabin = self.mesh(new THREE.BoxGeometry(1.8, 0.5, 2), 0x222228);
          cabin.position.set(0, 1.0, -0.3);
          g.add(cabin);
          [[-1, 1.2], [1, 1.2], [-1, -1.2], [1, -1.2]].forEach(function(p) {
            const wheel = self.mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.2, 8), 0x111111);
            wheel.rotation.z = Math.PI / 2;
            wheel.position.set(p[0], 0.3, p[1]);
            g.add(wheel);
          });
          g.name = 'Car';
          return self.solid(g);
        },
      });
    },

    /** Register everything. Safe to call more than once. */
    registerAll: function() {
      if (this.assets.length) return this.assets;
      this.registerPrimitives();
      this.registerProps();
      this.registerArchitecture();
      this.registerGameplay();
      this.registerLights();
      this.registerVehicles();
      return this.assets;
    },
  };

  global.PSXAssets = PSXAssets;
})(typeof window !== 'undefined' ? window : this);
