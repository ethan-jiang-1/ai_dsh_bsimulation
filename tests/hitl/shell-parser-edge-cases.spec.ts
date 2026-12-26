import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { answersWriteDecision } from '../../packages/bizsim-pack/src/hitl/egress.ts'
import { shellTouchesPath, shellWriteTargets } from '../../packages/bizsim-pack/src/lib/shell.ts'
import { freshRun } from '../helpers/run.ts'

function scratchRun(): string {
  const runDir = freshRun({ type: 'quick_review' })
  fs.mkdirSync(path.join(runDir, 'work'), { recursive: true })
  return runDir
}

test('shellTouchesPath closes an unterminated heredoc at EOF and keeps a hanging opener literal', () => {
  const runDir = scratchRun()
  assert.equal(
    answersWriteDecision(runDir, 'bash', { command: 'cat <<EOF\n$(echo pwned > state.json)' }, { cwd: runDir })?.kind,
    'deny',
  )
  assert.equal(
    answersWriteDecision(runDir, 'bash', { command: 'sh <<EOF\necho pwned > state.json' }, { cwd: runDir })?.kind,
    'deny',
  )
  assert.equal(
    answersWriteDecision(runDir, 'bash', { command: 'cat <<' }, { cwd: runDir }),
    null,
  )
  assert.equal(
    answersWriteDecision(runDir, 'bash', { command: 'cat << EOF' }, { cwd: runDir }),
    null,
  )
  assert.equal(
    shellTouchesPath('cat <<EOF\nbody without a delimiter', {
      cwd: runDir,
      matches: stmt => stmt.includes('body'),
    }),
    false,
  )
  assert.equal(
    shellTouchesPath('cat <<', { cwd: runDir, matches: stmt => stmt[0] === 'cat' && stmt[1] === '<<' }),
    true,
  )
  assert.equal(
    shellTouchesPath('cat << EOF', { cwd: runDir, matches: stmt => stmt[0] === 'cat' && stmt[1] === '<<' && stmt[2] === 'EOF' }),
    true,
  )
})

test('unterminated substitutions stay literal while ANSI-C escapes inside a substitution decode', () => {
  const runDir = scratchRun()
  assert.equal(answersWriteDecision(runDir, 'bash', { command: 'echo $(foo' }, { cwd: runDir }), null)
  assert.equal(answersWriteDecision(runDir, 'bash', { command: 'echo `foo' }, { cwd: runDir }), null)
  assert.equal(
    answersWriteDecision(runDir, 'bash', { command: "echo $(echo $'x') > work/out.txt" }, { cwd: runDir }),
    null,
  )
  assert.equal(
    answersWriteDecision(runDir, 'bash', { command: "echo $(echo pwned > $'state\\x2ejson')" }, { cwd: runDir })?.kind,
    'deny',
  )
  assert.deepEqual(shellWriteTargets("echo pwned > $'a\\cb'", '/tmp'), ['/tmp/a\x02'])
  assert.deepEqual(shellWriteTargets("echo pwned > $'a\\q'", '/tmp'), ['/tmp/a\\q'])
  assert.equal(
    shellTouchesPath("echo $'abc", { cwd: runDir, matches: stmt => stmt[0] === 'echo' && stmt[1] === '$abc' }),
    true,
  )
  assert.equal(answersWriteDecision(runDir, 'bash', { command: "echo $'abc" }, { cwd: runDir }), null)
})

test('brace expansion handles numeric, padded, descending, and alphabetic ranges and stops at the budget', () => {
  const runDir = scratchRun()
  assert.deepEqual(shellWriteTargets('rm {1..3}', '/tmp'), ['/tmp/1', '/tmp/2', '/tmp/3'])
  assert.deepEqual(shellWriteTargets('rm {01..03}', '/tmp'), ['/tmp/01', '/tmp/02', '/tmp/03'])
  assert.deepEqual(shellWriteTargets('rm {3..1}', '/tmp'), ['/tmp/3', '/tmp/2', '/tmp/1'])
  assert.deepEqual(shellWriteTargets('rm {a..c}', '/tmp'), ['/tmp/a', '/tmp/b', '/tmp/c'])
  assert.deepEqual(shellWriteTargets('rm {a..c..2}', '/tmp'), ['/tmp/a', '/tmp/c'])
  assert.equal(answersWriteDecision(runDir, 'bash', { command: 'rm {1..257}' }, { cwd: runDir })?.kind, 'deny')
  assert.deepEqual(shellWriteTargets('rm {1..2..0}', '/tmp'), ['/tmp/{1..2..0}'])
})

test('a quoted heredoc delimiter may contain an escaped quote and still blanks its body', () => {
  const runDir = scratchRun()
  const command = 'cat <<"E\\"OF"\nexec 3>state.json\nE"OF\n'
  assert.equal(answersWriteDecision(runDir, 'bash', { command }, { cwd: runDir }), null)
  assert.equal(
    shellTouchesPath(`${command}echo ok > work/after.txt`, {
      cwd: runDir,
      matches: stmt => stmt.some(w => w.includes('exec')),
    }),
    false,
  )
  assert.equal(
    shellTouchesPath(`${command}echo ok > work/after.txt`, {
      cwd: runDir,
      matches: stmt => stmt.includes('work/after.txt'),
    }),
    true,
  )
})

test('python -m json.tool accepts the long and short indent forms and still names its output file', () => {
  const runDir = scratchRun()
  assert.deepEqual(
    shellWriteTargets('python3 -m json.tool --indent 2 in.json out.json', '/tmp'),
    ['/tmp/out.json'],
  )
  assert.deepEqual(
    shellWriteTargets('python3 -m json.tool -t 2 in.json out.json', '/tmp'),
    ['/tmp/out.json'],
  )
  assert.equal(
    answersWriteDecision(runDir, 'bash', { command: 'python3 -m json.tool --indent 2 work/in.json state.json' }, { cwd: runDir })?.kind,
    'deny',
  )
  assert.equal(
    answersWriteDecision(runDir, 'bash', { command: 'python3 -m json.tool -t 2 work/in.json state.json' }, { cwd: runDir })?.kind,
    'deny',
  )
})

test('sort accepts an attached -o value while xxd without -r names no output target', () => {
  assert.deepEqual(shellWriteTargets('sort -oout.txt in.txt', '/tmp'), ['/tmp/out.txt'])
  assert.deepEqual(shellWriteTargets('xxd in.txt', '/tmp'), [])
  assert.deepEqual(shellWriteTargets('tar -c file.txt', '/tmp'), [])
})

test('printf and echo -e decode the complete control-escape set and leave unknown escapes literal', () => {
  const decoded: string[] = []
  const decodedPrintfCmd = String.raw`printf 'probe '\''A\tB\rC\aD\bE\fF\vG\eH\\I\x41L\101M\qN\xZZ'\''' | sh`
  shellTouchesPath(decodedPrintfCmd, {
    cwd: '/tmp',
    matches: (stmt) => {
      if (stmt[0] === 'probe' && stmt[1] !== undefined) decoded.push(stmt[1])
      return false
    },
  })
  assert.deepEqual(decoded, ['A\tB\rC\x07D\bE\fF\vG\x1bH\\IALAM\\qN\\xZZ'])

  const echoCaptured: string[] = []
  const echoCmd = String.raw`echo -e "probe 'a\tb\nc'" | sh`
  shellTouchesPath(echoCmd, {
    cwd: '/tmp',
    matches: (stmt) => {
      if (stmt[0] === 'probe' && stmt[1] !== undefined) echoCaptured.push(stmt[1])
      return false
    },
  })
  assert.deepEqual(echoCaptured, ['a\tb\nc'])
})

test('a tee heredoc records the body and parameter expansion falls back to its literal input', () => {
  const runDir = scratchRun()
  assert.equal(
    answersWriteDecision(runDir, 'bash', { command: 'tee work/s.sh <<EOF\necho pwned > state.json\nEOF\nbash work/s.sh' }, { cwd: runDir })?.kind,
    'deny',
  )
  assert.equal(
    answersWriteDecision(runDir, 'bash', { command: 'tee work/ok.sh <<EOF\necho hello > work/out.txt\nEOF\nbash work/ok.sh' }, { cwd: runDir }),
    null,
  )
  assert.equal(
    shellTouchesPath("echo 'echo ${X?}' > work/p.sh; bash work/p.sh", {
      cwd: runDir,
      cases: [runDir],
      matches: (_stmt, _cwd, facts, recurse) => facts.scriptFiles.some(file => (
        file.content !== null && recurse(file.content)
      )) || _stmt.includes('${X?}'),
    }),
    true,
  )
})

test('script-file operands cover long flags, attached short flags, value flags, and stdin redirection', () => {
  const runDir = scratchRun()
  fs.writeFileSync(path.join(runDir, 'work/s.sed'), '1w state.json\n', 'utf8')
  fs.writeFileSync(path.join(runDir, 'work/s.sh'), 'echo pwned > state.json\n', 'utf8')
  fs.writeFileSync(path.join(runDir, 'work/app.js'), "require('node:fs').writeFileSync('state.json', 'x')\n", 'utf8')
  fs.writeFileSync(path.join(runDir, 'work/in.txt'), 'hello\n', 'utf8')

  for (const command of [
    'sed --file work/s.sed work/in.txt',
    'sed -fwork/s.sed work/in.txt',
    'bash -o pipefail work/s.sh',
    'node --require work/preload.js work/app.js',
    'bash < work/s.sh',
    'bash <work/s.sh',
  ]) {
    assert.equal(answersWriteDecision(runDir, 'bash', { command }, { cwd: runDir })?.kind, 'deny', command)
  }
  assert.equal(answersWriteDecision(runDir, 'bash', { command: 'node' }, { cwd: runDir }), null)
})
