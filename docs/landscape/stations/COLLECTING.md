# Collecting station references

How to collect the references for one station, by hand and with the script. The aim: enough open
material to model the land within 5 km of the station, the station building and the first rows of
buildings and roads close to what is really there.

## 1. Rules

- Commit links, licence notes and small derived data (palettes, height tables, simplified footprints).
- Do not commit downloaded photos, videos, models or splats. A file may go into the repo only when its
  licence allows redistribution (CC0, CC BY, CC BY-SA, public domain) and it is under 200 KB; record the
  licence next to it.
- Local caches go under `.cache/station-refs/` (git-ignored).
- Every source row records: URL, licence, what it shows, capture date if known.
- API calls use the generic User-Agent in `tools/station-refs/lib/http.mjs`. Never send a person's name
  or email to an outside service.
- OSM-derived files carry the ODbL attribution (`© OpenStreetMap contributors`).

## 2. Automatic part

```sh
npm run refs:stations -- manifest                 # station table -> manifest.json
npm run refs:stations -- osm [--only id,id]       # OSM rings, map, visibility, cost (resumes; --refresh refetches)
npm run refs:stations -- visual --only id         # Commons, Wikidata, Panoramax, Sketchfab, 3D catalogue
npm run refs:stations -- viewpoints --only id     # pictures with a known camera -> refs/<id>.viewpoints.json (scorer)
npm run refs:stations -- cards                    # <id>.md cards and INDEX.md
npm run refs:stations -- status                   # what is done and what failed
```

`visual` runs the 6 pilot stations by default; `--only` picks others, `--all-stations` runs all.
Set `MAPILLARY_ACCESS_TOKEN` (free account) to add Mapillary images; without it the card has a browse link.

## 3. Manual part (`refs/<id>.manual.json`)

`visual` finds videos on YouTube's public search pages (links, chapters and station timestamps inferred from chapter names or from the title; nothing is downloaded). Splat galleries have no search API. Add splats, better videos and corrections by hand in `refs/<id>.manual.json`;
the next `visual` run merges it into the card.

```json
{
 "videos": [
  { "kind": "cab-ride", "title": "…", "url": "https://www.youtube.com/watch?v=…", "licence": "YouTube standard licence (link only)", "captured": "2024-05", "timestamps": [{ "t": "12:30", "shows": "approach, station throat from the cab" }] }
 ],
 "splats": [{ "kind": "gaussian-splat", "source": "Polycam", "title": "…", "url": "…", "licence": "…", "shows": "station front" }],
 "threeD": [{ "kind": "photogrammetry", "source": "…", "title": "…", "url": "…", "licence": "…", "shows": "…" }],
 "street": [{ "source": "…", "title": "…", "url": "…", "licence": "…", "shows": "…" }],
 "excludeViewpoints": ["panoramax-1d746b48"],
 "viewpoints": [{ "source": "commons", "page": "…", "image": "<direct image URL>", "licence": "CC BY-SA 4.0", "lat": 0, "lon": 0, "headingDeg": 0, "fovDeg": 60, "eyeM": 1.7, "serves": ["platform"] }],
 "notes": "free text shown at the end of the card"
}
```

## 4. Procedure per station

1. **Check the station point.** Open the card's OSM link. When the resolved point is wrong (method
   `table-fallback` or a far `offsetFromTableM`), add the right point to `tools/station-refs/overrides.json`
   (`{ "<id>": { "lat": …, "lon": …, "note": "…" } }`) and rerun `osm --only <id> --refresh`.
2. **Read the OSM summary and gaps.** The gaps list tells you what the photos must supply (roof shape,
   heights, colours, missing buildings).
3. **Photos (Wikimedia Commons).** The script takes the station's Commons category (from Wikidata),
   useful sub-categories and a 2 km geosearch, and keeps open-licence files per view: station exterior,
   platforms, interior, the street in front, aerial views, landmarks. The "shows" label is a guess from
   the title; fix it in the manual file when it matters. Add aerial and street-front views by hand when
   the list has none.
4. **Street level.** Panoramax (open, CC BY-SA) is queried automatically within about 250 m. Mapillary
   needs a token. KartaView's API did not answer from this network (see README); use its web map link.
5. **Videos.** The script proposes up to two cab rides (preferring ones towards the next or previous
   station), two walking tours and two drone videos. Check each timestamp; replace or add videos in the
   manual file when the approach on the game's route is not covered. Do not download.
6. **3D.** The card lists the open 3D datasets that cover the station (city LOD2, national building
   models, Overture, Microsoft footprints). Look for photogrammetry or Gaussian splat captures on
   Sketchfab (searched automatically), Polycam Explore, Luma and SuperSplat by station and city name.
   Record the licence; most captures are view-only and serve as reference only.
7. **3D satellite views.** Use the card's Google Earth 3D link (view only, never captured into assets)
   to read roof forms and heights where OSM has no tags.
8. **Write the "what the scene must show" check.** The card generates a first version from the data.
   Correct it with what the photos show.

## 5. Licence notes by source

| Source | Licence | Use in this project |
| --- | --- | --- |
| OpenStreetMap (Overpass) | ODbL 1.0 | Derived data committed with attribution |
| AWS Terrain Tiles | Mixed open sources ([attribution](https://github.com/tilezen/joerd/blob/master/docs/attribution.md)) | Ground heights for the visibility estimate only |
| Wikimedia Commons | Per file (CC BY, CC BY-SA, CC0, PD) | Links; reference only |
| Wikidata | CC0 | Category and image lookup |
| Panoramax | Per picture, mostly CC BY-SA 4.0 | Links; reference only |
| Mapillary | CC BY-SA 4.0 | Links; reference only |
| KartaView | CC BY-SA 4.0 | Links; reference only |
| YouTube and other video | Standard licence of the uploader | Links with timestamps only |
| Sketchfab, Polycam, Luma, SuperSplat | Per model (often view-only) | Links; CC models may be studied, not shipped unless the licence and budget allow |
| Google Earth 3D | Google terms (view only) | Looking only, no capture |
| City LOD2 / national 3D data | See `tools/station-refs/catalog/open-3d.json` | Geometry may be derived from where the licence says so |
