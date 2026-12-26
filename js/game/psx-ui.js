/* ============================================================
   PSX RETRO 3D ENGINE - UI System
   Menus, HUD, settings panels
   ============================================================ */
(function(global) {
  'use strict';

  const PSXUI = {
    game: null,
    container: null,
    panels: {},
    isMenuOpen: false,
    isSettingsOpen: false,
    isPauseOpen: false,
    currentPanel: null,
    settings: {
      graphics: {
        resolution: '1024x720',
        dithering: true,
        affineMapping: true,
        vertexSnapping: true,
        polygonJitter: true,
        scanlines: true,
        crtEffect: true,
        chromaticAberration: true,
        analogNoise: true,
        interlaced: false,
        fogEnabled: true,
        fogColor: '#0a0a12',
        fogNear: 8,
        fogFar: 110,
        drawDistance: 60,
        frameRateLimit: 30,
      },
      audio: {
        masterVolume: 70,
        musicVolume: 40,
        sfxVolume: 60,
        ambientVolume: 30,
        reverb: 'room',
      },
      controls: {
        moveSpeed: 3.0,
        runSpeed: 6.0,
        cameraDistance: 4.0,
        cameraHeight: 2.0,
        invertY: false,
        tankControls: false,
        mouseSensitivity: 2.0,
      },
      gameplay: {
        difficulty: 'normal',
        survivalNeeds: true,
        infectionEnabled: true,
        autoSave: true,
        showFPS: false,
        showStats: false,
      },
    },

    /**
     * Initialize UI
     */
    init: function(container, game) {
      this.container = container;
      this.game = game;

      // Create main menu
      this.createMainMenu();

      // Create pause menu
      this.createPauseMenu();

      // Create settings panel
      this.createSettingsPanel();

      // Create HUD
      this.createHUD();

      // Create loading screen
      this.createLoadingScreen();

      // Hide loading, show main menu
      this.hideLoading();
      this.showMainMenu();

      console.log('[PSX] UI initialized');
    },

    /**
     * Create main menu
     */
    createMainMenu: function() {
      const menu = document.createElement('div');
      menu.id = 'psx-main-menu';
      menu.className = 'psx-menu';
      menu.innerHTML = `
        <div class="menu-background"></div>
        <div class="menu-content">
          <h1 class="menu-title">PSX RETRO ENGINE</h1>
          <h2 class="menu-subtitle">PlayStation 1 Style 3D Engine</h2>
          <div class="menu-buttons">
            <button class="menu-btn" id="btn-new-game">NEW GAME</button>
            <button class="menu-btn" id="btn-load-game">LOAD GAME</button>
            <button class="menu-btn" id="btn-editor">LEVEL EDITOR</button>
            <button class="menu-btn" id="btn-settings">SETTINGS</button>
            <button class="menu-btn" id="btn-exit">EXIT</button>
          </div>
          <div class="menu-footer">
            <p>Press ENTER to start</p>
          </div>
        </div>
      `;
      document.body.appendChild(menu);

      // Setup button handlers
      const self = this;
      document.getElementById('btn-new-game').addEventListener('click', function() {
        self.hideMainMenu();
        self.startNewGame();
      });

      document.getElementById('btn-load-game').addEventListener('click', function() {
        self.hideMainMenu();
        self.loadGame();
      });

      document.getElementById('btn-editor').addEventListener('click', function() {
        self.hideMainMenu();
        self.openEditor();
      });

      document.getElementById('btn-settings').addEventListener('click', function() {
        self.hideMainMenu();
        self.openSettings();
      });

      document.getElementById('btn-exit').addEventListener('click', function() {
        if (confirm('Are you sure you want to exit?')) {
          window.close();
        }
      });

      // Keyboard handler
      document.addEventListener('keydown', function(e) {
        if (self.isMenuOpen && e.code === 'Enter') {
          self.hideMainMenu();
          self.startNewGame();
        }
      });

      this.panels.mainMenu = menu;
      this.isMenuOpen = true;
    },

    /**
     * Create pause menu
     */
    createPauseMenu: function() {
      const menu = document.createElement('div');
      menu.id = 'psx-pause-menu';
      menu.className = 'psx-menu';
      menu.style.display = 'none';
      menu.innerHTML = `
        <div class="menu-background"></div>
        <div class="menu-content">
          <h1 class="menu-title">PAUSED</h1>
          <div class="menu-buttons">
            <button class="menu-btn" id="btn-resume">RESUME</button>
            <button class="menu-btn" id="btn-pause-settings">SETTINGS</button>
            <button class="menu-btn" id="btn-quit">QUIT TO MENU</button>
          </div>
        </div>
      `;
      document.body.appendChild(menu);

      const self = this;
      document.getElementById('btn-resume').addEventListener('click', function() {
        self.hidePauseMenu();
        self.game.resume();
      });

      document.getElementById('btn-pause-settings').addEventListener('click', function() {
        self.hidePauseMenu();
        self.openSettings();
      });

      document.getElementById('btn-quit').addEventListener('click', function() {
        self.hidePauseMenu();
        self.quitToMenu();
      });

      this.panels.pauseMenu = menu;
    },

    /**
     * Create settings panel
     */
    createSettingsPanel: function() {
      const panel = document.createElement('div');
      panel.id = 'psx-settings';
      panel.className = 'psx-panel';
      panel.style.display = 'none';
      panel.innerHTML = `
        <div class="panel-header">
          <h2>SETTINGS</h2>
          <button class="panel-close" id="btn-close-settings">×</button>
        </div>
        <div class="panel-tabs">
          <button class="tab-btn active" data-tab="graphics">Graphics</button>
          <button class="tab-btn" data-tab="audio">Audio</button>
          <button class="tab-btn" data-tab="controls">Controls</button>
          <button class="tab-btn" data-tab="gameplay">Gameplay</button>
        </div>
        <div class="panel-content">
          <div class="tab-content active" id="tab-graphics">
            <div class="setting-group">
              <h3>Resolution</h3>
              <label>Internal Resolution:
                <select id="set-resolution">
                  <option value="1024x720" selected>1024×720 (Default)</option>
                  <option value="640x480">640×480</option>
                  <option value="320x240">320×240 (Authentic PS1)</option>
                  <option value="256x224">256×224</option>
                </select>
              </label>
            </div>
            <div class="setting-group">
              <h3>PSX Effects</h3>
              <label><input type="checkbox" id="set-dithering" checked> Dithering</label>
              <label><input type="checkbox" id="set-affine" checked> Affine Texture Mapping</label>
              <label><input type="checkbox" id="set-snapping" checked> Vertex Snapping</label>
              <label><input type="checkbox" id="set-jitter" checked> Polygon Jitter</label>
              <label><input type="checkbox" id="set-scanlines" checked> Scanlines</label>
              <label><input type="checkbox" id="set-crt" checked> CRT Effect</label>
              <label><input type="checkbox" id="set-chromatic" checked> Chromatic Aberration</label>
              <label><input type="checkbox" id="set-noise" checked> Analog Noise</label>
              <label><input type="checkbox" id="set-interlaced"> Interlaced Display</label>
            </div>
            <div class="setting-group">
              <h3>Fog</h3>
              <label><input type="checkbox" id="set-fog" checked> Enable Fog</label>
              <label>Fog Color: <input type="color" id="set-fog-color" value="#0a0a12"></label>
              <label>Fog Near: <input type="range" id="set-fog-near" min="0" max="50" value="8"></label>
              <label>Fog Far: <input type="range" id="set-fog-far" min="10" max="150" value="110"></label>
            </div>
            <div class="setting-group">
              <h3>Performance</h3>
              <label>Draw Distance: <input type="range" id="set-draw-distance" min="20" max="100" value="60"></label>
              <label>Frame Rate Limit:
                <select id="set-fps">
                  <option value="30">30 FPS</option>
                  <option value="60">60 FPS</option>
                  <option value="0">Unlimited</option>
                </select>
              </label>
            </div>
          </div>
          <div class="tab-content" id="tab-audio">
            <div class="setting-group">
              <h3>Volume</h3>
              <label>Master: <input type="range" id="set-master-vol" min="0" max="100" value="70"></label>
              <label>Music: <input type="range" id="set-music-vol" min="0" max="100" value="40"></label>
              <label>SFX: <input type="range" id="set-sfx-vol" min="0" max="100" value="60"></label>
              <label>Ambient: <input type="range" id="set-ambient-vol" min="0" max="100" value="30"></label>
            </div>
            <div class="setting-group">
              <h3>Reverb</h3>
              <label>Preset:
                <select id="set-reverb">
                  <option value="room">Room</option>
                  <option value="hall">Hall</option>
                  <option value="cave">Cave</option>
                  <option value="none">None</option>
                </select>
              </label>
            </div>
          </div>
          <div class="tab-content" id="tab-controls">
            <div class="setting-group">
              <h3>Movement</h3>
              <label>Move Speed: <input type="range" id="set-move-speed" min="1" max="10" value="3"></label>
              <label>Run Speed: <input type="range" id="set-run-speed" min="2" max="15" value="6"></label>
              <label><input type="checkbox" id="set-tank-controls"> Tank Controls</label>
            </div>
            <div class="setting-group">
              <h3>Camera</h3>
              <label>Distance: <input type="range" id="set-cam-dist" min="2" max="10" value="4"></label>
              <label>Height: <input type="range" id="set-cam-height" min="1" max="5" value="2"></label>
              <label><input type="checkbox" id="set-invert-y"> Invert Y Axis</label>
              <label>Mouse Sensitivity: <input type="range" id="set-mouse-sens" min="1" max="10" value="2"></label>
            </div>
          </div>
          <div class="tab-content" id="tab-gameplay">
            <div class="setting-group">
              <h3>General</h3>
              <label>Difficulty:
                <select id="set-difficulty">
                  <option value="easy">Easy</option>
                  <option value="normal">Normal</option>
                  <option value="hard">Hard</option>
                </select>
              </label>
              <label><input type="checkbox" id="set-autosave" checked> Auto Save</label>
              <label><input type="checkbox" id="set-show-fps"> Show FPS</label>
              <label><input type="checkbox" id="set-show-stats"> Show Statistics</label>
              <label><input type="checkbox" id="set-survival-needs" checked> Hunger and thirst</label>
              <label><input type="checkbox" id="set-infection-enabled" checked> Infection and antibiotics</label>
            </div>
          </div>
        </div>
        <div class="panel-footer">
          <button class="menu-btn" id="btn-apply-settings">APPLY</button>
          <button class="menu-btn" id="btn-reset-settings">RESET DEFAULTS</button>
        </div>
      `;
      document.body.appendChild(panel);

      // Setup tab switching
      const self = this;
      panel.querySelectorAll('.tab-btn').forEach(function(btn) {
        btn.addEventListener('click', function() {
          panel.querySelectorAll('.tab-btn').forEach(function(b) { b.classList.remove('active'); });
          panel.querySelectorAll('.tab-content').forEach(function(c) { c.classList.remove('active'); });
          this.classList.add('active');
          document.getElementById('tab-' + this.dataset.tab).classList.add('active');
        });
      });

      // Setup close button
      document.getElementById('btn-close-settings').addEventListener('click', function() {
        self.closeSettings();
      });

      // Setup apply button
      document.getElementById('btn-apply-settings').addEventListener('click', function() {
        self.applySettings();
        self.closeSettings();
      });

      // Setup reset button
      document.getElementById('btn-reset-settings').addEventListener('click', function() {
        self.resetSettings();
      });

      this.panels.settings = panel;
    },

    /**
     * Create HUD
     */
    createHUD: function() {
      const hud = document.createElement('div');
      hud.id = 'psx-hud';
      hud.style.display = 'none';
      hud.innerHTML = `
        <div id="hud-top-left">
          <div id="hud-health">
            <div class="hud-label">HEALTH</div>
            <div class="hud-bar"><div id="hud-health-fill"></div></div>
          </div>
          <div id="hud-stamina">
            <div class="hud-label">STAMINA</div>
            <div class="hud-bar"><div id="hud-stamina-fill"></div></div>
          </div>
          <div id="hud-armor">
            <div class="hud-label">ARMOR</div>
            <div class="hud-bar"><div id="hud-armor-fill"></div></div>
          </div>
          <div id="hud-survival">FOOD 100  WATER 100  INFECTION 0</div>
        </div>
        <div id="hud-top-right">
          <div id="hud-ammo">
            <span class="hud-label">AMMO</span>
            <span id="hud-ammo-count">12</span>
            <span id="hud-ammo-reserve">/ 60</span>
          </div>
          <div id="hud-score">
            <span class="hud-label">SCORE</span>
            <span id="hud-score-count">0</span>
          </div>
          <div id="hud-kills">
            <span class="hud-label">KILLS</span>
            <span id="hud-kills-count">0</span>
          </div>
        </div>
        <div id="hud-bottom-left">
          <div id="hud-message"></div>
        </div>
        <div id="hud-bottom-right">
          <div id="hud-controls-hint">
            WASD - Move | SHIFT - Run | C - Crouch | SPACE - Jump / Vault | CTRL - Dodge | E - Interact | Q - Take / Shove / Stomp | I - Inventory | R - Reload | 1/2 - Weapon | G - Knife | F - Flashlight
          </div>
        </div>
        <div id="hud-crosshair">+</div>
        <div id="hud-grab-escape" aria-live="assertive">
          <div class="grab-escape-ring"><div class="grab-keycap">F</div></div>
          <div class="grab-escape-copy"><strong>VYPROSTI SE</strong><span>RYCHLE MAČKEJ F</span><small><b id="grab-escape-count">0</b> / 7</small></div>
        </div>
        <div id="hud-damage-overlay"></div>
        <div id="hud-fps"></div>
        <div id="hud-minimap">
          <canvas id="minimap-canvas" width="160" height="160"></canvas>
          <div id="minimap-label">MAP</div>
        </div>
        <div id="hud-objective"></div>
        <div id="hud-reload-indicator">RELOADING...</div>
      `;
      document.body.appendChild(hud);
      this.panels.hud = hud;

      // Minimap canvas context
      const mmCanvas = document.getElementById('minimap-canvas');
      if (mmCanvas) {
        this.minimapCtx = mmCanvas.getContext('2d');
      }
    },

    /**
     * Create loading screen
     */
    createLoadingScreen: function() {
      const loading = document.createElement('div');
      loading.id = 'psx-loading';
      loading.className = 'psx-menu';
      loading.innerHTML = `
        <div class="menu-background"></div>
        <div class="menu-content">
          <h1 class="menu-title">LOADING...</h1>
          <div class="loading-bar">
            <div id="loading-fill"></div>
          </div>
          <div id="loading-text">Initializing PSX Engine...</div>
        </div>
      `;
      document.body.appendChild(loading);
      this.panels.loading = loading;
    },

    /**
     * Show loading screen
     */
    showLoading: function() {
      this.panels.loading.style.display = 'flex';
    },

    /**
     * Hide loading screen
     */
    hideLoading: function() {
      this.panels.loading.style.display = 'none';
    },

    /**
     * Update loading progress
     */
    updateLoading: function(progress, text) {
      const fill = document.getElementById('loading-fill');
      const textEl = document.getElementById('loading-text');
      if (fill) fill.style.width = (progress * 100) + '%';
      if (textEl) textEl.textContent = text || 'Loading...';
    },

    /**
     * Hide main menu
     */
    hideMainMenu: function() {
      if (this.panels.mainMenu) {
        this.panels.mainMenu.style.display = 'none';
      }
      this.isMenuOpen = false;
    },

    /**
     * Show main menu
     */
    showMainMenu: function() {
      if (this.panels.mainMenu) {
        this.panels.mainMenu.style.display = 'flex';
      }
      this.isMenuOpen = true;
      this.hideHUD();
    },

    /**
     * Show pause menu
     */
    showPauseMenu: function() {
      if (this.panels.pauseMenu) {
        this.panels.pauseMenu.style.display = 'flex';
      }
      this.isPauseOpen = true;
      this.game.pause();
    },

    /**
     * Hide pause menu
     */
    hidePauseMenu: function() {
      if (this.panels.pauseMenu) {
        this.panels.pauseMenu.style.display = 'none';
      }
      this.isPauseOpen = false;
    },

    /**
     * Open settings
     */
    openSettings: function() {
      if (this.panels.settings) {
        this.panels.settings.style.display = 'block';
      }
      this.isSettingsOpen = true;
      this.loadSettings();
    },

    /**
     * Close settings
     */
    closeSettings: function() {
      if (this.panels.settings) {
        this.panels.settings.style.display = 'none';
      }
      this.isSettingsOpen = false;
      // Return to main menu after closing settings
      this.showMainMenu();
    },

    /**
     * Show HUD
     */
    showHUD: function() {
      if (this.panels.hud) {
        this.panels.hud.style.display = 'block';
      }
    },

    /**
     * Hide HUD
     */
    hideHUD: function() {
      if (this.panels.hud) {
        this.panels.hud.style.display = 'none';
      }
    },

    /**
     * Start new game
     */
    startNewGame: function() {
      this.hideGameOver();
      this.hidePauseMenu();
      this.showLoading();
      this.updateLoading(0.1, 'Creating world...');

      const self = this;
      setTimeout(function() {
        self.updateLoading(0.3, 'Generating textures...');
        setTimeout(function() {
          self.updateLoading(0.5, 'Building level...');
          setTimeout(function() {
            self.updateLoading(0.7, 'Spawning enemies...');
            setTimeout(function() {
              self.updateLoading(0.9, 'Finalizing...');
              setTimeout(function() {
                self.updateLoading(1.0, 'Ready!');
                setTimeout(function() {
                  self.hideLoading();
                  self.showHUD();
                  // Reset run state so a fresh game never starts on GAME OVER
                  const g = self.game;
                  g.health = 100;
                  g.hunger = 100; g.hydration = 100; g.infected = false; g.infectionLevel = 0; g.infectionDamageTimer = 0;
                  g.capturedByZombie = null; g.struggleCount = 0; g.grabBiteTimer = 0; g.survivalTick = 0;
                  g.ammo = 30;
                  g.score = 0;
                  g.killCount = 0;
                  g.headshotCount = 0;
                  g.combo = 0;
                  g.comboTimer = 0;
                  g.accuracy.shotsFired = 0;
                  g.accuracy.shotsHit = 0;
                  g.inventory = [];
                  g.damageFlash = 0;
                  g.invulnerable = 0;
                  g.cameraShake = 0;
                  g.stamina = g.maxStamina;
                  g.isExhausted = false;
                  g.isCrouching = false;
                  g.isJumping = false;
                  g.jumpHeight = 0;
                  g.jumpVelocity = 0;
                  g.isDodging = false;
                  g.dodgeTimer = 0;
                  g.dodgeCooldown = 0;
                  g.isReloading = false;
                  g.reloadTimer = 0;
                  g.isMeleeing = false;
                  g.meleeTimer = 0;
                  g.meleeCooldown = 0;
                  g.isAttacking = false;
                  g.isAiming = false;
                  g.attackCooldown = 0;
                  g.lastDamageTime = -999;
                  g.magazineAmmo = g.magazineSize;
                  g.reserveAmmo = g.maxReserveAmmo;
                  g.ammo = g.magazineAmmo;
                  g.gameTime = 0;
                  g.isPlaying = true;
                  g.isPaused = false;

                  // Rebuild the level so dead zombies, spent items and wave
                  // progress from the previous run do not carry over.
                  if (window.PSXDemoLevel && window.PSXDemoLevel.load) {
                    window.PSXDemoLevel.load(g);
                  }

                  // The level was rebuilt, so every cached list of level
                  // geometry (camera blockers, weapon visibility) is stale.
                  g._cameraBlockers = null;
                  g._cameraRaycaster = null;
                  g._visCache = null;
                }, 500);
              }, 200);
            }, 300);
          }, 400);
        }, 300);
      }, 200);
    },

    /**
     * Create the GAME OVER screen (shown when the player dies).
     * Without this the game soft-locks: isPlaying goes false and there is no
     * way back to a playable state except reloading the page.
     */
    createGameOverScreen: function() {
      const screen = document.createElement('div');
      screen.id = 'psx-gameover';
      screen.className = 'psx-menu';
      screen.style.display = 'none';
      screen.innerHTML = `
        <div class="menu-background"></div>
        <div class="menu-content">
          <h1 class="menu-title" style="color:#aa2222;">YOU DIED</h1>
          <h2 class="menu-subtitle" id="gameover-stats"></h2>
          <div class="menu-buttons">
            <button class="menu-btn" id="btn-retry">RETRY</button>
            <button class="menu-btn" id="btn-gameover-quit">MAIN MENU</button>
          </div>
        </div>
      `;
      document.body.appendChild(screen);

      const self = this;
      document.getElementById('btn-retry').addEventListener('click', function() {
        self.hideGameOver();
        self.startNewGame();
      });
      document.getElementById('btn-gameover-quit').addEventListener('click', function() {
        self.hideGameOver();
        self.quitToMenu();
      });

      this.panels.gameOver = screen;
      return screen;
    },

    /**
     * Show the game over screen with a run summary
     */
    showGameOver: function() {
      if (!this.panels.gameOver) this.createGameOverScreen();
      const statsEl = document.getElementById('gameover-stats');
      if (statsEl && this.game) {
        statsEl.textContent = 'SCORE ' + (this.game.score || 0) +
          '  |  KILLS ' + (this.game.killCount || 0) +
          '  |  WAVE ' + ((window.PSXDemoLevel && PSXDemoLevel.wave) || 0);
      }
      // Release the pointer so the buttons are clickable
      if (document.pointerLockElement) document.exitPointerLock();
      this.panels.gameOver.style.display = 'flex';
    },

    hideGameOver: function() {
      if (this.panels.gameOver) this.panels.gameOver.style.display = 'none';
    },

    /**
     * Load game
     */
    loadGame: function() {
      // TODO: Implement save/load system
      this.showMessage('Load game not implemented yet');
    },

    /**
     * Open editor
     */
    openEditor: function() {
      this.showLoading();
      this.updateLoading(0.5, 'Loading editor...');

      const self = this;
      setTimeout(function() {
        self.updateLoading(1.0, 'Ready!');
        setTimeout(function() {
          self.hideLoading();
          self.hideMainMenu();
          self.hideHUD();
          PSXEditor.show();
        }, 500);
      }, 500);
    },

    /**
     * Quit to menu
     */
    quitToMenu: function() {
      this.game.isPlaying = false;
      this.hidePauseMenu();
      this.hideHUD();
      this.showMainMenu();
    },

    /**
     * Apply settings
     */
    applySettings: function() {
      const g = this.settings.graphics;
      const a = this.settings.audio;
      const c = this.settings.controls;
      const gp = this.settings.gameplay;

      // Graphics
      g.resolution = document.getElementById('set-resolution').value;
      g.dithering = document.getElementById('set-dithering').checked;
      g.affineMapping = document.getElementById('set-affine').checked;
      g.vertexSnapping = document.getElementById('set-snapping').checked;
      g.polygonJitter = document.getElementById('set-jitter').checked;
      g.scanlines = document.getElementById('set-scanlines').checked;
      g.crtEffect = document.getElementById('set-crt').checked;
      g.chromaticAberration = document.getElementById('set-chromatic').checked;
      g.analogNoise = document.getElementById('set-noise').checked;
      g.interlaced = document.getElementById('set-interlaced').checked;
      g.fogEnabled = document.getElementById('set-fog').checked;
      g.fogColor = document.getElementById('set-fog-color').value;
      g.fogNear = parseFloat(document.getElementById('set-fog-near').value);
      g.fogFar = parseFloat(document.getElementById('set-fog-far').value);
      g.drawDistance = parseFloat(document.getElementById('set-draw-distance').value);
      g.frameRateLimit = parseInt(document.getElementById('set-fps').value);

      // Audio
      a.masterVolume = parseInt(document.getElementById('set-master-vol').value);
      a.musicVolume = parseInt(document.getElementById('set-music-vol').value);
      a.sfxVolume = parseInt(document.getElementById('set-sfx-vol').value);
      a.ambientVolume = parseInt(document.getElementById('set-ambient-vol').value);
      a.reverb = document.getElementById('set-reverb').value;

      // Controls
      c.moveSpeed = parseFloat(document.getElementById('set-move-speed').value);
      c.runSpeed = parseFloat(document.getElementById('set-run-speed').value);
      c.tankControls = document.getElementById('set-tank-controls').checked;
      c.cameraDistance = parseFloat(document.getElementById('set-cam-dist').value);
      c.cameraHeight = parseFloat(document.getElementById('set-cam-height').value);
      c.invertY = document.getElementById('set-invert-y').checked;
      c.mouseSensitivity = parseFloat(document.getElementById('set-mouse-sens').value);

      // Gameplay
      gp.difficulty = document.getElementById('set-difficulty').value;
      gp.survivalNeeds = document.getElementById('set-survival-needs').checked;
      gp.infectionEnabled = document.getElementById('set-infection-enabled').checked;
      gp.autoSave = document.getElementById('set-autosave').checked;
      gp.showFPS = document.getElementById('set-show-fps').checked;
      gp.showStats = document.getElementById('set-show-stats').checked;

      // Apply to engine
      this.applyToEngine();

      console.log('[PSX] Settings applied');
    },

    /**
     * Apply settings to engine
     */
    applyToEngine: function() {
      const g = this.settings.graphics;
      const a = this.settings.audio;
      const c = this.settings.controls;
      const gp = this.settings.gameplay;

      // Graphics
      const [w, h] = g.resolution.split('x').map(Number);
      PSXRenderer.updateConfig({
        internalWidth: w,
        internalHeight: h,
        dithering: g.dithering,
        affineMapping: g.affineMapping,
        vertexSnapping: g.vertexSnapping,
        polygonJitter: g.polygonJitter,
        scanlines: g.scanlines,
        crtEffect: g.crtEffect,
        chromaticAberration: g.chromaticAberration,
        analogNoise: g.analogNoise,
        interlaced: g.interlaced,
        fogEnabled: g.fogEnabled,
        fogColor: parseInt(g.fogColor.replace('#', ''), 16),
        fogNear: g.fogNear,
        fogFar: g.fogFar,
        drawDistance: g.drawDistance,
        frameRateLimit: g.frameRateLimit,
      });

      // Audio
      if (PSXAudio.masterGain) {
        PSXAudio.masterGain.gain.value = a.masterVolume / 100;
      }
      if (PSXAudio.musicGain) {
        PSXAudio.musicGain.gain.value = a.musicVolume / 100;
      }
      if (PSXAudio.sfxGain) {
        PSXAudio.sfxGain.gain.value = a.sfxVolume / 100;
      }
      if (PSXAudio.ambientGain) {
        PSXAudio.ambientGain.gain.value = a.ambientVolume / 100;
      }
      PSXAudio.setReverb(a.reverb);

      // Controls
      if (this.game) {
        this.game.moveSpeed = c.moveSpeed;
        this.game.runSpeed = c.runSpeed;
        this.game.cameraDistance = c.cameraDistance;
        this.game.cameraHeight = c.cameraHeight;
        // These two used to be read into settings and then dropped on the floor.
        this.game.mouseSensitivity = c.mouseSensitivity;
        this.game.invertY = c.invertY;
        this.game.difficulty = gp.difficulty;
        this.game.survivalEnabled = gp.survivalNeeds;
        this.game.infectionEnabled = gp.infectionEnabled;
        this.game.setGameMode(c.tankControls ? 'tank' : 'free');
      }

      // Show/hide FPS
      const fpsEl = document.getElementById('hud-fps');
      if (fpsEl) {
        fpsEl.style.display = this.settings.gameplay.showFPS ? 'block' : 'none';
      }
    },

    /**
     * Load settings from UI
     */
    loadSettings: function() {
      const g = this.settings.graphics;
      const a = this.settings.audio;
      const c = this.settings.controls;
      const gp = this.settings.gameplay;

      document.getElementById('set-resolution').value = g.resolution;
      document.getElementById('set-dithering').checked = g.dithering;
      document.getElementById('set-affine').checked = g.affineMapping;
      document.getElementById('set-snapping').checked = g.vertexSnapping;
      document.getElementById('set-jitter').checked = g.polygonJitter;
      document.getElementById('set-scanlines').checked = g.scanlines;
      document.getElementById('set-crt').checked = g.crtEffect;
      document.getElementById('set-chromatic').checked = g.chromaticAberration;
      document.getElementById('set-noise').checked = g.analogNoise;
      document.getElementById('set-interlaced').checked = g.interlaced;
      document.getElementById('set-fog').checked = g.fogEnabled;
      document.getElementById('set-fog-color').value = g.fogColor;
      document.getElementById('set-fog-near').value = g.fogNear;
      document.getElementById('set-fog-far').value = g.fogFar;
      document.getElementById('set-draw-distance').value = g.drawDistance;
      document.getElementById('set-fps').value = g.frameRateLimit;

      document.getElementById('set-master-vol').value = a.masterVolume;
      document.getElementById('set-music-vol').value = a.musicVolume;
      document.getElementById('set-sfx-vol').value = a.sfxVolume;
      document.getElementById('set-ambient-vol').value = a.ambientVolume;
      document.getElementById('set-reverb').value = a.reverb;

      document.getElementById('set-move-speed').value = c.moveSpeed;
      document.getElementById('set-run-speed').value = c.runSpeed;
      document.getElementById('set-tank-controls').checked = c.tankControls;
      document.getElementById('set-cam-dist').value = c.cameraDistance;
      document.getElementById('set-cam-height').value = c.cameraHeight;
      document.getElementById('set-invert-y').checked = c.invertY;
      document.getElementById('set-mouse-sens').value = c.mouseSensitivity;

      document.getElementById('set-difficulty').value = gp.difficulty;
      document.getElementById('set-survival-needs').checked = gp.survivalNeeds !== false;
      document.getElementById('set-infection-enabled').checked = gp.infectionEnabled !== false;
      document.getElementById('set-autosave').checked = gp.autoSave;
      document.getElementById('set-show-fps').checked = gp.showFPS;
      document.getElementById('set-show-stats').checked = gp.showStats;
    },

    /**
     * Reset settings to defaults
     */
    resetSettings: function() {
      this.settings = {
        graphics: {
          resolution: '1024x720',
          dithering: true,
          affineMapping: true,
          vertexSnapping: true,
          polygonJitter: true,
          scanlines: true,
          crtEffect: true,
          chromaticAberration: true,
          analogNoise: true,
          interlaced: false,
          fogEnabled: true,
          fogColor: '#0a0a12',
          fogNear: 8,
          fogFar: 110,
          drawDistance: 60,
          frameRateLimit: 30,
        },
        audio: {
          masterVolume: 70,
          musicVolume: 40,
          sfxVolume: 60,
          ambientVolume: 30,
          reverb: 'room',
        },
        controls: {
          moveSpeed: 3.0,
          runSpeed: 6.0,
          cameraDistance: 4.0,
          cameraHeight: 2.0,
          invertY: false,
          tankControls: false,
          mouseSensitivity: 2.0,
        },
        gameplay: {
          difficulty: 'normal',
          survivalNeeds: true,
          infectionEnabled: true,
          autoSave: true,
          showFPS: false,
          showStats: false,
        },
      };
      this.loadSettings();
    },

    /**
     * Update HUD
     */
    updateHUD: function() {
      if (!this.game) return;

      // Cache DOM references once — querying ~8 elements by id every frame is
      // pure overhead on a hot path.
      if (!this._hud) {
        this._hud = {
          healthFill: document.getElementById('hud-health-fill'),
          staminaFill: document.getElementById('hud-stamina-fill'),
          armorFill: document.getElementById('hud-armor-fill'),
          survival: document.getElementById('hud-survival'),
          ammoCount: document.getElementById('hud-ammo-count'),
          ammoReserve: document.getElementById('hud-ammo-reserve'),
          scoreCount: document.getElementById('hud-score-count'),
          killsCount: document.getElementById('hud-kills-count'),
          reloadEl: document.getElementById('hud-reload-indicator'),
          fpsEl: document.getElementById('hud-fps'),
          objEl: document.getElementById('hud-objective'),
          grab: document.getElementById('hud-grab-escape'),
          grabCount: document.getElementById('grab-escape-count'),
        };
      }
      const hud = this._hud;

      // Escape prompt only appears during a grapple; the segmented ring fills
      // smoothly with each deliberate F press and pulses to make the action clear.
      const grabbed=!!this.game.capturedByZombie;
      if(hud.grab){
        hud.grab.classList.toggle('active',grabbed);
        if(grabbed){
          const count=Math.max(0,Math.min(7,this.game.struggleCount||0));
          hud.grab.style.setProperty('--grab-progress',(count/7*100)+'%');
          if(hud.grabCount)hud.grabCount.textContent=String(count);
        }
      }

      // Health
      if (hud.healthFill) {
        const health = Math.max(0, this.game.health);
        hud.healthFill.style.width = health + '%';
        hud.healthFill.style.background = health > 50 ? '#44aa44' : health > 25 ? '#aaaa44' : '#aa4444';
        hud.healthFill.className = health <= 25 ? 'critical' : (health <= 50 ? 'low' : '');
      }

      // Stamina
      if (hud.staminaFill) {
        const stamina = Math.max(0, this.game.stamina);
        hud.staminaFill.style.width = stamina + '%';
        hud.staminaFill.style.background = this.game.isExhausted ? '#aa4444' : '#4488cc';
      }

      if(hud.armorFill){
        hud.armorFill.style.width=Math.max(0,Math.min(100,this.game.armor||0))+'%';
      }
      if(hud.survival){
        const needs=this.game.survivalEnabled===false?'NEEDS OFF':'FOOD '+Math.round(this.game.hunger||0)+'  WATER '+Math.round(this.game.hydration||0);
        const infection=this.game.infectionEnabled===false?'INFECTION OFF':(this.game.infected?'INFECTION '+Math.round(this.game.infectionLevel||0):'HEALTHY');
        hud.survival.textContent=needs+'  '+infection;
        hud.survival.style.color=this.game.infected?'#d57a55':'#aaa58e';
      }

      // Ammo (magazine / reserve)
      const usingShotgun=this.game.activeWeapon==='shotgun';
      if (hud.ammoCount) hud.ammoCount.textContent = usingShotgun ? this.game.shotgunMagazine : this.game.magazineAmmo;
      if (hud.ammoReserve) hud.ammoReserve.textContent = (usingShotgun?'12GA / ':'9MM / ') + (usingShotgun?this.game.shotgunReserve:this.game.reserveAmmo);

      // Score
      if (hud.scoreCount) hud.scoreCount.textContent = this.game.score;

      // Kills
      if (hud.killsCount) hud.killsCount.textContent = this.game.killCount;

      // Reload indicator
      if (hud.reloadEl) {
        hud.reloadEl.style.display = this.game.isReloading ? 'block' : 'none';
      }

      // FPS
      if (hud.fpsEl && this.settings.gameplay.showFPS) {
        const stats = PSXRenderer.getStats();
        hud.fpsEl.textContent = 'FPS: ' + stats.fps;
      }

      // Minimap
      if (this.game.minimapEnabled) {
        this.drawMinimap();
      }

      // Objective / enemy counter
      if (hud.objEl) {
        const enemies = this.game.sceneManager.getEnemies();
        let alive = 0;
        for (let i = 0; i < enemies.length; i++) {
          if (PSXCharacter.isAlive(enemies[i])) alive++;
        }
        hud.objEl.textContent = 'ENEMIES: ' + alive + ' / ' + enemies.length;
      }
    },

    /**
     * Draw the top-down minimap: buildings, items, enemies and the player
     */
    drawMinimap: function() {
      const ctx = this.minimapCtx;
      if (!ctx) return;

      const W = 160, H = 160;
      const range = 105;          // show both connected town districts at once
      const scale = W / range;    // pixels per world unit

      const player = this.game.player;
      const px = player.position.x;
      const pz = player.position.z;

      // Clear
      ctx.fillStyle = 'rgba(6, 8, 14, 0.85)';
      ctx.fillRect(0, 0, W, H);

      // Grid
      ctx.strokeStyle = 'rgba(60, 80, 120, 0.35)';
      ctx.lineWidth = 1;
      for (let g = -range; g <= range; g += 10) {
        const gx = (g - (px % 10)) * scale + W / 2;
        const gz = (g - (pz % 10)) * scale + H / 2;
        if (gx >= 0 && gx <= W) {
          ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, H); ctx.stroke();
        }
        if (gz >= 0 && gz <= H) {
          ctx.beginPath(); ctx.moveTo(0, gz); ctx.lineTo(W, gz); ctx.stroke();
        }
      }

      const toMap = function(worldX, worldZ) {
        return {
          x: (worldX - px) * scale + W / 2,
          y: (worldZ - pz) * scale + H / 2,
        };
      };

      // Buildings / colliders as blocks.
      // The colliders already carry a precomputed Box3 (built once in
      // setupColliders) — recomputing it with setFromObject() every frame was
      // the single most expensive line in the whole UI update.
      ctx.fillStyle = 'rgba(90, 100, 120, 0.75)';
      const colliders = this.game.sceneManager.colliders || [];
      for (let ci = 0; ci < colliders.length; ci++) {
        const col = colliders[ci];
        if (!col || !col.box) continue;
        const a = toMap(col.box.min.x, col.box.min.z);
        const b = toMap(col.box.max.x, col.box.max.z);
        ctx.fillRect(a.x, a.y, b.x - a.x, b.y - a.y);
      }

      // Items
      this.game.sceneManager.interactiveObjects.forEach(function(obj) {
        const p = toMap(obj.position.x, obj.position.z);
        if (obj.userData.type === 'item') {
          ctx.fillStyle = obj.userData.itemType === 'health' ? '#ff4444'
                        : obj.userData.itemType === 'ammo' ? '#88ff88'
                        : '#ffdd44';
        } else {
          ctx.fillStyle = '#44aaff';
        }
        ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
      });

      // Enemies
      this.game.sceneManager.getEnemies().forEach(function(enemy) {
        if (!PSXCharacter.isAlive(enemy)) return;
        const p = toMap(enemy.position.x, enemy.position.z);
        ctx.fillStyle = '#ff2222';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
        ctx.fill();
      });

      // Player (triangle pointing where the player faces)
      const pp = toMap(px, pz);
      const facing = player.rotation.y;
      ctx.fillStyle = '#44ff44';
      ctx.beginPath();
      ctx.moveTo(pp.x + Math.sin(facing) * 6, pp.y + Math.cos(facing) * 6);
      ctx.lineTo(pp.x + Math.sin(facing + 2.5) * 5, pp.y + Math.cos(facing + 2.5) * 5);
      ctx.lineTo(pp.x + Math.sin(facing - 2.5) * 5, pp.y + Math.cos(facing - 2.5) * 5);
      ctx.closePath();
      ctx.fill();

      // Border
      ctx.strokeStyle = '#4466aa';
      ctx.lineWidth = 2;
      ctx.strokeRect(1, 1, W - 2, H - 2);
    },

    /**
     * Show message
     */
    showMessage: function(text, duration) {
      const msgEl = document.getElementById('hud-message');
      if (!msgEl) return;

      if(this.messageTimer)clearTimeout(this.messageTimer);
      msgEl.textContent = text;
      msgEl.style.display = 'block';

      this.messageTimer=setTimeout(function() {
        msgEl.style.display = 'none';
        this.messageTimer=null;
      }.bind(this), duration || 2000);
    },

    /**
     * Update UI
     */
    update: function(deltaTime) {
      if (this.game && this.game.isPlaying) {
        this.updateHUD();
      }
    },
  };

  global.PSXUI = PSXUI;

})(typeof window !== 'undefined' ? window : this);
