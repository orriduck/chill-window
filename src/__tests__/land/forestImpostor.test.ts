import { expect, it } from 'vitest'
import { BufferGeometry, Float32BufferAttribute, IndirectStorageBufferAttribute } from 'three/webgpu'
import { impostorHalfWidth, simplifyImpostorCard } from '../../world/treejs/TreeJsForestLayer'

it('keeps the widest branch inside the trimmed card at every viewing angle', () => {
  const center = [5, 10, -4]
  const trunk = new Float32Array([5, 0, -4, 5, 20, -4])
  const leaves = new Float32Array([8, 7, 0, 4, 18, -5])
  const width = impostorHalfWidth(center, 10, [trunk, leaves])
  expect(width).toBeLessThan(0.65)
  for (let a = 0; a < 2 * Math.PI; a += Math.PI / 72) {
    expect(Math.abs(3 * Math.cos(a) + 4 * Math.sin(a))).toBeLessThan(10 * width)
  }
})

it('draws the full impostor silhouette with two triangles and preserves adjacent indirect draws', () => {
  const card = new BufferGeometry()
  const positions: number[] = [], indices: number[] = []
  for (let row = 0; row <= 4; row++) {
    const y = row / 2 - 1, i = 2 * row
    positions.push(-1, y, 0, 1, y, 0)
    if (row < 4) indices.push(i, i + 1, i + 3, i, i + 3, i + 2)
  }
  const commands = new Uint32Array([240, 3, 0, 0, 0, 24, 217, 0, 0, 0])
  card.setAttribute('position', new Float32BufferAttribute(positions, 3))
  card.setIndex(indices)
  card.setIndirect(new IndirectStorageBufferAttribute(commands, 1), 5 * commands.BYTES_PER_ELEMENT)
  simplifyImpostorCard(card)
  expect([...commands]).toEqual([240, 3, 0, 0, 0, 6, 217, 0, 0, 0])
  const p = card.getAttribute('position')
  let area = 0
  for (let i = 0; i < commands[5]; i += 3) {
    const [a, b, c] = card.index!.array.slice(i, i + 3)
    area += ((p.getX(b) - p.getX(a)) * (p.getY(c) - p.getY(a)) - (p.getY(b) - p.getY(a)) * (p.getX(c) - p.getX(a))) / 2
  }
  expect(area).toBe(4)
  card.dispose()
})
