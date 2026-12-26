/* ============================================================
   PSX RETRO 3D ENGINE - Game Logic
   Player controller, interactions, game state
   ============================================================ */
(function(global) {
  'use strict';

  const PSXGame = {
    scene: null,
    camera: null,
    renderer: null,
    player: null,
    sceneManager: null,
    keys: {},
    mouse: { x: 0, y: 0, dx: 0, dy: 0 },
    isPlaying: false,
    isPaused: false,
    gameMode: 'free', // 'fixed', 'free', 'tank'
    cameraMode: 'third', // 'third', 'first', 'top'
    moveSpeed: 3.0,
    runSpeed: 6.0,
    turnSpeed: 2.0,
    cameraDistance: 4.2,
    cameraHeight: 2.15,
    cameraAngle: 0,
    interactionTarget: null,
    hasKnife: false,
    isKnifeAttacking: false,
    inventory: [],
    inventoryItems: [],
    inventoryOpen: false,
    pendingPickup: null,
    health: 100,
    armor: 0,
    difficulty: 'normal',
    survivalEnabled: true,
    infectionEnabled: true,
    hunger: 100,
    hydration: 100,
    infected: false,
    infectionLevel: 0,
    survivalTick: 0,
    capturedByZombie: null,
    struggleCount: 0,
    ammo: 30,
    score: 0,
    gameTime: 0,
    dayNightCycle: false,
    timeOfDay: 0.8, // 0-1, 0.5 = noon
    fogDensity: 0.02,
    isRaining: false,
    rainParticles: null,
    footstepTimer: 0,
    footstepInterval: 0.4,
    isMoving: false,
    isRunning: false,
    isAiming: false,
    interactAnimTimer: 0,
    pickupAnimTimer: 0,
    playerWeapon: null,
    weaponMuzzleLight: null,
    weaponMuzzleFlashTimer: 0,
    playerBodyVisible: true,
    cameraPitch: 0,
    isAttacking: false,
    attackCooldown: 0,
    damageFlash: 0,
    invulnerable: 0,
    cameraShake: 0,
    particles: null,
    muzzleFlash: null,
    minimapEnabled: true,
    hudVisible: true,
    flashlight: null,
    flashlightOn: true,
    adrenalineTimer: 0,
    energyDrinkTimer: 0,
    painkillerTimer: 0,
    flashlightBatteryTimer: 0,
    noiseDecoys: [],
    ui: null,
    onGameOver: null,
    onLevelComplete: null,

    // --- Enhanced player state ---
    isCrouching: false,
    isJumping: false,
    jumpVelocity: 0,
    jumpHeight: 0,
    isDodging: false,
    dodgeTimer: 0,
    dodgeDirection: new THREE.Vector3(),
    dodgeCooldown: 0,
    stamina: 100,
    maxStamina: 100,
    staminaDrainRate: 25,
    staminaRegenRate: 15,
    isExhausted: false,
    weaponSway: { x: 0, y: 0 },
    weaponBob: 0,
    headBob: 0,
    headBobAmount: 0.04,
    cameraRecoil: 0,
    cameraRecoilRecovery: 8,
    isReloading: false,
    reloadTimer: 0,
    reloadDuration: 1.8,
    magazineSize: 12,
    magazineAmmo: 12,
    reserveAmmo: 60,
    maxReserveAmmo: 120,
    activeWeapon: 'pistol',
    hasShotgun: false,
    shotgunMagazine: 0,
    shotgunMagSize: 6,
    shotgunReserve: 0,
    isMeleeing: false,
    meleeTimer: 0,
    meleeCooldown: 0,
    isStomping: false,          // Q on a downed zombie = execution stomp
    stompTarget: null,
    stompImpactDone: false,
    groundY: 0,                 // height of the surface the player stands on
    lastFallSpeed: 0,
    playerFillLight: null,
    footstepSurface: 'concrete',
    lastFootstepSide: 1,
    // Look controls (driven by the settings panel)
    mouseSensitivity: 2.0,
    invertY: false,
    healthRegenDelay: 0,
    healthRegenRate: 2,
    lastDamageTime: 0,
    breathTimer: 0,
    isHoldingBreath: false,
    leanAmount: 0,
    isLeaning: false,
    interactionPrompt: null,
    nearbyInteractables: [],
    killCount: 0,
    headshotCount: 0,
    accuracy: { shotsFired: 0, shotsHit: 0 },
    combo: 0,
    comboTimer: 0,

    /**
     * Initialize game
     */
    init: function(container) {
      // Initialize renderer
      PSXRenderer.init(container);
      this.renderer = PSXRenderer;

      // Initialize audio
      PSXAudio.init();

      // Create scene
      this.scene = new THREE.Scene();
      this.scene.background = new THREE.Color(0x0a0a12);
      this.scene.fog = new THREE.FogExp2(0x0a0a12, 0.02);

      // Create camera
      this.camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 180);
      this.camera.position.set(0, 2, 5);

      // The camera must be part of the scene graph for camera-attached objects
      // (the first-person viewmodel) to be rendered.
      this.scene.add(this.camera);

      // Give the renderer its scene + camera (required, otherwise render() no-ops)
      PSXRenderer.setScene(this.scene, this.camera);

      // Initialize scene manager
      PSXSceneManager.init(this.scene, this.camera);
      this.sceneManager = PSXSceneManager;

      // Setup input
      this.setupInput();

      // Setup UI
      this.setupUI();

      // Create player
      this.createPlayer();

      // Setup day/night cycle
      this.setupDayNight();

      // NOTE: the main loop lives in PSXEngine (js/main.js) - do not start one here,
      // otherwise the game renders twice per frame.
      this.isPlaying = false;

      // When the player dies, surface the game-over screen instead of leaving
      // the game in a dead, unresponsive state with no way back.
      this.onGameOver = function() {
        if (global.PSXUI && global.PSXUI.showGameOver) {
          global.PSXUI.showGameOver();
        }
      };

      console.log('[PSX] Game initialized');
    },

    /**
     * Setup input handling
     */
    setupInput: function() {
      const self = this;

      // Resume audio context on first user interaction (browser autoplay policy)
      const resumeAudio = function() {
        if (global.PSXAudio) global.PSXAudio.resume();
        document.removeEventListener('click', resumeAudio);
        document.removeEventListener('keydown', resumeAudio);
      };
      document.addEventListener('click', resumeAudio);
      document.addEventListener('keydown', resumeAudio);

      document.addEventListener('keydown', function(e) {
        // Ignore repeats for one-shot action keys
        const isRepeat = self.keys[e.code] === true;
        self.keys[e.code] = true;

        // Prevent default for game keys
        if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'ShiftLeft', 'KeyE', 'KeyR', 'KeyC', 'KeyV', 'KeyM', 'KeyF', 'KeyH', 'ControlLeft', 'KeyQ','KeyI','Digit1','Digit2','Digit3','KeyG'].includes(e.code)) {
          e.preventDefault();
        }

        if (isRepeat) return;

        if(self.pendingPickup){
          if(e.code==='Digit1'||e.code==='KeyE')self.resolvePickupChoice('use');
          else if(e.code==='Digit2'||e.code==='KeyQ')self.resolvePickupChoice('store');
          else if(e.code==='Escape')self.resolvePickupChoice('cancel');
          return;
        }
        if(self.inventoryOpen){
          if(e.code==='KeyI'||e.code==='Escape')self.toggleInventory();
          else if(e.code==='Digit1')self.useStoredItem(0);
          else if(e.code==='Digit2')self.useStoredItem(1);
          else if(e.code==='Digit3')self.useStoredItem(2);
          return;
        }

        // --- One-shot action keys ---
        switch (e.code) {
          case 'KeyE':          // interact
            self.interact();
            break;
          case 'KeyC':          // toggle crouch
            self.toggleCrouch();
            break;
          case 'KeyV':          // cycle game mode (RE / SH / MGS / exploration)
            self.cycleGameMode();
            break;
          case 'KeyM':          // toggle minimap
            self.toggleMinimap();
            break;
          case 'KeyF':          // toggle flashlight
            if (self.capturedByZombie) self.struggleGrab(); else self.toggleFlashlight();
            break;
          case 'KeyH':          // toggle HUD
            self.toggleHUD();
            break;
          case 'KeyR':          // reload
            self.startReload();
            break;
          case 'KeyQ':          // context action: execution stomp / melee
            if(self.interactionTarget&&self.interactionTarget.userData&&self.interactionTarget.userData.type==='item')self.openPickupChoice(self.interactionTarget);
            else self.startStomp();
            break;
          case 'KeyI': self.toggleInventory(); break;
          case 'Digit1': self.selectWeapon('pistol'); break;
          case 'Digit2': self.selectWeapon('shotgun'); break;
          case 'KeyG': self.startMelee(); break;
          case 'Space':         // jump
            self.startJump();
            break;
          case 'ControlLeft':   // dodge roll
          case 'ControlRight':
            self.startDodge();
            break;
          case 'KeyX':          // cycle camera mode (moved from C)
            self.cycleCameraMode();
            break;
        }
      });

      document.addEventListener('keyup', function(e) {
        self.keys[e.code] = false;
      });

      document.addEventListener('mousemove', function(e) {
        // Accumulate mouse deltas whenever the game is running. Pointer lock
        // gives clean relative deltas; without it we still fall back to the
        // raw movementX/Y so looking around always works.
        if (document.pointerLockElement || (self.isPlaying && !self.isPaused)) {
          self.mouse.dx += e.movementX;
          self.mouse.dy += e.movementY;
        }
        self.mouse.x = e.clientX;
        self.mouse.y = e.clientY;
      });

      document.addEventListener('mousedown', function(e) {
        if (e.button === 0) self.isAttacking = true;
        if (e.button === 2) {
          if (!self.isAiming) {
            self.resetViewModelDraw();      // replay the raise animation (1st person)
            if (self.playerWeaponAnim) self.playerWeaponAnim.drawTime = 0;  // (3rd person)
          }
          self.isAiming = true;             // right mouse = aim
        }
      });

      document.addEventListener('mouseup', function(e) {
        if (e.button === 0) self.isAttacking = false;
        if (e.button === 2) self.isAiming = false;
      });

      document.addEventListener('contextmenu', function(e) {
        e.preventDefault();
      });

      // Pointer lock
      document.addEventListener('click', function() {
        if (self.isPlaying && !self.isPaused) {
          document.body.requestPointerLock();
        }
      });
    },

    /**
     * Cycle through camera modes: third person -> first person -> top down
     */
    cycleCameraMode: function() {
      const modes = ['third', 'first', 'top'];
      const idx = modes.indexOf(this.cameraMode);
      this.cameraMode = modes[(idx + 1) % modes.length];
      this._visCache = null;
      if (this.cameraMode === 'first') {
        if (this.viewModelAnim) { this.viewModelAnim.drawTime = 1; this.viewModelAnim.recoil = 0; this.viewModelAnim.slideBack = 0; this.viewModelAnim.swayX = 0; this.viewModelAnim.swayY = 0; }
        if (this.pushViewModel) { this.pushViewModel.visible = false; this.pushViewModel.position.set(0,-0.08,-0.48); this.pushViewModel.rotation.set(0,0,0); }
        if (this.knifeViewModel) { this.knifeViewModel.visible = false; this.knifeViewModel.rotation.set(0,0,0); }
      }
      this.showMessage('Camera: ' + this.cameraMode.toUpperCase());
    },

    /**
     * Cycle through the classic presentation modes
     */
    cycleGameMode: function() {
      const modes = ['free', 'fixed', 'tank', 'topdown'];
      const idx = modes.indexOf(this.gameMode);
      this.gameMode = modes[(idx + 1) % modes.length];

      const labels = {
        free: 'Classic 3D Exploration',
        fixed: 'Resident Evil (fixed cameras)',
        tank: 'Tank Controls',
        topdown: 'Metal Gear Solid (top-down)',
      };

      // Fixed-camera mode disables manual camera control
      if (this.gameMode === 'fixed') {
        this.cameraMode = 'fixed';
      } else if (this.gameMode === 'topdown') {
        this.cameraMode = 'top';
      } else if (this.cameraMode === 'fixed') {
        // Leaving fixed mode - go back to a normal camera
        this.cameraMode = this.gameMode === 'topdown' ? 'top' : 'third';
      } else if (this.cameraMode === 'top' && this.gameMode !== 'topdown') {
        this.cameraMode = 'third';
      }

      this.showMessage(labels[this.gameMode] || this.gameMode);
    },

    /**
     * Toggle the minimap overlay
     */
    toggleMinimap: function() {
      this.minimapEnabled = !this.minimapEnabled;
      const el = document.getElementById('hud-minimap');
      if (el) el.style.display = this.minimapEnabled ? 'block' : 'none';
      this.showMessage('Minimap: ' + (this.minimapEnabled ? 'ON' : 'OFF'));
    },

    /**
     * Toggle the player's flashlight
     */
    toggleFlashlight: function() {
      if (!this.flashlight) return;
      this.flashlight.visible = !this.flashlight.visible;
      this.flashlightOn = this.flashlight.visible;
      this.showMessage('Flashlight: ' + (this.flashlightOn ? 'ON' : 'OFF'));
      PSXAudio.playSound(this.flashlightOn ? 'reload' : 'hit', { volume: 0.25 });
    },

    /**
     * Keep the torch beam pointing where the player actually looks.
     *
     * The spot and its target are children of the player group, so the beam
     * direction is the target's LOCAL position. Aiming it along the camera's
     * world direction (converted into the player's local space) means the
     * light follows mouse look — including looking up and down in first
     * person — instead of being frozen at a fixed forward offset.
     */
    updateFlashlight: function() {
      if (!this.flashlight || !this.player) return;
      if (!this._flashDir) this._flashDir = new THREE.Vector3();
      const dir = this.camera.getWorldDirection(this._flashDir);

      this.player.updateMatrixWorld(true);
      // World direction -> player-local direction (rotation only).
      const local = dir.clone().applyQuaternion(
        this.player.getWorldQuaternion(new THREE.Quaternion()).invert()
      );
      if (local.lengthSq() < 1e-6) local.set(0, 0, 1);
      local.normalize().multiplyScalar(10);

      // Bias the beam slightly downward so it lights the floor ahead, the way
      // a chest-mounted torch actually reads.
      local.y -= 0.6;
      this.flashlight.target.position.copy(local);
      this.flashlight.target.updateMatrixWorld(true);
    },

    /**
     * Toggle the whole HUD
     */
    toggleHUD: function() {
      this.hudVisible = !this.hudVisible;
      const hud = document.getElementById('psx-hud');
      if (hud) hud.style.display = this.hudVisible ? 'block' : 'none';
    },

    /**
     * Toggle crouch (slower, quieter, smaller profile)
     */
    toggleCrouch: function() {
      if (this.isDodging || this.isJumping) return;
      this.isCrouching = !this.isCrouching;
      this.showMessage(this.isCrouching ? 'Crouching' : 'Standing');
      if (this.player && this.player.userData.animState) {
        PSXCharacter.setAnimation(this.player, this.isCrouching ? 'crouch' : 'idle', 1.0, 0.2);
      }
    },

    /**
     * Start a jump
     */
    startJump: function() {
      if (this.isJumping || this.isCrouching || this.isDodging) return;
      if (this.stamina < 15) {
        this.showMessage('Too tired to jump');
        return;
      }
      // Jump strength. apex = v^2 / (2g); with gravity 12 m/s^2 this is:
      //   5.6 -> 1.31 m   (clears a 0.8 m crate, a 1.05 m car roof)
      //   6.6 -> 1.82 m   (clears a 1.35 m dumpster, a 1.6 m scaffold deck)
      //   4.5 -> 0.84 m   (the old value: could not even mount a crate)
      // The player vaults a LOT of level geometry, so the arc is tuned to the
      // tallest thing you are expected to climb onto, not to a realistic hop.
      const JUMP_UP = 5.6;
      const JUMP_RUN = 6.6;      // running jumps go higher — RE-style
      this.isJumping = true;
      this.jumpVelocity = this.isRunning ? JUMP_RUN : JUMP_UP;
      this.stamina -= 15;
      // The arc is applied to the player's absolute Y, so the take-off height
      // does not need recording — whatever surface is under the feet when the
      // jump ends is where you land.
      this.jumpHeight = 0;
      PSXAudio.playSound('footstep', { volume: 0.4 });
    },

    /**
     * Start a dodge roll (i-frames, costs stamina)
     */
    startDodge: function() {
      if (this.isDodging || this.dodgeCooldown > 0) return;
      if (this.stamina < 25) {
        this.showMessage('Too tired to dodge');
        return;
      }
      this.isDodging = true;
      this.dodgeTimer = 0.5;
      this.dodgeCooldown = 0.8;
      this.stamina -= 25;
      this.invulnerable = 0.4; // brief i-frames

      // Dodge in the movement direction (or backward if standing still)
      const dir = new THREE.Vector3();
      if (this.keys['KeyW']) dir.z -= 1;
      if (this.keys['KeyS']) dir.z += 1;
      if (this.keys['KeyA']) dir.x -= 1;
      if (this.keys['KeyD']) dir.x += 1;
      if (dir.lengthSq() === 0) dir.z += 1;
      dir.normalize();

      // Transform to world space relative to camera
      const camForward = new THREE.Vector3();
      this.camera.getWorldDirection(camForward);
      camForward.y = 0;
      camForward.normalize();
      const camRight = new THREE.Vector3(-camForward.z, 0, camForward.x);

      this.dodgeDirection.copy(camForward).multiplyScalar(-dir.z).add(camRight.multiplyScalar(dir.x)).normalize();

      if (this.player && this.player.userData.animState) {
        PSXCharacter.setAnimation(this.player, 'dodge', 1.0, 0.1);
      }
      PSXAudio.playSound('footstep', { volume: 0.6 });
    },

    /**
     * Start reloading the weapon
     */
    startReload: function() {
      const shotgun=this.activeWeapon==='shotgun';
      const loaded=shotgun?this.shotgunMagazine:this.magazineAmmo;
      const size=shotgun?this.shotgunMagSize:this.magazineSize;
      const reserve=shotgun?this.shotgunReserve:this.reserveAmmo;
      if (this.isReloading || loaded >= size) return;
      if (reserve <= 0) {
        this.showMessage('No ammo left');
        return;
      }
      this.isReloading = true;
      this.reloadTimer = this.reloadDuration;
      if (this.player && this.player.userData.animState) {
        PSXCharacter.setAnimation(this.player, 'reload', 1.0, 0.15);
      }
      PSXAudio.playSound('reload', { volume: 0.6 });
      this.showMessage('Reloading...');
    },

    selectWeapon: function(kind) {
      if(kind==='shotgun'&&!this.hasShotgun){this.showMessage('Najdi brokovnici v budově');return;}
      this.activeWeapon=kind==='shotgun'?'shotgun':'pistol';
      if(this.viewModelGun)this.viewModelGun.visible=this.activeWeapon!=='shotgun';
      if(this.viewModelShotgun)this.viewModelShotgun.visible=this.activeWeapon==='shotgun';
      if(this.playerWeapon)this.playerWeapon.visible=this.activeWeapon!=='shotgun'&&this.cameraMode!=='first'&&(this.isAiming||this.isAttacking||this.attackCooldown>0);
      if(this.playerShotgun)this.playerShotgun.visible=this.activeWeapon==='shotgun'&&this.cameraMode!=='first'&&(this.isAiming||this.isAttacking||this.attackCooldown>0);
      this.showMessage(this.activeWeapon==='shotgun'?'BROKOVNICE [2]':'PISTOLE [1]',1400);
    },

    /**
     * Start a melee attack (knife)
     */
    startMelee: function() {
      if (this.isMeleeing || this.meleeCooldown > 0) return;
      if(!this.hasKnife){this.showMessage('N?? najde? v autobuse',1800);return;}
      this.isMeleeing = true;
      this.isKnifeAttacking = true;
      this.meleeTimer = 0.5;
      this.meleeCooldown = 0.7;
      if (this.player && this.player.userData.animState) {
        PSXCharacter.setAnimation(this.player, 'melee', 1.0, 0.1);
      }
      PSXAudio.playSound('hit', { volume: 0.5 });

      // Melee hit detection (short range, in front of the player)
      const origin = this.player.position.clone();
      origin.y += 1.2;
      const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(this.player.quaternion);
      const enemies = this.sceneManager.getEnemies();
      for (let i = 0; i < enemies.length; i++) {
        const enemy = enemies[i];
        if (!PSXCharacter.isAlive(enemy)) continue;
        const toEnemy = enemy.position.clone().sub(this.player.position);
        toEnemy.y = 0;
        const dist = toEnemy.length();
        if (dist < 1.8) {
          const dot = toEnemy.normalize().dot(forward);
          if (dot > 0.5) {
            PSXCharacter.damage(enemy, 40, enemy.position.clone().add(new THREE.Vector3(0, 1.2, 0)));
            this.spawnBloodPuff(enemy.position.clone().add(new THREE.Vector3(0, 1.2, 0)));
            break;
          }
        }
      }
    },

    /**
     * Q — context action.
     *
     * If a zombie is lying on the ground within reach (crawling after losing a
     * leg, or collapsed), the player performs an EXECUTION: a stomp on the
     * head that finishes it off outright. Standing zombies get the normal
     * knife swing instead, so one key always does something useful.
     */
    startStomp: function() {
      if (this.isMeleeing || this.meleeCooldown > 0) return;
      if (!this.player) return;

      const target = this.findDownedZombie(2.4);
      if (!target) {
        // Context action: shove a standing infected away to make breathing room.
        this.startPush();
        return;
      }

      this.isMeleeing = true;                 // shares the melee lock/animation slot
      this.meleeTimer = 0.95;                 // full stomp cycle
      this.meleeCooldown = 1.0;
      this.isStomping = true;
      this.stompTarget = target;
      this.stompImpactDone = false;

      // Face the target so the boot actually comes down on its head.
      const to = target.position.clone().sub(this.player.position);
      to.y = 0;
      if (to.lengthSq() > 0.001) {
        this.player.rotation.y = Math.atan2(to.x, to.z);
      }

      PSXCharacter.setAnimation(this.player, 'stomp', 1.0, 0.08);
      PSXAudio.playSound('hit', { volume: 0.4 });
      this.showMessage('EXECUTION', 900);
    },

    /** Push a standing zombie in front of the player; downed targets still stomp. */
    startPush: function(){
      const enemies=this.sceneManager&&this.sceneManager.getEnemies?this.sceneManager.getEnemies():[];
      const forward=new THREE.Vector3(Math.sin(this.player.rotation.y),0,Math.cos(this.player.rotation.y));
      let target=null,best=2.05;
      for(let i=0;i<enemies.length;i++){
        const enemy=enemies[i],ai=enemy&&enemy.userData&&enemy.userData.ai;
        if(!ai||!ai.isEnemy||ai.state==='dead'||ai.isCrawl||ai.mustFall||enemy===this.capturedByZombie)continue;
        const delta=enemy.position.clone().sub(this.player.position);delta.y=0;
        const distance=delta.length();if(distance<0.45||distance>best)continue;
        const facing=delta.normalize().dot(forward);
        if(facing<0.2)continue;
        best=distance;target=enemy;
      }
      if(!target)return;
      this.isMeleeing=true;this.isStomping=false;this.isShoving=true;this.meleeTimer=0.42;this.meleeCooldown=0.72;
      const dir=target.position.clone().sub(this.player.position);dir.y=0;
      if(dir.lengthSq()<0.001)dir.copy(forward);else dir.normalize();
      const ai=target.userData.ai;
      ai.state='chase';ai.attackCooldown=Math.max(ai.attackCooldown||0,1.05);ai.pushStun=0.42;ai.pushVelocity=dir.multiplyScalar(3.1);
      PSXCharacter.setAnimation(this.player,'push',1.05,0.05);
      PSXCharacter.forceAnimation(target,'hurt',1.1);
      PSXAudio.playSound('hit',{volume:0.55});
      this.showMessage('ODSTRČENÍ',700);
    },

    /**
     * Find the closest zombie that is on the ground (crawling or collapsed)
     * within `range` of the player. Returns null when there is none.
     */
    findDownedZombie: function(range) {
      const enemies = this.sceneManager.getEnemies ? this.sceneManager.getEnemies() : [];
      let best = null;
      let bestDist = range;
      for (let i = 0; i < enemies.length; i++) {
        const e = enemies[i];
        const ai = e.userData && e.userData.ai;
        if (!ai || ai.state === 'dead') continue;
        // "On the ground" = crawling (leg shot off) or mid-collapse.
        if (!ai.isCrawl && !ai.mustFall) continue;
        const d = e.position.distanceTo(this.player.position);
        if (d < bestDist) { bestDist = d; best = e; }
      }
      return best;
    },

    /**
     * Resolve the stomp impact: kills the target, sprays blood, scores.
     * Called once, when the boot lands (see updateMelee).
     */
    resolveStompImpact: function() {
      const target = this.stompTarget;
      if (!target) return;
      const ai = target.userData.ai;
      if (!ai || ai.state === 'dead') return;

      // The head is where the boot lands — the world position of the head
      // bone, which sits high on the rig even while the body lies flat.
      const bones = target.userData.bones;
      let hitPoint = target.position.clone();
      hitPoint.y += 0.5;
      if (bones && bones.head) {
        bones.head.updateMatrixWorld(true);
        hitPoint = bones.head.getWorldPosition(new THREE.Vector3());
      }

      ai.health = 0;
      ai.state = 'dead';
      ai.isCrawl = false;
      ai.mustFall = false;
      PSXCharacter.setAnimation(target, 'stomp_victim', 1.0);

      // Gore
      this.spawnBloodPuff(hitPoint);
      for (let i = 0; i < 4; i++) {
        const p = hitPoint.clone();
        p.x += (Math.random() - 0.5) * 0.5;
        p.z += (Math.random() - 0.5) * 0.5;
        p.y += Math.random() * 0.3;
        this.spawnBloodPuff(p);
      }
      this.cameraShake = 0.35;
      this.addScore(75);
      if (global.PSXAudio) {
        global.PSXAudio.playSound('zombie_groan_file', {
          volume: 0.8,
          position: target.position,
          offset: Math.random() * 60,
          maxDuration: 1.5,
        });
      }
    },

    /**
     * Create the player's weapon (a detailed low-poly pistol held in the right hand).
     * Hidden while idle; shown when aiming or shooting.
     */
    createPlayerWeapon: function() {
      const bones = this.player.userData.bones;
      if (!bones || !bones.rightElbow) return;

      const gun = new THREE.Group();
      gun.name = 'playerWeapon';

      // Materials — more realistic colors
      const metalMat = new THREE.MeshLambertMaterial({ color: 0x3a3a42 });   // slide (gunmetal)
      const darkMat = new THREE.MeshLambertMaterial({ color: 0x1a1a20 });    // frame (near black)
      const gripMat = new THREE.MeshLambertMaterial({ color: 0x2e2118 });    // grip (wood)
      const sightMat = new THREE.MeshBasicMaterial({ color: 0xeeeeee });     // sights
      const accentMat = new THREE.MeshLambertMaterial({ color: 0x555560 });  // small accents

      // --- Slide (top, runs forward) ---
      const slideGeo = new THREE.BoxGeometry(0.09, 0.09, 0.38);
      const slide = new THREE.Mesh(slideGeo, metalMat);
      slide.position.set(0, 0.05, -0.18);
      gun.add(slide);

      // Slide top flat
      const slideTopGeo = new THREE.BoxGeometry(0.085, 0.015, 0.36);
      const slideTop = new THREE.Mesh(slideTopGeo, accentMat);
      slideTop.position.set(0, 0.1, -0.18);
      gun.add(slideTop);

      // (Detailed sights are built further down, after the frame — a second
      // simple sight pair used to sit here too, so two overlapping sights were
      // stacked at the same spot.)

      // Slide serrations (thin ridges at the back) — kept slightly NARROWER
      // than the slide so they read as grooves rather than ribs sticking out.
      for (let i = 0; i < 5; i++) {
        const serGeo = new THREE.BoxGeometry(0.084, 0.07, 0.006);
        const ser = new THREE.Mesh(serGeo, darkMat);
        ser.position.set(0, 0.05, -0.005 - i * 0.022);
        gun.add(ser);
      }

      // Slide front serrations
      for (let i = 0; i < 2; i++) {
        const serGeo = new THREE.BoxGeometry(0.084, 0.07, 0.006);
        const ser = new THREE.Mesh(serGeo, darkMat);
        ser.position.set(0, 0.05, -0.355 - i * 0.022);
        gun.add(ser);
      }

      // --- Frame (under the slide) ---
      const frameGeo = new THREE.BoxGeometry(0.08, 0.07, 0.32);
      const frame = new THREE.Mesh(frameGeo, darkMat);
      frame.position.set(0, -0.01, -0.15);
      gun.add(frame);

      // Frame rail (under barrel)
      const railGeo = new THREE.BoxGeometry(0.04, 0.02, 0.2);
      const rail = new THREE.Mesh(railGeo, accentMat);
      rail.position.set(0, -0.055, -0.25);
      gun.add(rail);

      // (No separate rail notches — they were the same width as the rail and
      // simply duplicated it as a row of raised blocks.)

      // --- Barrel (protrudes from the slide) ---
      // NOTE: no separate inner cylinder here. An inner barrel used to sit at
      // almost the same spot as this one, so the muzzle showed two overlapping
      // barrels and read as a broken part.
      const barrelGeo = new THREE.BoxGeometry(0.05, 0.05, 0.11);
      const barrel = new THREE.Mesh(barrelGeo, metalMat);
      barrel.position.set(0, 0.05, -0.42);
      gun.add(barrel);

      // Barrel crown (muzzle end)
      const crownGeo = new THREE.BoxGeometry(0.055, 0.055, 0.015);
      const crown = new THREE.Mesh(crownGeo, darkMat);
      crown.position.set(0, 0.05, -0.475);
      gun.add(crown);

      // Muzzle opening (dark hole)
      const muzzleGeo = new THREE.BoxGeometry(0.036, 0.036, 0.012);
      const muzzleHole = new THREE.Mesh(muzzleGeo, new THREE.MeshBasicMaterial({ color: 0x000000 }));
      muzzleHole.position.set(0, 0.05, -0.48);
      gun.add(muzzleHole);

      // --- Grip (angled back and down) ---
      // Kept as ONE solid shape. It used to be a grip plus a back strap plus
      // four ridges plus three grooves, all within 0.004 of the same width,
      // which from any angle read as a stack of slabs rather than a handle.
      const gripGeo = new THREE.BoxGeometry(0.072, 0.20, 0.095);
      const grip = new THREE.Mesh(gripGeo, gripMat);
      grip.position.set(0, -0.125, 0.04);
      grip.rotation.x = 0.28;
      gun.add(grip);

      // Grip heel cap (the only separate piece — closes the bottom of the grip)
      const heelGeo = new THREE.BoxGeometry(0.074, 0.016, 0.10);
      const heel = new THREE.Mesh(heelGeo, darkMat);
      heel.position.set(0, -0.222, 0.028);
      heel.rotation.x = 0.28;
      gun.add(heel);

      // --- Trigger guard (loop under the frame) ---
      const guardFrontGeo = new THREE.BoxGeometry(0.042, 0.075, 0.016);
      const guardFront = new THREE.Mesh(guardFrontGeo, darkMat);
      guardFront.position.set(0, -0.072, -0.09);
      gun.add(guardFront);

      const guardBottomGeo = new THREE.BoxGeometry(0.042, 0.016, 0.095);
      const guardBottom = new THREE.Mesh(guardBottomGeo, darkMat);
      guardBottom.position.set(0, -0.108, -0.042);
      gun.add(guardBottom);

      const guardBackGeo = new THREE.BoxGeometry(0.042, 0.055, 0.016);
      const guardBack = new THREE.Mesh(guardBackGeo, darkMat);
      guardBack.position.set(0, -0.068, 0.005);
      gun.add(guardBack);

      // Trigger
      const triggerGeo = new THREE.BoxGeometry(0.022, 0.05, 0.018);
      const trigger = new THREE.Mesh(triggerGeo, metalMat);
      trigger.position.set(0, -0.065, -0.05);
      gun.add(trigger);

      // Hammer (at back of slide)
      const hammerGeo = new THREE.BoxGeometry(0.022, 0.03, 0.018);
      const hammer = new THREE.Mesh(hammerGeo, metalMat);
      hammer.position.set(0, 0.08, 0.06);
      gun.add(hammer);

      // Slide release + safety, tucked inside the frame's width so they don't
      // stick out past the silhouette as a random side lump.
      const releaseGeo = new THREE.BoxGeometry(0.012, 0.018, 0.035);
      const release = new THREE.Mesh(releaseGeo, accentMat);
      release.position.set(-0.036, 0.022, 0.02);
      gun.add(release);

      const safetyGeo = new THREE.BoxGeometry(0.012, 0.013, 0.028);
      const safety = new THREE.Mesh(safetyGeo, accentMat);
      safety.position.set(-0.036, 0.010, 0.05);
      gun.add(safety);

      // --- Sights ---
      // Rear sight — wider with notch
      const rearSightBaseGeo = new THREE.BoxGeometry(0.07, 0.015, 0.025);
      const rearSightBase = new THREE.Mesh(rearSightBaseGeo, darkMat);
      rearSightBase.position.set(0, 0.105, 0.005);
      gun.add(rearSightBase);

      const rearSightLeftGeo = new THREE.BoxGeometry(0.015, 0.02, 0.02);
      const rearSightLeft = new THREE.Mesh(rearSightLeftGeo, sightMat);
      rearSightLeft.position.set(-0.025, 0.115, 0.005);
      gun.add(rearSightLeft);

      const rearSightRightGeo = new THREE.BoxGeometry(0.015, 0.02, 0.02);
      const rearSightRight = new THREE.Mesh(rearSightRightGeo, sightMat);
      rearSightRight.position.set(0.025, 0.115, 0.005);
      gun.add(rearSightRight);

      // Front sight — with protective ears
      const frontSightBaseGeo = new THREE.BoxGeometry(0.03, 0.015, 0.02);
      const frontSightBase = new THREE.Mesh(frontSightBaseGeo, darkMat);
      frontSightBase.position.set(0, 0.105, -0.35);
      gun.add(frontSightBase);

      const frontSightGeo = new THREE.BoxGeometry(0.015, 0.025, 0.015);
      const frontSight = new THREE.Mesh(frontSightGeo, sightMat);
      frontSight.position.set(0, 0.115, -0.35);
      gun.add(frontSight);

      const frontSightEarLGeo = new THREE.BoxGeometry(0.008, 0.02, 0.015);
      const frontSightEarL = new THREE.Mesh(frontSightEarLGeo, darkMat);
      frontSightEarL.position.set(-0.012, 0.112, -0.35);
      gun.add(frontSightEarL);

      const frontSightEarRGeo = new THREE.BoxGeometry(0.008, 0.02, 0.015);
      const frontSightEarR = new THREE.Mesh(frontSightEarRGeo, darkMat);
      frontSightEarR.position.set(0.012, 0.112, -0.35);
      gun.add(frontSightEarR);

      // --- Magazine base (bottom of the grip) ---
      // Narrower than the grip so it sits inside the frame's silhouette
      // instead of flaring out past it.
      const magGeo = new THREE.BoxGeometry(0.062, 0.06, 0.09);
      const mag = new THREE.Mesh(magGeo, darkMat);
      mag.position.set(0, -0.21, 0.045);
      gun.add(mag);

      // Magazine base plate
      const magPlateGeo = new THREE.BoxGeometry(0.066, 0.012, 0.095);
      const magPlate = new THREE.Mesh(magPlateGeo, accentMat);
      magPlate.position.set(0, -0.242, 0.045);
      gun.add(magPlate);

      // --- Ejection port ---
      const ejectGeo = new THREE.BoxGeometry(0.02, 0.015, 0.08);
      const eject = new THREE.Mesh(ejectGeo, new THREE.MeshBasicMaterial({ color: 0x000000 }));
      eject.position.set(0.04, 0.06, -0.1);
      gun.add(eject);

      // Attach to the right hand. The grip sits in the palm (hand is at
      // y=-0.32 under the elbow). The gun is rotated so its barrel points
      // straight ahead when the arm is in the aim pose (the forearm hangs
      // down at rest, so the barrel needs a -1.5 rad X correction).
      gun.position.set(0, -0.30, -0.04);
      gun.rotation.x = -1.5;
      bones.rightElbow.add(gun);

      const shotgun=new THREE.Group();
      const sgMetal=new THREE.MeshLambertMaterial({color:0x343b42,flatShading:true});
      const sgWood=new THREE.MeshLambertMaterial({color:0x563c28,flatShading:true});
      const sgReceiver=new THREE.Mesh(new THREE.BoxGeometry(0.12,0.12,0.32),sgMetal);shotgun.add(sgReceiver);
      const sgBarrel=new THREE.Mesh(new THREE.CylinderGeometry(0.04,0.04,0.82,7),sgMetal);sgBarrel.rotation.x=Math.PI/2;sgBarrel.position.z=-0.51;shotgun.add(sgBarrel);
      const sgTube=new THREE.Mesh(new THREE.CylinderGeometry(0.026,0.026,0.68,7),sgMetal);sgTube.rotation.x=Math.PI/2;sgTube.position.set(0,-0.075,-0.46);shotgun.add(sgTube);
      const sgStock=new THREE.Mesh(new THREE.BoxGeometry(0.11,0.14,0.38),sgWood);sgStock.position.z=0.3;shotgun.add(sgStock);
      const sgPump=new THREE.Mesh(new THREE.BoxGeometry(0.13,0.1,0.2),sgWood);sgPump.position.set(0,-0.04,-0.3);shotgun.add(sgPump);
      shotgun.position.copy(gun.position);shotgun.rotation.copy(gun.rotation);bones.rightElbow.add(shotgun);shotgun.visible=false;
      this.playerShotgun=shotgun;

      // Store the rest pose so animations can offset from it
      this.playerWeaponRest = {
        pos: gun.position.clone(),
        rot: gun.rotation.clone(),
      };

      // Animation state for the third-person weapon (mirrors the viewmodel)
      this.playerWeaponAnim = {
        bobTime: 0,
        recoil: 0,
        swayX: 0,
        swayY: 0,
        drawTime: 0,
      };

      this.playerWeapon = gun;
      gun.visible = false;   // only shown while aiming / shooting

      // Muzzle flash light parented to the gun
      const muzzle = new THREE.PointLight(0xffdd88, 0, 6);
      muzzle.position.set(0, 0.05, -0.5);
      gun.add(muzzle);
      this.weaponMuzzleLight = muzzle;
    },

    /**
     * Create a first-person viewmodel: a pair of arms holding the pistol,
     * attached directly to the camera so it is always in view and unaffected
     * by the body's animation.
     */
    createViewModel: function() {
      const vm = new THREE.Group();
      vm.name = 'viewModel';

      const skinMat = new THREE.MeshLambertMaterial({ color: 0xdeb887 });
      const sleeveMat = new THREE.MeshLambertMaterial({ color: 0x336699 });
      const metalMat = new THREE.MeshLambertMaterial({ color: 0x3a3a42 });
      const darkMat = new THREE.MeshLambertMaterial({ color: 0x1a1a20 });
      const gripMat = new THREE.MeshLambertMaterial({ color: 0x2e2118 });
      const sightMat = new THREE.MeshBasicMaterial({ color: 0xeeeeee });
      const accentMat = new THREE.MeshLambertMaterial({ color: 0x555560 });

      // ---- Right arm (holds the gun) ----
      const rUpper = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.26, 0.09), sleeveMat);
      rUpper.position.set(0.16, -0.30, -0.28);
      rUpper.rotation.x = -1.15;
      vm.add(rUpper);

      // Right elbow
      const rElbow = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.085, 0.085), skinMat);
      rElbow.position.set(0.13, -0.25, -0.36);
      rElbow.rotation.x = -1.25;
      vm.add(rElbow);

      const rLower = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.22, 0.075), skinMat);
      rLower.position.set(0.11, -0.20, -0.44);
      rLower.rotation.x = -1.35;
      vm.add(rLower);

      // Right hand — wrapped around grip
      const rHand = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.085, 0.06), skinMat);
      rHand.position.set(0.09, -0.16, -0.52);
      vm.add(rHand);

      // Right thumb
      const rThumb = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.04, 0.025), skinMat);
      rThumb.position.set(0.06, -0.13, -0.50);
      rThumb.rotation.z = -0.4;
      vm.add(rThumb);

      // Right fingers (wrapped around grip)
      for (let i = 0; i < 3; i++) {
        const rFinger = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.05, 0.02), skinMat);
        rFinger.position.set(0.09, -0.14 - i * 0.025, -0.545);
        rFinger.rotation.x = 0.3;
        vm.add(rFinger);
      }

      // ---- Left arm (supports under the magazine) ----
      // The magazine base plate is at viewmodel-local (0.09, -0.375, -0.46).
      // The hand is pinned there, and the elbow/forearm are laid out so the
      // chain descends smoothly from the shoulder instead of kinking: each
      // segment drops a similar amount and moves steadily toward the grip.
      const lUpper = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.26, 0.09), sleeveMat);
      lUpper.position.set(-0.10, -0.185, -0.28);
      lUpper.rotation.x = -1.15;
      lUpper.rotation.z = -0.26;
      vm.add(lUpper);

      // Left elbow
      const lElbow = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.085, 0.085), skinMat);
      lElbow.position.set(-0.02, -0.225, -0.35);
      lElbow.rotation.x = -1.25;
      lElbow.rotation.z = -0.32;
      vm.add(lElbow);

      const lLower = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.22, 0.075), skinMat);
      lLower.position.set(0.04, -0.30, -0.41);
      lLower.rotation.x = -1.35;
      lLower.rotation.z = -0.30;
      vm.add(lLower);

      // Left hand — wrapped around the magazine base plate
      const lHand = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.085, 0.06), skinMat);
      lHand.position.set(0.09, -0.375, -0.46);
      vm.add(lHand);

      // Left thumb
      const lThumb = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.04, 0.025), skinMat);
      lThumb.position.set(0.055, -0.345, -0.44);
      lThumb.rotation.z = -0.4;
      vm.add(lThumb);

      // Left fingers — curl forward under the base plate
      for (let i = 0; i < 3; i++) {
        const lFinger = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.05, 0.02), skinMat);
        lFinger.position.set(0.08, -0.355 - i * 0.025, -0.495);
        lFinger.rotation.x = 0.3;
        vm.add(lFinger);
      }

      // ---- Pistol (detailed) ----
      const gun = new THREE.Group();

      // Slide
      const slide = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.075, 0.32), metalMat);
      slide.position.set(0, 0.04, -0.16);
      gun.add(slide);

      // Slide top
      const slideTop = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.012, 0.30), accentMat);
      slideTop.position.set(0, 0.082, -0.16);
      gun.add(slideTop);

      // Slide serrations (back)
      for (let i = 0; i < 6; i++) {
        const ser = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.07, 0.006), darkMat);
        ser.position.set(0, 0.04, 0.0 - i * 0.018);
        gun.add(ser);
      }

      // Slide serrations (front)
      for (let i = 0; i < 3; i++) {
        const ser = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.07, 0.006), darkMat);
        ser.position.set(0, 0.04, -0.32 - i * 0.018);
        gun.add(ser);
      }

      // Frame
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.06, 0.26), darkMat);
      frame.position.set(0, -0.01, -0.13);
      gun.add(frame);

      // Rail
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.015, 0.18), accentMat);
      rail.position.set(0, -0.048, -0.22);
      gun.add(rail);

      // Barrel
      const barrel = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.042, 0.09), metalMat);
      barrel.position.set(0, 0.04, -0.36);
      gun.add(barrel);

      // Barrel crown
      const crown = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.046, 0.012), darkMat);
      crown.position.set(0, 0.04, -0.405);
      gun.add(crown);

      // Muzzle hole
      const muzzleHole = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.01),
        new THREE.MeshBasicMaterial({ color: 0x000000 }));
      muzzleHole.position.set(0, 0.04, -0.41);
      gun.add(muzzleHole);

      // Grip
      const grip = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.18, 0.09), gripMat);
      grip.position.set(0, -0.12, 0.03);
      grip.rotation.x = 0.28;
      gun.add(grip);

      // Grip back strap
      const backStrap = new THREE.Mesh(new THREE.BoxGeometry(0.067, 0.16, 0.018), darkMat);
      backStrap.position.set(0, -0.11, 0.078);
      backStrap.rotation.x = 0.28;
      gun.add(backStrap);

      // Grip ridges
      for (let i = 0; i < 4; i++) {
        const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.01, 0.092), darkMat);
        ridge.position.set(0, -0.07 - i * 0.035, 0.03 + i * 0.01);
        ridge.rotation.x = 0.28;
        gun.add(ridge);
      }

      // Trigger guard
      const guardFront = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.07, 0.015), darkMat);
      guardFront.position.set(0, -0.065, -0.075);
      gun.add(guardFront);

      const guardBottom = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.015, 0.085), darkMat);
      guardBottom.position.set(0, -0.10, -0.03);
      gun.add(guardBottom);

      const guardBack = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.05, 0.015), darkMat);
      guardBack.position.set(0, -0.06, 0.005);
      gun.add(guardBack);

      // Trigger
      const trigger = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.04, 0.015), metalMat);
      trigger.position.set(0, -0.058, -0.04);
      gun.add(trigger);

      // Hammer
      const hammer = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.03, 0.018), metalMat);
      hammer.position.set(0, 0.065, 0.04);
      gun.add(hammer);

      // Slide release
      const release = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.018, 0.035), accentMat);
      release.position.set(-0.035, 0.015, 0.015);
      gun.add(release);

      // Safety
      const safety = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.012, 0.025), accentMat);
      safety.position.set(-0.035, 0.008, 0.04);
      gun.add(safety);

      // Rear sight (with notch)
      const rearSightBase = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.012, 0.02), darkMat);
      rearSightBase.position.set(0, 0.088, 0.0);
      gun.add(rearSightBase);

      const rearSightL = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.018, 0.018), sightMat);
      rearSightL.position.set(-0.022, 0.098, 0.0);
      gun.add(rearSightL);

      const rearSightR = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.018, 0.018), sightMat);
      rearSightR.position.set(0.022, 0.098, 0.0);
      gun.add(rearSightR);

      // Front sight (with ears)
      const frontSightBase = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.012, 0.018), darkMat);
      frontSightBase.position.set(0, 0.088, -0.30);
      gun.add(frontSightBase);

      const frontSight = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.02, 0.012), sightMat);
      frontSight.position.set(0, 0.098, -0.30);
      gun.add(frontSight);

      const frontSightEarL = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.015, 0.012), darkMat);
      frontSightEarL.position.set(-0.01, 0.095, -0.30);
      gun.add(frontSightEarL);

      const frontSightEarR = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.015, 0.012), darkMat);
      frontSightEarR.position.set(0.01, 0.095, -0.30);
      gun.add(frontSightEarR);

      // Magazine — kept proportional to the slide. At the original size it
      // read as an oversized brick once the whole rig was scaled up.
      const mag = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.055, 0.075), darkMat);
      mag.position.set(0, -0.075, 0.045);
      gun.add(mag);
      this.viewModelMagazine = mag;
      this.viewModelMagazineRest = mag.position.clone();

      // Mag base plate
      const magPlate = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.012, 0.080), accentMat);
      magPlate.position.set(0, -0.105, 0.045);
      gun.add(magPlate);

      // Ejection port
      const eject = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.012, 0.07),
        new THREE.MeshBasicMaterial({ color: 0x000000 }));
      eject.position.set(0.032, 0.05, -0.08);
      gun.add(eject);

      // Muzzle flash light
      const muzzle = new THREE.PointLight(0xffdd88, 0, 5);
      muzzle.position.set(0, 0.04, -0.44);
      gun.add(muzzle);
      this.weaponMuzzleLight = muzzle;

      // Position the gun in the right hand
      gun.position.set(0.09, -0.15, -0.52);
      vm.add(gun);

      const shotModel=new THREE.Group();
      const shotMetal=new THREE.MeshLambertMaterial({color:0x333941,flatShading:true});
      const shotWood=new THREE.MeshLambertMaterial({color:0x563c28,flatShading:true});
      const receiver=new THREE.Mesh(new THREE.BoxGeometry(0.105,0.1,0.32),shotMetal);receiver.position.z=-0.08;shotModel.add(receiver);
      const shotgunBarrel=new THREE.Mesh(new THREE.CylinderGeometry(0.035,0.035,0.72,8),shotMetal);shotgunBarrel.rotation.x=Math.PI/2;shotgunBarrel.position.set(0,0.035,-0.55);shotModel.add(shotgunBarrel);
      const magazineTube=new THREE.Mesh(new THREE.CylinderGeometry(0.025,0.025,0.58,7),shotMetal);magazineTube.rotation.x=Math.PI/2;magazineTube.position.set(0,-0.045,-0.5);shotModel.add(magazineTube);
      const stock=new THREE.Mesh(new THREE.BoxGeometry(0.1,0.14,0.38),shotWood);stock.position.set(0,-0.005,0.24);shotModel.add(stock);
      const pump=new THREE.Mesh(new THREE.BoxGeometry(0.12,0.09,0.2),shotWood);pump.position.set(0,-0.035,-0.34);shotModel.add(pump);
      this.viewModelShotgunPump={mesh:pump,rest:pump.position.clone()};
      shotModel.position.copy(gun.position).add(new THREE.Vector3(0,-0.035,0.02));shotModel.rotation.x=-0.04;vm.add(shotModel);shotModel.visible=false;
      this.viewModelShotgun=shotModel;

      // Spare magazine for the first-person reload: it rises into the grip
      // during the insert phase, while the old magazine drops from view.
      const reloadMag = new THREE.Mesh(new THREE.BoxGeometry(0.048,0.055,0.075),darkMat);
      reloadMag.position.copy(gun.position).add(mag.position);
      vm.add(reloadMag);
      reloadMag.visible = false;
      this.viewModelReloadMagazine = reloadMag;

      // Attach the whole viewmodel to the camera
      this.camera.add(vm);
      this.viewModel = vm;
      this.viewModelGun = gun;

      // Store the rest pose so animations can offset from it.
      // The rig is pushed out in front of the camera (see animateViewModel) so
      // the arms are never inside the near plane.
      vm.position.set(0.0, -0.16, -0.42);
      this.viewModelDistance = 0.34;
      // Arms and weapon rendered 25% larger than the raw box geometry.
      this.viewModelScale = 1.25;
      vm.scale.setScalar(this.viewModelScale);

      this.viewModelRest = {
        pos: vm.position.clone(),
        rot: vm.rotation.clone(),
        gunPos: gun.position.clone(),
        gunRot: gun.rotation.clone(),
      };

      // Animation state for the viewmodel
      this.viewModelAnim = {
        bobTime: 0,
        recoil: 0,        // 0..1, decays after each shot
        recoilKick: 0,
        swayX: 0,
        swayY: 0,
        drawTime: 0,      // 0..1, plays when the weapon is raised
      };

      vm.visible = false;

      // A dedicated camera-space pair of hands plays the shove in first
      // person while the firearm drops out of view for the short animation.
      const pushHands=new THREE.Group();pushHands.name='firstPersonPushHands';
      const skin=new THREE.MeshLambertMaterial({color:0xc99772,flatShading:true});
      const sleeve=new THREE.MeshLambertMaterial({color:0x354b52,flatShading:true});
      [-1,1].forEach(function(side){
        const forearm=new THREE.Mesh(new THREE.BoxGeometry(0.13,0.34,0.15),sleeve);
        forearm.position.set(side*0.23,-0.34,-0.04);forearm.rotation.x=-0.72;pushHands.add(forearm);
        const wrist=new THREE.Mesh(new THREE.BoxGeometry(0.12,0.13,0.13),skin);
        wrist.position.set(side*0.23,-0.19,-0.2);pushHands.add(wrist);
        const palm=new THREE.Mesh(new THREE.BoxGeometry(0.19,0.15,0.1),skin);
        palm.position.set(side*0.23,-0.17,-0.28);pushHands.add(palm);
        for(let f=0;f<4;f++){
          const finger=new THREE.Mesh(new THREE.BoxGeometry(0.035,0.12,0.065),skin);
          finger.position.set(side*0.23+(f-1.5)*0.042,-0.12,-0.35);pushHands.add(finger);
        }
      });
      pushHands.position.set(0,-0.08,-0.48);pushHands.visible=false;this.camera.add(pushHands);this.pushViewModel=pushHands;
      const knifeRig=new THREE.Group();knifeRig.name='firstPersonKnife';
      const kSkin=new THREE.MeshLambertMaterial({color:0xc99772,flatShading:true}),kSleeve=new THREE.MeshLambertMaterial({color:0x354b52,flatShading:true}),kSteel=new THREE.MeshLambertMaterial({color:0xbac2c0,flatShading:true}),kGrip=new THREE.MeshLambertMaterial({color:0x403329,flatShading:true});
      const sleeveArm=new THREE.Mesh(new THREE.BoxGeometry(0.16,0.42,0.17),kSleeve);sleeveArm.position.set(0.22,-0.31,-0.1);sleeveArm.rotation.x=-0.88;knifeRig.add(sleeveArm);
      const hand=new THREE.Mesh(new THREE.BoxGeometry(0.15,0.15,0.14),kSkin);hand.position.set(0.2,-0.12,-0.34);knifeRig.add(hand);
      const blade=new THREE.Mesh(new THREE.BoxGeometry(0.07,0.055,0.48),kSteel);blade.position.set(0.2,-0.08,-0.66);blade.rotation.x=-0.12;knifeRig.add(blade);
      const tip=new THREE.Mesh(new THREE.ConeGeometry(0.05,0.16,4),kSteel);tip.position.set(0.2,-0.08,-0.97);tip.rotation.x=-Math.PI/2;knifeRig.add(tip);
      const hilt=new THREE.Mesh(new THREE.BoxGeometry(0.09,0.09,0.22),kGrip);hilt.position.set(0.2,-0.09,-0.38);knifeRig.add(hilt);
      const guard=new THREE.Mesh(new THREE.BoxGeometry(0.22,0.045,0.07),kSteel);guard.position.set(0.2,-0.08,-0.48);knifeRig.add(guard);
      knifeRig.visible=false;knifeRig.position.set(0,-0.06,-0.5);this.camera.add(knifeRig);this.knifeViewModel=knifeRig;
    },

    /**
     * Animate the first-person viewmodel: idle sway, walk bob, recoil and
     * a draw (raise) animation when the weapon comes up.
     * Improved with slide animation, smoother recoil, and better draw.
     */
    animateViewModel: function(deltaTime) {
      const vm = this.viewModel;
      if (!vm || !vm.visible) return;

      const a = this.viewModelAnim;
      const rest = this.viewModelRest;

      // --- Draw animation: the weapon rises into view when aiming starts ---
      a.drawTime = Math.min(a.drawTime + deltaTime * 4, 1);
      const draw = 1 - Math.pow(1 - a.drawTime, 4);   // smoother ease-out

      // --- Walk bob: the viewmodel bounces while moving ---
      let bobX = 0, bobY = 0;
      if (this.isMoving) {
        a.bobTime += deltaTime * (this.isRunning ? 12 : 8);
        const amp = this.isRunning ? 0.022 : 0.012;
        bobX = Math.sin(a.bobTime) * amp;
        bobY = Math.abs(Math.cos(a.bobTime)) * amp;
      } else {
        // Idle breathing sway
        a.bobTime += deltaTime * 1.5;
        bobX = Math.sin(a.bobTime * 0.7) * 0.004;
        bobY = Math.sin(a.bobTime) * 0.003;
      }

      // --- Mouse sway: the weapon lags slightly behind the view ---
      a.swayX += (-this.mouse.dx * 0.0004 - a.swayX) * Math.min(deltaTime * 10, 1);
      a.swayY += (-this.mouse.dy * 0.0004 - a.swayY) * Math.min(deltaTime * 10, 1);

      // --- Recoil: kicks back and up, then settles ---
      if (a.recoil > 0) {
        a.recoil = Math.max(0, a.recoil - deltaTime * 5);
      }
      const recoilEase = a.recoil * a.recoil;   // fast falloff
      const recoilBack = recoilEase * 0.07;     // push toward the camera
      const recoilUp = recoilEase * 0.06;       // muzzle rise
      const recoilRot = recoilEase * 0.4;       // barrel tips up

      const reloadPhase = this.isReloading
        ? Math.max(0,Math.min(1,(this.reloadDuration-this.reloadTimer)/this.reloadDuration)) : 0;
      const reloadDip = this.isReloading ? 0.13 + Math.sin(reloadPhase*Math.PI)*0.055 : 0;

      // --- Slide animation: the slide kicks back on shot, then returns ---
      if (a.recoil > 0.5) {
        a.slideBack = (a.recoil - 0.5) * 2 * 0.03; // slide moves back
      } else {
        a.slideBack = Math.max(0, (a.slideBack || 0) - deltaTime * 0.1);
      }

      // --- Apply everything ---
      // Draw offset: start low and rise to the rest pose
      const drawDrop = (1 - draw) * 0.3;
      const drawRot = (1 - draw) * 0.5; // tilt while drawing

      // The viewmodel is parented to the camera, so its position is in camera
      // space: -Z is forward. Without a forward offset the arms sit exactly at
      // the camera origin (0.004 units away), which pushes them inside the near
      // plane and blows them up into the giant distorted shapes that covered
      // the screen. Push the whole rig out in front of the eye and down-right
      // into a natural weapon-ready position.
      vm.position.x = rest.pos.x + bobX + a.swayX;
      vm.position.y = rest.pos.y + bobY + a.swayY - drawDrop + recoilUp - reloadDip;
      // viewModelDistance is in world units, so it is applied outside the
      // scale (otherwise scaling the rig would also push it away from camera).
      vm.position.z = rest.pos.z + recoilBack - this.viewModelDistance;

      vm.rotation.x = rest.rot.x + recoilRot + drawRot + (this.isReloading ? 0.28 : 0);
      vm.rotation.y = rest.rot.y + a.swayX * 2;
      vm.rotation.z = rest.rot.z + bobX * 1.5;

      // Animate the gun slide (visual feedback on shot)
      if (this.viewModelGun && a.slideBack > 0) {
        this.viewModelGun.position.z = rest.gunPos.z - a.slideBack;
      } else if (this.viewModelGun) {
        this.viewModelGun.position.z = rest.gunPos.z;
      }
      if (this.viewModelMagazine && this.activeWeapon !== 'shotgun') {
        const inserting = this.isReloading && reloadPhase >= 0.27 && reloadPhase < 0.63;
        this.viewModelMagazine.visible = this.activeWeapon !== 'shotgun' && (!this.isReloading || reloadPhase < 0.27 || reloadPhase >= 0.63);
        this.viewModelMagazine.position.copy(this.viewModelMagazineRest);
        if (inserting && this.viewModelReloadMagazine) {
          this.viewModelReloadMagazine.visible = true;
          const insert = (reloadPhase - 0.27) / 0.36;
          this.viewModelReloadMagazine.position.y = this.viewModelMagazineRest.y + this.viewModelGun.position.y - 0.2 + insert * 0.2;
        } else if (this.viewModelReloadMagazine) {
          this.viewModelReloadMagazine.visible = false;
        }
      }
      if(this.viewModelShotgunPump){
        if(this.shotgunPumpTimer>0){
          this.shotgunPumpTimer=Math.max(0,this.shotgunPumpTimer-deltaTime);
          const phase=1-this.shotgunPumpTimer/0.34;
          this.viewModelShotgunPump.mesh.position.z=this.viewModelShotgunPump.rest.z-Math.sin(Math.min(1,phase)*Math.PI)*0.18;
        }else this.viewModelShotgunPump.mesh.position.copy(this.viewModelShotgunPump.rest);
      }
    },

    animatePushViewModel: function(){
      const rig=this.pushViewModel;if(!rig)return;
      const active=this.cameraMode==='first'&&this.isShoving&&this.isMeleeing&&!this.isStomping&&this.meleeTimer>0;
      rig.visible=active;
      if(!active){rig.position.set(0,-0.08,-0.48);rig.rotation.set(0,0,0);return;}
      const phase=Math.max(0,Math.min(1,1-(this.meleeTimer||0)/0.42));
      const thrust=Math.sin(phase*Math.PI);
      rig.position.set(0,-0.08+0.035*thrust,-0.48-0.38*thrust);
      rig.rotation.x=-0.12-0.2*thrust;
      rig.rotation.z=Math.sin(phase*Math.PI*2)*0.035;
    },

    animateKnifeViewModel:function(){
      const rig=this.knifeViewModel;if(!rig)return;const active=this.cameraMode==='first'&&this.isKnifeAttacking&&this.hasKnife;rig.visible=active;if(!active)return;
      const t=Math.max(0,Math.min(1,1-(this.meleeTimer||0)/0.5));const swing=Math.sin(Math.min(1,t*1.55)*Math.PI);const recover=Math.max(0,(t-0.62)/0.38);
      rig.position.set(0.04+0.1*swing,-0.06-0.12*swing+0.035*recover,-0.5-0.34*swing+0.18*recover);
      rig.rotation.set(-0.16-0.38*swing,0.08*Math.sin(t*Math.PI),-0.22+0.48*swing);
    },

    /**
     * Trigger the recoil animation (called when a shot is fired)
     */
    triggerViewModelRecoil: function() {
      if (!this.viewModelAnim) return;
      this.viewModelAnim.recoil = 1;
    },

    /**
     * Reset the draw animation so it replays the next time the weapon is raised
     */
    resetViewModelDraw: function() {
      if (!this.viewModelAnim) return;
      this.viewModelAnim.drawTime = 0;
    },

    /**
     * Animate the third-person weapon (the gun in the character's hand).
     * Mirrors the first-person viewmodel: draw, walk bob, sway and recoil.
     * Improved with slide animation and smoother recoil.
     */
    animatePlayerWeapon: function(deltaTime) {
      const gun = this.playerWeapon;
      if (!gun || !gun.visible) return;

      const a = this.playerWeaponAnim;
      const rest = this.playerWeaponRest;
      if (!a || !rest) return;

      // Draw animation
      a.drawTime = Math.min(a.drawTime + deltaTime * 4, 1);
      const draw = 1 - Math.pow(1 - a.drawTime, 4);

      // Walk bob
      let bobX = 0, bobY = 0;
      if (this.isMoving) {
        a.bobTime += deltaTime * (this.isRunning ? 12 : 8);
        const amp = this.isRunning ? 0.02 : 0.01;
        bobX = Math.sin(a.bobTime) * amp;
        bobY = Math.abs(Math.cos(a.bobTime)) * amp;
      } else {
        a.bobTime += deltaTime * 1.5;
        bobX = Math.sin(a.bobTime * 0.7) * 0.004;
        bobY = Math.sin(a.bobTime) * 0.003;
      }

      // Mouse sway
      a.swayX += (-this.mouse.dx * 0.0003 - a.swayX) * Math.min(deltaTime * 10, 1);
      a.swayY += (-this.mouse.dy * 0.0003 - a.swayY) * Math.min(deltaTime * 10, 1);

      // Recoil: the gun kicks straight back and tips up slightly, then settles.
      // It must NOT swing the barrel away from the aim direction.
      if (a.recoil > 0) {
        a.recoil = Math.max(0, a.recoil - deltaTime * 5);
      }
      const recoilEase = a.recoil * a.recoil;
      const recoilBack = recoilEase * 0.06;    // push toward the shoulder
      const recoilUp = recoilEase * 0.025;     // slight muzzle rise
      const recoilRot = recoilEase * 0.22;     // barrel tips UP (gun is rotated -1.5)

      // Slide animation (visual feedback on shot)
      if (a.recoil > 0.5) {
        a.slideBack = (a.recoil - 0.5) * 2 * 0.025;
      } else {
        a.slideBack = Math.max(0, (a.slideBack || 0) - deltaTime * 0.08);
      }

      // Draw offset
      const drawDrop = (1 - draw) * 0.18;
      const drawRot = (1 - draw) * 0.4;

      gun.position.x = rest.pos.x + bobX + a.swayX;
      gun.position.y = rest.pos.y + bobY + a.swayY - drawDrop + recoilUp;
      gun.position.z = rest.pos.z + recoilBack - a.slideBack;

      gun.rotation.x = rest.rot.x + recoilRot + drawRot;
      gun.rotation.y = rest.rot.y + a.swayX * 2;
      gun.rotation.z = rest.rot.z + bobX * 1.5;
    },

    /**
     * Trigger the third-person weapon recoil (called when a shot is fired)
     */
    triggerPlayerWeaponRecoil: function() {
      if (!this.playerWeaponAnim) return;
      this.playerWeaponAnim.recoil = 1;
    },

    /**
     * Show or hide the player's weapon and body depending on camera mode.
     *
     * In first person the body is rendered FULLY TRANSPARENT rather than
     * hidden. Hiding it outright made the viewmodel arms float with nothing
     * behind them; making it invisible-but-present keeps the pose coherent.
     * Only the camera-mounted viewmodel (arms + gun) is drawn opaque, so the
     * hands that actually hold the weapon are the only ones you see.
     *
     * The humanoid is assembled from ~190 separate meshes, many of which hang
     * directly on the player's root Group outside any bone, so the body's
     * materials are swapped wholesale instead of walking a bone list.
     */
    updateWeaponVisibility: function() {
      const firstPerson = this.cameraMode === 'first';
      const aiming = !!(this.isAiming || this.isAttacking || this.attackCooldown > 0);
      const shoving=!!this.isShoving;
      const knifeActive=!!this.isKnifeAttacking;
      if(this.knifeSheathMeshes)this.knifeSheathMeshes.forEach(function(m){m.visible=!!this.hasKnife&&!this.isKnifeAttacking;}.bind(this));
      if(this.thirdPersonKnife)this.thirdPersonKnife.visible=!!this.hasKnife&&!firstPerson&&this.isKnifeAttacking;

      if (this._visCache && this._visCache.firstPerson === firstPerson &&
          this._visCache.aiming === aiming && this._visCache.shoving===shoving && this._visCache.knifeActive===knifeActive) {
        return;
      }
      this._visCache = { firstPerson: firstPerson, aiming: aiming, shoving:shoving, knifeActive:knifeActive };

      // --- Collect (once) every material used by the player's body ---
      if (!this._bodyMaterials) {
        const mats = [];
        const seen = [];
        this.player.traverse(function(o) {
          if (!o.isMesh || !o.material) return;
          const list = Array.isArray(o.material) ? o.material : [o.material];
          for (let i = 0; i < list.length; i++) {
            const m = list[i];
            if (!m || seen.indexOf(m) !== -1) continue;
            seen.push(m);
            // Remember the original state so third person can be restored
            // exactly, even if a material is shared with other objects.
            mats.push({
              material: m,
              transparent: m.transparent,
              opacity: m.opacity,
              depthWrite: m.depthWrite,
              visible: m.visible,
            });
          }
        });
        this._bodyMaterials = mats;
      }

      if (firstPerson) {
        // Body: fully transparent and never written to the depth buffer, so it
        // can't occlude the viewmodel or the world.
        for (let i = 0; i < this._bodyMaterials.length; i++) {
          const e = this._bodyMaterials[i];
          e.material.transparent = true;
          e.material.opacity = 0;
          e.material.depthWrite = false;
          e.material.needsUpdate = true;
        }
        // The body-mounted third-person weapon is part of that same body and
        // must not appear as a second gun in view.
        if (this.playerWeapon) this.playerWeapon.visible = false;
        if (this.playerShotgun) this.playerShotgun.visible = false;
        if (this.viewModel) this.viewModel.visible = aiming && !shoving && !knifeActive;
        if(this.knifeViewModel)this.knifeViewModel.visible=knifeActive&&this.hasKnife;
      } else {
        // Third person: restore the body exactly as it was built.
        for (let i = 0; i < this._bodyMaterials.length; i++) {
          const e = this._bodyMaterials[i];
          e.material.transparent = e.transparent;
          e.material.opacity = e.opacity;
          e.material.depthWrite = e.depthWrite;
          e.material.needsUpdate = true;
        }
        if (this.viewModel) this.viewModel.visible = false;
        if(this.knifeViewModel)this.knifeViewModel.visible=false;
        if (this.playerWeapon) this.playerWeapon.visible = aiming && !knifeActive && this.activeWeapon !== 'shotgun';
        if (this.playerShotgun) this.playerShotgun.visible = aiming && !knifeActive && this.activeWeapon === 'shotgun';
      }
    },

    /**
     * Create player character
     */
    createPlayer: function() {
      this.hasKnife=false;this.isKnifeAttacking=false;this.isShoving=false;this.isMeleeing=false;this.isStomping=false;this.meleeTimer=0;
      this.player = PSXCharacter.createHumanoid({
        name: 'player',
        skinColor: 0xdeb887,
        shirtColor: 0x3a4a5a,
        pantsColor: 0x2a2a34,
        hairColor: 0x2a1a0a,
        vestColor: 0x252530,
        scale: 1.0,
      });

      // --- Tactical gear on the player ---
      const bones = this.player.userData.bones;
      const gearDark = new THREE.MeshLambertMaterial({ color: 0x1a1a20, flatShading: true });
      const gearStrap = new THREE.MeshLambertMaterial({ color: 0x2a2a30, flatShading: true });
      const gearMetal = new THREE.MeshLambertMaterial({ color: 0x666670, flatShading: true });

      // Shoulder holster strap (diagonal across the chest)
      const holsterStrap = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.42, 0.02), gearStrap);
      holsterStrap.position.set(0.02, 1.24, 0.135);
      holsterStrap.rotation.z = 0.45;
      this.player.add(holsterStrap);

      // Hip holster (right side)
      const holster = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.2, 0.07), gearDark);
      holster.position.set(0.2, 0.78, 0.02);
      this.player.add(holster);
      const holsterFlap = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.05, 0.08), gearStrap);
      holsterFlap.position.set(0.2, 0.87, 0.02);
      this.player.add(holsterFlap);

      // Combat knife on the left hip
      const knifeSheath = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.22, 0.05), gearDark);
      knifeSheath.position.set(-0.2, 0.76, 0.02);
      knifeSheath.rotation.z = -0.1;
      knifeSheath.visible=false;this.player.add(knifeSheath);
      const knifeHandle = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.09, 0.035), gearDark);
      knifeHandle.position.set(-0.2, 0.9, 0.02);knifeHandle.visible=false;
      this.player.add(knifeHandle);
      const knifeGuard = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.015, 0.04), gearMetal);
      knifeGuard.position.set(-0.2, 0.855, 0.02);knifeGuard.visible=false;
      this.player.add(knifeGuard);
      this.knifeSheathMeshes=[knifeSheath,knifeHandle,knifeGuard];
      const rightHand=bones&&bones.rightHand;
      if(rightHand){const handKnife=new THREE.Group();const blade=new THREE.Mesh(new THREE.BoxGeometry(0.055,0.055,0.38),new THREE.MeshLambertMaterial({color:0xb9c0bd,flatShading:true}));blade.position.z=-0.23;handKnife.add(blade);const handle=new THREE.Mesh(new THREE.BoxGeometry(0.08,0.08,0.17),new THREE.MeshLambertMaterial({color:0x403329,flatShading:true}));handle.position.z=0.02;handKnife.add(handle);handKnife.position.set(0,-0.01,0.12);handKnife.visible=false;rightHand.add(handKnife);this.thirdPersonKnife=handKnife;}

      // Small backpack
      const backpack = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.34, 0.14), gearDark);
      backpack.position.set(0, 1.22, -0.18);
      this.player.add(backpack);
      const backpackStrapL = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.3, 0.02), gearStrap);
      backpackStrapL.position.set(-0.12, 1.3, -0.1);
      backpackStrapL.rotation.x = 0.2;
      this.player.add(backpackStrapL);
      const backpackStrapR = backpackStrapL.clone();
      backpackStrapR.position.x = 0.12;
      this.player.add(backpackStrapR);

      // Radio on the chest strap
      const radio = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.09, 0.03), gearDark);
      radio.position.set(-0.14, 1.32, 0.13);
      this.player.add(radio);
      const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.12, 4), gearMetal);
      antenna.position.set(-0.14, 1.42, 0.13);
      this.player.add(antenna);

      // Flashlight mounted on the left shoulder strap
      const flashMount = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.1, 6), gearMetal);
      flashMount.position.set(-0.18, 1.36, 0.12);
      flashMount.rotation.x = Math.PI / 2;
      this.player.add(flashMount);

      // --- Player face detail (scars, stubble) ---
      const headBone = bones.head;
      if (headBone) {
        const scarMat = new THREE.MeshLambertMaterial({ color: 0xb07060, flatShading: true });
        const stubbleMat = new THREE.MeshLambertMaterial({ color: 0x3a3028, flatShading: true });

        // Cheek scar (diagonal)
        const cheekScar = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.06, 0.01), scarMat);
        cheekScar.position.set(0.08, 0.16, 0.125);
        cheekScar.rotation.z = 0.4;
        headBone.add(cheekScar);

        // Stubble along the jaw
        const stubble = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.03, 0.02), stubbleMat);
        stubble.position.set(0, 0.06, 0.11);
        headBone.add(stubble);

        // Eyebrow scar (small nick)
        const browScar = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.015, 0.01), scarMat);
        browScar.position.set(-0.055, 0.245, 0.125);
        headBone.add(browScar);
      }

      // --- Extra tactical gear ---
      // Ammo pouches on the belt
      const pouchMat = new THREE.MeshLambertMaterial({ color: 0x2a2a20, flatShading: true });
      for (let i = 0; i < 3; i++) {
        const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.09, 0.05), pouchMat);
        pouch.position.set(-0.12 + i * 0.12, 0.82, 0.13);
        this.player.add(pouch);
      }

      // Grenade on the chest (right side)
      const grenadeMat = new THREE.MeshLambertMaterial({ color: 0x3a4a2a, flatShading: true });
      const grenade = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.08, 6), grenadeMat);
      grenade.position.set(0.16, 1.28, 0.13);
      this.player.add(grenade);
      const grenadeTop = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.02, 0.03), gearMetal);
      grenadeTop.position.set(0.16, 1.33, 0.13);
      this.player.add(grenadeTop);

      // Knee pads
      const kneePadMat = new THREE.MeshLambertMaterial({ color: 0x1a1a1a, flatShading: true });
      const leftKneePad = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.09, 0.06), kneePadMat);
      leftKneePad.position.set(0, 0.02, 0.06);
      if (bones.leftKnee) bones.leftKnee.add(leftKneePad);
      const rightKneePad = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.09, 0.06), kneePadMat);
      rightKneePad.position.set(0, 0.02, 0.06);
      if (bones.rightKnee) bones.rightKnee.add(rightKneePad);

      // Elbow pads
      const leftElbowPad = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.07, 0.05), kneePadMat);
      leftElbowPad.position.set(0, 0, 0.05);
      if (bones.leftElbow) bones.leftElbow.add(leftElbowPad);
      const rightElbowPad = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.07, 0.05), kneePadMat);
      rightElbowPad.position.set(0, 0, 0.05);
      if (bones.rightElbow) bones.rightElbow.add(rightElbowPad);

      this.player.position.set(0, 0, 0);
      this.scene.add(this.player);

      // Collect the head/face detail meshes so they can be hidden in first
      // person (otherwise the nose and jaw poke into the camera view).
      this.playerFaceParts = [];
      const self = this;
      this.player.children.forEach(function(child) {
        if (!child.isMesh) return;
        // Face details sit high on the body (head, jaw, nose, ears, hair, eyes)
        if (child.position.y > 1.45) {
          self.playerFaceParts.push(child);
        }
      });

      // Add flashlight
      //
      // The player's model faces +Z (see the melee raycast: forward is
      // (0,0,1) rotated by the player quaternion), so the beam target must sit
      // at POSITIVE local Z. It used to be at -5, which pointed the spot
      // straight out of the character's back — exactly the "light behind me"
      // bug. The light is mounted on the left shoulder and aimed slightly down.
      const flashlight = new THREE.SpotLight(0xffffcc, 1.5, 22, Math.PI / 5, 0.45, 1.2);
      flashlight.position.set(-0.2, 1.42, 0.05);
      flashlight.target.position.set(-0.2, 0.9, 9);
      this.player.add(flashlight);
      this.player.add(flashlight.target);
      this.flashlight = flashlight;
      this.flashlightOn = true;

      // A dim fill so the immediate surroundings are never pitch black even
      // with the torch off — the classic RE "always slightly visible" look.
      const fill = new THREE.PointLight(0x8899bb, 0.35, 5, 2);
      fill.position.set(0, 1.5, 0);
      this.player.add(fill);
      this.playerFillLight = fill;

      // A soft light attached to the player so the character is always readable,
      // the way survival-horror games keep the protagonist lit even in the dark.
      const playerLight = new THREE.PointLight(0xaabbdd, 1.1, 6, 2);
      playerLight.position.set(0, 1.6, 0);
      this.player.add(playerLight);
      this.playerLight = playerLight;

      // Weapon: a simple low-poly pistol held in the right hand.
      // Hidden while idle, shown when aiming or shooting.
      this.createPlayerWeapon();

      // First-person viewmodel (arms + gun attached to the camera)
      this.createViewModel();
    },

    /**
     * Setup UI
     *
     * NOTE: PSXUI (js/game/psx-ui.js) owns the HUD, crosshair, messages and
     * damage overlay. This module used to create a SECOND overlapping set of
     * the same elements (#psx-health, #psx-crosshair, #psx-message,
     * #psx-damage-overlay), which produced a duplicate crosshair, a stale
     * health readout and messages rendered in the wrong place. Only the
     * container reference is kept here.
     */
    setupUI: function() {
      const ui = document.createElement('div');
      ui.id = 'psx-ui';
      ui.style.display = 'none';   // superseded by the PSXUI HUD
      document.body.appendChild(ui);
      this.ui = ui;
    },

    /**
     * Setup day/night cycle
     */
    setupDayNight: function() {
      this.dayNightCycle = true;
      this.timeOfDay = 0.8; // Start at night
    },

    /**
     * Update day/night cycle
     */
    updateDayNight: function(deltaTime) {
      if (!this.dayNightCycle) return;

      this.timeOfDay = (this.timeOfDay + deltaTime / 480) % 1; // full cycle: eight real-time minutes

      // Calculate sun position
      const sunAngle = this.timeOfDay * Math.PI * 2 - Math.PI / 2;
      const sunHeight = Math.sin(sunAngle);

      // Update ambient light
      const ambientIntensity = 0.1 + Math.max(0, sunHeight) * 0.4;

      // Update fog color based on time.
      // Reuse a single Color instance instead of allocating two per frame.
      if (!this._fogColorCache) this._fogColorCache = new THREE.Color();
      const fogColor = this._fogColorCache;
      if (sunHeight > 0) {
        fogColor.setHSL(0.65, 0.2, 0.15 + sunHeight * 0.2);
      } else {
        fogColor.setHSL(0.7, 0.3, 0.05);
      }

      // Apply to the scene's lights when they exist
      if (this.scene) {
        if (this.scene.fog) {
          this.scene.fog.color.copy(fogColor);
        }
      }

      this._dayNightAmbientIntensity = ambientIntensity;
    },

    /**
     * Game loop
     */
    gameLoop: function() {
      if (!this.isPlaying) return;

      const self = this;
      const deltaTime = Math.min(this.renderer.clock.getDelta(), 0.1);

      if (!this.isPaused) {
        this.update(deltaTime);
      }

      this.renderer.render();
      requestAnimationFrame(function() { self.gameLoop(); });
    },

    /**
     * Update game state
     */
    update: function(deltaTime) {
      this.gameTime += deltaTime;
      this.updateZombieGrab(deltaTime);

      // Window vaulting is a short, eased hop through a real wall opening.
      this.updateWindowVault(deltaTime);

      // Update player movement
      this.updatePlayerMovement(deltaTime);

      // Update enhanced player systems (jump, dodge, stamina, reload, melee)
      this.updateJump(deltaTime);
      this.updateDodge(deltaTime);
      this.updateStamina(deltaTime);
      this.updateReload(deltaTime);
      this.updateMelee(deltaTime);
      this.updateHealthRegen(deltaTime);
      this.updateSurvivalEffects(deltaTime);
      this.updateWeaponSway(deltaTime);

      // Combo timer
      if (this.comboTimer > 0) {
        this.comboTimer -= deltaTime;
        if (this.comboTimer <= 0) this.combo = 0;
      }

      // Drive the player's skeletal animation (walk / run / aim / interact ...)
      // first, because PSXCharacter.animate() / resetPose() can reset limb visibility.
      if (this.player) {
        PSXCharacter.animate(this.player, deltaTime);
      }

      // Apply visibility AFTER skeletal animation so the body's arms cannot
      // reappear over the camera-mounted first-person arms.
      this.updateWeaponVisibility();

      // Animate the first-person viewmodel (bob, sway, recoil, draw)
      this.animateViewModel(deltaTime);
      this.animatePushViewModel();
      this.animateKnifeViewModel();

      // Animate the third-person weapon the same way
      this.animatePlayerWeapon(deltaTime);

      // Update camera
      this.updateCamera(deltaTime);

      // Keep the torch beam aimed where the player looks
      this.updateFlashlight();

      // Update interactions
      this.updateInteractions();

      // Update day/night
      this.updateDayNight(deltaTime);

      // Update scene manager
      this.sceneManager.update(deltaTime, this.player.position);

      // Update footstep sounds
      this.updateFootsteps(deltaTime);

      // Update attack
      this.updateAttack(deltaTime);

      // Update particle effects (blood, sparks, muzzle flash)
      this.updateParticles(deltaTime);

      // Update damage flash
      if (this.damageFlash > 0) {
        this.damageFlash -= deltaTime * 3;
        this.updateDamageOverlay();
      }

      // Invulnerability timer
      if (this.invulnerable > 0) {
        this.invulnerable -= deltaTime;
      }

      // One-shot animation timers
      if (this.interactAnimTimer > 0) this.interactAnimTimer -= deltaTime;
      if (this.pickupAnimTimer > 0) this.pickupAnimTimer -= deltaTime;

      // Weapon muzzle flash decay
      if (this.weaponMuzzleFlashTimer > 0) {
        this.weaponMuzzleFlashTimer -= deltaTime;
        if (this.weaponMuzzleFlashTimer <= 0 && this.weaponMuzzleLight) {
          this.weaponMuzzleLight.intensity = 0;
        }
      }

      // Camera shake decay
      if (this.cameraShake > 0) {
        this.cameraShake -= deltaTime * 2;
        if (this.cameraShake < 0) this.cameraShake = 0;
      }

      // Update UI
      this.updateUI();

      // Update audio listener
      PSXAudio.updateListener(this.player.position, this.camera.getWorldDirection(new THREE.Vector3()));
    },

    /**
     * Update player movement
     */
    updatePlayerMovement: function(deltaTime) {
      if (!this.player) return;
      if (this.capturedByZombie) return;
      if (this.windowVault) return;
      if(this.isShoving){PSXCharacter.setAnimation(this.player,'push',1.05,0.05);return;}

      // While dodging, the dodge system drives the movement
      if (this.isDodging) return;

      // Tank controls: W/S walk forward/back along the character's facing,
      // A/D rotate the character. This is the classic Resident Evil scheme.
      if (this.gameMode === 'tank') {
        this.updateTankMovement(deltaTime);
        return;
      }

      const moveDir = new THREE.Vector3();
      const isRunning = this.keys['ShiftLeft'] || this.keys['ShiftRight'];
      let speed = isRunning ? this.runSpeed : this.moveSpeed;
      if(this.adrenalineTimer>0)speed*=1.35;
      if(this.survivalEnabled!==false&&this.hunger<20)speed*=0.86;
      if(this.survivalEnabled!==false&&this.hydration<20)speed*=0.78;
      if(this.infectionEnabled!==false&&this.infected&&(this.infectionLevel||0)>=75)speed*=0.82;

      // Crouching halves the movement speed
      if (this.isCrouching) speed *= 0.5;
      // Exhausted players move slower
      if (this.isExhausted) speed *= 0.7;

      // Get camera forward direction
      const camForward = new THREE.Vector3();
      this.camera.getWorldDirection(camForward);
      camForward.y = 0;
      camForward.normalize();

      const camRight = new THREE.Vector3();
      camRight.crossVectors(camForward, new THREE.Vector3(0, 1, 0));

      // Movement input
      if (this.keys['KeyW'] || this.keys['ArrowUp']) moveDir.add(camForward);
      if (this.keys['KeyS'] || this.keys['ArrowDown']) moveDir.sub(camForward);
      if (this.keys['KeyA'] || this.keys['ArrowLeft']) moveDir.sub(camRight);
      if (this.keys['KeyD'] || this.keys['ArrowRight']) moveDir.add(camRight);

      this.isMoving = moveDir.length() > 0;
      this.isRunning = isRunning && this.isMoving && !this.isCrouching;

      if (this.isMoving) {
        moveDir.normalize();

        // Apply movement with smooth acceleration
        const newPos = this.player.position.clone().add(moveDir.multiplyScalar(speed * deltaTime));

        // Check collision
        if (!this.sceneManager.checkCollision(newPos, 0.5)) {
          this.player.position.copy(newPos);
        }

        if (this.isReloading) {
          PSXCharacter.setAnimation(this.player, 'reload', 1.0, 0.08);
        } else if (this.isAiming) {
          // While aiming the character always faces where the camera looks,
          // so strafing (A/D) and backing up (S) never turn the body away
          // from the aim direction - the shot always goes where you aim.
          this.player.rotation.y = Math.atan2(camForward.x, camForward.z);
          PSXCharacter.setAnimation(this.player, 'aim', 1.0);
        } else if (this.isCrouching) {
          // Crouch-walk: face movement direction, play the crouch pose
          this.player.rotation.y = Math.atan2(moveDir.x, moveDir.z);
          PSXCharacter.setAnimation(this.player, 'crouch', 1.0, 0.2);
        } else {
          // Otherwise face the movement direction with smooth turning
          const targetAngle = Math.atan2(moveDir.x, moveDir.z);
          const currentAngle = this.player.rotation.y;
          let angleDiff = targetAngle - currentAngle;
          // Normalize angle difference to [-PI, PI]
          while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
          while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
          // Smooth turn (faster when running)
          const turnSpeed = this.isRunning ? 12 : 8;
          this.player.rotation.y += angleDiff * Math.min(1, turnSpeed * deltaTime);
          PSXCharacter.setAnimation(this.player, this.isRunning ? 'run' : 'walk', this.isRunning ? 1.5 : 1.0);
        }
      } else {
        // Standing still: face the same way the camera looks, so the player
        // never ends up staring back into the lens.
        const targetAngle = Math.atan2(camForward.x, camForward.z);
        // Smooth turn to camera direction
        const currentAngle = this.player.rotation.y;
        let angleDiff = targetAngle - currentAngle;
        while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
        while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
        this.player.rotation.y += angleDiff * Math.min(1, 6 * deltaTime);

        // Priority: one-shot animations > crouch > aiming > idle
        if (this.isReloading) {
          PSXCharacter.setAnimation(this.player, 'reload', 1.0, 0.08);
        } else if (this.pickupAnimTimer > 0) {
          PSXCharacter.setAnimation(this.player, 'pickup', 1.0);
        } else if (this.interactAnimTimer > 0) {
          PSXCharacter.setAnimation(this.player, 'interact', 1.0);
        } else if (this.isCrouching) {
          PSXCharacter.setAnimation(this.player, 'crouch', 1.0, 0.2);
        } else if (this.isAiming) {
          PSXCharacter.setAnimation(this.player, 'aim', 1.0);
        } else {
          PSXCharacter.setAnimation(this.player, 'idle', 1.0);
        }
      }
    },

    /**
     * Jump physics (gravity + landing).
     *
     * Landing is resolved against the surface ACTUALLY UNDER THE FEET every
     * frame, not against the height the jump started from. Getting this wrong
     * is what made the player sink into a crate: while falling back down, the
     * old code kept applying `groundY_at_takeoff + jumpHeight`, so the feet
     * passed straight through the crate's top face and only snapped to the
     * surface once jumpHeight reached zero — by which time the body was
     * already inside the box.
     *
     * Crates, car roofs, dumpsters, benches, pallets, scaffolding and sandbags
     * are registered platforms, so you land ON them; walking off one starts a
     * real fall back to the street.
     */
    updateJump: function(deltaTime) {
      if (!this.player) return;
      const sm = this.sceneManager;
      const x = this.player.position.x;
      const z = this.player.position.z;

      // Highest surface at or below the feet (street = 0). The +0.05 lookahead
      // lets the landing test see the surface we are about to touch.
      const surface = sm.getGroundHeight
        ? sm.getGroundHeight(x, z, this.player.position.y + 0.05)
        : 0;

      if (!this.isJumping) {
        // Walked off a ledge: start falling instead of gliding down, so the
        // drop accelerates like a real fall.
        if (this.player.position.y > surface + 0.05) {
          this.isJumping = true;
          this.jumpVelocity = 0;
          this.jumpHeight = 0;
          return;
        }
        // Standing: settle onto whatever is under the feet (stepping up onto a
        // low crate, or dropping the last few centimetres onto the street).
        if (Math.abs(this.player.position.y - surface) > 0.01) {
          this.player.position.y += (surface - this.player.position.y) * Math.min(1, deltaTime * 18);
        }
        return;
      }

      const previousFeetY = this.player.position.y;
      this.jumpVelocity -= 12 * deltaTime; // gravity
      this.player.position.y += this.jumpVelocity * deltaTime;

      // Land on the surface under the feet. Recomputed every frame, so a crate
      // you drift over mid-jump catches you instead of swallowing you.
      const landingSurface = sm.getGroundHeight
        // Use the segment's starting height as the upper bound. If a frame
        // falls past a thin gate/step/platform, checking only the new height
        // misses its top and lets the player sink through it.
        ? sm.getGroundHeight(x, z, Math.max(previousFeetY, this.player.position.y) + 0.05)
        : 0;

      // Only land while descending — never while still rising.
      if (this.jumpVelocity < 0 && this.player.position.y <= landingSurface) {
        this.player.position.y = landingSurface;
        this.isJumping = false;
        this.jumpVelocity = 0;
        this.jumpHeight = 0;
        PSXAudio.playSound('footstep', { volume: 0.5 });
        // A hard landing from height shakes the camera a little.
        if (this.lastFallSpeed < -6) {
          this.cameraShake = Math.min(0.6, Math.abs(this.lastFallSpeed) * 0.05);
          PSXAudio.playSound('hit', { volume: 0.3 });
        }
        this.lastFallSpeed = 0;
        return;
      }

      this.lastFallSpeed = this.jumpVelocity;
    },

    /**
     * Dodge roll movement
     */
    updateDodge: function(deltaTime) {
      if (this.dodgeCooldown > 0) this.dodgeCooldown -= deltaTime;
      if (!this.isDodging) return;

      this.dodgeTimer -= deltaTime;

      // Move quickly in the dodge direction
      const dodgeSpeed = 8.0;
      const newPos = this.player.position.clone().add(
        this.dodgeDirection.clone().multiplyScalar(dodgeSpeed * deltaTime)
      );
      if (!this.sceneManager.checkCollision(newPos, 0.5)) {
        this.player.position.copy(newPos);
      }

      // Face the dodge direction
      this.player.rotation.y = Math.atan2(this.dodgeDirection.x, this.dodgeDirection.z);

      if (this.dodgeTimer <= 0) {
        this.isDodging = false;
        if (this.player) this.player.position.y = 0;
      }
    },

    /**
     * Stamina drain/regen
     */
    updateStamina: function(deltaTime) {
      if (this.isRunning && this.isMoving) {
        const strain=this.survivalEnabled===false?1:(this.hydration<20?1.45:1)*(this.hunger<20?1.2:1);
        this.stamina -= this.staminaDrainRate * strain * deltaTime;
      } else {
        const recovery=this.survivalEnabled===false?1:(this.hydration<20?0.55:1)*(this.hunger<20?0.72:1);
        this.stamina += this.staminaRegenRate * recovery * (this.energyDrinkTimer>0?2:1) * deltaTime;
      }

      this.stamina = Math.max(0, Math.min(this.maxStamina, this.stamina));

      // Exhaustion state
      if (this.stamina <= 0) {
        this.isExhausted = true;
      } else if (this.stamina > 30) {
        this.isExhausted = false;
      }
    },

    /**
     * Reload timer
     */
    updateReload: function(deltaTime) {
      if (!this.isReloading) return;

      this.reloadTimer -= deltaTime;
      if (this.reloadTimer <= 0) {
        this.isReloading = false;
        if (this.viewModelMagazine) this.viewModelMagazine.visible = true;
        if (this.viewModelReloadMagazine) this.viewModelReloadMagazine.visible = false;
        if(this.activeWeapon==='shotgun'){
          const needed=this.shotgunMagSize-this.shotgunMagazine,load=Math.min(needed,this.shotgunReserve);
          this.shotgunMagazine+=load;this.shotgunReserve-=load;
          this.ammo=this.shotgunMagazine;
        }else{
          const needed=this.magazineSize-this.magazineAmmo,toLoad=Math.min(needed,this.reserveAmmo);
          this.magazineAmmo+=toLoad;this.reserveAmmo-=toLoad;
        }
        this.showMessage('Reloaded');
      }
    },

    /**
     * Melee timer
     */
    updateMelee: function(deltaTime) {
      if (this.meleeCooldown > 0) this.meleeCooldown -= deltaTime;
      if (!this.isMeleeing) return;

      this.meleeTimer -= deltaTime;

      // Stomp: the boot lands at ~0.45 s into the cycle (the end of the
      // "drive down" beat). Fire the kill exactly once, there.
      if (this.isStomping) {
        const state = this.player && this.player.userData.animState;
        const t = state ? state.animTime : 0;
        if (!this.stompImpactDone && t >= 0.45) {
          this.stompImpactDone = true;
          this.resolveStompImpact();
        }
        if (this.meleeTimer <= 0) {
          this.isMeleeing = false;
          this.isStomping = false;
          this.stompTarget = null;
          this.isShoving = false;
        }
        return;
      }

      if (this.meleeTimer <= 0) {
        this.isMeleeing = false;
        this.isKnifeAttacking=false;
        this.isShoving = false;
      }
    },

    /**
     * Slow health regeneration after taking damage
     */
    updateHealthRegen: function(deltaTime) {
      if (this.painkillerTimer > 0 && this.health < 100) {
        this.health=Math.min(100,this.health+3*deltaTime);
      }
      if(this.infectionEnabled!==false&&this.infected&&(this.infectionLevel||0)>=25)return;
      if (this.health >= 100) return;
      // Only regenerate if no damage taken recently
      if (this.gameTime - this.lastDamageTime < 8) return;
      this.health = Math.min(100, this.health + this.healthRegenRate * deltaTime);
    },

    updateSurvivalEffects: function(deltaTime) {
      this.adrenalineTimer=Math.max(0,(this.adrenalineTimer||0)-deltaTime);
      this.energyDrinkTimer=Math.max(0,(this.energyDrinkTimer||0)-deltaTime);
      this.painkillerTimer=Math.max(0,(this.painkillerTimer||0)-deltaTime);
      this.flashlightBatteryTimer=Math.max(0,(this.flashlightBatteryTimer||0)-deltaTime);
      if(this.survivalEnabled!==false){
        this.hunger=Math.max(0,(this.hunger===undefined?100:this.hunger)-deltaTime*0.19);
        this.hydration=Math.max(0,(this.hydration===undefined?100:this.hydration)-deltaTime*0.28);
        this.survivalTick=(this.survivalTick||0)+deltaTime;
        if(this.survivalTick>=7){this.survivalTick=0;if(this.hunger<=0||this.hydration<=0)this.takeDamage(2);}
      }
      if(this.infectionEnabled===false){this.infected=false;this.infectionLevel=0;this.infectionDamageTimer=0;}
      else if(this.infected){
        this.infectionLevel=Math.min(100,(this.infectionLevel||0)+deltaTime*0.22);
        this.infectionDamageTimer=(this.infectionDamageTimer||0)+deltaTime;
        if(this.infectionLevel>=55&&this.infectionDamageTimer>=7){this.infectionDamageTimer=0;this.takeDamage(1);}
      }
      if(this.flashlight)this.flashlight.intensity=1.5+(this.flashlightBatteryTimer>0?0.75:0);
      for(let i=(this.noiseDecoys||[]).length-1;i>=0;i--){
        const d=this.noiseDecoys[i];
        if(d.expiresAt>this.gameTime)continue;
        if(d.object.parent)d.object.parent.remove(d.object);
        if(d.light&&d.light.parent)d.light.parent.remove(d.light);
        this.noiseDecoys.splice(i,1);
      }
    },

    /**
     * Weapon sway and bob (visual polish)
     */
    updateWeaponSway: function(deltaTime) {
      // Bob when moving
      if (this.isMoving) {
        this.weaponBob += deltaTime * (this.isRunning ? 12 : 8);
      } else {
        this.weaponBob += deltaTime * 2;
      }

      // Sway based on camera movement (mouse deltas are consumed by
      // updateCamera, which runs after this, so we only read them here)
      this.weaponSway.x += (this.mouse.dx * 0.0002 - this.weaponSway.x) * 10 * deltaTime;
      this.weaponSway.y += (this.mouse.dy * 0.0002 - this.weaponSway.y) * 10 * deltaTime;

      // Camera recoil recovery
      if (this.cameraRecoil > 0) {
        this.cameraRecoil -= this.cameraRecoilRecovery * deltaTime;
        if (this.cameraRecoil < 0) this.cameraRecoil = 0;
      }
    },

    /**
     * Tank-style movement (Resident Evil): rotate with A/D, walk with W/S
     */
    updateTankMovement: function(deltaTime) {
      const isRunning = this.keys['ShiftLeft'] || this.keys['ShiftRight'];
      let speed = isRunning ? this.runSpeed : this.moveSpeed;
      if(this.survivalEnabled!==false&&this.hunger<20)speed*=0.86;
      if(this.survivalEnabled!==false&&this.hydration<20)speed*=0.78;
      if(this.infectionEnabled!==false&&this.infected&&(this.infectionLevel||0)>=75)speed*=0.82;
      const turnSpeed = 2.2;

      // Rotate the character
      let turning = false;
      if (this.keys['KeyA'] || this.keys['ArrowLeft']) {
        this.player.rotation.y += turnSpeed * deltaTime;
        turning = true;
      }
      if (this.keys['KeyD'] || this.keys['ArrowRight']) {
        this.player.rotation.y -= turnSpeed * deltaTime;
        turning = true;
      }

      // Walk forward / backward along the facing direction
      let walking = 0;
      if (this.keys['KeyW'] || this.keys['ArrowUp']) walking = 1;
      if (this.keys['KeyS'] || this.keys['ArrowDown']) walking = -1;

      this.isMoving = walking !== 0;
      this.isRunning = isRunning && this.isMoving;

      if (walking !== 0) {
        const forward = new THREE.Vector3(
          Math.sin(this.player.rotation.y),
          0,
          Math.cos(this.player.rotation.y)
        );

        const newPos = this.player.position.clone()
          .add(forward.multiplyScalar(walking * speed * deltaTime));

        if (!this.sceneManager.checkCollision(newPos, 0.5)) {
          this.player.position.copy(newPos);
        }

        PSXCharacter.setAnimation(this.player, this.isReloading ? 'reload' : (this.isRunning ? 'run' : 'walk'), this.isRunning ? 1.5 : 1.0, 0.08);
      } else if (!turning) {
        PSXCharacter.setAnimation(this.player, this.isReloading ? 'reload' : 'idle', 1.0, 0.08);
      }

      // NOTE: the third-person camera is driven by the mouse (cameraAngle /
      // cameraPitch), NOT by the character's facing. Forcing cameraAngle from
      // player.rotation.y here created a feedback loop (camera -> movement ->
      // character -> camera) that swallowed the mouse input and made it
      // impossible to aim up/down.
    },

    /**
     * Update camera
     */
    updateCamera: function(deltaTime) {
      if (!this.player) return;

      // Mouse look with smooth sensitivity.
      // The settings panel exposes mouseSensitivity (1-5) and invertY; map the
      // slider onto the base look rate instead of the old hardcoded 0.002.
      const sensSetting = this.mouseSensitivity !== undefined ? this.mouseSensitivity : 2.0;
      const sensitivity = 0.0011 * Math.max(0.2, sensSetting);
      const ySign = this.invertY ? -1 : 1;
      this.cameraAngle -= this.mouse.dx * sensitivity;

      // Vertical look (pitch) - only meaningful in first person, but harmless elsewhere
      this.cameraPitch -= this.mouse.dy * sensitivity * ySign;
      this.cameraPitch = Math.max(-1.2, Math.min(1.2, this.cameraPitch));

      this.mouse.dx = 0;
      this.mouse.dy = 0;

      if (this.cameraMode === 'fixed') {
        // Resident Evil style: the camera is placed by the level, the player
        // does not control it. Fall back to third person if no zone matches.
        const zone = this.sceneManager.getActiveCameraZone
          ? this.sceneManager.getActiveCameraZone(this.player.position)
          : null;

        if (zone && zone.camera) {
          this.camera.position.copy(zone.camera.position);
          this.camera.quaternion.copy(zone.camera.quaternion);
        } else {
          // No fixed camera here - pull back to a high, static-feeling angle
          const offset = new THREE.Vector3(0, 4.5, 6);
          const targetPos = this.player.position.clone().add(offset);
          this.camera.position.lerp(targetPos, 3 * deltaTime);
          this.camera.lookAt(this.player.position.x, this.player.position.y + 1.2, this.player.position.z);
        }
      } else if (this.cameraMode === 'third') {
        // Third person camera.
        const aiming = this.isAiming;

        if (aiming) {
          // OVER-THE-SHOULDER AIM CAMERA
          // Camera sits above the LEFT shoulder, looking past it toward the aim direction.
          const cameraRight = new THREE.Vector3(Math.cos(this.cameraAngle), 0, -Math.sin(this.cameraAngle));
          const leftShoulderPos = this.player.position.clone()
            .add(cameraRight.multiplyScalar(-0.32));
          leftShoulderPos.y += 1.48;

          // Camera offset: behind and above the left shoulder
          const back = new THREE.Vector3(
            Math.sin(this.cameraAngle),
            0,
            Math.cos(this.cameraAngle)
          );
          const aimCamPos = leftShoulderPos.clone()
            .add(back.multiplyScalar(0.5))
            .add(new THREE.Vector3(0, 0.3, 0));
          // Smoother aim camera transition
          this.camera.position.lerp(aimCamPos, 1 - Math.exp(-15 * deltaTime));

          // Look far in front of the player in the aim direction, including the
          // vertical aim angle so you can aim up and down while aiming.
          const aimPitch = this.cameraPitch || 0;
          const lookDir = new THREE.Vector3(
            -Math.sin(this.cameraAngle) * Math.cos(aimPitch),
            Math.sin(aimPitch),
            -Math.cos(this.cameraAngle) * Math.cos(aimPitch)
          );
          const lookTarget = this.player.position.clone().add(
            lookDir.multiplyScalar(10.0)
          );
          lookTarget.y += 1.48;
          this.camera.lookAt(lookTarget);
        } else {
          // STANDARD THIRD PERSON
          const dist = this.cameraDistance;
          const basePitch = Math.atan2(this.cameraHeight, dist);
          const pitch = Math.max(-1.1, Math.min(1.1, basePitch + (this.cameraPitch || 0)));
          const horiz = Math.cos(pitch) * dist;
          const offset = new THREE.Vector3(
            Math.sin(this.cameraAngle) * horiz,
            Math.sin(pitch) * dist,
            Math.cos(this.cameraAngle) * horiz
          );
          const targetPos = this.player.position.clone().add(offset);
          // Smoother camera follow
          this.camera.position.lerp(targetPos, 1 - Math.exp(-9 * deltaTime));
          const cameraTarget = this.player.position.clone();
          cameraTarget.y += 1.48;
          // Keep the camera in front of nearby walls instead of letting it clip through them.
          // The blocker list is static level geometry, so build it once and reuse it.
          const cameraRay = new THREE.Vector3().subVectors(this.camera.position, cameraTarget);
          const desiredDistance = cameraRay.length();
          if (desiredDistance > 0.001) {
            cameraRay.normalize();
            if (!this._cameraBlockers) {
              const blockers = [];
              const colliders = this.sceneManager && this.sceneManager.getColliders ? this.sceneManager.getColliders() : [];
              for (let i = 0; i < colliders.length; i++) {
                const entry = colliders[i];
                const object = entry && (entry.object || entry);
                if (object && object !== this.player && object.visible !== false && (object.geometry || (object.children && object.children.length))) {
                  blockers.push(object);
                }
              }
              this._cameraBlockers = blockers;
            }
            if (this._cameraBlockers.length) {
              const raycaster = this._cameraRaycaster || (this._cameraRaycaster = new THREE.Raycaster());
              raycaster.set(cameraTarget, cameraRay);
              raycaster.near = 0.18;
              raycaster.far = desiredDistance;
              const hits = raycaster.intersectObjects(this._cameraBlockers, true);
              if (hits.length) {
                const safeDistance = Math.max(0.65, hits[0].distance - 0.22);
                const safePosition = cameraTarget.clone().add(cameraRay.clone().multiplyScalar(safeDistance));
                this.camera.position.lerp(safePosition, 1 - Math.exp(-22 * deltaTime));
              }
            }
          }
          // Look at the character — the camera orbits around them, and the
          // vertical orbit (pitch) is what lets you look up and down.
          this.camera.lookAt(cameraTarget);
        }

        // Restore the arms to their normal body position (they get pushed
        // forward in first person for the viewmodel)
        const bones = this.player.userData.bones;
        if (bones) {
          if (bones.leftShoulder) { bones.leftShoulder.position.z = 0; bones.leftShoulder.position.y = 1.48; }
          if (bones.rightShoulder) { bones.rightShoulder.position.z = 0; bones.rightShoulder.position.y = 1.48; }
        }

        // Camera shake on damage
        if (this.cameraShake > 0) {
          const s = this.cameraShake * 0.25;
          this.camera.position.x += (Math.random() - 0.5) * s;
          this.camera.position.y += (Math.random() - 0.5) * s;
          this.camera.position.z += (Math.random() - 0.5) * s;
        }
      } else if (this.cameraMode === 'first') {
        // First person camera - view at eye level. The body is hidden and the
        // camera-mounted viewmodel (arms + gun) is shown instead.
        this.camera.position.copy(this.player.position);
        this.camera.position.y += 1.62;
        this.camera.rotation.order = 'YXZ';
        this.camera.rotation.y = this.cameraAngle;
        this.camera.rotation.x = this.cameraPitch || 0;
      } else if (this.cameraMode === 'top') {
        // Top down camera (MGS style) - slight angle so you can see depth
        const dist = 14;
        const offset = new THREE.Vector3(
          Math.sin(this.cameraAngle) * dist * 0.35,
          dist,
          Math.cos(this.cameraAngle) * dist * 0.35
        );
        const targetPos = this.player.position.clone().add(offset);
        this.camera.position.lerp(targetPos, 6 * deltaTime);
        this.camera.lookAt(this.player.position.x, this.player.position.y + 0.8, this.player.position.z);
      }
    },

    /**
     * Update interactions
     */
    updateInteractions: function() {
      if (!this.player) return;

      const interactables = this.sceneManager.getInteractiveObjects();
      const playerPos = this.player.position;

      // Pick the closest interactive object within reach of the PLAYER.
      // (A camera-centre raycast fails in third person because the camera sits
      // behind the character and the ray misses anything at their feet.)
      const reach = 2.5;
      let closest = null;
      let closestDist = reach;

      for (let i = 0; i < interactables.length; i++) {
        const obj = interactables[i];
        if(!obj||!obj.visible)continue;
        // Glass is broken with shots; E stays reserved for the car door/trunk.
        if (obj.userData && obj.userData.type === 'carWindow') continue;

        // Interactables may be children of a building group. Their local
        // position is NOT their world position; comparing it to the player
        // made doors in the town impossible to reach unless the building was
        // near the world origin. Always measure in world space.
        const point=obj.userData&&obj.userData.interactPoint;
        const worldPos = point&&point.getWorldPosition ? point.getWorldPosition(new THREE.Vector3())
          : (obj.getWorldPosition ? obj.getWorldPosition(new THREE.Vector3()) : obj.position);
        const dx = worldPos.x - playerPos.x;
        const dz = worldPos.z - playerPos.z;
        const dist = Math.sqrt(dx * dx + dz * dz);

        if (dist < closestDist) {
          closestDist = dist;
          closest = obj;
        }
      }

      this.interactionTarget = closest;

      // Show/hide the interact prompt. The prompt lives in the PSXUI HUD;
      // fall back to the legacy element only if the HUD one is missing.
      const interactEl = document.getElementById('hud-interact') || document.getElementById('psx-interact');
      if (interactEl) {
        interactEl.style.display = closest ? 'block' : 'none';
        if (closest) {
          const t = closest.userData.type;
          const ud = closest.userData;
          if (t === 'item') interactEl.textContent = '[Q] TAKE / [E] OPTIONS';
          else if (t === 'door') {
            const locked = ud.locked && ud.requiresKey && this.inventory.indexOf(ud.requiresKey) === -1;
            interactEl.textContent = ud.isOpen ? '[E] CLOSE' : (locked ? '[E] LOCKED' : '[E] OPEN');
          } else if (t === 'window') {
            interactEl.textContent = ud.isBroken ? '[E] CLIMB THROUGH' : '[E] BREAK WINDOW';
          } else if (t === 'carPart') {
            interactEl.textContent = ud.partKind === 'trunk' && ud.isOpen && !ud.searched
              ? '[E] SEARCH TRUNK' : '[E] ' + (ud.isOpen ? 'CLOSE ' : 'OPEN ') + (ud.label || 'CAR');
          } else if(t==='container'){
            interactEl.textContent=ud.isOpen?'[E] CLOSE '+(ud.label||'STORAGE'):'[E] OPEN '+(ud.label||'STORAGE');
          } else if (t === 'swing') {
            interactEl.textContent = '[E] PUSH SWING';
          }
          else interactEl.textContent = '[E] INTERACT';
        }
      }
    },

    /**
     * Interact with target
     */
    interact: function() {
      if (!this.interactionTarget) return;

      const obj = this.interactionTarget;
      const userData = obj.userData;

      // Play the reach-out animation
      this.interactAnimTimer = 0.7;

      if (userData.type === 'door') {
        this.openDoor(obj);
      } else if(userData.type==='busDoor'){this.toggleBusDoor(obj);
      } else if(userData.type==='container'){
        this.toggleContainer(obj);
      } else if (userData.type === 'carPart') {
        this.toggleCarPart(obj);
      } else if (userData.type === 'carWindow') {
        if(global.PSXDemoLevel)global.PSXDemoLevel.damageWindow(obj,true);
      } else if (userData.type === 'item') {
        this.openPickupChoice(obj);
      } else if (userData.type === 'switch') {
        this.flipSwitch(obj);
      } else if (userData.onInteract) {
        userData.onInteract();
      }
    },

    toggleBusDoor:function(pivot){
      const ud=pivot&&pivot.userData;if(!ud||ud.animating)return;
      ud.isOpen=!ud.isOpen;ud.animating=true;const from=pivot.rotation.y,to=ud.isOpen?ud.openAngle:0,start=performance.now(),duration=380;
      const frame=function(now){const t=Math.min(1,(now-start)/duration),e=t*t*(3-2*t);pivot.rotation.y=from+(to-from)*e;pivot.updateMatrixWorld(true);if(t<1)requestAnimationFrame(frame);else{pivot.rotation.y=to;ud.animating=false;if(global.PSXDemoLevel)global.PSXDemoLevel.refreshDoorCollider(pivot);}};requestAnimationFrame(frame);
      if(global.PSXAudio)global.PSXAudio.playSound('door_creak',{volume:0.3});this.showMessage(ud.isOpen?ud.label+' - door open':'Bus door closed',1400);
    },

    toggleContainer:function(container){
      const ud=container&&container.userData;if(!ud||ud.animating)return;
      ud.isOpen=!ud.isOpen;ud.animating=true;
      const door=ud.door,from=door.rotation.y,to=ud.isOpen?ud.openAngle:0,start=performance.now(),duration=0.42;
      const frame=function(now){const t=Math.min(1,(now-start)/duration),e=t*t*(3-2*t);door.rotation.y=from+(to-from)*e;if(t<1)requestAnimationFrame(frame);else{door.rotation.y=to;ud.animating=false;}};
      requestAnimationFrame(frame);
      if(ud.isOpen&&!ud.revealed){ud.revealed=true;(ud.lootObjects||[]).forEach(function(item){item.visible=true;if(item.userData.glow)item.userData.glow.visible=true;});}
      if(global.PSXAudio)global.PSXAudio.playSound('door_creak',{volume:0.24});
      this.showMessage(ud.isOpen?(ud.label||'Storage')+' otevřeno — prohlédni obsah':'Zavřeno',1700);
    },

    openPickupChoice:function(item){
      if(!item||!item.userData||this.pendingPickup)return;
      this.pendingPickup=item;
      let panel=document.getElementById('pickup-choice');
      if(!panel){panel=document.createElement('div');panel.id='pickup-choice';panel.className='survival-modal';document.body.appendChild(panel);}
      const ud=item.userData,name=ud.displayName||ud.itemType||'Předmět';
      panel.innerHTML='<section class="survival-card"><small>NÁLEZ</small><h2></h2><p>Co s předmětem uděláš?</p><div class="survival-actions"><button data-pick="use">1 · Použít teď</button><button data-pick="store">2 · Uložit</button><button data-pick="cancel">Esc · Zrušit</button></div></section>';
      panel.querySelector('h2').textContent=name;panel.style.display='grid';
      panel.querySelectorAll('[data-pick]').forEach(function(button){button.addEventListener('click',function(){this.resolvePickupChoice(button.dataset.pick);}.bind(this));}.bind(this));
    },

    resolvePickupChoice:function(action){
      const item=this.pendingPickup;if(!item)return;
      this.pendingPickup=null;const panel=document.getElementById('pickup-choice');if(panel)panel.style.display='none';
      if(action==='use'){this.pickupItem(item);return;}
      if(action==='store'){
        const ud=item.userData,record={itemType:ud.itemType,amount:ud.amount||1,itemId:ud.itemId,displayName:ud.displayName||ud.itemType,nutrition:ud.nutrition?Object.assign({},ud.nutrition):null};
        this.inventoryItems.push(record);
        if(record.itemType==='key'&&record.itemId&&this.inventory.indexOf(record.itemId)===-1)this.inventory.push(record.itemId);
        this.removeWorldItem(item);this.showMessage('Uloženo do inventáře: '+record.displayName,2400);return;
      }
    },

    toggleInventory:function(){
      let panel=document.getElementById('survival-inventory');
      if(this.inventoryOpen){this.inventoryOpen=false;if(panel)panel.style.display='none';return;}
      this.inventoryOpen=true;
      if(!panel){panel=document.createElement('div');panel.id='survival-inventory';panel.className='survival-modal';document.body.appendChild(panel);}
      this.renderInventory();
    },

    renderInventory:function(){
      const panel=document.getElementById('survival-inventory');if(!panel)return;
      panel.style.display='grid';panel.innerHTML='<section class="survival-card inventory-card"><div class="inventory-heading"><div><small>VÝBAVA PŘEŽIVŠÍHO</small><h2>Inventář</h2></div><button data-close aria-label="Zavřít">×</button></div><div class="inventory-list"></div><footer>I / Esc zavřít · číslo použije předmět</footer></section>';
      panel.querySelector('[data-close]').addEventListener('click',function(){this.toggleInventory();}.bind(this));
      const list=panel.querySelector('.inventory-list');
      if(!this.inventoryItems.length){list.innerHTML='<p class="inventory-empty">Inventář je prázdný.</p>';return;}
      this.inventoryItems.forEach(function(item,index){
        const row=document.createElement('div');row.className='inventory-row';
        const info=document.createElement('span');info.textContent=(index+1)+'. '+item.displayName+(item.amount>1?' ×'+item.amount:'');row.appendChild(info);
        const use=document.createElement('button');use.textContent='POUŽÍT';use.disabled=item.itemType==='key';use.addEventListener('click',function(){this.useStoredItem(index);}.bind(this));row.appendChild(use);list.appendChild(row);
      }.bind(this));
    },

    useStoredItem:function(index){
      const item=this.inventoryItems[index];if(!item||item.itemType==='key')return;
      if(item.itemType==='knife'){this.hasKnife=true;this.showMessage('N?? p?ipraven ? ?tok kl?vesou G',1800);return;}
      this.inventoryItems.splice(index,1);this.pickupItem({userData:item});
      if(this.inventoryOpen)this.renderInventory();
    },

    toggleCarPart: function(part) {
      const ud=part&&part.userData;if(!ud||ud.animating)return;
      if(ud.partKind==='trunk'&&ud.isOpen&&!ud.searched){
        ud.searched=true;
        const bonus=ud.lootAmmo||10;this.reserveAmmo=Math.min(this.maxReserveAmmo,this.reserveAmmo+bonus);
        if(this.hasShotgun)this.shotgunReserve=Math.min(60,this.shotgunReserve+4);
        this.showMessage('V kufru: nalezeno '+bonus+' nábojů'+(this.hasShotgun?' a 4 brokové náboje':''),2400);
        PSXAudio.playSound('pickup');return;
      }
      ud.isOpen=!ud.isOpen;ud.animating=true;
      const axis=ud.partKind==='trunk'?'x':'y';
      const from=part.rotation[axis];const closed=axis==='x'?(ud.closedRotX||0):(ud.closedRotY||0);
      const open=axis==='x'?ud.openRotX:ud.openRotY;const to=ud.isOpen?open:closed;
      if(ud.cargo)ud.cargo.visible=ud.isOpen;
      const start=performance.now(),duration=0.38;
      const frame=function(now){
        const t=Math.min(1,(now-start)/duration),e=t*t*(3-2*t);part.rotation[axis]=from+(to-from)*e;
        if(t<1)requestAnimationFrame(frame);else{part.rotation[axis]=to;ud.animating=false;}
      };requestAnimationFrame(frame);
      PSXAudio.playSound('door_creak',{volume:0.32});
      this.showMessage((ud.label||'Car door')+(ud.isOpen?' opened':' closed')+(ud.partKind==='trunk'&&ud.isOpen?' - E to search':''),1600);
    },

    /** Start a short hop through an open escape window. */
    startWindowVault: function(windowGroup) {
      if (!this.player || this.windowVault || !windowGroup) return;
      if (!windowGroup.userData || !windowGroup.userData.isBroken) return;
      const target = windowGroup.getWorldPosition(new THREE.Vector3());
      const side = Math.sign(this.player.position.x - target.x) || 1;
      const from = this.player.position.clone();
      const to = new THREE.Vector3(target.x - side * 1.55, 0, target.z);
      to.y = this.sceneManager && this.sceneManager.getGroundHeight ? this.sceneManager.getGroundHeight(to.x, to.z, from.y + 2) : from.y;
      this.windowVault = { from:from, to:to, elapsed:0, duration:0.48 };
      this.isMoving = false;
      this.isRunning = false;
      this.player.rotation.y = Math.atan2(to.x-from.x,to.z-from.z);
      PSXCharacter.setAnimation(this.player,'interact',1.0,0.08);
      this.interactAnimTimer = 0.55;
      PSXAudio.playSound('jump',{volume:0.35});
    },

    /** Ease the player through the opening and lift the body over the sill. */
    updateWindowVault: function(deltaTime) {
      const vault = this.windowVault;
      if (!vault || !this.player) return;
      vault.elapsed = Math.min(vault.duration,vault.elapsed+deltaTime);
      const t = vault.elapsed / vault.duration;
      const eased = t*t*(3-2*t);
      this.player.position.x = vault.from.x + (vault.to.x-vault.from.x)*eased;
      this.player.position.z = vault.from.z + (vault.to.z-vault.from.z)*eased;
      const baseY = vault.from.y + (vault.to.y - vault.from.y) * eased;
      this.player.position.y = baseY + 4*t*(1-t)*0.62;
      if (t >= 1) {
        this.player.position.copy(vault.to);
        this.windowVault = null;
        this.interactAnimTimer = 0.35;
      }
    },

    /**
     * Open / close a hinged door.
     *
     * The door is a pivot Group whose leaf hangs off one jamb, so the swing is
     * a rotation of the pivot between the closed and open angles stored on its
     * userData by PSXDemoLevel.setupDoors(). Locked doors report back instead
     * of swinging.
     */
    openDoor: function(door) {
      const ud = door.userData;
      if (!ud) return;
      if (ud.animating) return;

      if (ud.locked) {
        // Needs a key — check the inventory by item id, then unlock for good.
        const keyId = ud.requiresKey;
        if (keyId && this.inventory.indexOf(keyId) === -1) {
          PSXAudio.playSound('locked');
          this.showMessage(ud.doorLabel + ' is locked');
          return;
        }
        ud.locked = false;
        PSXAudio.playSound('unlock');
        this.showMessage(ud.doorLabel + ' unlocked');
      }

      const opening = !ud.isOpen;
      ud.isOpen = opening;

      const closedRot = ud.closedRotY !== undefined ? ud.closedRotY : door.rotation.y;
      const openRot = ud.openRotY !== undefined ? ud.openRotY : closedRot + Math.PI * 0.36;

      PSXAudio.playSound('door_creak');

      // Animate the swing over real time. The old version stepped a fixed
      // 0.035 per requestAnimationFrame, so the door opened at whatever speed
      // the display happened to run and kept swinging while the game paused.
      const self = this;
      const startRot = door.rotation.y;
      const endRot = opening ? openRot : closedRot;
      ud.animating = true;
      const duration = 0.7;               // seconds
      let elapsed = 0;
      let last = performance.now();

      const animateDoor = function() {
        const now = performance.now();
        const dt = Math.min((now - last) / 1000, 0.1);
        last = now;

        // Stop advancing while the game is paused
        if (!self.isPaused) {
          elapsed += dt;
          const t = Math.min(1, elapsed / duration);
          // Smooth-step easing, plus a slight overshoot settle so the leaf
          // reads as a heavy door rather than a sliding panel.
          const eased = t * t * (3 - 2 * t);
          door.rotation.y = startRot + (endRot - startRot) * eased;
        }

        if (elapsed < duration) {
          requestAnimationFrame(animateDoor);
        } else {
          door.rotation.y = endRot;
          ud.animating = false;
          // The collider box was baked at build time; a swung door must have
          // its box recomputed or it keeps blocking the opening it cleared.
          if (global.PSXDemoLevel && global.PSXDemoLevel.refreshDoorCollider) {
            global.PSXDemoLevel.refreshDoorCollider(door);
          }
        }
      };
      animateDoor();

      this.showMessage(opening ? (ud.doorLabel || 'Door') + ' opened' : (ud.doorLabel || 'Door') + ' closed');
    },

    /**
     * Pickup item
     */
    pickupItem: function(item) {
      const userData = item.userData;

      // Play the crouch-down pickup animation
      this.pickupAnimTimer = 1.0;

      if(userData.itemType==='knife'){this.hasKnife=true;this.showMessage('N?? z?sk?n ? ?tok kl?vesou G',2600);}
      else if (userData.itemType === 'health') {
        // Parenthesise the fallback — `a + b || c` binds as `(a + b) || c`,
        // so a defined amount was applied but the `|| 25` was dead code.
        const amount = userData.amount || 25;
        this.health = Math.min(100, this.health + amount);
        this.showMessage('SEBRÁNO: Lékárnička  (+' + amount + ' zdraví)', 2600);
      } else if (userData.itemType === 'ammo') {
        // Ammo must go into the reserve pool — the weapon fires from
        // magazineAmmo, so adding to the legacy `ammo` field did nothing.
        const amount = userData.amount || 10;
        this.reserveAmmo = Math.min(this.maxReserveAmmo, this.reserveAmmo + amount);
        this.ammo = this.magazineAmmo;
        this.showMessage('SEBRÁNO: Munice  (+' + amount + ')', 2600);
      } else if (userData.itemType === 'shotgun') {
        this.hasShotgun=true;this.shotgunMagazine=Math.max(this.shotgunMagazine,4);
        this.shotgunReserve=Math.max(this.shotgunReserve,12);this.selectWeapon('shotgun');
        this.showMessage('Shotgun acquired - [2] shotgun / [1] pistol',3000);
      } else if (userData.itemType === 'shotgunAmmo') {
        const amount=userData.amount||8;this.shotgunReserve=Math.min(60,this.shotgunReserve+amount);
        this.showMessage('Shotgun shells +'+amount,2200);
      } else if(userData.itemType==='bandage'){
        this.health=Math.min(100,this.health+20);this.showMessage('Bandage: +20 health',2200);
      } else if(userData.itemType==='medkit'){
        this.health=Math.min(100,this.health+50);this.showMessage('First aid kit: +50 health',2400);
      } else if(userData.itemType==='armorPlate'){
        this.armor=Math.min(100,(this.armor||0)+50);this.showMessage('Armor +50',2200);
      } else if(userData.itemType==='energyDrink'){
        this.stamina=this.maxStamina;this.energyDrinkTimer=15;this.showMessage('Energy drink: stamina boost 15s',2300);
      } else if(userData.itemType==='adrenaline'){
        this.adrenalineTimer=12;this.showMessage('Adrenaline: speed boost 12s',2300);
      } else if(userData.itemType==='painkillers'){
        this.health=Math.min(100,this.health+10);this.painkillerTimer=18;this.showMessage('Painkillers: slow healing 18s',2300);
      } else if(userData.itemType==='water'){
        this.hydration=Math.min(100,(this.hydration||0)+55);this.showMessage('Clean water: hydration +55',2300);
      } else if(userData.itemType==='cannedFood'){
        this.hunger=Math.min(100,(this.hunger||0)+48);this.showMessage('Canned food: hunger +48',2300);
      } else if(userData.nutrition){
        const meal=userData.nutrition;
        this.hunger=Math.min(100,(this.hunger||0)+meal.hunger);
        this.hydration=Math.min(100,(this.hydration||0)+meal.water);
        if(meal.stamina)this.stamina=Math.min(this.maxStamina,this.stamina+meal.stamina);
        this.showMessage('Ate '+(userData.displayName||'food')+'  |  FOOD +'+meal.hunger+(meal.water?'  WATER +'+meal.water:''),2300);
      } else if(userData.itemType==='antibiotics'){
        this.infected=false;this.infectionLevel=0;this.infectionDamageTimer=0;this.health=Math.min(100,this.health+12);this.showMessage('Antibiotics: infection cured',2600);
      } else if(userData.itemType==='battery'){
        this.flashlightBatteryTimer=45;if(this.flashlight){this.flashlight.visible=true;this.flashlightOn=true;}this.showMessage('Flashlight battery: brighter beam 45s',2300);
      } else if(userData.itemType==='toolkit'){
        this.reserveAmmo=Math.min(this.maxReserveAmmo,this.reserveAmmo+18);this.shotgunReserve=Math.min(60,this.shotgunReserve+(this.hasShotgun?3:0));this.showMessage('Field kit: +18 pistol rounds'+(this.hasShotgun?' and 3 shells':''),2400);
      } else if(userData.itemType==='flare'||userData.itemType==='noisemaker'){
        this.deployNoiseDecoy(userData.itemType);
      } else if (userData.itemType === 'key') {
        if (this.inventory.indexOf(userData.itemId) === -1) this.inventory.push(userData.itemId);
        this.showMessage('SEBRÁNO: ' + (userData.displayName || 'Klíč') + '  |  Inventář: ' + this.inventory.length + ' předmětů', 3200);
      } else {
        this.showMessage('SEBRÁNO: ' + (userData.displayName || userData.itemType || 'Předmět'), 2600);
      }

      PSXAudio.playSound('pickup');
      if(item&&item.isObject3D)this.removeWorldItem(item);
    },

    removeWorldItem:function(item){
      if(!item)return;const ud=item.userData||{};this.scene.remove(item);
      if(ud.glow){if(ud.glow.parent)ud.glow.parent.remove(ud.glow);if(ud.glow.geometry)ud.glow.geometry.dispose();if(ud.glow.material)ud.glow.material.dispose();}
      const idx=this.sceneManager.interactiveObjects.indexOf(item);if(idx>=0)this.sceneManager.interactiveObjects.splice(idx,1);
      if(global.PSXDemoLevel&&global.PSXDemoLevel.items){const li=global.PSXDemoLevel.items.indexOf(item);if(li>=0)global.PSXDemoLevel.items.splice(li,1);}
      if(item.geometry)item.geometry.dispose();if(item.material)item.material.dispose();
    },

    deployNoiseDecoy: function(kind) {
      if(!this.noiseDecoys)this.noiseDecoys=[];
      const direction=new THREE.Vector3(0,0,1).applyQuaternion(this.player.quaternion).normalize();
      const position=this.player.position.clone().addScaledVector(direction,2.2);position.y=0.12;
      const object=new THREE.Group();object.position.copy(position);
      const material=new THREE.MeshLambertMaterial({color:kind==='flare'?0x9a3020:0x444641,flatShading:true});
      if(kind==='flare'){
        const tube=new THREE.Mesh(new THREE.CylinderGeometry(0.07,0.09,0.48,6),material);tube.rotation.z=Math.PI/2;object.add(tube);
        const ember=new THREE.Mesh(new THREE.SphereGeometry(0.11,6,5),new THREE.MeshBasicMaterial({color:0xff5420}));ember.position.y=0.23;object.add(ember);
      }else{
        const box=new THREE.Mesh(new THREE.BoxGeometry(0.32,0.16,0.25),material);object.add(box);
        const speaker=new THREE.Mesh(new THREE.CircleGeometry(0.075,8),new THREE.MeshLambertMaterial({color:0x171919}));speaker.position.z=0.13;object.add(speaker);
      }
      this.scene.add(object);
      const light=kind==='flare'?new THREE.PointLight(0xff4d1c,1.3,8,2):null;
      if(light){light.position.copy(position).add(new THREE.Vector3(0,0.5,0));this.scene.add(light);}
      const id='noise_'+Math.floor(Math.random()*1e9);
      this.noiseDecoys.push({id:id,kind:kind,position:position,object:object,light:light,expiresAt:this.gameTime+(kind==='flare'?12:16)});
      this.showMessage(kind==='flare'?'Flare lit: infected drawn to it':'Noisemaker active: infected drawn to it',2600);
    },

    /**
     * Flip switch
     */
    flipSwitch: function(switchObj) {
      switchObj.userData.isOn = !switchObj.userData.isOn;
      PSXAudio.playSound('hit');

      if (switchObj.userData.onToggle) {
        switchObj.userData.onToggle(switchObj.userData.isOn);
      }

      this.showMessage(switchObj.userData.isOn ? 'Switch ON' : 'Switch OFF');
    },

    /**
     * Update footstep sounds
     */
    updateFootsteps: function(deltaTime) {
      if (!this.isMoving) return;

      this.footstepTimer += deltaTime;
      if (this.footstepTimer >= this.footstepInterval) {
        this.footstepTimer = 0;
        PSXAudio.playSound('footstep', { volume: 0.3 });
      }
    },

    /**
     * Update attack
     */
    updateAttack: function(deltaTime) {
      if (this.attackCooldown > 0) {
        this.attackCooldown -= deltaTime;
        return;
      }

      // Can't fire while reloading, dodging or meleeing
      if (this.isReloading || this.isDodging || this.isMeleeing) return;

      if (this.isAttacking) {
        // Can only fire while aiming - no hip-fire
        if (!this.isAiming) {
          this.isAttacking = false;
          return;
        }

        // Empty magazine: click + auto-reload
        const shotgun=this.activeWeapon==='shotgun';
        const loaded=shotgun?this.shotgunMagazine:this.magazineAmmo;
        if (loaded <= 0) {
          PSXAudio.playSound('empty_click', { volume: 0.5 });
          this.attackCooldown = 0.4;
          this.startReload();
          return;
        }

        if(shotgun)this.shotgunMagazine--;else this.magazineAmmo--;
        this.ammo = shotgun?this.shotgunMagazine:this.magazineAmmo;
        this.attackCooldown = shotgun?0.72:0.3;
        this.lastShotTime = Date.now();
        if(shotgun)this.shotgunPumpTimer=0.34;
        this.accuracy.shotsFired++;
        PSXAudio.playSound(shotgun?'shotgun':'gunshot');

        // Camera recoil kick
        this.cameraRecoil = 0.06;

        // Play the shoot animation (recoil on top of the aim pose)
        PSXCharacter.setAnimation(this.player, 'shoot', 1.0, 0.05);

        // Kick the first-person viewmodel
        this.triggerViewModelRecoil();

        // Kick the third-person weapon too
        this.triggerPlayerWeaponRecoil();

        // Flash the weapon muzzle light
        if (this.weaponMuzzleLight) {
          this.weaponMuzzleLight.intensity = 3.0;
          this.weaponMuzzleFlashTimer = 0.06;
        }

        // Aim the shot along the camera's view direction — the camera is what
        // the player is actually looking through, so shots go where the
        // crosshair points. A ray from the player's chest along the camera
        // direction misses in third person because the camera sits behind and
        // above the character and looks slightly down at them.
        const aimDir = new THREE.Vector3();
        this.camera.getWorldDirection(aimDir);

        // Add weapon spread (random deviation from center)
        const spread = 0.012; // the buckshot pattern supplies the wide cone
        aimDir.x += (Math.random() - 0.5) * spread;
        aimDir.y += (Math.random() - 0.5) * spread;
        aimDir.z += (Math.random() - 0.5) * spread;
        aimDir.normalize();

        // Trace from the camera (what the player sees) rather than the chest.
        const origin = this.camera.position.clone();

        const raycaster = new THREE.Raycaster(origin, aimDir, 0.1, shotgun?26:40);
        const pelletRaycasters=[raycaster];
        if(shotgun){
          const right=new THREE.Vector3(1,0,0).applyQuaternion(this.camera.quaternion);
          const up=new THREE.Vector3(0,1,0).applyQuaternion(this.camera.quaternion);
          [[-0.045,0],[0.045,0],[0,-0.045],[0,0.045],[-0.032,-0.032],[0.032,0.032]].forEach(function(p){
            const dir=aimDir.clone().addScaledVector(right,p[0]).addScaledVector(up,p[1]).normalize();
            pelletRaycasters.push(new THREE.Raycaster(origin,dir,0.1,26));
          });
        }
        const enemies = this.sceneManager.getEnemies();
        let hitSomething = false;
        let bestHit = null;
        let bestDist = Infinity;
        const pelletHits=new Map();
        for(let r=0;r<pelletRaycasters.length;r++){
          let rayBest=null,rayDist=Infinity;
          for(let i=0;i<enemies.length;i++){
            const enemy=enemies[i];if(!PSXCharacter.isAlive(enemy))continue;
            const hit=this.rayHitsCharacter(pelletRaycasters[r],enemy);
            if(hit&&hit.distance<rayDist){rayDist=hit.distance;rayBest={enemy:enemy,point:hit.point,zone:hit.zone};}
          }
          if(rayBest){
            const tally=pelletHits.get(rayBest.enemy)||{count:0,point:rayBest.point,distance:rayDist,zone:rayBest.zone};
            tally.count++;if(rayDist<tally.distance){tally.distance=rayDist;tally.point=rayBest.point;}if(rayBest.zone==='forehead')tally.zone='forehead';pelletHits.set(rayBest.enemy,tally);
          }
        }
        let mostPellets=0;
        pelletHits.forEach(function(hit,enemy){
          if(hit.count>mostPellets||(hit.count===mostPellets&&hit.distance<bestDist)){
            mostPellets=hit.count;bestDist=hit.distance;bestHit={enemy:enemy,point:hit.point,pellets:hit.count,zone:hit.zone};
          }
        });

        // Bullets strike the nearest intact glass pane before they can reach
        // a target. The level owns the staged 37/78/100 percent crack model.
        let glassHit = null;
        const glassWindows = global.PSXDemoLevel && global.PSXDemoLevel.windows || [];
        for (let i = 0; i < glassWindows.length; i++) {
          const win = glassWindows[i];
          const pane = win && win.userData && win.userData.pane;
          if (!pane || !pane.visible || win.userData.isBroken) continue;
          const hits = raycaster.intersectObject(pane, false);
          if (hits.length && hits[0].distance < (glassHit ? glassHit.distance : Infinity)) {
            glassHit = {window:win,distance:hits[0].distance};
          }
        }
        if (glassHit && (!bestHit || glassHit.distance < bestDist)) {
          global.PSXDemoLevel.damageWindow(glassHit.window,false);
          bestHit = null;
          hitSomething = true;
        }

        if (bestHit) {
          const wasAlive = PSXCharacter.isAlive(bestHit.enemy);
          const damage = bestHit.enemy.userData && bestHit.enemy.userData.isZombieDog
            ? (shotgun ? 125 : 25)
            : (shotgun ? Math.max(12, bestHit.pellets * 12) : 25);
          PSXCharacter.damage(bestHit.enemy, damage, bestHit.point, bestHit.zone);
          PSXAudio.playSound('hit');
          this.spawnBloodPuff(bestHit.point);
          hitSomething = true;
          this.accuracy.shotsHit++;

          // Kill tracking
          if (wasAlive && !PSXCharacter.isAlive(bestHit.enemy)) {
            this.killCount++;
            this.combo++;
            this.comboTimer = 3.0;
            this.addScore(50 + this.combo * 10);
            if (this.combo > 1) this.showMessage('COMBO x' + this.combo);
          }
        }

        // Muzzle flash light
        this.spawnMuzzleFlash();

        if (!hitSomething) {
          // Bullet impact on the world (spark puff at the ray end)
          const endPoint = origin.clone().add(aimDir.clone().multiplyScalar(12));
          const worldHit = this.sceneManager.checkCollision(endPoint, 0.3);
          if (worldHit) this.spawnSparkPuff(endPoint);
        }
      }
    },

    /**
     * Test whether a ray hits a character's body volume.
     * Characters are assembled from many separate boxes (XPS-style), so a plain
     * mesh raycast passes through the gaps. This tests a vertical cylinder that
     * encloses the whole figure, which is how PS1-era games did hit detection.
     */
    rayHitsCharacter: function(raycaster, character) {
      const origin = raycaster.ray.origin;
      const dir = raycaster.ray.direction;

      const ai = character.userData && character.userData.ai;
      const isDown = ai && (ai.isCrawl || ai.mustFall || ai.state === 'dead');

      const center = character.position.clone();

      const isDog = !!(character.userData && character.userData.isZombieDog);

      // A compact hit volume attached to the animated skull lets the upper
      // forehead register from the front, sides and rear independently of
      // the broad torso capsule used for the rest of the body.
      const bones=character.userData&&character.userData.bones;
      if(!isDog&&ai&&ai.isEnemy&&bones&&bones.head){
        character.updateMatrixWorld(true);bones.head.updateMatrixWorld(true);
        const inverseHead=bones.head.matrixWorld.clone().invert();
        const localOrigin=origin.clone().applyMatrix4(inverseHead);
        const localDirection=dir.clone().transformDirection(inverseHead);
        const localRay=new THREE.Ray(localOrigin,localDirection);
        const foreheadBox=new THREE.Box3(new THREE.Vector3(-0.13,0.255,-0.125),new THREE.Vector3(0.13,0.405,0.16));
        const localForeheadHit=localRay.intersectBox(foreheadBox,new THREE.Vector3());
        if(localForeheadHit){
          const worldHit=localForeheadHit.applyMatrix4(bones.head.matrixWorld);
          const distance=origin.distanceTo(worldHit);
          if(distance>=raycaster.near&&distance<=raycaster.far)return {distance:distance,point:worldHit,zone:'forehead'};
        }
      }

      // Dogs have a compact, low silhouette. Keep their shot volume on the
      // visible rig instead of using the tall humanoid capsule.
      if (isDog) {
        const radius = isDown ? 0.30 : 0.29;
        const minY = center.y + 0.03;
        const maxY = center.y + (isDown ? 0.58 : 0.92);
        const ox = origin.x - center.x, oz = origin.z - center.z;
        const a = dir.x * dir.x + dir.z * dir.z;
        if (a < 1e-6) return null;
        const b = 2 * (ox * dir.x + oz * dir.z);
        const c = ox * ox + oz * oz - radius * radius;
        const disc = b * b - 4 * a * c;
        if (disc < 0) return null;
        const root = Math.sqrt(disc);
        for (const t of [(-b-root)/(2*a),(-b+root)/(2*a)]) {
          if (t < 0 || t > raycaster.far) continue;
          const y = origin.y + dir.y * t;
          if (y >= minY && y <= maxY) return {distance:t,point:new THREE.Vector3(origin.x+dir.x*t,y,origin.z+dir.z*t)};
        }
        return null;
      }

      // --- Crawling / collapsed zombie: the body lies FLAT on the ground, so
      // the hit volume is a low, long box stretched along the facing direction
      // instead of a tall standing capsule.
      if (isDown) {
        const bodyLength = 1.7;   // how far the body extends forward
        const bodyWidth = 0.7;    // half-width across the body
        const bodyHeight = 0.55;  // how high the prone body sits

        // Facing direction (Y rotation of the character)
        const facing = new THREE.Vector3(
          Math.sin(character.rotation.y),
          0,
          Math.cos(character.rotation.y)
        );
        const right = new THREE.Vector3(facing.z, 0, -facing.x);

        // Sample points along the prone body and test the ray against a
        // small sphere at each (cheap and robust for a low-poly body).
        const sampleCount = 6;
        let best = null;
        for (let i = 0; i < sampleCount; i++) {
          const f = (i / (sampleCount - 1)) - 0.3; // -0.3 .. 0.7 along the body
          const sample = center.clone()
            .add(facing.clone().multiplyScalar(f * bodyLength))
            .add(new THREE.Vector3(0, bodyHeight * 0.5, 0));

          const toSample = sample.clone().sub(origin);
          const t = toSample.dot(dir);
          if (t < 0 || t > raycaster.far) continue;

          const closest = origin.clone().add(dir.clone().multiplyScalar(t));
          const dist = closest.distanceTo(sample);
          if (dist <= bodyWidth) {
            if (!best || t < best.distance) {
              best = { distance: t, point: closest };
            }
          }
        }
        return best;
      }

      // --- Standing zombie: vertical capsule as before ---
      const radius = 0.45;
      const minY = center.y + 0.05;
      const maxY = center.y + 1.9;

      // Solve the 2D circle intersection in the XZ plane
      const ox = origin.x - center.x;
      const oz = origin.z - center.z;
      const dx = dir.x;
      const dz = dir.z;

      const a = dx * dx + dz * dz;
      if (a < 1e-6) return null; // ray is vertical, no XZ travel

      const b = 2 * (ox * dx + oz * dz);
      const c = ox * ox + oz * oz - radius * radius;

      const disc = b * b - 4 * a * c;
      if (disc < 0) return null;

      const sqrtDisc = Math.sqrt(disc);
      const t1 = (-b - sqrtDisc) / (2 * a);
      const t2 = (-b + sqrtDisc) / (2 * a);

      for (const t of [t1, t2]) {
        if (t < 0 || t > raycaster.far) continue;
        const y = origin.y + dir.y * t;
        if (y >= minY && y <= maxY) {
          return {
            distance: t,
            point: new THREE.Vector3(
              origin.x + dir.x * t,
              y,
              origin.z + dir.z * t
            ),
          };
        }
      }

      return null;
    },

    /**
     * Spawn a blood puff particle effect at a hit point
     */
    spawnBloodPuff: function(position) {
      const count = 10;
      const geo = new THREE.BufferGeometry();
      const positions = new Float32Array(count * 3);
      const velocities = [];

      for (let i = 0; i < count; i++) {
        positions[i * 3] = position.x;
        positions[i * 3 + 1] = position.y;
        positions[i * 3 + 2] = position.z;
        velocities.push(new THREE.Vector3(
          (Math.random() - 0.5) * 3,
          Math.random() * 3,
          (Math.random() - 0.5) * 3
        ));
      }

      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

      const mat = new THREE.PointsMaterial({
        color: 0xaa0000,
        size: 0.12,
        transparent: true,
        opacity: 0.9,
      });

      const points = new THREE.Points(geo, mat);
      points.userData.velocities = velocities;
      points.userData.life = 0.6;
      points.userData.maxLife = 0.6;
      this.scene.add(points);

      if (!this.particles) this.particles = [];
      this.particles.push(points);
    },

    /**
     * Spawn a spark puff for a bullet hitting the world
     */
    spawnSparkPuff: function(position) {
      const count = 6;
      const geo = new THREE.BufferGeometry();
      const positions = new Float32Array(count * 3);
      const velocities = [];

      for (let i = 0; i < count; i++) {
        positions[i * 3] = position.x;
        positions[i * 3 + 1] = position.y;
        positions[i * 3 + 2] = position.z;
        velocities.push(new THREE.Vector3(
          (Math.random() - 0.5) * 2,
          Math.random() * 2,
          (Math.random() - 0.5) * 2
        ));
      }

      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

      const mat = new THREE.PointsMaterial({
        color: 0xffcc44,
        size: 0.08,
        transparent: true,
        opacity: 1.0,
      });

      const points = new THREE.Points(geo, mat);
      points.userData.velocities = velocities;
      points.userData.life = 0.3;
      points.userData.maxLife = 0.3;
      this.scene.add(points);

      if (!this.particles) this.particles = [];
      this.particles.push(points);
    },

    /**
     * Brief muzzle flash light in front of the player
     */
    spawnMuzzleFlash: function() {
      const flash = new THREE.PointLight(0xffdd88, 2.0, 8);
      const dir = new THREE.Vector3();
      this.camera.getWorldDirection(dir);
      flash.position.copy(this.player.position).add(dir.multiplyScalar(0.8));
      flash.position.y += 1.4;
      this.scene.add(flash);

      this.muzzleFlash = { light: flash, life: 0.06 };
    },

    /**
     * Update particle effects
     */
    updateParticles: function(deltaTime) {
      if (!this.particles) return;

      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.userData.life -= deltaTime;

        if (p.userData.life <= 0) {
          this.scene.remove(p);
          p.geometry.dispose();
          p.material.dispose();
          this.particles.splice(i, 1);
          continue;
        }

        const positions = p.geometry.attributes.position.array;
        const vels = p.userData.velocities;

        for (let j = 0; j < vels.length; j++) {
          vels[j].y -= 9.8 * deltaTime; // gravity
          positions[j * 3] += vels[j].x * deltaTime;
          positions[j * 3 + 1] += vels[j].y * deltaTime;
          positions[j * 3 + 2] += vels[j].z * deltaTime;
        }

        p.geometry.attributes.position.needsUpdate = true;
        p.material.opacity = p.userData.life / p.userData.maxLife;
      }

      // Muzzle flash
      if (this.muzzleFlash) {
        this.muzzleFlash.life -= deltaTime;
        if (this.muzzleFlash.life <= 0) {
          this.scene.remove(this.muzzleFlash.light);
          this.muzzleFlash = null;
        }
      }
    },

    /**
     * Show message — routed through PSXUI so every message renders in the same
     * HUD element. (PSXGame used to own a second, overlapping #psx-message box,
     * which meant some messages appeared twice and some in the wrong place.)
     */
    showMessage: function(text, duration) {
      if (global.PSXUI && global.PSXUI.showMessage) {
        global.PSXUI.showMessage(text, duration);
        return;
      }
      // Fallback if the UI module is not present
      const msgEl = document.getElementById('psx-message');
      if (!msgEl) return;

      msgEl.textContent = text;
      msgEl.style.display = 'block';

      setTimeout(function() {
        msgEl.style.display = 'none';
      }, duration || 2000);
    },

    /**
     * Update UI
     * The HUD is owned and refreshed by PSXUI.updateHUD(), so this is a no-op
     * kept for API compatibility.
     */
    updateUI: function() {
      // Health is displayed by the PSXUI HUD (hud-health-fill).
    },

    /**
     * Update damage overlay
     */
    updateDamageOverlay: function() {
      const overlay = document.getElementById('hud-damage-overlay');
      if (overlay) {
        overlay.style.opacity = Math.max(0, this.damageFlash);
      }
    },

    /**
     * Take damage
     */
    startZombieGrab: function(zombie) {
      if(this.capturedByZombie||!zombie||!this.player)return;
      this.capturedByZombie=zombie;this.struggleCount=0;this.grabBiteTimer=0;
      if(zombie.userData&&zombie.userData.ai)zombie.userData.ai.state='grab_hold';
      this.player.rotation.y=Math.atan2(zombie.position.x-this.player.position.x,zombie.position.z-this.player.position.z);
      const towardZombie=new THREE.Vector3(Math.sin(this.player.rotation.y),0,Math.cos(this.player.rotation.y));
      const holdPosition=this.player.position.clone().addScaledVector(towardZombie,0.88);
      holdPosition.y=0;zombie.position.lerp(holdPosition,0.65);
      zombie.rotation.y=Math.atan2(this.player.position.x-zombie.position.x,this.player.position.z-zombie.position.z);
      PSXCharacter.forceAnimation(this.player,'grabbed',1.0);
      PSXCharacter.forceAnimation(zombie,'zombie_bite',1.0);
        // Escape progress is displayed by the central HUD ring.
    },
    struggleGrab: function() {
      if(!this.capturedByZombie)return;
      this.struggleCount++;
      if(this.struggleCount>=7){
        const zombie=this.capturedByZombie;this.capturedByZombie=null;this.grabBiteTimer=0;
        if(zombie.userData&&zombie.userData.ai){zombie.userData.ai.state='chase';zombie.userData.ai.attackCooldown=1.4;}
        PSXCharacter.setAnimation(this.player,'run',1,0.1);
        this.cameraShake=Math.max(this.cameraShake||0,0.18);
        this.showMessage('VYPROSTIL SES!',1200);
      } else {
        // Escape progress is displayed by the central HUD ring.
      }
    },
    updateZombieGrab: function(deltaTime) {
      if(!this.capturedByZombie)return;
      if(!PSXCharacter.isAlive(this.capturedByZombie)){
        this.capturedByZombie=null;
        if(this.player)PSXCharacter.setAnimation(this.player,'hurt',1.0,0.08);
        return;
      }
      const zombie=this.capturedByZombie;
      const towardZombie=new THREE.Vector3(Math.sin(this.player.rotation.y),0,Math.cos(this.player.rotation.y));
      const holdPosition=this.player.position.clone().addScaledVector(towardZombie,0.88);holdPosition.y=0;
      zombie.position.lerp(holdPosition,Math.min(1,deltaTime*8));
      zombie.rotation.y=Math.atan2(this.player.position.x-zombie.position.x,this.player.position.z-zombie.position.z);
      const playerAnim=this.player.userData.animState;
      if(!playerAnim||playerAnim.currentAnim!=='hurt'||playerAnim.animTime>0.42)PSXCharacter.setAnimation(this.player,'grabbed',1.0,0.07);
      const zombieAnim=zombie.userData.animState;
      if(zombieAnim&&zombieAnim.currentAnim!=='zombie_bite')PSXCharacter.setAnimation(zombie,'zombie_bite',1.0,0.06);
      this.grabBiteTimer=(this.grabBiteTimer||0)+deltaTime;
      if(this.grabBiteTimer>=1.1){
        this.grabBiteTimer=0;this.takeDamage(7);
        if(this.infectionEnabled!==false&&Math.random()<0.22){this.infected=true;this.infectionLevel=Math.max(this.infectionLevel||0,5);}
        PSXCharacter.forceAnimation(this.player,'hurt',0.9);
        PSXCharacter.setAnimation(zombie,'zombie_bite',1.0,0.06);
        const contact=this.player.position.clone().add(new THREE.Vector3(0,1.55,0)).addScaledVector(towardZombie,0.12);
        this.spawnBloodPuff(contact);
        this.cameraShake=Math.max(this.cameraShake||0,0.24);
        if(global.PSXAudio)global.PSXAudio.playSound('zombie_bite_file',{volume:0.65,position:zombie.position,offset:Math.random()*2.5,maxDuration:1.1});
        if(this.health<=0)this.capturedByZombie=null;
      }
    },

    /**
     * Take damage
     */
    takeDamage: function(amount) {
      // Brief invulnerability so a single zombie can't drain the whole bar in one second
      if (this.invulnerable > 0) return;

      if(this.difficulty==='easy')amount*=0.72;
      else if(this.difficulty==='hard')amount*=1.25;

      // Dodging grants extra damage reduction
      if (this.isDodging) amount *= 0.3;

      const absorbed=Math.min(this.armor||0,amount);
      this.armor=Math.max(0,(this.armor||0)-absorbed);
      amount-=absorbed;
      if(amount<=0){this.damageFlash=0.18;this.lastDamageTime=this.gameTime;return;}

      this.health -= amount;
      this.damageFlash = 0.5;
      this.invulnerable = 0.8;
      this.lastDamageTime = this.gameTime;
      // NOTE: no generic 'hit' sound here — the zombie's own bite sound plays
      // at the attack site, and a generic hit on top of it sounded wrong.

      // Camera shake
      this.cameraShake = 0.35;

      if (this.health <= 0) {
        this.health = 0;
        this.gameOver();
      }
    },

    /**
     * Game over
     */
    gameOver: function() {
      this.isPlaying = false;
      this.showMessage('GAME OVER', 99999);
      if (this.onGameOver) this.onGameOver();
    },

    /**
     * Pause game
     */
    pause: function() {
      this.isPaused = true;
    },

    /**
     * Resume game
     */
    resume: function() {
      this.isPaused = false;
      PSXAudio.resume();
    },

    /**
     * Set game mode
     */
    setGameMode: function(mode) {
      this.gameMode = mode;
    },

    /**
     * Set camera mode
     */
    setCameraMode: function(mode) {
      this.cameraMode = mode;
    },

    /**
     * Add score
     */
    addScore: function(points) {
      this.score += points;
    },

    /**
     * Get player
     */
    getPlayer: function() {
      return this.player;
    },

    /**
     * Get scene
     */
    getScene: function() {
      return this.scene;
    },

    /**
     * Get camera
     */
    getCamera: function() {
      return this.camera;
    },

    /**
     * Get scene manager
     */
    getSceneManager: function() {
      return this.sceneManager;
    },
  };

  global.PSXGame = PSXGame;

})(typeof window !== 'undefined' ? window : this);
