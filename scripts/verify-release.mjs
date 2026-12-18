import { spawnSync } from 'node:child_process'

const args = process.argv.slice(2)
const ci = args.includes('--ci') || process.env.CI === 'true'

const steps = [
  ['typecheck', 'npm', ['run', 'typecheck']],
  ['build', 'npm', ['run', 'build']],
  ['test', 'npm', ['test']],
  ['check:budgets', 'npm', ['run', 'check:budgets']],
  ['check:release', 'npm', ['run', 'check:release']],
  ['docs:check', 'npm', ['run', 'docs:check']],
  ['wrangler dry-run', 'npx', ['--yes', 'wrangler@4', 'deploy', '--dry-run'], 1]
]
if (!ci) {
  steps.push(['player baseline (WebGPU)', 'npm', ['run', 'verify:player']])
  steps.push(['visual, ground contact & FPS (WebGPU)', 'npm', ['run', 'verify:visual']])
  steps.push(['region shot pack & baselines (WebGPU)', 'npm', ['run', 'verify:regions']])
  steps.push(['fixed-view temporal stability (WebGPU)', 'npm', ['run', 'verify:stability']])
}

const results = []
for (const [name, cmd, cmdArgs, retries = 0] of steps) {
  console.log(`\n=== ${name} ===`)
  const t0 = Date.now()
  let r = spawnSync(cmd, cmdArgs, { stdio: 'inherit', env: process.env })
  for (let attempt = 0; r.status !== 0 && attempt < retries; attempt++) {
    console.log(`${name} exited ${r.status ?? r.signal}; retrying`)
    r = spawnSync(cmd, cmdArgs, { stdio: 'inherit', env: process.env })
  }
  const ok = r.status === 0
  if (!ok) console.log(`${name} exited ${r.status ?? r.signal}`)
  results.push({ name, ok, seconds: Math.round((Date.now() - t0) / 100) / 10 })
  if (!ok) break
}

console.log('\n=== Release guard summary ===')
for (const r of results) console.log(`[${r.ok ? 'PASS' : 'FAIL'}] ${r.name} (${r.seconds}s)`)
const skipped = steps.slice(results.length).map(([n]) => n)
if (skipped.length) console.log(`[SKIP] ${skipped.join(', ')}`)
if (ci) console.log('[SKIP] WebGPU player baseline, visual and region checks: run `npm run verify:release` locally before a release')

process.exit(results.every((r) => r.ok) && skipped.length === 0 ? 0 : 1)
