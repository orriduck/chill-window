# Cross-Ocean Subsea Tunnel Pacing & Design Top Speed

Cross-ocean legs should give riders a brief, scenic coastal departure (marine viaduct + artificial island) and then dive early into a dedicated subsea bore where the active train ramps smoothly up to its real manufacturer design top speed, rather than spending hours over repetitive open water.

## 1. Per-Train Design Top Speeds (`src/rolling-stock/TrainModelRegistry.ts`)

Inside a `kind === 'subsea'` bore (`sampleSubseaTunnelBounds`), `StationMotion` lifts the standard 154 km/h mountain-tunnel cap and targets `designTopSpeedKmh` for the active selected player train:

| Train ID | Display Name | `designTopSpeedKmh` | Real-World Basis |
| --- | --- | ---: | --- |
| `sbb-giruno-rabe501` | SBB Giruno RABe 501 | 250 km/h | Stadler SMILE / EC250 design & operating max |
| `amtrak-avelia-liberty` | Avelia Liberty (NextGen Acela) | 300 km/h | Alstom Avelia Liberty design max (186 mph) |
| `sncf-tgv-m` | SNCF TGV inOUI (TGV M) | 320 km/h | Alstom Avelia Horizon commercial & design max |
| `cr220j-fuxing` | China Railway CR220J Fuxing | 200 km/h | CRRC CR220J / FXD3D design service max |
| `crh2e-longitudinal` | CRH2E 纵向动卧 | 250 km/h | CRH2E-NG longitudinal sleeper design & operating max |
| `jr285-sunrise` | JR 285 Series Sunrise Express | 130 km/h | JR 285 narrow-gauge limited express design max |
| `tgv-lyria` | TGV Lyria Euroduplex | 320 km/h | Alstom TGV 2N2 Euroduplex commercial & design max |
| `amtrak-acela` | Amtrak Acela Express (2000) | 266 km/h | Acela Express design max (165 mph) |

### Kinematic Safety Envelopes

- **Entry**: smooth 180 m portal ramp from approach speed to `designTopSpeedKmh`; high-speed aerodynamic drag taper above 200 km/h and traction power-knee scaling above 162 km/h preserve legacy open-line physics verbatim while letting 250–320 km/h trains accelerate and hold speed even on 1.4% grades.
- **Border neutral section**: pre-border deceleration envelope (`0.52 m/s²`) smoothly steps down from `designTopSpeedKmh` into the existing 1,800 m border approach (`0.42 m/s²`) and `±120 m` VCB-open neutral coast (40–50 km/h, `tractionEffort === 0`), then re-accelerates cleanly back to `designTopSpeedKmh`.
- **Exit & station zones**: pre-exit deceleration envelope (`0.50 m/s²`, 260 m margin) steps down to exterior viaduct/line speed before passing the exit portal; `stationZoneCapAtS` continues to enforce 60 km/h within 5 km of any stop (including Saguenay Fjord's arrival bore into Tadoussac).
- **Mountain / rock tunnels**: unaffected — remain moderated at ~154 km/h.

## 2. Implemented: Davis Strait (`qikiqtarjuaq-sisimiut`, 464.7 km)

Planned via `planOceanCrossingDive()` in `src/world/oceanCrossingPacing.ts` and applied in `src/world/polar/davisDesign.ts`:

| Section | Previous | New (Early Dive) |
| --- | --- | --- |
| West approach bridge (`Qikiqtarjuaq`) | 68 – 264,040 m (263.97 km, ~95 min) | 68 – 10,000 m (9.93 km, ~7.6 min) |
| West artificial island & vault | 264,040 – 265,990 m (portal 265.30 km) | 10,000 – 11,950 m (portal 11.26 km) |
| Subsea tube (mouth-to-mouth) | 265,990 – 285,982 m (19.99 km) | 11,950 – 452,740 m (440.79 km) |
| Border mosaic seam (`polar-border`) | 275,986 m (Treaty Point 37) | 275,986 m (unchanged; pinned in `borderCrossing.ts`) |
| East artificial island & vault | 285,982 – 287,932 m (portal 286.67 km) | 452,740 – 454,690 m (portal 453.43 km, 11.26 km before Sisimiut) |
| East approach bridge (`Sisimiut`) | 287,932 – 464,202 m (176.27 km, ~64 min) | 454,690 – 464,202 m (9.51 km, ~7.5 min) |
| Ring counts (6 m rings, streamed ±520 m) | 1,664 west + 1,664 east | 44,004 west (`polar-lining`) + 29,457 east (`polar-lining-b`) |
| Vertical profile | −8.57 m to −80.57 m across 10 km | 10 km dive (≤1.08%) → level −80.57 m cruise → 10 km climb (≤1.08%) |

## 3. Implemented: Generic Future Ocean Crossings (`GlobalRailNetwork.ts`)

`planGenericOceanCrossing()` in `src/world/oceanCrossingPacing.ts` automatically replaces the legacy mid-leg 6 km stub for all non-surveyed `legKind === 'subsea-tunnel'` legs (`Denmark Strait`, `Iceland–Faroe`, `Faroe–Scotland`, `Bering Strait`, `Caspian Sea`, `Tartary Strait`, `Soya Strait`, `Channel Tunnel`, `Bosphorus`), placing a non-overlapping coastal approach viaduct followed by an early portal ~12 km from shore and symmetric exit ~12 km before arrival while keeping each border centered at `lengthM * 0.5`.

## 4. Follow-Up Config Plan: Hudson Strait (`quaqtaq-portal-kimmirut`, 213.4 km)

Left untouched in this change to avoid merge conflicts with active Kuujjuaq–Kimmirut corridor work (209A). When rebaking Hudson Strait in a follow-up PR:

1. In `tools/station-refs/lines/quaqtaq-portal-kimmirut.json`:
   - Move `trace.boreM` from `[48000, 64000]` (48 km open-water wait southbound + 139 km northbound) to `[12000, 192000]` (180 km subsea tube: ~10.9 km south bridge after the Quaqtaq ridge bore, ~10.6 km north bridge to Baffin shore).
   - Update `trace.gradePoints` so the rail dives from `+56 m` at `8,800 m` through `+12 m` at `12,000 m` to `-87 m` by `20,000 m` (≤14.5‰), holds `-87 m` through `184,000 m`, and climbs through `+12 m` at `192,000 m` to `+56 m` at `195,200 m`.
   - Update `profile.bridges` (`[1100, 11900]` and `[192100, 202600]`) and `profile.tunnels` (`[12000, 192000]`).
2. In `tools/station-refs/hudsonStrait.py`:
   - Relax the hardcoded `end - start != 16000` assertion to check `end - start >= 16000` (or read `planOceanCrossingDive`).
   - Re-run `hudsonStrait.py`, `railProfile.mjs`, and `rebakeLeg.mjs --steps crossings,roads,towns`.
3. In `src/world/GlobalRailNetwork.ts`:
   - Update `kimmirut.arrivalBore` to `{ exitBeforeStopM: 21453, subseaBoreKm: 180, bathymetryDepthM: 360 }`.
4. Update `src/__tests__/track/hudsonStrait.test.ts` to assert the 180 km early-dive bore and 15‰ grade cap.
