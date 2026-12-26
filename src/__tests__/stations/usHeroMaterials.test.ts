import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { BoxGeometry, Group, Mesh, MeshStandardMaterial, MeshStandardNodeMaterial } from 'three/webgpu'
import { StationManager } from '../../stations/StationBuilder'
import { WorldSpline } from '../../world/WorldSpline'

describe('US station hero finishes', () => {
  it('keeps the authored patina, masonry, paint and metal response when binding streamed heroes', () => {
    const finishes: Record<string, string[]> = {
      'albany-rensselaer': ['alb_copper'],
      rochester: ['roc_copper'],
      syracuse: ['syr_trim'],
      erie: ['erie_terra'],
      cleveland: ['cle_white_steel'],
      toledo: ['tol_vault_roof', 'tol_verdigris'],
      'south-bend': ['sb_aluminum', 'sb_buff_tan', 'sb_cmu_blue', 'sb_teal_seat', 'sb_white_trim']
    }
    const root = new Group()
    const geometry = new BoxGeometry()
    const sourceMats: MeshStandardMaterial[] = []
    for (const [station, keys] of Object.entries(finishes)) {
      const bytes = readFileSync(new URL(`../../../public/stations/${station}.hero.glb`, import.meta.url))
      const gltf = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString())
      for (const key of keys) {
        const pbr = gltf.materials.find((m: { name: string }) => m.name === key).pbrMetallicRoughness
        const src = new MeshStandardMaterial({
          name: key, roughness: pbr.roughnessFactor, metalness: pbr.metallicFactor
        })
        src.color.fromArray(pbr.baseColorFactor)
        sourceMats.push(src)
        root.add(new Mesh(geometry, src))
      }
    }
    // No station descriptor: exercise the material binding without DOM signs or PIDs.
    const release = new StationManager(new WorldSpline(), null).bindHeroStationGlb('us-material-test', root)
    const disposers = root.children.map((object, i) => {
      const mat = (object as Mesh).material as MeshStandardNodeMaterial
      const src = sourceMats[i]
      expect(mat).toBeInstanceOf(MeshStandardNodeMaterial)
      expect(mat).not.toBe(src)
      expect(mat.color.equals(src.color)).toBe(true)
      expect(mat.roughness).toBe(src.roughness)
      expect(mat.metalness).toBe(src.metalness)
      expect(mat.colorNode).toBeTruthy()
      expect(mat.roughnessNode).toBeTruthy()
      return vi.spyOn(mat, 'dispose')
    })
    release()
    for (const dispose of disposers) expect(dispose).toHaveBeenCalledOnce()
    geometry.dispose()
  })
})
