/* ============================================================
   PSX RETRO 3D ENGINE - Demo Level
   Production hardening pass: lifecycle, timing, diagnostics, cleanup
   Deserted city street at night - survival horror
   ============================================================ */
(function(global) {
  'use strict';

  const PSXDemoLevel = {
    scene: null,
    camera: null,
    game: null,
    player: null,
    sceneManager: null,
    enemies: [],
    items: [],
    doors: [],
    lights: [],
    rainParticles: null,
    lightningTimer: 0,
    lightningFlash: 0,
    ambientSounds: [],
    fireFx: [],
    isLoaded: false,

    // Runtime state is owned by this level instance, never by the render loop.
    simulationTime: 0,
    weatherTimer: 0,
    _updateWarnings: 0,
    _ownedSceneObjects: [],
    _lastKnownRaining: false,

    /**
     * Load demo level
     */
    load: function(game) {
      if (!game || typeof game.getScene !== 'function' ||
          typeof game.getCamera !== 'function' ||
          typeof game.getSceneManager !== 'function' ||
          typeof game.getPlayer !== 'function') {
        throw new Error('[PSX] Cannot load demo level: invalid game adapter.');
      }

      this.game = game;
      this.scene = game.getScene();
      this.camera = game.getCamera();
      this.sceneManager = game.getSceneManager();
      this.player = game.getPlayer();

      if (!this.scene || !this.sceneManager || !this.player) {
        throw new Error('[PSX] Cannot load demo level: scene, manager or player is missing.');
      }

      // Make loading idempotent. The manager arrays are shared with the game,
      // so clear them in-place instead of replacing references held elsewhere.
      this.isLoaded = false;
      if (typeof this.sceneManager.clearScene === 'function') {
        this.sceneManager.clearScene();
      }
      ['colliders', 'interactiveObjects', 'enemies', 'platforms', 'slopePlatforms'].forEach(function(key) {
        const list = this.sceneManager[key];
        if (Array.isArray(list)) list.length = 0;
      }.bind(this));

      this.enemies = [];
      this.items = [];
      this.doors = [];
      this.windows = [];
      this.lights = [];
      this.ambientSounds = [];
      this.fireFx = [];
      this.acidProjectiles = [];
      this.playgroundSwings = [];
      this.cars = [];
      this.rainParticles = null;
      this.playgroundSeesaw = null;
      this.simulationTime = 0;
      this.weatherTimer = 0;
      this.lightningTimer = 0;
      this.lightningFlash = 0;
      this._flashColorDark = new THREE.Color(0x08080f);
      this._flashColorBright = new THREE.Color(0x3a3a5a);
      this._flashColor = new THREE.Color();
      this._nightColor = new THREE.Color(0x08080f);
      this._dayColor = new THREE.Color(0x8094a0);
      this._cycleSky = new THREE.Color();

      this.setupLighting();
      this.setupCompactTown();
      this.setupRain();
      this.setupAudio();

      this.player.position.set(0, 0, 43);
      this.player.rotation.set(0, Math.PI, 0);
      this.player.visible = true;

      // clearScene removes all children, including the player and camera.
      if (this.player.parent !== this.scene) this.scene.add(this.player);
      if (this.camera && this.camera.parent !== this.scene) this.scene.add(this.camera);

      this.startWaves();
      this.isLoaded = true;
      console.log('[PSX] Demo level loaded', this.getDiagnostics());
    },

    /** A small, readable post-apocalyptic town built around a central square. */
    setupCompactTown: function() {
      const sm = this.sceneManager;
      const addBox = function(x, y, z, w, h, d, color, solid) {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d),
          new THREE.MeshLambertMaterial({ color: color, flatShading: true }));
        mesh.position.set(x, y + h / 2, z);
        mesh.castShadow = true; mesh.receiveShadow = true;
        this.scene.add(mesh);
        if (solid) sm.colliders.push({ object: mesh,
          box: new THREE.Box3(new THREE.Vector3(x-w/2, y, z-d/2), new THREE.Vector3(x+w/2, y+h, z+d/2)) });
        return mesh;
      }.bind(this);
      const addSurface = function(x,z,w,d,key,type,color,repeatX,repeatZ,y) {
        const tex=(type==='asphalt'||type==='tile')?null:PSXTexture.getTexture(key,128,128,type,{color:color,bpp:24});
        if(tex){tex.wrapS=tex.wrapT=THREE.RepeatWrapping; tex.repeat.set(repeatX||1,repeatZ||1);}
        // Flat worn asphalt and pavement stay continuous at a distance; tiny
        // repeating road/paver tiles alias into distracting black-white bands.
        const mat=tex?new THREE.MeshLambertMaterial({map:tex}):new THREE.MeshLambertMaterial({color:color});
        const mesh=new THREE.Mesh(new THREE.PlaneGeometry(w,d),mat);
        mesh.rotation.x=-Math.PI/2; mesh.position.set(x,y||0.015,z); mesh.receiveShadow=true; this.scene.add(mesh); return mesh;
      }.bind(this);
      const ground = new THREE.Mesh(new THREE.PlaneGeometry(190, 150),
        new THREE.MeshLambertMaterial({ map: PSXTexture.getTexture('town_grass',128,128,'grass',{color:0x4a5139,bpp:24}) }));
      ground.rotation.x = -Math.PI / 2; ground.position.set(40,-0.03,0);
      if(ground.material.map){ground.material.map.wrapS=ground.material.map.wrapT=THREE.RepeatWrapping;ground.material.map.repeat.set(19,15);}
      this.scene.add(ground);

      // Town limits and two connected streets, with a central square.
      addSurface(0,0,9,88,'town_road_main','asphalt',0x303234,1,10,0.012);
      addSurface(0,3,42,9,'town_road_cross','asphalt',0x343638,5,1,0.014);
      addSurface(-12,3,10,11,'town_square','tile',0x625d50,3,3,0.018);
      for(let z=-39;z<=39;z+=5.2) addBox(0,0.028,z,0.12,0.012,1.45,0xb39b5d,false);
      // Raised pavements and curbs frame the asphalt streets.
      [-5.6,5.6].forEach(function(x){addSurface(x,0,2.2,88,'town_sidewalk_'+x,'tile',0x62605a,2,14,0.025); addBox(x<0?-4.45:4.45,0,-0.5,0.18,0.18,88,0x77736a,false);});
      [-2.6,8.6].forEach(function(z){addSurface(0,z,42,2.2,'town_sidewalk_cross_'+z,'tile',0x62605a,7,2,0.027); addBox(0,0,z<3?-1.45:7.45,42,0.18,0.18,0x77736a,false);});
      addSurface(-18,27,8,12,'town_sand_west','noise',0x897b59,2,3,0.01);
      addSurface(17,0,8,74,'town_grass_east','grass',0x46503a,2,10,0.005);
      // Zebra crossing at the park approach and worn stop markings.
      for(let i=0;i<7;i++) addBox(13+i*0.55,0.03,8.05,0.28,0.012,2.2,0x817b67,false);
      for(let i=0;i<5;i++) addBox(-4.6+i*0.48,0.03,7.5,0.3,0.012,1.7,0x817b67,false);
      const streetSign=function(label,x,z,boardColor){
        addBox(x,0,z,0.09,2.1,0.09,0x494943,false);
        const canvas=document.createElement('canvas');canvas.width=256;canvas.height=96;
        const ctx=canvas.getContext('2d');ctx.fillStyle=boardColor;ctx.fillRect(5,5,246,86);
        ctx.strokeStyle='#c0b99f';ctx.lineWidth=5;ctx.strokeRect(7,7,242,82);
        ctx.fillStyle='#e5ddc4';ctx.font='bold 34px monospace';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(label,128,49);
        const tex=new THREE.CanvasTexture(canvas);tex.magFilter=THREE.NearestFilter;
        const face=new THREE.Mesh(new THREE.PlaneGeometry(1.8,0.68),new THREE.MeshBasicMaterial({map:tex,side:THREE.DoubleSide}));
        face.position.set(x,2.05,z+0.06);this.scene.add(face);
      }.bind(this);
      streetSign('STOP',-5.4,8.5,'#713a32'); streetSign('PARK',18.5,9.1,'#44503b'); streetSign('CLINIC',-5.5,-12,'#48554d');
      addBox(-17, 0, 3, 0.2, 0.015, 8, 0xb7aa76, false);
      // Broken street markings and cracked-road patches.
      [-37,-31,-8,-2,13,20].forEach(function(z) { addBox(0,0.025,z,0.18,0.01,2.2,0x8b8061,false); });
      [[-3,-14],[3,-29],[-2,24],[4,8]].forEach(function(p) { addBox(p[0],0.03,p[1],2.5,0.02,1.2,0x383a38,false); });

      // Small perimeter blocks: clinic, grocer, homes, workshop and chapel.
      const b = [
        {x:-12,z:-17,w:10,h:10,d:8,c:0x804b3d,label:'HOSPITAL',type:'office',style:'hospital'},
        {x:-12,z:-34,w:9,h:5,d:8,c:0x72533f,label:'GROCER',type:'shop',style:'shop'},
        {x:12,z:-16,w:9,h:6,d:8,c:0x75493b,label:'HOME',type:'apartment',style:'home'},
        {x:12,z:-33,w:10,h:8,d:8,c:0x625443,label:'WORKSHOP',type:'warehouse',style:'workshop'},
        {x:-12,z:20,w:9,h:5,d:8,c:0x72503d,label:'SAFEHOUSE',type:'apartment',style:'safehouse'},
        {x:12,z:20,w:9,h:5,d:8,c:0x80503e,label:'CHAPEL',type:'office',style:'chapel'},
        {x:-12,z:37,w:10,h:7,d:8,c:0x8a5743,label:'SCHOOL',type:'office',style:'school'},
        {x:12,z:37,w:10,h:7,d:8,c:0x665342,label:'DEPOT',type:'warehouse',style:'depot'}
      ];
      b.forEach(function(v) {
        this.createBuilding(v.x,v.z,v.w,v.h,v.d,v.c,v.type,{enterable:true,doorLabel:v.label,interiorStyle:v.style});
        // Rooftop salvage breaks up the silhouette; each building has a unique sign.
        addBox(v.x,v.h+0.15,v.z-1.9,1.25,0.65,0.85,0x343639,false);
        addBox(v.x+(v.x<0?-2.6:2.6),v.h+0.15,v.z+1.7,0.8,0.4,0.8,0x45433c,false);
        const face = v.x < 0 ? v.x + v.w/2 + 0.16 : v.x - v.w/2 - 0.16;
        addBox(face,v.h>5?3.65:3.05,v.z,0.2,0.55,3.6,
          v.label==='CLINIC'?0x68766d:v.label==='GROCER'?0x8c6841:0x443a31,false);
        const signCanvas=document.createElement('canvas'); signCanvas.width=256; signCanvas.height=64;
        const signCtx=signCanvas.getContext('2d');
        signCtx.fillStyle='#252521'; signCtx.fillRect(0,0,256,64);
        signCtx.fillStyle='#d1bb83'; signCtx.font='bold 30px monospace';
        signCtx.textAlign='center'; signCtx.textBaseline='middle'; signCtx.fillText(v.label,128,34);
        const signTex=new THREE.CanvasTexture(signCanvas); signTex.magFilter=THREE.NearestFilter;
        const signFace=new THREE.Mesh(new THREE.PlaneGeometry(3.2,0.4),new THREE.MeshBasicMaterial({map:signTex}));
        signFace.position.set(face+(v.x<0?0.12:-0.12),v.h>5?3.65:3.05,v.z);
        signFace.rotation.y=v.x<0?Math.PI/2:-Math.PI/2; this.scene.add(signFace);
        [-2.2,2.2].forEach(function(dz) {
          addBox(face,2.75,v.z+dz,0.1,0.13,1.75,0x765d3f,false);
          addBox(face,2.75,v.z+dz,0.1,1.75,0.13,0x765d3f,false);
        });
        addBox(v.x<0?v.x+v.w/2+0.8:v.x-v.w/2-0.8,0,v.z+3.6,1.15,0.38,0.75,0x37342f,true);
        const bulb=new THREE.PointLight(0xffad57,0.32,6);
        bulb.position.set(face,2.7,v.z); this.scene.add(bulb); this.lights.push(bulb);
      }.bind(this));

      // A three-storey exterior fire escape gives the hospital a readable
      // civic silhouette and a believable emergency exit on its west wall.
      const fireEscape=new THREE.Group();fireEscape.position.set(-17.65,0,-17);this.scene.add(fireEscape);
      const escapeSteel=new THREE.MeshLambertMaterial({color:0x4e514c,flatShading:true});
      const escapeRust=new THREE.MeshLambertMaterial({color:0x684632,flatShading:true});
      const landings=[[3.25,-2.25],[6.5,2.25],[7.9,-2.25]];
      landings.forEach(function(p){
        const platform=new THREE.Mesh(new THREE.BoxGeometry(1.45,0.12,1.55),escapeSteel);platform.position.set(0.72,p[0],p[1]);fireEscape.add(platform);
        [-0.02,1.46].forEach(function(x){
          const rail=new THREE.Mesh(new THREE.BoxGeometry(0.07,0.92,1.55),escapeSteel);rail.position.set(x,p[0]+0.5,p[1]);fireEscape.add(rail);
          for(let z=-0.55;z<=0.56;z+=0.55){const upright=new THREE.Mesh(new THREE.BoxGeometry(0.08,0.98,0.08),escapeSteel);upright.position.set(x,p[0]+0.5,p[1]+z);fireEscape.add(upright);}
        });
      });

      // Weathered triage canopy over the hospital's street entrance. The open
      // bay keeps the doorway readable while the striped fascia and posts
      // give this block a distinct civic landmark at street level.
      const triage=new THREE.Group();triage.position.set(-6.15,0,-17);this.scene.add(triage);
      const canopyMetal=new THREE.MeshLambertMaterial({color:0x555954,flatShading:true});
      const canopyCanvas=new THREE.MeshLambertMaterial({color:0x8b473b,flatShading:true});
      const canopyTop=new THREE.Mesh(new THREE.BoxGeometry(2.45,0.16,5.25),canopyMetal);
      canopyTop.position.set(0,2.86,0);triage.add(canopyTop);
      const fascia=new THREE.Mesh(new THREE.BoxGeometry(0.12,0.52,5.05),canopyCanvas);
      fascia.position.set(1.18,2.52,0);triage.add(fascia);
      [-2.32,2.32].forEach(function(z){
        const post=new THREE.Mesh(new THREE.BoxGeometry(0.14,2.72,0.14),canopyMetal);
        post.position.set(-0.98,1.36,z);triage.add(post);
        const foot=new THREE.Mesh(new THREE.BoxGeometry(0.34,0.12,0.34),canopyCanvas);
        foot.position.set(-0.98,0.08,z);triage.add(foot);
      });
      const triageSignCanvas=document.createElement('canvas');triageSignCanvas.width=256;triageSignCanvas.height=64;
      const triageCtx=triageSignCanvas.getContext('2d');triageCtx.fillStyle='#303633';triageCtx.fillRect(0,0,256,64);
      triageCtx.fillStyle='#d7cba7';triageCtx.font='bold 27px monospace';triageCtx.textAlign='center';triageCtx.textBaseline='middle';triageCtx.fillText('TRIAGE / ER',128,33);
      const triageTex=new THREE.CanvasTexture(triageSignCanvas);triageTex.magFilter=THREE.NearestFilter;
      const triageSign=new THREE.Mesh(new THREE.PlaneGeometry(2.25,0.48),new THREE.MeshBasicMaterial({map:triageTex}));
      triageSign.position.set(1.27,2.5,0);triageSign.rotation.y=Math.PI/2;triage.add(triageSign);
      for(let i=0;i<5;i++){
        const stripe=new THREE.Mesh(new THREE.BoxGeometry(0.035,0.34,0.72),canopyMetal);
        stripe.position.set(1.255,2.52,-1.44+i*0.72);triage.add(stripe);
      }
      for(let n=0;n<8;n++){
        const stepA=new THREE.Mesh(new THREE.BoxGeometry(1.34,0.09,0.46),n%3===0?escapeRust:escapeSteel);stepA.position.set(0.72,3.48+n*0.39,-1.75+n*0.54);fireEscape.add(stepA);
        const stepB=new THREE.Mesh(new THREE.BoxGeometry(1.34,0.09,0.46),n%3===0?escapeRust:escapeSteel);stepB.position.set(0.72,6.62+n*0.16,1.75-n*0.54);fireEscape.add(stepB);
      }
      [-0.02,1.46].forEach(function(x){
        const ladderSide=new THREE.Mesh(new THREE.BoxGeometry(0.07,9.5,0.07),escapeSteel);ladderSide.position.set(x,4.85,-3.15);fireEscape.add(ladderSide);
        for(let y=0.7;y<9.5;y+=0.42){const rung=new THREE.Mesh(new THREE.BoxGeometry(1.48,0.055,0.055),escapeRust);rung.position.set(0.72,y,-3.15);fireEscape.add(rung);}
      });

      // Searchable supplies placed just inside each front door.
      // Living NPCs reanimate as hostile zombies after death.
      this.createTownSurvivor(new THREE.Vector3(-5.8,0,-17), 'medic');
      this.createTownSurvivor(new THREE.Vector3(-5.8,0,37), 'caretaker');
      this.createTownSurvivor(new THREE.Vector3(7.5,0,-16),'civilian');
      this.createTownSurvivor(new THREE.Vector3(7.5,0,20),'scavenger');
      [
        [-10.2,0.5,-17,'health',25,0xaa3322],[-10.2,0.5,-34,'ammo',18,0x68704a],
        [10.2,0.5,-16,'ammo',12,0x68704a],[10.2,0.5,-33,'health',20,0xaa3322],
        [-10.2,0.5,20,'ammo',20,0x68704a],[10.2,0.5,20,'health',25,0xaa3322],
        [-10.2,0.5,37,'health',15,0xaa3322],[10.2,0.5,37,'ammo',15,0x68704a],
        [11.3,0.52,-32,'shotgun',1,0x55432e],[ -10.8,0.5,36,'shotgunAmmo',10,0x285b91]
      ].forEach(function(it){this.createItem(it[0],it[1],it[2],it[3],it[4],it[5]);}.bind(this));

      // Fresh food salvage: grocer shelves, a school kitchen and two homes.
      // Every item is a modeled, usable pickup that feeds the survival meters.
      [
        [-14.1,0.42,-35.5,'apple',1,0xb94332],[-12,0.42,-35.5,'pear',1,0x84934b],[-9.9,0.42,-35.5,'carrot',1,0xd27c32],
        [-14.1,0.42,-33.1,'bread',1,0x9c7042],[-12,0.42,-33.1,'cake',1,0xd8bfa0],[-9.9,0.42,-33.1,'tomato',1,0xb74735],
        [-14.5,0.42,36.2,'berries',1,0x65486c],[-11.7,0.42,36.2,'pie',1,0xb78348],[-9.1,0.42,36.2,'milk',1,0xd8d3c1],
        [10.3,0.42,-17.2,'cabbage',1,0x72834b],[13.4,0.42,-14.7,'orange',1,0xd7832f],[-13.8,0.42,20.6,'jerky',1,0x754a34]
      ].forEach(function(it){this.createItem(it[0],it[1],it[2],it[3],it[4],it[5]);}.bind(this));

      // Food, clean water and antibiotics support the new survival meters.
      [[-10.5,0.45,-34,'cannedFood',1,0x79643a],[ -13,0.45,-34,'water',1,0x3b7890],
        [-10.3,0.45,-17,'antibiotics',1,0x68734a],[10.5,0.45,20,'cannedFood',1,0x79643a],
        [10.5,0.45,-33,'water',1,0x3b7890],[-13,0.45,37,'antibiotics',1,0x68734a]
      ].forEach(function(it){this.createItem(it[0],it[1],it[2],it[3],it[4],it[5]);}.bind(this));

      // Ten practical survival finds, each with its own pickup model/effect.
      [
        [-13,0.42,-17,'bandage',1,0xbba98e],[-15,0.42,-17,'medkit',1,0x9c2720],
        [10.5,0.42,-16,'armorPlate',1,0x66706a],[-13,0.42,-34,'energyDrink',1,0x9b813f],
        [10.5,0.42,-33,'adrenaline',1,0xa53428],[-13,0.42,20,'painkillers',1,0xb3a57d],
        [10.5,0.42,20,'battery',1,0x596e43],[-13,0.42,37,'toolkit',1,0x59625b],
        [10.5,0.42,37,'flare',1,0xc34a25],[0.2,0.42,-7,'noisemaker',1,0x555951]
      ].forEach(function(it){this.createItem(it[0],it[1],it[2],it[3],it[4],it[5]);}.bind(this));

      // Three wrecks make the square feel recently abandoned.
      this.createCar(-2.3,-6.8,Math.PI/2,0x55534b);
      this.createCar(2.6,9.0,Math.PI/2,0x55413b);
      this.createCar(7.2,29,Math.PI/2,0x4b5550);
      this.createBurningWreck(-2.2,-24,0x41322a);

      // Fenced children's playground on the eastern edge of the square.
      addBox(27,0,26,14,0.08,17,0x454739,false);
      addSurface(27,26,13.5,16.5,'park_grass','grass',0x52603d,3,4,0.05);
      addSurface(26,26,6,8,'park_sand','noise',0x98835b,2,2,0.057);
      const parkRail=new THREE.MeshLambertMaterial({color:0x55534a,flatShading:true});
      // Low fence rails, deliberately broken open toward the square.
      [[20,26,0.16,17],[34,26,0.16,17],[22.5,17.5,5,0.16],[31.5,17.5,5,0.16],[27,34.5,5,0.16]].forEach(function(f){
        const rail=new THREE.Mesh(new THREE.BoxGeometry(f[2],0.1,f[3]),parkRail);
        rail.position.set(f[0],0.8,f[1]); this.scene.add(rail);
        this.sceneManager.colliders.push({object:rail,box:new THREE.Box3().setFromObject(rail)});
        const n=Math.max(2,Math.floor((f[2]+f[3])/1.5));
        for(let i=0;i<n;i++){
          const t=i/(n-1), px=f[0]+(f[2]>1?(t-0.5)*f[2]:0), pz=f[1]+(f[3]>1?(t-0.5)*f[3]:0);
          const post=new THREE.Mesh(new THREE.BoxGeometry(0.12,1.1,0.12),parkRail);
          post.position.set(px,0.55,pz); this.scene.add(post);
          this.sceneManager.colliders.push({object:post,box:new THREE.Box3().setFromObject(post)});
        }
      }.bind(this));
      addSurface(27,13,2.2,9,'park_path','tile',0x625d4b,2,5,0.06);
      // Readable climbing tower and sloped slide replace the old oversized blocks.
      const playWood=new THREE.MeshLambertMaterial({color:0x725239,flatShading:true});
      [[24.1,24.1],[25.9,24.1],[24.1,25.9],[25.9,25.9]].forEach(function(p){
        const post=new THREE.Mesh(new THREE.BoxGeometry(0.14,1.65,0.14),playWood);post.position.set(p[0],0.82,p[1]);this.scene.add(post);
        this.sceneManager.colliders.push({object:post,box:new THREE.Box3().setFromObject(post)});
      }.bind(this));
      addBox(25,1.2,25,2.0,0.16,2.0,0x795638,true);
      addBox(25,2.05,25,2.05,0.14,2.05,0x4f5943,false);
      addBox(24.05,1.58,25,0.1,0.62,1.8,0x6d5036,false);
      addBox(25.95,1.58,25,0.1,0.62,1.8,0x6d5036,false);
      const slideGroup=new THREE.Group();slideGroup.position.set(25.85,0.63,27.0);slideGroup.rotation.x=0.3;this.scene.add(slideGroup);
      const slideMat=new THREE.MeshLambertMaterial({color:0x9b4936,flatShading:true});
      const slideDeck=new THREE.Mesh(new THREE.BoxGeometry(1.12,0.1,3.15),slideMat);slideDeck.position.y=-0.1;slideGroup.add(slideDeck);
      this.sceneManager.colliders.push({object:slideDeck,box:new THREE.Box3().setFromObject(slideDeck)});
      [-0.53,0.53].forEach(function(sx){const rail=new THREE.Mesh(new THREE.BoxGeometry(0.08,0.22,3.15),slideMat);rail.position.set(sx,0.03,0);slideGroup.add(rail);this.sceneManager.colliders.push({object:rail,box:new THREE.Box3().setFromObject(rail)});}.bind(this));
      const swingMetal=new THREE.MeshLambertMaterial({color:0x45484a});
      [-1.5,1.5].forEach(function(dx){
        const leg=new THREE.Mesh(new THREE.CylinderGeometry(0.07,0.09,2.5,6),swingMetal);
        leg.position.set(29+dx,1.25,22); this.scene.add(leg);
        this.sceneManager.colliders.push({object:leg,box:new THREE.Box3().setFromObject(leg)});
      }.bind(this));
      addBox(29,2.45,22,3.2,0.14,0.14,0x45484a,false);
      const swingPivot=new THREE.Group(); swingPivot.position.set(29,2.35,22); this.scene.add(swingPivot);
      [-0.7,0.7].forEach(function(dx){
        [-0.22,0.22].forEach(function(dz){
          const chain=new THREE.Mesh(new THREE.CylinderGeometry(0.025,0.025,1.42,5),swingMetal);
          chain.position.set(dx,-0.7,dz); swingPivot.add(chain);
        });
      });
      const swingSeat=new THREE.Mesh(new THREE.BoxGeometry(1.45,0.14,0.62),new THREE.MeshLambertMaterial({color:0x765037}));
      swingSeat.position.set(0,-1.42,0); swingSeat.castShadow=true; swingPivot.add(swingSeat);
      const swingTarget=new THREE.Object3D();swingTarget.position.set(29,0.65,22);this.scene.add(swingTarget);
      swingTarget.userData={type:'swing',interactive:true,onInteract:function(){swingTarget.userData.velocity+=swingTarget.userData.angle>=0?-1.7:1.7;if(this.game)this.game.showMessage('Swing pushed',1300);}.bind(this),angle:0,velocity:0,pivot:swingPivot,seat:swingSeat};
      this.sceneManager.interactiveObjects.push(swingTarget);this.playgroundSwings.push(swingTarget);
      const swingCollider={object:swingSeat,box:new THREE.Box3().setFromObject(swingSeat)};this.sceneManager.colliders.push(swingCollider);swingTarget.userData.colliderEntry=swingCollider;
      // A seesaw with a visible central axle, rather than a loose floating plank.
      const seePivot=new THREE.Group();seePivot.position.set(29,0.42,30);this.scene.add(seePivot);
      const seeBoard=new THREE.Mesh(new THREE.BoxGeometry(2.8,0.16,0.26),new THREE.MeshLambertMaterial({color:0xb25739}));seeBoard.position.y=0.12;seePivot.add(seeBoard);
      const axle=new THREE.Mesh(new THREE.CylinderGeometry(0.38,0.38,0.46,6),swingMetal);axle.position.set(0,0.18,0);this.scene.add(axle);
      const seesawCollider={object:seeBoard,box:new THREE.Box3().setFromObject(seeBoard)};this.sceneManager.colliders.push(seesawCollider);
      const seesaw={time:0,pivot:seePivot,collider:seesawCollider,board:seeBoard};this.playgroundSeesaw=seesaw;

      // The opening has a real hinged gate; E swings it inward into the park.
      const parkGate=new THREE.Group();parkGate.position.set(24.7,0,17.5);this.scene.add(parkGate);
      const gateLeaf=new THREE.Group();parkGate.add(gateLeaf);
      const gateMat=new THREE.MeshLambertMaterial({color:0x5b5040,flatShading:true});
      const gateBar=new THREE.Mesh(new THREE.BoxGeometry(4.5,0.14,0.12),gateMat);gateBar.position.set(2.25,1.65,0);gateLeaf.add(gateBar);
      for(let gx=0.15;gx<4.5;gx+=0.58){const bar=new THREE.Mesh(new THREE.BoxGeometry(0.1,1.75,0.12),gateMat);bar.position.set(gx,0.9,0);gateLeaf.add(bar);}
      parkGate.userData={type:'door',interactive:true,isOpen:false,doorLabel:'Park gate',closedRotY:0,openRotY:-Math.PI*0.48,pivot:parkGate};
      this.sceneManager.interactiveObjects.push(parkGate);this.doors.push(parkGate);
      this.sceneManager.colliders.push({object:parkGate,door:parkGate,box:new THREE.Box3().setFromObject(parkGate)});
      parkGate.updateMatrixWorld(true);this.refreshDoorCollider(parkGate);

      // Central water point, barricades, debris and a few survivors' supplies.
      addBox(-12,0,3,1.1,1.4,1.1,0x46504d,true);
      addBox(-1,0,-6,5,1.2,1.1,0x514432,true);
      addBox(2,0,-5,1.2,0.7,2.4,0x514432,true);
      addBox(8,0,6,2.2,0.7,0.8,0x423b30,true);
      addBox(-6,0,15,1.8,0.35,1.2,0x4a443a,true);
      // Scattered dead trees and lamp posts give the compact map a skyline.
      [[-21,-27],[21,-28],[-20,29],[38,29]].forEach(function(p) {
        addBox(p[0],0,p[1],0.45,3.2,0.45,0x302a23,true);
        addBox(p[0]+0.8,2.1,p[1],1.9,0.28,0.35,0x343638,false);
        const lamp = new THREE.PointLight(0xffb86a, 0.65, 12);
        lamp.position.set(p[0]+1.2,2.2,p[1]); this.scene.add(lamp); this.lights.push(lamp);
      }.bind(this));

      // Distinct street props to break up the empty blocks: fire hydrants,
      // dead trees, scrub, market awnings and short safety railings.
      [[-5.2,-4],[5.3,15],[16,5]].forEach(function(p){
        const red=new THREE.MeshLambertMaterial({color:0x84372c,flatShading:true});
        const base=new THREE.Mesh(new THREE.CylinderGeometry(0.16,0.2,0.48,7),red);base.position.set(p[0],0.24,p[1]);this.scene.add(base);
        const cap=new THREE.Mesh(new THREE.CylinderGeometry(0.1,0.12,0.12,7),red);cap.position.set(p[0],0.54,p[1]);this.scene.add(cap);
        [-1,1].forEach(function(s){const nozzle=new THREE.Mesh(new THREE.CylinderGeometry(0.065,0.075,0.18,6),red);nozzle.rotation.z=Math.PI/2;nozzle.position.set(p[0]+s*0.17,0.35,p[1]);this.scene.add(nozzle);}.bind(this));
        sm.colliders.push({object:base,box:new THREE.Box3().setFromObject(base)});
      }.bind(this));
      [[-21,-10],[21,-10],[-21,12],[21,39],[38,6]].forEach(function(p){
        const trunk=new THREE.Mesh(new THREE.CylinderGeometry(0.14,0.23,2.1,5),new THREE.MeshLambertMaterial({color:0x49382a,flatShading:true}));trunk.position.set(p[0],1.05,p[1]);this.scene.add(trunk);
        const crown=new THREE.Mesh(new THREE.ConeGeometry(1.05,2.4,5),new THREE.MeshLambertMaterial({color:0x46523b,flatShading:true}));crown.position.set(p[0],2.55,p[1]);this.scene.add(crown);
        sm.colliders.push({object:trunk,box:new THREE.Box3().setFromObject(trunk)});
      }.bind(this));
      [[-20,-7],[-20,-5],[-20,-3],[19,13],[19,15],[19,17]].forEach(function(p){const shrub=new THREE.Mesh(new THREE.DodecahedronGeometry(0.62,0),new THREE.MeshLambertMaterial({color:0x414a35,flatShading:true}));shrub.position.set(p[0],0.4,p[1]);shrub.scale.set(1.5,0.8,1);this.scene.add(shrub);}.bind(this));
      [[-18,4],[19,-4]].forEach(function(p){
        const stall=new THREE.Group();stall.position.set(p[0],0,p[1]);this.scene.add(stall);
        const wood=new THREE.MeshLambertMaterial({color:0x604932,flatShading:true});
        const top=new THREE.Mesh(new THREE.BoxGeometry(2.8,0.16,1.05),wood);top.position.y=1.05;stall.add(top);
        for(let sx of [-1.25,1.25])for(let sz of [-0.42,0.42]){const post=new THREE.Mesh(new THREE.BoxGeometry(0.1,2,0.1),wood);post.position.set(sx,1,sz);stall.add(post);}
        const canopy=new THREE.Mesh(new THREE.BoxGeometry(3.15,0.12,1.35),new THREE.MeshLambertMaterial({color:p[0]<0?0x76503a:0x596449,flatShading:true}));canopy.position.y=2.04;stall.add(canopy);
        for(let i=0;i<5;i++){const goods=new THREE.Mesh(new THREE.BoxGeometry(0.25,0.22,0.22),new THREE.MeshLambertMaterial({color:[0x897447,0x6c7350,0x8b4334][i%3],flatShading:true}));goods.position.set(-0.9+i*0.45,1.23,0.1);stall.add(goods);}
        const blocker=new THREE.Mesh(new THREE.BoxGeometry(2.4,0.9,0.65),wood);blocker.position.set(0,0.45,0.2);stall.add(blocker);sm.colliders.push({object:blocker,box:new THREE.Box3().setFromObject(blocker)});
      }.bind(this));
      [[-7,13],[7,13]].forEach(function(p){
        const railMat=new THREE.MeshLambertMaterial({color:0x565650,flatShading:true});
        const rail=new THREE.Mesh(new THREE.BoxGeometry(4,0.12,0.12),railMat);rail.position.set(p[0],0.75,p[1]);this.scene.add(rail);
        for(let i=-2;i<=2;i++){const post=new THREE.Mesh(new THREE.BoxGeometry(0.12,0.9,0.12),railMat);post.position.set(p[0]+i*0.95,0.45,p[1]);this.scene.add(post);sm.colliders.push({object:post,box:new THREE.Box3().setFromObject(post)});}
      }.bind(this));

      // A second, connected district extends the town east to the bus terminal.
      this.buildEastDistrict();

      // Zombies occupy the approaches and square; spawn routes stay inside town.
      [[0,-31],[-5,5],[6,16],[0,31]].forEach(function(p,i) {
        const z = PSXCharacter.createZombie({ name:'town_zombie_'+i, position:new THREE.Vector3(p[0],0,p[1]), variant:i===3?4:undefined });
        z.position.set(p[0],0,p[1]); this.scene.add(z); sm.enemies.push(z); this.enemies.push(z);
      }.bind(this));
      // Guaranteed canine enemies in the park and on the school approach.
      [[4,34],[-5,25]].forEach(function(p){const dog=this.createZombieDog(new THREE.Vector3(p[0],0,p[1]));sm.enemies.push(dog);this.enemies.push(dog);this.scene.add(dog);}.bind(this));
      [['brute',-16,1],['spitter',16,4],['stalker',-2,-36],['howler',15,0]].forEach(function(v){const z=this.createSpecialZombie(new THREE.Vector3(v[1],0,v[2]),v[0]);this.scene.add(z);sm.enemies.push(z);this.enemies.push(z);}.bind(this));
      // Player starts at the southern entrance, facing the square.
      this.player.position.set(0,0,43);
      this.player.rotation.set(0,Math.PI,0);
    },

    /** A second, walkable town district with a bus terminal and mixed civic blocks. */
    buildEastDistrict: function() {
      const sm=this.sceneManager, asphalt=0x303438, sidewalk=0x625f55;
      const surface=function(x,z,w,d,color,y){const m=new THREE.Mesh(new THREE.PlaneGeometry(w,d),new THREE.MeshLambertMaterial({color:color}));m.rotation.x=-Math.PI/2;m.position.set(x,y||0.012,z);m.receiveShadow=true;this.scene.add(m);return m;}.bind(this);
      const block=function(x,y,z,w,h,d,color,solid){const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),new THREE.MeshLambertMaterial({color:color,flatShading:true}));m.position.set(x,y+h/2,z);m.castShadow=true;m.receiveShadow=true;this.scene.add(m);if(solid)sm.colliders.push({object:m,box:new THREE.Box3().setFromObject(m)});return m;}.bind(this);
      // Connector avenue, two cross streets, broad sidewalks, curbs and lane paint.
      surface(61,0,82,8,asphalt,0.015); surface(74,0,8,78,asphalt,0.016);
      surface(61,-23,66,6,0x35383a,0.014); surface(61,24,66,6,0x35383a,0.014);
      [-4.7,4.7].forEach(function(z){surface(61,z,82,1.45,sidewalk,0.026);block(61,0,z<0?-5.55:5.55,82,0.16,0.16,0x817c70,false);});
      [69.3,78.7].forEach(function(x){surface(x,0,1.4,78,sidewalk,0.026);block(x,0,0,0.16,0.16,78,0x817c70,false);});
      for(let x=23;x<101;x+=5.5)block(x,0.035,0,0.13,0.018,1.4,0xa49b83,false);
      for(let z=-35;z<36;z+=5)block(74,0.035,z,1.35,0.018,0.13,0xa49b83,false);
      // Plazas, planted strips and a little street furniture make the extension read as a district.
      surface(52,-13,14,9,0x645f52,0.018);surface(91,13,16,11,0x625e53,0.018);
      surface(48,17,5,12,0x4b563d,0.01);surface(96,-17,6,12,0x4b563d,0.01);
      [[47,26],[47,30],[101,-16],[103,-20],[45,-28],[100,29]].forEach(function(p){
        const trunk=block(p[0],0,p[1],0.22,2.1,0.22,0x554332,false);
        const crown=new THREE.Mesh(new THREE.DodecahedronGeometry(0.95,1),new THREE.MeshLambertMaterial({color:0x46523a,flatShading:true}));crown.position.set(p[0],2.25,p[1]);crown.scale.set(1,1.2,0.9);this.scene.add(crown);
      }.bind(this));
      [[45,-9],[98,10],[54,28],[95,-30]].forEach(function(p){
        const pole=block(p[0],0,p[1],0.1,2.9,0.1,0x393d3d,false);block(p[0],2.8,p[1],0.38,0.16,0.38,0xc4a667,false);
        const lamp=new THREE.PointLight(0xffc477,0.45,8);lamp.position.set(p[0],2.65,p[1]);this.scene.add(lamp);this.lights.push(lamp);
      }.bind(this));
      // City blocks have different rooflines and usable interiors, instead of repeated cubes.
      [
        {x:55,z:-33,w:11,h:8,d:12,c:0x77513d,t:'apartment',s:'apartment',n:'APARTMENTS'},
        {x:55,z:-15,w:10,h:5.5,d:11,c:0x786143,t:'shop',s:'shop',n:'PHARMACY'},
        {x:55,z:15,w:13,h:10,d:12,c:0x5f5b4d,t:'office',s:'cityhall',n:'CITY HALL'},
        {x:91,z:-33,w:12,h:7,d:12,c:0x72503d,t:'warehouse',s:'workshop',n:'GARAGE'},
        {x:91,z:-15,w:13,h:12,d:13,c:0x665b4d,t:'office',s:'library',n:'LIBRARY'},
        {x:91,z:15,w:12,h:6,d:12,c:0x77513d,t:'shop',s:'shop',n:'MARKET'}
      ].forEach(function(v,i){
        this.createBuilding(v.x,v.z,v.w,v.h,v.d,v.c,v.t,{enterable:true,doorLabel:v.n,interiorStyle:v.s});
        // Cornices, pilasters, segmented roof parapets and bay windows add recognizable street architecture.
        const front=v.z<0?v.z+v.d/2+0.12:v.z-v.d/2-0.12;
        for(let bx=-1;bx<=1;bx++){
          block(v.x+bx*(v.w/2-0.35),0.1,v.z,0.24,v.h-0.2,0.28,i%2?0x8a7154:0x665746,false);
          if(v.h>7)block(v.x+bx*3.0,v.h*0.58,front,1.05,1.45,0.16,0x37454a,false);
        }
        block(v.x,v.h-0.35,v.z,v.w+0.5,0.32,v.d+0.5,0x514c42,false);
        block(v.x,v.h+0.06,v.z,v.w+0.2,0.12,v.d+0.2,0x383936,false);
        const canvas=document.createElement('canvas');canvas.width=256;canvas.height=64;const ctx=canvas.getContext('2d');ctx.fillStyle='#252521';ctx.fillRect(0,0,256,64);ctx.fillStyle='#ddc98f';ctx.font='bold 26px monospace';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(v.n,128,33);
        const sign=new THREE.Mesh(new THREE.PlaneGeometry(3.1,0.62),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(canvas),side:THREE.DoubleSide}));sign.position.set(v.x,Math.min(v.h-0.9,3.8),front+(v.z<0?0.1:-0.1));if(v.z>0)sign.rotation.y=Math.PI;this.scene.add(sign);
      }.bind(this));
      // Terminal shelter, timetable, benches and two enterable, searchable buses.
      block(67.5,3.6,0,5.8,0.18,16.5,0x4d514d,false);block(67.5,3.5,0,0.18,0.14,16.2,0x4d514d,false);
      [64.7,70.3].forEach(function(x){[-7,7].forEach(function(z){block(x,0,z,0.14,3.5,0.14,0x51544e,false);});});
      [-3.5,3.5].forEach(function(z){block(63,0.45,z,2.2,0.12,0.62,0x604a35,true);block(63,0.95,z+0.25,2.2,0.82,0.12,0x604a35,true);});
      const board=block(72,1.8,-8,0.12,1.4,1.7,0x293536,false);board.rotation.y=Math.PI/2;
      this.createTownBus(59,-8,Math.PI/2,0x68756b,'BUS 07');
      this.createTownBus(59,8,Math.PI/2,0x6e5545,'BUS 12');
      // More residents and threats make the extension feel occupied.
      [[52,27],[94,-26],[47,3]].forEach(function(p,i){const s=this.createTownSurvivor(new THREE.Vector3(p[0],0,p[1]),i===0?'medic':'civilian');if(s)this.scene.add(s);}.bind(this));
      [[48,-31],[82,-20],[100,8],[51,30],[98,31]].forEach(function(p,i){const z=PSXCharacter.createZombie({name:'east_district_zombie_'+i,position:new THREE.Vector3(p[0],0,p[1]),variant:i%5});z.position.set(p[0],0,p[1]);this.scene.add(z);sm.enemies.push(z);this.enemies.push(z);}.bind(this));
      [[84,29],[48,0]].forEach(function(p){const dog=this.createZombieDog(new THREE.Vector3(p[0],0,p[1]));this.scene.add(dog);sm.enemies.push(dog);this.enemies.push(dog);}.bind(this));
    },

    /** Create a walkable, searchable bus with a real doorway, seats, cab and loot. */
    createTownBus: function(x,z,yaw,color,labelText) {
      const sm=this.sceneManager, bus=new THREE.Group();bus.position.set(x,0,z);bus.rotation.y=yaw;this.scene.add(bus);
      const livery=document.createElement('canvas');livery.width=256;livery.height=128;const lctx=livery.getContext('2d');const baseColor=new THREE.Color(color);const hex='#'+baseColor.getHexString();lctx.fillStyle=hex;lctx.fillRect(0,0,256,128);lctx.fillStyle='#c5b78d';lctx.fillRect(0,74,256,17);lctx.fillStyle='#343b39';lctx.fillRect(0,96,256,32);lctx.fillStyle='#d3c9a7';lctx.font='bold 22px monospace';lctx.textAlign='center';lctx.fillText(labelText,128,65);lctx.font='bold 11px monospace';lctx.fillText('MESTSKA DOPRAVA  /  09',128,114);for(let i=0;i<85;i++){lctx.fillStyle='rgba(25,22,18,'+(0.08+Math.random()*0.18)+')';lctx.fillRect(Math.random()*256,Math.random()*128,2+Math.random()*8,1+Math.random()*3);}const liveryTex=new THREE.CanvasTexture(livery);liveryTex.wrapS=liveryTex.wrapT=THREE.RepeatWrapping;liveryTex.encoding=THREE.sRGBEncoding;
      const paint=new THREE.MeshLambertMaterial({map:liveryTex,color:0xffffff,flatShading:true}), dark=new THREE.MeshLambertMaterial({color:0x30343a,flatShading:true}), rubber=new THREE.MeshLambertMaterial({color:0x191c20,flatShading:true});
      const glass=new THREE.MeshLambertMaterial({color:0x607986,transparent:true,opacity:0.62,flatShading:true,side:THREE.DoubleSide});
      const part=function(geo,mat,px,py,pz,solid){const m=new THREE.Mesh(geo,mat);m.position.set(px,py,pz);bus.add(m);if(solid){bus.updateMatrixWorld(true);sm.colliders.push({object:m,box:new THREE.Box3().setFromObject(m)});}return m;};
      const busFloor=part(new THREE.BoxGeometry(2.55,0.38,9.1),dark,0,0.56,0,false);sm.addPlatform(busFloor,0.75);part(new THREE.BoxGeometry(2.42,0.14,8.9),paint,0,0.78,0,false);
      // Low side panels retain collision while the doorway stays open for entry.
      [-1.25,1.25].forEach(function(side){
        [[-1.3,6.3],[3.8,1.3]].forEach(function(seg){part(new THREE.BoxGeometry(0.16,0.8,seg[1]),paint,side,1.12,seg[0],true);});
        for(let zz=-3.35;zz<=3.4;zz+=1.38){if(side===1&&zz>1.75&&zz<3.15)continue;part(new THREE.BoxGeometry(0.11,0.88,1.1),glass,side,2.02,zz,false);part(new THREE.BoxGeometry(0.08,0.14,1.18),dark,side,2.52,zz,false);}
      });
      part(new THREE.BoxGeometry(2.42,1.9,0.18),paint,0,1.55,-4.45,true);part(new THREE.BoxGeometry(2.42,0.85,0.18),paint,0,1.08,4.45,true);
      part(new THREE.BoxGeometry(2.5,0.18,9.25),paint,0,2.9,0,false);
      // Driver dashboard, wheel, handrails and paired passenger benches.
      part(new THREE.BoxGeometry(1.9,0.28,0.58),dark,0,1.52,3.52,false);part(new THREE.TorusGeometry(0.23,0.035,6,10),dark,-0.68,1.76,3.35,false).rotation.x=Math.PI/2;
      for(let zz=-3.35;zz<=2.2;zz+=1.45){[-0.78,0.78].forEach(function(side){part(new THREE.BoxGeometry(0.56,0.16,0.82),dark,side,1.08,zz,false);part(new THREE.BoxGeometry(0.56,0.68,0.12),paint,side,1.43,zz-0.34,false);});}
      for(let zz=-3.25;zz<=2.7;zz+=1.5){part(new THREE.CylinderGeometry(0.035,0.045,1.45,6),dark,0,2.05,zz,false);}
      // Door pivot sits beside the clear stepwell. E toggles one-direction swing.
      const pivot=new THREE.Group();pivot.position.set(1.32,0.75,2.5);bus.add(pivot);
      const leaf=new THREE.Mesh(new THREE.BoxGeometry(0.08,1.65,1.12),paint);leaf.position.set(0,0.05,-0.48);pivot.add(leaf);
      const pane=new THREE.Mesh(new THREE.BoxGeometry(0.045,0.72,0.88),glass);pane.position.set(0.045,0.31,-0.48);pivot.add(pane);
      pivot.userData={type:'busDoor',interactive:true,isOpen:false,animating:false,openAngle:-1.18,bus:bus,label:labelText};sm.interactiveObjects.push(pivot);this.doors.push(pivot);bus.updateMatrixWorld(true);sm.colliders.push({object:leaf,box:new THREE.Box3().setFromObject(leaf),door:pivot});
      const entryRamp=part(new THREE.BoxGeometry(0.9,0.12,0.92),dark,1.7,0.38,2.5,false);entryRamp.rotation.z=-0.68;
      const entryBounds={minX:x+Math.min(2.02,2.98),maxX:x+Math.max(2.02,2.98),minZ:z-2.2,maxZ:z-1.2};
      sm.addSlopePlatform(entryRamp,entryBounds,function(wx,wz){const localX=(wx-x)*Math.cos(yaw)-(wz-z)*Math.sin(yaw);if(localX<1.22||localX>2.2||wz<z-2.2||wz>z-1.2)return null;return Math.max(0.02,Math.min(0.75,(2.2-localX)*0.78));});
      // Four wheels and wheel arches break up the slab silhouette.
      [-1.31,1.31].forEach(function(side){[-3,3].forEach(function(zz){const wheel=part(new THREE.CylinderGeometry(0.47,0.47,0.25,10),rubber,side,0.48,zz,false);wheel.rotation.z=Math.PI/2;const hub=part(new THREE.CylinderGeometry(0.2,0.2,0.27,8),dark,side,0.48,zz,false);hub.rotation.z=Math.PI/2;});});
      // Destination placard, worn route strips, headlamps and mirrors.
      part(new THREE.BoxGeometry(1.3,0.28,0.05),dark,0,2.52,4.56,false);
      const routeCanvas=document.createElement('canvas');routeCanvas.width=256;routeCanvas.height=64;const rctx=routeCanvas.getContext('2d');rctx.fillStyle='#111916';rctx.fillRect(0,0,256,64);rctx.fillStyle='#e1c77c';rctx.font='bold 30px monospace';rctx.textAlign='center';rctx.textBaseline='middle';rctx.fillText(labelText+'  /  CENTRUM',128,32);
      const routeSign=new THREE.Mesh(new THREE.PlaneGeometry(1.18,0.22),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(routeCanvas)}));routeSign.position.set(0,2.52,4.59);bus.add(routeSign);
      [-1,1].forEach(function(side){part(new THREE.BoxGeometry(0.09,0.48,0.07),dark,side*1.36,1.95,3.78,false);part(new THREE.BoxGeometry(0.38,0.18,0.22),dark,side*1.45,2.05,3.72,false);});
      [-1.1,1.1].forEach(function(side){part(new THREE.BoxGeometry(0.1,0.12,0.03),new THREE.MeshBasicMaterial({color:0xb9422b}),side,0.93,-4.57,false);});
      [-0.82,0.82].forEach(function(px){part(new THREE.BoxGeometry(0.36,0.22,0.06),new THREE.MeshBasicMaterial({color:0xffd77b}),px,0.9,4.56,false);});
      // Collectible knife rests by the driver's seat; passengers can search from the entrance.
      const worldItem=function(lx,ly,lz,type,amount,tint){const v=new THREE.Vector3(lx,ly,lz).applyAxisAngle(new THREE.Vector3(0,1,0),yaw);return this.createItem(x+v.x,ly,z+v.z,type,amount,tint);}.bind(this);
      worldItem(-0.2,1.03,2.75,'knife',1,0xb5bec0);worldItem(0.1,0.91,-1.9,'cannedFood',1,0x79643a);worldItem(-0.25,0.91,-3.0,'ammo',14,0x68704a);
      return bus;
    },

    /** A looping PS1-style flame, ember and light effect on a wrecked car. */
    createBurningWreck: function(x,z,color) {
      this.createCar(x,z,Math.PI/2,color);
      const fire = { time:0, flames:[], embers:[], smoke:[], baseX:x, baseZ:z, light:null,damageTimer:0 };
      [
        {x:-0.58,z:0.05,h:0.86,c:0x9e260d},
        {x:-0.1,z:-0.12,h:1.08,c:0xe44a0b},
        {x:0.42,z:0.17,h:0.78,c:0xb82b08},
      ].forEach(function(p) {
        const flame = new THREE.Mesh(new THREE.ConeGeometry(0.2,p.h,7),
          new THREE.MeshLambertMaterial({color:p.c,emissive:p.c,emissiveIntensity:0.48,transparent:true,opacity:0.88,depthWrite:false}));
        flame.position.set(x+p.x,0.78+p.h/2,z+p.z); flame.rotation.z=(p.x<0?-1:1)*0.12;this.scene.add(flame);
        fire.flames.push({mesh:flame,baseY:flame.position.y,phase:Math.random()*Math.PI*2});
        const inner=new THREE.Mesh(new THREE.ConeGeometry(0.105,p.h*0.58,6),new THREE.MeshBasicMaterial({color:0xffb43d,transparent:true,opacity:0.8,depthWrite:false}));
        inner.position.set(x+p.x,0.72+p.h*0.29,z+p.z);this.scene.add(inner);fire.flames.push({mesh:inner,baseY:inner.position.y,phase:Math.random()*Math.PI*2});
      }.bind(this));
      fire.light = new THREE.PointLight(0xff6421,2.1,9,2);
      fire.light.position.set(x,1.35,z); this.scene.add(fire.light);
      const emberMat = new THREE.MeshBasicMaterial({color:0xffb43b});
      for(let i=0;i<9;i++){
        const ember=new THREE.Mesh(new THREE.BoxGeometry(0.045,0.045,0.045),emberMat);
        ember.userData.phase=Math.random()*Math.PI*2; ember.userData.speed=0.6+Math.random()*1.1;
        ember.position.set(x+(Math.random()-0.5)*1.6,0.9+Math.random()*2,z+(Math.random()-0.5)*1.0);
        this.scene.add(ember); fire.embers.push(ember);
      }
      for(let i=0;i<7;i++){
        const puff=new THREE.Mesh(new THREE.SphereGeometry(0.22+Math.random()*0.16,6,5),new THREE.MeshLambertMaterial({color:0x292b2d,transparent:true,opacity:0.3,depthWrite:false}));
        puff.position.set(x+(Math.random()-0.5)*0.8,1.6+i*0.36,z+(Math.random()-0.5)*0.5);this.scene.add(puff);
        fire.smoke.push({mesh:puff,baseX:puff.position.x,baseZ:puff.position.z,phase:Math.random()*6.28});
      }
      this.fireFx.push(fire);
    },

    /**
     * Setup lighting
     */
    setupLighting: function() {
      // Ambient light (night, darker for horror atmosphere)
      const ambient = new THREE.AmbientLight(0x334466, 0.35);
      this.scene.add(ambient);
      this.lights.push(ambient);

      // Hemisphere light gives cheap PS1-style sky/ground fill
      const hemi = new THREE.HemisphereLight(0x4455aa, 0x221100, 0.4);
      this.scene.add(hemi);
      this.lights.push(hemi);

      // Moon light
      const moon = new THREE.DirectionalLight(0x8899cc, 0.6);
      moon.position.set(10, 20, 10);
      this.scene.add(moon);
      this.lights.push(moon);

      // Street lights with volumetric cones
      const streetLightPositions = [
        { x: -8, z: 0 },
        { x: 8, z: -10 },
        { x: -8, z: -20 },
        { x: 8, z: 10 },
      ];

      streetLightPositions.forEach(function(pos) {
        const light = new THREE.PointLight(0xffcc66, 1.2, 18);
        light.position.set(pos.x, 4, pos.z);
        this.scene.add(light);
        this.lights.push(light);

        // Light pole
        const poleGeo = new THREE.CylinderGeometry(0.05, 0.05, 4);
        const poleMat = new THREE.MeshLambertMaterial({ color: 0x333333 });
        const pole = new THREE.Mesh(poleGeo, poleMat);
        pole.position.set(pos.x, 2, pos.z);
        this.scene.add(pole);

        // Light fixture
        const fixtureGeo = new THREE.BoxGeometry(0.3, 0.1, 0.3);
        const fixtureMat = new THREE.MeshBasicMaterial({ color: 0xffaa44 });
        const fixture = new THREE.Mesh(fixtureGeo, fixtureMat);
        fixture.position.set(pos.x, 4, pos.z);
        this.scene.add(fixture);

        // Volumetric light cone (additive blending for glow effect)
        const coneGeo = new THREE.ConeGeometry(2.5, 4, 8, 1, true);
        const coneMat = new THREE.MeshBasicMaterial({
          color: 0xffcc66,
          transparent: true,
          opacity: 0.06,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const cone = new THREE.Mesh(coneGeo, coneMat);
        cone.position.set(pos.x, 2, pos.z);
        this.scene.add(cone);

        // Ground light pool (bright decal under street light)
        const poolGeo = new THREE.CircleGeometry(3, 16);
        const poolMat = new THREE.MeshBasicMaterial({
          color: 0xffcc66,
          transparent: true,
          opacity: 0.08,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const pool = new THREE.Mesh(poolGeo, poolMat);
        pool.rotation.x = -Math.PI / 2;
        pool.position.set(pos.x, 0.02, pos.z);
        this.scene.add(pool);
      }.bind(this));

      // Fog (denser for horror atmosphere)
      this.scene.fog = new THREE.FogExp2(0x08080f, 0.04);
    },

    /**
     * Setup environment
     */
    setupEnvironment: function() {
      // Ground
      const groundSize = 180;
      const groundGeo = new THREE.PlaneGeometry(groundSize, groundSize);
      const groundTex = PSXTexture.getTexture('ground', 64, 64, 'asphalt', {
        color: 0x2a2a2a,
        pebbles: true,
      });
      groundTex.wrapS = groundTex.wrapT = THREE.RepeatWrapping;
      groundTex.repeat.set(20, 20);
      const groundMat = new THREE.MeshLambertMaterial({ map: groundTex });
      const ground = new THREE.Mesh(groundGeo, groundMat);
      ground.rotation.x = -Math.PI / 2;
      ground.receiveShadow = true;
      this.scene.add(ground);
      // Road markings
      const lineGeo = new THREE.PlaneGeometry(0.2, 3);
      const lineMat = new THREE.MeshBasicMaterial({ color: 0x888844 });
      for (let z = -88; z < 88; z += 6) {
        const line = new THREE.Mesh(lineGeo, lineMat);
        line.rotation.x = -Math.PI / 2;
        line.position.set(0, 0.01, z);
        this.scene.add(line);
      }

      // Kerbs: a raised edge along both sides of the road gives the street a
      // real cross-section instead of two flat slabs meeting the asphalt.
      const kerbTex = PSXTexture.getTexture('kerb', 64, 16, 'concrete', { color: 0x4a4a50 });
      kerbTex.wrapS = kerbTex.wrapT = THREE.RepeatWrapping;
      kerbTex.repeat.set(4, 1);
      const kerbMat = new THREE.MeshLambertMaterial({ map: kerbTex });
      [-1, 1].forEach(function(sgn) {
        const kerb = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.2, 180), kerbMat);
        kerb.position.set(sgn * 4.05, 0.1, 0);
        kerb.receiveShadow = true;
        this.scene.add(kerb);
      }.bind(this));

      // Sidewalks
      const sidewalkGeo = new THREE.BoxGeometry(4, 0.1, 180);
      const sidewalkTex = PSXTexture.getTexture('sidewalk', 64, 64, 'concrete', {
        color: 0x444444,
      });
      sidewalkTex.wrapS = sidewalkTex.wrapT = THREE.RepeatWrapping;
      sidewalkTex.repeat.set(2, 36);
      const sidewalkMat = new THREE.MeshLambertMaterial({ map: sidewalkTex });

      const leftSidewalk = new THREE.Mesh(sidewalkGeo, sidewalkMat);
      leftSidewalk.position.set(-6, 0.2, 0);
      leftSidewalk.receiveShadow = true;
      this.scene.add(leftSidewalk);

      const rightSidewalk = new THREE.Mesh(sidewalkGeo, sidewalkMat);
      rightSidewalk.position.set(6, 0.2, 0);
      rightSidewalk.receiveShadow = true;
      this.scene.add(rightSidewalk);

      // Paving joints break up the large sidewalk planes at night, where a
      // flat untextured slab reads as a grey void. Cross joints every 2.5 m,
      // plus a long joint down the middle so the slabs read as real paving.
      const jointMat = new THREE.MeshBasicMaterial({ color: 0x2e2e33 });
      for (let z = -88; z < 88; z += 2.5) {
        [-1, 1].forEach(function(sgn) {
          const joint = new THREE.Mesh(new THREE.PlaneGeometry(3.9, 0.05), jointMat);
          joint.rotation.x = -Math.PI / 2;
          joint.position.set(sgn * 6, 0.251, z);
          this.scene.add(joint);
        }.bind(this));
      }
      // A long joint down the middle of each pavement, so the slabs read as
      // real paving stones rather than one endless grey strip.
      [-1, 1].forEach(function(sgn) {
        const mid = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 176), jointMat);
        mid.rotation.x = -Math.PI / 2;
        mid.position.set(sgn * 4.05, 0.252, 0);
        this.scene.add(mid);
      }.bind(this));
    },

    /**
     * Setup buildings
     *
     * Buildings on the street side get an `enterable` shell with a real hinged
     * door so the player can walk inside; the rest stay solid boxes but keep
     * proper facades, windows and a sealed entrance.
     */
    setupBuildings: function() {
      const buildingPositions = [
        // Left side - residential (x<0 → the east wall faces the street)
        { x: -12, z: -20, w: 8, h: 12, d: 10, color: 0x3a3a3a, type: 'apartment', enterable: true },
        { x: -12, z: 0, w: 8, h: 8, d: 10, color: 0x4a4a4a, type: 'shop' },
        { x: -12, z: 20, w: 8, h: 15, d: 10, color: 0x2a2a2a, type: 'apartment', enterable: true },
        // Right side - mixed (x>0 → the west wall faces the street)
        { x: 12, z: -20, w: 8, h: 10, d: 10, color: 0x4a3a3a, type: 'warehouse', enterable: true },
        { x: 12, z: 0, w: 8, h: 14, d: 10, color: 0x3a4a3a, type: 'office' },
        // The shop on the far right is locked — the key item in this level
        // opens it, so collecting the key actually means something.
        {
          x: 12, z: 20, w: 8, h: 9, d: 10, color: 0x3a3a4a, type: 'shop', enterable: true,
          locked: true, requiresKey: 'key_-4_20', doorLabel: 'Corner shop',
        },
      ];

      buildingPositions.forEach(function(b) {
        const built = this.createBuilding(b.x, b.z, b.w, b.h, b.d, b.color, b.type, {
          enterable: !!b.enterable,
          locked: !!b.locked,
          requiresKey: b.requiresKey || null,
          doorLabel: b.doorLabel || null,
        });
        if (b.locked && built.door) {
          built.door.userData.locked = true;
          built.door.userData.requiresKey = b.requiresKey || null;
        }
      }.bind(this));

    },

    createTownSurvivor: function(position, role) {
      const looks=role==='medic'
        ? {skinColor:0x9b7960,shirtColor:0x65705b,pantsColor:0x333b3b,hairColor:0x342b25,vestColor:0x77715a}
        : {skinColor:0xb1886b,shirtColor:0x74533c,pantsColor:0x343536,hairColor:0x30271e,vestColor:0x514b3e};
      const survivor=PSXCharacter.createHumanoid(Object.assign({name:'town_survivor_'+role,isEnemy:false,type:'survivor'},looks));
      survivor.position.copy(position);
      survivor.rotation.y=role==='medic'?Math.PI/2:-Math.PI/2;
      survivor.userData.isTownSurvivor=true;
      const ai=survivor.userData.ai,level=this,manager=this.sceneManager;
      ai.health=65;ai.update=function(dt){
        if(ai.state!=='dead'){
          let threat=null,nearest=10;
          manager.enemies.forEach(function(other){
            if(other===survivor||!other.userData||!other.userData.ai||!other.userData.ai.isEnemy||other.userData.ai.state==='dead')return;
            const d=survivor.position.distanceTo(other.position);if(d<nearest){nearest=d;threat=other;}
          });
          if(threat){
            const flee=new THREE.Vector3().subVectors(survivor.position,threat.position);flee.y=0;
            if(flee.lengthSq()>0.001){
              flee.normalize();
              // Probe several escape headings before moving. This lets a survivor
              // turn along a wall or through an open doorway instead of running
              // straight into the first collider between them and the threat.
              const offsets=[0,-0.48,0.48,-0.92,0.92,-1.42,1.42,Math.PI];
              let bestDir=null,bestScore=-Infinity;
              offsets.forEach(function(offset){
                const dir=flee.clone().applyAxisAngle(new THREE.Vector3(0,1,0),offset);
                let clear=0;
                [0.38,0.78,1.18].forEach(function(distance){
                  const probe=survivor.position.clone().addScaledVector(dir,distance);
                  if(probe.x>-55&&probe.x<126&&Math.abs(probe.z)<68&&!manager.checkCollision(probe,0.3))clear++;
                });
                const score=clear*2+dir.dot(flee)*1.25;
                if(clear>0&&score>bestScore){bestScore=score;bestDir=dir;}
              });
              if(bestDir){
                if(!ai.fleeHeading)ai.fleeHeading=bestDir.clone();
                ai.fleeHeading.lerp(bestDir,Math.min(1,dt*5)).normalize();
                const next=survivor.position.clone().addScaledVector(ai.fleeHeading,3.4*dt);
                if(!manager.checkCollision(next,0.3))survivor.position.copy(next);
                else ai.fleeHeading.copy(bestDir);
                survivor.rotation.y=Math.atan2(ai.fleeHeading.x,ai.fleeHeading.z);
                PSXCharacter.setAnimation(survivor,'run',1.25,0.12);
              }else{
                // No route: face the threat and wait for room rather than run in place.
                survivor.rotation.y=Math.atan2(-flee.x,-flee.z);
                PSXCharacter.setAnimation(survivor,'idle',1,0.16);
              }
            }
          } else if(survivor.userData.animState.currentAnim==='run') PSXCharacter.setAnimation(survivor,'idle',1,0.2);
          return;
        }
        if(ai.turnedZombie)return;
        if(ai.turnTimer===undefined)ai.turnTimer=4.2;
        ai.turnTimer-=dt;
        if(ai.turnTimer>0)return;
        ai.turnedZombie=true;
        const zombie=PSXCharacter.createZombie({name:'turned_'+role+'_'+Math.floor(Math.random()*9999),variant:role==='medic'?1:3});
        zombie.position.copy(survivor.position);zombie.position.y=0.45;zombie.rotation.copy(survivor.rotation);zombie.rotation.x=Math.PI*0.47;
        zombie.userData.ai.isRising=true;zombie.userData.ai.state='chase';
        PSXCharacter.forceAnimation(zombie,'zombie_rise',0.9);
        level.scene.remove(survivor);level.scene.add(zombie);
        const enemyIndex=manager.enemies.indexOf(survivor);
        if(enemyIndex>=0)manager.enemies[enemyIndex]=zombie;else manager.enemies.push(zombie);
        const levelIndex=level.enemies.indexOf(survivor);
        if(levelIndex>=0)level.enemies[levelIndex]=zombie;else level.enemies.push(zombie);
      };
      this.scene.add(survivor);this.sceneManager.enemies.push(survivor);this.enemies.push(survivor);
      return survivor;
    },

    /** Specialist infected: distinct silhouettes, stats and encounter roles. */
    createSpecialZombie: function(position, kind) {
      const variants = { brute: 2, stalker: 3, howler: 1, spitter: 0, armored: 2, crawler: 3, leaper: 4, toxic: 1, volatile: 0 };
      const variant = variants[kind] === undefined ? 0 : variants[kind];
      const zombie = PSXCharacter.createZombie({name:'infected_'+kind+'_'+Math.floor(Math.random()*99999),variant:variant});
      zombie.position.copy(position);
      const ai=zombie.userData.ai; ai.specialKind=kind;
      const profiles = {
        brute:    {health:150,speed:1.05,damage:25,range:1.7,cooldown:2.1},
        stalker:  {health:62,speed:2.15,damage:15,range:2.7,cooldown:1.45},
        spitter:  {health:72,speed:1.25,damage:13,range:4.8,cooldown:2.5},
        howler:   {health:88,speed:1.32,damage:13,range:1.45,cooldown:2.0},
        armored:  {health:210,speed:0.92,damage:20,range:1.8,cooldown:2.3},
        crawler:  {health:48,speed:1.8,damage:11,range:1.35,cooldown:1.3},
        leaper:   {health:78,speed:2.35,damage:19,range:2.25,cooldown:1.8},
        toxic:    {health:95,speed:1.08,damage:10,range:1.55,cooldown:2.2},
        volatile: {health:58,speed:1.65,damage:18,range:1.45,cooldown:1.5}
      };
      const cfg=profiles[kind]||profiles.stalker;
      ai.health=cfg.health; ai.maxHealth=cfg.health; ai.speed=cfg.speed;
      ai.attackDamage=cfg.damage; ai.attackRange=cfg.range; ai.specialCooldown=cfg.cooldown;
      ai.detectionRange = kind==='stalker'||kind==='leaper'?24:kind==='howler'?25:20;
      if(kind==='crawler') {
        zombie.scale.y *= 0.62; zombie.position.y = Math.max(0,zombie.position.y-0.28);
        ai.isCrawl=true; ai.detectionRange=16;
      }
      if(kind==='armored') { zombie.scale.set(1.16,1.12,1.16); ai.armor=0.35; }
      if(kind==='leaper') { ai.leapTimer=2.0+Math.random()*2; ai.leapCooldown=3.4; }
      if(kind==='volatile') {
        ai.volatileFuse=0; ai.volatileTriggered=false;
        ai.update=function(dt){
          if(ai.state==='dead'||ai.volatileTriggered)return;
          const player=global.PSXGame&&global.PSXGame.player;
          if(!player)return;
          const distance=zombie.position.distanceTo(player.position);
          if(distance<3.0){
            ai.volatileFuse+=dt;
            if(ai.volatileFuse>0.8){
              ai.volatileTriggered=true; ai.state='dead'; ai.deadSince=Date.now();
              if(distance<3.6&&global.PSXGame.takeDamage)global.PSXGame.takeDamage(28);
              if(global.PSXGame.showMessage)global.PSXGame.showMessage('VOLATILE INFECTED EXPLODED',700);
              if(global.PSXAudio)global.PSXAudio.playSound('zombie_bite_file',{volume:0.65,position:zombie.position,maxDuration:1.2});
            }
          } else ai.volatileFuse=Math.max(0,ai.volatileFuse-dt*0.75);
        }.bind(this);
      }
      if(kind==='toxic') {
        ai.toxicTimer=1.8; ai.toxicRadius=3.2;
        ai.update=function(dt){
          if(ai.state==='dead'||ai.isCrawl||ai.mustFall)return;
          ai.toxicTimer-=dt;
          if(ai.toxicTimer>0)return;
          ai.toxicTimer=2.1;
          const player=global.PSXGame&&global.PSXGame.player;
          if(player&&zombie.position.distanceTo(player.position)<ai.toxicRadius&&global.PSXGame.takeDamage){
            global.PSXGame.takeDamage(5);
            if(global.PSXGame.showMessage)global.PSXGame.showMessage('TOXIC SPORES - KEEP YOUR DISTANCE',900);
          }
        };
      }
      if(kind==='howler'){
        ai.howlTimer=5+Math.random()*4;
        ai.update=function(dt){
          if(ai.state==='dead'||ai.isCrawl||ai.mustFall)return;
          ai.howlTimer-=dt;
          const player=global.PSXGame&&global.PSXGame.player;
          if(ai.howlTimer>0||!player||ai.state==='attack'||zombie.position.distanceTo(player.position)>14)return;
          ai.howlTimer=12+Math.random()*5;ai.howlPose=0.9;
          PSXCharacter.forceAnimation(zombie,'zombie_howl',1,0.08);
          const manager=global.PSXDemoLevel.sceneManager;
          if(manager)manager.enemies.forEach(function(other){
            const otherAI=other&&other.userData&&other.userData.ai;
            if(other!==zombie&&otherAI&&otherAI.isEnemy&&otherAI.state==='idle'&&other.position.distanceTo(zombie.position)<22)otherAI.state='chase';
          });
          if(global.PSXAudio)global.PSXAudio.playSound('zombie_groan_file',{volume:0.9,position:zombie.position,offset:Math.random()*55,maxDuration:2.2});
        };
      }
      const accent={brute:0x47443a,stalker:0x342c24,spitter:0x788848,howler:0x80634d,armored:0x50545a,crawler:0x44352c,leaper:0x6e3b30,toxic:0x7ea52f,volatile:0x9a3f26}[kind]||0x6d8a42;
      const plate=new THREE.Mesh(new THREE.BoxGeometry(kind==='brute'||kind==='armored'?0.62:kind==='crawler'?0.42:0.38,kind==='crawler'?0.14:0.28,0.14),new THREE.MeshLambertMaterial({color:accent,flatShading:true}));
      plate.position.set(0,kind==='crawler'?0.62:1.32,0.22); plate.rotation.z=kind==='stalker'?0.28:0; zombie.add(plate);
      if(kind==='spitter'||kind==='toxic'){
        const sac=new THREE.Mesh(new THREE.SphereGeometry(kind==='toxic'?0.24:0.2,6,5),new THREE.MeshLambertMaterial({color:kind==='toxic'?0x9bc33c:0x788848,flatShading:true}));
        sac.position.set(0.22,1.08,-0.05); zombie.add(sac);
        if(kind==='toxic') { const spots=new THREE.Mesh(new THREE.IcosahedronGeometry(0.13,0),new THREE.MeshBasicMaterial({color:0xb9ed48})); spots.position.set(-0.2,1.42,0.1); zombie.add(spots); }
      }
      if(kind==='howler'){
        const throat=new THREE.Mesh(new THREE.SphereGeometry(0.19,7,6),new THREE.MeshLambertMaterial({color:0x80634d,flatShading:true}));
        throat.position.set(0,1.28,0.18);throat.scale.set(0.9,1.25,0.75);zombie.add(throat);
        const wound=new THREE.Mesh(new THREE.BoxGeometry(0.16,0.07,0.025),new THREE.MeshBasicMaterial({color:0x351411}));
        wound.position.set(0,1.33,0.32);zombie.add(wound);
      }
      if(kind==='armored'){
        [-0.2,0.2].forEach(function(x){const pad=new THREE.Mesh(new THREE.BoxGeometry(0.24,0.22,0.25),new THREE.MeshLambertMaterial({color:0x363b42,flatShading:true}));pad.position.set(x,1.42,0);zombie.add(pad);});
        const helmet=new THREE.Mesh(new THREE.BoxGeometry(0.34,0.18,0.3),new THREE.MeshLambertMaterial({color:0x292e35,flatShading:true}));helmet.position.set(0,1.72,0);zombie.add(helmet);
      }
      if(kind==='volatile'){
        const sac=new THREE.Mesh(new THREE.SphereGeometry(0.22,6,5),new THREE.MeshBasicMaterial({color:0xe65c28}));sac.position.set(0,1.08,0.18);zombie.add(sac);
      }
      if(kind==='leaper'){
        const claws=new THREE.Mesh(new THREE.BoxGeometry(0.42,0.08,0.12),new THREE.MeshLambertMaterial({color:0x29251f,flatShading:true}));claws.position.set(0,0.72,0.32);zombie.add(claws);
      }
      return zombie;
    },

    spawnAcidSpit: function(zombie, target) {
      if(!zombie||!target||!this.scene)return;
      const mesh=new THREE.Mesh(new THREE.IcosahedronGeometry(0.16,1),new THREE.MeshBasicMaterial({color:0xb7d64b}));
      mesh.position.copy(zombie.position).add(new THREE.Vector3(0,1.28,0));
      const glow=new THREE.PointLight(0x9bd53e,0.6,3);mesh.add(glow);this.scene.add(mesh);
      this.acidProjectiles.push({mesh,target:target,life:2.8,speed:7.5});
    },

    updateAcidProjectiles: function(dt) {
      const shots=this.acidProjectiles||[];
      for(let i=shots.length-1;i>=0;i--){
        const shot=shots[i];shot.life-=dt;
        if(!shot.mesh.parent||shot.life<=0){if(shot.mesh.parent)shot.mesh.parent.remove(shot.mesh);shots.splice(i,1);continue;}
        if(shot.target.userData&&shot.target.userData.ai&&shot.target.userData.ai.state==='dead'){this.scene.remove(shot.mesh);shots.splice(i,1);continue;}
        const targetPos=shot.target.position.clone().add(new THREE.Vector3(0,0.85,0));
        const dir=targetPos.sub(shot.mesh.position);const dist=dir.length();dir.normalize();
        const step=Math.min(dist,shot.speed*dt);const next=shot.mesh.position.clone().addScaledVector(dir,step);
        const p=next;
        const shotBox=new THREE.Box3(new THREE.Vector3(p.x-0.13,p.y-0.13,p.z-0.13),new THREE.Vector3(p.x+0.13,p.y+0.13,p.z+0.13));
        let blocked=false;
        for(let ci=0;ci<this.sceneManager.colliders.length;ci++){
          const col=this.sceneManager.colliders[ci];
          if(col.door&&col.door.userData&&col.door.userData.isOpen)continue;
          if(col.box&&shotBox.intersectsBox(col.box)){blocked=true;break;}
        }
        if(blocked){this.scene.remove(shot.mesh);shots.splice(i,1);continue;}
        if(dist<=step+0.42){
          if(shot.target===this.game.player){this.game.takeDamage(13);if(this.game.infectionEnabled!==false&&Math.random()<0.45){this.game.infected=true;this.game.infectionLevel=Math.max(this.game.infectionLevel||0,8);this.game.showMessage('ACID INFECTION - find antibiotics',2200);}}
          else if(shot.target.userData&&shot.target.userData.isTownSurvivor)PSXCharacter.damage(shot.target,16,shot.target.position.clone().add(new THREE.Vector3(0,0.8,0)));
          this.scene.remove(shot.mesh);shots.splice(i,1);continue;
        }
        shot.mesh.position.copy(next);
        shot.mesh.rotation.x+=dt*6;shot.mesh.rotation.y+=dt*8;
      }
    },

    /**
     * ------------------------------------------------------------------
     * Building facade helpers
     * ------------------------------------------------------------------
     * A facade is a Group placed on one wall, rotated so its local +Z
     * points OUT of the building. Everything on it (windows, door, trim)
     * is then positioned in simple local coordinates: x = along the wall,
     * y = height, z = distance from the wall surface.
     */

    // The four walls of a box, expressed as (rotY, wallCentreX, wallCentreZ,
    // wallWidth). PlaneGeometry faces +Z, so rotY rotates its normal:
    //   0 → +Z (south), PI → -Z (north), PI/2 → +X (east), -PI/2 → -X (west)
    FACADE_ROT: {
      south: 0,
      north: Math.PI,
      east: Math.PI / 2,
      west: -Math.PI / 2,
    },

    /**
     * Which facade faces the street, given the building's side of the road.
     * Buildings on the left (x<0) show their east wall, right-hand ones (x>0)
     * show their west wall. This is why the old build always put windows on
     * the north/south walls and the player walked past bare brick.
     */
    streetFacadeOf: function(x) {
      return x < 0 ? 'east' : 'west';
    },

    /**
     * Build one window as a self-contained group so it can be reused on any
     * facade. Frame + mullions + glass + sill + lintel: five meshes, all
     * sharing cached geometry.
     */
    makeWindow: function(mats, winW, winH, opts) {
      opts = opts || {};
      const g = new THREE.Group();

      const t = 0.055;                      // frame thickness
      // Outer frame — one hollow-looking band built from 4 bars
      const frameH = new THREE.Mesh(new THREE.BoxGeometry(winW + t * 2, t, t), mats.frame);
      frameH.position.set(0, winH / 2 + t / 2, 0.02);
      g.add(frameH);
      const frameB = new THREE.Mesh(new THREE.BoxGeometry(winW + t * 2, t, t), mats.frame);
      frameB.position.set(0, -winH / 2 - t / 2, 0.02);
      g.add(frameB);
      const frameL = new THREE.Mesh(new THREE.BoxGeometry(t, winH, t), mats.frame);
      frameL.position.set(-winW / 2 - t / 2, 0, 0.02);
      g.add(frameL);
      const frameR = frameL.clone();
      frameR.position.x = winW / 2 + t / 2;
      g.add(frameR);

      // Mullions — the cross bars that make a window read as a window
      // instead of a hole with a picture in it.
      const mullV = new THREE.Mesh(new THREE.BoxGeometry(0.035, winH, 0.045), mats.frame);
      g.add(mullV);
      const mullH = new THREE.Mesh(new THREE.BoxGeometry(winW, 0.035, 0.045), mats.frame);
      g.add(mullH);

      // Glass — depthWrite off so overlapping panes never z-fight
      const glass = new THREE.Mesh(
        new THREE.PlaneGeometry(winW, winH),
        opts.broken ? mats.glassBroken : mats.glass
      );
      g.add(glass);

      // Interior backing wall behind the glass. Without this the pane is a
      // see-through hole into the hollow box and the building reads as paper.
      // A dark plane just inside the opening gives every window depth.
      const backing = new THREE.Mesh(
        new THREE.PlaneGeometry(winW + 0.1, winH + 0.1),
        opts.broken ? mats.glassBroken : mats.backing
      );
      backing.position.z = -0.09;
      // The opening has real room geometry behind it. An opaque black quad
      // here hid both the interior and the street when viewed from indoors.
      backing.visible = false;
      g.add(backing);
      g.userData = g.userData || {};
      g.userData.pane = glass;
      g.userData.backing = backing;

      // Lit interior behind the pane: a cheap emissive disc that sells the
      // "someone was living here" look at night with zero light cost.
      if (opts.lit) {
        const glow = new THREE.Mesh(new THREE.PlaneGeometry(winW * 0.8, winH * 0.7), mats.warmGlow);
        glow.position.z = -0.06;
        g.add(glow);
      }

      // Sill and lintel give the opening depth
      const sill = new THREE.Mesh(new THREE.BoxGeometry(winW + 0.28, 0.07, 0.16), mats.trim);
      sill.position.set(0, -winH / 2 - 0.1, 0.06);
      g.add(sill);
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(winW + 0.22, 0.09, 0.12), mats.trim);
      lintel.position.set(0, winH / 2 + 0.11, 0.05);
      g.add(lintel);

      return g;
    },

    /** Damage a pane in three readable stages; E calls this with instant=true. */
    damageWindow: function(windowGroup, instant) {
      const ud=windowGroup&&windowGroup.userData;
      if(!ud||ud.isBroken)return;
      ud.glassHits=instant?3:Math.min(3,(ud.glassHits||0)+1);
      const percent=[0,37,78,100][ud.glassHits];
      if(ud.crackStages){ud.crackStages.forEach(function(stage,i){stage.visible=ud.glassHits>=i+1&&ud.glassHits<3;});}
      if(ud.pane&&ud.pane.material){ud.pane.material=ud.pane.material.clone();ud.pane.material.transparent=true;ud.pane.material.opacity=ud.glassHits===1?0.72:ud.glassHits===2?0.43:0;ud.pane.material.needsUpdate=true;}
      if(ud.glassHits>=3){
        ud.isBroken=true;ud.isOpen=true;
        if(ud.pane)ud.pane.visible=false;if(ud.backing)ud.backing.visible=false;if(ud.shards)ud.shards.visible=true;
        const colliders=this.sceneManager.colliders;
        for(let i=colliders.length-1;i>=0;i--)if(colliders[i].object===ud.glassColliderObject)colliders.splice(i,1);
        if(this.game)this.game.showMessage('Glass shattered (100%) - E to climb through',1700);
      }else if(this.game){this.game.showMessage('Glass damage: '+percent+'%',1100);}
      if(global.PSXAudio)global.PSXAudio.playSound(ud.glassHits>=3?'glass_break':'hit',{volume:ud.glassHits>=3?0.7:0.35});
    },

    /**
     * Add windows to one facade, filling a grid of slots.
     * `slotCount` divides the wall evenly; the middle slot can be reserved
     * for a door on the ground floor.
     */
    fillFacadeWindows: function(facade, mats, floors, wallWidth, buildingHeight, type, isFront, doorSlot) {
      const floors2 = Math.max(1, floors);
      const slotCount = Math.max(1, Math.min(3, Math.round(wallWidth / 3.4)));
      const slotW = wallWidth / slotCount;
      const floorH = (buildingHeight - 0.6) / floors2;
      const winW = Math.min(1.5, slotW - 1.15);
      const winH = Math.min(1.45, floorH * 0.56);
      if (winW < 0.5) return;

      for (let f = 0; f < floors2; f++) {
        const baseY = 0.35 + f * floorH;
        const winY = baseY + winH / 2 + 0.28;

        for (let s = 0; s < slotCount; s++) {
          // Ground floor of the front wall belongs to the entrance
          if (f === 0 && isFront && s === doorSlot) continue;

          const localX = -wallWidth / 2 + slotW * (s + 0.5);
          const isShopFront = (type === 'shop' && f === 0 && isFront);

          const opts = {
            broken: !isShopFront && Math.random() < 0.16,
            lit: Math.random() < 0.3,
          };

          // Shops get a full-height display window in the ground slots
          if (isShopFront) {
            const dispW = winW + 0.55;
            const dispH = winH + 0.75;
            const win = this.makeWindow(mats, dispW, dispH, {
              lit: true,
              broken: Math.random() < 0.2,
            });
            win.position.set(localX, dispH / 2 + 0.32, 0);
            facade.add(win);
            continue;
          }

          const win = this.makeWindow(mats, winW, winH, opts);
          win.position.set(localX, winY, 0);
          facade.add(win);
        }
      }
    },

    /** Build real holes for the visible windows so both street and room remain visible. */
    buildWindowedInteriorFacade: function(facade,mats,width,height,type) {
      const floors=Math.max(1,Math.round((height-0.9)/3.1));
      const slots=Math.max(1,Math.min(3,Math.round(width/3.4)));
      const slotW=width/slots, floorH=(height-0.6)/floors;
      const winW=Math.min(1.5,slotW-1.15), winH=Math.min(1.45,floorH*0.56);
      const addWall=function(w,h,x,y){if(w<=0.06||h<=0.06)return;const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,0.22),facade.userData.wallMaterial);m.position.set(x,y,0);m.castShadow=true;m.receiveShadow=true;m.userData.wallCollider=true;facade.add(m);};
      for(let f=0;f<floors;f++) for(let s=0;s<slots;s++){
        const baseY=0.35+f*floorH, winY=baseY+winH/2+0.28;
        const cx=-width/2+slotW*(s+0.5), sideW=(slotW-winW)/2;
        addWall(sideW,height,cx-slotW/2+sideW/2,height/2);
        addWall(sideW,height,cx+slotW/2-sideW/2,height/2);
        addWall(winW,winY-winH/2,cx,(winY-winH/2)/2);
        addWall(winW,height-(winY+winH/2),cx,(height+winY+winH/2)/2);
        const windowGroup=this.makeWindow(mats,winW,winH,{lit:true,broken:false});
        windowGroup.position.set(cx,winY,0);
        const pane=windowGroup.userData.pane;
        if(pane){pane.userData.wallCollider=true;windowGroup.userData.glassColliderObject=pane;}
        windowGroup.userData.type='window';windowGroup.userData.interactive=true;
        windowGroup.userData.doorLabel='Window';windowGroup.userData.glassHits=0;
        windowGroup.userData.onInteract=function(){this.damageWindow(windowGroup,true);}.bind(this);
        facade.add(windowGroup);this.sceneManager.interactiveObjects.push(windowGroup);
        this.windows.push(windowGroup);
      }
    },

    /**
     * Create a building
     *
     * `enterable` switches the box for a shell of four walls with a real
     * doorway, so the player can walk in through the door.
     */
    createBuilding: function(x, z, w, h, d, color, type, options) {
      options = options || {};
      const enterable = !!options.enterable;
      const group = new THREE.Group();
      type = type || 'apartment';
      const architectureStyle = options.interiorStyle || type;

      // --- shared materials ------------------------------------------------
      // Warm, readable masonry for homes/civic buildings and weathered wood
      // siding for shops and outbuildings; very low color depth made grey walls
      // break into red/yellow blocks up close, so these use a gentler palette.
      const wallType = (type === 'shop' || type === 'warehouse') ? 'siding' : 'brick';
      const wallColor = type === 'warehouse' ? 0x62594b : type === 'shop' ? 0x66513e : color;
      const wallTex = PSXTexture.getTexture(
        'wall_' + w + 'x' + h + '_' + type + '_' + wallType, 128, 128, wallType,
        { color: wallColor, bpp: 24, brickW: 16, brickH: 8, mortarColor: 0x504940, damp: true, boards: 14 }
      );
      wallTex.wrapS = wallTex.wrapT = THREE.RepeatWrapping;
      wallTex.repeat.set(Math.max(1, w / 4), Math.max(1, h / 4));
      // The player can stand inside the shell: render the back faces too, or
      // the outside brick becomes a black void from the room.
      const wallMat = new THREE.MeshLambertMaterial({ map: wallTex, side: THREE.DoubleSide });

      const trimMat = new THREE.MeshLambertMaterial({ color: 0x3c3c42, flatShading: true });
      const stoneMat = new THREE.MeshLambertMaterial({ color: 0x62594c, flatShading: true });
      const frameMat = new THREE.MeshLambertMaterial({ color: 0x22242a, flatShading: true });
      const glassMat = new THREE.MeshBasicMaterial({
        color: 0xaac8ca, transparent: true, opacity: 0.18,
        depthWrite: false, side: THREE.DoubleSide,
      });
      const glassBrokenMat = new THREE.MeshPhongMaterial({
        color: 0x0a1119, transparent: true, opacity: 0.85,
        shininess: 30, specular: 0x334455, depthWrite: false, side: THREE.DoubleSide,
      });
      // Dark backing so windows read as recesses into a room, not holes
      const backingMat = new THREE.MeshLambertMaterial({
        color: 0x14161c, side: THREE.DoubleSide,
      });
      const warmGlowMat = new THREE.MeshBasicMaterial({
        color: 0xffb44e, transparent: true, opacity: 0.55,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
      });
      const mats = {
        frame: frameMat, trim: trimMat, glass: glassMat,
        glassBroken: glassBrokenMat, warmGlow: warmGlowMat, backing: backingMat,
      };

      const streetFacade = this.streetFacadeOf(x);
      const facadeDefs = [
        { key: 'south', rotY: 0, px: 0, pz: d / 2, width: w },
        { key: 'north', rotY: Math.PI, px: 0, pz: -d / 2, width: w },
        { key: 'east', rotY: Math.PI / 2, px: w / 2, pz: 0, width: d },
        { key: 'west', rotY: -Math.PI / 2, px: -w / 2, pz: 0, width: d },
      ];

      const floors = Math.max(1, Math.round((h - 0.9) / 3.1));
      // Leave a generous clear lane for the player's 1 m collision width.
      // The old 1.35 m opening left almost no room once the door frame and
      // collision radius were taken into account.
      const doorW = 2.0;
      const doorH = 2.3;

      // Every wall needs its own facade group; the pivot for the door lives
      // on the front one.
      const doorPivot = new THREE.Group();
      let frontFacade = null;
      const doorPivotRef = { value: doorPivot };

      facadeDefs.forEach(function(def) {
        const isFront = def.key === streetFacade;
        const facade = new THREE.Group();
        facade.rotation.y = def.rotY;
        facade.position.set(def.px, 0, def.pz);
        group.add(facade);
        if (isFront) frontFacade = facade;

        const slotCount = Math.max(1, Math.min(3, Math.round(def.width / 3.4)));
        const doorSlot = Math.floor(slotCount / 2);
        // Deep corner piers, floor string-courses and a heavy cornice break up
        // the plain box silhouette on every street and side elevation.
        [-1,1].forEach(function(s){
          const pier=new THREE.Mesh(new THREE.BoxGeometry(0.2,h+0.12,0.16),stoneMat);
          pier.position.set(s*(def.width/2-0.1),h/2,0.11);facade.add(pier);
        });
        const cornice=new THREE.Mesh(new THREE.BoxGeometry(def.width+0.12,0.22,0.22),stoneMat);
        cornice.position.set(0,h-0.16,0.1);facade.add(cornice);
        for(let floor=1;floor<floors;floor++){
          const band=new THREE.Mesh(new THREE.BoxGeometry(def.width,0.075,0.1),trimMat);
          band.position.set(0,0.35+floor*((h-0.6)/floors),0.08);facade.add(band);
        }

        if (enterable) {
          // --- Shell wall with a real doorway opening -------------------
          const sideW = (def.width - doorW) / 2;
          const wallH = h;

          if (isFront) {
            // Left and right piers beside the doorway
            if (sideW > 0.05) {
              [-1, 1].forEach(function(sgn) {
                const pier = new THREE.Mesh(new THREE.BoxGeometry(sideW, wallH, 0.22), wallMat);
                pier.position.set(sgn * (doorW / 2 + sideW / 2), wallH / 2, 0);
                pier.castShadow = true; pier.receiveShadow = true;
                pier.userData.wallCollider = true;
                facade.add(pier);
              });
            }
            // Header above the doorway
            const header = new THREE.Mesh(new THREE.BoxGeometry(doorW, wallH - doorH, 0.22), wallMat);
            header.position.set(0, doorH + (wallH - doorH) / 2, 0);
            header.castShadow = true;
            header.userData.wallCollider = true;
            facade.add(header);
          } else {
            const escapeFacade = def.key === (streetFacade === 'east' ? 'west' : 'east');
            if (escapeFacade) {
              // One real, climb-through window in the rear wall. The four
              // surrounding wall pieces leave both a visible and collidable gap.
              const ww = Math.min(1.8, def.width * 0.34), wh = 1.55, sill = 0.68;
              const sideW = (def.width - ww) / 2;
              [-1, 1].forEach(function(side) {
                const pier = new THREE.Mesh(new THREE.BoxGeometry(sideW, wallH, 0.22), wallMat);
                pier.position.set(side * (ww / 2 + sideW / 2), wallH / 2, 0);
                pier.castShadow = true; pier.receiveShadow = true;
                pier.userData.wallCollider = true; facade.add(pier);
              });
              const lower = new THREE.Mesh(new THREE.BoxGeometry(ww, sill, 0.22), wallMat);
              lower.position.set(0, sill / 2, 0); lower.userData.wallCollider = true; facade.add(lower);
              const upper = new THREE.Mesh(new THREE.BoxGeometry(ww, wallH - sill - wh, 0.22), wallMat);
              upper.position.set(0, sill + wh + (wallH - sill - wh) / 2, 0);
              upper.userData.wallCollider = true; facade.add(upper);

              const windowGroup = this.makeWindow(mats, ww, wh, { broken: false, lit: false });
              windowGroup.position.set(0, sill + wh / 2, 0);
              windowGroup.userData.type = 'window';
              windowGroup.userData.interactive = true;
              windowGroup.userData.doorLabel = options.doorLabel || 'Window';
              windowGroup.userData.isBroken = false;
              const shards = new THREE.Group();
              const shardMat = new THREE.MeshPhongMaterial({color:0x8da8b5,transparent:true,opacity:0.68,side:THREE.DoubleSide,depthWrite:false});
              [[-0.58,0.4,0.3],[-0.32,-0.1,0.22],[0.52,0.38,0.26],[0.38,-0.42,0.3],[-0.56,-0.45,0.24],[0.03,0.54,0.18]].forEach(function(s){
                const shard=new THREE.Mesh(new THREE.PlaneGeometry(s[2],0.46),shardMat);
                shard.position.set(s[0],s[1],0.04); shard.rotation.z=(s[0]<0?-1:1)*0.38; shards.add(shard);
              });
              shards.visible=false; windowGroup.add(shards); windowGroup.userData.shards=shards;
              windowGroup.userData.glassHits=0;
              const crackStages=[];
              [[[0,0],[-0.2,0.42],[-0.12,0.05],[0.35,0.3]],[[0,0],[-0.48,-0.32],[-0.1,-0.12],[0.5,-0.43],[-0.08,0.1],[0.08,-0.52]]].forEach(function(points){
                const geometry=new THREE.BufferGeometry().setFromPoints(points.map(function(p){return new THREE.Vector3(p[0],p[1],0.085);}));
                const lines=new THREE.Line(geometry,new THREE.LineBasicMaterial({color:0xbfd0d6,transparent:true,opacity:0.9}));
                lines.visible=false;windowGroup.add(lines);crackStages.push(lines);
              });
              windowGroup.userData.crackStages=crackStages;
              if (windowGroup.userData.pane) {
                windowGroup.userData.pane.userData.wallCollider = true;
                windowGroup.userData.glassColliderObject = windowGroup.userData.pane;
              }
              windowGroup.userData.onInteract = function() {
                const ud = windowGroup.userData;
                if (!ud.isBroken) this.damageWindow(windowGroup,true);
                else if (this.game && this.game.startWindowVault) this.game.startWindowVault(windowGroup);
              }.bind(this);
              facade.add(windowGroup);
              this.sceneManager.interactiveObjects.push(windowGroup);
              this.windows = this.windows || [];
              this.windows.push(windowGroup);
              // Upper-floor windows remain decorative above the reachable opening.
              this.fillFacadeWindows(facade, mats, Math.max(0, floors - 1), def.width, h, type, false, doorSlot);
            } else {
              facade.userData.wallMaterial=wallMat;
              this.buildWindowedInteriorFacade(facade,mats,def.width,h,type);
            }
          }

          // Door frame — reveals around the opening
          const jambL = new THREE.Mesh(new THREE.BoxGeometry(0.14, doorH + 0.1, 0.3), frameMat);
          jambL.position.set(-doorW / 2 - 0.07, (doorH + 0.1) / 2, 0);
          facade.add(jambL);
          const jambR = jambL.clone();
          jambR.position.x = doorW / 2 + 0.07;
          facade.add(jambR);
          const head = new THREE.Mesh(new THREE.BoxGeometry(doorW + 0.28, 0.16, 0.32), frameMat);
          head.position.set(0, doorH + 0.08, 0);
          facade.add(head);

          if (isFront) {
            // Threshold and two steps — the doorway now reads as a way in
            const threshold = new THREE.Mesh(new THREE.BoxGeometry(doorW + 0.3, 0.12, 0.5), trimMat);
            threshold.position.set(0, 0.06, 0.24);
            facade.add(threshold);
            for (let st = 0; st < 2; st++) {
              const step = new THREE.Mesh(
                new THREE.BoxGeometry(doorW + 0.6 - st * 0.3, 0.11, 0.34), trimMat
              );
              step.position.set(0, 0.1 - st * 0.11, 0.5 + st * 0.32);
              facade.add(step);
            }

            // Hinged door: pivot sits on the left jamb, the leaf hangs off
            // it, so rotating the pivot swings the door like a real one.
            const doorLeafTex = PSXTexture.getTexture('door_' + x + '_' + z, 32, 64, 'door', { color: 0x4a2a10 });
            const doorLeafMat = new THREE.MeshLambertMaterial({ map: doorLeafTex });

            doorPivot.position.set(-doorW / 2, 0, 0);
            facade.add(doorPivot);

            const leaf = new THREE.Group();
            const panel = new THREE.Group();
            const viewW = doorW * 0.68, viewH = doorH * 0.4, viewY = doorH * 0.65;
            const sideW = (doorW - viewW) / 2;
            [[sideW / 2, doorH / 2, sideW, doorH], [doorW - sideW / 2, doorH / 2, sideW, doorH],
             [doorW / 2, (viewY + viewH / 2 + doorH) / 2, viewW, doorH - (viewY + viewH / 2)],
             [doorW / 2, (viewY - viewH / 2) / 2, viewW, viewY - viewH / 2]].forEach(function(p) {
              const slab = new THREE.Mesh(new THREE.BoxGeometry(p[2], p[3], 0.07), doorLeafMat);
              slab.position.set(p[0], p[1], 0); slab.castShadow = true; panel.add(slab);
            });
            leaf.add(panel);

            // Wired-glass vision panel: lets the player read the street through a closed door.
            const visionFrame = new THREE.Mesh(new THREE.BoxGeometry(doorW * 0.72, doorH * 0.44, 0.025), frameMat);
            visionFrame.position.set(doorW / 2, viewY, 0.052);
            leaf.add(visionFrame);
            const visionGlass = new THREE.Mesh(new THREE.PlaneGeometry(doorW * 0.62, doorH * 0.35), new THREE.MeshBasicMaterial({ color: 0x9bb6b2, transparent: true, opacity: 0.62, side: THREE.DoubleSide, depthWrite: false }));
            visionGlass.position.set(doorW / 2, viewY, 0.068);
            leaf.add(visionGlass);
            [-0.16, 0.16].forEach(function(dx) { const bar = new THREE.Mesh(new THREE.BoxGeometry(0.018, doorH * 0.35, 0.015), frameMat); bar.position.set(doorW / 2 + dx, viewY, 0.078); leaf.add(bar); });

            // Recessed panels on the leaf so it isn't a flat slab
            [-0.54].forEach(function(dy) {
              const inlay = new THREE.Mesh(
                new THREE.BoxGeometry(doorW * 0.62, doorH * 0.3, 0.03), frameMat
              );
              inlay.position.set(doorW / 2, doorH / 2 + dy, 0.04);
              leaf.add(inlay);
            });

            // Handle
            const handle = new THREE.Mesh(
              new THREE.SphereGeometry(0.045, 6, 5),
              new THREE.MeshLambertMaterial({ color: 0x9a8f6a, flatShading: true })
            );
            handle.position.set(doorW - 0.14, doorH * 0.52, 0.07);
            leaf.add(handle);
            const handleBack = handle.clone();
            handleBack.position.z = -0.07;
            leaf.add(handleBack);

            doorPivot.add(leaf);
            doorPivotRef.value = doorPivot;
          }
          return;
        }

        // --- Solid box building -----------------------------------------
        // The main box below carries the walls, so no extra wall mesh here —
        // only the windows and the (sealed) entrance sit on this facade.
        this.fillFacadeWindows(facade, mats, floors, def.width, h, type, isFront, doorSlot);

        if (isFront) {
          // Sealed entrance: frame, closed leaf, threshold and steps.
          // A building you cannot enter still needs a door, otherwise the
          // street has windows and nothing else.
          const leafTex = PSXTexture.getTexture('door_sealed_' + x + '_' + z, 32, 64, 'door', { color: 0x3c2410 });
          const leafMat = new THREE.MeshLambertMaterial({ map: leafTex });

          const jambL = new THREE.Mesh(new THREE.BoxGeometry(0.14, doorH + 0.1, 0.3), frameMat);
          jambL.position.set(-doorW / 2 - 0.07, (doorH + 0.1) / 2, 0.04);
          facade.add(jambL);
          const jambR = jambL.clone();
          jambR.position.x = doorW / 2 + 0.07;
          facade.add(jambR);
          const head = new THREE.Mesh(new THREE.BoxGeometry(doorW + 0.28, 0.16, 0.32), frameMat);
          head.position.set(0, doorH + 0.08, 0.04);
          facade.add(head);

          const leaf = new THREE.Mesh(new THREE.BoxGeometry(doorW, doorH, 0.08), leafMat);
          leaf.position.set(0, doorH / 2, 0.08);
          leaf.castShadow = true;
          facade.add(leaf);

          const threshold = new THREE.Mesh(new THREE.BoxGeometry(doorW + 0.3, 0.12, 0.5), trimMat);
          threshold.position.set(0, 0.06, 0.24);
          facade.add(threshold);
          for (let st = 0; st < 2; st++) {
            const step = new THREE.Mesh(
              new THREE.BoxGeometry(doorW + 0.6 - st * 0.3, 0.11, 0.34), trimMat
            );
            step.position.set(0, 0.1 - st * 0.11, 0.5 + st * 0.32);
            facade.add(step);
          }
        }
      }.bind(this));

      // --- Roof -----------------------------------------------------------
      const roofMat = new THREE.MeshLambertMaterial({ color: 0x1e2026, flatShading: true });
      if (!enterable) {
        const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
        box.position.y = h / 2;
        box.castShadow = true;
        box.receiveShadow = true;
        group.add(box);
      }

      const gabled=['home','safehouse','chapel'].indexOf(architectureStyle)>=0;
      if(gabled){
        // Two pitched planes, visible triangular end caps and a ridge beam give
        // homes and the chapel a distinct profile against the flat civic roofs.
        const pitch=0.48, panelW=w/2+0.3, panelY=h+1.17;
        [-1,1].forEach(function(side){
          const plane=new THREE.Mesh(new THREE.BoxGeometry(panelW,0.18,d+0.38),new THREE.MeshLambertMaterial({color:side<0?0x39383a:0x45413d,flatShading:true}));
          plane.position.set(side*w/4,panelY,0);plane.rotation.z=-side*pitch;plane.castShadow=true;group.add(plane);
        });
        const capShape=new THREE.Shape();capShape.moveTo(-w/2,h);capShape.lineTo(w/2,h);capShape.lineTo(0,h+2.35);capShape.closePath();
        const capGeo=new THREE.ShapeGeometry(capShape);
        const capMat=new THREE.MeshLambertMaterial({color:wallColor,flatShading:true,side:THREE.DoubleSide});
        const capFront=new THREE.Mesh(capGeo,capMat);capFront.position.z=d/2+0.035;group.add(capFront);
        const capRear=new THREE.Mesh(capGeo,capMat);capRear.position.z=-d/2-0.035;capRear.rotation.y=Math.PI;group.add(capRear);
        const ridge=new THREE.Mesh(new THREE.BoxGeometry(0.16,0.16,d+0.48),roofMat);ridge.position.set(0,h+2.25,0);group.add(ridge);
      }else{
        const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, 0.18, d + 0.3), roofMat);
        roof.position.y = h + 0.06;roof.castShadow = true;group.add(roof);
      }

      // Gutter lip around the roofline
      const gutterMat = new THREE.MeshLambertMaterial({ color: 0x555a62, flatShading: true });
      [[0, d / 2 + 0.12, w + 0.3, 0.1], [0, -d / 2 - 0.12, w + 0.3, 0.1],
       [w / 2 + 0.12, 0, 0.1, d + 0.3], [-w / 2 - 0.12, 0, 0.1, d + 0.3]].forEach(function(g) {
        const gutter = new THREE.Mesh(new THREE.BoxGeometry(g[2], 0.09, g[3]), gutterMat);
        gutter.position.set(g[0], h + 0.02, g[1]);
        group.add(gutter);
      });

      // Type-specific roof details
      if (type === 'apartment') {
        // Small iron balconies on upper floors create depth and break the
        // repeated flat window grid.
        if(frontFacade&&floors>1){
          const floorH=(h-0.6)/floors,railMat=new THREE.MeshLambertMaterial({color:0x34383a,flatShading:true});
          [-1,1].forEach(function(side){
            const bx=side*w*0.24,by=0.35+floorH+0.18;
            const deck=new THREE.Mesh(new THREE.BoxGeometry(1.55,0.12,0.72),stoneMat);deck.position.set(bx,by,0.36);frontFacade.add(deck);
            const rail=new THREE.Mesh(new THREE.BoxGeometry(1.5,0.08,0.07),railMat);rail.position.set(bx,by+0.47,0.7);frontFacade.add(rail);
            [-0.68,-0.34,0,0.34,0.68].forEach(function(dx){const baluster=new THREE.Mesh(new THREE.BoxGeometry(0.035,0.42,0.035),railMat);baluster.position.set(bx+dx,by+0.25,0.7);frontFacade.add(baluster);});
            [-0.33,0.33].forEach(function(dz){const sideRail=new THREE.Mesh(new THREE.BoxGeometry(0.06,0.08,0.62),railMat);sideRail.position.set(bx+side*0.75,by+0.47,0.38+dz);frontFacade.add(sideRail);});
          });
        }
        const towerMat = new THREE.MeshLambertMaterial({ color: 0x4a3a2a });
        const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.5, 1.0, 8), towerMat);
        tower.position.set(w / 4, h + 0.65, d / 4);
        tower.castShadow = true;
        group.add(tower);
        const towerCap = new THREE.Mesh(new THREE.ConeGeometry(0.5, 0.35, 8), towerMat);
        towerCap.position.set(w / 4, h + 1.3, d / 4);
        group.add(towerCap);
        // Water tank legs
        for (let i = 0; i < 4; i++) {
          const leg = new THREE.Mesh(
            new THREE.BoxGeometry(0.05, 0.35, 0.05), towerMat
          );
          leg.position.set(w / 4 + (i < 2 ? -0.3 : 0.3), h + 0.25, d / 4 + (i % 2 ? 0.3 : -0.3));
          group.add(leg);
        }
      } else if (type === 'shop') {
        // Shopfront signage, mounted on the street-facing facade
        const signMat = new THREE.MeshBasicMaterial({ color: 0x2f5c82 });
        const sign = new THREE.Mesh(new THREE.BoxGeometry(w * 0.7, 0.45, 0.16), signMat);
        sign.position.set(0, 3.05, 0.12);
        frontFacade.add(sign);
        // Letters as bright blocks
        const letterMat = new THREE.MeshBasicMaterial({ color: 0xffd88a });
        for (let i = 0; i < 5; i++) {
          const letter = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.2, 0.05), letterMat);
          letter.position.set(-0.44 + i * 0.22, 3.05, 0.21);
          frontFacade.add(letter);
        }
        // Awning
        const awningMat = new THREE.MeshLambertMaterial({ color: 0x5a2a2a, flatShading: true });
        const awning = new THREE.Mesh(new THREE.BoxGeometry(w * 0.85, 0.09, 1.1), awningMat);
        awning.position.set(0, 2.62, 0.55);
        awning.rotation.x = -0.16;
        awning.castShadow = true;
        frontFacade.add(awning);
        for (let i = 0; i < 4; i++) {
          const rib = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 1.05), awningMat);
          rib.position.set(-w * 0.35 + i * (w * 0.7 / 3), 2.62, 0.55);
          rib.rotation.x = -0.16;
          frontFacade.add(rib);
        }
      } else if (type === 'warehouse') {
        const ventMat = new THREE.MeshLambertMaterial({ color: 0x555555, flatShading: true });
        for (let i = 0; i < 3; i++) {
          const vent = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.5, 0.7), ventMat);
          vent.position.set(-w / 4 + i * w / 4, h + 0.4, 0);
          vent.castShadow = true;
          group.add(vent);
          const duct = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.45, 0.5), ventMat);
          duct.position.set(-w / 4 + i * w / 4, h + 0.85, 0);
          group.add(duct);
        }
        // A rolled-up shutter header leaves the real entrance clear.
        const shutterMat = new THREE.MeshLambertMaterial({ color: 0x6a6f75, flatShading: true });
        const shutter = new THREE.Mesh(new THREE.BoxGeometry(doorW, 0.24, 0.12), shutterMat);
        shutter.position.set(0, doorH + 0.13, 0.08);
        frontFacade.add(shutter);
        for (let i = 0; i < 7; i++) {
          const slat = new THREE.Mesh(new THREE.BoxGeometry(doorW, 0.025, 0.14), shutterMat);
          slat.position.set(0, doorH + 0.035 + i * 0.03, 0.1);
          frontFacade.add(slat);
        }
      } else if (type === 'office') {
        const antennaMat = new THREE.MeshLambertMaterial({ color: 0x333333 });
        const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 2.4, 5), antennaMat);
        antenna.position.set(0, h + 1.3, 0);
        group.add(antenna);
        const antennaTip = new THREE.Mesh(
          new THREE.SphereGeometry(0.07, 6, 6),
          new THREE.MeshBasicMaterial({ color: 0xff2222 })
        );
        antennaTip.position.set(0, h + 2.5, 0);
        group.add(antennaTip);
        // Window grid accent band on the upper floors
        const bandMat = new THREE.MeshLambertMaterial({ color: 0x2a3a4a, flatShading: true });
        const band = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.35, d + 0.08), bandMat);
        band.position.y = h - 0.5;
        group.add(band);
      }

      // Ground-floor plinth so buildings don't float on the asphalt
      const plinthMat = new THREE.MeshLambertMaterial({ color: 0x2b2b30, flatShading: true });
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, 0.34, d + 0.14), plinthMat);
      plinth.position.y = 0.17;
      group.add(plinth);

      group.position.set(x, 0, z);
      this.scene.add(group);

      // --- Collision ------------------------------------------------------
      // An enterable building must be walk-around, so each wall gets its own
      // collider instead of one box covering the whole footprint. The doorway
      // gap then actually works: nothing blocks the opening.
      //
      // The boxes are derived from the wall MESHES (setFromObject) rather than
      // from hand-computed offsets. Facades are rotated groups, so offsets
      // computed in facade-local space land in the wrong place in world space —
      // which is exactly what put a phantom wall across the doorway.
      if (enterable) {
        group.userData.collider = true;
        group.position.set(x, 0, z);
        group.updateMatrixWorld(true);

        group.traverse(function(node) {
          if (!node.userData || !node.userData.wallCollider) return;
          this.sceneManager.colliders.push({
            object: node,
            box: new THREE.Box3().setFromObject(node),
          });
        }.bind(this));

        // Door collider — retired from the collision test once the door swings
        // open, so the player can walk through the opening.
        doorPivot.updateMatrixWorld(true);
        const doorEntry = {
          object: doorPivot,
          door: doorPivot,
          box: new THREE.Box3().setFromObject(doorPivot),
        };
        this.sceneManager.colliders.push(doorEntry);

        // Register the door for interaction
        doorPivot.userData = Object.assign(doorPivot.userData || {}, {
          type: 'door',
          isOpen: false,
          closedRotY: doorPivot.rotation.y,
          openRotY: doorPivot.rotation.y + Math.PI * 0.36,
          interactive: true,
          locked: !!options.locked,
          requiresKey: options.requiresKey || null,
          doorLabel: options.doorLabel || 'Door',
          pivot: doorPivot,
          collider: true,
          buildingGroup: group,
        });
        this.sceneManager.interactiveObjects.push(doorPivot);
        this.sceneManager.doors.push(doorPivot);
        this.doors.push(doorPivot);
        group.userData.doorPivot = doorPivot;

        // --- Interior -----------------------------------------------------
        const escapeSide = streetFacade === 'east' ? -1 : 1;
        this.buildInterior(group, w, h, d, mats, options.interiorStyle || type, escapeSide);
        group.updateMatrixWorld(true);
        group.traverse(function(node){
          if(node.userData&&(node.userData.interiorCollider||node.userData.walkRamp)&&(node.geometry||node.userData.walkRamp)){
            const box=new THREE.Box3().setFromObject(node);
            const entry={object:node,box:box};
            if(node.userData.walkableFloor){entry.platform=true;entry.topY=box.max.y;this.sceneManager.platforms.push(entry);}
            if(node.userData.walkRamp){const info=node.userData.rampInfo,gx=group.position.x,gz=group.position.z;this.sceneManager.addSlopePlatform(node,{minX:gx-0.78,maxX:gx+0.78,minZ:gz+info.start,maxZ:gz+info.end},function(wx,wz){if(wx<gx-0.8||wx>gx+0.8||wz<gz+info.start||wz>gz+info.end)return null;return (info.base||0)+0.03+(wz-(gz+info.start))/(info.end-info.start)*(info.level-(info.base||0)-0.03);});}
            if(node.userData.interiorCollider)this.sceneManager.colliders.push(entry);
          }
        }.bind(this));

        return { group: group, door: doorPivot };
      }

      group.userData.collider = true;
      group.updateMatrixWorld(true);
      this.sceneManager.colliders.push({
        object: group,
        box: new THREE.Box3().setFromObject(group),
      });

      return { group: group, door: null };
    },

    /**
     * Furnish the inside of an enterable building.
     */
    buildInterior: function(group, w, h, d, mats, style, escapeSide) {
      style = style || 'home';
      const inner = new THREE.Group();
      group.add(inner);

      // Floor
      const floorTex = PSXTexture.getTexture('floor_' + w + '_' + d, 64, 64, 'tile', { color: 0x4a4034 });
      floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping;
      floorTex.repeat.set(2, 2);
      const floor = new THREE.Mesh(
        new THREE.PlaneGeometry(w - 0.5, d - 0.5),
        new THREE.MeshLambertMaterial({ map: floorTex })
      );
      floor.rotation.x = -Math.PI / 2;
      floor.position.y = 0.01;
      inner.add(floor);

      // A real upper landing and gentle stair ramp make two-storey blocks traversable.
      // Leave a central stairwell open in the slab; the ramp rises along the building depth.
      if(h>=7 && style!=='hospital'){
        const level=3.08, rise=3.2, shaft=1.62, wing=(w-0.5-shaft)/2;
        const slabMat=new THREE.MeshLambertMaterial({color:style==='warehouse'?0x514c43:0x655b4d,flatShading:true});
        [-1,1].forEach(function(side){const slab=new THREE.Mesh(new THREE.BoxGeometry(wing,0.18,d-0.5),slabMat);slab.position.set(side*(shaft/2+wing/2),level,0);slab.userData.interiorCollider=true;slab.userData.walkableFloor=true;inner.add(slab);});
        const rampStart=-d/2+0.75,rampEnd=d/2-0.75,rampLen=rampEnd-rampStart;
        const ramp=new THREE.Mesh(new THREE.BoxGeometry(1.42,0.13,rampLen),new THREE.MeshLambertMaterial({color:0x725a3b,flatShading:true}));
        ramp.position.set(0,rise/2,(rampStart+rampEnd)/2);ramp.rotation.x=-Math.atan2(rise,rampLen);ramp.userData.walkRamp=true;inner.add(ramp);
        // Tread strips make the continuous collision ramp read as stairs.
        for(let i=1;i<10;i++){const t=i/10, tread=new THREE.Mesh(new THREE.BoxGeometry(1.46,0.035,0.16),new THREE.MeshLambertMaterial({color:i%2?0x84704e:0x66533d,flatShading:true}));tread.position.set(0,0.04+rise*t,rampStart+rampLen*t);inner.add(tread);}
        ramp.userData.rampInfo={start:rampStart,end:rampEnd,level:rise,base:0};
        inner.updateMatrixWorld(true);
      }

      // Inner lining of the back and side walls (painted, lighter)
      // Exterior shell is double-sided and cut around the real windows. This
      // old opaque lining plane was visible as a black wall from those holes.
      const innerWallMat = new THREE.MeshLambertMaterial({ color: 0x5c5546, flatShading: true, transparent:true, opacity:0.03, depthWrite:false, side:THREE.DoubleSide });
      const back = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.4, h - 0.2), innerWallMat);
      back.position.set(0, (h - 0.2) / 2, -d / 2 + 0.14);
      inner.add(back);
      [[-1, 0], [1, 0]].forEach(function(p) {
        const wallX = p[0] * (w / 2 - 0.14);
        const innerH = h - 0.2;
        if (p[0] === escapeSide) {
          // Continue the real escape-window opening through the inside lining.
          const openingW = Math.min(1.8, d * 0.34), openingH = 1.55, sill = 0.68;
          const sideW = (d - 0.4 - openingW) / 2;
          [-1,1].forEach(function(sgn) {
            const panel = new THREE.Mesh(new THREE.PlaneGeometry(sideW,innerH),innerWallMat);
            panel.position.set(wallX,innerH/2,sgn*(openingW/2+sideW/2));
            panel.rotation.y=Math.PI/2; inner.add(panel);
          });
          const lower = new THREE.Mesh(new THREE.PlaneGeometry(openingW,sill),innerWallMat);
          lower.position.set(wallX,sill/2,0); lower.rotation.y=Math.PI/2; inner.add(lower);
          const upperH = innerH-sill-openingH;
          const upper = new THREE.Mesh(new THREE.PlaneGeometry(openingW,upperH),innerWallMat);
          upper.position.set(wallX,sill+openingH+upperH/2,0); upper.rotation.y=Math.PI/2; inner.add(upper);
        } else {
          const side = new THREE.Mesh(new THREE.PlaneGeometry(d - 0.4, innerH), innerWallMat);
          side.position.set(wallX, innerH / 2, 0);
          side.rotation.y = Math.PI / 2;
          inner.add(side);
        }
      });

      // Warm interior light — one per building is affordable and makes the
      // doorway glow invitingly at night.
      const lamp = new THREE.PointLight(0xffb066, 1.0, Math.max(w, d) * 1.4, 2);
      lamp.position.set(0, h - 0.7, 0);
      inner.add(lamp);
      const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffd9a0 });
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 5), bulbMat);
      bulb.position.copy(lamp.position);
      inner.add(bulb);
      const cord = new THREE.Mesh(
        new THREE.CylinderGeometry(0.006, 0.006, 0.3, 4),
        new THREE.MeshLambertMaterial({ color: 0x222222 })
      );
      cord.position.set(lamp.position.x, lamp.position.y + 0.18, lamp.position.z);
      inner.add(cord);

      // A lived-in home kit, shown only in residential interiors.
      const commonFurniture = new THREE.Group(); inner.add(commonFurniture);
      const woodMat = new THREE.MeshLambertMaterial({ color: 0x6b543a, flatShading: true });
      const table = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.09, 0.85), woodMat);
      table.position.set(-w / 4, 0.78, -d / 4);
      table.castShadow = true;
      commonFurniture.add(table);
      [[-0.6, -0.32], [0.6, -0.32], [-0.6, 0.32], [0.6, 0.32]].forEach(function(l) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.78, 0.08), woodMat);
        leg.position.set(table.position.x + l[0], 0.39, table.position.z + l[1]);
        commonFurniture.add(leg);
      });

      const chairMat = new THREE.MeshLambertMaterial({ color: 0x4a3f30, flatShading: true });
      [[w / 4 - 0.5, 0.1], [w / 4 + 0.4, -0.5]].forEach(function(c) {
        const chair = new THREE.Group();
        const seat = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.07, 0.42), chairMat);
        chair.add(seat);
        const back = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.5, 0.06), chairMat);
        back.position.set(0, 0.25, -0.18);
        chair.add(back);
        [[-0.17, -0.17], [0.17, -0.17], [-0.17, 0.17], [0.17, 0.17]].forEach(function(l) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.42, 0.05), chairMat);
          leg.position.set(l[0], -0.21, l[1]);
          chair.add(leg);
        });
        chair.position.set(c[0], 0.46, -d / 4 + c[1]);
        chair.rotation.y = Math.random() * 0.6 - 0.3;
        commonFurniture.add(chair);
      });

      // Shelf against the back wall
      const shelfMat = new THREE.MeshLambertMaterial({ color: 0x5a4a34, flatShading: true });
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.5, 0.32), shelfMat);
      shelf.position.set(w / 5, 0.75, -d / 2 + 0.45);
      commonFurniture.add(shelf);
      for (let i = 0; i < 3; i++) {
        const board = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.05, 0.3), shelfMat);
        board.position.set(w / 5, 0.42 + i * 0.44, -d / 2 + 0.42);
        commonFurniture.add(board);
      }
      // Books / cans on the shelf
      for (let i = 0; i < 8; i++) {
        const book = new THREE.Mesh(
          new THREE.BoxGeometry(0.09, 0.2, 0.14),
          new THREE.MeshLambertMaterial({
            color: new THREE.Color().setHSL(Math.random(), 0.25, 0.28 + Math.random() * 0.2),
            flatShading: true,
          })
        );
        book.position.set(
          w / 5 - 0.6 + (i % 4) * 0.38 + Math.random() * 0.05,
          0.55 + Math.floor(i / 4) * 0.44,
          -d / 2 + 0.42
        );
        commonFurniture.add(book);
      }

      // Crates in the corner
      const crateMat = new THREE.MeshLambertMaterial({ color: 0x6a5a3a, flatShading: true });
      for (let i = 0; i < 3; i++) {
        const crate = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.6, 0.6), crateMat);
        crate.position.set(w / 2 - 0.7, 0.3, d / 2 - 0.8 + i * 0.05);
        crate.rotation.y = Math.random() * 0.5;
        crate.castShadow = true;
        commonFurniture.add(crate);
      }

      // A salvaged CRT computer and radio make rooms feel lived-in.
      const plastic = new THREE.MeshLambertMaterial({color:0x343638,flatShading:true});
      const screenMat = new THREE.MeshBasicMaterial({color:style==='hospital'?0x315b59:0x426046});
      const monitor = new THREE.Mesh(new THREE.BoxGeometry(0.72,0.52,0.28),plastic);
      monitor.position.set(table.position.x,1.08,table.position.z); commonFurniture.add(monitor);
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.57,0.36),screenMat);
      screen.position.set(table.position.x,1.09,table.position.z+0.145); commonFurniture.add(screen);
      const monitorBase = new THREE.Mesh(new THREE.BoxGeometry(0.25,0.12,0.22),plastic);
      monitorBase.position.set(table.position.x,0.91,table.position.z); commonFurniture.add(monitorBase);
      const keyboard = new THREE.Mesh(new THREE.BoxGeometry(0.55,0.035,0.19),new THREE.MeshLambertMaterial({color:0x25272a}));
      keyboard.position.set(table.position.x,0.86,table.position.z+0.34); commonFurniture.add(keyboard);
      const radio = new THREE.Mesh(new THREE.BoxGeometry(0.5,0.22,0.27),plastic);
      radio.position.set(-w/4,0.56,-d/2+0.52); commonFurniture.add(radio);
      const radioDial = new THREE.Mesh(new THREE.CircleGeometry(0.045,8),new THREE.MeshBasicMaterial({color:0xd28e42}));
      radioDial.position.set(-w/4-0.1,0.56,-d/2+0.66); commonFurniture.add(radioDial);

      commonFurniture.visible = style === 'home' || style === 'safehouse';

      if (style === 'hospital') {
        const slabMat=new THREE.MeshLambertMaterial({color:0x746e61,flatShading:true});
        const railMat=new THREE.MeshLambertMaterial({color:0x686b67,flatShading:true});
        [3.25,6.5].forEach(function(level){
          [-2.75,2.75].forEach(function(sx){
            const slab=new THREE.Mesh(new THREE.BoxGeometry(4.1,0.16,d-0.5),slabMat);slab.position.set(sx,level,0);slab.userData.interiorCollider=true;slab.userData.walkableFloor=true;inner.add(slab);
            const bedUpper=new THREE.Mesh(new THREE.BoxGeometry(1.15,0.16,2.05),new THREE.MeshLambertMaterial({color:0xc8c1ad}));bedUpper.position.set(sx,level+0.28,-1.25);inner.add(bedUpper);
            const monitorUpper=new THREE.Mesh(new THREE.BoxGeometry(0.48,0.4,0.2),new THREE.MeshLambertMaterial({color:0x3a4140}));monitorUpper.position.set(sx,level+0.62,1.2);inner.add(monitorUpper);
          });
          for(let n=0;n<8;n++){const step=new THREE.Mesh(new THREE.BoxGeometry(1.25,0.12,0.42),slabMat);step.position.set(0.05,level-2.9+n*0.37,-2.75+n*0.52);inner.add(step);}
          const stairLogic=new THREE.Object3D();stairLogic.userData.walkRamp=true;stairLogic.userData.rampInfo={start:-3.0,end:1.25,base:level-3.25,level:level+0.08};inner.add(stairLogic);
          const landingDepth=Math.max(0.4,d/2-1.0);const landing=new THREE.Mesh(new THREE.BoxGeometry(1.6,0.16,landingDepth),slabMat);landing.position.set(0,level,1.0+landingDepth/2);landing.userData.interiorCollider=true;landing.userData.walkableFloor=true;inner.add(landing);
          const rail=new THREE.Mesh(new THREE.BoxGeometry(0.08,0.95,d-1),railMat);rail.position.set(-0.72,level+0.52,0);inner.add(rail);
        });
        const bedFrame = new THREE.MeshLambertMaterial({color:0x69716b,flatShading:true});
        const bed = new THREE.Mesh(new THREE.BoxGeometry(1.25,0.18,2.5),new THREE.MeshLambertMaterial({color:0xd0c7ad}));
        bed.position.set(-w/3,0.62,0.45); inner.add(bed);
        const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.82,0.16,0.48),new THREE.MeshLambertMaterial({color:0xd8d1be}));
        pillow.position.set(-w/3,0.78,-0.42); inner.add(pillow);
        [-0.48,0.48].forEach(function(dx){
          const rail = new THREE.Mesh(new THREE.BoxGeometry(0.07,0.42,2.2),bedFrame);
          rail.position.set(-w/3+dx,0.91,0.45); inner.add(rail);
        });
        const cabinet = new THREE.Mesh(new THREE.BoxGeometry(0.75,1.25,0.48),new THREE.MeshLambertMaterial({color:0x9a9989}));
        cabinet.position.set(w/3,0.63,-d/2+0.62); inner.add(cabinet);
        const red = new THREE.MeshBasicMaterial({color:0xb7352b});
        const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.15,0.85,0.08),red);
        crossV.position.set(0,h-1.5,-d/2+0.19); inner.add(crossV);
        const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.85,0.15,0.08),red);
        crossH.position.set(0,h-1.5,-d/2+0.18); inner.add(crossH);
        const iv = new THREE.Mesh(new THREE.CylinderGeometry(0.025,0.025,2.1,6),bedFrame);
        iv.position.set(-w/3-0.9,1.05,-0.15); inner.add(iv);
        const bag = new THREE.Mesh(new THREE.BoxGeometry(0.22,0.32,0.12),new THREE.MeshLambertMaterial({color:0xa3b3a3,transparent:true,opacity:0.75}));
        bag.position.set(-w/3-0.9,1.72,-0.15); inner.add(bag);
      } else if (style === 'school') {
        const boardMat = new THREE.MeshLambertMaterial({color:0x263d37,flatShading:true});
        const board = new THREE.Mesh(new THREE.BoxGeometry(w-1.5,1.45,0.12),boardMat);
        board.position.set(0,h-1.2,-d/2+0.28); inner.add(board);
        const chalk = new THREE.MeshBasicMaterial({color:0xd6d0b7});
        [[-1.1,h-0.8,-d/2+0.2,1.2,0.025,0.02],[0.2,h-1.15,-d/2+0.2,1.5,0.025,0.02]].forEach(function(p){
          const line=new THREE.Mesh(new THREE.BoxGeometry(p[3],p[4],p[5]),chalk); line.position.set(p[0],p[1],p[2]); inner.add(line);
        });
        const deskMat=new THREE.MeshLambertMaterial({color:0x76563a,flatShading:true});
        [-1.7,0,1.7].forEach(function(x){
          [-0.6,1.35].forEach(function(z){
            const top=new THREE.Mesh(new THREE.BoxGeometry(1.05,0.09,0.62),deskMat);
            top.position.set(x,0.82,z); inner.add(top);
            const legs=new THREE.Mesh(new THREE.BoxGeometry(0.78,0.78,0.08),bedFrameForSchool());
            legs.position.set(x,0.4,z); inner.add(legs);
            const book=new THREE.Mesh(new THREE.BoxGeometry(0.3,0.055,0.22),new THREE.MeshLambertMaterial({color:0x9a6841}));
            book.position.set(x-0.2,0.9,z); inner.add(book);
          });
        });
        function bedFrameForSchool(){return new THREE.MeshLambertMaterial({color:0x49453d});}
        const lockers=new THREE.Mesh(new THREE.BoxGeometry(0.65,2.1,1.2),new THREE.MeshLambertMaterial({color:0x53615a}));
        lockers.position.set(w/2-0.55,1.05,0.5); inner.add(lockers);
      }

      // Each civic or service building gets furniture for its actual use.
      const propMat = function(c){return new THREE.MeshLambertMaterial({color:c,flatShading:true});};
      const propBox = function(x,y,z,wid,hei,dep,c){const m=new THREE.Mesh(new THREE.BoxGeometry(wid,hei,dep),propMat(c));m.position.set(x,y,z);m.castShadow=true;m.userData.interiorCollider=true;inner.add(m);return m;};
      if (style === 'shop') {
        // Compact checkout counter blocks the direct doorway; the escape window remains clear.
        propBox(0,0.58,d/2-1.0,2.25,1.0,0.62,0x59452f);
        propBox(0,1.1,d/2-1.0,2.38,0.08,0.72,0x806848);
        propBox(0.55,1.32,d/2-1.18,0.35,0.38,0.32,0x343638);
        propBox(0.55,1.32,d/2-1.36,0.26,0.22,0.025,0x426046);
        for(let x=-w/2+1.1;x<w/2-0.6;x+=1.25){propBox(x,1.2,-d/2+0.5,0.72,1.65,0.5,0x574633);for(let y=0.62;y<1.8;y+=0.42)propBox(x,y,-d/2+0.2,0.75,0.06,0.65,0x806848);for(let j=0;j<3;j++)propBox(x-0.22+j*0.22,0.83,-d/2+0.25,0.12,0.3,0.18,[0x73804c,0x9a7041,0x75483c][j]);}
        propBox(w/2-0.8,1.0,-d/2+0.65,0.7,1.9,0.7,0x455451); propBox(w/2-0.8,1.0,-d/2+0.26,0.55,1.35,0.04,0x55716d);
      } else if (style === 'workshop') {
        propBox(0,0.72,-d/2+0.65,w-2,0.18,0.9,0x553f2b);
        propBox(0,1.7,-d/2+0.22,w-2,0.95,0.1,0x3a3934);
        for(let i=0;i<6;i++){propBox(-2.5+i,1.55,-d/2+0.12,0.09,0.48,0.08,i%2?0xa35c36:0x77756c);}
        [-1.8,0,1.8].forEach(function(x){const drum=new THREE.Mesh(new THREE.CylinderGeometry(0.38,0.38,0.9,8),propMat(x===0?0x63594a:0x4c5550));drum.position.set(x,0.47,0.9);inner.add(drum);});
        const wheel=new THREE.Mesh(new THREE.TorusGeometry(0.45,0.14,6,10),propMat(0x27292a));wheel.position.set(w/2-0.8,0.48,0.7);inner.add(wheel);
      } else if (style === 'chapel') {
        for(let row=0;row<3;row++)for(let side of [-1,1]){const x=side*1.25,z=-0.4+row*1.25;propBox(x,0.62,z,1.65,0.14,0.48,0x59422d);propBox(x,0.95,z-0.2,1.65,0.55,0.12,0x59422d);}
        propBox(0,0.72,-d/2+0.85,1.65,0.22,0.7,0x745b3b);propBox(0,2.55,-d/2+0.28,0.18,1.0,0.12,0xb5a77e);propBox(0,2.55,-d/2+0.28,0.62,0.17,0.12,0xb5a77e);
        for(let x of [-0.55,0.55]){propBox(x,1.05,-d/2+0.8,0.12,0.48,0.12,0x332c24);}
      } else if (style === 'depot') {
        for(let x=-w/2+0.7;x<w/2-0.4;x+=1.25){propBox(x,1.15,-d/2+0.45,0.85,2.0,0.75,0x555953);for(let y=0.55;y<2.0;y+=0.55)propBox(x+0.44,y,-d/2+0.05,0.035,0.04,0.12,0xc1aa6d);}
        for(let i=0;i<4;i++)propBox(-1.7+(i%2)*1.2,0.4,0.9+Math.floor(i/2)*0.85,0.9,0.8,0.7,0x70583a);
        propBox(0,1.25,-0.45,1.4,0.12,0.55,0x464b49);propBox(0,1.62,-0.65,0.7,0.55,0.12,0x334745);
      } else if (style === 'safehouse') {
        propBox(0,1.0,-d/2+0.32,w-1,0.12,0.18,0x403c33);
        for(let i=0;i<5;i++)propBox(-w/2+1+i*1.5,1.0,-d/2+0.18,0.08,0.65,0.08,0x7a6541);
        propBox(w/2-1.0,0.72,0.55,1.25,0.65,0.85,0x62533c);propBox(w/2-1.0,1.08,0.55,1.3,0.08,0.9,0x756441);
        propBox(-w/2+1.1,0.65,0.8,1.3,0.12,2.0,0x4a554e);propBox(-w/2+1.1,0.9,0.0,1.3,0.38,0.12,0x566058);
      } else if (style === 'home') {
        propBox(-w/3,0.38,-d/2+1.55,1.45,0.18,2.45,0x58554b);
        propBox(-w/3,0.52,-d/2+1.55,1.3,0.17,2.25,0xb6a68a);
        propBox(-w/3,0.82,-d/2+0.34,1.48,0.78,0.16,0x66513d);
        propBox(-w/2+0.65,1.05,2.25,0.85,2.05,0.82,0x554531);
        for(let yy=0.35;yy<1.9;yy+=0.5)propBox(-w/2+1.1,yy,1.8,0.07,0.05,0.12,0xb49a62);
        propBox(w/2-1.3,0.42,1.0,1.9,0.55,0.75,0x4b4b45);
        propBox(w/2-1.3,0.88,0.85,1.9,0.48,0.22,0x55564f);
        propBox(w/2-2.15,0.82,0.98,0.2,0.72,0.83,0x63533e);propBox(w/2-0.45,0.82,0.98,0.2,0.72,0.83,0x63533e);
        propBox(0.7,1.45,-d/2+0.42,1.5,0.95,0.1,0x30383a);propBox(0.7,1.44,-d/2+0.34,1.25,0.7,0.03,0x384d4b);
      }

      if(style==='library'){
        // Low book stacks, reading tables and task lamps leave a broad central aisle.
        for(const side of [-1,1]){
          const sx=side*(w/2-0.75);
          for(let z=-d/2+1.2;z<d/2-0.5;z+=1.55){
            propBox(sx,1.25,z,0.72,2.25,0.9,0x594431);
            for(let y=0.62;y<2.25;y+=0.42){propBox(sx,y,z,0.76,0.055,0.95,0x92744a);for(let b=0;b<4;b++)propBox(sx-0.24+b*0.16,y+0.18,z,0.11,0.32,0.42,[0x6e3930,0x50634b,0x334b59,0xa17d49][b]);}
          }
        }
        [-1.35,1.35].forEach(function(x){propBox(x,0.76,0.1,1.65,0.12,1.25,0x644b34);propBox(x,0.39,-0.48,0.07,0.74,0.07,0x494237);propBox(x,0.39,0.68,0.07,0.74,0.07,0x494237);});
      } else if(style==='cityhall'){
        propBox(0,0.62,-d/2+1.25,w-2.2,0.2,0.85,0x594936);
        propBox(0,1.12,-d/2+1.05,0.62,0.78,0.12,0x3e4b4c);propBox(0,1.13,-d/2+0.97,0.45,0.58,0.025,0x426046);
        for(let side of [-1,1]){for(let z=-0.5;z<d/2-0.4;z+=1.15){propBox(side*(w/2-0.8),1.1,z,0.95,1.9,0.65,0x51483a);for(let y=0.55;y<1.9;y+=0.48)propBox(side*(w/2-0.8),y,z+0.34,0.88,0.045,0.04,0xb19a6a);}}
        [-1.5,1.5].forEach(function(x){propBox(x,0.72,0.8,1.35,0.12,0.72,0x66503a);propBox(x,0.38,0.55,0.08,0.68,0.08,0x46423b);propBox(x,0.38,1.05,0.08,0.68,0.08,0x46423b);});
      }

      if(style==='hospital'){
        propBox(w/3,0.48,0.8,0.65,0.8,0.55,0x737970);
        propBox(w/3,0.94,0.8,0.74,0.08,0.62,0xa7a293);
        for(let i=0;i<4;i++)propBox(w/2-0.65,0.65+i*0.42,-d/2+0.4,0.65,0.045,0.42,0x74756d);
        propBox(w/2-0.62,1.75,-d/2+0.4,0.72,0.28,0.55,0x353d40);
        propBox(w/2-0.62,1.75,-d/2+0.1,0.48,0.19,0.035,0x334f4c);
      }

      // Searchable fridge / medical cabinet / school locker in every interior.
      // Each one has a hinged front and hides its modeled loot until opened.
      const storage=new THREE.Group();storage.position.set(w/2-0.78,0,1.3);inner.add(storage);
      const cold=style==='home'||style==='safehouse'||style==='shop';
      const shellMat=new THREE.MeshLambertMaterial({color:cold?0x747b78:(style==='hospital'?0xb1aea0:0x59635d),flatShading:true});
      const darkMetal=new THREE.MeshLambertMaterial({color:0x363b39,flatShading:true});
      const carcass=new THREE.Mesh(new THREE.BoxGeometry(0.98,1.72,0.78),shellMat);carcass.position.y=0.86;carcass.castShadow=true;storage.add(carcass);
      const backing=new THREE.Mesh(new THREE.BoxGeometry(0.82,1.52,0.035),new THREE.MeshLambertMaterial({color:0x292d2c}));backing.position.set(0,0.86,0.405);storage.add(backing);
      [0.48,0.98,1.46].forEach(function(y){const shelfBoard=new THREE.Mesh(new THREE.BoxGeometry(0.82,0.045,0.62),darkMetal);shelfBoard.position.set(0,y,0.04);storage.add(shelfBoard);});
      const doorPivot=new THREE.Group();doorPivot.position.set(-0.46,0.86,0.4);storage.add(doorPivot);
      const storageDoor=new THREE.Mesh(new THREE.BoxGeometry(0.92,1.68,0.09),shellMat);storageDoor.position.x=0.46;storageDoor.castShadow=true;doorPivot.add(storageDoor);
      const handle=new THREE.Mesh(new THREE.BoxGeometry(0.055,0.28,0.08),darkMetal);handle.position.set(0.82,0,0.06);doorPivot.add(handle);
      if(cold){const frost=new THREE.Mesh(new THREE.BoxGeometry(0.54,0.55,0.018),new THREE.MeshLambertMaterial({color:0x9caeaa,transparent:true,opacity:0.72}));frost.position.set(0.45,0.37,0.052);doorPivot.add(frost);}
      else if(style==='hospital'){
        const crossMat=new THREE.MeshBasicMaterial({color:0x9f3028});
        const v=new THREE.Mesh(new THREE.BoxGeometry(0.11,0.45,0.025),crossMat);v.position.set(0.46,0,0.06);doorPivot.add(v);
        const hbar=new THREE.Mesh(new THREE.BoxGeometry(0.45,0.11,0.025),crossMat);hbar.position.set(0.46,0,0.061);doorPivot.add(hbar);
      }else for(let y=-0.56;y<=0.57;y+=0.28){const vent=new THREE.Mesh(new THREE.BoxGeometry(0.42,0.035,0.025),darkMetal);vent.position.set(0.46,y,0.06);doorPivot.add(vent);}
      const reach=new THREE.Object3D();reach.position.set(0,0,0.78);storage.add(reach);
      storage.userData={type:'container',interactive:true,label:cold?'LEDNICE':style==='hospital'?'LÉKÁRNIČKA':style==='school'?'SKŘÍŇKA':'SKŘÍŇ',isOpen:false,animating:false,door:doorPivot,openAngle:-1.38,interactPoint:reach,lootObjects:[],revealed:false};
      this.sceneManager.interactiveObjects.push(storage);
      const storageLoot={home:[['apple',1],['bread',1]],safehouse:[['water',1],['bandage',1]],shop:[['orange',1],['cannedFood',1],['jerky',1]],hospital:[['medkit',1],['antibiotics',1]],school:[['apple',1],['milk',1],['cake',1]],depot:[['ammo',14],['shotgunAmmo',6]],workshop:[['battery',1],['toolkit',1]],chapel:[['water',1],['bread',1]]}[style]||[['ammo',8],['water',1]];
      group.updateMatrixWorld(true);const lootAnchor=storage.getWorldPosition(new THREE.Vector3());
      storageLoot.forEach(function(entry,index){
        const item=this.createItem(lootAnchor.x-0.27+(index%2)*0.4,0.42,lootAnchor.z+0.98+Math.floor(index/2)*0.3,entry[0],entry[1],0x77704c);
        item.visible=false;if(item.userData.glow)item.userData.glow.visible=false;storage.userData.lootObjects.push(item);
      }.bind(this));

      // Scuff marks and dust on the floor for texture
      const scuffMat = new THREE.MeshBasicMaterial({
        color: 0x000000, transparent: true, opacity: 0.16, depthWrite: false,
      });
      for (let i = 0; i < 6; i++) {
        const scuff = new THREE.Mesh(
          new THREE.PlaneGeometry(0.3 + Math.random() * 0.7, 0.15 + Math.random() * 0.3),
          scuffMat
        );
        scuff.rotation.x = -Math.PI / 2;
        scuff.rotation.z = Math.random() * Math.PI;
        scuff.position.set(
          (Math.random() - 0.5) * (w - 1),
          0.02,
          (Math.random() - 0.5) * (d - 1)
        );
        inner.add(scuff);
      }
    },

    /**
     * Setup street
     */
    setupStreet: function() {
      // Street lamps already added in lighting

      // Fire hydrant
      const hydrantGeo = new THREE.CylinderGeometry(0.15, 0.15, 0.6);
      const hydrantMat = new THREE.MeshLambertMaterial({ color: 0xaa2222 });
      const hydrant = new THREE.Mesh(hydrantGeo, hydrantMat);
      hydrant.position.set(-5, 0.55, -5);
      this.scene.add(hydrant);

      // Trash cans
      const trashGeo = new THREE.CylinderGeometry(0.3, 0.3, 0.8);
      const trashMat = new THREE.MeshLambertMaterial({ color: 0x444444 });

      const trash1 = new THREE.Mesh(trashGeo, trashMat);
      trash1.position.set(5, 0.65, -15);
      this.scene.add(trash1);

      const trash2 = new THREE.Mesh(trashGeo, trashMat);
      trash2.position.set(-5, 0.65, 15);
      this.scene.add(trash2);

      // Bench
      const benchGroup = new THREE.Group();
      const seatGeo = new THREE.BoxGeometry(2, 0.1, 0.5);
      const legGeo = new THREE.BoxGeometry(0.1, 0.5, 0.5);
      const benchMat = new THREE.MeshLambertMaterial({ color: 0x5a3a1a });

      const seat = new THREE.Mesh(seatGeo, benchMat);
      seat.position.y = 0.5;
      benchGroup.add(seat);

      const leg1 = new THREE.Mesh(legGeo, benchMat);
      leg1.position.set(-0.8, 0.25, 0);
      benchGroup.add(leg1);

      const leg2 = new THREE.Mesh(legGeo, benchMat);
      leg2.position.set(0.8, 0.25, 0);
      benchGroup.add(leg2);

      benchGroup.position.set(-5, 0.25, -8);
      this.scene.add(benchGroup);
    },

    /**
     * Setup vehicles
     */
    setupVehicles: function() {
      // Abandoned car 1
      this.createCar(-3, -12, 0.3, 0x4a4a5a);

      // Abandoned car 2
      this.createCar(4, 5, -0.2, 0x5a3a3a);

      // Abandoned car 3 (on side)
      this.createCar(-2, 25, 1.57, 0x3a4a3a);
    },

    /**
     * Create a car
     */
    createCar: function(x, z, rotY, color) {
      const group=new THREE.Group();
      const bodyMat=new THREE.MeshLambertMaterial({color:color,flatShading:true});
      const trimMat=new THREE.MeshLambertMaterial({color:0x373a3c,flatShading:true});
      const seatMat=new THREE.MeshLambertMaterial({color:0x34312b,flatShading:true});
      // Low chassis, hood and boot leave the cabin open instead of filling it
      // with one opaque block that the seats and footwell were buried inside.
      const body=new THREE.Mesh(new THREE.BoxGeometry(1.88,0.2,3.72),trimMat);body.position.y=0.25;body.castShadow=true;group.add(body);
      const hood=new THREE.Mesh(new THREE.BoxGeometry(1.9,0.22,1.25),bodyMat);hood.position.set(0,0.55,1.28);group.add(hood);
      const boot=new THREE.Mesh(new THREE.BoxGeometry(1.86,0.2,1.0),bodyMat);boot.position.set(0,0.55,-1.38);group.add(boot);
      // Restore the continuous exterior silhouette around the cabin and wheels.
      // These lower quarter panels sit behind the hinged doors and keep the car
      // from reading as a chassis with loose parts after opening a door.
      [-1,1].forEach(function(side){
        [[1.18,1.22],[-1.2,1.05]].forEach(function(section){
          const fender=new THREE.Mesh(new THREE.BoxGeometry(0.16,0.38,section[1]),bodyMat);
          fender.position.set(side*0.84,0.48,section[0]);fender.castShadow=true;group.add(fender);
        });
        // Continuous lower body ties the wheel arches and doors together.
        const lowerSide=new THREE.Mesh(new THREE.BoxGeometry(0.13,0.42,1.05),bodyMat);
        lowerSide.position.set(side*0.84,0.49,0.13);lowerSide.castShadow=true;group.add(lowerSide);
        const sill=new THREE.Mesh(new THREE.BoxGeometry(0.14,0.2,0.82),trimMat);
        sill.position.set(side*0.86,0.31,0.13);group.add(sill);
        const roofRail=new THREE.Mesh(new THREE.BoxGeometry(0.1,0.1,1.85),bodyMat);
        roofRail.position.set(side*0.82,1.48,-0.3);group.add(roofRail);
      });
      // Open cabin cage makes the seats, console and dashboard visible through glass.
      const roof=new THREE.Mesh(new THREE.BoxGeometry(1.82,0.14,1.95),new THREE.MeshLambertMaterial({color:color,flatShading:true}));roof.position.set(0,1.48,-0.3);group.add(roof);
      [-0.82,0.82].forEach(function(px){[-1.18,0.62].forEach(function(pz){const pillar=new THREE.Mesh(new THREE.BoxGeometry(0.12,0.92,0.13),trimMat);pillar.position.set(px,1.05,pz);group.add(pillar);});});
      const windscreenBase=new THREE.Mesh(new THREE.BoxGeometry(1.72,0.1,0.12),trimMat);windscreenBase.position.set(0,0.87,0.58);group.add(windscreenBase);
      const rearGlassBase=new THREE.Mesh(new THREE.BoxGeometry(1.72,0.09,0.12),trimMat);rearGlassBase.position.set(0,0.87,-1.18);group.add(rearGlassBase);
      const addCarPane=function(w,h,pos,rotY){
        const holder=new THREE.Group();holder.position.set(pos[0],pos[1],pos[2]);holder.rotation.y=rotY||0;group.add(holder);
        const pane=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshPhongMaterial({color:0x70858a,transparent:true,opacity:0.4,shininess:45,specular:0x849598,side:THREE.DoubleSide,depthWrite:false}));holder.add(pane);
        const chips=new THREE.Group();chips.visible=false;holder.add(chips);
        for(let i=0;i<5;i++){const chip=new THREE.Mesh(new THREE.PlaneGeometry(0.13+Math.random()*0.12,0.22),new THREE.MeshPhongMaterial({color:0xaac0c8,transparent:true,opacity:0.65,side:THREE.DoubleSide,depthWrite:false}));chip.position.set((Math.random()-0.5)*w,(Math.random()-0.5)*h,0.012);chip.rotation.z=Math.random()*0.8-0.4;chips.add(chip);}
        holder.userData={type:'carWindow',pane:pane,shards:chips,glassHits:0,isBroken:false,doorLabel:'Car window',carRef:group,carSide:Math.abs(rotY)>0.1?Math.sign(pos[0]):0,isDoorWindow:Math.abs(rotY)>0.1&&Math.abs(pos[2]-0.28)<0.02};
        const crack=new THREE.Group();crack.visible=false;holder.add(crack);
        [[[0,0],[-0.2,0.17],[-0.08,0.02],[0.22,0.15]],[[0,0],[-0.28,-0.16],[-0.07,-0.02],[0.31,-0.18]]].forEach(function(points){
          const line=new THREE.Line(new THREE.BufferGeometry().setFromPoints(points.map(function(p){return new THREE.Vector3(p[0],p[1],0.02);})),new THREE.LineBasicMaterial({color:0xc1d0d4}));crack.add(line);
        });
        holder.userData.crackStages=[crack];
        this.windows.push(holder);this.sceneManager.interactiveObjects.push(holder);return holder;
      }.bind(this);
      addCarPane(1.55,0.43,[0,1.16,0.69],0);
      addCarPane(1.48,0.37,[0,1.16,-1.28],Math.PI);
      [-1,1].forEach(function(side){[-0.68,0.28].forEach(function(zside){addCarPane(0.76,0.4,[side*0.84,1.15,zside],side*Math.PI/2);});});
      [-0.42,0.42].forEach(function(sx){[0.02,-0.72].forEach(function(sz){
        const base=new THREE.Mesh(new THREE.BoxGeometry(0.62,0.18,0.66),seatMat);base.position.set(sx,0.91,sz);group.add(base);
        const back=new THREE.Mesh(new THREE.BoxGeometry(0.62,0.62,0.16),seatMat);back.position.set(sx,1.22,sz-0.22);back.rotation.x=-0.08;group.add(back);
        const headrest=new THREE.Mesh(new THREE.BoxGeometry(0.3,0.18,0.12),seatMat);headrest.position.set(sx,1.43,sz-0.22);group.add(headrest);
      });});
      const dash=new THREE.Mesh(new THREE.BoxGeometry(1.72,0.24,0.38),trimMat);dash.position.set(0,0.95,0.54);group.add(dash);
      // Driver footwell with rubber mat, clutch, brake, accelerator and manual shifter.
      const footwell=new THREE.Mesh(new THREE.BoxGeometry(1.45,0.055,0.78),new THREE.MeshLambertMaterial({color:0x202322}));footwell.position.set(0,0.63,0.72);group.add(footwell);
      [-0.39,-0.18,0.05].forEach(function(px,i){const pedal=new THREE.Mesh(new THREE.BoxGeometry(0.13,0.035,0.09),trimMat);pedal.position.set(px,0.72,0.88+(i===2?0.05:0));pedal.rotation.x=-0.18;group.add(pedal);for(let g=0;g<3;g++){const groove=new THREE.Mesh(new THREE.BoxGeometry(0.075,0.008,0.009),new THREE.MeshLambertMaterial({color:0x77756d}));groove.position.set(px,0.744,0.85+(i===2?0.05:0)+g*0.025);group.add(groove);}});
      const shifter=new THREE.Mesh(new THREE.CylinderGeometry(0.025,0.035,0.28,6),trimMat);shifter.position.set(0.2,0.88,0.12);shifter.rotation.x=-0.22;group.add(shifter);
      const shiftKnob=new THREE.Mesh(new THREE.SphereGeometry(0.065,7,6),new THREE.MeshLambertMaterial({color:0x282522}));shiftKnob.position.set(0.2,1.02,0.09);group.add(shiftKnob);
      const shiftBoot=new THREE.Mesh(new THREE.BoxGeometry(0.16,0.08,0.16),seatMat);shiftBoot.position.set(0.2,0.76,0.12);group.add(shiftBoot);
      const console=new THREE.Mesh(new THREE.BoxGeometry(0.45,0.25,0.75),trimMat);console.position.set(0,0.78,-0.05);group.add(console);
      const steering=new THREE.Mesh(new THREE.TorusGeometry(0.19,0.025,6,12),trimMat);steering.position.set(-0.45,1.12,0.34);steering.rotation.x=Math.PI/2-0.2;group.add(steering);
      const screen=new THREE.Mesh(new THREE.BoxGeometry(0.42,0.14,0.035),new THREE.MeshBasicMaterial({color:0x405f54}));screen.position.set(0,1.12,0.57);group.add(screen);
      const bumperMat=new THREE.MeshLambertMaterial({color:0x595956});
      [2.0,-2.0].forEach(function(zb){const m=new THREE.Mesh(new THREE.BoxGeometry(1.92,0.15,0.14),bumperMat);m.position.set(0,0.26,zb);group.add(m);});
      const wheelMat=new THREE.MeshLambertMaterial({color:0x151515});
      [[-1,1.2],[1,1.2],[-1,-1.2],[1,-1.2]].forEach(function(p){const wheel=new THREE.Mesh(new THREE.CylinderGeometry(0.31,0.31,0.22,8),wheelMat);wheel.rotation.z=Math.PI/2;wheel.position.set(p[0],0.3,p[1]);group.add(wheel);});
      [-0.67,0.67].forEach(function(px){const lamp=new THREE.Mesh(new THREE.BoxGeometry(0.26,0.14,0.045),new THREE.MeshBasicMaterial({color:0xb18a52}));lamp.position.set(px,0.52,2.01);group.add(lamp);});
      const carParts=[];
      [-1,1].forEach(function(side){
        // Put the hinge at the front edge. Center-pivoted oversized doors
        // swung loose and made the car look like a pile of disconnected slabs.
        const pivot=new THREE.Group();pivot.position.set(side*0.92,0.76,0.62);group.add(pivot);
        const leaf=new THREE.Mesh(new THREE.BoxGeometry(0.08,0.62,0.88),bodyMat);leaf.position.set(side*0.015,-0.09,-0.46);leaf.castShadow=true;pivot.add(leaf);
        const inset=new THREE.Mesh(new THREE.BoxGeometry(0.018,0.34,0.54),seatMat);inset.position.set(-side*0.032,-0.12,-0.46);pivot.add(inset);
        const waist=new THREE.Mesh(new THREE.BoxGeometry(0.025,0.055,0.78),trimMat);waist.position.set(side*0.052,0.23,-0.46);pivot.add(waist);
        const handle=new THREE.Mesh(new THREE.BoxGeometry(0.025,0.045,0.14),new THREE.MeshLambertMaterial({color:0x928b76}));handle.position.set(side*0.06,0.08,-0.72);pivot.add(handle);
        const doorWindow=this.windows.find(function(w){return w.userData.carRef===group&&w.userData.isDoorWindow&&w.userData.carSide===side;});
        if(doorWindow){group.remove(doorWindow);pivot.add(doorWindow);doorWindow.position.set(-side*0.08,0.39,-0.34);doorWindow.rotation.y=side*Math.PI/2;}
        const interactPoint=new THREE.Object3D();interactPoint.position.set(0,0,-0.46);pivot.add(interactPoint);
        pivot.userData={type:'carPart',partKind:'door',label:side<0?'Left car door':'Right car door',isOpen:false,closedRotY:0,openRotY:side<0?0.95:-0.95,pivot:pivot,doorWindow:doorWindow,interactPoint:interactPoint};
        carParts.push(pivot);this.sceneManager.interactiveObjects.push(pivot);
      }.bind(this));
      const trunk=new THREE.Group();trunk.position.set(0,0.77,-1.52);group.add(trunk);
      const lid=new THREE.Mesh(new THREE.BoxGeometry(1.58,0.1,0.72),bodyMat);lid.position.set(0,0,-0.36);trunk.add(lid);
      const latch=new THREE.Mesh(new THREE.BoxGeometry(0.26,0.08,0.04),trimMat);latch.position.set(0,-0.02,-0.68);trunk.add(latch);
      const cargo=new THREE.Group();cargo.position.set(0,0.79,-1.93);group.add(cargo);cargo.visible=false;
      const cargoMat=new THREE.MeshLambertMaterial({color:0x292d2d,flatShading:true});
      const cargoBed=new THREE.Mesh(new THREE.BoxGeometry(1.35,0.08,0.76),cargoMat);cargo.add(cargoBed);
      const cargoBag=new THREE.Mesh(new THREE.BoxGeometry(0.55,0.3,0.42),new THREE.MeshLambertMaterial({color:0x514938}));cargoBag.position.set(0,0.18,0);cargo.add(cargoBag);
      trunk.userData={type:'carPart',partKind:'trunk',label:'Trunk',isOpen:false,closedRotX:0,openRotX:0.88,pivot:trunk,cargo:cargo,searched:false,lootAmmo:8+Math.floor(Math.random()*8)};
      carParts.push(trunk);this.sceneManager.interactiveObjects.push(trunk);
      group.position.set(x,0,z);group.rotation.y=rotY;this.scene.add(group);
      group.userData.collider=true;group.userData.carParts=carParts;
      this.sceneManager.addPlatformCollider(group,0.8);this.cars.push(group);return group;
    },

    /**
     * Setup props
     */
    setupProps: function() {
      // Every prop below is textured through PSXTexture (procedural PSX-style
      // maps) instead of flat colours, and anything you can realistically stand
      // on is registered as a platform so the player can jump on it.

      const self = this;

      // --- shared material helpers ---------------------------------------
      const texMat = function(key, w, h, type, options, repeat) {
        const t = PSXTexture.getTexture(key, w, h, type, options);
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        if (repeat) t.repeat.set(repeat[0], repeat[1]);
        const m = new THREE.MeshLambertMaterial({ map: t });
        return m;
      };

      const metalTex = texMat('props_metal', 64, 64, 'metal', { color: 0x6a6a70 }, [1, 1]);
      const rustTex = texMat('props_rust', 64, 64, 'rust', { color: 0x7a4a20 }, [1, 1]);
      const woodTex = texMat('props_wood', 64, 64, 'woodPlank', { color: 0x6b4423, planks: 3 }, [1, 1]);
      const woodDarkTex = texMat('props_wood_dark', 64, 64, 'woodPlank', { color: 0x4a3018, planks: 4 }, [1, 1]);
      const concreteTex = texMat('props_concrete', 64, 64, 'concrete', { color: 0x5a5a5e }, [1, 1]);
      const plasticTex = texMat('props_plastic', 64, 64, 'metalPanel', { color: 0x2a4a2a, ribWidth: 6 }, [1, 1]);
      const bagTex = texMat('props_bag', 32, 32, 'noise', { color: 0x14140f }, [1, 1]);

      // Register a mesh as both a solid collider and a walkable surface.
      const addSolid = function(mesh, standable, topY) {
        self.scene.add(mesh);
        mesh.userData.collider = true;
        if (standable) {
          self.sceneManager.addPlatformCollider(mesh, topY);
        } else {
          self.sceneManager.colliders.push({
            object: mesh,
            box: new THREE.Box3().setFromObject(mesh),
          });
        }
        return mesh;
      };

      // --- Oil drums / barrels (climbable) -------------------------------
      const barrelGeo = new THREE.CylinderGeometry(0.4, 0.4, 1, 10);
      const barrelSpots = [
        { x: -5, z: -18, mat: rustTex },
        { x: -4.5, z: -17.4, mat: metalTex },
        { x: -7.5, z: -12, mat: rustTex },
        { x: 7.6, z: 6, mat: metalTex },
        { x: 7.2, z: 6.6, mat: rustTex },
        { x: -7.8, z: 24, mat: rustTex },
      ];
      barrelSpots.forEach(function(b) {
        const barrel = new THREE.Mesh(barrelGeo, b.mat);
        barrel.position.set(b.x, 0.5, b.z);
        barrel.rotation.y = Math.random() * Math.PI;
        // Two dark bands read as the drum's rolling hoops
        const band = new THREE.Mesh(
          new THREE.CylinderGeometry(0.405, 0.405, 0.08, 10),
          new THREE.MeshLambertMaterial({ color: 0x1a1a1a, flatShading: true })
        );
        band.position.y = 0.2;
        barrel.add(band);
        addSolid(barrel, true);
      });

      // --- Crates: a stack you can climb (textured wood) -----------------
      const crateGeo = new THREE.BoxGeometry(0.8, 0.8, 0.8);
      const crateDefs = [
        { x: 5, y: 0.4, z: -25, rot: 0 },
        { x: 5.8, y: 0.4, z: -24.4, rot: 0.3 },
        { x: 5.4, y: 1.2, z: -24.8, rot: 0.5 },
        { x: -6.5, y: 0.4, z: -8, rot: 0.2 },
        { x: -6.9, y: 1.2, z: -7.6, rot: -0.3 },
        { x: 6.5, y: 0.4, z: 18, rot: 0.1 },
        { x: 6.9, y: 1.2, z: 18.4, rot: 0.4 },
        { x: -6.2, y: 0.4, z: 26, rot: -0.2 },
      ];
      crateDefs.forEach(function(c) {
        const crate = new THREE.Mesh(crateGeo, woodTex);
        crate.position.set(c.x, c.y, c.z);
        crate.rotation.y = c.rot;
        crate.castShadow = true;
        // Edge framing so the crate reads as a crate, not a brown cube
        const frame = new THREE.Mesh(
          new THREE.BoxGeometry(0.84, 0.1, 0.84),
          woodDarkTex
        );
        frame.position.y = 0.36;
        crate.add(frame);
        const frame2 = frame.clone();
        frame2.position.y = -0.36;
        crate.add(frame2);
        addSolid(crate, true);
      });

      // --- Dumpsters (big, climbable, corrugated) ------------------------
      const dumpsterDefs = [
        { x: -6.8, z: -3, rot: 0.25 },
        { x: 6.8, z: -14, rot: -0.4 },
        { x: -6.5, z: 14, rot: 0.15 },
      ];
      dumpsterDefs.forEach(function(d) {
        const group = new THREE.Group();
        const body = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.25, 1.15), plasticTex);
        body.position.y = 0.72;
        body.castShadow = true;
        group.add(body);
        // Lid, half open
        const lid = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.08, 1.2), metalTex);
        lid.position.set(0, 1.4, -0.5);
        lid.rotation.x = -0.5;
        group.add(lid);
        // Wheels
        [-0.7, 0.7].forEach(function(wx) {
          const wheel = new THREE.Mesh(
            new THREE.CylinderGeometry(0.14, 0.14, 0.1, 8),
            new THREE.MeshLambertMaterial({ color: 0x111111, flatShading: true })
          );
          wheel.rotation.z = Math.PI / 2;
          wheel.position.set(wx, 0.14, 0.55);
          group.add(wheel);
        });
        // Trash spilling out of the open end
        for (let i = 0; i < 6; i++) {
          const spill = new THREE.Mesh(
            new THREE.BoxGeometry(0.14 + Math.random() * 0.14, 0.1, 0.14 + Math.random() * 0.14),
            bagTex
          );
          spill.position.set(
            (Math.random() - 0.5) * 1.4,
            0.06,
            0.75 + Math.random() * 0.5
          );
          spill.rotation.y = Math.random() * Math.PI;
          group.add(spill);
        }
        group.position.set(d.x, 0, d.z);
        group.rotation.y = d.rot;
        self.scene.add(group);
        group.userData.collider = true;
        // Stand on the body rim (~1.35); the half-open lid is not a surface.
        self.sceneManager.addPlatformCollider(group, 1.35);
      });

      // --- Trash bags (dark, lumpy) --------------------------------------
      const trashBagPositions = [
        { x: -5.5, z: -12 }, { x: 5.2, z: -8 },
        { x: -4.8, z: 18 }, { x: 5.5, z: 22 },
        { x: -3.2, z: -30 }, { x: 3.6, z: 30 },
        { x: 0.5, z: -35 },
      ];
      trashBagPositions.forEach(function(pos) {
        const bag = new THREE.Mesh(new THREE.SphereGeometry(0.26, 7, 5), bagTex);
        bag.position.set(pos.x, 0.16, pos.z);
        bag.scale.y = 0.75;
        bag.rotation.y = Math.random() * Math.PI;
        self.scene.add(bag);
      });

      // --- Scattered papers ----------------------------------------------
      const paperMat = new THREE.MeshLambertMaterial({ color: 0xccccaa, side: THREE.DoubleSide });
      for (let i = 0; i < 22; i++) {
        const paper = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 0.2), paperMat);
        paper.rotation.x = -Math.PI / 2;
        paper.rotation.z = Math.random() * Math.PI;
        paper.position.set((Math.random() - 0.5) * 8, 0.012, (Math.random() - 0.5) * 55);
        this.scene.add(paper);
      }

      // --- Police barricade (low enough to vault) ------------------------
      const barricadeMat = texMat('barricade', 64, 32, 'metalPanel', { color: 0xbbbbbb, ribWidth: 8 }, [1, 1]);
      const buildBarricade = function() {
        const group = new THREE.Group();
        const top = new THREE.Mesh(new THREE.BoxGeometry(2, 0.15, 0.1), barricadeMat);
        top.position.y = 0.82;
        group.add(top);
        const leg1 = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.82, 0.4), barricadeMat);
        leg1.position.set(-0.8, 0.41, 0);
        group.add(leg1);
        const leg2 = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.82, 0.4), barricadeMat);
        leg2.position.set(0.8, 0.41, 0);
        group.add(leg2);
        // Hazard stripes
        const stripeMat = new THREE.MeshBasicMaterial({ color: 0xcc6600 });
        for (let i = 0; i < 4; i++) {
          const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.1, 0.11), stripeMat);
          stripe.position.set(-0.75 + i * 0.5, 0.82, 0);
          stripe.rotation.z = 0.3;
          group.add(stripe);
        }
        return group;
      };
      const placeBarricade = function(x, z, rotY) {
        const group = buildBarricade();
        group.position.set(x, 0, z);
        group.rotation.y = rotY;
        self.scene.add(group);
        group.userData.collider = true;
        group.updateMatrixWorld(true);
        self.sceneManager.colliders.push({
          object: group,
          box: new THREE.Box3().setFromObject(group),
        });
        // The top rail is 0.9 m up — jump onto it, then over.
      };
      placeBarricade(0, -5, 0.2);
      // A second barricade further down the street
      placeBarricade(-2.5, 20, -0.35);

      // --- Benches (wood slats, climbable seat) --------------------------
      const benchMat = texMat('bench_wood', 64, 32, 'woodPlank', { color: 0x5a3a1a, planks: 5 }, [1, 1]);
      const benchSpots = [
        { x: -5, z: -8, rot: 0 },
        { x: 5, z: 12, rot: Math.PI },
        { x: -5, z: 28, rot: 0.3 },
      ];
      benchSpots.forEach(function(b) {
        const group = new THREE.Group();
        const seat = new THREE.Mesh(new THREE.BoxGeometry(2, 0.1, 0.5), benchMat);
        seat.position.y = 0.5;
        group.add(seat);
        const back = new THREE.Mesh(new THREE.BoxGeometry(2, 0.45, 0.08), benchMat);
        back.position.set(0, 0.75, -0.21);
        group.add(back);
        [-0.8, 0.8].forEach(function(lx) {
          const leg = new THREE.Mesh(
            new THREE.BoxGeometry(0.1, 0.5, 0.5),
            new THREE.MeshLambertMaterial({ color: 0x2a2a2a, flatShading: true })
          );
          leg.position.set(lx, 0.25, 0);
          group.add(leg);
        });
        group.position.set(b.x, 0, b.z);
        group.rotation.y = b.rot;
        self.scene.add(group);
        group.userData.collider = true;
        // You stand on the SEAT (0.55). The backrest rises to ~0.98 and would
        // otherwise be treated as the surface, blocking you at hip height.
        self.sceneManager.addPlatformCollider(group, 0.55);
      });

      // --- Fire hydrant --------------------------------------------------
      const hydrant = new THREE.Mesh(
        new THREE.CylinderGeometry(0.15, 0.17, 0.62, 8),
        new THREE.MeshLambertMaterial({ color: 0xaa2222, flatShading: true })
      );
      hydrant.position.set(-5, 0.31, -5);
      const hydrantCap = new THREE.Mesh(
        new THREE.SphereGeometry(0.15, 8, 6),
        new THREE.MeshLambertMaterial({ color: 0x882222, flatShading: true })
      );
      hydrantCap.position.y = 0.31;
      hydrantCap.scale.y = 0.6;
      hydrant.add(hydrantCap);
      this.scene.add(hydrant);
      hydrant.userData.collider = true;
      this.sceneManager.colliders.push({
        object: hydrant,
        box: new THREE.Box3().setFromObject(hydrant),
      });

      // --- Trash cans (tall, climbable) ----------------------------------
      const trashGeo = new THREE.CylinderGeometry(0.32, 0.28, 0.9, 10);
      const trashSpots = [
        { x: 5, z: -15 }, { x: -5, z: 15 }, { x: 3.5, z: -30 }, { x: -3.5, z: 32 },
      ];
      trashSpots.forEach(function(t) {
        const can = new THREE.Mesh(trashGeo, metalTex);
        can.position.set(t.x, 0.45, t.z);
        const rim = new THREE.Mesh(
          new THREE.CylinderGeometry(0.34, 0.34, 0.06, 10),
          new THREE.MeshLambertMaterial({ color: 0x333333, flatShading: true })
        );
        rim.position.y = 0.44;
        can.add(rim);
        self.addPropSolid(can, true);
      });

      // --- Debris (concrete chunks) --------------------------------------
      for (let i = 0; i < 26; i++) {
        const debrisGeo = new THREE.BoxGeometry(
          0.2 + Math.random() * 0.3,
          0.1 + Math.random() * 0.2,
          0.2 + Math.random() * 0.3
        );
        const debrisMat = new THREE.MeshLambertMaterial({
          map: PSXTexture.getTexture('debris_' + i, 16, 16, 'concrete', {
            color: new THREE.Color().setHSL(0.08, 0.06, 0.18 + Math.random() * 0.2).getHex(),
          }),
          flatShading: true,
        });
        const debris = new THREE.Mesh(debrisGeo, debrisMat);
        debris.position.set((Math.random() - 0.5) * 10, 0.1, (Math.random() - 0.5) * 60);
        debris.rotation.y = Math.random() * Math.PI;
        this.scene.add(debris);
      }

      // --- Blood stains --------------------------------------------------
      const bloodTex = PSXTexture.getTexture('blood', 32, 32, 'blood');
      const bloodMat = new THREE.MeshBasicMaterial({ map: bloodTex, transparent: true });

      const blood1 = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), bloodMat);
      blood1.rotation.x = -Math.PI / 2;
      blood1.position.set(2, 0.02, -8);
      this.scene.add(blood1);

      const blood2 = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.8), bloodMat);
      blood2.rotation.x = -Math.PI / 2;
      blood2.position.set(-3, 0.02, 3);
      this.scene.add(blood2);

      // Blood trail (dragged body)
      for (let i = 0; i < 8; i++) {
        const trail = new THREE.Mesh(
          new THREE.PlaneGeometry(0.3 + Math.random() * 0.3, 0.4 + Math.random() * 0.4),
          bloodMat
        );
        trail.rotation.x = -Math.PI / 2;
        trail.rotation.z = Math.random() * 0.5;
        trail.position.set(-2 + i * 0.15, 0.015, -15 + i * 0.8);
        this.scene.add(trail);
      }
      // A second, longer trail near the far end of the street
      for (let i = 0; i < 12; i++) {
        const trail = new THREE.Mesh(
          new THREE.PlaneGeometry(0.3 + Math.random() * 0.4, 0.4 + Math.random() * 0.5),
          bloodMat
        );
        trail.rotation.x = -Math.PI / 2;
        trail.rotation.z = Math.random() * 0.6;
        trail.position.set(4 + Math.sin(i) * 0.4, 0.015, 5 + i * 1.6);
        this.scene.add(trail);
      }

      // --- Tipped-over dumpster with rubbish -----------------------------
      const dumpsterMat = texMat('dumpster_tipped', 64, 64, 'metalPanel', { color: 0x2a4a2a, ribWidth: 5 }, [1, 1]);
      const dumpster = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.2, 1.2), dumpsterMat);
      dumpster.position.set(-5.5, 0.62, 8);
      dumpster.rotation.z = 0.9;
      dumpster.rotation.y = 0.3;
      this.scene.add(dumpster);
      this.sceneManager.addPlatformCollider(dumpster);
      // Trash spilling out
      for (let i = 0; i < 8; i++) {
        const spill = new THREE.Mesh(
          new THREE.BoxGeometry(0.15 + Math.random() * 0.15, 0.1, 0.15 + Math.random() * 0.15),
          bagTex
        );
        spill.position.set(
          -5.5 + (Math.random() - 0.5) * 1.5,
          0.05,
          8 + (Math.random() - 0.5) * 1.5
        );
        spill.rotation.y = Math.random() * Math.PI;
        this.scene.add(spill);
      }

      // --- Broken wall section (textured rubble pile) --------------------
      const rubbleMat = texMat('rubble', 64, 64, 'brick', { color: 0x5a4a44, mortarColor: 0x2e2a28 }, [1, 1]);
      for (let i = 0; i < 14; i++) {
        const rubble = new THREE.Mesh(
          new THREE.BoxGeometry(
            0.2 + Math.random() * 0.4,
            0.15 + Math.random() * 0.3,
            0.2 + Math.random() * 0.4
          ),
          rubbleMat
        );
        rubble.position.set(
          8 + (Math.random() - 0.5) * 2,
          0.1 + Math.random() * 0.3,
          -18 + (Math.random() - 0.5) * 2
        );
        rubble.rotation.set(Math.random() * 0.5, Math.random() * Math.PI, Math.random() * 0.5);
        this.scene.add(rubble);
      }

      // --- Overgrown vegetation (weeds through cracks) -------------------
      const weedMat = new THREE.MeshLambertMaterial({ color: 0x2a4a1a, flatShading: true });
      for (let i = 0; i < 34; i++) {
        const weed = new THREE.Mesh(
          new THREE.ConeGeometry(0.03, 0.15 + Math.random() * 0.15, 4),
          weedMat
        );
        weed.position.set((Math.random() - 0.5) * 10, 0.08, (Math.random() - 0.5) * 60);
        weed.rotation.x = (Math.random() - 0.5) * 0.3;
        weed.rotation.z = (Math.random() - 0.5) * 0.3;
        this.scene.add(weed);
      }

      // --- NEW: pallet stacks (climbable, very RE) -----------------------
      const palletDefs = [
        { x: -3.5, z: -22, rot: 0.2 },
        { x: 3.2, z: 22, rot: -0.3 },
        { x: -3.8, z: 6, rot: 0.5 },
      ];
      palletDefs.forEach(function(p) {
        const group = new THREE.Group();
        for (let s = 0; s < 3; s++) {
          const deck = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.06, 1.0), woodDarkTex);
          deck.position.y = 0.13 + s * 0.16;
          group.add(deck);
          // Stringers
          [-0.5, 0, 0.5].forEach(function(sx) {
            const block = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.11, 0.95), woodTex);
            block.position.set(sx, 0.055 + s * 0.16, 0);
            group.add(block);
          });
        }
        group.position.set(p.x, 0, p.z);
        group.rotation.y = p.rot;
        self.scene.add(group);
        group.userData.collider = true;
        // Top deck of the three pallets (~0.45).
        self.sceneManager.addPlatformCollider(group, 0.45);
      });

      // --- NEW: scaffolding tower (climb all the way up) -----------------
      const pipeMat = new THREE.MeshLambertMaterial({ color: 0x8a8a90, flatShading: true });
      const scaffoldSpots = [{ x: 7.5, z: -22 }, { x: -7.5, z: -30 }];
      scaffoldSpots.forEach(function(sp) {
        const group = new THREE.Group();
        // Four uprights
        [[-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]].forEach(function(c) {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.6, 6), pipeMat);
          post.position.set(c[0], 1.3, c[1]);
          group.add(post);
        });
        // Three working platforms
        for (let lvl = 0; lvl < 3; lvl++) {
          const plank = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.07, 1.55), woodTex);
          plank.position.y = 0.5 + lvl * 0.85;
          group.add(plank);
          // Guard rail on the street-facing side
          const rail = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.06, 0.05), pipeMat);
          rail.position.set(0, 0.95 + lvl * 0.85, -0.75);
          group.add(rail);
        }
        group.position.set(sp.x, 0, sp.z);
        self.scene.add(group);
        group.userData.collider = true;
        // Three separate working levels — each plank is its own surface, so you
        // climb from one to the next instead of teleporting to the top.
        for (let lvl = 0; lvl < 3; lvl++) {
          self.sceneManager.addPlatformCollider(group, 0.53 + lvl * 0.85);
        }
      });

      // --- NEW: skip / rubble ramp you can run up ------------------------
      const ramp = new THREE.Mesh(
        new THREE.BoxGeometry(2.4, 0.35, 3.2),
        concreteTex
      );
      ramp.position.set(-2.5, 0.17, -12);
      ramp.rotation.x = -0.14;
      this.scene.add(ramp);
      this.sceneManager.addPlatformCollider(ramp);

      // --- NEW: bus shelter (glass + roof, climbable roof) ---------------
      const shelterSpots = [{ x: 3.5, z: 4, rot: Math.PI }, { x: -3.5, z: -20, rot: 0 }];
      shelterSpots.forEach(function(s) {
        const group = new THREE.Group();
        const roof = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.1, 1.3), metalTex);
        roof.position.y = 2.35;
        group.add(roof);
        const back = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.2, 0.08), metalTex);
        back.position.set(0, 1.15, -0.6);
        group.add(back);
        const glassMat = new THREE.MeshPhongMaterial({
          color: 0x1a2a33, transparent: true, opacity: 0.45,
          shininess: 90, specular: 0x8899aa, side: THREE.DoubleSide,
        });
        const front = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.5, 0.05), glassMat);
        front.position.set(0, 0.85, 0.6);
        group.add(front);
        // Bench inside
        const sBench = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.08, 0.45), benchMat);
        sBench.position.set(0, 0.48, -0.25);
        group.add(sBench);
        group.position.set(s.x, 0, s.z);
        group.rotation.y = s.rot;
        self.scene.add(group);
        group.userData.collider = true;
        // The roof is the surface (2.4) — the bench inside is at 0.48 and the
        // glass wall at ~1.6, neither of which you can stand on from outside.
        self.sceneManager.addPlatformCollider(group, 2.4);
      });

      // --- NEW: newspaper boxes / phone booth props ----------------------
      const boxSpots = [
        { x: -4.2, z: -6 }, { x: 4.2, z: 16 }, { x: -4.2, z: 22 }, { x: 4.2, z: -26 },
      ];
      boxSpots.forEach(function(b) {
        const box = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.1, 0.4), rustTex);
        box.position.set(b.x, 0.55, b.z);
        box.rotation.y = 0.2;
        const slot = new THREE.Mesh(
          new THREE.BoxGeometry(0.3, 0.06, 0.02),
          new THREE.MeshBasicMaterial({ color: 0x000000 })
        );
        slot.position.set(0, 0.15, 0.21);
        box.add(slot);
        self.addPropSolid(box, true);
      });

      // --- NEW: parked bikes lying in the gutter -------------------------
      for (let i = 0; i < 3; i++) {
        const bike = new THREE.Group();
        const frameMat = new THREE.MeshLambertMaterial({ color: 0x222228, flatShading: true });
        [-0.45, 0.45].forEach(function(wx) {
          const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.03, 5, 10), frameMat);
          wheel.rotation.x = Math.PI / 2;
          wheel.position.set(wx, 0.3, 0);
          bike.add(wheel);
        });
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.05, 0.05), frameMat);
        bar.position.set(0, 0.5, 0);
        bike.add(bar);
        bike.position.set(3.4 + i * 0.4, 0, -6 + i * 5);
        bike.rotation.z = Math.PI / 2;    // lying on its side
        bike.rotation.y = Math.random();
        this.scene.add(bike);
      }

      // --- NEW: hanging traffic light over the junction ------------------
      const signalGroup = new THREE.Group();
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.1, 4.6, 8),
        new THREE.MeshLambertMaterial({ color: 0x3a3a40, flatShading: true })
      );
      pole.position.set(0, 2.3, 0);
      signalGroup.add(pole);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.1, 0.1), pole.material);
      arm.position.set(1.2, 4.5, 0);
      signalGroup.add(arm);
      const housing = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.7, 0.22),
        new THREE.MeshLambertMaterial({ color: 0x1a1a1a, flatShading: true })
      );
      housing.position.set(2.3, 4.1, 0);
      signalGroup.add(housing);
      const lampColors = [0xff2200, 0xffaa00, 0x22ff44];
      lampColors.forEach(function(c, i) {
        const lamp = new THREE.Mesh(
          new THREE.CircleGeometry(0.075, 8),
          new THREE.MeshBasicMaterial({ color: c })
        );
        lamp.position.set(2.46, 4.32 - i * 0.2, 0);
        lamp.rotation.y = Math.PI / 2;
        signalGroup.add(lamp);
      });
      signalGroup.position.set(-4.6, 0, 0);
      this.scene.add(signalGroup);

      // --- NEW: chain-link fence panels along the pavement ---------------
      const fenceMat = new THREE.MeshLambertMaterial({
        color: 0x6a6a70, wireframe: true, transparent: true, opacity: 0.75,
      });
      const fenceSpots = [
        { x: -3.9, z: -26, len: 8, rot: 0 },
        { x: 3.9, z: 26, len: 8, rot: 0 },
      ];
      fenceSpots.forEach(function(f) {
        for (let i = 0; i < f.len; i++) {
          const post = new THREE.Mesh(
            new THREE.CylinderGeometry(0.04, 0.04, 1.9, 6),
            new THREE.MeshLambertMaterial({ color: 0x4a4a50, flatShading: true })
          );
          post.position.set(f.x, 0.95, f.z - f.len / 2 + i);
          this.scene.add(post);
        }
        const mesh = new THREE.Mesh(
          new THREE.PlaneGeometry(f.len, 1.8),
          fenceMat
        );
        mesh.position.set(f.x, 0.9, f.z);
        mesh.rotation.y = Math.PI / 2;
        this.scene.add(mesh);
      }.bind(this));

      // --- NEW: sandbag emplacement (climbable, cover) -------------------
      const sandMat = texMat('sandbags', 64, 64, 'noise', { color: 0x6a5f45 }, [1, 1]);
      const sandSpots = [{ x: 6.5, z: -8 }, { x: -6.5, z: 10 }];
      sandSpots.forEach(function(s) {
        const group = new THREE.Group();
        for (let row = 0; row < 3; row++) {
          const n = 4 - (row === 1 ? 0 : 1);
          for (let i = 0; i < n; i++) {
            const bag = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.22, 0.34), sandMat);
            bag.position.set(-0.75 + i * 0.5 + (row % 2) * 0.25, 0.11 + row * 0.21, 0);
            bag.rotation.y = (Math.random() - 0.5) * 0.2;
            group.add(bag);
          }
        }
        group.position.set(s.x, 0, s.z);
        self.scene.add(group);
        group.userData.collider = true;
        // Top of the third sandbag row (~0.64).
        self.sceneManager.addPlatformCollider(group, 0.64);
      });
    },

    /**
     * Helper: add a prop mesh as a solid collider (+ optional walkable top).
     */
    addPropSolid: function(mesh, standable, topY) {
      this.scene.add(mesh);
      mesh.userData.collider = true;
      if (standable) {
        this.sceneManager.addPlatformCollider(mesh, topY);
      } else {
        this.sceneManager.colliders.push({
          object: mesh,
          box: new THREE.Box3().setFromObject(mesh),
        });
      }
      return mesh;
    },

    /**
     * Setup items
     *
     * Items are placed both on the street and inside the enterable buildings,
     * so opening a door is actually rewarded.
     */
    setupItems: function() {
      // Health pack
      this.createItem(-4, 0.5, -10, 'health', 25, 0xaa2222);

      // Ammo box
      this.createItem(4, 0.5, -15, 'ammo', 15, 0x445544);

      // Key — on the street, near the locked corner shop it opens
      this.createItem(-4, 0.5, 20, 'key', 0, 0xaa9944);

      // Health pack 2
      this.createItem(5, 0.5, 15, 'health', 25, 0xaa2222);

      // Ammo inside the first apartment (x=-12, z=-20). The doorway is on the
      // east wall at world x=-8, so drop the item just inside, at x=-10.5.
      this.createItem(-10.5, 0.5, -19, 'ammo', 20, 0x445544);

      // Health inside the warehouse (x=12, z=-20, west wall at x=8)
      this.createItem(10.5, 0.5, -21, 'health', 30, 0xaa2222);

      // Ammo inside the far apartment (x=-12, z=20)
      this.createItem(-10.5, 0.5, 21, 'ammo', 15, 0x445544);

      // Reward inside the locked corner shop (x=12, z=20)
      this.createItem(10.5, 0.5, 21, 'health', 40, 0xaa2222);
    },

    /**
     * Create an item
     */
    createItem: function(x, y, z, itemType, amount, color) {
      const root=new THREE.Group();root.position.set(x,y,z);
      const mat=function(c){return new THREE.MeshLambertMaterial({color:c,flatShading:true});};
      const add=function(geo,m,px,py,pz){const mesh=new THREE.Mesh(geo,m);mesh.position.set(px,py,pz);root.add(mesh);return mesh;};
      const label=function(text,bg){
        const c=document.createElement('canvas');c.width=128;c.height=64;const ctx=c.getContext('2d');ctx.fillStyle=bg;ctx.fillRect(0,0,128,64);
        ctx.fillStyle='#e9e6d5';ctx.font='bold 26px monospace';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(text,64,32);
        const tex=new THREE.CanvasTexture(c);tex.magFilter=THREE.NearestFilter;return new THREE.MeshBasicMaterial({map:tex,side:THREE.DoubleSide});
      };
      if(itemType==='health'){
        add(new THREE.BoxGeometry(0.48,0.34,0.18),mat(0x8e201b),0,0,0);
        const white=mat(0xe8dfca);add(new THREE.BoxGeometry(0.36,0.11,0.04),white,0,0,0.12);add(new THREE.BoxGeometry(0.11,0.3,0.04),white,0,0,0.12);
      }else if(itemType==='ammo'){
        add(new THREE.BoxGeometry(0.46,0.3,0.32),mat(0x37533b),0,0,0);
        const face=new THREE.Mesh(new THREE.PlaneGeometry(0.36,0.17),label('9mm','#29432e'));face.position.set(0,0.02,0.166);root.add(face);
        const lid=add(new THREE.BoxGeometry(0.48,0.055,0.34),mat(0x526d44),0,0.17,0);
      }else if(itemType==='shotgunAmmo'){
        add(new THREE.BoxGeometry(0.46,0.3,0.32),mat(0x294d79),0,0,0);
        const face=new THREE.Mesh(new THREE.PlaneGeometry(0.36,0.17),label('12 GA','#24446f'));face.position.set(0,0.02,0.166);root.add(face);
        for(let i=-1;i<=1;i++){const shell=add(new THREE.CylinderGeometry(0.055,0.055,0.22,8),mat(0x9c2920),i*0.13,0.25,0);const brass=add(new THREE.CylinderGeometry(0.056,0.056,0.04,8),mat(0xc39b42),i*0.13,0.13,0);}
      }else if(itemType==='shotgun'){
        const metal=mat(0x373d43),wood=mat(0x65472c);
        add(new THREE.BoxGeometry(0.15,0.15,0.42),metal,0,0,0);
        const barrel=add(new THREE.CylinderGeometry(0.045,0.045,0.78,8),metal,0,0.03,-0.48);barrel.rotation.x=Math.PI/2;
        const tube=add(new THREE.CylinderGeometry(0.027,0.027,0.63,7),metal,0,-0.085,-0.43);tube.rotation.x=Math.PI/2;
        add(new THREE.BoxGeometry(0.12,0.13,0.42),wood,0,-0.02,0.34);
        add(new THREE.BoxGeometry(0.14,0.1,0.22),wood,0,-0.06,-0.29);
      }else if(itemType==='knife'){
        const steel=mat(0xb9c0bd),handle=mat(0x403329);
        const blade=add(new THREE.BoxGeometry(0.075,0.055,0.46),steel,0,0,-0.23);blade.rotation.x=-0.04;
        const point=add(new THREE.ConeGeometry(0.055,0.18,4),steel,0,0,-0.53);point.rotation.x=-Math.PI/2;
        add(new THREE.BoxGeometry(0.27,0.09,0.075),handle,0,0,0.1);
        add(new THREE.BoxGeometry(0.23,0.025,0.025),mat(0x796044),0,0.05,0.1);
        add(new THREE.BoxGeometry(0.13,0.045,0.09),mat(0x65503b),0,0,0.025);
      }else if(itemType==='key'){
        const ring=new THREE.Mesh(new THREE.TorusGeometry(0.12,0.035,6,10),mat(0xb69448));ring.position.set(-0.1,0,0);root.add(ring);
        add(new THREE.BoxGeometry(0.34,0.06,0.06),mat(0xb69448),0.12,0,0);
        add(new THREE.BoxGeometry(0.06,0.13,0.06),mat(0xb69448),0.22,-0.05,0);
      }else if(itemType==='bandage'){
        add(new THREE.BoxGeometry(0.34,0.16,0.22),mat(0xc2b89e),0,0,0);add(new THREE.BoxGeometry(0.12,0.04,0.23),mat(0x85352b),0,0,0.01);
      }else if(itemType==='medkit'){
        add(new THREE.BoxGeometry(0.42,0.27,0.3),mat(0x9c2720),0,0,0);add(new THREE.BoxGeometry(0.28,0.08,0.04),mat(0xe0dac8),0,0,0.17);add(new THREE.BoxGeometry(0.08,0.22,0.04),mat(0xe0dac8),0,0,0.17);
      }else if(itemType==='armorPlate'){
        add(new THREE.BoxGeometry(0.35,0.42,0.1),mat(0x4d5555),0,0,0);add(new THREE.BoxGeometry(0.25,0.07,0.025),mat(0x9a894d),0,0.08,0.06);
      }else if(itemType==='energyDrink'){
        const can=add(new THREE.CylinderGeometry(0.11,0.11,0.34,8),mat(0x806b35),0,0,0);const tab=add(new THREE.CylinderGeometry(0.05,0.05,0.025,8),mat(0xb3a98d),0,0.18,0);
      }else if(itemType==='adrenaline'){
        const tube=add(new THREE.CylinderGeometry(0.055,0.055,0.36,6),mat(0x8d2822),0,0,0);tube.rotation.z=Math.PI/2;add(new THREE.BoxGeometry(0.12,0.1,0.1),mat(0xb7ad8b),0.22,0,0);
      }else if(itemType==='painkillers'){
        add(new THREE.CylinderGeometry(0.105,0.105,0.25,7),mat(0xb6a984),0,0,0);add(new THREE.CylinderGeometry(0.11,0.11,0.07,7),mat(0x455b66),0,0.16,0);
      }else if(itemType==='battery'){
        add(new THREE.BoxGeometry(0.38,0.22,0.2),mat(0x42563c),0,0,0);add(new THREE.BoxGeometry(0.1,0.07,0.04),mat(0xc0ae66),0,0.14,0);
      }else if(itemType==='toolkit'){
        add(new THREE.BoxGeometry(0.42,0.26,0.28),mat(0x43504e),0,0,0);add(new THREE.BoxGeometry(0.2,0.05,0.08),mat(0x786c4d),0,0.17,0);
      }else if(itemType==='flare'){
        const flare=add(new THREE.CylinderGeometry(0.06,0.08,0.38,6),mat(0x9b3020),0,0,0);flare.rotation.z=Math.PI/2;add(new THREE.SphereGeometry(0.07,6,5),mat(0xd4a653),0.2,0,0);
      }else if(itemType==='noisemaker'){
        add(new THREE.BoxGeometry(0.34,0.18,0.28),mat(0x454944),0,0,0);add(new THREE.CircleGeometry(0.07,8),mat(0x181a18),0,0,0.15);
      }else if(itemType==='water'){
        const bottle=add(new THREE.CylinderGeometry(0.105,0.12,0.38,7),mat(0x387c91),0,0,0);add(new THREE.CylinderGeometry(0.045,0.045,0.07,6),mat(0xb7ad8b),0,0.22,0);
      }else if(itemType==='cannedFood'){
        add(new THREE.CylinderGeometry(0.14,0.14,0.28,8),mat(0x77705b),0,0,0);const labelMesh=new THREE.Mesh(new THREE.PlaneGeometry(0.2,0.13),label('FOOD','#6b3b2d'));labelMesh.position.set(0,0,0.142);root.add(labelMesh);
      }else if(itemType==='apple'||itemType==='tomato'||itemType==='orange'||itemType==='pear'){
        const fruitColor=itemType==='apple'?0xb94332:itemType==='tomato'?0xb74735:itemType==='orange'?0xd7832f:0x84934b;
        const fruit=add(new THREE.SphereGeometry(itemType==='pear'?0.15:0.14,7,6),mat(fruitColor),0,0,0);
        fruit.scale.set(itemType==='pear'?0.82:1,itemType==='pear'?1.28:1.08,0.9);
        const stem=add(new THREE.CylinderGeometry(0.015,0.02,0.1,5),mat(0x56412b),0,0.15,0);
        const leaf=add(new THREE.BoxGeometry(0.11,0.025,0.055),mat(0x53643b),0.055,0.18,0);
        leaf.rotation.z=-0.3;
      }else if(itemType==='carrot'){
        const rootVeg=add(new THREE.ConeGeometry(0.12,0.4,7),mat(0xd27c32),0,-0.01,0);rootVeg.rotation.z=Math.PI;
        for(let i=-1;i<=1;i++){const leaf=add(new THREE.ConeGeometry(0.045,0.24,5),mat(0x53643b),i*0.055,0.25,0);leaf.rotation.z=i*0.42;}
      }else if(itemType==='cabbage'){
        const cabbage=add(new THREE.DodecahedronGeometry(0.19,1),mat(0x72834b),0,0,0);cabbage.scale.set(1,0.86,1);
        for(let i=0;i<4;i++){const vein=add(new THREE.BoxGeometry(0.018,0.22,0.02),mat(0xa2a36a),(i-1.5)*0.055,0.01,0.16);vein.rotation.z=(i-1.5)*0.2;}
      }else if(itemType==='bread'||itemType==='pie'||itemType==='cake'){
        const bakeColor=itemType==='bread'?0x9c7042:itemType==='pie'?0xb78348:0x8b6546;
        const loaf=add(itemType==='cake'?new THREE.CylinderGeometry(0.2,0.21,0.2,8):new THREE.SphereGeometry(0.19,8,6),mat(bakeColor),0,0,0);
        if(itemType==='bread')loaf.scale.set(1.35,0.72,0.82);
        if(itemType==='pie')loaf.scale.set(1.25,0.72,1.05);
        if(itemType==='cake'){
          add(new THREE.CylinderGeometry(0.205,0.205,0.045,8),mat(0xd8bfa0),0,0.115,0);
          add(new THREE.SphereGeometry(0.055,6,5),mat(0xb84235),0,0.18,0);
          const candle=add(new THREE.CylinderGeometry(0.018,0.018,0.13,5),mat(0xd5cba9),0,0.25,0);
          add(new THREE.ConeGeometry(0.026,0.07,5),new THREE.MeshBasicMaterial({color:0xffa53b}),0,0.35,0);
        }else if(itemType==='pie'){
          for(let i=-1;i<=1;i++){const crust=add(new THREE.BoxGeometry(0.32,0.025,0.035),mat(0xd4ae71),0,i*0.055,0.13);crust.rotation.z=0.2;}
        }
      }else if(itemType==='berries'){
        const berryMat=mat(0x65486c),leafMat=mat(0x53643b);
        [[-0.08,0,0],[0.04,0.03,0.03],[0,0.08,-0.04],[0.09,-0.02,-0.04]].forEach(function(p){add(new THREE.SphereGeometry(0.075,6,5),berryMat,p[0],p[1],p[2]);});
        add(new THREE.BoxGeometry(0.2,0.025,0.12),leafMat,0,0.12,0);
      }else if(itemType==='milk'){
        add(new THREE.BoxGeometry(0.25,0.34,0.2),mat(0xd8d3c1),0,0,0);
        add(new THREE.ConeGeometry(0.14,0.12,4),mat(0xc5c0ad),0,0.22,0);
        add(new THREE.CylinderGeometry(0.035,0.035,0.045,6),mat(0x8a4539),0,0.3,0);
        const milkLabel=new THREE.Mesh(new THREE.PlaneGeometry(0.17,0.12),label('MILK','#485c63'));milkLabel.position.set(0,0,0.103);root.add(milkLabel);
      }else if(itemType==='jerky'){
        add(new THREE.BoxGeometry(0.3,0.22,0.08),mat(0x754a34),0,0,0);
        add(new THREE.BoxGeometry(0.22,0.13,0.025),new THREE.MeshBasicMaterial({color:0xb69a6d}),0,0,0.052);
        const jerkyLabel=new THREE.Mesh(new THREE.PlaneGeometry(0.2,0.09),label('JERKY','#563829'));jerkyLabel.position.set(0,0,0.069);root.add(jerkyLabel);
      }else if(itemType==='antibiotics'){
        add(new THREE.BoxGeometry(0.32,0.24,0.2),mat(0x77765d),0,0,0);const labelMesh=new THREE.Mesh(new THREE.PlaneGeometry(0.25,0.13),label('MED','#465746'));labelMesh.position.set(0,0,0.105);root.add(labelMesh);
      }else{
        add(new THREE.BoxGeometry(0.2,0.12,0.18),mat(color||0x777777),0,0,0);
      }
      const foodNames={apple:'Apple',pear:'Pear',orange:'Orange',carrot:'Carrot',tomato:'Tomato',cabbage:'Cabbage',bread:'Bread',cake:'Cake',pie:'Pie',berries:'Berries',milk:'Milk',jerky:'Jerky'};
      const nutrition={apple:{hunger:18,water:6},pear:{hunger:16,water:12},orange:{hunger:12,water:24},carrot:{hunger:14,water:5},tomato:{hunger:10,water:18},cabbage:{hunger:22,water:7},bread:{hunger:24,water:0},cake:{hunger:28,water:0,stamina:10},pie:{hunger:27,water:0},berries:{hunger:10,water:14},milk:{hunger:16,water:20},jerky:{hunger:32,water:0}};
      root.userData={type:'item',itemType:itemType,amount:amount,interactive:true,itemId:itemType+'_'+x+'_'+z,displayName:foodNames[itemType]||(itemType==='shotgun'?'Shotgun':itemType==='shotgunAmmo'?'12 gauge shells':itemType==='knife'?'Survival knife':undefined),nutrition:nutrition[itemType]||null,baseY:y,animationPhase:(Math.abs(x*17.13+z*31.71)%628)/100};
      this.scene.add(root);this.sceneManager.interactiveObjects.push(root);this.items.push(root);
      const glow=new THREE.Mesh(new THREE.SphereGeometry(0.35,8,6),new THREE.MeshBasicMaterial({color:color|| (itemType==='shotgunAmmo'?0x4488ff:itemType==='health'?0xff3322:0x55bb55),transparent:true,opacity:0.12,depthWrite:false}));
      glow.position.copy(root.position);this.scene.add(glow);root.userData.glow=glow;
      return root;
    },

    /**
     * Recompute a door's collider box after it swings, so an open door stops
     * blocking the doorway. Called by PSXGame.openDoor() when the swing ends.
     */
    refreshDoorCollider: function(door) {
      if (!door) return;
      const colliders = this.sceneManager.colliders;
      for (let i = 0; i < colliders.length; i++) {
        if (colliders[i].door === door) {
          door.updateMatrixWorld(true);
          colliders[i].box.setFromObject(door);
          return;
        }
      }
    },

    /**
     * Setup doors
     *
     * Hinged doors are created by createBuilding() and registered there.
     * This hook only labels them and prepares their swing state — keeping
     * every door registration in ONE place avoids two systems fighting over
     * the same interactable.
     */
    setupDoors: function() {
      this.doors.forEach(function(door) {
        if (door.userData.closedRotY === undefined) {
          door.userData.closedRotY = door.rotation.y;
          // Front face normal points outward; a positive hinge swing moves the
          // leaf into the room. Keep the angle fixed, never accumulate turns.
          door.userData.openRotY = door.userData.closedRotY + Math.PI * 0.36 * 1.12;
        }
        door.userData.isOpen = false;
        door.rotation.y = door.userData.closedRotY;
        this.refreshDoorCollider(door);
      }.bind(this));
    },

    /**
     * Setup enemies
     *
     * Six zombies at boot: four shufflers spread down the street, one patrol,
     * and one RUNNER — the new fast archetype — so the player meets the new
     * enemy type in the first minute rather than waiting for wave 3.
     */
    setupEnemies: function() {
      // Zombie 1
      const zombie1 = PSXCharacter.createZombie({
        name: 'zombie1',
        position: new THREE.Vector3(-3, 0, -15),
      });
      zombie1.position.set(-3, 0, -15);
      this.scene.add(zombie1);
      this.sceneManager.enemies.push(zombie1);
      this.enemies.push(zombie1);

      // Zombie 2
      const zombie2 = PSXCharacter.createZombie({
        name: 'zombie2',
        position: new THREE.Vector3(5, 0, -25),
      });
      zombie2.position.set(5, 0, -25);
      this.scene.add(zombie2);
      this.sceneManager.enemies.push(zombie2);
      this.enemies.push(zombie2);

      // Zombie 3 (patrolling)
      const zombie3 = PSXCharacter.createZombie({
        name: 'zombie3',
        position: new THREE.Vector3(0, 0, 5),
      });
      zombie3.position.set(0, 0, 5);
      this.scene.add(zombie3);
      this.sceneManager.enemies.push(zombie3);
      this.enemies.push(zombie3);

      // Set patrol route
      PSXCharacter.setPatrolRoute(zombie3, [
        new THREE.Vector3(-5, 0, 5),
        new THREE.Vector3(5, 0, 5),
        new THREE.Vector3(5, 0, 15),
        new THREE.Vector3(-5, 0, 15),
      ]);

      // Zombie 4 — near the barricade, waiting in the dark
      const zombie4 = PSXCharacter.createZombie({
        name: 'zombie4',
        position: new THREE.Vector3(-2, 0, -7),
      });
      zombie4.position.set(-2, 0, -7);
      this.scene.add(zombie4);
      this.sceneManager.enemies.push(zombie4);
      this.enemies.push(zombie4);

      // Zombie 5 — heavy, guarding the far end of the street
      const zombie5 = PSXCharacter.createZombie({
        name: 'zombie5',
        position: new THREE.Vector3(2, 0, -32),
        variant: 2,
      });
      zombie5.position.set(2, 0, -32);
      this.scene.add(zombie5);
      this.sceneManager.enemies.push(zombie5);
      this.enemies.push(zombie5);

      // RUNNER — the new fast zombie. Introduced early on purpose.
      const runner = PSXCharacter.createZombie({
        name: 'runner_intro',
        position: new THREE.Vector3(0, 0, 28),
        variant: 4,
      });
      runner.position.set(0, 0, 28);
      this.scene.add(runner);
      this.sceneManager.enemies.push(runner);
      this.enemies.push(runner);
      const dog = this.createZombieDog(new THREE.Vector3(12, 0, 18));
      this.scene.add(dog); this.sceneManager.enemies.push(dog); this.enemies.push(dog);
      const dog2 = this.createZombieDog(new THREE.Vector3(-13, 0, 31));
      this.scene.add(dog2); this.sceneManager.enemies.push(dog2); this.enemies.push(dog2);
      if (this.game && this.game.showMessage) {
        this.game.showMessage('Something fast is out there...', 3500);
      }
    },

    /** Low profile infected dog using the same combat capsule and damage system as zombies. */
    createZombieDog: function(position) {
      const dog = PSXCharacter.createZombie({ name:'infected_dog_'+Math.floor(Math.random()*99999), variant:0 });
      dog.position.copy(position);
      dog.traverse(function(o) { if (o.isMesh) o.visible = false; });
      // Muted, solid PSX palette: noisy high contrast maps made the dog look
      // neon and mottled under the game's colored lights.
      const fur=new THREE.MeshLambertMaterial({color:0x51483a,flatShading:true});
      const coatLight=new THREE.MeshLambertMaterial({color:0x655844,flatShading:true});
      const skin=new THREE.MeshLambertMaterial({color:0x403b32,flatShading:true});
      const blood=new THREE.MeshLambertMaterial({color:0x481b19,flatShading:true});
      const dark=new THREE.MeshLambertMaterial({color:0x211e1a,flatShading:true});
      const shape=new THREE.Group();dog.add(shape);shape.position.y=0.2;
      const add=function(parent,geo,mat,x,y,z,sx,sy,sz){const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);m.scale.set(sx||1,sy||1,sz||1);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;};
      const torso=add(shape,new THREE.IcosahedronGeometry(0.34,1),fur,0,0.45,-0.04,0.92,0.82,1.72);
      const haunches=[add(shape,new THREE.IcosahedronGeometry(0.23,1),coatLight,0,0.4,-0.48,0.92,0.96,1.08)];
      add(shape,new THREE.IcosahedronGeometry(0.2,1),coatLight,0,0.47,0.35,0.9,0.9,1.18);
      const head=new THREE.Group();head.position.set(0,0.53,0.56);shape.add(head);
      add(head,new THREE.IcosahedronGeometry(0.19,1),coatLight,0,0,0.02,0.95,0.9,1.08);
      add(head,new THREE.ConeGeometry(0.105,0.34,6),skin,0,-0.06,0.25,1,0.72,1).rotation.x=Math.PI/2;
      add(head,new THREE.SphereGeometry(0.07,6,5),dark,0,-0.055,0.42,1,0.7,0.72);
      const jaw=new THREE.Group();jaw.position.set(0,-0.14,0.2);head.add(jaw);
      add(jaw,new THREE.BoxGeometry(0.18,0.045,0.24),blood,0,-0.025,0.09);
      add(jaw,new THREE.BoxGeometry(0.16,0.045,0.19),skin,0,-0.065,0.09);
      const eyeMat=new THREE.MeshBasicMaterial({color:0x7d3427});
      [-1,1].forEach(function(s){
        add(head,new THREE.SphereGeometry(0.03,6,5),dark,s*0.115,0.035,0.15);
        add(head,new THREE.SphereGeometry(0.015,5,4),eyeMat,s*0.115,0.035,0.17);
        const ear=add(head,new THREE.ConeGeometry(0.065,0.2,5),fur,s*0.14,0.18,-0.02,0.72,1,0.66);ear.rotation.z=s*0.24;
      });
      const collar=add(shape,new THREE.TorusGeometry(0.17,0.026,5,10),dark,0,0.52,0.39);collar.rotation.y=0.08;
      add(shape,new THREE.BoxGeometry(0.075,0.1,0.035),blood,0,0.36,0.56);
      // Torn flank and exposed rib marks add damage without changing the hit capsule.
      [-1,1].forEach(function(s){
        add(shape,new THREE.IcosahedronGeometry(0.075,0),blood,s*0.27,0.43,-0.02,0.55,1.15,1.4);
        for(let i=0;i<2;i++){const rib=add(shape,new THREE.CylinderGeometry(0.01,0.01,0.22,4),skin,s*0.29,0.38+i*0.07,0.04);rib.rotation.z=Math.PI/2;}
      });
      const legs=[];
      [-0.22,0.22].forEach(function(s){[-0.39,0.38].forEach(function(z){
        const hip=new THREE.Group();hip.position.set(s,0.31,z);shape.add(hip);
        add(hip,new THREE.CylinderGeometry(0.07,0.055,0.25,6),fur,0,-0.12,0,1,1,1);
        const knee=new THREE.Group();knee.position.set(0,-0.23,0.025);hip.add(knee);
        add(knee,new THREE.CylinderGeometry(0.05,0.038,0.2,5),coatLight,0,-0.095,0,1,1,1);
        add(knee,new THREE.BoxGeometry(0.15,0.075,0.19),dark,0,-0.23,0.045);
        for(let toe=-1;toe<=1;toe++)add(knee,new THREE.ConeGeometry(0.018,0.08,4),skin,toe*0.045,-0.23,0.13,0.7,1,0.7).rotation.x=Math.PI/2;
        legs.push({hip:hip,knee:knee,phase:(z<0?0:Math.PI)+(s<0?Math.PI:0)});
      });});
      const tailBase=new THREE.Group();tailBase.position.set(0,0.42,-0.48);shape.add(tailBase);
      const tail=add(tailBase,new THREE.CylinderGeometry(0.035,0.07,0.4,5),fur,0,0,-0.18);tail.rotation.x=-0.5;
      dog.userData.isZombieDog=true;
      const ai=dog.userData.ai;ai.health=125;ai.maxHealth=125;ai.speed=2.35;ai.attackDamage=14;ai.detectionRange=22;ai.attackRange=1.25;
      let t=0,deathT=0;ai.update=function(dt){
        if(ai.state==='dead'){
          deathT=Math.min(1,deathT+dt*1.65);const fall=deathT*deathT*(3-2*deathT);
          shape.rotation.z=fall*1.25;shape.position.y=0.2-fall*0.13;head.rotation.x=fall*0.8;jaw.rotation.x=-0.34*fall;
          legs.forEach(function(l){l.hip.rotation.x=fall*0.9;l.knee.rotation.x=-fall*1.0;});tailBase.rotation.x=fall*0.8;return;
        }
        t+=dt;const attacking=ai.state==='attack';shape.position.y=0.2+Math.abs(Math.sin(t*10))*0.035;
        shape.rotation.z=Math.sin(t*5)*0.045;head.rotation.x=attacking?-0.18+Math.sin(t*13)*0.08:Math.sin(t*3)*0.045;
        jaw.rotation.x=attacking?-0.18-Math.abs(Math.sin(t*9))*0.28:-0.035;
        legs.forEach(function(l){const stride=Math.sin(t*(ai.state==='chase'?13:7)+l.phase);l.hip.rotation.x=stride*(ai.state==='chase'?0.62:0.22);l.knee.rotation.x=Math.max(0,-stride)*0.65;});
        tailBase.rotation.x=-0.35+Math.sin(t*5)*0.2;tailBase.rotation.z=Math.sin(t*4)*0.22;
      };
      dog.userData.dogRig={shape:shape,head:head,jaw:jaw,legs:legs,tail:tailBase,torso:torso,haunches:haunches};
      return dog;
    },

    /**
     * Setup cameras
     */
    setupCameras: function() {
      // Fixed camera zones for RE-style sections
      const cam1 = PSXSceneManager.createFixedCamera(
        new THREE.Vector3(-5, 3, 5),
        new THREE.Vector3(0, 1, 0),
        { minX: -10, maxX: 10, minZ: 0, maxZ: 15 }
      );
      cam1.priority = 1;
      this.sceneManager.fixedCameras.push(cam1);

      const cam2 = PSXSceneManager.createFixedCamera(
        new THREE.Vector3(8, 4, -15),
        new THREE.Vector3(0, 1, -10),
        { minX: -10, maxX: 10, minZ: -25, maxZ: -5 }
      );
      cam2.priority = 1;
      this.sceneManager.fixedCameras.push(cam2);

      this.sceneManager.setupCameras(this.sceneManager.fixedCameras);
    },

    /**
     * Setup triggers
     */
    setupTriggers: function() {
      // Trigger for zombie ambush
      const ambushTrigger = PSXSceneManager.createTrigger(
        { minX: -5, maxX: 5, minZ: -18, maxZ: -12 },
        function() {
          console.log('[PSX] Ambush triggered!');
          // Spawn extra zombie
          const zombie = PSXCharacter.createZombie({ name: 'ambush_zombie' });
          zombie.position.set(0, 0, -20);
          this.scene.add(zombie);
          this.sceneManager.enemies.push(zombie);
          this.game.showMessage('Ambush!');
        }.bind(this),
        function() {
          console.log('[PSX] Ambush area exited');
        }
      );
      this.sceneManager.triggerVolumes.push(ambushTrigger);

      // Trigger for ending
      const endTrigger = PSXSceneManager.createTrigger(
        { minX: -5, maxX: 5, minZ: 35, maxZ: 45 },
        function() {
          console.log('[PSX] Level complete!');
          this.game.showMessage('LEVEL COMPLETE!');
          this.game.addScore(1000);
          if (this.game.onLevelComplete) this.game.onLevelComplete();
        }.bind(this),
        function() {}
      );
      this.sceneManager.triggerVolumes.push(endTrigger);
    },

    /**
     * Setup rain
     */
    setupRain: function() {
      const rainCount = 500;
      const rainGeo = new THREE.BufferGeometry();
      const positions = new Float32Array(rainCount * 3);

      for (let i = 0; i < rainCount; i++) {
        positions[i * 3] = (Math.random() - 0.5) * 40;
        positions[i * 3 + 1] = Math.random() * 20;
        positions[i * 3 + 2] = (Math.random() - 0.5) * 40;
      }

      rainGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

      // GPU-based rain shader - no CPU per-frame updates needed
      const rainMat = new THREE.ShaderMaterial({
        uniforms: {
          time: { value: 0 },
          color: { value: new THREE.Color(0x8888aa) },
          opacity: { value: 0.6 },
          speed: { value: 15.0 },
        },
        vertexShader: `
          uniform float time;
          uniform float speed;
          varying float vAlpha;
          void main() {
            vec3 pos = position;
            // Animate Y position in shader (wraps around)
            pos.y = mod(pos.y - time * speed, 20.0);
            // Fade near ground
            vAlpha = smoothstep(0.0, 2.0, pos.y);
            vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
            gl_PointSize = 2.0 * (10.0 / -mvPosition.z);
            gl_Position = projectionMatrix * mvPosition;
          }
        `,
        fragmentShader: `
          uniform vec3 color;
          uniform float opacity;
          varying float vAlpha;
          void main() {
            // Soft circle for raindrop
            vec2 center = gl_PointCoord - 0.5;
            float dist = length(center);
            if (dist > 0.5) discard;
            float alpha = smoothstep(0.5, 0.2, dist) * opacity * vAlpha;
            gl_FragColor = vec4(color, alpha);
          }
        `,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });

      this.rainParticles = new THREE.Points(rainGeo, rainMat);
      this.rainParticles.visible = false; // hidden until rain starts
      this.scene.add(this.rainParticles);
    },

    /**
     * Setup audio
     */
    setupAudio: function() {
      // Ambient wind
      PSXAudio.playAmbient('ambient_wind', { volume: 0.15 });

      // Background music — the main theme song (falls back to procedural
      // ambient music if the file can't be loaded).
      PSXAudio.playMusicFile('assets/audio/main_theme.mp3', {
        volume: 0.45,
        loop: true,
      });

      // Zombie sound effects — load the real recordings so the AI can use
      // them. If a file fails to load the engine falls back to procedural
      // sounds, so a missing file never breaks the game.
      PSXAudio.loadSoundFile('zombie_groan_file', 'assets/audio/Zombie Sound.mp3');
      PSXAudio.loadSoundFile('zombie_bite_file', 'assets/audio/Zombie Bite Sound.mp3');
    },

    /**
     * Update demo level
     */
    update: function(deltaTime) {
      if (!this.isLoaded) return;

      // Treat update() as an external engine boundary: reject invalid deltas and
      // clamp long tab-suspension frames to avoid teleporting AI/physics timers.
      deltaTime = Number(deltaTime);
      if (!Number.isFinite(deltaTime) || deltaTime <= 0) return;
      deltaTime = Math.min(deltaTime, 0.1);
      this.simulationTime += deltaTime;

      // Wave system
      this.updateWaves(deltaTime);
      this.updateAcidProjectiles(deltaTime);

      // Continuous zombie respawn — the street never empties out.
      this.updateRespawns(deltaTime);

      // Dynamic weather — randomly toggle rain on/off
      this.weatherTimer += deltaTime;
      if (this.weatherTimer > (this._nextWeatherChange || 45)) {
        this.weatherTimer = 0;
        this._nextWeatherChange = 30 + Math.random() * 30;
        var raining = !(this.game && this.game.isRaining);
        this.setRaining(raining);
        if (this.game && this.game.showMessage) {
          this.game.showMessage(raining ? 'STORM INCOMING' : 'SKIES CLEARING', 2500);
        }
      }

      // Update rain (GPU shader - just update time uniform)
      if (this.rainParticles && this.rainParticles.material.uniforms) {
        this.rainParticles.material.uniforms.time.value += deltaTime;
      }

      this.playgroundSwings.forEach(function(swing){
        const ud=swing.userData;ud.velocity+=(-Math.sin(ud.angle)*5.2-ud.velocity*1.1)*deltaTime;
        ud.angle=Math.max(-0.72,Math.min(0.72,ud.angle+ud.velocity*deltaTime));ud.pivot.rotation.x=ud.angle;
        ud.colliderEntry.box.setFromObject(ud.seat);
        ud.pushCooldown=Math.max(0,(ud.pushCooldown||0)-deltaTime);
        const player=this.game&&this.game.player,seatPos=ud.seat.getWorldPosition(new THREE.Vector3());
        if(player&&this.game.isMoving&&ud.pushCooldown===0&&Math.hypot(player.position.x-seatPos.x,player.position.z-seatPos.z)<1.4){
          ud.velocity+=(player.position.z-seatPos.z>=0?-1:1)*0.72;ud.pushCooldown=0.24;
        }
      }.bind(this));
      if(this.playgroundSeesaw){this.playgroundSeesaw.time+=deltaTime;this.playgroundSeesaw.pivot.rotation.z=Math.sin(this.playgroundSeesaw.time*1.15)*0.17;this.playgroundSeesaw.collider.box.setFromObject(this.playgroundSeesaw.board);}

      // Firelight, dancing flames and embers keep the wreck alive without
      // creating a separate particle-system dependency.
      this.fireFx.forEach(function(fire) {
        fire.time += deltaTime;
        fire.flames.forEach(function(entry) {
          const pulse = 0.78 + 0.22 * Math.sin(fire.time * 11 + entry.phase);
          entry.mesh.scale.set(0.8 + pulse * 0.25,pulse,0.8 + pulse * 0.25);
          entry.mesh.position.y = entry.baseY + Math.sin(fire.time * 8 + entry.phase) * 0.11;
          entry.mesh.rotation.y += deltaTime * (entry.phase % 2 ? 0.7 : -0.6);
        });
        fire.light.intensity = 1.7 + Math.sin(fire.time * 17) * 0.45 + Math.sin(fire.time * 8.3) * 0.3;
        fire.embers.forEach(function(ember) {
          ember.position.y += deltaTime * ember.userData.speed;
          ember.position.x += Math.sin(fire.time * 3 + ember.userData.phase) * deltaTime * 0.22;
          if (ember.position.y > 4.4) {
            ember.position.set(fire.baseX+(Math.random()-0.5)*1.6,0.9,fire.baseZ+(Math.random()-0.5));
          }
        });
        fire.smoke.forEach(function(puff){
          puff.mesh.position.y+=deltaTime*(0.35+0.1*Math.sin(fire.time+puff.phase));
          puff.mesh.position.x=puff.baseX+Math.sin(fire.time*0.7+puff.phase)*0.18;
          const fade=(puff.mesh.position.y-1.4)/3.2;puff.mesh.material.opacity=Math.max(0,0.31-fade*0.28);
          if(puff.mesh.position.y>4.6){puff.mesh.position.set(fire.baseX+(Math.random()-0.5)*0.8,1.5,fire.baseZ+(Math.random()-0.5)*0.5);puff.baseX=puff.mesh.position.x;}
        });
        const player=this.game&&this.game.player;
        if(player&&this.game.isPlaying&&!this.game.isPaused&&Math.hypot(player.position.x-fire.baseX,player.position.z-fire.baseZ)<1.85){
          fire.damageTimer-=deltaTime;
          if(fire.damageTimer<=0){fire.damageTimer=0.9;this.game.takeDamage(9);this.game.showMessage('The burning wreck hurt you',900);}
        }else fire.damageTimer=0;
      }.bind(this));

      // Update items (floating animation)
      const time = this.simulationTime;
      this.items.forEach(function(item) {
        if (!item || !item.userData) return;
        const baseY = Number.isFinite(item.userData.baseY) ? item.userData.baseY : 0.5;
        item.position.y = baseY + Math.sin(time * 2 + (item.userData.animationPhase || 0)) * 0.075;
        item.rotation.y += deltaTime * 0.65;

        if (item.userData.glow) {
          item.userData.glow.position.y = item.position.y;
          item.userData.glow.rotation.y = item.rotation.y;
        }
      });

      // Lightning - flashes the whole scene, not just the background
      this.lightningTimer += deltaTime;
      if (this.lightningTimer > 8 + Math.random() * 10) {
        this.lightningTimer = 0;
        this.lightningFlash = 0.3;
      }

      if (this.lightningFlash > 0) {
        this.lightningFlash -= deltaTime;
        const flashIntensity = Math.max(0, this.lightningFlash / 0.3);
        // Brighten ambient and hemisphere lights during flash
        if (this.lights.length >= 2) {
          this.lights[0].intensity = 0.35 + flashIntensity * 1.5; // ambient
          this.lights[1].intensity = 0.4 + flashIntensity * 1.0;  // hemisphere
        }
        // Reuse cached colours — allocating two new Color objects per frame
        // during a flash churned the GC for no visual gain.
        if (!this._flashColorDark) {
          this._flashColorDark = new THREE.Color(0x08080f);
          this._flashColorBright = new THREE.Color(0x3a3a5a);
        }
        if (!this._flashColor) this._flashColor = new THREE.Color();
        this._flashColor.copy(this._flashColorDark).lerp(this._flashColorBright, flashIntensity);
        this.scene.background = this._flashColor;
      } else {
        // Shared eight-minute day/night sky, dusk colors and street lamps.
        const tod=this.game&&this.game.timeOfDay!==undefined?this.game.timeOfDay:0.8;
        const sun=Math.max(0,Math.sin(tod*Math.PI*2-Math.PI/2));
        const night=1-sun;
        if(this.lights.length>=3){
          this.lights[0].intensity=0.1+sun*0.42;
          this.lights[1].intensity=0.22+sun*0.42;
          this.lights[2].intensity=0.12+night*0.5;
          for(let i=3;i<this.lights.length;i++)if(this.lights[i].isPointLight&&this.lights[i].distance===18)this.lights[i].intensity=0.12+night*1.08;
        }
        if (this.lights.length >= 2) {
          this.lights[0].intensity = 0.1+sun*0.42;
          this.lights[1].intensity = 0.22+sun*0.42;
        }
        if (!this._nightColor) this._nightColor = new THREE.Color(0x08080f);
        if (!this._dayColor) this._dayColor = new THREE.Color(0x8094a0);
        if (!this._cycleSky) this._cycleSky = new THREE.Color();
        this._cycleSky.copy(this._nightColor).lerp(this._dayColor,sun);
        if(this.scene.background&&this.scene.background.isColor)this.scene.background.copy(this._cycleSky);else this.scene.background=this._cycleSky;
        if(this.scene.fog)this.scene.fog.color.copy(this._cycleSky);
      }

      // Enemy AI + animation is driven by PSXSceneManager.updateEnemies()
      // (called from PSXGame.update) - do not animate them here as well.
    },

    /**
     * Start the wave system
     */
    startWaves: function() {
      this.wave = 0;
      this.waveTimer = 5;          // seconds until the next wave
      this.waveActive = false;
      this.waveEnemiesRemaining = 0;
      this.maxWaves = 8;           // more waves than before (was 5)
      this.totalKills = 0;

      // --- Continuous respawn -------------------------------------------
      // Zombies never stop coming: a background timer keeps topping the street
      // up to `respawnCap` bodies, and every corpse is replaced after
      // `respawnDelay` seconds. This is what makes the level feel endless
      // instead of "clear 5 waves and it's over".
      this.respawnCap = 10;
      this.respawnDelay = 9;
      this.respawnTimer = 6;
    },

    /**
     * Spawn a wave of zombies around the player
     */
    spawnWave: function() {
      this.wave++;
      const count = 2 + this.wave;   // wave 1 -> 3 zombies, wave 5 -> 7

      const spawnPoints = [
        new THREE.Vector3(-3, 0, -25),
        new THREE.Vector3(5, 0, -28),
        new THREE.Vector3(-6, 0, 20),
        new THREE.Vector3(6, 0, 25),
        new THREE.Vector3(0, 0, -32),
        new THREE.Vector3(-8, 0, 5),
        new THREE.Vector3(8, 0, -5),
        new THREE.Vector3(-9, 0, -30),
        new THREE.Vector3(9, 0, 30),
        new THREE.Vector3(0, 0, -38),
      ];

      for (let i = 0; i < count; i++) {
        const sp = spawnPoints[i % spawnPoints.length];
        // From wave 3 on, some spawns are the new 'runner' archetype.
        const isRunner = this.wave >= 2 && (i % 3 === 2);
        const spawnDog = this.wave >= 2 && Math.random() < 0.2;
        const specialPool = this.wave < 3 ? ['brute','spitter','stalker'] : this.wave < 5 ? ['howler','crawler','leaper','toxic','brute','stalker'] : ['howler','crawler','leaper','toxic','armored','volatile','spitter','stalker'];
        const special = this.wave >= 2 && !spawnDog && i%3!==2 ? specialPool[(this.wave*3+i*5)%specialPool.length] : null;
        const zombie = spawnDog ? this.createZombieDog(sp.clone()) : special ? this.createSpecialZombie(sp.clone(),special) : PSXCharacter.createZombie({
          name: 'wave_kombiné_' + this.wave + '_' + i,
          variant: isRunner ? 4 : undefined,
        });
        zombie.position.copy(sp);
        zombie.position.x += (Math.random() - 0.5) * 3;
        zombie.position.z += (Math.random() - 0.5) * 3;

        // Preserve specialist/dog stats while scaling their threat with waves.
        const ai=zombie.userData.ai;
        if(special){ai.health+=Math.max(0,this.wave-2)*12;ai.maxHealth=ai.health;ai.speed+=Math.max(0,this.wave-2)*0.1;ai.attackDamage+=Math.max(0,this.wave-2)*2;}
        else if(!spawnDog){ai.health=50+(this.wave-1)*15;ai.maxHealth=ai.health;ai.speed=(isRunner?2.6:1.5)+(this.wave-1)*0.15;ai.attackDamage=8+(this.wave-1)*2;}
        if (isRunner) {
          ai.detectionRange = 20;
          ai.attackRange = 1.5;
        }

        this.scene.add(zombie);
        this.sceneManager.enemies.push(zombie);
        this.enemies.push(zombie);
      }

      this.waveActive = true;
      this.waveEnemiesRemaining = count;

      if (this.game && this.game.showMessage) {
        this.game.showMessage('WAVE ' + this.wave + ' - ' + count + ' ZOMBIES', 2500);
      }
    },

    /**
     * Keep the street populated: replace dead zombies on a timer.
     * Runs independently of the wave system so bodies never run out.
     */
    updateRespawns: function(deltaTime) {
      if (!this.isLoaded) return;

      // Drop corpses that have been dead a while (keeps the array and the
      // scene from growing without bound across a long session).
      const now = Date.now();
      for (let i = this.enemies.length - 1; i >= 0; i--) {
        const e = this.enemies[i];
        const ai = e && e.userData && e.userData.ai;
        if (!ai) {
          this.removeEnemy(e);
          continue;
        }
        if (ai.state === 'dead') {
          if (!ai.deadSince) ai.deadSince = now;
          else if (now - ai.deadSince > 25000) {
            this.removeEnemy(e);
          }
        }
      }

      this.respawnTimer -= deltaTime;
      if (this.respawnTimer > 0) return;
      this.respawnTimer = this.respawnDelay;

      const alive = this.enemies.filter(function(e) {
        return PSXCharacter.isAlive(e);
      }).length;

      if (alive >= this.respawnCap) return;

      // Spawn one replacement far from the player so it never pops into view.
      const howMany = Math.min(2, this.respawnCap - alive);
      for (let n = 0; n < howMany; n++) {
        this.spawnRespawnZombie();
      }
    },

    /**
     * Spawn a single zombie at a spawn point that is far from the player.
     *
     * The pool combines the demo level's own points with the town's, so
     * zombies come out of the park treeline, the school yard and the civic
     * blocks as well as the ends of the main street.
     */
    spawnRespawnZombie: function() {
      const spawnPoints = [
        new THREE.Vector3(-3, 0, -25),
        new THREE.Vector3(5, 0, -28),
        new THREE.Vector3(-6, 0, 20),
        new THREE.Vector3(6, 0, 25),
        new THREE.Vector3(0, 0, -32),
        new THREE.Vector3(-8, 0, 5),
        new THREE.Vector3(8, 0, -5),
        new THREE.Vector3(-9, 0, -30),
        new THREE.Vector3(9, 0, 30),
        new THREE.Vector3(0, 0, -38),
        new THREE.Vector3(-10, 0, 12),
        new THREE.Vector3(10, 0, -12),
      ];
      // Town spawn points (park, playground, school yard, civic blocks).
      if (this.town && this.town.spawnPoints) {
        for (let i = 0; i < this.town.spawnPoints.length; i++) {
          spawnPoints.push(this.town.spawnPoints[i]);
        }
      }

      // Pick the spawn point furthest from the player (with a little random
      // jitter so it is not always the same corner).
      const pp = this.player ? this.player.position : new THREE.Vector3();
      let best = null;
      let bestDist = -1;
      for (let i = 0; i < spawnPoints.length; i++) {
        const d = spawnPoints[i].distanceTo(pp) * (0.7 + Math.random() * 0.6);
        if (d > bestDist) { bestDist = d; best = spawnPoints[i]; }
      }
      if (!best) return;

      const isRunner = Math.random() < 0.25;
      const spawnDog = Math.random() < 0.24;
      const specialKinds = ['crawler','leaper','toxic','armored','volatile','howler','spitter'];
      const makeSpecial = w >= 2 && !spawnDog && Math.random() < Math.min(0.58, 0.12 + w * 0.045);
      const zombie = spawnDog ? this.createZombieDog(best.clone()) : makeSpecial ? this.createSpecialZombie(best.clone(), specialKinds[Math.floor(Math.random()*specialKinds.length)]) : PSXCharacter.createZombie({
        name: 'respawn_' + Math.floor(Math.random() * 100000),
        variant: isRunner ? 4 : undefined,
      });
      zombie.position.copy(best);
      zombie.position.x += (Math.random() - 0.5) * 3;
      zombie.position.z += (Math.random() - 0.5) * 3;

      // Scale difficulty with how many waves have already been cleared.
      const w = this.wave || 1;
      if (!zombie.userData.ai.specialKind) {
        zombie.userData.ai.health = 50 + w * 10;
        zombie.userData.ai.maxHealth = zombie.userData.ai.health;
        zombie.userData.ai.speed = (isRunner ? 2.6 : 1.5) + w * 0.08;
        zombie.userData.ai.attackDamage = 8 + w;
      }
      if (isRunner && !zombie.userData.ai.specialKind) {
        zombie.userData.ai.detectionRange = 20;
        zombie.userData.ai.attackRange = 1.5;
      }

      this.scene.add(zombie);
      this.sceneManager.enemies.push(zombie);
      this.enemies.push(zombie);
    },

    /**
     * Remove one enemy from the scene and every registry that tracks it.
     */
    removeEnemy: function(enemy) {
      if (!enemy) return;
      if (enemy.parent) enemy.parent.remove(enemy);
      const i1 = this.enemies.indexOf(enemy);
      if (i1 >= 0) this.enemies.splice(i1, 1);
      const managerEnemies = this.sceneManager && this.sceneManager.enemies;
      if (Array.isArray(managerEnemies)) {
        const i2 = managerEnemies.indexOf(enemy);
        if (i2 >= 0) managerEnemies.splice(i2, 1);
      }
    },

    /**
     * Drive the wave system: wait, spawn, count kills, finish
     */
    updateWaves: function(deltaTime) {
      if (this.wave === undefined) this.startWaves();

      const alive = this.enemies.filter(function(e) {
        return PSXCharacter.isAlive(e);
      }).length;

      if (!this.waveActive) {
        this.waveTimer -= deltaTime;
        if (this.waveTimer <= 0 && this.wave < this.maxWaves) {
          this.spawnWave();
        }
        return;
      }

      // Wave in progress - check if it is cleared
      if (alive === 0) {
        this.waveActive = false;
        this.totalKills += this.waveEnemiesRemaining;

        if (this.game && this.game.addScore) {
          this.game.addScore(this.wave * 100);
        }

        if (this.wave >= this.maxWaves) {
          // Endless mode: after the last scripted wave the respawn system
          // takes over completely, so the street never goes quiet.
          this.wave = this.maxWaves;
          this.respawnCap = 12;
          this.respawnDelay = 7;
          if (this.game && this.game.showMessage) {
            this.game.showMessage('ALL WAVES CLEARED - THEY KEEP COMING!', 5000);
          }
          if (this.game.onLevelComplete) this.game.onLevelComplete();
        } else {
          this.waveTimer = 6;
          if (this.game && this.game.showMessage) {
            this.game.showMessage('WAVE CLEARED - next in 6s', 2500);
          }
        }
      }
    },

    /**
     * Toggle rain on/off — also starts/stops storm audio
     */
    setRaining: function(raining) {
      raining = !!raining;
      if (this.game) this.game.isRaining = raining;
      this._lastKnownRaining = raining;

      // Show/hide rain particles
      if (this.rainParticles) {
        this.rainParticles.visible = raining;
      }

      // Start/stop storm audio (rain + thunder)
      if (typeof PSXAudio !== 'undefined') {
        if (raining && typeof PSXAudio.startStorm === 'function') {
          PSXAudio.startStorm({ rainVolume: 0.25, thunderVolume: 0.5 });
        } else if (!raining && typeof PSXAudio.stopStorm === 'function') {
          PSXAudio.stopStorm();
        }
      }
    },

    /**
     * Lightweight runtime diagnostics for integration and bug reports.
     */
    getDiagnostics: function() {
      const alive = this.enemies.filter(function(e) {
        return e && e.userData && e.userData.ai && e.userData.ai.state !== 'dead';
      }).length;
      const manager = this.sceneManager || {};
      return {
        loaded: !!this.isLoaded,
        objects: this.scene && Array.isArray(this.scene.children) ? this.scene.children.length : 0,
        enemies: this.enemies.length,
        aliveEnemies: alive,
        items: this.items.length,
        doors: this.doors.length,
        colliders: Array.isArray(manager.colliders) ? manager.colliders.length : 0,
        interactables: Array.isArray(manager.interactiveObjects) ? manager.interactiveObjects.length : 0,
        wave: this.wave || 0,
        rain: !!(this.game && this.game.isRaining),
        simulationTime: Math.round(this.simulationTime * 10) / 10
      };
    },

    /**
     * Unload the level without leaving stale gameplay registrations behind.
     */
    unload: function() {
      this.isLoaded = false;

      if (this.sceneManager) {
        ['colliders', 'interactiveObjects', 'enemies', 'platforms', 'slopePlatforms'].forEach(function(key) {
          const list = this.sceneManager[key];
          if (Array.isArray(list)) list.length = 0;
        }.bind(this));
        if (typeof this.sceneManager.clearScene === 'function') this.sceneManager.clearScene();
      }

      if (this.rainParticles) {
        if (this.rainParticles.geometry && this.rainParticles.geometry.dispose) this.rainParticles.geometry.dispose();
        if (this.rainParticles.material && this.rainParticles.material.dispose) this.rainParticles.material.dispose();
      }
      this.enemies = [];
      this.items = [];
      this.doors = [];
      this.windows = [];
      this.lights = [];
      this.ambientSounds = [];
      this.fireFx = [];
      this.acidProjectiles = [];
      this.playgroundSwings = [];
      this.cars = [];
      this.rainParticles = null;
      this.playgroundSeesaw = null;
      this.town = null;

      if (global.PSXTown && typeof global.PSXTown.reset === 'function') global.PSXTown.reset();
      if (typeof PSXAudio !== 'undefined') {
        if (typeof PSXAudio.stopStorm === 'function') PSXAudio.stopStorm();
        if (typeof PSXAudio.stopMusic === 'function') PSXAudio.stopMusic();
        if (typeof PSXAudio.stopAllAmbient === 'function') PSXAudio.stopAllAmbient();
      }
      this.game = null;
      this.scene = null;
      this.camera = null;
      this.player = null;
      this.sceneManager = null;
    },
  };

  global.PSXDemoLevel = PSXDemoLevel;

})(typeof window !== 'undefined' ? window : this);
