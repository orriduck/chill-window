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
    for (const spec of TRAIN_MODEL_LIST) {
      for (const key of trainModelKeys(spec)) {
        if (ASSET_MANIFEST[key].category !== 'train') continue
        used.add(stripAssetQuery(ASSET_MANIFEST[key].url).replace('/models/train/', ''))
      }
    }
    expect(readdirSync('public/models/train').sort()).toEqual([...used].sort())
  })

  it('keeps non-boot train cabins and regional models out of BOOT_MODEL_KEYS while wiring on-demand loaders', () => {
    for (const lazyKey of ['cr200j-wy', 'cr200j-we', 'hokkaido-house-flat', 'hokkaido-house-gable'] as const) {
      expect(BOOT_MODEL_KEYS).not.toContain(lazyKey)
    }
    expect(trainModelKeys(getTrainModelSpec('cr220j-fuxing'))).toEqual(expect.arrayContaining(['cr200j-wy', 'cr200j-we']))
    for (const [id, model] of [['jr285-sunrise', 'jr285'], ['crh2e-longitudinal', 'crh2e']] as const) {
      const keys = trainModelKeys(getTrainModelSpec(id))
      expect(keys.sort()).toEqual([model + '-bay', model + '-coach', model + '-power'])
      for (const key of keys) expect(BOOT_MODEL_KEYS).not.toContain(key)
    }
    expect(regionModelKeys('hokkaido').sort()).toEqual(['hokkaido-house-flat', 'hokkaido-house-gable'])
  })
})
