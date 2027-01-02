/** Bake the two #611 Blender kits. Each GLB is independently streamable. */
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS, EXTTextureWebP } from '@gltf-transform/extensions'
import { dedup, meshopt, prune, weld } from '@gltf-transform/functions'
import { MeshoptEncoder } from 'meshoptimizer'
import sharp from 'sharp'

// Square map resolution and physical repeat in metres. Ceramic UVs span one tessera.
const finishes = {
  Formwork: [384, 4], Paving: [320, 3], Concourse: [384, 4], Platform: [480, 6], Roadbed: [128, 1],
  CoastalEnamel: [512, 2], Larch: [256, 1], Snow: [384, 3], Ceramic: [128, 1],
  Weave: [128, 0.125], Alloy: [128, 0.5], Paint: [128, 1], Glass: [128, 2]
}
const clamp = x => Math.max(0, Math.min(1, x))
const edge = x => Math.abs(x - Math.round(x))
const wave = x => Math.sin(2 * Math.PI * x)
const mix = (a, b, t) => a + (b - a) * t
const smooth = t => t * t * (3 - 2 * t)

// Periodic value noise, including anisotropic fields for grain and runoff.
function noise(u, v, w, h = w) {
  const x = Math.floor(u * w), y = Math.floor(v * h)
  function sample(i, j) {
    let n = Math.imul(i % w + 17, 374761393) + Math.imul(j % h + 31, 668265263)
    n = Math.imul(n ^ (n >>> 13), 1274126177)
    return (n ^ (n >>> 16)) / 2147483648
  }
  const t = smooth(u * w - x)
  return mix(mix(sample(x, y), sample(x + 1, y), t), mix(sample(x, y + 1), sample(x + 1, y + 1), t), smooth(v * h - y))
}

// Return sRGB reflectance multipliers, linear roughness and height in texel units.
function surface(kind, u, v, size) {
  const grit = noise(u, v, size), clouds = noise(u, v, 5), patch = noise(u, v, 21)
  const wash = noise(u, v, 64, 3) * 0.65 + noise(u, v, 11, 2) * 0.35
  const grey = (c, rough, h) => [c, c, c, rough, h]
  switch (kind) {
    case 'Formwork': {
      const joint = clamp(1 - Math.min(edge(4 * u), edge(2 * v) * 2) * 72)
      const tie = clamp(2.7 - Math.hypot(edge(8 * u + 0.5), edge(4 * v + 0.5) * 2) * 64)
      const stain = Math.max(0, wash + 0.45 * clouds)
      const c = 0.884 + 0.055 * clouds + 0.046 * patch + 0.09 * grit - 0.215 * stain - 0.21 * joint - 0.24 * tie
      return [c, c + 0.012, c + 0.02, 0.79 - 0.32 * stain + grit * 0.11, grit * 0.16 - joint * 0.44 - tie * 0.85]
    }
    case 'Concourse': {
      // Customs slabs already have modelled joints. Keep wear broad and dry indoors.
      const worn = 0.5 + 0.3 * noise(u, v, 4, 16) + 0.2 * patch
      return grey(0.94 + 0.08 * grit - 0.045 * worn, 0.72 - 0.13 * worn + grit * 0.06, grit * 0.15)
    }
    case 'Platform':
    case 'Paving': {
      const count = kind === 'Platform' ? 10 : 5
      const seam = clamp(1 - Math.min(edge(count * u), edge(count * v)) * 68)
      const wet = kind === 'Platform'
        ? 0.68 * smooth(clamp(noise(u, v, 12, 7) + 0.49 * patch + 0.31 * clouds + 0.08))
        : smooth(clamp(2 * clouds + patch * 0.58 - 0.14))
      return grey(0.91 + 0.12 * grit + 0.035 * patch - 0.13 * wet - 0.32 * seam,
        0.79 - 0.5 * wet + grit * 0.09, grit * (0.21 - 0.16 * wet) - seam * 0.68)
    }
    case 'CoastalEnamel': {
      const rib = clamp(1 - edge(u * 8) * 16)
      const stud = clamp(2 - 75 * Math.hypot(edge(u * 8 + 0.12), edge(v * 4) * 2))
      const c = 0.94 - 0.07 * wash - 0.08 * rib - 0.17 * stud + 0.033 * grit
      return grey(c, 0.36 + 0.11 * wash + 0.05 * grit, 1.15 * rib + 0.65 * stud + 0.03 * grit)
    }
    case 'Larch': {
      const grain = wave(48 * u + 1.6 * noise(u, v, 6, 2) + wash)
      const c = 0.88 + 0.082 * grain + 0.13 * wash + 0.04 * grit - 0.23 * clamp(1 - edge(8 * u) * 30)
      return [c, c - 0.028, c - 0.06, 0.56 + grain * 0.09, 0.14 * grain + 0.05 * grit]
    }
    case 'Snow': {
      const drift = noise(u, v, 4, 32) + noise(u, v, 13, 90) * 0.35
      const trough = clamp(0.34 - drift * 0.42 - clouds * 0.21)
      const c = 1 - 0.2 * trough + 0.05 * grit
      return [c, c + 0.07 * trough, c + 0.15 * trough, grit > 0.85 ? 0.19 : 0.78 + grit * 0.15,
        0.64 * drift + 0.18 * grit]
    }
    case 'Ceramic': {
      const d = Math.min(edge(u), edge(v)) * size
      const grout = clamp(2.35 - d)
      const roll = smooth(clamp((d - 1) / 5))
      return grey(0.977 - 0.32 * grout + 0.014 * clouds, 0.12 + 0.73 * grout + 0.05 * clouds,
        2.45 * roll + 0.26 * clouds + 0.03 * patch + 0.19 * grit * grout)
    }
    case 'Weave': {
      const thread = wave(32 * u) * wave(32 * v)
      return grey(0.94 + 0.054 * thread, 0.79 + thread * 0.12, thread * 0.21)
    }
    case 'Alloy': {
      const brush = noise(u, v, 3, size)
      return grey(0.955 + 0.038 * brush, 0.42 + 0.085 * brush, 0.048 * brush)
    }
    case 'Glass':
      return grey(0.99 - 0.02 * wash, 0.105 + 0.08 * wash, 0.014 * clouds)
    case 'Paint':
      return grey(0.945 + 0.045 * grit + 0.035 * wash, 0.43 + 0.12 * wash + grit * 0.08, grit * 0.065)
    case 'Roadbed':
      return grey(0.81 + 0.13 * clouds + 0.18 * grit, 0.79 + 0.16 * patch, grit * 0.32 + 0.17 * patch)
  }
}

async function bake(kind) {
  const [size] = finishes[kind]
  const color = Buffer.alloc(size * size * 3), normal = Buffer.alloc(color.length), rough = Buffer.alloc(color.length)
  const height = new Float32Array(size * size)
  const byte = v => Math.round(clamp(v) * 255)
  for (let i = 0; i < height.length; i++) {
    const [r, g, b, roughness, z] = surface(kind, (i % size + 0.5) / size, (Math.floor(i / size) + 0.5) / size, size)
    color.set([byte(r), byte(g), byte(b)], 3 * i)
    // G is roughness. Keep B white for finishes with a nonzero metallic factor.
    const value = byte(roughness)
    rough.set([value, value, ['CoastalEnamel', 'Paint', 'Alloy'].includes(kind) ? 255 : value], 3 * i)
    height[i] = z
  }
  const at = (x, y) => height[((y + size) % size) * size + (x + size) % size]
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = at(x - 1, y) - at(x + 1, y), dy = at(x, y + 1) - at(x, y - 1)
      const len = Math.hypot(dx, dy, 2)
      normal.set([dx, dy, 2].map(c => byte(0.5 + 0.5 * c / len)), (y * size + x) * 3)
    }
  }
  const encode = (data, quality) => sharp(data, { raw: { width: size, height: size, channels: 3 } })
    .webp({ quality, effort: 6, smartSubsample: true }).toBuffer()
  return Promise.all([encode(color, 80), encode(rough, 72), encode(normal, 84)])
}

function finishFor(mesh, material) {
  // Preserve vertex colour on small hardware, lettering and loose armour stone.
  if (material === 'Paint' && !/BoxGirder|IceCollars|WindParapets|FanStays|InspectionHalls|PassportControl|OutboundMesh/.test(mesh)) return null
  if (mesh === 'SeatingAndLights' || mesh === 'BaysAndCrossing') return null
  if (/Drifts|Banks/.test(mesh)) return 'Snow'
  if (/StationPiles|TwinPiles/.test(mesh)) return 'Formwork'
  if (/Platforms|TactileGuidance/.test(mesh) && material === 'Mineral') return 'Platform'
  if (mesh === 'BorderPlatforms' && material === 'Paving') return 'Concourse'
  if (mesh === 'ParkingPad') return 'Roadbed'
  if (material === 'Mineral') return 'Formwork'
  if (material === 'InsulatedGlass' || material === 'Curtain') return 'Glass'
  if (material === 'PowderCoat') return /HeatingPlant|StepFreeAccess|IceParapets|WaitingShelters/.test(mesh) ? 'Alloy' : null
  return Object.hasOwn(finishes, material) ? material : null
}

const baked = new Map()
export async function bakePolarKit(input, output) {
  await MeshoptEncoder.ready
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder })
  const doc = await io.read(input)
  doc.createExtension(EXTTextureWebP).setRequired(true)
  const maps = new Map(), materials = new Map()
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const tint = prim.getAttribute('COLOR_1')
      if (tint) prim.setAttribute('COLOR_0', tint).setAttribute('COLOR_1', null)
      const original = prim.getMaterial(), name = original.getName()
      const kind = finishFor(mesh.getName(), name)
      if (!kind) {
        prim.setAttribute('TEXCOORD_0', null)
        continue
      }
      if (!maps.has(kind)) {
        if (!baked.has(kind)) baked.set(kind, await bake(kind))
        maps.set(kind, baked.get(kind).map((bytes, i) => doc.createTexture(kind + ['Color', 'MR', 'Normal'][i])
          .setMimeType('image/webp').setImage(bytes)))
      }
      const key = name + '/' + kind
      if (!materials.has(key)) {
        const [color, rough, normal] = maps.get(kind)
        const mat = original.clone().setBaseColorTexture(color).setNormalTexture(normal)
          .setMetallicRoughnessTexture(rough).setRoughnessFactor(1)
        if (name === 'InsulatedGlass') mat.setEmissiveFactor([0.046, 0.024, 0.008]).setMetallicFactor(0)
        if (kind === 'Alloy') mat.setMetallicFactor(0.72)
        materials.set(key, mat)
      }
      prim.setMaterial(materials.get(key))
      const uv = prim.getAttribute('TEXCOORD_0').getArray()
      for (let i = 0; i < uv.length; i++) uv[i] = Math.round(uv[i] * 512 / finishes[kind][1]) / 512
    }
  }
  await doc.transform(dedup(), prune(), weld(), meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 16 }))
  await io.write(output, doc)
}
