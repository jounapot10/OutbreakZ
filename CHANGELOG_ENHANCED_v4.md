# Enhanced v4 – editor interoperability

## Changes
- Scene format version 3.
- Material arrays are serialized and restored per material.
- Preserves material name, color, emissive color/intensity, wireframe, flat shading, opacity, transparency, side, depth-write/test and vertex-color flags where supported.
- Preserves mesh castShadow/receiveShadow flags.
- Restores valid internal render dimensions from project settings.
- Explicitly restores a null scene background.
- Inspector correctly restores a selected entity type when reopening an object.

## Verification performed
- `node --check js/editor/psx-editor.js`
- `node smoke_level.js`
- `node smoke_all.js`

All checks passed. These are syntax and automated smoke tests, not a full browser-driven visual test. Texture images are not embedded in the JSON scene file; self-contained asset packaging remains future work.
