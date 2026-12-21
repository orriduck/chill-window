# Ordinary build comparison

The top image is the corrected railway base `beb260fb`. The bottom image is the ART build `6a5ca105`. Each reads its own production pack index. The native window camera has a small sway difference between visits. These pairs compare the same seat, offset, time, projection and climate. Use them for visual inspection only.

| View | What to inspect |
| --- | --- |
| [Innsbruck +180 m](frontage-180.webp) | A planted margin on the far side of the apron, different apartment floor counts and solid wall returns. The near trackside apron remains wide. |
| [Innsbruck +300 m](frontage-300.webp) | Short paved frontage, edging and planted breaks by the crossing. Repeated bays remain on nearby walls. |
| [Sargans −180 m](control-sargans.webp) | Control station with no new frontage data and the same served pack. |

The [eight-view sequence](approach.webp) reads left to right. The first image follows boarding from the station list. Three images show an ordinary braking approach after a diagnostic reset to clear weather. Four more show the seat, head turn, exterior and return at +300 m after a second reset. The observed active buildings and near roads held their identities, local transforms and visibility over 762 approach frames. Six sampled near/far distance crossings were inside the camera frustum. The cabin can obscure that view.

The [method and replay](../../../../FRONTAGES.md) describe the evidence and the procedural choices. Across the 33-pack index, only the Innsbruck scene changed. Its GLB grew by 45,376 bytes and 8,519 triangles. Retaining the original grade under supported panels avoided quantised ground cracks. Some tiny cap faces collapse after compression. No road, tram or basal wall intersections were found in the inspected strip.

The accompanying [automated scorecard](scorecard.md) comes from the four near shots only. It retains the legacy incomplete result. There was no route sweep or separate judge panel in this task. The staged release guard passed 1,160 tests with two todo. The scorecard does not measure those tests, the separate desktop frame sample or physical devices.
