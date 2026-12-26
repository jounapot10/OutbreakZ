/* ============================================================
   PSX RETRO 3D ENGINE - Texture System
   Low-res textures, 4/8-bit indexed, nearest-neighbor
   ============================================================ */
(function(global) {
  'use strict';

  const PSXTexture = {
    textureCache: new Map(),
    paletteCache: new Map(),

    /**
     * Generate a procedural texture
     */
    generate: function(width, height, type, options) {
      options = options || {};
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');

      switch (type) {
        case 'checker':
          this.generateChecker(ctx, width, height, options);
          break;
        case 'noise':
          this.generateNoise(ctx, width, height, options);
          break;
        case 'brick':
          this.generateBrick(ctx, width, height, options);
          break;
        case 'concrete':
          this.generateConcrete(ctx, width, height, options);
          break;
        case 'wood':
          this.generateWood(ctx, width, height, options);
          break;
        case 'metal':
          this.generateMetal(ctx, width, height, options);
          break;
        case 'asphalt':
          this.generateAsphalt(ctx, width, height, options);
          break;
        case 'grass':
          this.generateGrass(ctx, width, height, options);
          break;
        case 'tile':
          this.generateTile(ctx, width, height, options);
          break;
        case 'glassBroken':
          this.generateGlassBroken(ctx, width, height, options);
          break;
        case 'woodPlank':
          this.generateWoodPlank(ctx, width, height, options);
          break;
        case 'siding':
          this.generateSiding(ctx, width, height, options);
          break;
        case 'metalPanel':
          this.generateMetalPanel(ctx, width, height, options);
          break;
        case 'signage':
          this.generateSignage(ctx, width, height, options);
          break;
        case 'door':
          this.generateDoor(ctx, width, height, options);
          break;
        case 'window':
          this.generateWindow(ctx, width, height, options);
          break;
        case 'blood':
          this.generateBlood(ctx, width, height, options);
          break;
          case 'rust':
          this.generateRust(ctx, width, height, options);
          break;
        default:
          this.generateNoise(ctx, width, height, options);
      }

      // Quantize to PSX color depth
      this.quantizeCanvas(ctx, width, height, options.bpp || 8);

      // Apply dithering if requested
      if (options.dither) {
        this.applyDithering(ctx, width, height);
      }

      const texture = new THREE.CanvasTexture(canvas);
      this.applyPsxFiltering(texture);

      return texture;
    },

    /**
     * Apply the engine's texture filtering policy.
     *
     * The old setup used NearestFilter for BOTH magnification and minification
     * with mipmaps off. That is authentic when a surface fills the screen, but
     * the moment you walk up to a wall it turns into shimmering noise: every
     * texel is one hard pixel, there is nothing to average across, and the
     * texture reads as "enormous" even though its repeat is unchanged.
     *
     * Nearest magnification is kept — that is the PSX crunch, and it is what
     * makes close-up surfaces look deliberately retro. Minification switches to
     * a mipmapped linear filter so distant geometry averages down smoothly.
     * Anisotropy is raised as well, which is what stops a wall seen at a
     * grazing angle from smearing.
     */
    applyPsxFiltering: function(texture) {
      texture.magFilter = THREE.NearestFilter;   // close-up PSX crunch
      texture.minFilter = THREE.LinearMipmapLinearFilter;  // no distant shimmer
      texture.generateMipmaps = true;
      const maxAniso = (global.THREE && THREE.WebGLRenderer)
        ? 4 : 1;
      texture.anisotropy = maxAniso;
      return texture;
    },

    generateChecker: function(ctx, w, h, opts) {
      const colors = opts.colors || [0x3a3a3a, 0x2a2a2a];
      const size = opts.size || 8;
      for (let y = 0; y < h; y += size) {
        for (let x = 0; x < w; x += size) {
          const idx = ((x / size) + (y / size)) % 2;
          ctx.fillStyle = '#' + colors[idx].toString(16).padStart(6, '0');
          ctx.fillRect(x, y, size, size);
        }
      }
    },

    generateNoise: function(ctx, w, h, opts) {
      const baseColor = opts.color || 0x444444;
      const variance = opts.variance || 20;
      const r = (baseColor >> 16) & 0xFF;
      const g = (baseColor >> 8) & 0xFF;
      const b = baseColor & 0xFF;

      // Base
      ctx.fillStyle = 'rgb(' + r + ',' + g + ',' + b + ')';
      ctx.fillRect(0, 0, w, h);

      // Coarse blocky variation instead of per-pixel static
      const blockSize = opts.blockSize || 2;
      for (let by = 0; by < h; by += blockSize) {
        for (let bx = 0; bx < w; bx += blockSize) {
          const n = (Math.random() - 0.5) * variance;
          ctx.fillStyle = 'rgb(' +
            Math.max(0, Math.min(255, Math.round(r + n))) + ',' +
            Math.max(0, Math.min(255, Math.round(g + n))) + ',' +
            Math.max(0, Math.min(255, Math.round(b + n))) + ')';
          ctx.fillRect(bx, by, blockSize, blockSize);
        }
      }
    },

    generateBrick: function(ctx, w, h, opts) {
      const brickColor = opts.color || 0x8b4513;
      const mortarColor = opts.mortarColor || 0x4a4a4a;
      const brickW = opts.brickW || 16;
      const brickH = opts.brickH || 8;
      const mortarSize = opts.mortarSize || 1;

      ctx.fillStyle = '#' + mortarColor.toString(16).padStart(6, '0');
      ctx.fillRect(0, 0, w, h);

      const r = (brickColor >> 16) & 0xFF;
      const g = (brickColor >> 8) & 0xFF;
      const b = brickColor & 0xFF;

      // 'damp' darkens the lower third of the wall (mould / water staining
      // rising from the ground) - a cheap read of weathering without any assets.
      const dampStart = opts.damp ? Math.floor(h * 2 / 3) : h;

      for (let row = 0; row < h / brickH; row++) {
        const offset = (row % 2) * (brickW / 2);
        for (let col = -1; col < w / brickW + 1; col++) {
          const x = col * brickW + offset;
          const y = row * brickH;

          // Per-brick colour jitter (per-channel, so bricks drift in hue too)
          const variance = (Math.random() - 0.5) * 30;
          const hue = (Math.random() - 0.5) * 10;
          let cr = Math.max(0, Math.min(255, Math.round(r + variance + hue)));
          let cg = Math.max(0, Math.min(255, Math.round(g + variance)));
          let cb = Math.max(0, Math.min(255, Math.round(b + variance - hue)));

          // Wet / stained band near the ground
          if (y + brickH > dampStart) {
            const depth = Math.min(1, (y + brickH - dampStart) / (h - dampStart + 1));
            const shade = 1 - depth * 0.38;
            cr = Math.max(0, Math.min(255, Math.round(cr * shade)));
            cg = Math.max(0, Math.min(255, Math.round(cg * shade)));
            cb = Math.max(0, Math.min(255, Math.round(cb * shade)));
          }

          ctx.fillStyle = 'rgb(' + cr + ',' + cg + ',' + cb + ')';
          ctx.fillRect(x + mortarSize, y + mortarSize, brickW - mortarSize * 2, brickH - mortarSize * 2);

          // Top edge highlight / bottom edge shade gives each brick relief
          const edge = Math.max(1, Math.floor(brickH * 0.15));
          ctx.fillStyle = 'rgba(255,255,255,0.06)';
          ctx.fillRect(x + mortarSize, y + mortarSize, brickW - mortarSize * 2, edge);
          ctx.fillStyle = 'rgba(0,0,0,0.16)';
          ctx.fillRect(x + mortarSize, y + brickH - mortarSize - edge, brickW - mortarSize * 2, edge);
        }
      }
    },

    generateConcrete: function(ctx, w, h, opts) {
      const baseColor = opts.color || 0x666666;
      const r = (baseColor >> 16) & 0xFF;
      const g = (baseColor >> 8) & 0xFF;
      const b = baseColor & 0xFF;

      // Base fill
      ctx.fillStyle = 'rgb(' + r + ',' + g + ',' + b + ')';
      ctx.fillRect(0, 0, w, h);

      // Subtle large-scale mottling (blocky, not per-pixel noise).
      // PS1 textures read as flat panels with a few stains, not TV static.
      const blocks = 8;
      const blockSize = Math.max(2, Math.floor(w / blocks));
      for (let by = 0; by < h; by += blockSize) {
        for (let bx = 0; bx < w; bx += blockSize) {
          const n = (Math.random() - 0.5) * 16;
          ctx.fillStyle = 'rgb(' +
            Math.max(0, Math.min(255, Math.round(r + n))) + ',' +
            Math.max(0, Math.min(255, Math.round(g + n))) + ',' +
            Math.max(0, Math.min(255, Math.round(b + n))) + ')';
          ctx.fillRect(bx, by, blockSize, blockSize);
        }
      }

      // Aggregate speckle - a scatter of coarse gravel/sand grains, denser
      // than mottling and lighter, so the surface reads as poured concrete.
      const specks = opts.aggregate !== false ? Math.floor((w * h) / 90) : 0;
      for (let i = 0; i < specks; i++) {
        const px = Math.floor(Math.random() * w);
        const py = Math.floor(Math.random() * h);
        const size = 1 + (Math.random() < 0.2 ? 1 : 0);
        const shade = Math.round(r + (Math.random() - 0.35) * 46);
        ctx.fillStyle = 'rgba(' + Math.max(0, Math.min(255, shade)) + ',' +
          Math.max(0, Math.min(255, shade)) + ',' +
          Math.max(0, Math.min(255, shade)) + ',0.55)';
        ctx.fillRect(px, py, size, size);
      }

      // Vertical water staining streaks running down from the panel seams
      if (opts.stains !== false) {
        const streaks = 3 + Math.floor(Math.random() * 3);
        for (let i = 0; i < streaks; i++) {
          const sx = Math.floor(Math.random() * w);
          const sw = 1 + Math.floor(Math.random() * 2);
          const sy = Math.random() * h * 0.3;
          const sh = h - sy;
          ctx.fillStyle = 'rgba(20,18,14,0.16)';
          ctx.fillRect(sx, sy, sw, sh);
          // Dirty splash widening just under the seam
          ctx.fillStyle = 'rgba(20,18,14,0.10)';
          ctx.fillRect(Math.max(0, sx - 1), sy, sw + 2, Math.min(h - sy, 6));
          // Darker crust at the very bottom of the run
          ctx.fillStyle = 'rgba(20,18,14,0.22)';
          ctx.fillRect(Math.max(0, sx - 1), h - 4, sw + 2, 4);
        }
      }

      // A few darker stains
      for (let i = 0; i < 4; i++) {
        const sx = Math.random() * w;
        const sy = Math.random() * h;
        const sr = 3 + Math.random() * 6;
        const grad = ctx.createRadialGradient(sx, sy, 0, sx, sy, sr);
        grad.addColorStop(0, 'rgba(0,0,0,0.18)');
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(sx, sy, sr, 0, Math.PI * 2);
        ctx.fill();
      }

      // Panel seams - horizontal and vertical lines give the surface structure
      ctx.strokeStyle = 'rgba(0,0,0,0.25)';
      ctx.lineWidth = 1;
      const seam = Math.max(8, Math.floor(h / 3));
      for (let y = seam; y < h; y += seam) {
        ctx.beginPath();
        ctx.moveTo(0, y + 0.5);
        ctx.lineTo(w, y + 0.5);
        ctx.stroke();
      }
      for (let x = seam; x < w; x += seam) {
        ctx.beginPath();
        ctx.moveTo(x + 0.5, 0);
        ctx.lineTo(x + 0.5, h);
        ctx.stroke();
      }

      // Cracks
      if (opts.cracks) {
        ctx.strokeStyle = 'rgba(0,0,0,0.4)';
        ctx.lineWidth = 1;
        for (let i = 0; i < 2; i++) {
          ctx.beginPath();
          let cx = Math.random() * w;
          let cy = Math.random() * h;
          ctx.moveTo(cx, cy);
          for (let j = 0; j < 4; j++) {
            cx += (Math.random() - 0.5) * 14;
            cy += (Math.random() - 0.5) * 14;
            ctx.lineTo(cx, cy);
          }
          ctx.stroke();
        }
      }
    },

    generateWood: function(ctx, w, h, opts) {
      const baseColor = opts.color || 0x8b6914;
      const r = (baseColor >> 16) & 0xFF;
      const g = (baseColor >> 8) & 0xFF;
      const b = baseColor & 0xFF;

      // Vertical grain
      for (let x = 0; x < w; x++) {
        const grain = Math.sin(x * 0.3) * 15 + Math.sin(x * 0.1) * 10;
        for (let y = 0; y < h; y++) {
          const n = grain + (Math.random() - 0.5) * 20;
          const cr = Math.max(0, Math.min(255, Math.round(r + n)));
          const cg = Math.max(0, Math.min(255, Math.round(g + n)));
          const cb = Math.max(0, Math.min(255, Math.round(b + n)));
          ctx.fillStyle = 'rgb(' + cr + ',' + cg + ',' + cb + ')';
          ctx.fillRect(x, y, 1, 1);
        }
      }

      // Knots
      if (opts.knots) {
        for (let i = 0; i < 2; i++) {
          const kx = Math.random() * w;
          const ky = Math.random() * h;
          const kr = 3 + Math.random() * 5;
          for (let dy = -kr; dy <= kr; dy++) {
            for (let dx = -kr; dx <= kr; dx++) {
              const dist = Math.sqrt(dx * dx + dy * dy);
              if (dist < kr) {
                const factor = 1 - dist / kr;
                ctx.fillStyle = 'rgba(60, 40, 10, ' + (factor * 0.5) + ')';
                ctx.fillRect(kx + dx, ky + dy, 1, 1);
              }
            }
          }
        }
      }
    },

    generateMetal: function(ctx, w, h, opts) {
      const baseColor = opts.color || 0x777777;
      const r = (baseColor >> 16) & 0xFF;
      const g = (baseColor >> 8) & 0xFF;
      const b = baseColor & 0xFF;

      // Brushed metal effect
      for (let y = 0; y < h; y++) {
        const brush = Math.sin(y * 0.5) * 10;
        for (let x = 0; x < w; x++) {
          const n = brush + (Math.random() - 0.5) * 15;
          const cr = Math.max(0, Math.min(255, Math.round(r + n)));
          const cg = Math.max(0, Math.min(255, Math.round(g + n)));
          const cb = Math.max(0, Math.min(255, Math.round(b + n)));
          ctx.fillStyle = 'rgb(' + cr + ',' + cg + ',' + cb + ')';
          ctx.fillRect(x, y, 1, 1);
        }
      }

      // Rust spots
      if (opts.rust) {
        for (let i = 0; i < 5; i++) {
          const rx = Math.random() * w;
          const ry = Math.random() * h;
          const rr = 2 + Math.random() * 8;
          for (let dy = -rr; dy <= rr; dy++) {
            for (let dx = -rr; dx <= rr; dx++) {
              const dist = Math.sqrt(dx * dx + dy * dy);
              if (dist < rr && Math.random() > dist / rr) {
                ctx.fillStyle = 'rgba(139, 69, 19, 0.6)';
                ctx.fillRect(rx + dx, ry + dy, 1, 1);
              }
            }
          }
        }
      }
    },

    generateAsphalt: function(ctx, w, h, opts) {
      const baseColor = opts.color || 0x333333;
      const r = (baseColor >> 16) & 0xFF;
      const g = (baseColor >> 8) & 0xFF;
      const b = baseColor & 0xFF;

      // Base
      ctx.fillStyle = 'rgb(' + r + ',' + g + ',' + b + ')';
      ctx.fillRect(0, 0, w, h);

      // Blocky tonal variation (coarse, not per-pixel static)
      const blockSize = 4;
      for (let by = 0; by < h; by += blockSize) {
        for (let bx = 0; bx < w; bx += blockSize) {
          const n = (Math.random() - 0.5) * 14;
          ctx.fillStyle = 'rgb(' +
            Math.max(0, Math.min(255, Math.round(r + n))) + ',' +
            Math.max(0, Math.min(255, Math.round(g + n))) + ',' +
            Math.max(0, Math.min(255, Math.round(b + n))) + ')';
          ctx.fillRect(bx, by, blockSize, blockSize);
        }
      }

      // Pebbles / gravel specks
      if (opts.pebbles) {
        for (let i = 0; i < 25; i++) {
          const px = Math.floor(Math.random() * w);
          const py = Math.floor(Math.random() * h);
          const shade = Math.round(70 + Math.random() * 50);
          ctx.fillStyle = 'rgb(' + shade + ',' + shade + ',' + shade + ')';
          ctx.fillRect(px, py, 1, 1);
        }
      }

      // Road markings
      if (opts.laneMarkings) {
        ctx.fillStyle = 'rgb(200, 200, 50)';
        for (let y = 0; y < h; y += 16) {
          ctx.fillRect(w / 2 - 1, y, 2, 8);
        }
      }
    },

    generateGrass: function(ctx, w, h, opts) {
      const baseColor = opts.color || 0x2d5a1e;
      const r = (baseColor >> 16) & 0xFF;
      const g = (baseColor >> 8) & 0xFF;
      const b = baseColor & 0xFF;

      // Base
      ctx.fillStyle = 'rgb(' + r + ',' + g + ',' + b + ')';
      ctx.fillRect(0, 0, w, h);

      // Coarse clumps of grass tone
      const blockSize = 3;
      for (let by = 0; by < h; by += blockSize) {
        for (let bx = 0; bx < w; bx += blockSize) {
          const n = (Math.random() - 0.5) * 26;
          ctx.fillStyle = 'rgb(' +
            Math.max(0, Math.min(255, Math.round(r + n))) + ',' +
            Math.max(0, Math.min(255, Math.round(g + n * 1.2))) + ',' +
            Math.max(0, Math.min(255, Math.round(b + n))) + ')';
          ctx.fillRect(bx, by, blockSize, blockSize);
        }
      }

      // A few blade strokes for texture
      ctx.strokeStyle = 'rgba(20, 60, 15, 0.5)';
      ctx.lineWidth = 1;
      for (let i = 0; i < 30; i++) {
        const x = Math.random() * w;
        const y = Math.random() * h;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + (Math.random() - 0.5) * 2, y - 2 - Math.random() * 2);
        ctx.stroke();
      }
    },

    generateTile: function(ctx, w, h, opts) {
      const colors = opts.colors || [0x888888, 0x777777];
      const size = opts.size || 8;
      const gap = opts.gap || 1;
      const groutColor = opts.groutColor || 0x141414;

      ctx.fillStyle = '#' + groutColor.toString(16).padStart(6, '0');
      ctx.fillRect(0, 0, w, h);

      const base = [
        { r: (colors[0] >> 16) & 0xFF, g: (colors[0] >> 8) & 0xFF, b: colors[0] & 0xFF },
        { r: (colors[1] >> 16) & 0xFF, g: (colors[1] >> 8) & 0xFF, b: colors[1] & 0xFF },
      ];

      for (let y = 0; y < h; y += size) {
        for (let x = 0; x < w; x += size) {
          const idx = ((x / size) + (y / size)) % 2;
          const c = base[idx];

          // Per-tile jitter so a floor of identical tiles reads as laid by hand
          const n = (Math.random() - 0.5) * 26;
          const cr = Math.max(0, Math.min(255, Math.round(c.r + n)));
          const cg = Math.max(0, Math.min(255, Math.round(c.g + n)));
          const cb = Math.max(0, Math.min(255, Math.round(c.b + n)));
          ctx.fillStyle = 'rgb(' + cr + ',' + cg + ',' + cb + ')';
          ctx.fillRect(x + gap, y + gap, size - gap * 2, size - gap * 2);

          // Slight top-lit edge keeps the tile from looking like a flat decal
          const edge = Math.max(1, Math.floor((size - gap * 2) * 0.18));
          ctx.fillStyle = 'rgba(255,255,255,0.07)';
          ctx.fillRect(x + gap, y + gap, size - gap * 2, edge);
          ctx.fillStyle = 'rgba(0,0,0,0.14)';
          ctx.fillRect(x + gap, y + size - gap - edge, size - gap * 2, edge);
        }
      }

      // Grout smudge in the joints
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      for (let y = 0; y < h; y += size) {
        ctx.fillRect(0, y, w, gap);
      }
      for (let x = 0; x < w; x += size) {
        ctx.fillRect(x, 0, gap, h);
      }
    },

    generateDoor: function(ctx, w, h, opts) {
      const color = opts.color || 0x6b4423;
      const r = (color >> 16) & 0xFF;
      const g = (color >> 8) & 0xFF;
      const b = color & 0xFF;

      // Wood grain background
      for (let x = 0; x < w; x++) {
        const grain = Math.sin(x * 0.4) * 10;
        for (let y = 0; y < h; y++) {
          const n = grain + (Math.random() - 0.5) * 15;
          const cr = Math.max(0, Math.min(255, Math.round(r + n)));
          const cg = Math.max(0, Math.min(255, Math.round(g + n)));
          const cb = Math.max(0, Math.min(255, Math.round(b + n)));
          ctx.fillStyle = 'rgb(' + cr + ',' + cg + ',' + cb + ')';
          ctx.fillRect(x, y, 1, 1);
        }
      }

      // Door frame
      ctx.strokeStyle = 'rgb(' + Math.round(r * 0.6) + ',' + Math.round(g * 0.6) + ',' + Math.round(b * 0.6) + ')';
      ctx.lineWidth = 2;
      ctx.strokeRect(2, 2, w - 4, h - 4);

      // Panels
      ctx.strokeRect(6, 6, w - 12, h / 3 - 6);
      ctx.strokeRect(6, h / 3 + 3, w - 12, h / 3 - 6);
      ctx.strokeRect(6, 2 * h / 3 + 3, w - 12, h / 3 - 6);

      // Handle
      ctx.fillStyle = '#aa9944';
      ctx.fillRect(w - 12, h / 2 - 2, 6, 4);
    },

    generateWindow: function(ctx, w, h, opts) {
      const frameColor = opts.frameColor || 0x444444;
      const glassColor = opts.glassColor || 0x1a2a3a;

      // Frame
      ctx.fillStyle = '#' + frameColor.toString(16).padStart(6, '0');
      ctx.fillRect(0, 0, w, h);

      // Glass
      const margin = 4;
      ctx.fillStyle = '#' + glassColor.toString(16).padStart(6, '0');
      ctx.fillRect(margin, margin, w - margin * 2, h - margin * 2);

      // Cross frame
      ctx.fillStyle = '#' + frameColor.toString(16).padStart(6, '0');
      ctx.fillRect(w / 2 - 1, margin, 2, h - margin * 2);
      ctx.fillRect(margin, h / 2 - 1, w - margin * 2, 2);

      // Glass reflection
      ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
      ctx.beginPath();
      ctx.moveTo(margin, margin);
      ctx.lineTo(w / 2, margin);
      ctx.lineTo(margin, h / 2);
      ctx.closePath();
      ctx.fill();

      // Broken glass: radiating cracks from an impact point plus a few
      // shards punched out of the pane as dark holes.
      if (opts.broken) {
        this.drawBrokenGlass(ctx, w, h, margin, opts.cracks || 5);
      }
    },

    /**
     * Shared broken-glass overlay (used by generateWindow and
     * generateGlassBroken). The impact point is offset from the centre so
     * cracks don't always radiate dead-symmetrically.
     */
    drawBrokenGlass: function(ctx, w, h, margin, crackCount) {
      const cx = margin + (w - margin * 2) * (0.35 + Math.random() * 0.3);
      const cy = margin + (h - margin * 2) * (0.35 + Math.random() * 0.3);
      const reach = Math.max(w, h);

      // Radiating cracks
      ctx.strokeStyle = 'rgba(200,215,230,0.85)';
      ctx.lineWidth = 1;
      for (let i = 0; i < crackCount; i++) {
        const angle = (Math.PI * 2 * i) / crackCount + Math.random() * 0.6;
        const len = reach * (0.25 + Math.random() * 0.45);
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        let px = cx;
        let py = cy;
        const steps = 3 + Math.floor(Math.random() * 3);
        for (let s = 0; s < steps; s++) {
          const t = (s + 1) / steps;
          const wobble = (Math.random() - 0.5) * reach * 0.12;
          px = cx + Math.cos(angle) * len * t + Math.cos(angle + Math.PI / 2) * wobble;
          py = cy + Math.sin(angle) * len * t + Math.sin(angle + Math.PI / 2) * wobble;
          ctx.lineTo(px, py);
        }
        ctx.stroke();
      }

      // Concentric shock rings around the impact
      ctx.strokeStyle = 'rgba(200,215,230,0.4)';
      for (let i = 0; i < 2; i++) {
        ctx.beginPath();
        ctx.arc(cx, cy, 2 + i * 3 + Math.random() * 2, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Missing shards - dark holes punched through the pane
      const shards = 3 + Math.floor(Math.random() * 4);
      for (let i = 0; i < shards; i++) {
        const angle = Math.random() * Math.PI * 2;
        const dist = 3 + Math.random() * (reach * 0.3);
        const sx = Math.floor(cx + Math.cos(angle) * dist);
        const sy = Math.floor(cy + Math.sin(angle) * dist);
        const s = 1 + Math.floor(Math.random() * 3);
        if (sx >= margin && sx + s < w - margin && sy >= margin && sy + s < h - margin) {
          ctx.fillStyle = 'rgba(0,0,0,0.9)';
          ctx.fillRect(sx, sy, s, s);
          ctx.fillStyle = 'rgba(180,195,210,0.5)';
          ctx.fillRect(sx, sy, 1, 1);
        }
      }

      // Impact crater
      ctx.fillStyle = 'rgba(0,0,0,0.75)';
      ctx.fillRect(Math.floor(cx) - 1, Math.floor(cy) - 1, 3, 3);
    },

    /**
     * Broken window: cracks radiating from an impact point with a few shards
     * missing (dark holes showing through to nothing).
     */
    generateGlassBroken: function(ctx, w, h, opts) {
      const frameColor = opts.frameColor || 0x2a2a2a;
      const glassColor = opts.glassColor || 0x0d1620;

      // Frame / surround
      ctx.fillStyle = '#' + frameColor.toString(16).padStart(6, '0');
      ctx.fillRect(0, 0, w, h);

      // Outer frame bevel
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(0, 0, w, 1);
      ctx.fillRect(0, 0, 1, h);

      // Remaining glass
      const margin = 2;
      ctx.fillStyle = '#' + glassColor.toString(16).padStart(6, '0');
      ctx.fillRect(margin, margin, w - margin * 2, h - margin * 2);

      // Glass sheen
      ctx.fillStyle = 'rgba(150,180,210,0.14)';
      ctx.fillRect(margin, margin, Math.max(1, Math.floor(w / 2)), Math.max(1, Math.floor(h / 2)));

      // Cracks + missing shards
      this.drawBrokenGlass(ctx, w, h, margin, opts.cracks || 6);

      // Grime / dirt settling in the cracks
      ctx.fillStyle = 'rgba(15,20,25,0.35)';
      for (let i = 0; i < 6; i++) {
        const px = Math.floor(Math.random() * w);
        const py = Math.floor(Math.random() * h);
        ctx.fillRect(px, py, 1 + Math.floor(Math.random() * 2), 1);
      }
    },

    /**
     * Vertical planks with grain lines, nail heads at the ends and per-plank
     * colour jitter - used for doors and boarded-up openings.
     */
    generateWoodPlank: function(ctx, w, h, opts) {
      const color = opts.color || 0x6b4423;
      const r = (color >> 16) & 0xFF;
      const g = (color >> 8) & 0xFF;
      const b = color & 0xFF;

      const plankCount = opts.planks || Math.max(2, Math.floor(w / 12));
      const plankW = Math.max(2, Math.floor(w / plankCount));
      const gap = opts.gap !== undefined ? opts.gap : 1;

      for (let p = 0; p < plankCount; p++) {
        const px = p * plankW;
        const jitter = (Math.random() - 0.5) * 34;
        const pr = Math.max(0, Math.min(255, Math.round(r + jitter)));
        const pg = Math.max(0, Math.min(255, Math.round(g + jitter)));
        const pb = Math.max(0, Math.min(255, Math.round(b + jitter * 0.8)));

        // Plank body, drawn column by column so the grain runs vertically
        for (let x = px + gap; x < px + plankW - gap; x++) {
          const grain =
            Math.sin(x * 0.55 + p * 2.1) * 12 +
            Math.sin(x * 0.17) * 9 +
            Math.sin(x * 1.7) * 4;
          const n = grain + (Math.random() - 0.5) * 14;
          ctx.fillStyle = 'rgb(' +
            Math.max(0, Math.min(255, Math.round(pr + n))) + ',' +
            Math.max(0, Math.min(255, Math.round(pg + n * 0.9))) + ',' +
            Math.max(0, Math.min(255, Math.round(pb + n * 0.7))) + ')';
          ctx.fillRect(x, 0, 1, h);
        }

        // Dark shadow seam between planks
        ctx.fillStyle = 'rgba(0,0,0,0.45)';
        ctx.fillRect(px, 0, gap, h);

        // Nail heads top and bottom of every plank
        ctx.fillStyle = 'rgba(30,26,20,0.8)';
        const nx = px + Math.max(1, Math.floor(plankW * 0.25));
        ctx.fillRect(nx, 1, 2, 2);
        ctx.fillRect(nx, h - 3, 2, 2);
        ctx.fillStyle = 'rgba(190,180,150,0.55)';
        ctx.fillRect(nx, 1, 1, 1);
        ctx.fillRect(nx, h - 3, 1, 1);
      }

      // Occasional knot
      if (opts.knots) {
        const kx = Math.floor(Math.random() * (w - 6)) + 3;
        const ky = Math.floor(Math.random() * (h - 10)) + 5;
        ctx.fillStyle = 'rgba(45,25,8,0.65)';
        for (let dy = -3; dy <= 3; dy++) {
          for (let dx = -2; dx <= 2; dx++) {
            if (Math.abs(dx) / 2 + Math.abs(dy) / 3 < 1) ctx.fillRect(kx + dx, ky + dy, 1, 1);
          }
        }
      }
    },

    /** Muted horizontal weatherboard siding for small town exteriors. */
    generateSiding: function(ctx, w, h, opts) {
      const color=opts.color||0x66513e, r=(color>>16)&255, g=(color>>8)&255, b=color&255;
      const rows=opts.boards||12, rowH=Math.max(5,Math.floor(h/rows));
      for(let row=0;row<rows;row++){
        const y=row*rowH, shade=(Math.random()-0.5)*17;
        ctx.fillStyle='rgb('+Math.max(0,Math.min(255,r+shade))+','+Math.max(0,Math.min(255,g+shade))+','+Math.max(0,Math.min(255,b+shade))+')';
        ctx.fillRect(0,y,w,rowH-1);
        ctx.fillStyle='rgba(20,16,12,0.42)'; ctx.fillRect(0,y+rowH-2,w,2);
        for(let x=0;x<w;x+=1){
          if(Math.random()<0.13){
            ctx.fillStyle='rgba(20,16,12,'+(0.04+Math.random()*0.12)+')';
            ctx.fillRect(x,y+2+Math.random()*Math.max(1,rowH-4),1,1);
          }
        }
        const stagger=(row%2)*Math.floor(w/2);
        for(let x=stagger+8;x<w;x+=Math.max(24,Math.floor(w/3))){
          ctx.fillStyle='rgba(25,22,19,0.72)'; ctx.fillRect(x,y+2,2,2);
          ctx.fillStyle='rgba(190,174,145,0.45)'; ctx.fillRect(x,y+2,1,1);
        }
      }
      ctx.fillStyle='rgba(18,18,17,0.2)'; ctx.fillRect(0,0,w,2);
    },

    /**
     * Corrugated / riveted metal sheet with rust streaks - warehouse and
     * industrial shutters.
     */
    generateMetalPanel: function(ctx, w, h, opts) {
      const color = opts.color || 0x777777;
      const r = (color >> 16) & 0xFF;
      const g = (color >> 8) & 0xFF;
      const b = color & 0xFF;

      // Corrugation: alternating light/dark vertical ribs
      const ribW = opts.ribWidth || 4;
      for (let x = 0; x < w; x++) {
        const phase = Math.sin((x / ribW) * Math.PI * 2);
        const shade = 1 + phase * 0.22;
        // Horizontal banding so panels don't read as one flat gradient
        const band = Math.sin(x * 0.31) * 0.05;
        const n = (Math.random() - 0.5) * 10;
        const f = shade + band + n / 255;
        ctx.fillStyle = 'rgb(' +
          Math.max(0, Math.min(255, Math.round(r * f))) + ',' +
          Math.max(0, Math.min(255, Math.round(g * f))) + ',' +
          Math.max(0, Math.min(255, Math.round(b * f))) + ')';
        ctx.fillRect(x, 0, 1, h);
      }

      // Rivets down the rib crests
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      for (let x = Math.floor(ribW / 2); x < w; x += ribW) {
        for (let y = 2; y < h; y += Math.max(6, Math.floor(h / 6))) {
          ctx.fillRect(x, y, 1, 1);
        }
      }
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      for (let x = Math.floor(ribW / 2); x < w; x += ribW) {
        for (let y = 3; y < h; y += Math.max(6, Math.floor(h / 6))) {
          ctx.fillRect(x, y, 1, 1);
        }
      }

      // Horizontal seam near the top
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.fillRect(0, Math.floor(h / 3), w, 1);
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      ctx.fillRect(0, Math.floor(h / 3) + 1, w, 1);

      // Rust streaks running down from the seam and the rivets
      const rustR = 139, rustG = 69, rustB = 19;
      for (let i = 0; i < 6; i++) {
        const sx = Math.floor(Math.random() * w);
        const sy = Math.floor(Math.random() * h * 0.4);
        const sw = 1 + (Math.random() < 0.3 ? 1 : 0);
        const sh = Math.floor(h * (0.2 + Math.random() * 0.6));
        ctx.fillStyle = 'rgba(' + rustR + ',' + rustG + ',' + rustB + ',0.4)';
        ctx.fillRect(sx, sy, sw, sh);
        ctx.fillStyle = 'rgba(' + rustR + ',' + rustG + ',' + rustB + ',0.18)';
        ctx.fillRect(Math.max(0, sx - 1), sy, sw + 2, sh);
      }

      // Rust blotches near the bottom edge (water pooling)
      for (let i = 0; i < 8; i++) {
        const bx = Math.floor(Math.random() * w);
        const by = h - 2 - Math.floor(Math.random() * 5);
        const bs = 1 + Math.floor(Math.random() * 3);
        ctx.fillStyle = 'rgba(' + rustR + ',' + rustG + ',' + rustB + ',0.55)';
        ctx.fillRect(bx, by, bs, bs);
      }
    },

    /**
     * Lit shop sign: dark housing with a bright horizontal band and a few
     * bright blocks that read as letterforms at PSX resolution.
     */
    generateSignage: function(ctx, w, h, opts) {
      const color = opts.color || 0xffcc44;
      const cr = (color >> 16) & 0xFF;
      const cg = (color >> 8) & 0xFF;
      const cb = color & 0xFF;
      const housing = opts.housing || 0x101018;

      // Housing
      ctx.fillStyle = '#' + housing.toString(16).padStart(6, '0');
      ctx.fillRect(0, 0, w, h);

      // Housing frame
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(0, 0, w, 1);
      ctx.fillRect(0, h - 1, w, 1);
      ctx.fillRect(0, 0, 1, h);
      ctx.fillRect(w - 1, 0, 1, h);

      // Bright horizontal band (the sign face)
      const bandH = Math.max(3, Math.floor(h * 0.42));
      const bandY = Math.floor((h - bandH) / 2);
      ctx.fillStyle = 'rgb(' +
        Math.round(cr * 0.35) + ',' +
        Math.round(cg * 0.35) + ',' +
        Math.round(cb * 0.35) + ')';
      ctx.fillRect(2, bandY, w - 4, bandH);

      // Hot core of the band
      ctx.fillStyle = 'rgba(' + cr + ',' + cg + ',' + cb + ',0.85)';
      ctx.fillRect(2, bandY + Math.max(1, Math.floor(bandH * 0.25)), w - 4, Math.max(1, Math.floor(bandH * 0.5)));

      // Letter blocks: bright rectangles of varying width
      const blocks = opts.blocks || Math.max(3, Math.floor(w / 8));
      const innerX = 3;
      const innerW = Math.max(1, w - 6);
      const letterH = Math.max(1, bandH - 2);
      for (let i = 0; i < blocks; i++) {
        const bw = 1 + Math.floor(Math.random() * Math.max(1, Math.floor(innerW / blocks) - 1));
        const bx = innerX + Math.floor((innerW / blocks) * i) + Math.floor(Math.random() * Math.max(1, Math.floor(innerW / blocks / 3)));
        const by = bandY + 1 + Math.floor(Math.random() * 1);
        if (bx + bw > w - 3) continue;
        ctx.fillStyle = 'rgb(' + cr + ',' + cg + ',' + cb + ')';
        ctx.fillRect(bx, by, bw, letterH);
      }

      // Flicker / dead-pixel gaps in the band
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      for (let i = 0; i < 3; i++) {
        const px = 2 + Math.floor(Math.random() * (w - 4));
        const py = bandY + Math.floor(Math.random() * bandH);
        ctx.fillRect(px, py, 1, 1);
      }

      // Mounting brackets
      ctx.fillStyle = 'rgba(20,20,26,0.9)';
      ctx.fillRect(1, 1, 2, 2);
      ctx.fillRect(w - 3, 1, 2, 2);
      ctx.fillRect(1, h - 3, 2, 2);
      ctx.fillRect(w - 3, h - 3, 2, 2);
    },

    generateBlood: function(ctx, w, h, opts) {
      const color = opts.color || 0x8b0000;
      const r = (color >> 16) & 0xFF;
      const g = (color >> 8) & 0xFF;
      const b = color & 0xFF;

      // Base
      ctx.fillStyle = 'rgb(' + Math.round(r * 0.3) + ',' + Math.round(g * 0.3) + ',' + Math.round(b * 0.3) + ')';
      ctx.fillRect(0, 0, w, h);

      // Splatter
      for (let i = 0; i < 15; i++) {
        const cx = Math.random() * w;
        const cy = Math.random() * h;
        const radius = 2 + Math.random() * 8;
        for (let dy = -radius; dy <= radius; dy++) {
          for (let dx = -radius; dx <= radius; dx++) {
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist < radius && Math.random() > dist / radius * 0.7) {
              const n = (Math.random() - 0.5) * 20;
              const cr = Math.max(0, Math.min(255, Math.round(r + n)));
              const cg = Math.max(0, Math.min(255, Math.round(g + n)));
              const cb = Math.max(0, Math.min(255, Math.round(b + n)));
              ctx.fillStyle = 'rgb(' + cr + ',' + cg + ',' + cb + ')';
              ctx.fillRect(cx + dx, cy + dy, 1, 1);
            }
          }
        }
      }
    },

    generateRust: function(ctx, w, h, opts) {
      const baseColor = opts.color || 0x8b4513;
      const r = (baseColor >> 16) & 0xFF;
      const g = (baseColor >> 8) & 0xFF;
      const b = baseColor & 0xFF;

      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const n = (Math.random() - 0.5) * 50;
          const cr = Math.max(0, Math.min(255, Math.round(r + n)));
          const cg = Math.max(0, Math.min(255, Math.round(g + n)));
          const cb = Math.max(0, Math.min(255, Math.round(b + n)));
          ctx.fillStyle = 'rgb(' + cr + ',' + cg + ',' + cb + ')';
          ctx.fillRect(x, y, 1, 1);
        }
      }

      // Dark spots
      for (let i = 0; i < 8; i++) {
        const cx = Math.random() * w;
        const cy = Math.random() * h;
        const radius = 3 + Math.random() * 10;
        ctx.fillStyle = 'rgba(40, 20, 5, 0.5)';
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.fill();
      }
    },

    /**
     * Quantize canvas to limited color depth
     */
    quantizeCanvas: function(ctx, w, h, bpp) {
      const imageData = ctx.getImageData(0, 0, w, h);
      const data = imageData.data;
      const levels = Math.pow(2, bpp / 3) - 1;

      for (let i = 0; i < data.length; i += 4) {
        data[i] = Math.round(data[i] / 255 * levels) / levels * 255;
        data[i + 1] = Math.round(data[i + 1] / 255 * levels) / levels * 255;
        data[i + 2] = Math.round(data[i + 2] / 255 * levels) / levels * 255;
      }

      ctx.putImageData(imageData, 0, 0);
    },

    /**
     * Apply Bayer dithering
     */
    applyDithering: function(ctx, w, h) {
      const imageData = ctx.getImageData(0, 0, w, h);
      const data = imageData.data;
      const bayer = [
        [0, 8, 2, 10],
        [12, 4, 14, 6],
        [3, 11, 1, 9],
        [15, 7, 13, 5]
      ];

      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const i = (y * w + x) * 4;
          const threshold = (bayer[y % 4][x % 4] / 16 - 0.5) * 32;
          data[i] = Math.max(0, Math.min(255, data[i] + threshold));
          data[i + 1] = Math.max(0, Math.min(255, data[i + 1] + threshold));
          data[i + 2] = Math.max(0, Math.min(255, data[i + 2] + threshold));
        }
      }

      ctx.putImageData(imageData, 0, 0);
    },

    /**
     * Create indexed color texture (4-bit or 8-bit)
     */
    createIndexedTexture: function(width, height, palette, indices) {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      const imageData = ctx.createImageData(width, height);

      for (let i = 0; i < indices.length; i++) {
        const color = palette[indices[i]];
        imageData.data[i * 4] = (color >> 16) & 0xFF;
        imageData.data[i * 4 + 1] = (color >> 8) & 0xFF;
        imageData.data[i * 4 + 2] = color & 0xFF;
        imageData.data[i * 4 + 3] = 255;
      }

      ctx.putImageData(imageData, 0, 0);

      const texture = new THREE.CanvasTexture(canvas);
      this.applyPsxFiltering(texture);

      return texture;
    },

    /**
     * Get or create cached texture
     */
    getTexture: function(key, width, height, type, options) {
      // Include options in cache key to prevent texture collisions
      // (e.g. two 'concrete' textures with different colors)
      const optKey = options ? JSON.stringify(options) : '';
      const cacheKey = key + '_' + width + 'x' + height + '_' + type + '_' + optKey;
      if (this.textureCache.has(cacheKey)) {
        // Materials often need different UV repeat/wrap settings. Returning the
        // cached Texture itself lets one object's repeat overwrite every other
        // object's mapping. Keep a canonical cached source and give each
        // consumer an independent Texture instance.
        const cached = this.textureCache.get(cacheKey);
        return typeof cached.clone === 'function' ? cached.clone() : cached;
      }

      const texture = this.generate(width, height, type, options);
      this.textureCache.set(cacheKey, texture);
      return typeof texture.clone === 'function' ? texture.clone() : texture;
    },

    /**
     * Clear texture cache
     */
    clearCache: function() {
      this.textureCache.forEach(function(texture) {
        texture.dispose();
      });
      this.textureCache.clear();
    }
  };

  global.PSXTexture = PSXTexture;

})(typeof window !== 'undefined' ? window : this);
