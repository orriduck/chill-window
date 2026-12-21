# One-station reproduction brief

**Coordinator assignment only.** Try Salzburg Hbf once with the frozen candidate. It has both a streamed pack and geolocated reference candidates. It was outside the three browser rides. Do not add data, change parameters, merge, deploy or start another station. Work independently and record the first failure, including any instruction that needed help.

## Inputs and environment

Read the station’s [OSM card](../osm/salzburg-hbf.json), [map](../maps/salzburg-hbf.png), [reference manifest](../refs/salzburg-hbf.viewpoints.json) and [terrain](../../../../public/stations/salzburg-hbf.terrain.json). Open the selected link, verify subject, bearing, rights, date and plausible street context. Source metadata alone cannot prove a view is useful. If unavailable, record the access failure. Never copy a photo into the project.

Use macOS with Chrome WebGPU and the repo toolchain. The sample machine had an M1 Max, Node 26.6.0 and Chrome 159. Run from the candidate checkout. Put the two temporary worktrees and output in a fresh scratch directory on a volume with room for two builds. Leave the current checkout and caches alone.

```bash
set -eu
id=salzburg-hbf
root=$(mktemp -d "${TMPDIR:-/tmp}/cw-ride.XXXXXX")
echo "$root"
git worktree add --detach "$root/ref" c9912ea6c41408b3b62e7150967c83a155dbe928
git worktree add --detach "$root/test" HEAD
cp "$root/test/scripts/"{audit-station-ground,ride-station}.mjs "$root/ref/scripts/"
for arm in base pilot; do
  tree=ref
  if [ "$arm" = pilot ]; then tree=test; fi
  (
    cd "$root/$tree"
    git rev-parse HEAD
    npm ci
    npm run build
    for mode in preload clear late; do
      rc=0
      node scripts/audit-station-ground.mjs "$mode" "$id" > "$root/$arm-$mode.jsonl" || rc=$?
      test -s "$root/$arm-$mode.jsonl"
      cat "$root/$arm-$mode.jsonl"
      if [ "$arm-$mode" != base-late ]; then test "$rc" = 0; fi
    done
    /usr/bin/lockf -t 900 /tmp/chill-window-gpu.lock node scripts/ride-station.mjs --fixed "$root/fixed-$arm" "$id"
    /usr/bin/lockf -t 900 /tmp/chill-window-gpu.lock node scripts/ride-station.mjs "$root/$arm" "$id"
    /usr/bin/lockf -t 900 /tmp/chill-window-gpu.lock npm run score:landscape -- --station "$id" --parts roads,near --out-dir "$root/$arm-roads"
  )
done
node scripts/compare-station-rides.mjs "$root" "$id" > "$root/comparison.jsonl" || echo 'Review flags or missing evidence'
cat "$root/comparison.jsonl"
```

The GPU commands use the project launcher with `--mute-audio` and `?mute=1`. Never bypass the shared lock. Retain the output and record exact revisions. A partial run may leave a directory. Use a fresh output path when repeating. The baseline worktree contains only two untracked measurement scripts. Remove only these scripts when cleaning up that worktree, never force deletion of someone’s changes.

## Return one evidence folder

1. **Geometry.** For both revisions give the pack hash and bytes, eligible outline count, changed corners, checked / excluded / positive blocks and worst local position. Check preload and explicit clear for zero differences. A nonzero late exit on trunk is a valid observation only with a complete row and a matching anchor. Require zero pilot differences and no lost checks. Check the browser’s decoded `fixed.json` separately. If the real line loaded early, distinguish an unobserved race from a failing replay.
2. **Views.** Inspect every PNG in both arms, including the uninterrupted ride. Pair by name within each mode. Report position, lens, time, weather, street reference and any pose residual. Describe near, middle and far layers on approach, dwell and exit. Flag a street break, floating object, overlap, lost landmark or implausible waterline with frame and location. Unknown, blocked or out-of-date views cannot pass. Never invent a missing street, height, tree or landmark.
3. **Resources.** Read both `ride.json` files and the comparator output. Report all alerts, even pre-existing ones. The comparator exits nonzero for incomplete data or a budget alert. The original display envelope is in the [protocol](README.md#trunk-resource-envelope). A different device needs a fresh trunk envelope before drawing performance conclusions. Compare both road zones separately against the frozen criteria. A partial scorecard cannot grant release approval.
4. **Decision.** Return separate geometry, visual and resource decisions with the paths, links and first uncertain step. No tuning or second station. The coordinator evaluates whether the instructions ran without intervention. Even a successful reproduction does not clear unresolved pilot failures.
