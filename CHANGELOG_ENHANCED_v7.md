# Enhanced v7 — interaction, pickups, and multi-storey civic buildings

- Fixed interaction range for objects parented to transformed building groups: distance is now measured from world-space positions. This addresses town doors that could not be targeted because their local coordinates were compared with the player's world coordinates.
- Pickups now display a clear item name and amount in the HUD message (health kit, ammo, key/item), rather than a generic pickup message.
- Large civic interiors now receive visible upper-floor slabs and stairwell/ramp geometry for multi-storey layouts. Existing assets and files are retained.
- Validation: `node --check` passes for modified JavaScript and `node smoke_level.js` passes all checks. Full browser playtesting is still recommended.
