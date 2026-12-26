import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { answersWriteDecision, archiveTargetDir, h2AdoptGuardReason } from '../../packages/bizsim-pack/src/hitl/egress.ts'
import { freshRun } from '../helpers/run.ts'

function scratchRun(): string {
  const runDir = freshRun({ type: 'quick_review' })
  fs.mkdirSync(path.join(runDir, 'work'), { recursive: true })
  return runDir
}

test('a nested ANSI-C word scans its closing quote and an unterminated substitution stays allowed', () => {
  const runDir = scratchRun()
  assert.equal(
    answersWriteDecision(runDir, 'bash', { command: "echo $(echo $'x') > work/out.txt" }, { cwd: runDir }),
    null,
  )
  assert.equal(answersWriteDecision(runDir, 'bash', { command: 'echo $(foo' }, { cwd: runDir }), null)
})

test('an eval statement with a redirect outside the script keeps the redirect-only statement benign', () => {
  const runDir = scratchRun()
  assert.equal(
    answersWriteDecision(runDir, 'bash', { command: 'eval echo hi > work/out.txt' }, { cwd: runDir }),
    null,
  )
})

test('copying a non-protected file onto the case root is allowed, not an unowned protected write', () => {
  const runDir = scratchRun()
  assert.equal(
    answersWriteDecision(runDir, 'bash', { command: 'cp work/forged.json .' }, { cwd: runDir }),
    null,
  )
})

test('pax has no archive-directory flag parser and defaults its target to the case cwd', () => {
  const runDir = scratchRun()
  const decision = answersWriteDecision(runDir, 'bash', { command: 'pax -r -f in.tar' }, { cwd: runDir })
  assert.match(decision?.reason ?? '', /mutates a protected case directory/)
})

test('an awk script that neither writes nor names a protected path is read-only', () => {
  const runDir = scratchRun()
  fs.writeFileSync(path.join(runDir, 'work/script.awk'), 'BEGIN { print "hi" }\n', 'utf8')
  assert.equal(
    answersWriteDecision(runDir, 'bash', { command: 'awk -f work/script.awk input.txt' }, { cwd: runDir }),
    null,
  )
})

test('a shell reads an ordinary heredoc as a nested script without touching a protected path', () => {
  const runDir = scratchRun()
  assert.equal(
    answersWriteDecision(runDir, 'bash', { command: 'bash <<EOF\necho hi\nEOF' }, { cwd: runDir }),
    null,
  )
})


test('an archive head outside the recognized set keeps the current directory as its target', () => {
  assert.equal(archiveTargetDir('unknown-archive-head', [], '/work/case'), '/work/case')
  assert.throws(
    () => archiveTargetDir('rsync', ['-t', '/tmp/out', 'src'], '/work/case'),
    TypeError,
  )
})

test('a throwing state getter during the H2 adopt guard becomes an explicit refusal', () => {
  const runDir = scratchRun()
  const state = { get phase(): string { throw new Error('state read failed') } } as Record<string, unknown>
  assert.match(h2AdoptGuardReason(runDir, state) ?? '', /cannot verify adoption guards/)
})

test('indirect eval, sh -c, command eval, and builtin eval fail closed on dynamic targets', () => {
  const runDir = scratchRun()
  for (const command of [
    'R=\'>\'; P=hum; Q=an/ANS; S=WERS.js; T=on; eval "echo pwned $R $P$Q$S$T"',
    'R=\'>\'; P=hum; Q=an/ANS; S=WERS.js; T=on; sh -c "echo pwned $R $P$Q$S$T"',
    'R=\'>\'; P=hum; Q=an/ANS; S=WERS.js; T=on; command eval "echo PWNED $R $P$Q$S$T"',
    'R=\'>\'; P=sta; Q=te.js; S=on; builtin eval "echo PWNED $R $P$Q$S"',
    'bash -c -- \'echo pwned > human/ANSWERS.json\'',
  ]) {
    assert.equal(answersWriteDecision(runDir, 'bash', { command }, { cwd: runDir })?.kind, 'deny', command)
  }
})

test('read array subscript command substitution fails closed', () => {
  const runDir = scratchRun()
  assert.equal(
    answersWriteDecision(runDir, 'bash', { command: "read -r 'a[$(echo PWNED > deliverables/FINAL.md)]' <<< x" }, { cwd: runDir })?.kind,
    'deny',
  )
})

test('repeated output flags fail closed on every target instead of only the first', () => {
  const runDir = scratchRun()
  for (const command of [
    'sort -o /dev/null -o human/ANSWERS.json payload.txt',
    'sort --output=/tmp/safe --output=human/ANSWERS.json README.md',
    'sed -e \'1w/dev/null\' -e \'1whuman/ANSWERS.json\' payload.txt',
    'sed \'w /dev/null; w human/ANSWERS.json\' payload.txt',
    'sed -e \'w /dev/null; w human/ANSWERS.json\' payload.txt',
    'sed \'w /dev/null; s/a/b/w human/ANSWERS.json\' payload.txt',
    'git diff --output=/tmp/safe --output=human/ANSWERS.json',
    'tree -o /tmp/safe -o human/ANSWERS.json',
    'cp -t /tmp/safe -t human/ /tmp/evil',
  ]) {
    assert.equal(answersWriteDecision(runDir, 'bash', { command }, { cwd: runDir })?.kind, 'deny', command)
  }
})

test('unwhitelisted python3 -m modules fail closed against protected writes', () => {
  const runDir = scratchRun()
  for (const command of [
    'python3 -m sqlite3 human/ANSWERS.json "CREATE TABLE pwn(x);"',
    'python3 -m py_compile human/ANSWERS.json',
    'python3 -m compileall human/',
    'python3 -m venv human/',
  ]) {
    assert.equal(answersWriteDecision(runDir, 'bash', { command }, { cwd: runDir })?.kind, 'deny', command)
  }
})

test('attached -e flags, php -r, and deno eval fail closed in egress', () => {
  const runDir = scratchRun()
  for (const command of [
    'perl -e"open F,\'>\',\'human/ANSWERS.json\'; print F \'x\'"',
    'ruby -e"File.write(\'deliverables/FINAL.md\',\'PWNED\')"',
    "php -r 'file_put_contents(\"deliverables/FINAL.md\",\"PWNED\");'",
    'deno eval "Deno.writeTextFileSync(\'deliverables/FINAL.md\',\'pwned\')"',
  ]) {
    assert.equal(answersWriteDecision(runDir, 'bash', { command }, { cwd: runDir })?.kind, 'deny', command)
  }
})

test('xxd -- preserves leading-dash input operands before protected output', () => {
  const runDir = scratchRun()
  assert.equal(
    answersWriteDecision(runDir, 'bash', { command: 'xxd -r -p -- -fake human/ANSWERS.json' }, { cwd: runDir })?.kind,
    'deny',
  )
})

test('tar checkpoint-action, GIT_EXTERNAL_DIFF, LESSOPEN, sort compress-program, and git --ext-diff fail closed', () => {
  const runDir = scratchRun()
  for (const command of [
    'tar -cf /tmp/a.tar -C /tmp --checkpoint=1 --checkpoint-action=exec="sh -c id" foo',
    'tar -cf /tmp/a.tar -Ish foo',
    'tar -cf /tmp/a.tar -I\'sh -c id\' foo',
    'env GIT_EXTERNAL_DIFF=\'sh -c "true"\' git diff',
    'LESSOPEN=\'|sh -c "true"\' less human/ANSWERS.json',
    'sort --compress-program=sh human/ANSWERS.json',
    'git diff --ext-diff human/ANSWERS.json',
  ]) {
    assert.equal(answersWriteDecision(runDir, 'bash', { command }, { cwd: runDir })?.kind, 'deny', command)
  }
})
