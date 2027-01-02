import { PointLight, PointLightNode, SpotLight, SpotLightNode, type Node } from 'three/webgpu'
import { If, renderGroup, uniform } from 'three/tsl'

type Lamp = PointLight | SpotLight
type Builder = Parameters<PointLightNode['setup']>[0]
type Frame = Parameters<PointLightNode['update']>[0]

const NO_CUTOFF_M2 = 1e12

/** Square of the distance a lamp lights, in m²; 0 while it is off. */
export const lampReachM2 = (lamp: Pick<Lamp, 'intensity' | 'distance'>): number =>
  lamp.intensity <= 0 ? 0 : lamp.distance > 0 ? lamp.distance ** 2 : NO_CUTOFF_M2

function within(node: PointLightNode | SpotLightNode, reachM2: Node<'float'>, builder: Builder, light: () => void): void {
  const toLamp = node.getLightVector(builder) as Node<'vec3'>
  If(toLamp.dot(toLamp).lessThan(reachM2), light)
}

class ReachPointLightNode extends PointLightNode {
  private readonly reachM2 = uniform(0).setGroup(renderGroup)

  setup(builder: Builder): undefined {
    within(this, this.reachM2, builder, () => { super.setup(builder) })
  }

  update(frame: Frame): undefined {
    super.update(frame)
    this.reachM2.value = lampReachM2(this.light as PointLight)
  }
}

class ReachSpotLightNode extends SpotLightNode {
  private readonly reachM2 = uniform(0).setGroup(renderGroup)

  setup(builder: Builder): undefined {
    within(this, this.reachM2, builder, () => { super.setup(builder) })
  }

  update(frame: Frame): undefined {
    super.update(frame)
    this.reachM2.value = lampReachM2(this.light as SpotLight)
  }
}

interface LampClass { registerNode(node: unknown): void }

/** A pixel pays only for the lamps that reach it. The picture is the same as with three's own nodes. */
export function useReachLights(): void {
  ;(PointLight as unknown as LampClass).registerNode(ReachPointLightNode)
  ;(SpotLight as unknown as LampClass).registerNode(ReachSpotLightNode)
}
