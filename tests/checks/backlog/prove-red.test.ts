import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import {
  firstFailure,
  matchesFailure,
  parseProveRedArgs,
  patchPaths,
  proveRed,
  proveRedBatch,
  selectRunner,
  touchesClientBundle,
  vitestCounts,
  writeProveRedMutation,
} from '../../../tools/backlog/prove-red.ts'
import { redGreenEvidence } from '../../../tools/backlog/card.ts'
import { isValidProveRedNote } from '../../../tools/openspec/archive-change.ts'
import { vendorSourcePlugin, vendorTypesToSource } from '../../../checks/test/vendor-source.ts'
import { ROOT, write } from '../../helpers/paths.ts'

interface ProveRedResult {
  ok: boolean
  test: { file: string }
  red: { status: number | null; first: string }
  green: { status: number | null }
}

const runProveRed = proveRed as (root: string, id: string, opts?: { keep?: boolean }) => ProveRedResult

const FENCED_PATCH = [
  '--- a/README.md',
  '+++ b/README.md',
  '@@ -1,3 +1,3 @@',
  ' ```sh',
  '-dsh --profile bizsim --dump-config',
  '+pnpm dsh --profile bizsim --dump-config',
  ' ```',
].join('\n')

const PATCH = [
  '--- a/guard.mjs',
  '+++ b/guard.mjs',
  '@@ -1 +1 @@',
  '-export const guard = true;',
  '+export const guard = false;',
].join('\n')

const DASH_TITLE = '--leading dash title bites'

test('a reverse patch that contains a fenced code line is read whole', () => {
  // A patch whose own content quotes a code fence must not end the card's block.
  const body = `## 红绿证据

- 先红: x
- 后绿: y
- 变异: pnpm backlog:prove-red bug-a

\`\`\`diff
${FENCED_PATCH}
\`\`\`

## 修复关联

\`checks/x.mjs\`
`
  const evidence = redGreenEvidence(body)
  assert.ok(evidence, 'the evidence block must parse')
  assert.ok(evidence.patch.includes('+pnpm dsh --profile bizsim --dump-config'), 'the patch must not truncate at the inner fence')

  // End to end: the extracted patch applies to a file that quotes a fence.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-fence-'))
  fs.writeFileSync(path.join(dir, 'README.md'), '```sh\ndsh --profile bizsim --dump-config\n```\n')
  execFileSync('git', ['init', '-q'], { cwd: dir })
  fs.writeFileSync(path.join(dir, 'card.patch'), `${evidence.patch}\n`)
  execFileSync('git', ['apply', 'card.patch'], { cwd: dir })
  assert.match(fs.readFileSync(path.join(dir, 'README.md'), 'utf8'), /pnpm dsh --profile bizsim/)

  // A longer outer fence (the Markdown escape) parses with a matching close.
  const escaped = body.replace('\`\`\`diff', '\`\`\`\`diff').replace('\`\`\`\n\n## 修复关联', '\`\`\`\`\n\n## 修复关联')
  const escapedEvidence = redGreenEvidence(escaped)
  assert.ok(escapedEvidence)
  assert.ok(escapedEvidence.patch.includes('+pnpm dsh --profile bizsim --dump-config'))
})

function card(patch = PATCH) {
  return `---
status: 已落修
opened: 2026-11-14
severity: P2
fix: direct
---

# Bug: guard

## 症状

s

## 根因

r

## 复现

p

## 修好判据

- 永久回归: tests/guard.spec.ts :: a guard bites

## 红绿证据

- 先红: \`pnpm exec vitest run\` -> not ok
- 后绿: \`pnpm exec vitest run\` -> pass
- 变异: \`pnpm backlog:prove-red bug-guard\`

\`\`\`diff
${patch}
\`\`\`

## 修复关联

\`guard.mjs\`
`
}

function repo() {
  // realpath so Vitest's root and the suite filter agree through /var -> /private/var.
  const root = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'bsim-prove-red-'))
  execFileSync('git', ['init', '-q'], { cwd: root })
  execFileSync('git', ['config', 'user.email', 'test@example.com'], { cwd: root })
  execFileSync('git', ['config', 'user.name', 'test'], { cwd: root })
  write(root, 'guard.mjs', 'export const guard = true;\n')
  write(root, '.gitignore', 'node_modules/\n')
  write(root, 'vitest.config.ts', "export default { test: { environment: 'node' } }\n")
  write(root, 'tests/guard.spec.ts', [
    "import { test } from 'vitest'",
    "import assert from 'node:assert/strict'",
    "import fs from 'node:fs'",
    "import { guard } from '../guard.mjs'",
    "test('a guard bites', () => {",
    '  assert.equal(guard, true)',
    '  // The proof must run with cwd = the throwaway worktree, like the single-card spawn does.',
    "  assert.match(fs.readFileSync('guard.mjs', 'utf8'), /export const guard = true;/)",
    '})',
    "test('--leading dash title bites', () => assert.equal(guard, true))",
    '',
  ].join('\n'))
  // The temp repo resolves Vitest (and the suite's `vitest` import) through the
  // real checkout's node_modules; prove-red mirrors it into the throwaway worktree.
  fs.symlinkSync(path.join(ROOT, 'node_modules'), path.join(root, 'node_modules'), 'dir')
  execFileSync('git', ['add', '-A'], { cwd: root })
  execFileSync('git', ['commit', '-qm', 'fix'], { cwd: root })
  write(root, '_backlog/bugs/bug-guard.md', card())
  return root
}

test('prove-red applies the reverse patch for RED and the clean tree for GREEN', () => {
  const root = repo()
  try {
    const result = runProveRed(root, 'bug-guard')
    assert.equal(result.ok, true)
    assert.equal(result.test.file, 'tests/guard.spec.ts')
    assert.match(result.red.first, /a guard bites/)
    assert.equal(result.green.status, 0)
    const listed = execFileSync('git', ['worktree', 'list', '--porcelain'], { cwd: root, encoding: 'utf8' })
    assert.equal(listed.trim().split('\n\n').length, 1, 'the throwaway worktree was not removed')
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('prove-red refuses dirty code and a missing reverse patch', () => {
  const root = repo()
  try {
    fs.appendFileSync(path.join(root, 'guard.mjs'), '// dirty\n')
    assert.throws(() => runProveRed(root, 'bug-guard'), /uncommitted changes/)
    execFileSync('git', ['checkout', '--', 'guard.mjs'], { cwd: root })

    write(root, '_backlog/bugs/bug-guard.md', card(''))
    assert.throws(() => runProveRed(root, 'bug-guard'), /diff/)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('prove-red accepts a permanent regression title that begins with --', () => {
  const root = repo()
  try {
    write(root, '_backlog/bugs/bug-dash.md', card().replace('a guard bites', DASH_TITLE))
    const result = runProveRed(root, 'bug-dash')
    assert.equal(result.ok, true)
    assert.match(result.red.first, /--leading dash title bites/)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('redGreenEvidence keeps a trailing blank context line of the reverse patch', () => {
  // The last hunk line is the blank context line of the old file: a single
  // space. `.trim()` dropped it, so `git apply` called the patch corrupt.
  const patch = [
    '--- a/note.txt',
    '+++ b/note.txt',
    '@@ -1,3 +1,3 @@',
    ' one',
    '-two',
    '+TWO',
    ' ',
  ].join('\n')
  const body = `## 红绿证据\n\n- 先红: x\n- 后绿: y\n- 变异: pnpm backlog:prove-red bug-a\n\n\`\`\`diff\n${patch}\n\`\`\`\n`
  const evidence = redGreenEvidence(body)
  assert.ok(evidence)
  assert.equal(evidence.patch, patch)
  assert.ok(evidence.patch.endsWith('\n '), 'the blank context line must survive the read')

  const dir = fs.mkdtempSync(path.join(realTmp(), 'bsim-context-patch-'))
  try {
    fs.writeFileSync(path.join(dir, 'note.txt'), 'one\ntwo\n\n')
    execFileSync('git', ['init', '-q'], { cwd: dir })
    fs.writeFileSync(path.join(dir, 'card.patch'), `${evidence.patch}\n`)
    execFileSync('git', ['apply', 'card.patch'], { cwd: dir })
    assert.equal(fs.readFileSync(path.join(dir, 'note.txt'), 'utf8'), 'one\nTWO\n\n')
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

function realTmp(): string {
  return fs.realpathSync(os.tmpdir())
}

test('prove-red --batch shares one worktree and proves each card red then green', async () => {
  const root = repo()
  try {
    write(root, '_backlog/bugs/bug-dash.md', card().replace('a guard bites', DASH_TITLE))
    const result = await proveRedBatch(root, ['bug-guard', 'bug-dash'], { keep: true })
    assert.equal(result.ok, true)
    assert.deepEqual(result.cards.map(item => item.card), ['bug-guard', 'bug-dash'])
    assert.match(result.cards[0]?.red.first ?? '', /a guard bites/)
    assert.match(result.cards[1]?.red.first ?? '', /--leading dash title bites/)
    assert.ok(result.worktree, '--keep returns the one shared worktree')
    const listed = execFileSync('git', ['worktree', 'list', '--porcelain'], { cwd: root, encoding: 'utf8' })
    assert.equal(listed.trim().split('\n\n').length, 2, 'the batch must share exactly one worktree')
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('prove-red --batch resets the worktree between cards and cleans up', async () => {
  const root = repo()
  try {
    write(root, '_backlog/bugs/bug-dash.md', card().replace('a guard bites', DASH_TITLE))
    const result = await proveRedBatch(root, ['bug-guard', 'bug-dash'])
    assert.equal(result.cards.length, 2)
    assert.equal(result.worktree, undefined)
    assert.equal(fs.readFileSync(path.join(root, 'guard.mjs'), 'utf8'), 'export const guard = true;\n')
    const listed = execFileSync('git', ['worktree', 'list', '--porcelain'], { cwd: root, encoding: 'utf8' })
    assert.equal(listed.trim().split('\n\n').length, 1, 'the shared worktree must be removed')
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('prove-red --batch names the card whose reverse patch does not bite', async () => {
  const root = repo()
  try {
    const harmless = [
      '--- a/guard.mjs',
      '+++ b/guard.mjs',
      '@@ -1 +1 @@',
      '-export const guard = true;',
      '+export const guard = true; // harmless',
    ].join('\n')
    write(root, '_backlog/bugs/bug-nobite.md', card(harmless))
    await assert.rejects(
      () => proveRedBatch(root, ['bug-guard', 'bug-nobite']),
      /bug-nobite: the named test passed with the reverse patch applied; it does not bite/,
    )
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

const OTHER_PATCH = [
  '--- a/guard.mjs',
  '+++ b/guard.mjs',
  '@@ -1 +1 @@',
  '-export const guard = true;',
  '+export const guard = false; // other-card',
].join('\n')

test('prove-red --batch shares one apply for identical patches and keeps different patches serial', async () => {
  const root = repo()
  try {
    write(root, '_backlog/bugs/bug-dash.md', card().replace('a guard bites', DASH_TITLE))
    write(root, '_backlog/bugs/bug-other.md', card(OTHER_PATCH).replaceAll('bug-guard', 'bug-other'))
    const result = await proveRedBatch(root, ['bug-guard', 'bug-dash', 'bug-other'])
    assert.equal(result.ok, true)
    assert.deepEqual(result.cards.map(item => item.card), ['bug-guard', 'bug-dash', 'bug-other'])
    for (const item of result.cards) {
      assert.match(item.red.first, /bites/)
      assert.equal(item.green.status, 0)
    }
    assert.deepEqual(result.buckets, [
      ['bug-guard', 'bug-dash'],
      ['bug-other'],
    ])
    assert.equal(fs.readFileSync(path.join(root, 'guard.mjs'), 'utf8'), 'export const guard = true;\n')
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('prove-red --write-cards writes a per-card RED/GREEN mutation line', async () => {
  const root = repo()
  try {
    write(root, '_backlog/bugs/bug-dash.md', card().replace('a guard bites', DASH_TITLE).replaceAll('bug-guard', 'bug-dash'))
    const beforeDash = fs.readFileSync(path.join(root, '_backlog/bugs/bug-dash.md'), 'utf8')
    await proveRedBatch(root, ['bug-guard', 'bug-dash'], { writeCards: true })
    const guardCard = fs.readFileSync(path.join(root, '_backlog/bugs/bug-guard.md'), 'utf8')
    const dashCard = fs.readFileSync(path.join(root, '_backlog/bugs/bug-dash.md'), 'utf8')
    const guardEvidence = redGreenEvidence(guardCard)
    const dashEvidence = redGreenEvidence(dashCard)
    assert.ok(guardEvidence?.mutation)
    assert.ok(dashEvidence?.mutation)
    assert.match(guardEvidence.mutation, /backlog:prove-red/)
    assert.match(guardEvidence.mutation, /\bRED\b/)
    assert.match(guardEvidence.mutation, /\bGREEN\b/)
    assert.match(guardEvidence.mutation, /bug-guard/)
    assert.doesNotMatch(guardEvidence.mutation, /bug-dash/)
    assert.match(dashEvidence.mutation, /backlog:prove-red/)
    assert.match(dashEvidence.mutation, /\bRED\b/)
    assert.match(dashEvidence.mutation, /\bGREEN\b/)
    assert.match(dashEvidence.mutation, /bug-dash/)
    assert.doesNotMatch(dashEvidence.mutation, /bug-guard/)
    assert.notEqual(dashCard, beforeDash)
    assert.equal(guardEvidence.patch, PATCH)
    assert.equal(dashEvidence.patch, PATCH)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('parseProveRedArgs accepts --batch ids and --cards-from lines', () => {
  assert.deepEqual(parseProveRedArgs(['--batch', 'bug-a', 'bug-b', '--json']), {
    ids: ['bug-a', 'bug-b'],
    json: true,
    keep: false,
    batch: true,
    writeCards: false,
  })
  assert.equal(parseProveRedArgs(['--batch', 'bug-a', '--write-cards']).writeCards, true)
  const dir = fs.mkdtempSync(path.join(realTmp(), 'bsim-prove-args-'))
  try {
    const list = path.join(dir, 'cards.txt')
    fs.writeFileSync(list, '# round 3\nbug-a\n\nbug-b  # trailing\n')
    const parsed = parseProveRedArgs(['--cards-from', list, '--keep'])
    assert.deepEqual(parsed.ids, ['bug-a', 'bug-b'])
    assert.equal(parsed.batch, true)
    assert.equal(parsed.keep, true)
    assert.throws(() => parseProveRedArgs(['--cards-from']), /needs a file path/)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('selectRunner routes vitest/dom-replay regressions and rejects retired .mjs suites', () => {
  // The node:test fork is retired: a `.mjs` target can no longer be routed.
  assert.throws(
    () => selectRunner('/repo', 'tests/contracts/foo.spec.mjs', 'my case'),
    /unsupported permanent regression runner/,
  )

  const vitestRunner = selectRunner('/repo', 'tests/contracts/dsh-whole-client.vitest.ts', 'real journey')
  assert.equal(vitestRunner.kind, 'vitest')
  assert.equal(vitestRunner.needsVendorSymlink, true)
  assert.match(vitestRunner.command, /node_modules\/\.bin\/vitest/)
  assert.ok(vitestRunner.args.includes('--testNamePattern=real journey'))

  const vitestTsRunner = selectRunner(ROOT, 'tests/checks/gates/language-discipline.test.ts', 'live repository passes')
  assert.equal(vitestTsRunner.kind, 'vitest')
  assert.equal(vitestTsRunner.needsVendorSymlink, true)
  assert.ok(vitestTsRunner.args.includes('tests/checks/gates/language-discipline.test.ts'))

  const tsRunner = selectRunner('/repo', 'tests/checks/gates/sample.test.ts', 'ts case')
  assert.equal(tsRunner.kind, 'vitest')
  assert.equal(tsRunner.needsVendorSymlink, true)
  assert.ok(tsRunner.args.includes('tests/checks/gates/sample.test.ts'))

  const domRunner = selectRunner('/repo', 'probes/e2e/dom-replay.ts', 'surfaceMatrix')
  assert.equal(domRunner.kind, 'dom-replay')
  assert.equal(domRunner.needsVendorSymlink, false)
  assert.deepEqual(domRunner.args, ['probes/e2e/dom-replay.ts', '--only', 'surfaceMatrix'])

  const escRunner = selectRunner('/repo', 'tests/contracts/dsh-whole-client.vitest.ts', 'locks readonly (BUG-548/591)')
  assert.ok(escRunner.args.includes('--testNamePattern=locks readonly \\(BUG-548/591\\)'))
  assert.equal(matchesFailure({ kind: 'vitest', out: 'Tests  1 failed (1)\n × locks readonly (BUG-548/591)' }, 'locks readonly (BUG-548/591)'), true)
  assert.equal(matchesFailure({ kind: 'vitest', out: 'Tests  6 skipped (6)' }, 'locks readonly (BUG-548/591)'), false)

  // A title beginning with `--` used to be parsed as a Vitest option when it
  // was the separate argv token after `-t`; the `--name=value` form keeps it.
  const dashRunner = selectRunner('/repo', 'tests/contracts/dsh-whole-client.vitest.ts', '--leading dash title')
  assert.ok(dashRunner.args.includes('--testNamePattern=--leading dash title'))
  assert.ok(!dashRunner.args.includes('--leading dash title'))

  assert.throws(() => selectRunner('/repo', 'packages/bizsim-pack/src/client/helpers.mjs', 'x'), /unsupported permanent regression runner/)
})

test('vitestCounts parses ANSI-colored Vitest 4 Tests summary lines', () => {
  const ansiOut = [
    ' \x1b[32m✓\x1b[39m ../../tests/contracts/dsh-whole-client.vitest.ts \x1b[2m(14 tests | 13 skipped)\x1b[22m 74ms',
    ' \x1b[2mTest Files \x1b[22m \x1b[1m\x1b[32m1 passed\x1b[39m\x1b[22m \x1b[2m(1)\x1b[22m',
    '      \x1b[2mTests \x1b[22m \x1b[1m\x1b[32m1 passed\x1b[39m\x1b[22m \x1b[2m|\x1b[22m \x1b[33m13 skipped\x1b[39m \x1b[2m(14)\x1b[22m',
  ].join('\n')
  assert.deepEqual(vitestCounts(ansiOut), { passed: 1, failed: 0, skipped: 13 })
  const failAnsi = '      \x1b[2mTests \x1b[22m \x1b[1m\x1b[31m1 failed\x1b[39m\x1b[22m \x1b[2m|\x1b[22m \x1b[33m13 skipped\x1b[39m \x1b[2m(14)\x1b[22m'
  assert.deepEqual(vitestCounts(failAnsi), { passed: 0, failed: 1, skipped: 13 })
})

test('firstFailure reads a colored vitest failure line', () => {
  // The keyless reporter wraps the marker: `\x1b[31m   \x1b[31m×\x1b[31m <title>`.
  // Without the strip, trim() leaves the escape and the line-start check misses it.
  const colored = ' \x1b[31m   \x1b[31m×\x1b[31m a guard bites\x1b[39m\x1b[33m 12ms\x1b[39m'
  assert.match(firstFailure(colored), /a guard bites/)
  assert.match(firstFailure(' × a guard bites'), /a guard bites/)
  assert.match(firstFailure('not ok 1 - a guard bites'), /a guard bites/)
  assert.equal(firstFailure('      \x1b[2mTests \x1b[22m \x1b[31m1 failed\x1b[39m'), '')
})

test('a symlinked vendor prefix maps a types import to the same source as the checkout', () => {
  // BUG-713: prove-red builds its worktree under `runtime/tmp` and symlinks
  // `vendor/dsh` into it, so the importer and its target resolve through the
  // worktree prefix while the vendored checkout is the real path. Drive the
  // plugin seam the way Vitest does, not just the mapping function: a fix that
  // skips realpath on either side falls through to the built `lib/` artifact.
  const base = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'bsim-vendor-map-'))
  try {
    const dsh = path.join(base, 'vendor/dsh')
    const pkg = path.join(dsh, 'packages/test-support/client-runtime')
    fs.mkdirSync(path.join(pkg, 'src'), { recursive: true })
    fs.mkdirSync(path.join(pkg, 'lib/types'), { recursive: true })
    const source = path.join(pkg, 'src/index.ts')
    fs.writeFileSync(source, 'export const ok = true\n')
    const built = path.join(pkg, 'lib/types/index.js')
    fs.writeFileSync(built, 'window.__ModuleLoader__.load({})\n')

    const worktree = path.join(base, 'worktree')
    fs.mkdirSync(path.join(worktree, 'vendor'), { recursive: true })
    fs.symlinkSync(dsh, path.join(worktree, 'vendor/dsh'), 'dir')
    const throughWorktree = path.join(worktree, 'vendor/dsh/packages/test-support/client-runtime/lib/types/index.js')

    // The helper maps the symlinked prefix and the real path to the same source.
    assert.equal(vendorTypesToSource(throughWorktree, dsh), fs.realpathSync(source))
    assert.equal(vendorTypesToSource(built, dsh), fs.realpathSync(source))
    assert.equal(vendorTypesToSource(path.join(base, 'outside/lib/types/index.js'), dsh), null)
    assert.equal(vendorTypesToSource(path.join(pkg, 'lib/types/missing.js'), dsh), null)

    // The plugin is the seam Vitest calls: a relative import from a file that
    // really lives in the worktree resolves through the symlink.
    const importer = path.join(worktree, 'tests/regression.vitest.ts')
    fs.mkdirSync(path.dirname(importer), { recursive: true })
    fs.writeFileSync(importer, '')
    const plugin = vendorSourcePlugin(dsh)
    const resolve = (specifier: string, from: string): string | null => plugin.resolveId(specifier, from)
    assert.equal(resolve('../../vendor/dsh/packages/test-support/client-runtime/lib/types/index.js', importer), fs.realpathSync(source))
    assert.equal(resolve('@deepseek-ai/dsh-client-ui-renderer/client', importer), null)
    assert.equal(resolve('../../vendor/dsh/packages/test-support/client-runtime/lib/types/index.js', ''), null)
  } finally {
    fs.rmSync(base, { recursive: true, force: true })
  }
})

test('rejects unrelated ENOENT and passing named tests in matchesFailure', async () => {
  const { matchesFailure } = await import('../../../tools/backlog/prove-red.ts')
  assert.equal(matchesFailure({ kind: 'dom-replay', out: 'Error: ENOENT: no such file or directory' }, 'my-view'), false)
  assert.equal(matchesFailure({ kind: 'dom-replay', out: 'FAIL my-view: overflow 12px' }, 'my-view'), true)
  assert.equal(matchesFailure({ kind: 'dom-replay', out: 'PASS my-view\nError: ENOENT unrelated' }, 'my-view'), false)
  assert.equal(
    matchesFailure({
      kind: 'vitest',
      out: 'FAIL tests/other.spec.ts\n ↓ my-regression-title\n × other-test\n Tests  1 failed | 1 skipped (2)\n',
    }, 'my-regression-title'),
    false,
  )
  assert.equal(
    matchesFailure({
      kind: 'vitest',
      out: 'stdout | tests/other.spec.ts > suite > my-regression-title\nhello\nFAIL tests/other.spec.ts\n × other-test\n Tests  1 failed | 1 passed (2)\n',
    }, 'my-regression-title'),
    false,
  )
  assert.equal(
    matchesFailure({
      kind: 'vitest',
      out: 'FAIL tests/other.spec.ts\n ✓ my-regression-title\n Tests  1 passed (1)\n',
    }, 'my-regression-title'),
    false,
  )
  assert.equal(
    matchesFailure({
      kind: 'vitest',
      out: 'FAIL tests/other.spec.ts\n ✓ my-regression-title\n × other-test\n Tests  1 failed | 1 passed (2)\n',
    }, 'my-regression-title'),
    false,
  )
  assert.equal(
    matchesFailure({
      kind: 'vitest',
      out: 'FAIL tests/a.spec.ts > my-regression-title\n × my-regression-title\n Tests  1 failed (1)\n',
    }, 'my-regression-title'),
    true,
  )
})

test('prove-red rebuilds lib/client.js in the worktree when a dom-replay reverse patch touches src/client', () => {
  const root = fs.mkdtempSync(path.join(realTmp(), 'bsim-prove-red-client-'))
  try {
    execFileSync('git', ['init', '-q'], { cwd: root })
    execFileSync('git', ['config', 'user.email', 'test@example.com'], { cwd: root })
    execFileSync('git', ['config', 'user.name', 'test'], { cwd: root })
    write(root, '.gitignore', 'node_modules/\npackages/bizsim-pack/lib/\n')
    write(root, 'packages/bizsim-pack/src/client/index.ts', "export const label = 'fixed';\n")
    write(root, 'tools/build/client.ts', [
      "import fs from 'node:fs'",
      "import path from 'node:path'",
      "const idx = process.argv.indexOf('--root')",
      'const targetRoot = idx >= 0 ? path.resolve(process.argv[idx + 1]!) : process.cwd()',
      "const src = fs.readFileSync(path.join(targetRoot, 'packages/bizsim-pack/src/client/index.ts'), 'utf8')",
      "const outDir = path.join(targetRoot, 'packages/bizsim-pack/lib')",
      'fs.mkdirSync(outDir, { recursive: true })',
      "fs.writeFileSync(path.join(outDir, 'client.js'), src, 'utf8')",
      '',
    ].join('\n'))
    write(root, 'probes/e2e/dom-replay.ts', [
      "import fs from 'node:fs'",
      "import path from 'node:path'",
      "const idx = process.argv.indexOf('--only')",
      "const title = idx >= 0 ? process.argv[idx + 1] : ''",
      "const libDir = path.join(process.cwd(), 'packages/bizsim-pack/lib')",
      "if (!fs.existsSync(path.join(libDir, 'index.js'))) {",
      '  console.log(`FAIL ${title}: missing sibling lib/index.js`)',
      '  process.exit(1)',
      '}',
      "const bundle = fs.readFileSync(path.join(libDir, 'client.js'), 'utf8')",
      "if (!bundle.includes(\"'fixed'\")) {",
      '  console.log(`FAIL ${title}: stale client bundle ${bundle.trim()}`)',
      '  process.exit(1)',
      '}',
      'console.log(`PASS ${title}`)',
      '',
    ].join('\n'))
    // Prebuilt gitignored lib/ containing the HEAD client bundle and sibling server bundle.
    write(root, 'packages/bizsim-pack/lib/client.js', "export const label = 'fixed';\n")
    write(root, 'packages/bizsim-pack/lib/index.js', 'export const server = true;\n')
    fs.symlinkSync(path.join(ROOT, 'node_modules'), path.join(root, 'node_modules'), 'dir')
    execFileSync('git', ['add', '-A'], { cwd: root })
    execFileSync('git', ['commit', '-qm', 'client fix'], { cwd: root })

    const reversePatch = [
      '--- a/packages/bizsim-pack/src/client/index.ts',
      '+++ b/packages/bizsim-pack/src/client/index.ts',
      '@@ -1 +1 @@',
      "-export const label = 'fixed';",
      "+export const label = 'broken';",
    ].join('\n')
    write(root, '_backlog/bugs/bug-dom-client.md', `---
status: 已落修
opened: 2026-12-26
severity: P1
fix: direct
---

# Bug: client

## 症状

s

## 根因

r

## 复现

p

## 修好判据

- 永久回归: probes/e2e/dom-replay.ts :: client-label-view

## 红绿证据

- 先红: stub -> FAIL
- 后绿: stub -> PASS
- 变异: \`pnpm backlog:prove-red bug-dom-client\`

\`\`\`diff
${reversePatch}
\`\`\`

## 修复关联

\`packages/bizsim-pack/src/client/index.ts\`
`)

    assert.equal(touchesClientBundle(['packages/bizsim-pack/src/client/index.ts']), true)
    assert.equal(touchesClientBundle(['tools/build/client.ts']), true)
    assert.equal(touchesClientBundle(['probes/e2e/dom-replay.ts']), false)

    const result = runProveRed(root, 'bug-dom-client')
    assert.equal(result.ok, true)
    assert.notEqual(result.red.status, 0)
    assert.equal(result.green.status, 0)
    assert.equal(
      fs.readFileSync(path.join(root, 'packages/bizsim-pack/lib/client.js'), 'utf8'),
      "export const label = 'fixed';\n",
      'prove-red must never overwrite the main checkout lib/client.js',
    )
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('patchPaths ignores hunk content lines resembling diff headers', () => {
  const patch = ['--- a/guard.md', '+++ b/guard.md', '@@ -1,2 +1 @@', ' # Guard', '--- note'].join('\n')
  assert.deepEqual(patchPaths(patch), ['guard.md'])
})

test('writeProveRedMutation rewrites only the evidence section and produces valid notes for negative-word ids', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-prove-red-write-'))
  const card = (id: string, mutation = `- 变异: \`pnpm backlog:prove-red ${id}\``, extraRepro = 'p') => [
    '---', 'status: 已落修', 'opened: 2026-11-14', 'severity: P2', 'fix: direct', '---',
    '', '# Bug: sample', '', '## 症状', 's', '', '## 根因', 'r', '', '## 复现', extraRepro, '',
    '## 修好判据', '- 永久回归: tests/guard.spec.ts :: a guard bites', '',
    '## 红绿证据', '- 先红: x', '- 后绿: y', mutation, '', '```diff', PATCH, '```', '',
    '## 修复关联', '`guard.mjs`', '',
  ].join('\n')
  try {
    write(root, '_backlog/bugs/bug-guard.md', card('bug-guard', '* 变异: old evidence', 'p\n\n- 变异: old repro'))
    writeProveRedMutation(root, 'bug-guard')
    const text = fs.readFileSync(path.join(root, '_backlog/bugs/bug-guard.md'), 'utf8')
    assert.match(text, /## 复现\np\n\n- 变异: old repro/)
    assert.match(redGreenEvidence(text)?.mutation ?? '', /backlog:prove-red/)

    write(root, '_backlog/bugs/bug-spaced.md', card('bug-spaced', '-  变异: old evidence'))
    writeProveRedMutation(root, 'bug-spaced')
    assert.match(redGreenEvidence(fs.readFileSync(path.join(root, '_backlog/bugs/bug-spaced.md'), 'utf8'))?.mutation ?? '', /backlog:prove-red/)

    const negId = 'BUG-1102-rerun-marks-frame-confirm-pending-on-revise-row'
    write(root, `_backlog/bugs/${negId}.md`, card(negId))
    writeProveRedMutation(root, negId)
    const mutation = redGreenEvidence(fs.readFileSync(path.join(root, `_backlog/bugs/${negId}.md`), 'utf8'))?.mutation ?? ''
    assert.equal(isValidProveRedNote(mutation), true, mutation)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})
