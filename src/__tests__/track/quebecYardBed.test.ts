import { expect, it } from 'vitest'
import tracks from './fixtures/quebecYardFork.json'
import { TrackNetwork } from '../../world/trackNetwork'
import { auditTrackNetwork } from '../../world/trackAudit'

it('joins the three sourced yard roads without overlapping ballast at their common toe', () => {
  const report = auditTrackNetwork(new TrackNetwork(structuredClone(tracks)), 1, n => Math.hypot(n.x, n.z) < 20)
  expect(report.steps).toEqual([])
})
