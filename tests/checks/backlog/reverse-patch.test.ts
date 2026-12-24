import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { reversePatchForCard, writeReversePatchToCard } from '../../../tools/backlog/reverse-patch.ts'
import { redGreenEvidence } from '../../../tools/backlog/card.ts'
import { tempRoot, write } from '../../helpers/paths.ts'

function git(cwd: string, args: readonly string[]): string {
  return execFileSync('git', ['-c', 'user.name=test', '-c', 'user.email=test@example.com', ...args], { cwd, encoding: 'utf8' })
}

function cardText(): string {
  return `---
status: 已落修
opened: 2026-12-21
severity: P1
source: contract
fix: 2026-12-21-fix-a
family: none
---

# BUG-001: guard

## 修好判据

- 永久回归: \`tests/lib/guard.spec.ts\` :: the guard stays on
`
}

function repo(): string {
  const root = tempRoot()
  git(root, ['init', '-q'])
  write(root, 'tools/guard.ts', 'export const guard = true\n')
  write(root, 'tools/other.ts', 'export const other = 1\n')
  write(root, '_backlog/bugs/BUG-001-guard.md', cardText())
  git(root, ['add', '-A'])
  git(root, ['commit', '-q', '-m', 'base'])
  write(root, 'tools/guard.ts', 'export const guard = false\n')
  write(root, 'tools/other.ts', 'export const other = 2\n')
  write(root, 'openspec/changes/2026-12-21-fix-a/.openspec.yaml', 'schema: bizsim\nskip_specs: true\n')
  write(root, 'openspec/changes/2026-12-21-fix-a/tasks.md', `# Tasks

## Delivery Record

- 影响面: \`tools/guard.ts\`
`)
  git(root, ['add', '-A'])
  git(root, ['commit', '-q', '-m', 'fix'])
  return root
}

test('reverse-patch generates a git-apply-checked reverse diff for the card fix', () => {
  const root = repo()
  const result = reversePatchForCard(root, 'BUG-001-guard')
  assert.equal(result.change, '2026-12-21-fix-a')
  assert.deepEqual(result.files, ['tools/guard.ts'])
  assert.match(result.patch, /-export const guard = false/)
  assert.match(result.patch, /\+export const guard = true/)
  assert.doesNotMatch(result.patch, /other\.ts/, 'the change 影响面 path filter keeps the other file out')
  assert.match(result.patch, /^diff --git/m)

  const patchFile = path.join(root, 'reverse.patch')
  fs.writeFileSync(patchFile, result.patch)
  git(root, ['apply', patchFile])
  assert.equal(fs.readFileSync(path.join(root, 'tools/guard.ts'), 'utf8'), 'export const guard = true\n')
})

test('reverse-patch honours --path narrowing and refuses a patch that does not apply', () => {
  const root = repo()
  const other = reversePatchForCard(root, 'BUG-001-guard', { paths: ['tools/other.ts'] })
  assert.deepEqual(other.files, ['tools/other.ts'])
  assert.match(other.patch, /-export const other = 2/)
  assert.doesNotMatch(other.patch, /guard\.ts/)

  write(root, 'tools/guard.ts', 'export const guard = "dirty"\n')
  assert.throws(() => reversePatchForCard(root, 'BUG-001-guard'), /git apply --check|does not apply/)
})

test('reverse-patch fails when the card has no fix change or the change has no paths', () => {
  const root = repo()
  assert.throws(() => reversePatchForCard(root, 'BUG-404-missing'), /card not found/)
  write(root, 'openspec/changes/2026-12-21-fix-a/tasks.md', '# Tasks\n')
  assert.throws(() => reversePatchForCard(root, 'BUG-001-guard'), /no paths/)
})

test('reverse-patch works for an archived change and excludes the permanent-regression file by default', () => {
  const root = repo()
  write(root, 'tests/lib/guard.spec.ts', 'test("the guard stays on", () => {})\n')
  write(root, 'openspec/changes/2026-12-21-fix-a/tasks.md', `# Tasks

## Delivery Record

- 影响面: \`tools/guard.ts\`, \`tests/lib/guard.spec.ts\`
`)
  git(root, ['add', '-A'])
  git(root, ['commit', '-q', '-m', 'regression'])
  fs.mkdirSync(path.join(root, 'openspec/changes/archive'), { recursive: true })
  git(root, ['mv', 'openspec/changes/2026-12-21-fix-a', 'openspec/changes/archive/2026-12-21-fix-a'])
  git(root, ['commit', '-q', '-m', 'archive'])
  write(root, 'tools/later.ts', 'export const later = 1\n')
  write(root, 'openspec/changes/archive/2026-12-21-fix-a/tasks.md', `# Tasks

## Delivery Record

- 影响面: \`tools/guard.ts\`, \`tests/lib/guard.spec.ts\`, \`tools/later.ts\`
`)
  git(root, ['add', '-A'])
  git(root, ['commit', '-q', '-m', 'after archive'])

  const result = reversePatchForCard(root, 'BUG-001-guard')
  assert.equal(result.change, '2026-12-21-fix-a')
  assert.ok(result.files.includes('tools/guard.ts'))
  assert.ok(result.files.includes('tools/later.ts'), 'the 影响面 paths come from the current archived change dir')
  assert.equal(result.files.includes('tests/lib/guard.spec.ts'), false, 'test paths stay out of the default patch')
  assert.doesNotMatch(result.patch, /guard\.spec\.ts/)
  assert.doesNotMatch(result.patch, /later\.ts/, 'the archived end ref keeps post-archive commits out')
  assert.match(result.patch, /guard = false/)
})

test('reverse-patch handles a change created and archived in the same commit', () => {
  const root = tempRoot()
  git(root, ['init', '-q'])
  write(root, 'tools/guard.ts', 'export const guard = true\n')
  write(root, '_backlog/bugs/BUG-001-guard.md', cardText().replace('fix: 2026-12-21-fix-a', 'fix: 2026-12-21-fix-b'))
  git(root, ['add', '-A'])
  git(root, ['commit', '-q', '-m', 'base'])
  write(root, 'tools/guard.ts', 'export const guard = false\n')
  write(root, 'openspec/changes/archive/2026-12-21-fix-b/.openspec.yaml', 'schema: bizsim\nskip_specs: true\n')
  write(root, 'openspec/changes/archive/2026-12-21-fix-b/tasks.md', '# Tasks\n\n## Delivery Record\n\n- 影响面: `tools/guard.ts`\n')
  git(root, ['add', '-A'])
  git(root, ['commit', '-q', '-m', 'fix and archive'])

  const result = reversePatchForCard(root, 'BUG-001-guard')
  assert.match(result.patch, /-export const guard = false/)
  assert.match(result.patch, /\+export const guard = true/)
})

test('reverse-patch finds the pre-archive path of a date-less archived change id', () => {
  const root = tempRoot()
  git(root, ['init', '-q'])
  write(root, 'tools/guard.ts', 'export const guard = true\n')
  write(root, '_backlog/bugs/BUG-001-guard.md', cardText().replace('fix: 2026-12-21-fix-a', 'fix: fix-c'))
  git(root, ['add', '-A'])
  git(root, ['commit', '-q', '-m', 'base'])
  write(root, 'tools/guard.ts', 'export const guard = false\n')
  write(root, 'openspec/changes/fix-c/.openspec.yaml', 'schema: bizsim\nskip_specs: true\n')
  write(root, 'openspec/changes/fix-c/tasks.md', '# Tasks\n\n## Delivery Record\n\n- 影响面: `tools/guard.ts`\n')
  git(root, ['add', '-A'])
  git(root, ['commit', '-q', '-m', 'fix'])
  fs.mkdirSync(path.join(root, 'openspec/changes/archive'), { recursive: true })
  git(root, ['mv', 'openspec/changes/fix-c', 'openspec/changes/archive/2026-12-21-fix-c'])
  git(root, ['commit', '-q', '-m', 'archive'])

  const result = reversePatchForCard(root, 'BUG-001-guard')
  assert.equal(result.change, 'fix-c')
  assert.match(result.patch, /-export const guard = false/)
  assert.match(result.patch, /\+export const guard = true/)
})

test('reverse-patch --write replaces the live card fence; prove-red still reads that static fence; archived cards stay frozen', () => {
  const root = repo()
  const stale = `---
status: 已落修
opened: 2026-12-21
severity: P1
source: contract
fix: 2026-12-21-fix-a
family: none
---

# BUG-001: guard

## 修好判据

- 永久回归: \`tests/lib/guard.spec.ts\` :: the guard stays on

## 红绿证据

- 先红: stale
- 后绿: stale
- 变异: \`pnpm backlog:prove-red BUG-001-guard\`

\`\`\`diff
--- a/tools/guard.ts
+++ b/tools/guard.ts
@@ -1 +1 @@
-export const guard = "stale"
+export const guard = true
\`\`\`
`
  write(root, '_backlog/bugs/BUG-001-guard.md', stale)
  git(root, ['add', '-A'])
  git(root, ['commit', '-q', '-m', 'stale fence'])

  const written = writeReversePatchToCard(root, 'BUG-001-guard')
  const live = fs.readFileSync(path.join(root, '_backlog/bugs/BUG-001-guard.md'), 'utf8')
  const evidence = redGreenEvidence(live)
  assert.ok(evidence)
  assert.equal(evidence.patch.replace(/\n+$/, ''), written.patch.replace(/\n+$/, ''))
  assert.match(evidence.patch, /-export const guard = false/)
  assert.doesNotMatch(evidence.patch, /stale/)

  fs.mkdirSync(path.join(root, '_backlog/_archive/bugs'), { recursive: true })
  fs.renameSync(
    path.join(root, '_backlog/bugs/BUG-001-guard.md'),
    path.join(root, '_backlog/_archive/bugs/BUG-001-guard.md'),
  )
  assert.throws(() => writeReversePatchToCard(root, 'BUG-001-guard'), /archiv/i)
  const frozen = fs.readFileSync(path.join(root, '_backlog/_archive/bugs/BUG-001-guard.md'), 'utf8')
  assert.equal(redGreenEvidence(frozen)?.patch.replace(/\n+$/, ''), written.patch.replace(/\n+$/, ''))
})
