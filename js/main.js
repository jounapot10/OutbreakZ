/* ============================================================
   PSX RETRO 3D ENGINE - Main Entry Point
   ============================================================ */
(function() {
  'use strict';

  const PSXEngine = {
    game: null,
    ui: null,
    editor: null,
    demoLevel: null,
    isRunning: false,
    lastTime: 0,
    accumulator: 0,
    fixedDelta: 1 / 30, // 30 FPS fixed timestep

    /**
     * Initialize engine
     */
    init: function() {
      console.log('[PSX] Initializing PSX Retro 3D Engine...');

      // Global error handler so failures are visible instead of a stuck loading screen
      window.addEventListener('error', function(e) {
        console.error('[PSX] ERROR:', e.message, e.filename, e.lineno);
        var el = document.getElementById('psx-fatal-error');
        if (!el) {
          el = document.createElement('div');
          el.id = 'psx-fatal-error';
          el.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;background:#200;color:#f88;font-family:monospace;font-size:13px;padding:20px;z-index:99999;overflow:auto;white-space:pre-wrap;';
          document.body.appendChild(el);
        }
        el.textContent += 'ERROR: ' + e.message + '\n  at ' + e.filename + ':' + e.lineno + '\n\n';
      });

      // Create game container
      const container = document.getElementById('game-container');

      try {
        // Initialize game
        PSXGame.init(container);
        this.game = PSXGame;

        // Initialize UI
        PSXUI.init(container, PSXGame);
        this.ui = PSXUI;

        // Initialize editor
        PSXEditor.init(container, PSXGame);
        this.editor = PSXEditor;

        // Initialize demo level
        PSXDemoLevel.load(PSXGame);
        this.demoLevel = PSXDemoLevel;
      } catch (err) {
        console.error('[PSX] Init failed:', err);
        var el = document.getElementById('psx-fatal-error');
        if (!el) {
          el = document.createElement('div');
          el.id = 'psx-fatal-error';
          el.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;background:#200;color:#f88;font-family:monospace;font-size:13px;padding:20px;z-index:99999;overflow:auto;white-space:pre-wrap;';
          document.body.appendChild(el);
        }
        el.textContent = 'INIT FAILED: ' + err.message + '\n\n' + (err.stack || '');
        return;
      }

      // Setup keyboard handlers
      this.setupKeyboard();

      // Setup resize handler
      window.addEventListener('resize', this.onResize.bind(this));

      // Start main loop
      this.isRunning = true;
      this.lastTime = performance.now();
      this.gameLoop();

      console.log('[PSX] Engine initialized successfully');
    },

    /**
     * Setup keyboard handlers
     */
    setupKeyboard: function() {
      const self = this;

      document.addEventListener('keydown', function(e) {
        // Pause — also works after death so the player is never stuck
        if (e.code === 'Escape') {
          if (self.ui.isPauseOpen) {
            self.ui.hidePauseMenu();
            self.game.resume();
          } else if (self.ui.panels && self.ui.panels.gameOver &&
                     self.ui.panels.gameOver.style.display !== 'none') {
            // On the game-over screen Escape returns to the main menu
            self.ui.hideGameOver();
            self.ui.quitToMenu();
          } else if (self.game.isPlaying) {
            self.ui.showPauseMenu();
          }
        }

        // Toggle editor
        if (e.code === 'F1') {
          e.preventDefault();
          if (self.editor.isVisible) {
            self.editor.hide();
            self.game.isPlaying = true;
          } else {
            self.editor.show();
            self.game.isPlaying = false;
          }
        }

        // Toggle FPS display
        if (e.code === 'F2') {
          e.preventDefault();
          self.ui.settings.gameplay.showFPS = !self.ui.settings.gameplay.showFPS;
          const fpsEl = document.getElementById('hud-fps');
          if (fpsEl) {
            fpsEl.style.display = self.ui.settings.gameplay.showFPS ? 'block' : 'none';
          }
        }

        // Quick save / load.
        // NOTE: F5 was previously bound here, which is why the browser's
        // reload stopped working while playing. F5/F12/Ctrl+R and friends
        // belong to the browser, so the game uses F6/F7 instead.
        if (e.code === 'F6') {
          e.preventDefault();
          self.quickSave();
        }

        // Quick load
        if (e.code === 'F7') {
          e.preventDefault();
          self.quickLoad();
        }
      });
    },

    /**
     * Handle window resize
     */
    onResize: function() {
      const width = window.innerWidth;
      const height = window.innerHeight;

      if (this.game && this.game.camera) {
        this.game.camera.aspect = width / height;
        this.game.camera.updateProjectionMatrix();
      }

      const viewport = this.editor && this.editor.isVisible ? document.getElementById('editor-viewport') : null;
      if (this.editor && this.editor.editorCamera) {
        const w = viewport ? Math.max(1, viewport.clientWidth) : width;
        const h = viewport ? Math.max(1, viewport.clientHeight) : height;
        this.editor.editorCamera.aspect = w / h;
        this.editor.editorCamera.updateProjectionMatrix();
      }

      PSXRenderer.resize(width, height);

      if (PSXRenderer.renderer) {
        const cv = PSXRenderer.renderer.domElement;
        cv.style.width = viewport ? '100%' : '100vw';
        cv.style.height = viewport ? '100%' : '100vh';
        cv.style.objectFit = viewport ? 'fill' : 'contain';
        cv.style.imageRendering = 'pixelated';
      }
    },

    /**
     * Main game loop
     */
    gameLoop: function() {
      if (!this.isRunning) return;

      const self = this;
      const currentTime = performance.now();
      let deltaTime = (currentTime - this.lastTime) / 1000;
      this.lastTime = currentTime;

      // Clamp delta time to prevent spiral of death
      deltaTime = Math.min(deltaTime, 0.1);

      // Update game
      if (this.game.isPlaying && !this.game.isPaused) {
        this.game.update(deltaTime);
      }

      // Update demo level
      if (this.demoLevel && this.demoLevel.isLoaded) {
        this.demoLevel.update(deltaTime);
      }

      // Update UI
      if (this.ui) {
        this.ui.update(deltaTime);
      }

      // Update editor
      if (this.editor) {
        this.editor.update(deltaTime);
      }

      // Render
      if (this.game && this.game.renderer) {
        this.game.renderer.render(this.editor && this.editor.isVisible ? this.editor.editorCamera : null);
      }

      requestAnimationFrame(function() { self.gameLoop(); });
    },

    /**
     * Quick save
     */
    quickSave: function() {
      const saveData = {
        version: '1.1',
        timestamp: Date.now(),
        player: {
          position: this.game.player.position.toArray(),
          rotation: this.game.player.rotation.y,
          health: this.game.health,
          magazineAmmo: this.game.magazineAmmo,
          reserveAmmo: this.game.reserveAmmo,
          score: this.game.score,
          killCount: this.game.killCount,
          inventory: this.game.inventory,
          stamina: this.game.stamina,
        },
        world: {
          wave: this.demoLevel.wave,
          waveActive: this.demoLevel.waveActive,
          isRaining: this.game.isRaining,
        },
        // Save which items were already collected so a load doesn't resurrect them
        collectedItems: this.demoLevel.items
          .filter(function(item) { return !item.parent; })
          .map(function(item) { return item.userData.itemId; }),
        enemies: this.demoLevel.enemies.map(function(e) {
          return {
            position: e.position.toArray(),
            health: e.userData.ai.health,
            state: e.userData.ai.state,
            detached: {
              leftArm: !!e.userData.ai.detached_leftArm,
              rightArm: !!e.userData.ai.detached_rightArm,
              leftLeg: !!e.userData.ai.detached_leftLeg,
              rightLeg: !!e.userData.ai.detached_rightLeg,
            },
            isCrawl: !!e.userData.ai.isCrawl,
          };
        }),
      };

      localStorage.setItem('psx_quicksave', JSON.stringify(saveData));
      this.ui.showMessage('Game Saved');
      console.log('[PSX] Game saved');
    },

    /**
     * Quick load
     */
    quickLoad: function() {
      const self = this;
      const saveData = localStorage.getItem('psx_quicksave');
      if (!saveData) {
        this.ui.showMessage('No save data found');
        return;
      }

      try {
        const data = JSON.parse(saveData);

        // Restore player
        this.game.player.position.fromArray(data.player.position);
        this.game.health = data.player.health;
        this.game.magazineAmmo = data.player.magazineAmmo !== undefined ? data.player.magazineAmmo : this.game.magazineAmmo;
        this.game.reserveAmmo = data.player.reserveAmmo !== undefined ? data.player.reserveAmmo : this.game.reserveAmmo;
        this.game.ammo = this.game.magazineAmmo;
        this.game.score = data.player.score || 0;
        this.game.killCount = data.player.killCount || 0;
        this.game.inventory = data.player.inventory || [];
        if (data.player.stamina !== undefined) this.game.stamina = data.player.stamina;

        // Restore world state
        if (data.world) {
          this.demoLevel.wave = data.world.wave;
          this.demoLevel.waveActive = data.world.waveActive;
          this.game.isRaining = data.world.isRaining;
        }

        // Restore enemies
        data.enemies.forEach(function(eData, i) {
          if (i >= this.demoLevel.enemies.length) return;
          const enemy = this.demoLevel.enemies[i];
          enemy.position.fromArray(eData.position);
          enemy.userData.ai.health = eData.health;
          enemy.userData.ai.state = eData.state;
          if (eData.detached) {
            enemy.userData.ai.detached_leftArm = eData.detached.leftArm;
            enemy.userData.ai.detached_rightArm = eData.detached.rightArm;
            enemy.userData.ai.detached_leftLeg = eData.detached.leftLeg;
            enemy.userData.ai.detached_rightLeg = eData.detached.rightLeg;
          }
          enemy.userData.ai.isCrawl = !!eData.isCrawl;
        }.bind(this));

        // Remove items that were already collected at save time
        if (data.collectedItems && data.collectedItems.length) {
          const collected = data.collectedItems;
          this.demoLevel.items.slice().forEach(function(item) {
            if (collected.indexOf(item.userData.itemId) !== -1) {
              const sm = self.game.sceneManager;
              if (item.parent) item.parent.remove(item);
              const idx = sm.interactiveObjects.indexOf(item);
              if (idx >= 0) sm.interactiveObjects.splice(idx, 1);
              const lvlIdx = self.demoLevel.items.indexOf(item);
              if (lvlIdx >= 0) self.demoLevel.items.splice(lvlIdx, 1);
            }
          });
        }

        this.game.isPlaying = true;
        this.game.isPaused = false;
        this.ui.showMessage('Game Loaded');
        console.log('[PSX] Game loaded');
      } catch (e) {
        console.error('[PSX] Failed to load save:', e);
        this.ui.showMessage('Failed to load save');
      }
    },
  };

  // Start engine when DOM is ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function() {
      PSXEngine.init();
    });
  } else {
    PSXEngine.init();
  }

  // Expose to global scope
  window.PSXEngine = PSXEngine;

})();
