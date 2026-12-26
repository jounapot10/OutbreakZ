# PSX RETRO 3D ENGINE

A complete, functional retro 3D game engine that authentically recreates the visual style, rendering limitations, atmosphere, and technical behavior of the original Sony PlayStation 1 (PSX), released in 1994.

## Features

### Core Engine
- Low-polygon 3D mesh rendering
- Affine texture mapping without perspective correction
- Visible texture warping and distortion
- Vertex snapping and polygon jitter
- Low-resolution texture support (32×32 to 256×256)
- 4-bit and 8-bit indexed texture simulation
- 15-bit color appearance with optional dithering
- Simulated PS1-style VRAM and texture atlas workflow
- Low-resolution framebuffer rendering (320×240, 256×224, 640×480)
- Nearest-neighbor texture filtering
- Limited dynamic lighting
- Basic fog and distance-based color blending
- Simple collision detection and 3D movement
- Retro-compatible animation and skeletal or vertex-based character animation

### Authentic PS1 Graphics
- Internal resolution: 320×240, 256×224, or 640×480
- Low-poly geometry with visible angular silhouettes
- Texture resolutions typically between 32×32 and 256×256
- 4-bit and 8-bit indexed texture simulation
- 15-bit color appearance with optional dithering
- Affine texture warping
- Polygon wobble and vertex jitter
- Limited texture memory simulation
- Low-precision lighting and vertex colors
- Optional interlaced display simulation
- CRT scanlines, slight chromatic imperfections, and analog video noise as optional effects

### Multiple Rendering Modes
- **Mode A: Resident Evil style** - Fixed camera angles, pre-rendered background plates, real-time low-poly 3D characters
- **Mode B: Silent Hill style** - Fully navigable 3D environments, heavy distance fog, low-resolution textures
- **Mode C: Metal Gear Solid style** - Real-time 3D environments, third-person and top-down camera options
- **Mode D: Classic 3D exploration** - Fully explorable 3D levels, third-person or first-person cameras

### World and Level System
- 3D terrain, rooms, corridors, streets, and buildings
- Static and animated objects
- Level loading and unloading
- Scene transitions
- Doors, switches, elevators, and interactive objects
- Collision meshes and navigation boundaries
- Fixed-camera zones
- Trigger volumes and scripted events
- Fog zones and ambient sound zones
- Optional pre-rendered background planes
- Basic enemy placement and simple AI navigation

### Character System
- Low-poly humanoid models
- Vertex-based or skeletal animations
- Idle, walking, running, turning, and interaction animations
- Animation blending where appropriate
- Basic enemy AI
- Character collision and movement
- Configurable third-person movement
- Optional tank controls for classic survival horror
- Animation speed and frame-rate limitations inspired by PS1 games

### Retro Audio
- Looping background music
- Positional sound effects
- Footsteps and environmental audio
- Reverb presets
- Compressed or low-bandwidth audio simulation
- Sound triggers and ambient audio zones

### Editor and User Interface
- 3D viewport
- Scene hierarchy
- Object inspector
- Asset browser
- Material and texture editor
- Polygon and texture statistics
- Camera placement and preview
- Fog and lighting controls
- PS1 graphics settings panel
- Real-time preview of the final rendered output

### Performance and Authenticity
- Simulates PS1 visual limitations independently of the computer running it
- Does not rely on actual 1990s hardware
- Efficient on modern computers while reproducing the distinctive visual appearance
- Avoids modern physically based rendering, photorealistic materials, ray tracing

## Demo Project

A playable demonstration level inspired by late-1990s survival horror:
- A deserted city street at night
- Low-poly buildings and abandoned vehicles
- A fixed-camera gameplay section
- An optional freely navigable 3D section
- Heavy fog, dark lighting, and low-resolution textures
- A controllable character
- Collision detection and interactive doors
- Authentic PS1-style rendering enabled by default

## How to Run

1. Make sure you have Python installed
2. Double-click `SPUSTIT.bat` or run:
   ```
   python -m http.server 8000
   ```
3. Open your browser and navigate to:
   ```
   http://localhost:8000
   ```

## Patch notes (October 2026)

### Buildings, doors and windows
- Buildings are now built from four separate **facades** instead of one box, so
  windows, doors and trim sit on real walls.
- The street-facing wall is derived from the building's side of the road
  (left-hand buildings show their east wall, right-hand ones their west wall).
  Previously every building put its windows on the north/south walls and the
  player walked past bare brick.
- Windows got frames, mullions, sills, lintels and a dark interior backing, so
  they read as recesses into a room instead of see-through holes. Some panes
  are broken, some have a lit interior behind them.
- Four buildings are **enterable**: the solid box is replaced by a shell of
  four walls with a real doorway gap, furnished with a table, chairs, a shelf
  with books, crates and a warm hanging lamp.
- Doors are now **hinged**: a pivot group on the jamb with the leaf hanging off
  it, so pressing E swings the door like a real door instead of spinning a
  flat plane. Doors can be opened and closed again.
- A closed door blocks the player; an open door stops blocking, and its
  collision box is recomputed when the swing ends.
- The corner shop is **locked**. The key item in the level unlocks it, and the
  HUD prompt shows `[E] LOCKED` until you have the key. New `locked` and
  `unlock` sounds play on refusal and on unlocking.
- Items are placed inside the buildings too, so opening a door is rewarded.

### Physics/graphics groundwork
- Real shadow maps (PCFSoft) with a tight orthographic frustum on the moon
  light, new colour grading / film grain / bloom glow in the post shader, and
  new procedural brick / woodPlank / metalPanel / glassBroken / signage
  textures.
- Player and zombie models gained ears, eyebrows, hair volume, fingers, toes
  and four distinct zombie variants.

## Controls

- **WASD** - Move
- **Shift** - Run
- **E** - Interact
- **Left Click** - Attack (must be aiming)
- **Right Click** - Aim
- **Q** - Melee
- **Space** - Jump
- **Ctrl** - Dodge roll
- **C** - Crouch
- **X** - Cycle camera mode
- **V** - Cycle game mode
- **F** - Flashlight
- **M** - Minimap
- **H** - HUD
- **Escape** - Pause
- **F1** - Toggle Editor
- **F2** - Toggle FPS Display
- **F6** - Quick Save
- **F7** - Quick Load

> F5 is deliberately left alone — the browser owns it for reloading the page.
> Binding F5 in-game is what previously made refreshing impossible while playing.

### Dying

Only a shot to the head kills a zombie. Body and limb hits never deal damage —
shooting off a leg drops it to the floor and it keeps crawling after you.

In first person the 3D character model is hidden completely; only the
camera-mounted arms and weapon are drawn.

## Editor Controls

- **Left Click** - Select object
- **Right Click + Drag** - Orbit camera
- **Middle Click + Drag** - Pan camera
- **Scroll** - Zoom
- **Delete** - Delete selected object
- **Ctrl+Z** - Undo
- **Ctrl+Y** - Redo
- **G** - Toggle grid
- **S** - Toggle snap to grid

## Project Structure

```
Nová složka/
├── index.html              # Main HTML file
├── SPUSTIT.bat             # Server launcher
├── css/
│   └── style.css           # All styles
├── js/
│   ├── main.js             # Entry point
│   ├── engine/
│   │   ├── psx-renderer.js      # Core PSX renderer
│   │   ├── psx-texture.js       # Texture generation
│   │   ├── psx-scene-manager.js # Scene/level management
│   │   ├── psx-character.js     # Character system
│   │   └── psx-audio.js         # Audio system
│   ├── game/
│   │   ├── psx-game.js          # Game logic
│   │   ├── psx-demo-level.js    # Demo level
│   │   └── psx-ui.js            # UI system
│   └── editor/
│       └── psx-editor.js        # Level editor
├── lib/
│   └── three.r128.min.js  # Three.js r128
└── assets/
    └── textures/           # Generated textures
```

## Technical Details

- Built with Three.js r128
- All PSX effects are simulated in software
- No external assets required - everything is procedural
- Runs in any modern browser
- No build step required

## License

This is a demonstration project. All code is original and does not use any copyrighted game assets.


## Patch notes (October 2026)

- Zombie body hits no longer randomly detach an unrelated limb.
- Head hits still trigger the existing headshot death behavior.
- Limb detachment is now gated by the impact point's local limb region.
- Building windows use a translucent, slightly reflective glass material.
- Buildings have a simple low-poly roof rim and improved shadow flags.

Note: this is a first source-level pass. Please test in the browser; impact-region
classification uses the current capsule hit test, so fine-grained hitboxes can be
made more exact in a later pass.


## Follow-up improvements (October 2026)

- Third-person camera smoothing now uses frame-rate independent easing.
- Third-person camera checks nearby level colliders and pulls forward to reduce wall clipping.
- Aiming camera shoulder offset is aligned to camera orientation rather than world X.
- Door rotation uses a smooth-step curve and clamps to its final angle.
- Death fall uses a stable cached base transform and a subtle varied roll to reduce ground jitter.
- Demo cars now have tinted glazing, front/rear bumpers and tail lamps.

These changes are source-level improvements; test gameplay in a browser to verify the feel and adjust values for your target level.

## Major Improvements (October 2026 - Complete Overhaul)

### Bug Fixes (Critical)
- Fixed frame rate limiter causing black screen on initialization
- Fixed applyPSXEffects permanently modifying geometry (jitter accumulated over time)
- Fixed renderer stats being read after post-processing pass (showed 1 quad instead of scene stats)
- Fixed missing audio listener (positional audio now works)
- Fixed music scheduler drift (replaced setInterval with lookahead scheduler)
- Fixed texture cache key collisions (options now included in cache key)
- Fixed checkCollision calling setFromObject every frame for every collider (major performance fix)
- Fixed camera transition using fixed 1/60 instead of deltaTime

### Rendering Improvements
- GPU-based rain shader (no CPU per-frame updates, 500 particles at 60fps)
- Improved lightning flashes entire scene (not just background color)
- Darkened ambient lighting for proper horror atmosphere
- Added volumetric light cones under street lights
- Added ground light pools under street lights

### Character & Animation
- Added animation blending with smooth transitions between states
- Added flocking separation for zombies (prevents stacking)
- Improved zigzag movement with per-zombie variation
- Added more zombie variety (crawl, limp, standard)

### Level Design
- Added building types (apartment, shop, warehouse, office) with unique roof details
- Added proper glass material on windows (reflective, transparent)
- Added architectural details (door frames, awnings, window sills, ground trim)
- Added car interiors (seats, dashboard, steering wheel, open doors)
- Added environmental props (trash bags, papers, police barricade, dumpster, rubble, weeds)
- Added blood trails and more environmental storytelling

### UI Improvements
- Added loading screen with spinner
- Improved visual polish

### Performance
- Reduced draw calls by optimizing geometry
- GPU-based rain reduces CPU load significantly
- Improved collision detection efficiency


## Editor additions: hardware profiles and primitives

The editor toolbar now includes **Cube**, **Sphere**, **Light**, **Duplicate**, and **Delete** actions for faster blockout work. Select an object in the hierarchy or viewport and edit its transform in the Inspector.

The **Hardware profile** selector provides three budget presets:

- **Authentic PS1** — 2 MB main RAM / 1 MB VRAM.
- **Expanded** — 8 MB main RAM / 4 MB VRAM.
- **Enhanced** — 32 MB main RAM / 16 MB VRAM (default).

These are *engine-side simulation budgets*. Browser JavaScript and Three.js still allocate memory according to the browser and device; this setting does not physically cap system RAM or GPU memory. The Statistics panel shows an approximate scene-memory estimate based on geometry buffers, discoverable texture images, and a per-object overhead estimate, alongside the VRAM tracker. The estimate is intended for comparing scene complexity, not as an exact measurement of browser memory.


## Editor improvements (Enhanced build)

- Editor assets now include Trigger Volume and Player Spawn markers alongside primitive geometry, characters, zombies and the car prop. Double-click an asset in Asset Browser to add it to the scene.
- Inspector supports object name, transforms, visibility, material color, wireframe and flat shading where the material supports them.
- Scene JSON format v2 stores nested objects, transforms, visibility, userData, common primitive geometry/material settings, common light types and fog/hardware profile settings. Use Save to export a `psx-project.json` and Load to import it.
- Undo/Redo snapshots now reconcile scene membership as well as transforms, so editor-created objects can be restored after create/delete operations without rebuilding their geometry.
- Ctrl+S exports the scene, Ctrl+D duplicates the selected object, Ctrl+Z undoes, Ctrl+Y redoes, and Delete removes the selected object.
- Hardware profiles report simulated memory budgets and estimates; they do not physically cap the host computer's RAM or GPU memory.

The JSON exporter is intended for the editor's supported scene objects and primitive assets. Custom procedural meshes and image textures may require dedicated serializers before every demo asset can round-trip perfectly.

## Enhanced Editor additions

The editor includes a scene hierarchy, asset browser, primitive creation, duplication/deletion, a selection outline that does not replace the selected object's material, editable transform/material/entity fields, hardware budget profiles, and JSON scene import/export. The editor viewport now renders through the engine's own renderer using the editor camera rather than leaving the editor canvas blank.

### Project format and limitations

Scene files use the `PSX-RETRO-SCENE` JSON format. Standard primitives, custom buffer geometry attributes, basic material values, lights, transforms, hierarchy, simple `userData`, fog, selected renderer settings, background color, and editor camera pose are serialized. Runtime object references and functions in `userData` are intentionally omitted. Textures and external assets are not embedded into the JSON; projects using them need an asset manifest or separately managed asset files. Hardware RAM/VRAM figures are estimates for retro-budget simulation and do not limit the host browser's actual memory or GPU.

The **New Scene** command is destructive and asks for confirmation. Export important work before using it.

## Enhanced v4 – editor project interchange

- Scene format version 3 preserves material arrays (including per-material colors, opacity, transparency, shading flags and selected render flags) instead of silently keeping only the first material.
- Mesh shadow flags are preserved across export/import.
- Renderer internal resolution is restored from project files when it falls within a safe range (64–4096 pixels per dimension).
- Scene background now round-trips correctly when intentionally set to `null`.
- The Inspector restores the selected gameplay-entity type when an object is reselected.

The editor project format is still not a self-contained asset bundle: image textures, audio files, external models, runtime callbacks and arbitrary custom engine objects are not automatically embedded. Keep source assets alongside the project until an asset manifest/packaging workflow is implemented. The RAM/VRAM profiles are estimates for retro-style budgeting, not actual hardware or browser-memory limits.


## Enhanced v8 — additional infected types

The town's wave and respawn systems now support five additional specialist infected: **Armored**, **Crawler**, **Leaper**, **Toxic**, and **Volatile**. Existing brute, stalker, spitter, howler and zombie-dog variants remain available. Specialist frequency increases with wave progression; the toxic infected applies light proximity damage, and the howler can alert nearby idle infected. See `CHANGELOG_ENHANCED_v8.md`.
