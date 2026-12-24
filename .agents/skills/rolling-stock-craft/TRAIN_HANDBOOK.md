# How to build a train

This is the method that built the eight trains of 2026-12. Follow the steps in order. Each step has a check. Do not start the next step before the check passes.

Units are metres. `u` is the distance from the nose tip along the car. `z` is the car axis, `y` is up from the rail, `x` is across.

## 1. Find the pictures

1. Collect photos for each side: straight from the side, three-quarter front, front, tail, roof, and the inside of each class.
2. Use public photos (Wikimedia Commons, press rooms) as reference only. Do not put a photo, a model or a texture of another author in the repo.
3. Write the link, the author and the licence of each picture in `docs/landscape/train/refs/player-fleet.md`.
4. Mark each fact that no photo confirms as "inferred" in the same file.

**Check:** you can name a photo for the nose, the section, the windows, the doors, the roof, the livery, the seats, the saloon end wall and the passenger screen. A picture of a sister train is allowed only when you write that down.

## 2. Measure only a square photo

1. Test that the photo is square to the side: both wheels of one axle set line up, and the wheels are circles. If they are ellipses, the photo is oblique. Do not measure it.
2. Set the scale from two known lengths: the wheelbase for length, and the rail-to-roof height for height. The two scales must agree within 2%.
3. Trace the nose line, the window band, the door edges and the paint borders in metres.
4. Read the cross-section from a front photo: half width at the floor, at the waist, at the cant and at the roof.

The game coach is 18.0 m long and 3.04 m wide. Keep the nose, doors and windows at their true size and remove bays from the middle.

**Check:** draw the traced lines on the photo. They must lie on the edges.

## 3. Build the body as one skin

`tools/asset-studio/blender/train_body.py` holds the tools. `cabs_flagship.py` and `cabs_regional.py` hold one function for each cab.

1. Describe the body as sections along `u` (`CABS`). Each section is a superellipse with its own half width, height and shoulder. The surface between two sections is smooth.
2. Never put a section behind the tail (`u <= REAR`). A wheel opening that crosses the tail makes the body too long.
3. Cut each paint border, window and door into the hull itself (`Skin.hull`). The mesh edge is the border. A texture edge is soft and gives jagged steps at close range.
4. Lay stripes, badges and lettering on the skin (`Skin.decal`, `Skin.line`). They follow the curve with a few millimetres of offset along the body normal.
5. For a shape on the nose, use `Skin.front`. It samples the outline and adds the rings of the hull, so the shape does not sink into the curve.
6. Cut the coach sides on the curve before you bend them (`paint_and_bend`).

**Check:** render the bare hull. There must be no holes, no dark triangles and no step at a paint border.

## 4. Doors, windows and joints follow the curve

- Doors and windows lie flush in the body side. Bend each panel with the body section. A flat box on a curved wall is wrong on every train.
- A door has one thin seal line around it, not a frame that sticks out.
- Panel joints are fine dark lines on the skin, sampled as often as the hull.
- Draw the split for the coupler cover only where the photo shows it, and draw it as one line from top to bottom. The Giruno and the E5 have none.
- Build the gangway from the section of the same body (`bellows`). A gangway of another train sticks out at the corners.

**Check:** look along the side from a low angle. Nothing may stand off the wall.

## 5. Lettering

- Copy the letter shape of the real train. 复兴号 is in Kai script. The outlines come from LXGW WenKai (SIL OFL 1.1), credited in `REFERENCES.md`.
- Build letters as mesh. Do not use a texture for livery.

## 6. Paint that looks the same in the game

The Blender render was good and the game looked flat. The cause was the material, not the model.

| Material name | What the game does with it |
| --- | --- |
| `liv_*` | Lacquer from `src/train/paintFinish.ts`: the Blender colour, a clear coat and the sky in it |
| `ext_*` | Shared outside parts: rubber, steel, dark roof |
| `driver_glass`, `cab_night_glass` | Cab glass by day and by night |
| `theme_*` | Colours of the cabin of this train (`TrainModelRegistry.ts`) |
| `endwall_*` | The Blender colour with a matt cabin finish |
| `screen_main`, `screen_sign` | Live passenger screens (`src/train/CabinScreens.ts`) |

**Check:** put the photo, the Blender render and the game picture side by side, from one camera angle. Correct the first one that differs.

## 7. The inside belongs to one train

Do not reuse a visible part of another train. Look up each of these for each train:

- the number of seats in a row (`SEAT_ROWS` and `seatRows` in `src/train/CarriageBuilder.ts`)
- the end wall, its door and its colour (`cabin_ends.py`)
- the passenger screen: its place, its shape and its pages. The SBB screen is only for the Giruno.
- the ceiling, the light lines and the racks
- the signs and their language

Rules for the plan of a saloon:

- The aisle is at least 0.54 m clear between the armrests. The coach is 10% narrower than a real one, so make the seats narrower and keep the aisle.
- The door in the end wall stands over the aisle, not on the centre line. 2+1 and 3+2 seats move the aisle to one side. `moveAisleDoor` moves the door and stretches the panels.
- A ceiling screen stays in the middle of the ceiling.
- The lower saloon of a double-deck coach ends before the wheel housing. Its end wall stands there and leaves the stairs open.
- Only the Swiss 2+1 saloon has seats on plinths. The other single-deck coaches have a level floor.

**Check:** stand in the aisle of each coach, look at both ends, and walk the line to the door with your eye. Nothing may block it.

## 8. Build and look

```sh
BLENDER_BIN=<blender> node tools/asset-studio/build-assets.mjs --only=train   # outside, end walls
BLENDER_BIN=<blender> node tools/asset-studio/build-assets.mjs --only=fleet   # seats, cafés, cabin modules
```

1. Build first, then reload the app. A build during a load restarts the page.
2. Look at the train in the game from the side, from the front three-quarter and from the top, by day and by night. Do this for the lead cab and for the tail.
3. Look at each coach type from a seat and from the aisle.
4. Look at the same type as a passing train and as a parked train. All use the same file.
5. Every train except the Giruno has `wave: 'train'` in `ASSET_MANIFEST`. It loads when the rider or the line needs it, and it does not count in the first load.

## Traps

- **The head lamp names place the beams.** The game starts each night beam at `headlamp_lens`, or at `headlamp_white` when a cab has no lens. Give the main lamp that material, or the beam leaves the nose at the wrong height.
- **The dev server can hold two copies of a module after many edits.** A test script then reads an empty store and the app looks stuck. Start the dev server again before you search for a fault.
- **Two groups with one name in a GLB.** The loader finds the first one only. An end wall with the name `end_wall` hid behind an older box with that name.
- **Blender adds `.001` to a used name.** A rename that targets a used name loses a door. Rename in two passes.
- **Files that change without a reason.** `sleeper-six.glb` gets new bytes on each build. Restore it when its builder did not change, then run `node scripts/generate-asset-hashes.mjs`.
- **A white line on a dark nose** can be the reflection of the sky. Turn the camera before you change the mesh.
- **A part that moves must move before the merge.** `mergeStaticMeshesByMaterial` joins meshes and their groups are gone.
- **Compare with a full build of `main`.** Git ignores `public/packs`. `npx vite build` in a new worktree leaves the stations out, and the draw calls look much lower than they are. Use `npm run build`, which bakes the packs first.
