# Enhanced v6 — the town

## New module: js/game/psx-town.js
A whole district around the original street, built by `PSXTown.build(level)`
after `setupEnvironment()`. Everything is registered through the SAME systems
the demo level uses, so the town talks to the game instead of sitting beside it:

| registers | into | so that |
|---|---|---|
| doors | `sceneManager.doors` + `interactiveObjects` | E opens them |
| items | `interactiveObjects` | E picks them up |
| lights | `level.lights` | lightning + day/night drive them |
| solids | `sceneManager.colliders` | they block movement |
| climbs | `sceneManager.platforms` | you can jump on them |
| spawns | `PSXDemoLevel.spawnPoints` | zombies come from the park, school yard, civic blocks |
| triggers | `sceneManager.triggerVolumes` | walking in fires an event |

Town doors/items are deliberately NOT pushed into `level.doors` / `level.items`:
the town prepares its own swing angles, and `level.items` is the array the demo
level floats and spins every frame.

## The town
- **Road network** — a crossing avenue at z=0, side streets at x=±20 and a ring
  road at z=±40, forming a 4-block grid. Asphalt, dashed lines, kerbs,
  pavements, zebra crossings and ~30 real PointLight street lamps.
- **Park** (south-west block) — grass, crossing paths, a pond with a stone rim
  and ducks, 8 climbable trees, benches, flowerbeds, litter bins, and a trigger
  that fires when you walk in.
- **Playground** — swing frame, slide with rails, seesaw, roundabout, a
  three-level climbing frame (each level its own platform) and a sandbox.
- **School** — 16x12 brick block with a gable roof, fenced school yard, bins
  and a bike rack. Inside: blackboard with chalk, a full grid of desks with
  chairs and books, teacher's desk, wall clock, 2 loot items.
- **Hospital** — 18x14 flat-roof block with rooftop plant and a fire escape.
  Inside: a row of wheeled beds down both sides with privacy screens, drip
  stands, reception desk with a monitor, a wheelchair, 4 loot items.
- **Police station** — front counter with radio and paperwork, a cell block
  with bars, pillars, rails and bunks, and an evidence board with pinned photos
  and red string. A cruiser parked outside with a light bar.
- **Fire station** — the engine parked in the bay (climbable roof), a hose
  reel, lockers with helmets, and the traditional pole. A ladder truck outside
  whose roof ladder is climbable.
- **8 shops** along the avenue — general store, pharmacy, gun shop, hardware,
  diner, bookshop, clothes, petrol. Each has a striped awning, a shopfront
  window, a real hinged door, a name sign, a stocked interior (shelves,
  counter, till) and one loot item.
- **6 houses** on the side streets — gable roofs, chimneys, mullioned windows.
  Inside: stairs, a loft landing with a bed and loot (on 3 of them), sofa,
  table, kitchen counter and fridge.
- **Street furniture** — benches, bins, hydrants, two bus stops with glass
  shelters, phone boxes, post boxes, traffic cones, staggered avenue trees.
- **12 parked cars** along the new roads, including a burnt-out one and an
  overturned one you can vault.
- **Road signs** at the junction (PARK / TOWN / SCHOOL / HOSPITAL) drawn as
  procedural canvas textures.

## Map enlarged
Ground 100 → 180 units, main street kerbs/pavements/road markings extended to
match so the street meets the new ring roads instead of ending in grass. A long
paving joint runs down the middle of each pavement.

## Reload safety
`PSXTown.reset()` drops every registration, called both before a rebuild and
from `PSXDemoLevel.unload()`, so a restart never doubles the town.

## Verification performed
- `node --check` on every js file plus both smoke tests and the jump sim.
- `node jump_sim.js` — 13 checks passed.
- `node smoke_level.js` — all checks passed.
- `node smoke_all.js` — 162 checks passed (was 138), including new section 4e
  which builds the town and asserts that doors, items, interiors, climbables,
  spawn points and triggers all landed in the shared systems, that every town
  door has a tagged collider, that all four landmark interiors exist, and that
  reset() clears everything.

Structural facade checks now filter on `userData.doorPivot` so the demo level's
building contract is measured on its own buildings, not the town's.

Still not browser-tested — geometry, light counts and door reach need eyes.
