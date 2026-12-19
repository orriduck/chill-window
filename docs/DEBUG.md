# Debug tools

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
