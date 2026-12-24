import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
// @ts-expect-error plain build script
import { packKitRows, unpackKitRows as unpackInNode } from '../../../tools/station-packs/kitRows.mjs'
import { unpackKitRows } from '../../world/stations/kitRows'

describe('pack kit rows', () => {
  it.each(['zurich-hb', 'boston-south', 'linz-hbf'])('restores every point of %s', (id) => {
    const kit = JSON.parse(readFileSync(`public/stations/${id}.json`, 'utf8'))
    const text = JSON.stringify(packKitRows(kit))
    expect(text.length).toBeLessThan(JSON.stringify(kit).length)
    expect(unpackInNode(JSON.parse(text))).toEqual(kit)
    expect(unpackKitRows(JSON.parse(text))).toEqual(kit)
    expect(unpackKitRows(structuredClone(kit))).toEqual(kit)
  })
})
