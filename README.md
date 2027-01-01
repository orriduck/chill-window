# Chill Window

**A train window that never stops.** Sit in a quiet Nordic carriage and watch the world go by: a <!-- docs:begin car-count -->8<!-- docs:end car-count -->-car express on a <!-- docs:begin circuit-km -->44,801<!-- docs:end circuit-km --> km loop around the planet, at real distance, real local time and real sunlight. It runs in your browser.

**[Ride now →](https://chill-window.orriduck.workers.dev)**

![The express along the Walensee, on the way from Zürich to Sargans](docs/media/hero.webp)

## A window, not a game

There is nothing to win and nothing to set. Pick a seat, put on a track if you like, and let the line carry you. It is made for focus, reading or just looking out.

- **The real world, at full size.** <!-- docs:begin station-count -->188<!-- docs:end station-count --> real stations, from Zürich to Shanghai to New York and back, 1 m in the game for 1 m on Earth. A leg between two stops takes 30 to 60 minutes, like the real train.
- **Real time, real sky.** The clock shows the local time of the place you pass. The sun stands where it stands there today, and the seasons follow the date: autumn leaves in October, snow in the north in winter.
- **Places that look like themselves.** Stations, streets, bridges and houses come from OpenStreetMap and national terrain surveys. The ride from Zürich along the lake to Sargans is built from survey data, metre by metre.
- **Across the oceans.** <!-- docs:begin subsea-tunnel-count -->10<!-- docs:end subsea-tunnel-count --> subsea tunnels join the continents, from the Bosphorus to the Bering Strait and the Channel.
- **A carriage to live in.** Four cars to choose from, each with seats you can move between. Switch the lamps, lower the blinds, pour a tea, write in your travel journal.
- **Quiet by design.** The sound of the train is synthesized live: traction, air, tunnels, station chimes, doors. Four background tracks (Piano, Rhodes, Strings, Pulse) are off until you turn one on.
- **It remembers.** Close the tab and come back later: the ride continues where you left it.

## Look out

<table>
  <tr>
    <td><img src="docs/media/window.webp" alt="The Deluxe Suite at dusk, mountains outside"></td>
    <td><img src="docs/media/platform.webp" alt="Waiting at a platform of Zürich HB"></td>
  </tr>
  <tr>
    <td><img src="docs/media/station.webp" alt="Zürich HB and its train shed, from above"></td>
    <td><img src="docs/media/itinerary.webp" alt="The itinerary: the whole loop on a world map"></td>
  </tr>
</table>

## The route

<<<<<<< HEAD
Version <!-- docs:begin version -->2.4.34.65<!-- docs:end version --> runs <!-- docs:begin station-count -->188<!-- docs:end station-count --> stations, with <!-- docs:begin hub-count -->23<!-- docs:end hub-count --> great hubs on the way. Open the **Itinerary** to see the whole loop and board the train at any station.
=======
Version <!-- docs:begin version -->2.4.34.65<!-- docs:end version --> runs <!-- docs:begin station-count -->188<!-- docs:end station-count --> stations, with <!-- docs:begin hub-count -->23<!-- docs:end hub-count --> great hubs on the way. Open the **Itinerary** to see the whole loop and board the train at any station.
>>>>>>> origin/main

<details>
<summary>The hubs, in travel order</summary>

<!-- docs:begin hubs -->
- Zürich HB (Switzerland)
- Wien Hauptbahnhof (Austria)
- Budapest-Keleti (Hungary)
- İstanbul Marmaray (Türkiye)
- Tbilisi Central (Georgia)
- Almaty-2 (Kazakhstan)
- Lanzhou West (China)
- Shanghai Hongqiao (China)
- Beijing South (China)
- Harbin West (China)
- Khabarovsk-1 (Russia)
- Sapporo Station (Japan)
- Anadyr Boreal Halt (Russia)
- Anchorage Depot (USA)
- Vancouver Pacific Central (Canada)
- Seattle King Street (USA)
- San Francisco Bay (SFO) (USA)
- Truckee Sierra Halt (USA)
- Chicago Union Station (USA)
- New York Moynihan / Penn (USA)
- Boston South Station (USA)
- Edinburgh Waverley (Scotland, UK)
- Paris Gare de Lyon (France)
<!-- docs:end hubs -->

</details>

## Your carriage

<!-- docs:begin interiors -->
- **Car 01 · Deluxe Suite** (`deluxe`, 3 camera seats)
- **Car 02 · Private Sleeper** (`sleeper`, 4 camera seats)
- **Car 03 · Couchette** (`couchette`, 4 camera seats)
- **Car 04 · Quiet Saloon** (`quiet`, 4 camera seats)
- **Car 05 · SBB Restaurant** (`bistro`, 2 camera seats)
- **Car 06 · 1st Class Saloon** (`lounge`, 4 camera seats)
- **Car 07 · 2nd Class** (`second`, 4 camera seats)
- **Car 08 · Family Saloon** (`family`, 4 camera seats)
<!-- docs:end interiors -->

## Controls

<!-- docs:begin shortcuts -->
| Key / Action | Effect |
| --- | --- |
| `1` / `2` | Switch view: **Window** · **Exterior** (far oblique view; drag or `←` / `→` orbits it) |
| `[` / `]` | Cycle in-seat / berth / armchair / corridor viewpoints inside active carriage |
| `L` / `C` / `B` / `T` / `J` | Window view: cabin lights, ambient cove, blinds, tea, travel journal |
| Click interior object (`Window`) | Toggle Cabin Lamps, Ambient Cove, Motorized Window Shades, Berth Privacy Curtains, Compartment Sliding Doors, pour fresh Coffee/Tea steam, write in Travel Journal, or switch seats |
| Drag | Freelook (`Window`) · orbit around the train (`Exterior`) |
| `R` / Double-click | Recenter camera |
| `Esc` | Close active popover or modal |
| `Shift+Alt+D` / `?debug=1` | Toggle gated Developer controls (`Display Clarity` & `Cruise Speed`) inside the Cabin Menu |
<!-- docs:end shortcuts -->

## How it is made

Three.js on WebGPU, React and the Web Audio API, hosted on Cloudflare. Trains, stations and props are modelled in Blender; the land comes from open map and terrain data, credited in [`REFERENCES.md`](REFERENCES.md). The engine is described in [`ARCHITECTURE.md`](ARCHITECTURE.md).

## Contribute

Bug reports, scenery faults and ideas are welcome as [issues](https://github.com/orriduck/chill-window/issues/new/choose). To work on the code or the scenery, start with [`CONTRIBUTING.md`](CONTRIBUTING.md). Please follow the [code of conduct](CODE_OF_CONDUCT.md), and report security issues as described in [`SECURITY.md`](SECURITY.md).

## License

[Apache 2.0](LICENSE). Third-party code and data: [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md) and [`REFERENCES.md`](REFERENCES.md).
