/* ============================================================
   PSX RETRO 3D ENGINE - Editor
   Visual level editor with scene hierarchy, inspector, etc.
   ============================================================ */
(function(global) {
  'use strict';

  const PSXEditor = {
    game: null,
    scene: null,
    camera: null,
    renderer: null,
    container: null,
    isRunning: false,
    selectedObject: null,
    editorCamera: null,
    editorControls: null,
    gridHelper: null,
    axesHelper: null,
    raycaster: new THREE.Raycaster(),
    mouse: new THREE.Vector2(),
    isDragging: false,
    dragStart: new THREE.Vector2(),
    dragPlane: new THREE.Plane(),
    dragOffset: new THREE.Vector3(),
    snapToGrid: true,
    gridSize: 1,
    history: [],
    historyIndex: -1,
    maxHistory: 50,
    panels: {},
    assetLibrary: [],
    textureEditor: null,
    materialEditor: null,
    cameraPreview: null,
    statsPanel: null,
    isVisible: false,
    originalMaterials: new Map(),
    selectionHelper: null,
    rendererCanvasHome: null,
    rendererCanvasStyle: null,
    projectDirty: false,
    // Orbit pivot. Pan/orbit/zoom all move the camera AROUND this point, so
    // panning no longer fights orbit (which used to always lookAt(0,0,0)).
    orbitTarget: new THREE.Vector3(0, 1, 0),
    orbitDistance: 20,
    // Editor-owned clock: the game's gameTime only advances while playing, so
    // stats froze whenever the editor was open.
    editorTime: 0,
    statsTimer: 0,
    // Viewport object dragging (see setupViewportDrag)
    drag: {
      active: false, object: null, mode: null, // 'xz' | 'y'
      plane: new THREE.Plane(new THREE.Vector3(0, 1, 0), 0),
      offset: new THREE.Vector3(),
      startY: 0, startHeight: 0,
    },
    // Which asset the next viewport click should place (set by the asset browser)
    pendingAsset: null,
    // Grid visibility (toolbar button starts active, so the grid is on)
    gridVisible: true,
    highlightMaterial: new THREE.MeshBasicMaterial({
      color: 0x00ff00,
      wireframe: true,
      transparent: true,
      opacity: 0.5,
    }),

    /**
     * Initialize editor
     */
    init: function(container, game) {
      this.container = container;
      this.game = game;
      this.scene = game.getScene();
      this.camera = game.getCamera();
      this.renderer = game.renderer;
      if (this.renderer && this.renderer.renderer && this.renderer.renderer.domElement) {
        this.rendererCanvasHome = this.renderer.renderer.domElement.parentNode;
        this.rendererCanvasStyle = this.renderer.renderer.domElement.getAttribute("style") || "";
      }

      // Create editor camera
      this.editorCamera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 2000);
      this.editorCamera.position.set(10, 10, 10);
      this.orbitTarget.set(0, 1, 0);
      this.syncOrbitDistance();

      // IMPORTANT: the UI must exist BEFORE any input is bound. The editor
      // element (#psx-editor) is the real event surface — the game container
      // never sees editor clicks — so binding first would silently fall back
      // to the wrong element and the camera would never respond.
      this.createUI();

      // Setup editor controls
      this.setupEditorControls();

      // Setup input
      this.setupInput();

      // Viewport object dragging + asset placement
      this.setupViewportDrag();

      // Hide editor initially
      this.hide();
      this.saveState();

      console.log('[PSX] Editor initialized');
    },

    /**
     * The element that must receive editor mouse input.
     *
     * The editor UI lives in #psx-editor (appended to <body>), while the
     * renderer canvas is re-parented into #editor-viewport when the editor
     * opens. Both sit OUTSIDE the game container, so binding to the container
     * silently swallowed every click — which is why the camera never moved.
     */
    inputSurface: function() {
      return document.getElementById('psx-editor') || this.container;
    },

    /** True when the event happened inside an editor panel rather than the viewport. */
    inEditorPanel: function(e) {
      return !!(e.target && e.target.closest &&
        e.target.closest('#editor-toolbar, #editor-left-panel, #editor-right-panel, #editor-bottom-panel'));
    },

    /**
     * Setup editor camera controls
     */
    setupEditorControls: function() {
      const self = this;

      // Simple orbit controls
      let isRotating = false;
      let isPanning = false;
      let prevMouse = { x: 0, y: 0 };

      this.container.addEventListener('contextmenu', function(e) {
        if (self.isVisible) e.preventDefault();
      });

      const surface = this.inputSurface();

      surface.addEventListener('mousedown', function(e) {
        if (!self.isVisible || self.inEditorPanel(e)) return;
        if (e.button === 2) { // Right click
          isRotating = true;
          prevMouse = { x: e.clientX, y: e.clientY };
        } else if (e.button === 1) { // Middle click
          isPanning = true;
          prevMouse = { x: e.clientX, y: e.clientY };
        }
      });

      surface.addEventListener('mousemove', function(e) {
        if (isRotating) {
          const dx = e.clientX - prevMouse.x;
          const dy = e.clientY - prevMouse.y;
          self.orbitCamera(dx, dy);
          prevMouse = { x: e.clientX, y: e.clientY };
        } else if (isPanning) {
          const dx = e.clientX - prevMouse.x;
          const dy = e.clientY - prevMouse.y;
          self.panCamera(dx, dy);
          prevMouse = { x: e.clientX, y: e.clientY };
        }
      });

      surface.addEventListener('mouseup', function(e) {
        if (e.button === 2) isRotating = false;
        if (e.button === 1) isPanning = false;
      });

      surface.addEventListener('wheel', function(e) {
        if (!self.isVisible || self.inEditorPanel(e)) return;
        e.preventDefault();
        self.zoomCamera(e.deltaY > 0 ? 1.12 : 0.89);
      }, { passive: false });
    },

    /** Recompute orbitDistance from the current camera position. */
    syncOrbitDistance: function() {
      this.orbitDistance = Math.max(1.5, this.editorCamera.position.distanceTo(this.orbitTarget));
    },

    /**
     * Orbit editor camera around orbitTarget.
     */
    orbitCamera: function(dx, dy) {
      const spherical = new THREE.Spherical();
      spherical.setFromVector3(this.editorCamera.position.clone().sub(this.orbitTarget));
      spherical.theta -= dx * 0.01;
      spherical.phi -= dy * 0.01;
      spherical.phi = Math.max(0.05, Math.min(Math.PI / 2 - 0.02, spherical.phi));
      spherical.radius = this.orbitDistance;
      this.editorCamera.position.copy(this.orbitTarget).add(new THREE.Vector3().setFromSpherical(spherical));
      this.editorCamera.lookAt(this.orbitTarget);
    },

    /**
     * Pan editor camera — moves the orbit pivot so orbit stays consistent.
     */
    panCamera: function(dx, dy) {
      const forward = new THREE.Vector3();
      this.editorCamera.getWorldDirection(forward);
      const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize();
      const up = new THREE.Vector3().crossVectors(right, forward).normalize();
      const scale = this.orbitDistance * 0.0016;
      const move = right.multiplyScalar(-dx * scale).add(up.multiplyScalar(dy * scale));
      this.orbitTarget.add(move);
      this.editorCamera.position.add(move);
    },

    /**
     * Zoom editor camera (dolly toward/away from the orbit pivot).
     */
    zoomCamera: function(factor) {
      this.orbitDistance = Math.max(1.5, Math.min(400, this.orbitDistance * factor));
      const dir = this.editorCamera.position.clone().sub(this.orbitTarget).normalize();
      this.editorCamera.position.copy(this.orbitTarget).add(dir.multiplyScalar(this.orbitDistance));
      this.editorCamera.lookAt(this.orbitTarget);
    },

    /** Frame the given object (or the whole scene) with the editor camera. */
    focusOn: function(object) {
      const box = new THREE.Box3();
      if (object) {
        box.setFromObject(object);
      } else {
        this.scene.children.forEach(function(child) {
          if (child.userData && child.userData.editorHelper) return;
          if (child.isLight) return;
          box.expandByObject(child);
        });
      }
      if (box.isEmpty()) return;
      const center = box.getCenter(new THREE.Vector3());
      const size = box.getSize(new THREE.Vector3());
      const radius = Math.max(size.length() * 0.5, 1);
      this.orbitTarget.copy(center);
      // Cap the framing distance: a full city block framed edge-to-edge puts
      // the camera so far out that the low-poly detail is unreadable.
      this.orbitDistance = Math.max(2, Math.min(radius * 2.4, 120));
      const spherical = new THREE.Spherical(this.orbitDistance, Math.PI / 3.2, Math.PI / 4);
      this.editorCamera.position.copy(center).add(new THREE.Vector3().setFromSpherical(spherical));
      this.editorCamera.lookAt(center);
    },

    /**
     * Create editor UI
     */
    createUI: function() {
      const ui = document.createElement('div');
      ui.id = 'psx-editor';
      ui.innerHTML = `
        <div id="editor-toolbar">
          <button id="editor-btn-play" class="editor-btn">▶ Play</button>
          <button id="editor-btn-stop" class="editor-btn">⏹ Stop</button>
          <button id="editor-btn-save" class="editor-btn">💾 Save</button>
          <button id="editor-btn-load" class="editor-btn">📂 Load</button>
          <button id="editor-btn-undo" class="editor-btn">↩ Undo</button>
          <button id="editor-btn-redo" class="editor-btn">↪ Redo</button>
          <button id="editor-btn-grid" class="editor-btn active">⊞ Grid</button>
          <button id="editor-btn-snap" class="editor-btn active">🧲 Snap</button>
          <select id="editor-snap-size" class="editor-btn" title="Velikost mřížky">
            <option value="0.25">0.25</option>
            <option value="0.5">0.5</option>
            <option value="1" selected>1</option>
            <option value="2">2</option>
            <option value="5">5</option>
          </select>
          <button id="editor-btn-focus" class="editor-btn" title="Zaměřit na vybraný objekt (F)">🎯 Focus</button>
          <button id="editor-btn-frame" class="editor-btn" title="Zaměřit celou scénu (Shift+A)">🗺 Frame All</button>
          <button id="editor-btn-cube" class="editor-btn">＋ Cube</button>
          <button id="editor-btn-sphere" class="editor-btn">＋ Sphere</button>
          <button id="editor-btn-cylinder" class="editor-btn">＋ Cylinder</button>
          <button id="editor-btn-plane" class="editor-btn">＋ Plane</button>
          <button id="editor-btn-new" class="editor-btn">New Scene</button>
          <button id="editor-btn-export" class="editor-btn">Export</button>
          <button id="editor-btn-light" class="editor-btn">＋ Light</button>
          <button id="editor-btn-duplicate" class="editor-btn">⧉ Duplicate</button>
          <button id="editor-btn-delete" class="editor-btn">✕ Delete</button>
        </div>
        <div id="editor-main">
          <div id="editor-left-panel">
            <div class="panel" id="panel-hierarchy">
              <div class="panel-header">Scene Hierarchy</div>
              <div class="panel-content" id="hierarchy-tree"></div>
            </div>
            <div class="panel" id="panel-assets">
              <div class="panel-header">Asset Browser</div>
              <div class="panel-content" id="asset-list">
                <div class="asset-toolbar">
                  <input type="text" id="asset-search" class="asset-search" placeholder="Hledat model…">
                  <select id="asset-category" class="asset-category"></select>
                </div>
                <div id="asset-items"></div>
                <div id="asset-placement-hint" class="asset-placement-hint" style="display:none"></div>
              </div>
            </div>
          </div>
          <div id="editor-viewport">
            <canvas id="editor-canvas"></canvas>
            <div id="viewport-overlay">
              <div id="viewport-info">Editor Camera</div>
            </div>
          </div>
          <div id="editor-right-panel">
            <div class="panel" id="panel-inspector">
              <div class="panel-header">Inspector</div>
              <div class="panel-content" id="inspector-content">
                <div class="inspector-empty">Select an object to inspect</div>
              </div>
            </div>
            <div class="panel" id="panel-materials">
              <div class="panel-header">Materials</div>
              <div class="panel-content" id="materials-content"></div>
            </div>
            <div class="panel" id="panel-stats">
              <div class="panel-header">Statistics</div>
              <div class="panel-content" id="stats-content"></div>
            </div>
          </div>
        </div>
        <div id="editor-bottom-panel">
          <div class="panel" id="panel-cameras">
            <div class="panel-header">Cameras</div>
            <div class="panel-content" id="cameras-list"></div>
          </div>
          <div class="panel" id="panel-fog">
            <div class="panel-header">Fog & Lighting</div>
            <div class="panel-content" id="fog-content">
              <label>Fog Enabled: <input type="checkbox" id="fog-enabled" checked></label>
              <label>Fog Color: <input type="color" id="fog-color" value="#0a0a12"></label>
              <label>Fog Near: <input type="range" id="fog-near" min="0" max="50" value="8"></label>
              <label>Fog Far: <input type="range" id="fog-far" min="10" max="100" value="45"></label>
              <label>Ambient Intensity: <input type="range" id="ambient-intensity" min="0" max="100" value="30"></label>
            </div>
          </div>
          <div class="panel" id="panel-psx">
            <div class="panel-header">PSX Settings</div>
            <div class="panel-content" id="psx-content">
              <label>Hardware profile:
                <select id="psx-hardware-profile">
                  <option value="ps1">Authentic PS1 · 2 MB RAM / 1 MB VRAM</option>
                  <option value="expanded">Expanded · 8 MB RAM / 4 MB VRAM</option>
                  <option value="enhanced" selected>Enhanced · 32 MB RAM / 16 MB VRAM</option>
                </select>
              </label>
              <div class="hardware-note">Memory values are simulated budgets/estimates, not a physical GPU limit.</div>
              <label>Resolution:
                <select id="psx-resolution">
                  <option value="320x240">320x240</option>
                  <option value="640x480">640x480</option>
                </select>
              </label>
              <label>Dithering: <input type="checkbox" id="psx-dithering" checked></label>
              <label>Affine Mapping: <input type="checkbox" id="psx-affine" checked></label>
              <label>Vertex Snapping: <input type="checkbox" id="psx-snapping" checked></label>
              <label>Scanlines: <input type="checkbox" id="psx-scanlines" checked></label>
              <label>CRT Effect: <input type="checkbox" id="psx-crt" checked></label>
            </div>
          </div>
        </div>
      `;
      document.body.appendChild(ui);

      // Store panel references
      this.panels = {
        hierarchy: document.getElementById('hierarchy-tree'),
        assets: document.getElementById('asset-list'),
        inspector: document.getElementById('inspector-content'),
        materials: document.getElementById('materials-content'),
        stats: document.getElementById('stats-content'),
        cameras: document.getElementById('cameras-list'),
        fog: document.getElementById('fog-content'),
        psx: document.getElementById('psx-content'),
      };

      // Setup toolbar buttons
      this.setupToolbar();

      // Setup PSX settings
      this.setupPSXSettings();

      // Setup fog controls
      this.setupFogControls();
    },

    /**
     * Setup toolbar buttons
     */
    setupToolbar: function() {
      const self = this;

      document.getElementById('editor-btn-play').addEventListener('click', function() {
        self.play();
      });

      document.getElementById('editor-btn-stop').addEventListener('click', function() {
        self.stop();
      });

      document.getElementById('editor-btn-save').addEventListener('click', function() {
        self.saveScene();
      });

      document.getElementById('editor-btn-load').addEventListener('click', function() {
        self.loadScene();
      });

      document.getElementById('editor-btn-undo').addEventListener('click', function() {
        self.undo();
      });

      document.getElementById('editor-btn-redo').addEventListener('click', function() {
        self.redo();
      });

      document.getElementById('editor-btn-grid').addEventListener('click', function() {
        self.toggleGrid();
      });

      document.getElementById('editor-btn-snap').addEventListener('click', function() {
        self.toggleSnap();
      });

      const snapSize = document.getElementById('editor-snap-size');
      if (snapSize) snapSize.addEventListener('change', function() {
        self.gridSize = parseFloat(this.value) || 1;
        self.rebuildGrid();
      });

      document.getElementById('editor-btn-focus').addEventListener('click', function() {
        self.focusOn(self.selectedObject);
      });

      document.getElementById('editor-btn-frame').addEventListener('click', function() {
        self.focusOn(null);
      });
      document.getElementById('editor-btn-cube').addEventListener('click', function() { self.createPrimitive('cube'); });
      document.getElementById('editor-btn-sphere').addEventListener('click', function() { self.createPrimitive('sphere'); });
      document.getElementById('editor-btn-cylinder').addEventListener('click', function() { self.createPrimitive('cylinder'); });
      document.getElementById('editor-btn-plane').addEventListener('click', function() { self.createPrimitive('plane'); });
      document.getElementById('editor-btn-new').addEventListener('click', function() { self.newScene(); });
      document.getElementById('editor-btn-export').addEventListener('click', function() { self.saveScene(); });
      document.getElementById('editor-btn-light').addEventListener('click', function() { self.createPrimitive('light'); });
      document.getElementById('editor-btn-duplicate').addEventListener('click', function() { self.duplicateSelected(); });
      document.getElementById('editor-btn-delete').addEventListener('click', function() { self.deleteSelected(); });
    },

    /**
     * Setup PSX settings panel
     */
    setupPSXSettings: function() {
      const self = this;

      const hardwareSelect = document.getElementById('psx-hardware-profile');
      if (hardwareSelect) hardwareSelect.addEventListener('change', function() {
        PSXRenderer.setHardwareProfile(this.value);
        self.updateStats();
      });

      document.getElementById('psx-resolution').addEventListener('change', function() {
        const [w, h] = this.value.split('x').map(Number);
        PSXRenderer.setResolution(w, h);
      });

      document.getElementById('psx-dithering').addEventListener('change', function() {
        PSXRenderer.updateConfig({ dithering: this.checked });
      });

      document.getElementById('psx-affine').addEventListener('change', function() {
        PSXRenderer.updateConfig({ affineMapping: this.checked });
      });

      document.getElementById('psx-snapping').addEventListener('change', function() {
        PSXRenderer.updateConfig({ vertexSnapping: this.checked });
      });

      document.getElementById('psx-scanlines').addEventListener('change', function() {
        PSXRenderer.updateConfig({ scanlines: this.checked });
      });

      document.getElementById('psx-crt').addEventListener('change', function() {
        PSXRenderer.updateConfig({ crtEffect: this.checked });
      });
    },

    /**
     * Setup fog controls
     */
    setupFogControls: function() {
      const self = this;

      document.getElementById('fog-enabled').addEventListener('change', function() {
        PSXRenderer.updateConfig({ fogEnabled: this.checked });
        if (self.scene) {
          self.scene.fog = this.checked ? new THREE.FogExp2(0x0a0a12, 0.02) : null;
        }
      });

      document.getElementById('fog-color').addEventListener('input', function() {
        const color = parseInt(this.value.replace('#', ''), 16);
        PSXRenderer.updateConfig({ fogColor: color });
        if (self.scene && self.scene.fog) {
          self.scene.fog.color.set(color);
        }
      });

      document.getElementById('fog-near').addEventListener('input', function() {
        const val = parseFloat(this.value);
        PSXRenderer.updateConfig({ fogNear: val });
        if (self.scene && self.scene.fog) {
          self.scene.fog.near = val;
        }
      });

      document.getElementById('fog-far').addEventListener('input', function() {
        const val = parseFloat(this.value);
        PSXRenderer.updateConfig({ fogFar: val });
        if (self.scene && self.scene.fog) {
          self.scene.fog.far = val;
        }
      });

      document.getElementById('ambient-intensity').addEventListener('input', function() {
        const val = parseFloat(this.value) / 100;
        self.scene.children.forEach(function(child) {
          if (child instanceof THREE.AmbientLight) {
            child.intensity = val;
          }
        });
      });
    },

    /**
     * Setup editor input
     */
    setupInput: function() {
      const self = this;
      const surface = this.inputSurface();

      surface.addEventListener('click', function(e) {
        if (!self.isVisible) return;

        if (self.inEditorPanel(e)) return;
        const viewport = document.getElementById('editor-viewport');
        const rect = (viewport || self.container).getBoundingClientRect();
        self.mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        self.mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

        self.raycaster.setFromCamera(self.mouse, self.editorCamera);
        const intersects = self.raycaster.intersectObjects(self.scene.children, true).filter(hit => !(hit.object.userData && hit.object.userData.editorHelper));

        if (intersects.length > 0) {
          let target = intersects[0].object;
          while (target.parent && target.parent !== self.scene && target.parent.type !== 'Scene') target = target.parent;
          self.selectObject(target);
        } else {
          self.deselectObject();
        }
      });

      // Keyboard shortcuts
      document.addEventListener('keydown', function(e) {
        if (!self.isVisible) return;
        const tag = e.target && e.target.tagName ? e.target.tagName.toLowerCase() : '';
        if (['input','textarea','select'].includes(tag) || (e.target && e.target.isContentEditable)) return;

        if (e.ctrlKey && e.code === 'KeyZ') {
          e.preventDefault();
          self.undo();
        } else if (e.ctrlKey && e.code === 'KeyY') {
          e.preventDefault();
          self.redo();
        } else if (e.code === 'Delete') {
          e.preventDefault();
          self.deleteSelected();
        } else if (e.ctrlKey && e.code === 'KeyS') {
          e.preventDefault(); self.saveScene();
        } else if (e.ctrlKey && e.code === 'KeyD') {
          e.preventDefault(); self.duplicateSelected();
        } else if (e.code === 'KeyG') {
          self.toggleGrid();
        } else if (e.code === 'KeyS') {
          self.toggleSnap();
        } else if (e.code === 'KeyF') {
          self.focusOn(self.selectedObject);
        } else if (e.code === 'KeyA' && e.shiftKey) {
          self.focusOn(null);
        } else if (e.code === 'Escape' && self.pendingAsset) {
          self.setPendingAsset(null);
        }
      });
    },

    /**
     * Drag objects in the viewport with the left mouse button.
     *  - drag on empty space with a pending asset -> place that asset there
     *  - drag a selected object -> move it on the ground plane
     *  - Shift + drag -> move it vertically
     */
    setupViewportDrag: function() {
      const self = this;
      const surface = this.inputSurface();

      const toViewport = function(e) {
        const viewport = document.getElementById('editor-viewport') || self.container;
        const rect = viewport.getBoundingClientRect();
        return new THREE.Vector2(
          ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1,
          -((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1
        );
      };

      const pickAt = function(e) {
        self.mouse.copy(toViewport(e));
        self.raycaster.setFromCamera(self.mouse, self.editorCamera);
        const hits = self.raycaster.intersectObjects(self.scene.children, true)
          .filter(hit => !(hit.object.userData && hit.object.userData.editorHelper));
        return hits.length ? hits[0] : null;
      };

      surface.addEventListener('mousedown', function(e) {
        if (!self.isVisible || e.button !== 0) return;
        if (self.inEditorPanel(e)) return;

        const hit = pickAt(e);

        // Placing a new asset from the browser: drop it wherever the user clicks.
        if (self.pendingAsset && !hit) {
          self.placeAssetAt(self.pendingAsset, e);
          return;
        }

        // Dragging an existing object.
        let target = hit ? hit.object : null;
        while (target && target.parent && target.parent !== self.scene && target.parent.type !== 'Scene') target = target.parent;
        if (!target || target === self.scene) return;

        self.selectObject(target);
        const d = self.drag;
        d.active = true;
        d.object = target;
        d.mode = e.shiftKey ? 'y' : 'xz';
        d.startY = e.clientY;
        d.startHeight = target.position.y;
        if (d.mode === 'xz') {
          d.plane.set(new THREE.Vector3(0, 1, 0), -target.position.y);
          const point = new THREE.Vector3();
          if (self.raycaster.ray.intersectPlane(d.plane, point)) {
            d.offset.copy(target.position).sub(point);
          } else {
            d.offset.set(0, 0, 0);
          }
        }
        e.preventDefault();
      });

      surface.addEventListener('mousemove', function(e) {
        const d = self.drag;
        if (!self.isVisible || !d.active || !d.object) return;
        if (d.mode === 'y') {
          d.object.position.y = Math.max(0, d.startHeight + (d.startY - e.clientY) * 0.02);
        } else {
          self.mouse.copy(toViewport(e));
          self.raycaster.setFromCamera(self.mouse, self.editorCamera);
          const point = new THREE.Vector3();
          if (self.raycaster.ray.intersectPlane(d.plane, point)) {
            const next = point.add(d.offset);
            if (self.snapToGrid) {
              next.x = Math.round(next.x / self.gridSize) * self.gridSize;
              next.z = Math.round(next.z / self.gridSize) * self.gridSize;
            }
            d.object.position.x = next.x;
            d.object.position.z = next.z;
          }
        }
        self.updateInspector(self.drag.object);
      });

      const endDrag = function() {
        const d = self.drag;
        if (d.active) {
          d.active = false;
          d.object = null;
          d.mode = null;
          self.saveState();
        }
      };
      surface.addEventListener('mouseup', endDrag);
      surface.addEventListener('mouseleave', endDrag);
    },

    /** Place an asset definition at the point under the cursor. */
    placeAssetAt: function(asset, e) {
      if (!asset || !this.scene) return null;
      const obj = asset.create();
      if (!obj) return null;

      const viewport = document.getElementById('editor-viewport') || this.container;
      const rect = viewport.getBoundingClientRect();
      this.mouse.x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      this.mouse.y = -((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
      this.raycaster.setFromCamera(this.mouse, this.editorCamera);

      const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
      const point = new THREE.Vector3();
      let x = this.orbitTarget.x, z = this.orbitTarget.z;
      if (this.raycaster.ray.intersectPlane(ground, point)) {
        x = point.x; z = point.z;
      }
      if (this.snapToGrid) {
        x = Math.round(x / this.gridSize) * this.gridSize;
        z = Math.round(z / this.gridSize) * this.gridSize;
      }
      obj.position.set(x, obj.position.y || 0, z);
      if (obj.userData && obj.userData.psxEntity === 'trigger') obj.position.y = 1;

      this.scene.add(obj);
      this.registerGameplayObject(obj);
      this.selectObject(obj);
      this.setPendingAsset(null);
      this.saveState();
      this.updateStats();
      return obj;
    },

    /** Highlight the asset that the next viewport click will place. */
    setPendingAsset: function(asset) {
      this.pendingAsset = asset || null;
      const panel = document.getElementById('asset-list');
      if (!panel) return;
      panel.querySelectorAll('.asset-item').forEach(function(item) {
        item.classList.toggle('armed', !!(asset && item.dataset.name === asset.name));
      });
      const hint = document.getElementById('asset-placement-hint');
      if (hint) {
        hint.style.display = asset ? 'block' : 'none';
        if (asset) hint.textContent = 'Klikni do viewportu pro umístění: ' + asset.name + '  (Esc zruší)';
      }
    },

    /**
     * Wire an editor-created object into the running game systems, so what you
     * place in the editor actually collides / is pickable / attacks you.
     */
    registerGameplayObject: function(obj) {
      const sm = this.game && this.game.sceneManager;
      if (!sm) return;
      const ud = obj.userData || {};
      if (ud.collider) {
        obj.updateMatrixWorld(true);
        const existing = sm.colliders.some(function(c) { return c.object === obj; });
        if (!existing) sm.colliders.push({ object: obj, box: new THREE.Box3().setFromObject(obj) });
      }
      if (ud.interactive) {
        if (sm.interactiveObjects.indexOf(obj) === -1) sm.interactiveObjects.push(obj);
        if (global.PSXDemoLevel && global.PSXDemoLevel.items && ud.type === 'item' &&
            global.PSXDemoLevel.items.indexOf(obj) === -1) {
          global.PSXDemoLevel.items.push(obj);
        }
      }
      if (ud.type === 'enemy' && ud.ai) {
        if (sm.enemies.indexOf(obj) === -1) sm.enemies.push(obj);
        if (global.PSXDemoLevel && global.PSXDemoLevel.enemies &&
            global.PSXDemoLevel.enemies.indexOf(obj) === -1) {
          global.PSXDemoLevel.enemies.push(obj);
        }
      }
      if (ud.type === 'door') {
        if (sm.doors.indexOf(obj) === -1) sm.doors.push(obj);
        if (global.PSXDemoLevel && global.PSXDemoLevel.doors &&
            global.PSXDemoLevel.doors.indexOf(obj) === -1) {
          global.PSXDemoLevel.doors.push(obj);
        }
      }
    },

    /**
     * Select object
     */
    selectObject: function(object) {
      // Deselect previous
      if (this.selectedObject) {
        this.deselectObject();
      }

      this.selectedObject = object;

      // Use a helper outline instead of replacing the object's material. This
      // preserves material arrays, textures, and the original render appearance.
      if (this.selectionHelper && this.selectionHelper.parent) this.selectionHelper.parent.remove(this.selectionHelper);
      this.selectionHelper = new THREE.BoxHelper(object, 0x00ff66);
      this.selectionHelper.userData.editorHelper = true;
      this.scene.add(this.selectionHelper);

      // Update inspector
      this.updateInspector(object);

      // Update hierarchy
      this.updateHierarchy();
    },

    /**
     * Deselect object
     */
    deselectObject: function() {
      if (this.selectionHelper && this.selectionHelper.parent) this.selectionHelper.parent.remove(this.selectionHelper);
      this.selectionHelper = null;
      this.selectedObject = null;
      this.panels.inspector.innerHTML = '<div class="inspector-empty">Select an object to inspect</div>';
      this.updateHierarchy();
    },

    /**
     * Update inspector panel
     */
    updateInspector: function(object) {
      const self = this;
      const userData = object.userData || {};

      let html = `
        <div class="inspector-section">
          <div class="inspector-label">Name:</div>
          <input type="text" id="insp-name" value="${object.name || ''}" class="inspector-input">
        </div>
        <div class="inspector-section">
          <div class="inspector-label">Type:</div>
          <div class="inspector-value">${object.type || 'Object'}</div>
        </div>
        <div class="inspector-section">
          <div class="inspector-label">Position:</div>
          <div class="inspector-vector">
            <input type="number" id="insp-pos-x" value="${object.position.x.toFixed(2)}" step="0.1" class="inspector-input">
            <input type="number" id="insp-pos-y" value="${object.position.y.toFixed(2)}" step="0.1" class="inspector-input">
            <input type="number" id="insp-pos-z" value="${object.position.z.toFixed(2)}" step="0.1" class="inspector-input">
          </div>
        </div>
        <div class="inspector-section">
          <div class="inspector-label">Rotation:</div>
          <div class="inspector-vector">
            <input type="number" id="insp-rot-x" value="${(object.rotation.x * 180 / Math.PI).toFixed(1)}" step="1" class="inspector-input">
            <input type="number" id="insp-rot-y" value="${(object.rotation.y * 180 / Math.PI).toFixed(1)}" step="1" class="inspector-input">
            <input type="number" id="insp-rot-z" value="${(object.rotation.z * 180 / Math.PI).toFixed(1)}" step="1" class="inspector-input">
          </div>
        </div>
        <div class="inspector-section">
          <div class="inspector-label">Scale:</div>
          <div class="inspector-vector">
            <input type="number" id="insp-scale-x" value="${object.scale.x.toFixed(2)}" step="0.1" class="inspector-input">
            <input type="number" id="insp-scale-y" value="${object.scale.y.toFixed(2)}" step="0.1" class="inspector-input">
            <input type="number" id="insp-scale-z" value="${object.scale.z.toFixed(2)}" step="0.1" class="inspector-input">
          </div>
        </div>
      `;

      // Editable material and visibility properties
      html += `<div class="inspector-section"><label class="inspector-label">Visible <input type="checkbox" id="insp-visible" ${object.visible ? 'checked' : ''}></label></div>`;

      // Light controls
      if (object.isLight) {
        html += `<div class="inspector-section"><div class="inspector-label">Light · ${object.type}</div>
          <label class="inspector-label">Color <input type="color" id="insp-light-color" value="#${object.color ? object.color.getHexString() : 'ffffff'}"></label>
          <label class="inspector-label">Intensity <input type="range" id="insp-light-intensity" min="0" max="5" step="0.05" value="${object.intensity}"></label>
          <label class="inspector-label">Cast shadow <input type="checkbox" id="insp-light-shadow" ${object.castShadow ? 'checked' : ''}></label>`;
        if (typeof object.distance === 'number' && object.distance !== undefined) {
          html += `<label class="inspector-label">Distance <input type="range" id="insp-light-distance" min="0" max="80" step="1" value="${object.distance || 0}"></label>`;
        }
        if (object.isSpotLight) {
          html += `<label class="inspector-label">Angle <input type="range" id="insp-light-angle" min="0.05" max="1.5" step="0.01" value="${object.angle}"></label>
                   <label class="inspector-label">Penumbra <input type="range" id="insp-light-penumbra" min="0" max="1" step="0.05" value="${object.penumbra}"></label>`;
        }
        html += `</div>`;
      }

      const materials = Array.isArray(object.material) ? object.material : (object.material ? [object.material] : []);
      const mat = materials.find(function(m) { return m && m.color; }) || null;
      if (mat) {
        html += `
          <div class="inspector-section">
            <div class="inspector-label">Material · ${mat.type}${materials.length > 1 ? ' (' + materials.length + ')' : ''}</div>
            <label class="inspector-label">Color <input type="color" id="insp-color" value="#${mat.color.getHexString()}"></label>
            <label class="inspector-label">Opacity <input type="range" id="insp-opacity" min="0.05" max="1" step="0.05" value="${typeof mat.opacity === 'number' ? mat.opacity : 1}"></label>
            <label class="inspector-label">Transparent <input type="checkbox" id="insp-transparent" ${mat.transparent ? 'checked' : ''}></label>
            ${mat.emissive ? `<label class="inspector-label">Emissive <input type="color" id="insp-emissive" value="#${mat.emissive.getHexString()}"></label>` : ''}
            <label class="inspector-label">Wireframe <input type="checkbox" id="insp-wireframe" ${mat.wireframe ? 'checked' : ''}></label>
            <label class="inspector-label">Flat shading <input type="checkbox" id="insp-flat" ${mat.flatShading ? 'checked' : ''}></label>
          </div>`;
      }

      // Shadow flags for meshes
      if (object.isMesh) {
        html += `<div class="inspector-section"><div class="inspector-label">Shadows</div>
          <label class="inspector-label">Cast <input type="checkbox" id="insp-cast-shadow" ${object.castShadow ? 'checked' : ''}></label>
          <label class="inspector-label">Receive <input type="checkbox" id="insp-receive-shadow" ${object.receiveShadow ? 'checked' : ''}></label>
        </div>`;
      }

      // Editable gameplay metadata for scene entities.
      html += `<div class="inspector-section"><div class="inspector-label">Gameplay Entity</div>
        <label class="inspector-label">Type <select id="insp-entity-type" class="inspector-input">
          <option value="">None</option><option value="playerSpawn">Player Spawn</option><option value="trigger">Trigger Volume</option>
          <option value="door">Door</option><option value="pickup">Pickup</option><option value="enemy">Enemy</option>
        </select></label>
        <label class="inspector-label">Enabled <input type="checkbox" id="insp-entity-enabled" ${userData.enabled !== false ? 'checked' : ''}></label>
        <label class="inspector-label">Event <input type="text" id="insp-entity-event" class="inspector-input" value="${String(userData.event || '').replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;')}"></label>
      </div>`;

      // Add userData properties
      if (Object.keys(userData).length > 0) {
        html += '<div class="inspector-section"><div class="inspector-label">Properties:</div>';
        for (const key in userData) {
          if (typeof userData[key] !== 'object') {
            html += `
              <div class="inspector-property">
                <span>${key}:</span>
                <span>${userData[key]}</span>
              </div>
            `;
          }
        }
        html += '</div>';
      }

      this.panels.inspector.innerHTML = html;
      const entityTypeSelect = document.getElementById('insp-entity-type');
      if (entityTypeSelect) entityTypeSelect.value = userData.psxEntity || '';

      // Setup input listeners
      this.setupInspectorInputs(object);
    },

    /**
     * Setup inspector input listeners
     */
    setupInspectorInputs: function(object) {
      const self = this;

      const updatePos = function() {
        const values = ['insp-pos-x','insp-pos-y','insp-pos-z'].map(id => Number(document.getElementById(id).value));
        if (!values.every(Number.isFinite)) { self.updateInspector(object); return; }
        object.position.set(values[0], values[1], values[2]);
        self.saveState();
      };

      const updateRot = function() {
        const values = ['insp-rot-x','insp-rot-y','insp-rot-z'].map(id => Number(document.getElementById(id).value));
        if (!values.every(Number.isFinite)) { self.updateInspector(object); return; }
        object.rotation.set(values[0] * Math.PI / 180, values[1] * Math.PI / 180, values[2] * Math.PI / 180);
        self.saveState();
      };

      const updateScale = function() {
        const values = ['insp-scale-x','insp-scale-y','insp-scale-z'].map(id => Number(document.getElementById(id).value));
        if (!values.every(Number.isFinite)) { self.updateInspector(object); return; }
        object.scale.set(values[0], values[1], values[2]);
        self.saveState();
      };

      ['insp-pos-x', 'insp-pos-y', 'insp-pos-z'].forEach(function(id) {
        document.getElementById(id).addEventListener('change', updatePos);
      });

      ['insp-rot-x', 'insp-rot-y', 'insp-rot-z'].forEach(function(id) {
        document.getElementById(id).addEventListener('change', updateRot);
      });

      ['insp-scale-x', 'insp-scale-y', 'insp-scale-z'].forEach(function(id) {
        document.getElementById(id).addEventListener('change', updateScale);
      });

      document.getElementById('insp-name').addEventListener('change', function() {
        object.name = this.value;
        self.updateHierarchy(); self.saveState();
      });
      const visible = document.getElementById('insp-visible');
      if (visible) visible.addEventListener('change', function() { object.visible = this.checked; self.saveState(); });
      const entityType = document.getElementById('insp-entity-type');
      if (entityType) { entityType.value = object.userData && object.userData.psxEntity || ''; entityType.addEventListener('change', function() { object.userData.psxEntity = this.value; if (!this.value) delete object.userData.psxEntity; self.saveState(); self.updateHierarchy(); }); }
      const entityEnabled = document.getElementById('insp-entity-enabled');
      if (entityEnabled) entityEnabled.addEventListener('change', function() { object.userData.enabled = this.checked; self.saveState(); });
      const entityEvent = document.getElementById('insp-entity-event');
      if (entityEvent) entityEvent.addEventListener('change', function() { object.userData.event = this.value; self.saveState(); });
      const color = document.getElementById('insp-color');
      if (color && object.material) {
        const target = Array.isArray(object.material)
          ? (object.material.find(function(m) { return m && m.color; }) || null)
          : object.material;
        if (target) {
          color.addEventListener('input', function() { target.color.set(this.value); });
          color.addEventListener('change', function() { self.saveState(); self.updateStats(); });
        }
      }
      const opacity = document.getElementById('insp-opacity');
      if (opacity && object.material) {
        opacity.addEventListener('input', function() {
          const v = parseFloat(this.value);
          (Array.isArray(object.material) ? object.material : [object.material]).forEach(function(m) {
            if (!m || !m.color) return;
            m.opacity = v;
            m.transparent = v < 1;
            m.needsUpdate = true;
          });
        });
        opacity.addEventListener('change', function() { self.saveState(); });
      }
      const transparent = document.getElementById('insp-transparent');
      if (transparent && object.material) transparent.addEventListener('change', function() {
        (Array.isArray(object.material) ? object.material : [object.material]).forEach(function(m) {
          if (!m || !m.color) return;
          m.transparent = this.checked; m.needsUpdate = true;
        }.bind(this));
        self.saveState();
      });
      const emissive = document.getElementById('insp-emissive');
      if (emissive && object.material) emissive.addEventListener('input', function() {
        (Array.isArray(object.material) ? object.material : [object.material]).forEach(function(m) {
          if (m && m.emissive) m.emissive.set(this.value);
        }.bind(this));
      });
      if (emissive) emissive.addEventListener('change', function() { self.saveState(); });
      const wire = document.getElementById('insp-wireframe');
      if (wire && object.material) wire.addEventListener('change', function() {
        (Array.isArray(object.material) ? object.material : [object.material]).forEach(function(m) {
          if (m && m.color) m.wireframe = this.checked;
        }.bind(this));
        self.saveState();
      });
      const flat = document.getElementById('insp-flat');
      if (flat && object.material) flat.addEventListener('change', function() {
        (Array.isArray(object.material) ? object.material : [object.material]).forEach(function(m) {
          if (!m || !m.color) return;
          m.flatShading = this.checked; m.needsUpdate = true;
        }.bind(this));
        self.saveState();
      });

      // Light controls
      if (object.isLight) {
        const bind = function(id, fn, evt) {
          const el = document.getElementById(id);
          if (el) el.addEventListener(evt || 'input', fn);
        };
        bind('insp-light-color', function() { object.color.set(this.value); });
        bind('insp-light-intensity', function() { object.intensity = parseFloat(this.value); });
        bind('insp-light-distance', function() { object.distance = parseFloat(this.value); });
        bind('insp-light-angle', function() { object.angle = parseFloat(this.value); });
        bind('insp-light-penumbra', function() { object.penumbra = parseFloat(this.value); });
        ['insp-light-color','insp-light-intensity','insp-light-distance','insp-light-angle','insp-light-penumbra']
          .forEach(function(id) {
            const el = document.getElementById(id);
            if (el) el.addEventListener('change', function() { self.saveState(); });
          });
        bind('insp-light-shadow', function() { object.castShadow = this.checked; }, 'change');
      }

      // Shadow flags
      const castShadow = document.getElementById('insp-cast-shadow');
      if (castShadow) castShadow.addEventListener('change', function() {
        object.castShadow = this.checked;
        object.traverse(function(c) { if (c.isMesh) c.castShadow = this.checked; }.bind(this));
        self.saveState();
      });
      const receiveShadow = document.getElementById('insp-receive-shadow');
      if (receiveShadow) receiveShadow.addEventListener('change', function() {
        object.receiveShadow = this.checked;
        object.traverse(function(c) { if (c.isMesh) c.receiveShadow = this.checked; }.bind(this));
        self.saveState();
      });
    },

    /**
     * Update hierarchy tree
     */
    updateHierarchy: function() {
      const self = this;

      // The demo level builds thousands of individual boxes. Rendering every
      // node as a DOM row made the panel unusably slow (and froze clicks), so
      // deep subtrees collapse into a single summary row unless the user opens
      // them explicitly.
      const expanded = this.expandedGroups || (this.expandedGroups = new Set());
      const DEPTH_LIMIT = 2;
      const ROW_LIMIT = 1200;
      let rows = 0;
      let truncated = false;

      const buildTree = function(object, level, depth) {
        if (rows >= ROW_LIMIT) { truncated = true; return ''; }
        let html = '';
        const indent = '&nbsp;'.repeat(level * 3);
        const isSelected = object === self.selectedObject;

        const visibleChildren = (object.children || []).filter(function(c) {
          return !(c.userData && c.userData.editorHelper);
        });
        const hasChildren = visibleChildren.length > 0;
        const deep = hasChildren && depth >= DEPTH_LIMIT && !expanded.has(object.id);
        const typeIcon = object.isLight ? '☀' : object.isMesh ? '▣' : object.isGroup ? '▤' : '•';

        rows++;
        html += `
          <div class="hierarchy-item ${isSelected ? 'selected' : ''}" data-id="${object.id}">
            ${indent}${typeIcon} ${object.name || object.type}
            ${hasChildren ? `<button class="hier-btn hier-exp" data-id="${object.id}" title="${deep ? 'Rozbalit' : 'Sbalit'}">${deep ? '▸' : '▾'}</button>` : ''}
            ${deep ? `<span class="hier-count">${visibleChildren.length}</span>` : ''}
            <span class="hierarchy-actions">
              <button class="hier-btn hier-vis" data-id="${object.id}" title="Viditelnost">${object.visible ? '👁' : '🚫'}</button>
              <button class="hier-btn hier-del" data-id="${object.id}" title="Smazat">✕</button>
            </span>
          </div>
        `;

        if (hasChildren && !deep) {
          visibleChildren.forEach(function(child) {
            html += buildTree(child, level + 1, depth + 1);
          });
        }

        return html;
      };

      let html = buildTree(this.scene, 0, 0);
      if (truncated) html += '<div class="hier-truncated">… zobrazeno prvních ' + rows + ' objektů (zbývající jsou ve scéně)</div>';
      this.panels.hierarchy.innerHTML = html;

      // Add click handlers
      this.panels.hierarchy.querySelectorAll('.hierarchy-item').forEach(function(item) {
        item.addEventListener('click', function(e) {
          if (e.target.classList.contains('hier-btn')) return;
          const id = parseInt(this.dataset.id);
          const obj = self.scene.getObjectById(id);
          if (obj) self.selectObject(obj);
        });
      });

      this.panels.hierarchy.querySelectorAll('.hier-exp').forEach(function(btn) {
        btn.addEventListener('click', function(e) {
          e.stopPropagation();
          const id = parseInt(this.dataset.id);
          if (expanded.has(id)) expanded.delete(id); else expanded.add(id);
          self.updateHierarchy();
        });
      });

      this.panels.hierarchy.querySelectorAll('.hier-vis').forEach(function(btn) {
        btn.addEventListener('click', function(e) {
          e.stopPropagation();
          const obj = self.scene.getObjectById(parseInt(this.dataset.id));
          if (!obj) return;
          obj.visible = !obj.visible;
          self.saveState();
          self.updateHierarchy();
        });
      });

      this.panels.hierarchy.querySelectorAll('.hier-del').forEach(function(btn) {
        btn.addEventListener('click', function(e) {
          e.stopPropagation();
          const obj = self.scene.getObjectById(parseInt(this.dataset.id));
          if (!obj || obj === self.scene) return;
          self.selectObject(obj);
          self.deleteSelected();
        });
      });
    },

    /**
     * Update asset browser from PSXAssets (categories + search + placement)
     */
    updateAssets: function() {
      const self = this;
      const lib = global.PSXAssets;
      const items = document.getElementById('asset-items');
      const categorySelect = document.getElementById('asset-category');
      const search = document.getElementById('asset-search');
      if (!lib || !items) return;

      lib.registerAll();

      const CATEGORY_ICONS = {
        Primitives: '🔷', Props: '📦', Architecture: '🏗', Items: '🎒',
        Characters: '🧟', Gameplay: '⚙', Lights: '💡', Vehicles: '🚗',
      };

      const renderCategories = function() {
        if (!categorySelect) return;
        const cats = lib.categories();
        categorySelect.innerHTML = '<option value="all">Všechny kategorie</option>' +
          cats.map(function(c) {
            const count = lib.list(c).length;
            return '<option value="' + c + '">' + (CATEGORY_ICONS[c] || '•') + ' ' + c + ' (' + count + ')</option>';
          }).join('');
      };

      const render = function() {
        const cat = categorySelect ? categorySelect.value : 'all';
        const query = search ? search.value : '';
        const assets = lib.list(cat, query);
        if (!assets.length) {
          items.innerHTML = '<div class="asset-empty">Nic nenalezeno</div>';
          return;
        }
        items.innerHTML = assets.map(function(a) {
          return '<div class="asset-item" data-name="' + a.name + '" title="' + (a.tags || []).join(', ') + '">' +
            '<div class="asset-icon">' + (a.icon || (CATEGORY_ICONS[a.category] || '🔷')) + '</div>' +
            '<div class="asset-name">' + a.name + '</div></div>';
        }).join('');

        items.querySelectorAll('.asset-item').forEach(function(el) {
          const asset = lib.find(el.dataset.name);
          if (!asset) return;

          // Single click arms the asset: the next viewport click places it.
          el.addEventListener('click', function() {
            self.setPendingAsset(self.pendingAsset === asset ? null : asset);
          });

          // Double click still drops it at the orbit pivot, for quick blockout.
          el.addEventListener('dblclick', function() {
            const obj = asset.create();
            if (!obj) return;
            const spawn = self.orbitTarget.clone();
            obj.position.set(
              self.snapToGrid ? Math.round(spawn.x / self.gridSize) * self.gridSize : spawn.x,
              obj.position.y || 0,
              self.snapToGrid ? Math.round(spawn.z / self.gridSize) * self.gridSize : spawn.z
            );
            if (obj.userData && obj.userData.psxEntity === 'trigger') obj.position.y = 1;
            self.scene.add(obj);
            self.registerGameplayObject(obj);
            self.selectObject(obj);
            self.setPendingAsset(null);
            self.saveState(); self.updateStats();
          });
        });

        if (self.pendingAsset) self.setPendingAsset(self.pendingAsset);
      };

      renderCategories();
      render();

      if (categorySelect && !categorySelect.dataset.bound) {
        categorySelect.dataset.bound = '1';
        categorySelect.addEventListener('change', render);
      }
      if (search && !search.dataset.bound) {
        search.dataset.bound = '1';
        search.addEventListener('input', render);
      }
    },

    /**
     * Update statistics panel
     */
    updateStats: function() {
      const scene = this.scene;
      if (PSXRenderer.estimateMemory) PSXRenderer.estimateMemory(scene);
      const stats = PSXRenderer.getStats();

      let meshCount = 0;
      let lightCount = 0;
      let totalVertices = 0;
      let totalTriangles = 0;

      scene.traverse(function(obj) {
        if (obj instanceof THREE.Mesh) {
          meshCount++;
          if (obj.geometry) {
            totalVertices += obj.geometry.attributes.position ? obj.geometry.attributes.position.count : 0;
            totalTriangles += obj.geometry.index ? obj.geometry.index.count / 3 : obj.geometry.attributes.position ? obj.geometry.attributes.position.count / 3 : 0;
          }
        } else if (obj instanceof THREE.Light) {
          lightCount++;
        }
      });

      const html = `
        <div class="stat-item"><span>Meshes:</span><span>${meshCount}</span></div>
        <div class="stat-item"><span>Lights:</span><span>${lightCount}</span></div>
        <div class="stat-item"><span>Vertices:</span><span>${totalVertices}</span></div>
        <div class="stat-item"><span>Triangles:</span><span>${Math.round(totalTriangles)}</span></div>
        <div class="stat-item"><span>Draw Calls:</span><span>${stats.drawCalls}</span></div>
        <div class="stat-item"><span>FPS:</span><span>${stats.fps}</span></div>
        <div class="stat-item"><span>VRAM budget:</span><span>${(stats.vramUsed / 1024).toFixed(1)} / ${(stats.vramTotal / 1024).toFixed(0)} KB</span></div>
        <div class="stat-item"><span>Estimated RAM:</span><span>${(stats.ramUsed / 1048576).toFixed(2)} / ${(stats.ramTotal / 1048576).toFixed(0)} MB</span></div>
        <div class="stat-item"><span>Profile:</span><span>${stats.hardwareProfile}</span></div>
      `;

      this.panels.stats.innerHTML = html;
    },

    /** True for values that survive a JSON round-trip unchanged (no THREE refs, no cycles). */
    isPlainUserDataValue: function(value, seen) {
      seen = seen || new WeakSet();
      if (value === null) return true;
      const t = typeof value;
      if (t === 'string' || t === 'number' || t === 'boolean') return true;
      if (t !== 'object') return false;
      if (seen.has(value)) return false;
      seen.add(value);
      // Vector3/Euler/Color/Matrix and every THREE resource carry class prototypes
      // and (for Object3D) parent/child cycles — never JSON-plain.
      if (value.constructor !== Object) return false;
      if (Array.isArray(value)) return value.every(v => this.isPlainUserDataValue(v, seen));
      return Object.keys(value).every(k => this.isPlainUserDataValue(value[k], seen));
    },

    /**
     * Snapshot of the JSON-safe part of userData for the undo history.
     *
     * The scene's userData holds live Three.js references (doorPivot, buildingGroup,
     * glow, character bones, physics vectors). Stringifying those makes Object3D.toJSON
     * recurse through parent/child links forever — "Maximum call stack size exceeded" —
     * which used to break every editor action. Only plain data is captured; the live
     * references stay on the object and are re-attached by restoreUserData.
     */
    historyUserData: function(userData) {
      const plain = {};
      if (!userData || typeof userData !== 'object') return plain;
      Object.keys(userData).forEach(function(key) {
        if (this.isPlainUserDataValue(userData[key])) plain[key] = userData[key];
      }.bind(this));
      return JSON.parse(JSON.stringify(plain));
    },

    /** Re-apply a history snapshot without clobbering live Three.js references. */
    restoreUserData: function(obj, snapshot) {
      const ud = obj.userData || (obj.userData = {});
      const kept = snapshot || {};
      // Drop plain keys that existed at save time and are gone now (undo of an edit),
      // but never delete object-valued entries — those are the live refs.
      Object.keys(ud).forEach(function(key) {
        if (key in kept) return;
        const v = ud[key];
        if (v === null || typeof v !== 'object') delete ud[key];
      });
      Object.keys(kept).forEach(function(key) {
        const cur = ud[key];
        if (cur && typeof cur === 'object') return; // live ref (bones/glow/target/pivot/vector)
        ud[key] = kept[key];
      });
    },

    /** Save reversible object references and transforms; this preserves custom demo geometry. */
    saveState: function() {
      if (!this.scene) return;
      const state = { objects: [], selected: this.selectedObject || null };
      this.scene.traverse(function(obj) {
        if (obj === this.scene) return;
        state.objects.push({ object: obj, parent: obj.parent, name: obj.name,
          position: obj.position.toArray(), rotation: [obj.rotation.x, obj.rotation.y, obj.rotation.z],
          scale: obj.scale.toArray(), visible: obj.visible, userData: this.historyUserData(obj.userData),
          materials: (Array.isArray(obj.material) ? obj.material : (obj.material ? [obj.material] : [])).map(m => ({ material:m, color:m && m.color ? m.color.getHex() : null, wireframe:m && m.wireframe, flatShading:m && m.flatShading, opacity:m && m.opacity, transparent:m && m.transparent })) });
      }.bind(this));
      if (this.historyIndex < this.history.length - 1) this.history = this.history.slice(0, this.historyIndex + 1);
      // Avoid flooding history with identical consecutive snapshots.
      const signature = state.objects.map(o => [o.object.id,o.name,...o.position,...o.rotation,...o.scale,o.visible,JSON.stringify(o.userData),JSON.stringify(o.materials.map(m=>[m.color,m.wireframe,m.flatShading,m.opacity,m.transparent]))].join(',')).join('|');
      if (this.history.length && this.history[this.history.length - 1].signature === signature) return;
      state.signature = signature;
      this.history.push(state);
      if (this.history.length > this.maxHistory) this.history.shift();
      this.historyIndex = this.history.length - 1;
    },

    /**
     * Undo last action
     */
    undo: function() {
      if (this.historyIndex > 0) {
        this.historyIndex--;
        this.restoreState(this.history[this.historyIndex]);
      }
    },

    /**
     * Redo last undone action
     */
    redo: function() {
      if (this.historyIndex < this.history.length - 1) {
        this.historyIndex++;
        this.restoreState(this.history[this.historyIndex]);
      }
    },

    /** Restore scene membership and transforms for reliable create/delete/transform undo. */
    restoreState: function(state) {
      if (!state || !this.scene) return;
      const wanted = new Set(state.objects.map(entry => entry.object));
      const current = [];
      this.scene.traverse(obj => { if (obj !== this.scene) current.push(obj); });
      current.filter(obj => !wanted.has(obj)).forEach(obj => { if (obj.parent) obj.parent.remove(obj); });
      state.objects.forEach(entry => {
        const obj = entry.object;
        const parent = entry.parent && (entry.parent === this.scene || wanted.has(entry.parent)) ? entry.parent : this.scene;
        if (obj.parent !== parent) { if (obj.parent) obj.parent.remove(obj); parent.add(obj); }
        obj.name = entry.name; obj.position.fromArray(entry.position);
        obj.rotation.set(entry.rotation[0], entry.rotation[1], entry.rotation[2]);
        obj.scale.fromArray(entry.scale); obj.visible = entry.visible; this.restoreUserData(obj, entry.userData);
        (entry.materials || []).forEach(m => { if (m.material) { if (m.color != null && m.material.color) m.material.color.setHex(m.color); if (m.wireframe != null) m.material.wireframe = m.wireframe; if (m.flatShading != null) m.material.flatShading = m.flatShading; if (m.opacity != null) m.material.opacity = m.opacity; if (m.transparent != null) m.material.transparent = m.transparent; m.material.needsUpdate = true; } });
      });
      this.selectedObject = state.selected && wanted.has(state.selected) ? state.selected : null;
      if (this.selectedObject) this.updateInspector(this.selectedObject);
      else if (this.panels.inspector) this.panels.inspector.innerHTML = '<div class="inspector-empty">Select an object to inspect</div>';
      this.updateHierarchy(); this.updateStats();
    },

    /** Create useful primitives directly in the editor viewport. */
    createPrimitive: function(kind) {
      if (!this.scene) return;
      let obj;
      if (kind === 'cube') {
        obj = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: 0x8a9bb5 }));
        obj.name = 'Cube';
      } else if (kind === 'sphere') {
        obj = new THREE.Mesh(new THREE.SphereGeometry(0.5, 8, 6), new THREE.MeshLambertMaterial({ color: 0x8a9bb5, flatShading: true }));
        obj.name = 'Sphere';
      } else if (kind === 'cylinder') {
        obj = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 1, 8), new THREE.MeshLambertMaterial({ color: 0x8a9bb5, flatShading: true }));
        obj.name = 'Cylinder';
      } else if (kind === 'plane') {
        obj = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), new THREE.MeshLambertMaterial({ color: 0x6d7766, side: THREE.DoubleSide }));
        obj.rotation.x = -Math.PI / 2;
        obj.name = 'Plane';
      } else if (kind === 'light') {
        obj = new THREE.PointLight(0xffd7a0, 1, 12);
        obj.name = 'Point Light';
        const marker = new THREE.Mesh(new THREE.SphereGeometry(0.12, 6, 4), new THREE.MeshBasicMaterial({ color: 0xffd7a0 }));
        marker.name = 'Light Marker';
        obj.add(marker);
      } else return;
      const target = this.selectedObject ? this.selectedObject.position : this.editorCamera.position.clone().multiplyScalar(0.25);
      obj.position.set(target.x, Math.max(0, target.y), target.z);
      if (this.snapToGrid) {
        obj.position.set(Math.round(obj.position.x / this.gridSize) * this.gridSize,
          Math.round(obj.position.y / this.gridSize) * this.gridSize,
          Math.round(obj.position.z / this.gridSize) * this.gridSize);
      }
      this.scene.add(obj);
      this.registerGameplayObject(obj);
      this.selectObject(obj);
      this.saveState();
      this.updateStats();
    },

    /** Duplicate selected object, including mesh geometry/material. */
    duplicateSelected: function() {
      const source = this.selectedObject;
      if (!source || source === this.scene) return;
      const clone = source.clone(true);
      clone.name = (source.name || source.type || 'Object') + ' Copy';
      clone.position.x += this.snapToGrid ? this.gridSize : 1;
      if (this.snapToGrid) clone.position.x = Math.round(clone.position.x / this.gridSize) * this.gridSize;
      this.scene.add(clone);
      // A duplicated door/enemy/item needs its own registry entries.
      this.registerGameplayObject(clone);
      this.selectObject(clone);
      this.saveState();
      this.updateStats();
    },

    /**
     * Delete selected object
     */
    deleteSelected: function() {
      if (!this.selectedObject || this.selectedObject === this.scene) return;

      const removed = this.selectedObject;
      // Detach from gameplay registries first, so a deleted door/enemy/item
      // cannot keep colliding or being picked up after it is gone.
      this.unregisterGameplayObject(removed);
      if (removed.parent) removed.parent.remove(removed);
      else this.scene.remove(removed);
      this.disposeObject(removed);
      this.deselectObject();
      this.saveState(); this.updateStats();
    },

    /** Remove an object from the scene manager's runtime registries. */
    unregisterGameplayObject: function(obj) {
      const sm = this.game && this.game.sceneManager;
      if (!sm) return;
      const drop = function(arr) {
        if (!arr) return;
        for (let i = arr.length - 1; i >= 0; i--) {
          const entry = arr[i];
          if (entry === obj || (entry && entry.object === obj) || (entry && entry.door === obj)) arr.splice(i, 1);
        }
      };
      drop(sm.colliders);
      drop(sm.interactiveObjects);
      drop(sm.enemies);
      drop(sm.doors);
      if (global.PSXDemoLevel) {
        drop(global.PSXDemoLevel.items);
        drop(global.PSXDemoLevel.enemies);
        drop(global.PSXDemoLevel.doors);
      }
    },

    /**
     * Free GPU resources of a removed subtree. Geometries and materials can be
     * shared between objects, so only release what nothing else still uses.
     */
    disposeObject: function(obj) {
      const scene = this.scene;
      const geometries = new Set(), materials = new Set();
      obj.traverse(function(node) {
        if (node.geometry) geometries.add(node.geometry);
        const mats = Array.isArray(node.material) ? node.material : (node.material ? [node.material] : []);
        mats.forEach(function(m) { if (m) materials.add(m); });
      });
      geometries.forEach(function(g) {
        let used = false;
        scene.traverse(function(node) { if (node.geometry === g) used = true; });
        if (!used) g.dispose();
      });
      materials.forEach(function(m) {
        let used = false;
        scene.traverse(function(node) {
          const mats = Array.isArray(node.material) ? node.material : (node.material ? [node.material] : []);
          if (mats.indexOf(m) !== -1) used = true;
        });
        if (!used) m.dispose();
      });
    },

    /** Recreate the grid helper for the current gridSize, keeping visibility. */
    rebuildGrid: function() {
      const wasVisible = this.gridVisible !== false;
      if (this.gridHelper) {
        if (this.gridHelper.parent) this.gridHelper.parent.remove(this.gridHelper);
        if (this.gridHelper.geometry) this.gridHelper.geometry.dispose();
        if (this.gridHelper.material) this.gridHelper.material.dispose();
        this.gridHelper = null;
      }
      const divisions = Math.max(2, Math.round(50 / this.gridSize));
      this.gridHelper = new THREE.GridHelper(50, divisions, 0x444444, 0x222222);
      this.gridHelper.userData.editorHelper = true;
      this.gridHelper.visible = wasVisible;
      this.gridVisible = wasVisible;
      this.scene.add(this.gridHelper);
      const btn = document.getElementById('editor-btn-grid');
      if (btn) btn.classList.toggle('active', wasVisible);
    },

    /**
     * Toggle grid
     */
    toggleGrid: function() {
      this.gridVisible = !this.gridVisible;
      if (!this.gridHelper) {
        const divisions = Math.max(2, Math.round(50 / this.gridSize));
        this.gridHelper = new THREE.GridHelper(50, divisions, 0x444444, 0x222222);
        this.gridHelper.userData.editorHelper = true;
        this.scene.add(this.gridHelper);
      }
      this.gridHelper.visible = this.gridVisible;

      const btn = document.getElementById('editor-btn-grid');
      if (btn) btn.classList.toggle('active', this.gridVisible);
    },

    /**
     * Toggle snap to grid
     */
    toggleSnap: function() {
      this.snapToGrid = !this.snapToGrid;
      const btn = document.getElementById('editor-btn-snap');
      if (btn) btn.classList.toggle('active');
    },

    /**
     * Play game from editor
     */
    play: function() {
      this.hide();
      this.game.isPlaying = true;
      this.game.isPaused = false;
      PSXAudio.resume();
    },

    /**
     * Stop game and return to editor
     */
    stop: function() {
      this.game.isPlaying = false;
      this.show();
    },

    /** Strip runtime references/functions from userData so project export remains JSON-safe. */
    serializeUserData: function(value, seen) {
      seen = seen || new WeakSet();
      if (value == null || typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return value;
      if (typeof value === 'function' || typeof value === 'symbol' || typeof value === 'undefined') return undefined;
      if (typeof value !== 'object') return undefined;
      if (value.isObject3D || value.isTexture || value.isMaterial || value.isBufferGeometry) return undefined;
      if (seen.has(value)) return undefined;
      seen.add(value);
      if (Array.isArray(value)) return value.map(v => this.serializeUserData(v, seen)).filter(v => v !== undefined);
      const out = {};
      Object.keys(value).forEach(key => { const v = this.serializeUserData(value[key], seen); if (v !== undefined) out[key] = v; });
      return out;
    },

    /** Serialize supported Three.js objects into a portable project file. */
    serializeObject: function(obj) {
      const data = {
        name: obj.name || '', type: obj.type,
        position: obj.position.toArray(), rotation: [obj.rotation.x, obj.rotation.y, obj.rotation.z],
        scale: obj.scale.toArray(), visible: obj.visible,
        userData: this.serializeUserData(obj.userData || {}), children: []
      };
      if (obj instanceof THREE.Mesh && obj.geometry) {
        const g = obj.geometry, p = g.parameters || {};
        data.geometry = { type: g.type, parameters: {
          width:p.width, height:p.height, depth:p.depth, radius:p.radius,
          radiusTop:p.radiusTop, radiusBottom:p.radiusBottom, radialSegments:p.radialSegments,
          widthSegments:p.widthSegments, heightSegments:p.heightSegments
        }};
        // Preserve custom/procedural BufferGeometry (characters, cars, props) instead
        // of silently replacing unsupported geometry with a cube on project reload.
        if (!['BoxGeometry','SphereGeometry','CylinderGeometry','PlaneGeometry'].includes(g.type)) {
          data.geometry.buffer = { attributes: {}, index: g.index && g.index.array ? Array.from(g.index.array) : null };
          Object.keys(g.attributes || {}).forEach(function(key) {
            const a = g.attributes[key];
            if (a && a.array && a.itemSize) data.geometry.buffer.attributes[key] = { array: Array.from(a.array), itemSize: a.itemSize, normalized: !!a.normalized };
          });
        }
        const serializeMaterial = function(m) {
          if (!m) return null;
          return { type:m.type, color:m.color ? m.color.getHex() : 0xffffff,
            wireframe:!!m.wireframe, flatShading:!!m.flatShading, transparent:!!m.transparent,
            opacity:typeof m.opacity === 'number' ? m.opacity : 1, side:m.side,
            depthWrite:m.depthWrite, depthTest:m.depthTest, vertexColors:!!m.vertexColors,
            emissive:m.emissive ? m.emissive.getHex() : undefined,
            emissiveIntensity:typeof m.emissiveIntensity === 'number' ? m.emissiveIntensity : undefined,
            name:m.name || '' };
        };
        data.material = Array.isArray(obj.material) ? obj.material.map(serializeMaterial) : serializeMaterial(obj.material);
        data.castShadow = !!obj.castShadow;
        data.receiveShadow = !!obj.receiveShadow;
      }
      if (obj instanceof THREE.Light) {
        data.light = { color:obj.color ? obj.color.getHex() : 0xffffff, intensity:obj.intensity,
          distance:obj.distance, decay:obj.decay, angle:obj.angle, penumbra:obj.penumbra,
          castShadow: !!obj.castShadow,
          // A SpotLight aims at a child target object; without the offset the
          // restored light always points down -Z.
          target: obj.target && obj.target.position
            ? [obj.target.position.x, obj.target.position.y, obj.target.position.z] : null };
      }
      obj.children.forEach(child => { if (!(child.userData && child.userData.editorHelper)) data.children.push(this.serializeObject(child)); });
      return data;
    },

    saveScene: function() {
      const textureWarnings = [];
      this.scene.traverse(function(obj) {
        const mats = Array.isArray(obj.material) ? obj.material : (obj.material ? [obj.material] : []);
        mats.forEach(function(m) { if (m && (m.map || m.normalMap || m.alphaMap || m.roughnessMap)) textureWarnings.push(obj.name || obj.type); });
      });
      if (textureWarnings.length) console.warn('[PSX Editor] Export upozornění: materiály s texturami nejsou v JSON projektu plně zabalené. Použij externí assety nebo doplň asset manifest.', Array.from(new Set(textureWarnings)));
      const data = {
        format: 'PSX-RETRO-SCENE', version: 4, savedAt: new Date().toISOString(),
        scene: this.scene.children.filter(o => !(o.userData && o.userData.editorHelper)).map(o => this.serializeObject(o)),
        fog: { enabled: !!PSXRenderer.config.fogEnabled, color: PSXRenderer.config.fogColor,
          near: PSXRenderer.config.fogNear, far: PSXRenderer.config.fogFar },
        renderer: { hardwareProfile: PSXRenderer.config.hardwareProfile || 'ps1', internalWidth: PSXRenderer.config.internalWidth, internalHeight: PSXRenderer.config.internalHeight, dithering: PSXRenderer.config.dithering, affineMapping: PSXRenderer.config.affineMapping, vertexSnapping: PSXRenderer.config.vertexSnapping, scanlines: PSXRenderer.config.scanlines, crtEffect: PSXRenderer.config.crtEffect },
        editorCamera: { position: this.editorCamera.position.toArray(), rotation: [this.editorCamera.rotation.x, this.editorCamera.rotation.y, this.editorCamera.rotation.z],
          orbitTarget: this.orbitTarget.toArray(), orbitDistance: this.orbitDistance },
        // Editor preferences, so a reopened project keeps the same workflow.
        editorSettings: { snapToGrid: !!this.snapToGrid, gridSize: this.gridSize, gridVisible: this.gridVisible !== false },
        sceneBackground: this.scene.background && this.scene.background.isColor ? this.scene.background.getHex() : null
      };
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a'); a.href = url; a.download = 'psx-project.json';
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(function(){ URL.revokeObjectURL(url); }, 1000);
      this.projectDirty = false;
    },

    deserializeObject: function(d) {
      let obj;
      if (d.type === 'AmbientLight') obj = new THREE.AmbientLight(d.light ? d.light.color : 0xffffff, d.light ? d.light.intensity : 1);
      else if (d.type === 'DirectionalLight') obj = new THREE.DirectionalLight(d.light ? d.light.color : 0xffffff, d.light ? d.light.intensity : 1);
      else if (d.type === 'PointLight') obj = new THREE.PointLight(d.light ? d.light.color : 0xffffff, d.light ? d.light.intensity : 1, d.light ? d.light.distance : 0, d.light ? d.light.decay : 2);
      else if (d.type === 'SpotLight') {
        obj = new THREE.SpotLight(d.light ? d.light.color : 0xffffff, d.light ? d.light.intensity : 1, d.light ? d.light.distance : 0, d.light ? d.light.angle : Math.PI/3, d.light ? d.light.penumbra : 0, d.light ? d.light.decay : 2);
        if (d.light && Array.isArray(d.light.target)) {
          const target = new THREE.Object3D();
          target.position.fromArray(d.light.target);
          obj.add(target);
          obj.target = target;
        }
      }
      if (obj && obj.isLight && d.light) {
        if (typeof d.light.castShadow === 'boolean') obj.castShadow = d.light.castShadow;
        if (obj.shadow && obj.shadow.mapSize && typeof obj.shadow.mapSize.set === 'function') {
          obj.shadow.mapSize.set(1024, 1024);
        }
      } else if (d.geometry) {
        const p = d.geometry.parameters || {}; let g;
        switch (d.geometry.type) {
          case 'BoxGeometry': g = new THREE.BoxGeometry(p.width || 1, p.height || 1, p.depth || 1); break;
          case 'SphereGeometry': g = new THREE.SphereGeometry(p.radius || 0.5, p.widthSegments || 8, p.heightSegments || 6); break;
          case 'CylinderGeometry': g = new THREE.CylinderGeometry(p.radiusTop == null ? 0.5 : p.radiusTop, p.radiusBottom == null ? 0.5 : p.radiusBottom, p.height || 1, p.radialSegments || 8); break;
          case 'PlaneGeometry': g = new THREE.PlaneGeometry(p.width || 1, p.height || 1, p.widthSegments || 1, p.heightSegments || 1); break;
          default:
            g = new THREE.BufferGeometry();
            const buffer = d.geometry.buffer || {};
            Object.keys(buffer.attributes || {}).forEach(function(key) {
              const a = buffer.attributes[key];
              const typed = key === 'index' ? new Uint32Array(a.array) : new Float32Array(a.array);
              g.setAttribute(key, new THREE.BufferAttribute(typed, a.itemSize, !!a.normalized));
            });
            if (buffer.index) g.setIndex(buffer.index.length > 65535 ? new Uint32Array(buffer.index) : new Uint16Array(buffer.index));
            if (g.attributes.position) { g.computeBoundingBox(); g.computeBoundingSphere(); }
        }
        const makeMaterial = function(m) {
          m = m || {};
          const opts = { color:m.color == null ? 0x888888 : m.color, wireframe:!!m.wireframe,
            flatShading:!!m.flatShading, transparent:!!m.transparent, opacity:m.opacity == null ? 1 : m.opacity,
            side:m.side == null ? THREE.FrontSide : m.side };
          if (m.depthWrite != null) opts.depthWrite = m.depthWrite;
          if (m.depthTest != null) opts.depthTest = m.depthTest;
          if (m.vertexColors != null) opts.vertexColors = m.vertexColors;
          const mat = m.type === 'MeshBasicMaterial' ? new THREE.MeshBasicMaterial(opts) :
            m.type === 'MeshPhongMaterial' ? new THREE.MeshPhongMaterial(opts) : new THREE.MeshLambertMaterial(opts);
          if (m.emissive != null && mat.emissive) mat.emissive.setHex(m.emissive);
          if (m.emissiveIntensity != null && mat.emissiveIntensity != null) mat.emissiveIntensity = m.emissiveIntensity;
          mat.name = m.name || '';
          return mat;
        };
        const mats = Array.isArray(d.material) ? d.material.map(makeMaterial) : makeMaterial(d.material);
        obj = new THREE.Mesh(g, mats);
        obj.castShadow = !!d.castShadow; obj.receiveShadow = !!d.receiveShadow;
      } else obj = new THREE.Object3D();
      obj.name = d.name || d.type || 'Object';
      if (d.position) obj.position.fromArray(d.position);
      if (d.rotation) obj.rotation.set(d.rotation[0] || 0, d.rotation[1] || 0, d.rotation[2] || 0);
      if (d.scale) obj.scale.fromArray(d.scale);
      obj.visible = d.visible !== false;
      obj.userData = d.userData && typeof d.userData === 'object' ? d.userData : {};
      (d.children || []).forEach(child => obj.add(this.deserializeObject(child)));
      return obj;
    },

    loadScene: function() {
      const self = this, input = document.createElement('input');
      input.type = 'file'; input.accept = '.json,application/json';
      input.onchange = function(e) {
        const file = e.target.files && e.target.files[0]; if (!file) return;
        const reader = new FileReader();
        reader.onload = function(ev) {
          try {
            const data = JSON.parse(ev.target.result);
            if (!data || (!Array.isArray(data.scene) && !Array.isArray(data.objects))) throw new Error('Soubor neobsahuje platnou scénu PSX.');
            const objects = data.scene || data.objects;
            if (objects.length > 20000) throw new Error('Projekt obsahuje příliš mnoho objektů (limit 20 000).');
            // Deserialize first; a malformed file must never erase the current scene.
            const staged = objects.map(function(d) { return self.deserializeObject(d); });
            self.clearScene();
            staged.forEach(function(obj) { self.scene.add(obj); });
            // Re-wire loaded objects into the running game systems so a loaded
            // project plays the same way it looked in the editor.
            staged.forEach(function(obj) { self.registerGameplayObject(obj); });
            if (data.fog) {
              PSXRenderer.updateConfig({ fogEnabled:data.fog.enabled, fogColor:data.fog.color, fogNear:data.fog.near, fogFar:data.fog.far });
              if (data.fog.enabled) self.scene.fog = new THREE.Fog(data.fog.color == null ? 0x0a0a12 : data.fog.color, data.fog.near || 1, data.fog.far || 50);
              else self.scene.fog = null;
            }
            if (data.renderer) {
              if (data.renderer.hardwareProfile && PSXRenderer.setHardwareProfile) PSXRenderer.setHardwareProfile(data.renderer.hardwareProfile);
              const cfg = {};
              ['dithering','affineMapping','vertexSnapping','scanlines','crtEffect'].forEach(k => { if (typeof data.renderer[k] === 'boolean') cfg[k] = data.renderer[k]; });
              ['internalWidth','internalHeight'].forEach(k => { if (Number.isFinite(data.renderer[k]) && data.renderer[k] >= 64 && data.renderer[k] <= 4096) cfg[k] = data.renderer[k]; });
              if (Object.keys(cfg).length) PSXRenderer.updateConfig(cfg);
            }
            if (data.editorCamera && Array.isArray(data.editorCamera.position)) {
              self.editorCamera.position.fromArray(data.editorCamera.position);
              if (data.editorCamera.rotation) self.editorCamera.rotation.set(...data.editorCamera.rotation);
              if (Array.isArray(data.editorCamera.orbitTarget)) {
                self.orbitTarget.fromArray(data.editorCamera.orbitTarget);
              } else {
                self.orbitTarget.set(0, 1, 0);
              }
              self.orbitDistance = Number.isFinite(data.editorCamera.orbitDistance)
                ? data.editorCamera.orbitDistance
                : self.editorCamera.position.distanceTo(self.orbitTarget);
              self.editorCamera.lookAt(self.orbitTarget);
            }
            // Editor preferences (v4). Older files simply keep current values.
            if (data.editorSettings) {
              if (typeof data.editorSettings.snapToGrid === 'boolean') {
                self.snapToGrid = data.editorSettings.snapToGrid;
                const snapBtn = document.getElementById('editor-btn-snap');
                if (snapBtn) snapBtn.classList.toggle('active', self.snapToGrid);
              }
              if (Number.isFinite(data.editorSettings.gridSize) && data.editorSettings.gridSize > 0) {
                self.gridSize = data.editorSettings.gridSize;
                const snapSelect = document.getElementById('editor-snap-size');
                if (snapSelect) snapSelect.value = String(self.gridSize);
              }
              self.gridVisible = data.editorSettings.gridVisible !== false;
            }
            if (Object.prototype.hasOwnProperty.call(data, 'sceneBackground')) self.scene.background = data.sceneBackground == null ? null : new THREE.Color(data.sceneBackground);
            self.gridHelper = null;
            self.rebuildGrid();
            self.gridHelper.visible = self.gridVisible;
            self.deselectObject(); self.updateHierarchy(); self.updateAssets(); self.updateStats(); self.history = []; self.historyIndex = -1; self.saveState();
            self.projectDirty = false;
          } catch (err) { console.error('[PSX] Failed to load scene:', err); alert('Scénu se nepodařilo načíst: ' + err.message); }
        };
        reader.readAsText(file);
      };
      input.click();
    },

    /** Create a clean starter scene for a new level. This is deliberately explicit/destructive. */
    newScene: function() {
      if (!window.confirm('Vytvořit novou prázdnou scénu? Neuložené změny budou ztraceny.')) return;
      this.clearScene();
      this.scene.fog = new THREE.Fog(0x0a0a12, 8, 45);
      this.scene.add(new THREE.AmbientLight(0xffffff, 0.35));
      const sun = new THREE.DirectionalLight(0xffffff, 0.8); sun.position.set(5, 10, 3); this.scene.add(sun);
      this.gridHelper = null; this.selectedObject = null; this.history = []; this.historyIndex = -1;
      this.rebuildGrid();
      this.gridHelper.visible = this.gridVisible;
      this.saveState(); this.updateHierarchy(); this.updateAssets(); this.updateStats();
      this.projectDirty = false;
    },

    /**
     * Clear scene
     */
    clearScene: function() {
      const geometries = new Set(), materials = new Set();
      this.scene.traverse(function(obj) {
        if (obj.geometry) geometries.add(obj.geometry);
        (Array.isArray(obj.material) ? obj.material : (obj.material ? [obj.material] : [])).forEach(m => { if (m) materials.add(m); });
      });
      while (this.scene.children.length > 0) this.scene.remove(this.scene.children[0]);
      geometries.forEach(g => g.dispose()); materials.forEach(m => m.dispose());
      this.gridHelper = null; this.selectionHelper = null;
      this.deselectObject();
    },

    /**
     * Show editor
     */
    show: function() {
      this.isVisible = true;
      const editor = document.getElementById('psx-editor');
      if (editor) editor.style.display = 'flex';
      const viewport = document.getElementById('editor-viewport');
      const canvas = this.renderer && this.renderer.renderer && this.renderer.renderer.domElement;
      if (viewport && canvas && canvas.parentNode !== viewport) {
        canvas.style.width = '100%'; canvas.style.height = '100%';
        canvas.style.position = 'absolute'; canvas.style.left = '0'; canvas.style.top = '0';
        canvas.style.objectFit = 'fill'; canvas.style.imageRendering = 'pixelated';
        viewport.insertBefore(canvas, viewport.firstChild);
      }
      if (this.editorCamera && viewport) {
        this.editorCamera.aspect = Math.max(1, viewport.clientWidth) / Math.max(1, viewport.clientHeight);
        this.editorCamera.updateProjectionMatrix();
      }
      // A fresh session starts framed on whatever is in the scene.
      if (this.orbitDistance > 500) this.focusOn(null);

      // Update panels
      this.updateHierarchy();
      this.updateAssets();
      this.updateStats();
    },

    /**
     * Hide editor
     */
    hide: function() {
      this.isVisible = false;
      const editor = document.getElementById('psx-editor');
      if (editor) editor.style.display = 'none';
      const canvas = this.renderer && this.renderer.renderer && this.renderer.renderer.domElement;
      if (canvas && this.rendererCanvasHome && canvas.parentNode !== this.rendererCanvasHome) {
        this.rendererCanvasHome.appendChild(canvas);
        canvas.setAttribute('style', this.rendererCanvasStyle || '');
      }
    },

    /**
     * Toggle editor visibility
     */
    toggle: function() {
      if (this.isVisible) {
        this.hide();
      } else {
        this.show();
      }
    },

    /**
     * Update editor
     */
    update: function(deltaTime) {
      if (!this.isVisible) return;

      this.editorTime += deltaTime;

      if (this.selectionHelper && this.selectedObject) this.selectionHelper.update();

      // Stats refresh on the editor's own clock — the game's gameTime stops
      // advancing while the editor is open, which used to freeze this panel.
      this.statsTimer += deltaTime;
      if (this.statsTimer >= 0.5) {
        this.statsTimer = 0;
        this.updateStats();
      }
    },
  };

  global.PSXEditor = PSXEditor;

})(typeof window !== 'undefined' ? window : this);
