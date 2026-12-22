import * as THREE from 'three/webgpu'
import { describe, expect, it } from 'vitest'
import { PAINT_LIFT_ATTRIBUTE, ensurePaintLiftAttribute } from '../train-exterior/PassingTrainLivery'

describe('Runtime polish debt regressions', () => {
  describe('authored paint attribute compatibility', () => {

    it('ensurePaintLiftAttribute zero-fills missing _paintlift while preserving authored swoosh values', () => {
      const plain = new THREE.BoxGeometry(1, 1, 1)
      ensurePaintLiftAttribute(plain)
      const attr = plain.getAttribute(PAINT_LIFT_ATTRIBUTE)
      expect(attr).toBeDefined()
      expect(attr.itemSize).toBe(1)
      expect(attr.count).toBe(plain.getAttribute('position').count)
      expect(Array.from(attr.array).every((v) => v === 0)).toBe(true)

      const authored = new THREE.BufferGeometry()
      authored.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 1, 1], 3))
      authored.setAttribute(PAINT_LIFT_ATTRIBUTE, new THREE.Float32BufferAttribute([0.25, 0.75], 1))
      ensurePaintLiftAttribute(authored)
      expect(Array.from(authored.getAttribute(PAINT_LIFT_ATTRIBUTE).array)).toEqual([0.25, 0.75])

      plain.dispose()
      authored.dispose()
    })
  })

})
