---
name: audio-craft
description: Rules for every sound of Chill Window - train bed, spaces (tunnel, viaduct, canopy), rain on glass, car-body creaks, passing trains, switches, station ambience, chimes, foley and background music. Load it before you add, change, tune or judge anything in src/audio/ or the signals that Engine.ts sends to it.
---

# Audio craft

The rider sits in a closed, quiet cabin. Sound must tell where the train is and never ask for attention. When you doubt a level, take the lower one.

## File map

| File | Holds |
| --- | --- |
| `src/audio/Soundscape.ts` | The node graph, `update()` once per frame, the 2.5 s look-ahead scheduler, chimes, foley, music |
| `src/audio/audioEntryControl.ts` | The entry click, `?mute=1`, sliders that try again after a refused start |
| `src/audio/radioChannels.ts` | On-demand background music track list (`Glass and Iron`) |
| `src/audio/acousticSpaces.ts`, `bodyCreaks.ts`, `rainOnGlass.ts`, `stationAmbience.ts`, `passingTrain.ts`, `switchKnock.ts` | One sound source each |
| `src/audio/railAcoustics.ts` | The drive table: motor tones and air conditioning of each train |
| `src/audio/driveVoice.ts`, `cabinAir.ts` | The layers of the traction and of the air conditioning |
| `src/audio/stationSignals.ts`, `plugDoor.ts` | Bell, and the departure call: door warning, closing plug door, chime |
| `src/world/phaseBreaks.ts` | Neutral sections of the overhead line on the Northeast Corridor |
| `src/world/lineSwitches.ts` | The switches under the train, by route metre |
| `src/core/Engine.ts` | Fills one reused `TrainAudioMotion` per frame. The only place that reads the world for sound |
| `src/stations/StationMotion.ts` | Speed, acceleration, phase, distance to the stop |

`Soundscape.ts` is long. Put a new sound source in its own file in `src/audio/`: a pure function from `TrainAudioMotion` to plain numbers, and a small class for the nodes.

## 1. Native Web Audio for train & world sounds

- No Tone.js, Howler or any other audio library. No WASM.
- Make every train, space, rain, creak, chime and foley sound from oscillators, seeded noise and filters. Zero audio files for effects or ambience, and never base64.
- **Background music exception:** owner-provided music tracks live under `public/audio/` (currently `glass-and-iron.mp3`), routed through `withAssetVersion()` and `HTMLAudioElement` -> `MediaElementAudioSourceNode` -> `radioBus` -> `interiorPresenceFilter` -> master compressor/limiter. Fetch strictly on demand only after the rider toggles a track on (never before entry click, never in Initial JS, never in shared boot assets).
- Build nodes once in `startGraph()`. Per frame, only move `AudioParam`s with `setTargetAtTime`. No node and no object per frame.
- One-shot sounds make their own nodes, stop them, and let them go. Give each kind a shortest gap between two sounds.
- The scheduler runs on `setInterval`, never on `requestAnimationFrame`: the ride goes on in a hidden tab.

## 2. Spaces: impulse responses, not filters

A tunnel is heard through its echo. Do not imitate one with a resonant filter, a sine, or a lower cut-off.

- One wet bus. One short, seeded impulse response for each of `tunnel`, `viaduct` and `canopy`. `open` is the dry sound alone.
- **One `ConvolverNode` holds one response, and a new `buffer` on a sounding node clicks.** So each response has its own node, and the sends in front of them crossfade. All three return on the shared wet bus.
- The weights come from the world: tunnel, bridge, snow shed, distance to the platform. On a measured line `viaductFactor` is always 0: its bridges are in the crossing data (`bridgeUnderLine()` in `src/world/crossings.ts`). A closer space takes the weight first: tunnel, then canopy, then viaduct. The sum never passes 1.
- Send the outside train sounds only. Music, HVAC and foley stay dry: they are in the cabin.
- The wet bus returns **before** the cabin low-pass. In the cabin the echo is dull, outside it is clear.
- Keep a response under 1.6 s, and the time to make all of them under 30 ms: they are made inside the entry click.
- When a space gets its response, delete the filter or the gain that imitated it in the same PR.

## 3. Car-body creaks

- A creak needs a cause: a sharp change of the curve force, the last metres of braking, or a switch.
- Use the *change* of `speed² × curvature`. A long, even curve is silent.
- Band-pass 180 to 900 Hz, 40 to 160 ms, its peak about as high as the mean level of the ride. A fixed level does not work: heard at a stand, it is lost at 180 km/h. A rider should notice it at the third one, not at the first.
- One shared gap for all causes, plus a longer gap for each cause. Vary pitch, length and side from a seed. Two equal creaks in a row sound like a fault. The ride from Zürich to Salzburg gives about one in five minutes.
- The switch cause is a real switch (section 6), never the distance to a station.

## 4. Rain on glass

- Rain hits the glass of the cabin. Do not send it through the filter for outside sounds: at 840 Hz nothing of it is left.
- Speed makes it brighter and denser. The windward window is brighter and denser than the lee window.
- Pan by the direction of the wind against the *view*: at a window seat the train's side is in front of the rider, not at one ear.
- **The game has no wind signal.** Weather is a preset, and leaves move by a clock. The crosswind comes from the heading and one fixed wind direction. If the weather gets a real wind, use that and delete the fixed one.
- Tunnel, snow shed and canopy fade the rain smoothly. No step at the portal.

## 5. Station ambience

- A very quiet hall bed. It rises while the train slows into the stop, opens up with the doors, and goes when the train leaves.
- It follows distance, speed and door state together. A train that passes at speed must not hear it.
- No speech, no announcement, no recorded crowd.

## 6. Switches

- `switchCrossed()` in `src/world/lineSwitches.ts` gives the switch between two route metres. The track tool fills the list when it lays a station kit, a piece of the line or a Portland stop. Do not write a second list by hand.
- One knock for each bogie of the rider's car, at the frog. The same event moves the car body (`src/train/bodyMotion.ts`), so sound and shake cannot part.
- For 0.1 s it is 7 to 9 dB over the ride. A slow train is softer.
- **Not known:** inside New York Penn and Boston South (one model each, no track data), and on open line outside the station kits. Nothing sounds there. Do not guess a place.

## 7. Passing train

- Pitch is `(c + own * cos) / (c - other * cos)`, from the two speeds and the line from the rider to the nearest part of the train. Do not draw a pitch curve by hand.
- The nose sounds first, then the cars alongside at their true pitch, then the tail. So a slow meeting takes longer by itself.
- Air noise and the two pressure waves (nose, tail) grow with the square of the closing speed. The waves fall with the square of the distance.
- Pan against the view, like rain. Sealed windows take about half; a rider who looks to the other side hears less.
- The level needs a new frame every 0.3 s. Without one (a hidden tab) it fades, so a train never hangs beside the rider.

## 8. Train voices and line power

- **The approved sample is the target.** The owner listens to sample files and approves them. Copy the recipe of the sample into the code. Then render the game offline, alone and in the full ride, and compare it with the sample by spectrum, envelope and timing. Matching notes are not enough.
- Values and sources: [`docs/TRACTION_AUDIO.md`](../../../docs/TRACTION_AUDIO.md). Tune a voice against a recording of the real train, by spectrum and timing.
- **One effect is several layers or a sequence.** Look for each of them in the recording before you write one: inverter lines with hum, fan with contactor, strike with ring.
- The motor is a list of lines `[hz, order, dB]` for each band, or one track for each tone. Change the lines, not the node graph.
- A neutral section cuts traction, air conditioning and roof units together. The fans return with one click. `PHASE_BREAKS` holds real places only. Add one with a source, on a line with AC wire.
- The USA-Canada borders slow the train but have no wire. `Engine.ts` keeps the power on there.
- **Never copy the SNCF jingle** (C, G, A flat, E flat) or another protected station melody. Write an own melody of a similar character.

## 9. Never break

- **Silent before the entry click.** No sound, and no unlocked context, before it. `src/__tests__/core/mutedPreview.test.ts` guards it.
- `?mute=1` never makes an `AudioContext`.
- The entry click starts the train sound only. Music is off until the rider picks a track.
- Two sliders, "rails" and "radio", are the only level controls. No mute button, no switch for one effect. A new train sound follows the rails slider down to silence.
- Master: compressor, then limiter. Peak stays under 0.99.

## Exact commands

```sh
npx vitest run src/__tests__/audio/ src/__tests__/core/soundscape.test.ts src/__tests__/core/mutedPreview.test.ts
node scripts/verify-audio.mjs   # muted, offline: each sound over the ride, peaks, balance, event times of every train
npm run typecheck && npm run build && npm run check:budgets
```

**Judge without sound.** An agent never plays audio on a shared machine. Load `Soundscape` on the dev server with `window.AudioContext` replaced by an `OfflineAudioContext`, step it with `suspend()`, and read levels and bands from the result. Report numbers: level per scene in dB, energy per band, left against right, creaks per minute. Say in the PR that nobody has heard it, and give the steps to listen.

**Listen (a person).** `npm run dev`, then `http://127.0.0.1:5173/?debugControls=1`. Enter the ride and use `window.__chillControls.run([{ op: 'weather', value: 'rain' }])`. Use headphones for rain and spaces. `window.__CHILL_WINDOW_ENGINE__.getAudioDiagnostics()` shows the live values.

## Gotchas

- `setTargetAtTime` never reaches its target. Read targets from the mix, not from `param.value` just after a call.
- **A trigger count is not a sound.** The bell once rang 20 times at -75 dBFS, and all tests passed. `verify-audio.mjs` renders each sound with and without the ride and fails if the ride covers it.
- The 840 Hz cabin filter removes the main tone of the bell (1727 Hz) and most of a motor or a door warning. They go through `clearBus`, not `railsBus`.
- The master compressor takes back what you add. To lift a sound over the wheels, also lower the wheels (`ROLLING_LEVEL`).
- Each station has a 60 km/h zone, and a train that coasts has no motor sound. Judge a ride with the real `StationMotion`, not with a speed ramp.
- No synthetic horn, also not the music horn of the JR 285: the owner rejected all of them. The door warning marks a departure.
- **Start a sound from the event in the ride**, not a few seconds ahead on the audio clock. The motion runs slower than the clock below 20 fps: a door sound came 2.3 s before the door moved.
- A sound that starts in `tick()` is silent in standby and in a hidden tab. Send it from `playRideEvents` or `fillAudioMotion` in `Engine.ts`, which both paths use.
- An offline render proves the level, not the moment. Check the moment in the built app: log each `start()` of a source node next to `getMotionDiagnostics()`, in a headless browser with `--mute-audio` and without `?mute=1`.
- `vite preview --outDir` still serves the scripts from `dist`. Build into `dist` before you compare two versions.
- `TONE_LEVEL` in `cabinAir.ts` sets fan tones against air noise. The two have different spectra, so check a render, not the numbers.
- One loud band is not a loud sound. The air conditioning passed at 100 Hz and nobody heard it. Judge it A-weighted above 200 Hz.
- The departure call and the doors of the train model share `src/stations/departureTimes.ts`. Change the times there only.
- Find a recording before you make a sound, and compare the bands and times of each part. A door made from imagination was two falling tones and sounded wrong.
- `BufferSource.buffer = null` is silent and gives no error. Create the noise buffer before the parts that take it.
- Judge a power loss per band, not on the total level.
- A `ConvolverNode` scales its response by itself (`normalize`). Set levels on the sends, not in the response.
- Boston to Portland reports `curvature` 0 and `viaductFactor` 0 (`WorldSpline.sampleLocal`). Curve creaks and the viaduct space stay silent there.
- A test with a fake `AudioContext` proves the wiring. It says nothing about the sound.

## Open gaps

- Events without a sound: brake air at a stop.
- Neutral sections on Metro-North track.
- Switches inside Penn and Boston South, and on open line outside the station kits.
- A wind signal in the weather.
- Curvature and bridges on the line to Portland.
