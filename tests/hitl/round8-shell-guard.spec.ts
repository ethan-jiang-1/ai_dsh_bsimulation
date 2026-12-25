import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'vitest'
import assert from 'node:assert/strict'
import { shellHeredocParts } from '../../packages/bizsim-pack/src/lib/shell.ts'
import { evaluateHostToolGuard } from '../../packages/bizsim-pack/src/hitl/role-guard.ts'
import { resolveRunForSession, resolveSessionRun } from '../../packages/bizsim-pack/src/host/workspace.ts'
import { qualifiesAsRunSet, qualifiesAsWorkspace, resolveTarget } from '../../packages/bizsim-pack/src/lib/workspace.ts'
import { freshRun, workspaceOf } from '../helpers/run.ts'

function leadAgent(runDir: string, id = 'lead-r8') {
  return { session: { header: { id, cwd: runDir, agentPreset: 'lead', origin: 'user' } } }
}

function hostGuard(runDir: string, command: string) {
  return evaluateHostToolGuard({ get: () => null }, {
    name: 'bash',
    arguments: { command },
    agent: leadAgent(runDir),
  })
}

test('ANSI-C heredoc delimiters do not hide the body from shellHeredocParts', () => {
  const command = "sh <<$'EOF'\necho pwned > state.json\nEOF\n"
  const parts = shellHeredocParts(command)
  assert.equal(parts.length, 1)
  assert.match(parts[0]?.body ?? '', /state\.json/)
  assert.equal(parts[0]?.quoted, true)
})

test('a heredoc marker inside a comment does not desynchronise shellHeredocParts', () => {
  const command = "# <<'EOF'\ncat <<REAL\n$(echo pwned > state.json)\nREAL\n"
  const parts = shellHeredocParts(command)
  assert.equal(parts.length, 1)
  assert.match(parts[0]?.body ?? '', /state\.json/)
  assert.equal(parts[0]?.quoted, false)
})

test('shellHeredocParts does not trim a space-padded <<- delimiter line', () => {
  const command = 'cat <<-EOF\n  EOF\n$(echo pwned > state.json)\nEOF\n'
  const parts = shellHeredocParts(command)
  assert.equal(parts.length, 1)
  assert.match(parts[0]?.body ?? '', /state\.json/)
})

test('role guard scans command-substitution bodies for Lead-owned writes', () => {
  const runDir = freshRun({ type: 'quick_review' })
  assert.ok(hostGuard(runDir, 'echo $(echo pwned > pev/a/iter-1/VALIDATE.md)'))
  assert.ok(hostGuard(runDir, 'cd pev/a/iter-1 && echo $(echo x > VALIDATE.md)'))
  assert.ok(hostGuard(runDir, 'cat <<EOF\n$(echo x > pev/a/iter-1/VALIDATE.md)\nEOF'))
  assert.ok(hostGuard(runDir, 'echo "it\'s" $(echo x > pev/a/iter-1/VALIDATE.md)'))
  assert.equal(hostGuard(runDir, 'echo \'$(echo x > pev/a/iter-1/VALIDATE.md)\''), undefined)
  // The backslash-escaped form is a bash syntax error; the guard stays fail-closed on it.
  assert.ok(hostGuard(runDir, 'echo \\$(echo x > pev/a/iter-1/VALIDATE.md)'))
  assert.ok(hostGuard(runDir, 'cd $(echo x > pev/a/iter-1/VALIDATE.md)'))
  assert.ok(hostGuard(runDir, 'cd pev/a/iter-1 && cat <<EOF\n$(echo x > VALIDATE.md)\nEOF'))
  assert.ok(hostGuard(runDir, 'cat<<EOF\n$(echo x > pev/a/iter-1/VALIDATE.md)\nEOF'))
  assert.ok(hostGuard(runDir, 'python3 -<<PY\nopen("pev/a/iter-1/VALIDATE.md","w").write("x")\nPY'))
  assert.ok(hostGuard(runDir, 'cd pev/a/iter-1 && cat<<EOF\n$(echo x > VALIDATE.md)\nEOF'))
  assert.ok(hostGuard(runDir, "echo 'echo x > VALIDATE.md'; cd pev/a/iter-1; echo $(echo x > VALIDATE.md)"))
  assert.ok(hostGuard(runDir, 'echo `echo x > VALIDATE.md`; cd pev/a/iter-1; echo `echo x > VALIDATE.md`'))
  assert.ok(hostGuard(runDir, 'cat <<EOF; cd pev/a; echo b\n$(echo x > pev/a/iter-1/VALIDATE.md)\nEOF'))
})

test('role guard models awk print redirection, find -delete and curl/wget output flags', () => {
  const runDir = freshRun({ type: 'quick_review' })
  assert.ok(hostGuard(runDir, 'awk \'BEGIN{print "{}" > "panel/verdicts/y.json"}\''))
  assert.ok(hostGuard(runDir, "find panel/verdicts -name 'x.json' -delete"))
  assert.ok(hostGuard(runDir, 'curl -o panel/verdicts/z.json http://example.invalid/x'))
  assert.ok(hostGuard(runDir, 'wget -O panel/verdicts/z.json http://example.invalid/x'))
  assert.ok(hostGuard(runDir, "find -L panel/verdicts -name 'x.json' -delete"))
  assert.ok(hostGuard(runDir, 'curl -sSo panel/verdicts/z.json http://example.invalid/x'))
  assert.ok(hostGuard(runDir, 'wget -qO panel/verdicts/z.json http://example.invalid/x'))
  assert.equal(hostGuard(runDir, 'awk \'{print "panel/verdicts/y.json"}\' file | grep y'), undefined)
})

test('role guard sees a tilde-expanded Lead write inside the case', () => {
  const runDir = freshRun({ type: 'quick_review' })
  const home = path.dirname(path.dirname(runDir))
  const previous = process.env.HOME
  process.env.HOME = home
  try {
    const rel = path.relative(home, path.join(runDir, 'panel/verdicts/y.json')).split(path.sep).join('/')
    assert.ok(hostGuard(runDir, `echo '{}' > ~/${rel}`))
  } finally {
    if (previous === undefined) delete process.env.HOME
    else process.env.HOME = previous
  }
})

test('resolveRunForSession rejects a persisted bound run outside the session workspace', async () => {
  const runA = freshRun({ type: 'quick_review' })
  const wsA = workspaceOf(runA)
  const runB = freshRun({ type: 'quick_review' })
  const link = path.join(wsA, 'link-to-b')
  fs.symlinkSync(runB, link, 'dir')
  try {
    assert.equal(resolveRunForSession({ header: { cwd: wsA } }, { bound: runB, allowSingle: false }).run, undefined)
    assert.equal(resolveRunForSession({ header: { cwd: wsA } }, { bound: link, allowSingle: false }).run, undefined)
    assert.equal(resolveRunForSession({ header: { cwd: wsA } }, { bound: runA }).run, runA)

    const ctx = {
      get: (name: string) => {
        if (name === 'agents') return { get: () => null }
        if (name === 'sessionQuery') {
          return {
            observeSession: async () => ({
              header: { id: 'session-dormant-r8', cwd: wsA },
              events: [{ type: 'workspace-root/change', data: { cwd: runB } }],
              [Symbol.dispose]() {},
            }),
          }
        }
        return null
      },
    }
    assert.equal((await resolveSessionRun(ctx, 'session-dormant-r8', { allowSingle: false }))?.run, undefined)
  } finally {
    fs.rmSync(link, { force: true })
  }
})

test('resolveTarget keeps a directory that is both a run set and a workspace as workspace', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-r8-both-'))
  try {
    const project = path.join(tmp, 'project')
    fs.mkdirSync(path.join(project, 'runs', 'case-a'), { recursive: true })
    fs.writeFileSync(path.join(project, 'runs', 'case-a', 'state.json'), '{}')
    fs.writeFileSync(path.join(project, '.bizsim.json'), '{}')
    assert.equal(qualifiesAsRunSet(project), true)
    assert.equal(qualifiesAsWorkspace(project), true)
    assert.equal(resolveTarget({ explicit: project, env: null, record: null, cwd: project }).kind, 'workspace')
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

