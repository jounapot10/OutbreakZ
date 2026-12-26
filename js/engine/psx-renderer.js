/* ============================================================
   PSX RETRO 3D ENGINE - Core Renderer
   Authentic PlayStation 1 rendering simulation
   ============================================================ */
(function(global) {
  'use strict';

  const PSXRenderer = {
    // Configuration
    config: {
      internalWidth: 1024,
      internalHeight: 720,
      colorDepth: 15,           // 15-bit color (32768 colors)
      dithering: true,
      affineMapping: true,      // No perspective correction
      vertexSnapping: true,     // Snap vertices to pixel grid
      polygonJitter: true,      // Sub-pixel polygon wobble
      textureFiltering: 'nearest',
      fogEnabled: true,
      fogColor: 0x0a0a12,
      fogNear: 8,
      fogFar: 110,
      maxTextureSize: 256,
      ramSize: 32,              // Simulated main RAM budget in MB (accounting estimate)
      vramSize: 16 * 1024,      // Simulated GPU/VRAM budget in KB; expanded 16MB profile
      hardwareProfile: 'enhanced',
      interlaced: false,
      scanlines: true,
      crtEffect: true,
      chromaticAberration: true,
      analogNoise: true,
      drawDistance: 60,
      lodBias: 1.0,
      frameRateLimit: 30,       // PS1 typically 30fps max
      gouraudShading: true,
      lightingQuality: 'low',   // low, medium
      zBufferPrecision: 16,     // 16-bit Z-buffer
      sortPrecision: 16,        // 16-bit sort value
      // --- Visual upgrade flags (all default ON) ---
      shadowsEnabled: true,     // real PCF shadow maps from the moon light
      shadowQuality: 'high',    // 'off' | 'low' | 'high' -> 512 / 1024 / 2048
      colorGrade: true,         // teal-shadow / warm-highlight split tone
      filmGrain: true,          // subtle animated film grain
      bloomishGlow: true,       // cheap 5-tap bright-pass blur added back
    },

    // State
    renderer: null,
    scene: null,
    camera: null,
    renderTarget: null,
    postScene: null,
    postCamera: null,
    postMaterial: null,
    clock: null,
    frameCount: 0,
    lastFrameTime: 0,
    frameInterval: 1000 / 30,
    isInitialized: false,

    // Approximate hardware-budget accounting (does not limit browser/GPU allocations)
    ramUsed: 0,
    ramBreakdown: { geometry: 0, textures: 0, overhead: 0 },
    // VRAM simulation
    vramUsed: 0,
    vramTextures: new Map(),

    // Statistics
    stats: {
      drawCalls: 0,
      triangles: 0,
      vertices: 0,
      texturesLoaded: 0,
      vramUsage: 0,
      ramUsage: 0,
      fps: 0,
      shadowsEnabled: true,
      shadowMapSize: 1024,
    },

    // Original render data for post-processing
    originalPositions: null,
    originalUVs: null,

    /**
     * Initialize the PSX renderer
     */
    init: function(container) {
      if (this.isInitialized) return;

      // Create renderer with low precision settings
      this.renderer = new THREE.WebGLRenderer({
        antialias: false,
        alpha: false,
        preserveDrawingBuffer: true,
        powerPreference: 'high-performance'
      });

      this.renderer.setSize(this.config.internalWidth, this.config.internalHeight);
      this.renderer.setPixelRatio(1);
      this.renderer.autoClear = true;

      // The drawing buffer stays at the PS1 internal resolution, but the canvas
      // element is stretched to fill the window. Three.js writes an inline
      // width/height style, so we override it here (CSS alone loses to inline).
      const cv = this.renderer.domElement;
      cv.style.width = '100vw';
      cv.style.height = '100vh';
      cv.style.objectFit = 'contain';
      cv.style.imageRendering = 'pixelated';

      // Real (but cheap) shadow maps: the moon light casts, everything with
      // castShadow/receiveShadow participates. PCFSoft reads as a soft PS1-era
      // blob shadow without the cost of a variance map.
      this.renderer.shadowMap.enabled = this.config.shadowsEnabled !== false;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      this.renderer.shadowMap.autoUpdate = true;

      this.applyShadowSettings();

      // Create render target for low-res rendering
      this.renderTarget = new THREE.WebGLRenderTarget(
        this.config.internalWidth,
        this.config.internalHeight,
        {
          minFilter: THREE.NearestFilter,
          magFilter: THREE.NearestFilter,
          format: THREE.RGBAFormat,
          depthBuffer: true,
          stencilBuffer: false,
        }
      );

      // Post-processing scene for CRT/scanline effects
      this.postScene = new THREE.Scene();
      this.postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

      // Create post-processing shader
      this.postMaterial = new THREE.ShaderMaterial({
        uniforms: {
          tDiffuse: { value: this.renderTarget.texture },
          time: { value: 0.0 },
          resolution: { value: new THREE.Vector2(this.config.internalWidth, this.config.internalHeight) },
          scanlines: { value: this.config.scanlines ? 1.0 : 0.0 },
          crtEffect: { value: this.config.crtEffect ? 1.0 : 0.0 },
          chromaticAberration: { value: this.config.chromaticAberration ? 1.0 : 0.0 },
          analogNoise: { value: this.config.analogNoise ? 1.0 : 0.0 },
          interlaced: { value: this.config.interlaced ? 1.0 : 0.0 },
          vignette: { value: 0.3 },
          curvature: { value: 0.02 },
        },
        vertexShader: this.getPostVertexShader(),
        fragmentShader: this.getPostFragmentShader(),
      });

      const quad = new THREE.Mesh(
        new THREE.PlaneGeometry(2, 2),
        this.postMaterial
      );
      this.postScene.add(quad);

      // Clock for frame rate limiting
      this.clock = new THREE.Clock();

      // Append to container
      if (container) {
        container.appendChild(this.renderer.domElement);
      }

      this.isInitialized = true;
      console.log('[PSX] Renderer initialized at ' + this.config.internalWidth + 'x' + this.config.internalHeight);
    },

    /**
     * Apply the current shadow configuration to every directional light in the
     * scene. The shadow camera is kept tight (±26) so a 1024 map covers the
     * playable street rather than the whole 100x100 ground.
     */
    applyShadowSettings: function() {
      const size = this.getShadowMapSize();
      this.stats.shadowsEnabled = this.renderer ? this.renderer.shadowMap.enabled : this.config.shadowsEnabled !== false;
      this.stats.shadowMapSize = size;

      if (!this.scene || !this.scene.traverse) return;

      const lights = [];
      this.scene.traverse(function(obj) {
        if (obj.isDirectionalLight) lights.push(obj);
      });

      // The moon is the first directional light; any others are treated the
      // same so the editor and demo level both get sensible shadows.
      for (let i = 0; i < lights.length; i++) {
        const light = lights[i];
        light.castShadow = true;
        light.shadow.mapSize.set(size, size);
        light.shadow.bias = -0.0008;
        light.shadow.normalBias = 0.02;

        const cam = light.shadow.camera;
        cam.left = -26;
        cam.right = 26;
        cam.top = 26;
        cam.bottom = -26;
        cam.near = 1;
        cam.far = 60;
        cam.updateProjectionMatrix();

        // Force the shadow map to be reallocated at the new size
        if (light.shadow.map) {
          light.shadow.map.dispose();
          light.shadow.map = null;
        }
      }
    },

    /**
     * Shadow quality helper: 'off' | 'low' | 'high' -> 0 / 512 / 1024 / 2048.
     * Re-creates the shadow map when the size actually changes.
     */
    setShadowQuality: function(level) {
      const valid = ['off', 'low', 'high'];
      if (valid.indexOf(level) === -1) {
        console.warn('[PSX] setShadowQuality: unknown level "' + level + '", expected off|low|high');
        return this.config.shadowQuality;
      }

      this.config.shadowQuality = level;
      this.config.shadowsEnabled = level !== 'off';

      if (this.renderer) {
        this.renderer.shadowMap.enabled = level !== 'off';
      }

      this.applyShadowSettings();
      this.invalidateMaterials();

      console.log('[PSX] Shadow quality set to "' + level + '" (' + this.stats.shadowMapSize + 'px)');
      return level;
    },

    /**
     * Map a quality level to a shadow map size in pixels.
     */
    getShadowMapSize: function() {
      switch (this.config.shadowQuality) {
        case 'off': return 0;
        case 'low': return 512;
        case 'high': return 2048;
        default: return 1024;
      }
    },

    /**
     * Force every material in the scene to recompile. Needed when toggling
     * shadowMap.enabled, because the shader program depends on it.
     */
    invalidateMaterials: function() {
      if (!this.scene || !this.scene.traverse) return;
      this.scene.traverse(function(obj) {
        if (!obj.material) return;
        if (Array.isArray(obj.material)) {
          for (let i = 0; i < obj.material.length; i++) {
            if (obj.material[i]) obj.material[i].needsUpdate = true;
          }
        } else {
          obj.material.needsUpdate = true;
        }
      });
    },

    /**
     * Get post-processing vertex shader
     */
    getPostVertexShader: function() {
      return `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position, 1.0);
        }
      `;
    },

    /**
     * Get post-processing fragment shader with CRT effects
     */
    getPostFragmentShader: function() {
      return `
        uniform sampler2D tDiffuse;
        uniform float time;
        uniform vec2 resolution;
        uniform float scanlines;
        uniform float crtEffect;
        uniform float chromaticAberration;
        uniform float analogNoise;
        uniform float interlaced;
        uniform float vignette;
        uniform float curvature;
        uniform float colorGrade;
        uniform float filmGrain;
        uniform float bloomishGlow;

        varying vec2 vUv;

        // Random noise function
        float random(vec2 st) {
          return fract(sin(dot(st.xy, vec2(12.9898, 78.233))) * 43758.5453123);
        }

        // CRT screen curvature
        vec2 curveRemapUV(vec2 uv) {
          uv = uv * 2.0 - 1.0;
          vec2 offset = abs(uv.yx) / vec2(6.0, 4.0);
          uv = uv + uv * offset * offset;
          uv = uv * 0.5 + 0.5;
          return uv;
        }

        // Teal-shadow / warm-highlight split tone. Shadows are pushed cold,
        // highlights warm - the cinematic survival-horror grade.
        vec3 applyColorGrade(vec3 col) {
          float luma = dot(col, vec3(0.299, 0.587, 0.114));
          vec3 shadowTint = vec3(0.82, 0.95, 1.06);
          vec3 highTint = vec3(1.06, 1.0, 0.92);
          // smoothstep gives a soft pivot at mid grey so nothing bands
          float w = smoothstep(0.0, 1.0, luma);
          vec3 tint = mix(shadowTint, highTint, w);
          return col * tint;
        }

        // Cheap 5-tap wide bright-pass blur added back (fake bloom).
        // No extra render target - the taps sample tDiffuse directly.
        vec3 bloomish(vec2 uv, vec2 res) {
          vec2 texel = 1.0 / res;
          // Offsets in pixels, then scaled to texels
          vec2 o1 = vec2(3.0, 0.0) * texel;
          vec2 o2 = vec2(0.0, 3.0) * texel;
          vec2 o3 = vec2(3.0, 3.0) * texel;
          vec2 o4 = vec2(-3.0, 3.0) * texel;

          vec3 bright = vec3(0.0);
          bright += max(texture2D(tDiffuse, uv + o1).rgb - 0.62, 0.0);
          bright += max(texture2D(tDiffuse, uv - o1).rgb - 0.62, 0.0);
          bright += max(texture2D(tDiffuse, uv + o2).rgb - 0.62, 0.0);
          bright += max(texture2D(tDiffuse, uv - o2).rgb - 0.62, 0.0);
          bright += max(texture2D(tDiffuse, uv + o3).rgb - 0.62, 0.0);
          bright += max(texture2D(tDiffuse, uv - o3).rgb - 0.62, 0.0);
          bright += max(texture2D(tDiffuse, uv + o4).rgb - 0.62, 0.0);
          bright += max(texture2D(tDiffuse, uv - o4).rgb - 0.62, 0.0);
          return bright / 8.0;
        }

        void main() {
          vec2 uv = vUv;

          // Apply CRT curvature
          if (crtEffect > 0.5) {
            uv = curveRemapUV(uv);
            // Black borders from curvature
            if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {
              gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
              return;
            }
          }

          // Chromatic aberration (subtle - strong CA makes everything look broken)
          if (chromaticAberration > 0.5) {
            float aberration = 0.0012;
            float r = texture2D(tDiffuse, uv + vec2(aberration, 0.0)).r;
            float g = texture2D(tDiffuse, uv).g;
            float b = texture2D(tDiffuse, uv - vec2(aberration, 0.0)).b;
            gl_FragColor = vec4(r, g, b, 1.0);
          } else {
            gl_FragColor = texture2D(tDiffuse, uv);
          }

          // Colour grade (teal shadows / warm highlights) - the horror look
          if (colorGrade > 0.5) {
            gl_FragColor.rgb = applyColorGrade(gl_FragColor.rgb);
          }

          // Bloomish glow - cheap 5-tap wide bright-pass blur added back
          if (bloomishGlow > 0.5) {
            gl_FragColor.rgb += bloomish(uv, resolution) * 0.35;
          }

          // Film grain - animated but low amplitude so it reads as film, not static
          if (filmGrain > 0.5) {
            float grain = random(uv * resolution + fract(time) * 100.0) - 0.5;
            gl_FragColor.rgb += grain * 0.025;
          }

          // Scanlines
          if (scanlines > 0.5) {
            float scanline = sin(uv.y * resolution.y * 3.14159) * 0.5 + 0.5;
            gl_FragColor.rgb *= scanline * 0.12 + 0.94;
          }

          // Interlacing
          if (interlaced > 0.5) {
            float line = mod(gl_FragCoord.y, 2.0);
            gl_FragColor.rgb *= (line < 1.0) ? 0.85 : 1.0;
          }

          // Analog noise
          if (analogNoise > 0.5) {
            float noise = random(uv + time) * 0.04;
            gl_FragColor.rgb += noise - 0.02;
          }

          // Vignette (gentle - heavy vignette makes the corners unreadable)
          if (crtEffect > 0.5) {
            float vig = uv.x * (1.0 - uv.x) * uv.y * (1.0 - uv.y);
            vig = pow(16.0 * vig, 0.22);
            vig = mix(1.0, vig, 0.45);
            gl_FragColor.rgb *= vig;
          }

          // Overall brightness lift so the night level stays readable
          gl_FragColor.rgb *= 1.35;

          // Contrast boost (S-curve) — makes characters and props pop
          gl_FragColor.rgb = clamp((gl_FragColor.rgb - 0.5) * 1.12 + 0.5, 0.0, 1.0);

          // Slight saturation boost for richer colors
          float lum = dot(gl_FragColor.rgb, vec3(0.299, 0.587, 0.114));
          gl_FragColor.rgb = mix(vec3(lum), gl_FragColor.rgb, 1.15);

          // 15-bit color quantization
          float levels = 32.0;
          gl_FragColor.rgb = floor(gl_FragColor.rgb * levels + 0.5) / levels;

          // Dithering
          float dither = (random(uv * time) - 0.5) / levels;
          gl_FragColor.rgb += dither;

          gl_FragColor.a = 1.0;
        }
      `;
    },

    /**
     * Set internal resolution
     */
    setResolution: function(width, height) {
      this.config.internalWidth = width;
      this.config.internalHeight = height;

      if (this.renderer) {
        this.renderer.setSize(width, height);
        // setSize rewrites the inline style - re-stretch the canvas to the window
        const cv = this.renderer.domElement;
        cv.style.width = '100vw';
        cv.style.height = '100vh';
        cv.style.objectFit = 'contain';
        cv.style.imageRendering = 'pixelated';
      }
      if (this.renderTarget) {
        this.renderTarget.setSize(width, height);
      }
      if (this.postMaterial) {
        this.postMaterial.uniforms.resolution.value.set(width, height);
      }

      console.log('[PSX] Resolution set to ' + width + 'x' + height);
    },

    /**
     * Set scene and camera
     */
    setScene: function(scene, camera) {
      this.scene = scene;
      this.camera = camera;
    },

    /**
     * Apply PSX effects to geometry
     */
    applyPSXEffects: function(geometry) {
      if (!geometry) return;

      const positions = geometry.attributes.position;
      if (!positions) return;

      // Store original positions once (for jitter restoration)
      if (!geometry.userData.originalPositions) {
        geometry.userData.originalPositions = new Float32Array(positions.array);
      }

      const orig = geometry.userData.originalPositions;

      // Vertex snapping + polygon jitter applied to ORIGINAL positions
      // (prevents cumulative distortion on repeated calls)
      if (this.config.vertexSnapping) {
        const snapRes = this.config.internalWidth;
        for (let i = 0; i < positions.count; i++) {
          let x = orig[i * 3];
          let y = orig[i * 3 + 1];

          // Snap to pixel grid
          x = Math.round(x * snapRes / 10) / (snapRes / 10);
          y = Math.round(y * snapRes / 10) / (snapRes / 10);

          // Polygon jitter (sub-pixel wobble)
          if (this.config.polygonJitter) {
            const jitterAmount = 0.5 / this.config.internalWidth;
            x += (Math.random() - 0.5) * jitterAmount;
            y += (Math.random() - 0.5) * jitterAmount;
          }

          positions.setX(i, x);
          positions.setY(i, y);
        }
      }

      positions.needsUpdate = true;
    },

    /**
     * Create PSX-style material
     */
    createPSXMaterial: function(options) {
      options = options || {};

      const material = new THREE.MeshBasicMaterial({
        map: options.map || null,
        color: options.color !== undefined ? options.color : 0xffffff,
        side: options.side !== undefined ? options.side : THREE.FrontSide,
        transparent: options.transparent || false,
        opacity: options.opacity !== undefined ? options.opacity : 1.0,
        fog: this.config.fogEnabled,
        vertexColors: options.vertexColors || false,
      });

      // Disable mipmapping for authentic look
      if (material.map) {
        material.map.magFilter = THREE.NearestFilter;
        material.map.minFilter = THREE.NearestFilter;
        material.map.generateMipmaps = false;
      }

      return material;
    },

    /**
     * Create PSX-style mesh with vertex colors
     */
    createPSXMesh: function(geometry, material) {
      const mesh = new THREE.Mesh(geometry, material);

      // Apply PSX effects
      this.applyPSXEffects(geometry);

      // Disable frustum culling for authentic behavior
      mesh.frustumCulled = true;

      return mesh;
    },

    /**
     * Quantize color to 15-bit
     */
    quantizeColor: function(color) {
      const r = Math.round(((color >> 16) & 0xFF) / 8) * 8;
      const g = Math.round(((color >> 8) & 0xFF) / 8) * 8;
      const b = Math.round((color & 0xFF) / 8) * 8;
      return (r << 16) | (g << 8) | b;
    },

    /**
     * Apply affine texture mapping simulation
     */
    applyAffineMapping: function(geometry) {
      if (!this.config.affineMapping) return;

      // Affine mapping is simulated by not using perspective correction
      // In Three.js, this is done by using MeshBasicMaterial without
      // perspective-correct UV interpolation
      // The visual effect comes from the low resolution and vertex snapping
    },

    /**
     * Render frame with PSX effects
     */
    render: function(cameraOverride) {
      if (!this.isInitialized || !this.scene || !(cameraOverride || this.camera)) return;

      const now = performance.now();
      const elapsed = now - this.lastFrameTime;

      // Frame rate limiting - skip rendering if not enough time has passed
      // BUT always render at least one frame to avoid black screen on init.
      // lastFrameTime MUST be advanced even on skipped frames, otherwise the
      // elapsed time keeps growing and the next rendered frame bursts.
      if (elapsed < this.frameInterval && this.frameCount > 0) {
        return;
      }

      this.lastFrameTime = now - (elapsed % this.frameInterval);
      this.frameCount++;

      // Update post-processing time
      if (this.postMaterial) {
        this.postMaterial.uniforms.time.value = this.frameCount * 0.01;
      }

      // Render to low-res target
      this.renderer.setRenderTarget(this.renderTarget);
      this.renderer.render(this.scene, cameraOverride || this.camera);

      // Capture stats BEFORE switching render target (info resets per render call)
      this.stats.drawCalls = this.renderer.info.render.calls;
      this.stats.triangles = this.renderer.info.render.triangles;

      // Render post-processing to screen
      this.renderer.setRenderTarget(null);
      this.renderer.render(this.postScene, this.postCamera);

      // Update stats
      this.stats.fps = Math.round(1000 / Math.max(elapsed, 1));
    },

    /**
     * Update configuration
     */
    updateConfig: function(newConfig) {
      Object.assign(this.config, newConfig);

      // Apply resolution change
      if (newConfig.internalWidth || newConfig.internalHeight) {
        this.setResolution(this.config.internalWidth, this.config.internalHeight);
      }

      // Update post-processing uniforms
      if (this.postMaterial) {
        this.postMaterial.uniforms.scanlines.value = this.config.scanlines ? 1.0 : 0.0;
        this.postMaterial.uniforms.crtEffect.value = this.config.crtEffect ? 1.0 : 0.0;
        this.postMaterial.uniforms.chromaticAberration.value = this.config.chromaticAberration ? 1.0 : 0.0;
        this.postMaterial.uniforms.analogNoise.value = this.config.analogNoise ? 1.0 : 0.0;
        this.postMaterial.uniforms.interlaced.value = this.config.interlaced ? 1.0 : 0.0;
      }

      // Update frame rate limit
      if (newConfig.frameRateLimit) {
        this.frameInterval = 1000 / this.config.frameRateLimit;
      }

      console.log('[PSX] Config updated:', this.config);
    },

    /**
     * Get VRAM usage
     */
    getVRAMUsage: function() {
      let total = 0;
      this.vramTextures.forEach(function(size) {
        total += size;
      });
      this.stats.vramUsage = total;
      return total;
    },

    /**
     * Register texture in VRAM simulation
     */
    registerTexture: function(id, width, height, bpp) {
      const size = (width * height * bpp) / 8;
      this.vramTextures.set(id, size);
      this.vramUsed += size;
      this.stats.texturesLoaded = this.vramTextures.size;
      return size;
    },

    /**
     * Unregister texture from VRAM
     */
    unregisterTexture: function(id) {
      if (this.vramTextures.has(id)) {
        this.vramUsed -= this.vramTextures.get(id);
        this.vramTextures.delete(id);
      }
    },

    /**
     * Get statistics
     */
    /** Apply a named memory profile. Budgets are estimates for retro hardware simulation. */
    setHardwareProfile: function(profile) {
      const profiles = {
        ps1: { ramSize: 2, vramSize: 1024, hardwareProfile: 'ps1' },
        expanded: { ramSize: 8, vramSize: 4 * 1024, hardwareProfile: 'expanded' },
        enhanced: { ramSize: 32, vramSize: 16 * 1024, hardwareProfile: 'enhanced' },
      };
      if (!profiles[profile]) return false;
      Object.assign(this.config, profiles[profile]);
      return true;
    },

    /** Estimate scene memory. JavaScript/browser memory is implementation-dependent. */
    estimateMemory: function(scene) {
      let geometry = 0, textures = 0, objectOverhead = 0;
      if (scene && scene.traverse) scene.traverse(function(obj) {
        objectOverhead += 256;
        if (obj.geometry && obj.geometry.attributes) {
          Object.keys(obj.geometry.attributes).forEach(function(key) {
            const attr = obj.geometry.attributes[key];
            if (attr && attr.array) geometry += attr.array.byteLength;
          });
          if (obj.geometry.index && obj.geometry.index.array) geometry += obj.geometry.index.array.byteLength;
        }
        const mats = Array.isArray(obj.material) ? obj.material : (obj.material ? [obj.material] : []);
        mats.forEach(function(mat) {
          if (!mat) return;
          ['map','normalMap','roughnessMap','metalnessMap','alphaMap','emissiveMap'].forEach(function(key) {
            const tex = mat[key];
            if (tex && tex.image) {
              const image = tex.image;
              const w = image.width || image.videoWidth || 0;
              const h = image.height || image.videoHeight || 0;
              if (w && h) textures += w * h * 4;
            }
          });
        });
      });
      // Three.js objects/materials and JS data have substantial runtime overhead.
      const overhead = objectOverhead;
      this.ramBreakdown = { geometry: geometry, textures: textures, overhead: overhead };
      this.ramUsed = geometry + textures + overhead;
      this.stats.ramUsage = this.ramUsed;
      return { total: this.ramUsed, geometry: geometry, textures: textures, overhead: overhead,
        budget: (this.config.ramSize || 2) * 1024 * 1024 };
    },

    getStats: function() {
      return Object.assign({}, this.stats, {
        vramUsed: this.vramUsed,
        vramTotal: this.config.vramSize * 1024,
        ramUsed: this.ramUsed,
        ramTotal: (this.config.ramSize || 2) * 1024 * 1024,
        hardwareProfile: this.config.hardwareProfile || 'ps1',
        frameCount: this.frameCount,
      });
    },

    /**
     * Resize handler
     */
    resize: function(width, height) {
      if (this.camera) {
        this.camera.aspect = width / height;
        this.camera.updateProjectionMatrix();
      }
    },

    /**
     * Dispose renderer
     */
    dispose: function() {
      if (this.renderer) {
        this.renderer.dispose();
      }
      if (this.renderTarget) {
        this.renderTarget.dispose();
      }
      this.isInitialized = false;
    }
  };

  // Export
  global.PSXRenderer = PSXRenderer;

})(typeof window !== 'undefined' ? window : this);
