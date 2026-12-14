# Real 3D models (GLB) go here

When your Blender wardrobe models are ready:

1. In Blender, name the meshes (or their materials) with these prefixes so the
   app can apply the customer's laminate choices:
   - `EXT_`  outside surfaces (shutters, side panels, loft)
   - `INT_`  inside surfaces (shelves, partitions, drawers)
   - `HDL_`  handles, rods and tracks (metal finish)
   - `GLS_`  glass
2. For doors that should open, put each door under an Empty named `DOOR_L_...`
   (hinge on the left) or `DOOR_R_...` (hinge on the right), with the Empty's
   origin on the hinge line.
3. Export as **glTF Binary (.glb)**, apply modifiers, +Y up. Keep it under ~15 MB.
4. Copy the file into this folder, e.g. `public/models/sliding-3door.glb`.
5. In `src/features/wardrobe/models.ts`, add `glbUrl: './models/sliding-3door.glb'`
   to the matching preset (and in production, upload the file to S3 and use that URL).

You can also test a model without changing code: in the designer, click the
upload icon on the right-hand toolbar ("Load a GLB model") and pick the file.
