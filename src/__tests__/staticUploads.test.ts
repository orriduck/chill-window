import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const SRC = resolve(__dirname, '..')

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) return name === '__tests__' ? [] : sourceFiles(p)
    return /\.(ts|tsx)$/.test(name) ? [p] : []
  })
}

describe('GPU uploads', () => {
  it('uses no DynamicDrawUsage: three WebGPU re-uploads such buffers on every render', () => {
    const offenders = sourceFiles(SRC).filter((f) => readFileSync(f, 'utf8').includes('DynamicDrawUsage'))
    expect(offenders).toEqual([])
  })
})
