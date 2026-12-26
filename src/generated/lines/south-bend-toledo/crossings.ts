// Staging crossings file for south-bend-toledo pending USGS 3DEP 1 m LiDAR tile fetch (tnmaccess timeout during prep).
// Re-run `uv run tools/station-refs/legcrossings.py south-bend-toledo ...` once 3DEP tiles are listed before unlocking the leg.
export const CROSSINGS = {
  firstM: 0, alongM: 0.5, sideM: 0.5, heightM: 0.1, halfM: 0.25,
  data: '',
  piers: [],
  legs: [],
  yards: [],
  mouths: []
} as const
