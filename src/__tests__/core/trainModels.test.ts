import { readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ASSET_MANIFEST, BOOT_MODEL_KEYS, regionModelKeys } from '../../core/Assets'
import { stripAssetQuery } from '../../core/assetVersion'
import { TRAIN_MODEL_LIST } from '../../rolling-stock'
import { getTrainModelSpec, trainModelKeys } from '../../rolling-stock/TrainModelRegistry'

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

  it('keeps non-boot train cabins and regional models out of BOOT_MODEL_KEYS while wiring on-demand loaders', () => {
    for (const lazyKey of ['cr200j-wy', 'cr200j-we', 'hokkaido-house-flat', 'hokkaido-house-gable'] as const) {
      expect(BOOT_MODEL_KEYS).not.toContain(lazyKey)
    }
    for (const id of ['cr220j-fuxing', 'cr400bf-fuxing'] as const) {
      const keys = trainModelKeys(getTrainModelSpec(id))
      expect(keys).toContain('cr200j-wy')
      expect(keys).toContain('cr200j-we')
    }
    expect(regionModelKeys('hokkaido').sort()).toEqual(['hokkaido-house-flat', 'hokkaido-house-gable'])
  })
})
