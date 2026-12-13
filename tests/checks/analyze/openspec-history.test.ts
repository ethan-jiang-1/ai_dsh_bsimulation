import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'vitest'
import { resolveChange } from '../../../checks/gates/lib.ts'
import { resolveOpenspecHistory, runCli } from '../../../probes/analyze/openspec-history.ts'
import { runOpenspecGc } from '../../../tools/openspec/gc.ts'

function write(root: string, rel: string, content: string): void {
  const full = path.join(root, rel)
  fs.mkdirSync(path.dirname(full), { recursive: true })
  fs.writeFileSync(full, content, 'utf8')
}

function initGit(root: string): void {
  execFileSync('git', ['init', '-q'], { cwd: root })
  execFileSync('git', ['config', 'user.email', 'test@example.com'], { cwd: root })
  execFileSync('git', ['config', 'user.name', 'Test'], { cwd: root })
  execFileSync('git', ['add', '-A'], { cwd: root })
  execFileSync('git', ['commit', '-q', '-m', 'init'], { cwd: root })
}

test('openspec:history resolves active, hot-archived, and sealed git-history changes with --list and --file containment', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-openspec-hist-'))
  try {
    write(root, 'openspec/rejected/run.md', '# Rejected\n\n## Active\n\n- none\n\n## Superseded\n\n- none\n')
    write(root, 'openspec/changes/archive/README.md', '# Archive\n')
    write(root, 'openspec/changes/archive/STATUS.md', '# Status\n')
    const oldProposal = '# Proposal: old-one\n\n## Why\n\nHistorical sealed rationale.\n'
    const oldDesign = '# Design\n\nDetailed design.\n'
    const hotProposal = '# Proposal: hot-two\n\n## Why\n\nHot archived rationale.\n'
    const activeProposal = '# Proposal: active-three\n\n## Why\n\nActive proposal.\n'

    for (const [dir, prop, design] of [
      ['2026-10-22-old-one', oldProposal, oldDesign],
      ['2026-12-10-hot-two', hotProposal, '# Design\n\nHot.\n'],
    ] as const) {
      write(root, `openspec/changes/archive/${dir}/.openspec.yaml`, 'schema: bizsim\nskip_specs: true\n')
      write(root, `openspec/changes/archive/${dir}/proposal.md`, prop)
      write(root, `openspec/changes/archive/${dir}/design.md`, design)
      write(
        root,
        `openspec/changes/archive/${dir}/tasks.md`,
        '# Tasks\n\n- [x] 1.1 done\n\n## Delivery Record\n\n- 外部行为: x\n- 影响面: y\n- 实际跑了什么: z\n- 未执行的检查: none\n',
      )
    }
    write(root, 'openspec/changes/active-three/proposal.md', activeProposal)
    initGit(root)

    const gc = runOpenspecGc(root, { apply: true, keep: 1, now: '2026-12-13' })
    assert.ok(gc.parentSha)

    // Active resolution
    const active = resolveOpenspecHistory(root, 'active-three')
    assert.equal(active.source, 'active')
    assert.equal(active.content, activeProposal)

    // Hot resolution by dated dir name and stem
    const hot = resolveOpenspecHistory(root, 'hot-two')
    assert.equal(hot.source, 'hot')
    assert.equal(hot.content, hotProposal)

    // Sealed Git history resolution by stem and dated dir name
    const sealedByStem = resolveOpenspecHistory(root, 'old-one')
    assert.equal(sealedByStem.source, 'git-history')
    assert.equal(sealedByStem.changeDir, '2026-10-22-old-one')
    assert.equal(sealedByStem.content, oldProposal)

    const sealedDesign = resolveOpenspecHistory(root, '2026-10-22-old-one', { file: 'design.md' })
    assert.equal(sealedDesign.content, oldDesign)

    const listed = resolveOpenspecHistory(root, 'old-one', { list: true })
    assert.equal(listed.source, 'git-history')
    assert.ok(listed.files?.includes('proposal.md'))
    assert.ok(listed.files?.includes('design.md'))

    // Path traversal & special directory-entry refusal (. / .. / archive / drive / NUL)
    assert.equal(resolveChange(root, '..'), null)
    assert.equal(resolveChange(root, '.'), null)
    assert.throws(() => resolveOpenspecHistory(root, '..'), /invalid change id/)
    assert.throws(() => resolveOpenspecHistory(root, '.'), /invalid change id/)
    assert.throws(() => resolveOpenspecHistory(root, 'foo/..'), /invalid change id/)
    assert.throws(() => resolveOpenspecHistory(root, 'old-one', { file: '../hot-two/proposal.md' }), /escapes change directory/)
    assert.throws(() => resolveOpenspecHistory(root, 'hot-two', { file: '/etc/passwd' }), /escapes change directory/)
    assert.throws(() => resolveOpenspecHistory(root, 'hot-two', { file: 'C:secret.md' }), /escapes change directory/)
    assert.throws(() => resolveOpenspecHistory(root, 'hot-two', { file: 'proposal.md\0' }), /escapes change directory/)

    // CLI exit codes: 0 hit / --help, 1 missing / missing file, 2 invalid args
    const out: string[] = []
    const err: string[] = []
    const io = { stdout: { write: (s: string) => out.push(s) }, stderr: { write: (s: string) => err.push(s) } }
    assert.equal(runCli(['--help'], io, root), 0)
    assert.equal(runCli(['old-one', '--list', '--json'], io, root), 0)
    assert.match(out.join(''), /design\.md/)
    assert.equal(runCli(['ghost-change'], io, root), 1)
    assert.equal(runCli(['old-one', '--file', 'missing.md'], io, root), 1)
    assert.equal(runCli(['--unknown'], io, root), 2)
    assert.equal(runCli([], io, root), 2)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})
