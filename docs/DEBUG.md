# Debug tools

## Passenger inspection (`?debug=1` or `Shift+Alt+D`)

The ordinary ride and its menu stay in place. Developer mode adds a rail-distance cell at the far left
of the instrument bar and a reversible **Hide cabin** button in Options. The cell names its anchor:
**At** the current stop (0 m), or **To** the next stop (remaining rail path, including turnbacks).
It uses the exact motion controller stop anchor and distance, not GPS or the global loop coordinate;
Boston/Portland branch routes therefore retain their own measured path. On changing direction the
named destination changes with the actual ride; reload restores the saved ride's destination.
Distances below 1 km use metres; longer distances use kilometres to three decimals. This is the
reference coach's stopping distance, not the camera's setback or distance from the locomotive nose.

Hiding the cabin only excludes train geometry from the passenger camera. The camera pose, FOV,
viewpoint profile, world, LOD, controls, lights and shadow casters stay unchanged. Turning developer
mode off restores the cabin. The flag is never saved. The distance cell updates at 4 Hz outside
React, without subscribing the route map to motion. Both controls also work in a local production build.

For shared desktop photographs and offline review, use the [WINDOW review workflow](landscape/DESKTOP_REVIEW.md). It records the passenger eye, HUD, station anchor and actual submitted frame without adding runtime controls.

## Local agent controls (`?debugControls=1`)

Start the Vite dev server on loopback. Open `http://127.0.0.1:5173/?debugControls=1&mute=1`
and enter the ride. In the browser console, copy this batch:

```js
window.__chillControls.run([
  { op: 'view', value: 'window' },
  { op: 'carriage', value: 'sleeper' },
  { op: 'seat', value: 1 },
  { op: 'time', value: 'evening' },
  { op: 'weather', value: 'rain' },
  { op: 'display', value: { forest: false, stations: false } },
  { op: 'read' }
])
```

`get()` reads the current engine state. `help()` lists commands, values, and each carriage's seat labels.
`run(command)` and `run([commands])` return a state snapshot after each command. A batch is validated
in full before execution. Validation errors list the available values and leave the scene unchanged.
Execution uses the existing engine actions; a runtime engine failure can leave earlier commands applied.

| Command | `value` |
| --- | --- |
| `read` | Omit. Reads view, carriage, seat index/label/available seats, actual display flags, solar/civil clock, timezone, weather, and active overrides. |
| `view` | `window`, `exterior`, `platform`. Uses existing viewpoint profiles and instant camera transitions. Platform uses the nearby station's platform side. |
| `carriage` | `lounge`, `sleeper`, `deluxe`, `bistro`. Keeps the current viewpoint, including platform. |
| `seat` | Zero-based integer from `help().seats[carriage]`. Requires `window` in the preceding command state. |
| `display` | An object with boolean values for `forest`, `terrain`, `groundCover`, `train`, `stations`, `valleyMist`, `shadows`, `postProcess`. Other fields are rejected. |
| `time` | Number in `[0, 24)`, `morning` (9), `noon` (12), `evening` (18), `night` (22), or `live`. A fixed hour pins both solar and displayed civil time. `live` restores the real clock while keeping weather overrides. |
| `weather` | `clear`, `snow`, `rain`, `mist`, or `auto`. `auto` releases the override to the existing regional weather scheduler while keeping the time override. |
| `reset` | Omit. Returns to lounge seat 0 in window view, restores boot display flags, and clears all climate overrides. |

The interface requires a Vite **dev build**, a loopback hostname (`localhost`, `127.0.0.1`, or `[::1]`),
and `debugControls=1` at page load. Production builds and ordinary dev pages do not install it.
There are no UI controls, remote listeners, MCP servers, or script-evaluation commands.

In this session, ride, camera, carriage, cabin, prop-preference, and journal writes use a tab-local
memory overlay. Existing saves remain readable. Reloading discards the overlay. Removing the query
without reloading does not re-enable saving. Use a fresh browser context for fully isolated probes.
`reset` restores the documented defaults; it does not rewind the train or reload the rider's save.
The legacy `?debugCamera=1` and `__CHILL_WINDOW_ENGINE__` interfaces remain compatible.

### Runtime probe

After `npm ci`, run this command from the repository root on macOS:

```sh
/usr/bin/lockf -k -t 900 /tmp/chill-window-gpu.lock node scripts/probe-debug-controls.mjs
```

The probe reuses the station pack cache, starts a loopback dev server on port 4319, and opens a fresh
muted Chrome context. It compares ordinary entry with debug entry, reads state, switches all three
views, selects a sleeper seat, sets time/weather, hides scene groups, rejects an invalid batch,
restores defaults, and checks save isolation through reload. It closes its browser and server.
JSON evidence and screenshots are written to `.verify/debug-controls/`.
Pass `--url http://127.0.0.1:5173/` to use an existing dev server or `--out /path` for another output directory.

## Debug free camera (`?debugCamera=1`)

The player has one view: the window seats. To look at the world from anywhere else, open the app
with `?debugCamera=1` (for example `http://localhost:5173/?debugCamera=1`). This adds
`window.__chillDebug.camera` in the browser console. There is no player UI for it.

The camera puts the lens at the exact pose you give. It does not lift the lens over terrain or
pull it out of trees, so you see what is really there.

### Points

A point is either a **train-frame** object or a **world** array.

| Form | Meaning |
| --- | --- |
| `{ along, left, up, aboveGround }` | `along` metres along the track from the train (negative = behind), `left` metres left of the track centre line (negative = right), `up` metres above the rail at that spot, or above the terrain when `aboveGround: true`. The point follows the track curve. |
| `[x, y, z]` | World metres (the same numbers `get()` returns), independent of the floating origin. |

### API

```js
const cam = window.__chillDebug.camera

// Train-frame pose: follows the moving train (default for train-frame points).
cam.set({ position: { along: -46, left: 16, up: 11 }, lookAt: { along: 30, up: 2.5 }, fov: 44 })

// Ground level next to the track, looking up the line.
cam.set({ position: { along: 40, left: 9, up: 1.7, aboveGround: true }, lookAt: { along: 160, up: 1 } })

// World pose: stays where it is while the train drives away (default for world points).
cam.set({ position: [x, y, z], lookAt: [x2, y2, z2] })

// Override the default: a world pose that follows the train, or a train pose that stays put.
cam.set({ position: { along: 0, left: 30, up: 5 }, lookAt: { along: 0 }, follow: false })

cam.preset('chase')    // near exterior chase view behind the train
cam.preset('ground')   // eye height beside the track
cam.preset('opposite') // beside the train at window height, looking along the opposite track
cam.preset('high')     // high wide view over the far field
cam.preset('window')   // back to the window seat (same as cam.window())

cam.get() // { mode, fov, position, lookAt, local, trainS }
cam.groundY({ along: 0, left: 3000 }) // terrain height under a point
```

Combine it with the test handle `window.__CHILL_WINDOW_ENGINE__` for time and place, for example
`setDebugTimeOverride(19.5)`, `jumpToS(s)`, `setWeather('clear')`.

Leave the debug camera with `cam.window()`.
