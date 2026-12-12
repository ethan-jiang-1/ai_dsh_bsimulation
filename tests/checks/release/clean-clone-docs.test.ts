import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { at } from '../../helpers/paths.ts'

const read = (rel: string): string => fs.readFileSync(at(rel), 'utf8')

test('the documented clean-clone sequence names build:pack before verify and matches CI', () => {
  const agents = read('AGENTS.md')
  const commandBlock = agents.slice(agents.indexOf('## Commands'), agents.indexOf('## Rules'))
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
  assert.match(cleanClone, /\| build pack \| `pnpm build:pack` \|/, 'the clean-clone table must show the build step')
  assert.match(
    cleanClone,
    /`pnpm install --frozen-lockfile` \+ `pnpm build:pack` \+ `pnpm verify`/,
    'the clean-clone prose must not claim verify before the pack build',
  )

  const ci = read('.github/workflows/release-canary.yml')
  const buildAt = ci.indexOf('pnpm build:pack')
  const verifyAt = ci.indexOf('pnpm verify --strict-warnings')
  assert.ok(buildAt >= 0, 'CI must build the pack')
  assert.ok(verifyAt > buildAt, 'CI must build the pack before the strict verify')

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
