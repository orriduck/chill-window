// Run the existing foundry in a private output tree. A closed hall must never be
// paired with the ordinary through line, even briefly during local development.
import { copyFileSync, mkdirSync, mkdtempSync, symlinkSync, rmSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'

mkdirSync('.cache', { recursive: true })
const work = mkdtempSync(resolve('.cache/boston-fold-'))
const tools = resolve(work, 'tools/asset-studio')
mkdirSync(tools, { recursive: true })
symlinkSync(resolve('tools/asset-studio/blender'), resolve(tools, 'blender'), 'dir')
const builder = resolve(tools, 'build-station-hero.mjs')
copyFileSync('tools/asset-studio/build-station-hero.mjs', builder)
const section = resolve('tools/station-refs/boston-entry/track4.json')
try {
  execFileSync(process.execPath, [builder, '--only', 'boston-south'], {
    stdio: 'inherit', env: { ...process.env, CW_BOSTON_FOLD_FIXTURE: section }
  })
  copyFileSync(resolve(work, 'public/stations/boston-south.hero.glb'), 'src/world/boston/boston-terminal.glb')
} finally {
  rmSync(work, {recursive: true, force: true})
}
