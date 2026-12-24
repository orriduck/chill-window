import { readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ASSET_MANIFEST } from '../../core/Assets'
import { stripAssetQuery } from '../../core/assetVersion'
import { TRAIN_MODEL_LIST } from '../../rolling-stock'

/** A part of the Giruno interior, not a car. */
const PARTS = ['compartment-wall.glb']

describe('one model per train type', () => {
  it('has no second or unused train model file', () => {
    const used = new Set(PARTS)
    for (const { assetPack } of TRAIN_MODEL_LIST) {
      const { locomotiveModel, saloonModel, sleeperModel, deluxeModel, bistroModel } = assetPack
      for (const key of [locomotiveModel, saloonModel, sleeperModel, deluxeModel, bistroModel]) {
        used.add(stripAssetQuery(ASSET_MANIFEST[key].url).replace('/models/train/', ''))
      }
    }
    expect(readdirSync('public/models/train').sort()).toEqual([...used].sort())
  })
})
