import { execFileSync } from 'node:child_process'

execFileSync(process.execPath, ['tools/asset-studio/build-station-hero.mjs', '--only', 'boston-south'], {
  stdio: 'inherit'
})
