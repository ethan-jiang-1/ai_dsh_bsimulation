import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { at } from '../../helpers/paths.ts'

const read = (rel: string): string => fs.readFileSync(at(rel), 'utf8')

test('the documented clean-clone sequence names vendor build, build:pack, and verify in order', () => {
  const agents = read('AGENTS.md')
  const commandBlock = agents.slice(agents.indexOf('## Commands'), agents.indexOf('## Rules'))
  assert.match(
    commandBlock,
    /pnpm vendor:build\s+#.*before .*verify/,
    'AGENTS.md must put pnpm vendor:build in the fresh-clone command block before verify',
  )
  assert.match(
    commandBlock,
    /pnpm build:pack\s+#.*before pnpm verify/,
    'AGENTS.md must put pnpm build:pack in the fresh-clone command block before verify',
  )

  const evaluation = read('docs/engineering/evaluation.md')
  const cleanClone = evaluation.slice(
    evaluation.indexOf('### Clean-clone baseline'),
    evaluation.indexOf('## Four inequalities'),
  )
  assert.match(cleanClone, /\| install \| `pnpm install --frozen-lockfile` \|/, 'the clean-clone table must show install')
  assert.match(
    cleanClone,
    /\| vendor deps \| `CI=true pnpm --dir vendor\/dsh install --frozen-lockfile --pm-on-fail=ignore` \|/,
    'the clean-clone table must install the vendor dependencies',
  )
  assert.match(
    cleanClone,
    /\| vendor build \| `bash tools\/dev\/vendor-build\.sh` \|/,
    'the clean-clone table must build the vendor artifacts before verify',
  )
  assert.match(cleanClone, /\| build pack \| `pnpm build:pack` \|/, 'the clean-clone table must show the pack build')
  assert.match(cleanClone, /\| verify \| `pnpm verify` \|/, 'the clean-clone table must show verify')

  const vendorAt = cleanClone.indexOf('vendor-build.sh')
  const packAt = cleanClone.indexOf('pnpm build:pack')
  const verifyAt = cleanClone.indexOf('| verify |')
  assert.ok(vendorAt >= 0 && packAt > vendorAt && verifyAt > packAt, 'the table must order vendor build, pack build, verify')

  const ci = read('.github/workflows/release-canary.yml')
  const ciVendorAt = ci.indexOf('bash tools/dev/vendor-build.sh')
  const ciPackAt = ci.indexOf('pnpm build:pack')
  const ciVerifyAt = ci.indexOf('pnpm verify --strict-warnings')
  assert.ok(ciVendorAt >= 0, 'CI must build the vendored DSH artifacts')
  assert.ok(ciPackAt > ciVendorAt, 'CI must build the pack after the vendor build')
  assert.ok(ciVerifyAt > ciPackAt, 'CI must verify after both builds')

  assert.match(
    read('tools/build/pack.ts'),
    /missing built artifact .*run pnpm build:pack/,
    'the missing-artifact error must name the command that fixes it',
  )
})

test('the shipped-input rule is mirrored in the pack README and phase contract', () => {
  assert.doesNotMatch(read('packages/bizsim-pack/README.md'), /`src\/`/, 'the shipped README must not offer src/ as package content')
  const phases = read('packages/bizsim-pack/scaffold/templates/run/reference/PHASES.md')
  assert.match(phases, /`lib\/` and `scripts\/`/, 'the phase contract must name installed code paths, not the repo-only src/')
})
