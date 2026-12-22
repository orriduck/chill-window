# Local debug controls verification

Verified on 2026-12-22 UTC in `cw-debug-controls-110`, based on `origin/main` at
`19640748` (merged PR #459). This change adds local agent controls and leaves scene assets unchanged.

## Local checks

- `npm run typecheck` passed.
- Six focused Vitest files passed, 34 tests total: `debugControls`, `localDebugSession`, `debugCamera`,
  `cabinJourney`, `journeyPersistence`, and `viewpointProfiles`.
- After the final command-help copy change, the two new files passed again (15 tests).
- `npm run build`, `npm run check:budgets`, and `npm run docs:check` passed.
- Searching all production JS chunks for `__chillControls` and `debugControls` found neither.
- `git diff --check` passed.

The task explicitly requests focused checks. Existing unrelated behavior tests remain in place.
The full release suite was not repeated locally. The PR runs the repository's existing CI once.

## Runtime probe

```sh
/usr/bin/lockf -k -t 900 /tmp/chill-window-gpu.lock node scripts/probe-debug-controls.mjs --out .verify/debug-controls-final
```

The existing lock file was preserved. Cached station inputs produced 33 packs. The probe ran in a
fresh, muted desktop Chrome context at 960 × 640. No phone or performance claim is made.

The final run passed these assertions:

- Ordinary entry has no `__chillControls`; the existing exterior/window handle still works.
- Debug entry reads the current engine state and preserves `__chillDebug.camera`.
- Window, exterior, and platform commands select their actual profiles and distinct camera poses.
- Changing to the bistro while on the platform preserves the platform profile.
- Sleeper seat 1 reports `Compartment Upper Berth`.
- Time 18.5 reports both solar/civil hour 18.5 and `6:30 PM`; weather reports `rain`.
- Hidden train, station, and forest groups remain hidden after eight animation frames.
- A later invalid weather command rejects its whole batch before an earlier time command can run.
- Releasing time preserves weather; releasing weather preserves time.
- Reset restores window, lounge seat 0, boot display flags, and automatic climate control.
- Saved localStorage values remain identical after mutation, reset, and reload.
- No page errors, console errors, or HTTP responses with status 400 or higher were observed.

Report: `.verify/debug-controls-final/report.json`. Images: `exterior.png`, `platform.png`,
`window.png`, `hidden.png`, and `reset.png` in the same directory. Platform, hidden, and reset
images were visually inspected. The debug controls and visible changes match the assertions above.

The initial comparison exposed Vite prebundling warnings for the tree package's relative worker URL.
Excluding `@casmo/tree.js` from dependency prebundling removed those warnings in the final run.
This changes dev dependency serving, without changing models, rendering code, or production bundling.

## Limits

`weather: auto` releases the override to the existing regional scheduler; weather can remain at the
previous value until that scheduler transitions. Reset does not rewind route progress. Batch validation
is atomic; an engine exception during execution can leave earlier commands applied. Production and
online acceptance are outside this task, and no manual deployment was performed.
