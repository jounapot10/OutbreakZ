# Enhanced v5 — level gameplay pass

## New: execution stomp (Q)
- `PSXCharacter.animateStomp()` — a four-beat player execution (wind up, drive
  down, follow through, recover) with real leg and torso motion, ~0.9 s.
- `PSXCharacter.animateStompVictim()` — the zombie's side: skull driven into
  the ground and squashed flat (head scale), whole-body jolt, then limp.
- `PSXGame.startStomp()` — Q is now a context action. If a zombie is lying on
  the ground within 2.4 m (crawling after a leg loss, or mid-collapse), the
  player performs the execution and it dies outright. Standing zombies get the
  normal knife swing, so the key always does something.
- The kill fires once, when the boot lands (~0.45 s into the cycle), and spawns
  five blood puffs plus a camera shake.
- `resetPose()` now restores the head scale, so the squash cannot leak into
  other animations.

## Fix: flashlight pointed backwards
The torch spotlight's target sat at local z = **-5** while the player model
faces **+Z**, so the beam came out of the character's back. It is now mounted
on the left shoulder, aimed along +Z, and re-aimed every frame from the
camera's world direction (`updateFlashlight()`), so the beam follows mouse look
including vertical pitch. Intensity/distance/angle raised so it reads as a real
torch, plus a dim fill light so the dark is never unreadable.

## New: jump onto objects and vault them
- `PSXSceneManager.platforms` + `addPlatform()` / `addPlatformCollider()` /
  `getGroundHeight()`.
- A platform collider blocks from the side and below, but becomes **floor** once
  the mover's feet reach its standable height (`topY`). No physics engine
  needed — this single rule makes crates, cars, dumpsters, benches, pallets,
  scaffolding and sandbags climbable, and low obstacles vaultable.
- `topY` is explicit because the standable surface is not always the top of the
  bounding box: a bench's backrest (0.98) rises above its seat (0.55), a
  scaffold has three levels, a car's roof (1.25) above its body (0.8).
- `PSXGame.updateJump()` rewritten: landing height comes from `getGroundHeight()`,
  so you land on a crate instead of sinking through it; walking off one drops
  you back to the street. `startJump()` records the take-off surface so the arc
  is relative to it.

## New: zombie archetype 5 — "runner"
Freshly turned, so it gets violence instead of rot: lean sprinter build, deep
forward hunch, both arms thrust ahead, blood round the mouth and down the
chest, torn shirt, wide bloodshot eyes, dishevelled hair.
- Faster (2.8 vs 1.5), more damage (12), lower health (38), sees you from 20 m.
- `animateZombieWalk()` gives runners a fast driving cycle: higher cadence
  (5.2 vs 2.5), longer stride (0.72 vs 0.35), deeper knee lift, bigger bob.

## More zombie respawns
- `maxWaves` 5 → 8, wave gap 8 s → 6 s, three extra spawn points.
- New continuous respawn system (`updateRespawns()`): a background timer keeps
  the street topped up to `respawnCap` (10) bodies, spawning replacements at
  the point furthest from the player so nothing pops into view. Corpses are
  cleaned up after 25 s (`removeEnemy()` clears both registries).
- After the last scripted wave the respawn system takes over entirely
  (cap 12, every 7 s) — "ALL WAVES CLEARED - THEY KEEP COMING!".
- From wave 3, every third spawn is a runner; respawns roll a 25 % runner.
- Six zombies at boot instead of three, including the runner introduced early.

## Level: more props, all textured
Everything in `setupProps()` now uses procedural PSX textures (metal, rust,
wood plank, concrete, metal panel, noise) instead of flat colours, and adds:
dumpsters (climbable, with open lid and spill), pallet stacks, a three-level
scaffolding tower, a rubble ramp, two bus shelters with glass, newspaper boxes,
parked bikes, a hanging traffic light, chain-link fence panels and sandbag
emplacements. Plus a second police barricade and a second blood trail. Cars are
now climbable.

## Fix: sinking into objects when you land on them
Landing was driven by `jumpHeight` — the height of the jump *arc* measured
from the take-off surface — instead of by the surface actually under the feet.
While falling back down, the code kept applying
`groundY_at_takeoff + jumpHeight`, so the feet sailed straight through a crate's
top face and only snapped to the surface once `jumpHeight` reached zero, by
which time the body was already inside the box.

`updateJump()` now works in **absolute Y**: gravity is applied to
`player.position.y` and the landing test is `position.y <= getGroundHeight(...)`,
recomputed every frame, so a crate you drift over mid-jump catches you. Walking
off a platform starts a real accelerated fall instead of gliding down. Verified
by `jump_sim.js`, which drives the shipping `updateJump`/`startJump` through 13
checks (street jump, landing on a crate, feet never passing through the top,
falling off, standing stability, crate → car roof, walking along a roof).


`mkGeo()` in both smoke tests mapped geometry constructor arguments straight
onto width/height/depth, so `CylinderGeometry(0.15, 0.17, 0.62, 8)` measured as
0.15 x 0.17 x 0.62 — a fire hydrant got a 3-metre collider that blocked a bench
seat. The stub now models real three.js bounding boxes for cylinders, cones,
spheres, tori and planes. New sections verify platforms, `topY`, the respawn
system, the runner archetype and both stomp animations.

## Verification performed
- `node --check` on every js/ file plus both smoke tests.
- `node jump_sim.js` — 13 checks passed (jump, landing on platforms, walking on
  them, falling off).
- `node smoke_level.js` — all checks passed.
- `node smoke_all.js` — 137 checks passed, including new sections 4b (climbable
  platforms / topY), 4c (respawn + runner) and 4d (stomp).

These are syntax and structural smoke tests, not a browser-driven visual test;
the flashlight direction, the stomp timing and the jump feel still need eyes.
