# Brief: a window seat on the lake side

**State:** on hold, ready to start. Written on 2026-12-23 at v2.4.278. One PR. Method: [`area-design`](../../../.agents/skills/area-design/SKILL.md). Interior parts: [`rolling-stock-craft`](../../../.agents/skills/rolling-stock-craft/SKILL.md). Line: [Zürich card](zurich-hb.md).

## Goal

The owner decided: the lounge car gets a window seat on the lake side, and a **new ride from Zürich starts in it**. From Zürich to Sargans the lake is on the left of the train. Today the default window seat looks to the right, so the best 60 km of the ride pass behind the rider. Everyone with an older save keeps the seat that they had. All other rides start as today.

## Present state

- [`loungeSeats.ts`](../../../src/train-interior/loungeSeats.ts) has four seats: two at the window (`x: 1`) and two at the aisle (`x: -0.5`). The seat is saved as its **index** in this list ([`cabinState.ts`](../../../src/train-interior/cabinState.ts), key `chill-window:car-interiors:v1`).
- The armchairs on the other side are already there, at `x: -1.10`. [`CarriageBuilder.ts`](../../../src/train/CarriageBuilder.ts) (`loungeSeats`) places them, but they are not seats.
- That code asks `x > 0` for "window seat" and calls that side `left`. The name belongs to the car, not to the view: at the start in Zürich this seat looks to the right.
- **Look here:** 18,900 m, left window. Open lake, a dark red wooden fence, hills behind.

## Steps

1. Add two seats at the **end** of `LOUNGE_SEATS`: `x: -1.10`, facing both ways, label "Window · lake side" or shorter. The end of the list keeps old indexes.
2. Mirror the pose: eye, look, look limits. Replace `x > 0` by a real test for a window seat. [`CameraRig.ts`](../../../src/camera/CameraRig.ts) treats `side === 'left'` in a special way on a narrow screen: the new seat needs the same.
3. Check the near things of the new seat: table, lamp, curtain, switch, reflection in the glass, armrest in the view.
4. Check each way to choose a seat: click on the chair, picker, keyboard, touch. The picker now has six entries.
5. Set the start seat. A new ride from Zürich (first visit, or Zürich chosen at the entry screen or in the atlas) starts in the forward seat on the lake side. A continued ride reads the saved index.
6. The train changes direction on the way. The rider keeps the same **chair**; only the words "Forward" and "Backward" change. Test it at one reversal.
7. Judge the left side from the new seat at 0.2, 3, 5.3, 7.6, 11, 20, 35, 50, 65 and 81 km. List the faults by share of the picture. Fix only small ones. Report the rest.

## Limits

Full detail in the player's train. No new texture. Steady 45 fps. No new control on the screen except the two entries in the seat picker. Sound off while you test.

## Necessary tests

| Test | How |
| --- | --- |
| Unit tests | `cabinJourney.test.ts`, `viewpointProfiles.test.ts`. New: an old save with index 0 to 3 keeps its chair; a new ride from Zürich starts on the lake side; a new ride from Basel does not |
| Pictures from the seat | The ten places above, same date and hour, left against right |
| Frame rate, moving train | 5.3, 20 and 65 km from the new seat. It sees more water than the old one |
| Night and tunnel | Once at 3 km and at 7 km: the glass reflects the room |
| Full `verify:release` | Once, before the PR |

Not necessary: other stations, three dates, the scorer.

## Done means

A new ride from Zürich shows the lake without a click. An old save opens in its old chair. The PR lists the faults that are still on the left side.

## Known traps

- Do not insert a seat in the middle of the list: each saved seat would move.
- The left side was judged only with cameras outside the car. At 10 to 15 km a row of houses stands between the train and the lake; that is real.
- The Au peninsula at 20 to 22 km has no village, because the bend of the game is not the bend of the map.
- Seen from above at 12 km, two water surfaces meet in a straight line. Look if the seat shows it.
- A walk out of the car and back must not reset the seat.

## Open questions for the owner

1. A rider who chose another seat on an earlier ride starts a **new** ride from Zürich. The brief says: lake side. Correct?
2. Does the ride from Innsbruck to Salzburg need a preferred side too? Until an answer: no.
