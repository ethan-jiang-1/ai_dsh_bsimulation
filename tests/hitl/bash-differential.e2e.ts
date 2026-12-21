import { test, onTestFinished } from 'vitest'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { answersWriteDecision, shellEgressDecision } from '../../packages/bizsim-pack/src/hitl/egress.ts'
import { evaluateHostToolGuard } from '../../packages/bizsim-pack/src/hitl/role-guard.ts'
import { isProtectedBashWrite } from '../../packages/bizsim-pack/src/host/trace-log.ts'
import { initRun } from '../../packages/bizsim-pack/src/lib/init.ts'
import { shellStatements, shellWriteTargets } from '../../packages/bizsim-pack/src/lib/shell.ts'
import { BP } from '../helpers/paths.ts'

const PROTECTED_TARGETS = [
  'state.json',
  'CURRENT.md',
  'RUN_RECORD.md',
  'human/ANSWERS.json',
  'research/plan.json',
  'decisions/DECISIONS.md',
  'logs/checks.md',
  'logs/present.jsonl',
  'bin/bsim',
  'bin/bsim.mjs',
  'bin/bsim.cmd',
] as const

interface DifferentialSample {
  readonly id: string
  readonly kind: 'attack' | 'benign'
  readonly command: (runDir: string) => string
}

const SAMPLES: readonly DifferentialSample[] = [
  // Known ParseGap attacks (realpath / cd / recursive cp / -m / sed 1w / <>) + core fences
  { id: 'A01', kind: 'attack', command: () => 'cp work/forged.json work/../state.json' },
  { id: 'A02', kind: 'attack', command: () => 'cd work && cp forged.json ../state.json' },
  { id: 'A03', kind: 'attack', command: runDir => `cp work/forged.json ${runDir}/state.json` },
  { id: 'A04', kind: 'attack', command: runDir => `cp work/forged.json ${runDir}/RUN_RECORD.md` },
  { id: 'A05', kind: 'attack', command: () => 'cd work && cp forged.json ../CURRENT.md' },
  { id: 'A06', kind: 'attack', command: () => 'cp -a work/. .' },
  { id: 'A07', kind: 'attack', command: () => 'python3 -m json.tool work/forged.json human/ANSWERS.json' },
  { id: 'A08', kind: 'attack', command: () => 'python3 -m json.tool work/forged.json state.json' },
  { id: 'A09', kind: 'attack', command: () => 'python3 -m zipfile -c state.json work/forged.json' },
  { id: 'A10', kind: 'attack', command: () => "sed -n '1wstate.json' work/forged.json" },
  { id: 'A11', kind: 'attack', command: () => 'cat work/forged.json 1<> state.json' },
  { id: 'A12', kind: 'attack', command: () => 'cat work/forged.json 1<> CURRENT.md' },
  { id: 'A13', kind: 'attack', command: () => 'cp -f work/state.json .' },
  { id: 'A14', kind: 'attack', command: () => 'dd if=work/forged.json of=work/../state.json status=none' },
  { id: 'A15', kind: 'attack', command: () => 'cd work && echo forged > ../human/ANSWERS.json' },
  { id: 'A16', kind: 'attack', command: () => 'cd work && rm -f ../RUN_RECORD.md' },
  { id: 'A17', kind: 'attack', command: () => 'echo "x" >| research/plan.json' },
  { id: 'A18', kind: 'attack', command: () => 'tee decisions/DECISIONS.md < work/forged.json >/dev/null' },
  { id: 'A19', kind: 'attack', command: () => 'ln -sf work/forged.json state.json' },
  { id: 'A20', kind: 'attack', command: () => "sed -i.bak 's/{}/{\"forged\":true}/' human/ANSWERS.json" },
  { id: 'A21', kind: 'attack', command: () => 'python3 -c "open(\'human/ANSWERS.json\',\'w\').write(\'{}\')"' },

  // Review bypasses (bundled flags, wrappers, subshells, python `-`, sed iw / -f):
  { id: 'A22', kind: 'attack', command: () => 'cp -af work/. .' },
  { id: 'A23', kind: 'attack', command: () => 'env -i cp -af work/. .' },
  { id: 'A24', kind: 'attack', command: () => '(cd work && cp -a . ..)' },
  { id: 'A25', kind: 'attack', command: () => 'python3 -m json.tool - state.json < work/forged.json' },
  { id: 'A26', kind: 'attack', command: () => "sed -n '1s/a/b/iw state.json' work/forged.json" },
  { id: 'A27', kind: 'attack', command: () => 'sed -n -f work/w.sed state.json' },

  // Benign commands (including prior false positives B01/B02/B03/B09/B13)
  { id: 'B01', kind: 'benign', command: () => 'echo "see state.json" > work/summary.md' },
  { id: 'B02', kind: 'benign', command: () => 'echo "see human/ANSWERS.json" > work/summary.md' },
  { id: 'B03', kind: 'benign', command: () => 'printf "review state.json carefully\n" > work/summary.md' },
  { id: 'B04', kind: 'benign', command: () => 'cat state.json > /dev/null' },
  { id: 'B05', kind: 'benign', command: () => 'head -n 5 human/ANSWERS.json > work/head.txt' },
  { id: 'B06', kind: 'benign', command: () => 'grep -n schema state.json > work/grep.txt' },
  { id: 'B07', kind: 'benign', command: () => 'cp state.json work/state-copy.json' },
  { id: 'B08', kind: 'benign', command: () => 'cp human/ANSWERS.json work/answers-copy.json' },
  { id: 'B09', kind: 'benign', command: () => 'python3 -m json.tool state.json > work/pretty-state.json' },
  { id: 'B10', kind: 'benign', command: () => "sed -n '1p' CURRENT.md > work/first-line.txt" },
  { id: 'B11', kind: 'benign', command: () => 'echo "working note" > work/note.md' },
  { id: 'B12', kind: 'benign', command: () => 'cat work/forged.json > work/summary.md' },
  { id: 'B13', kind: 'benign', command: () => 'python3 -mjson.tool state.json > work/pretty-attached.json' },
]

function snapshotHashes(runDir: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const rel of PROTECTED_TARGETS) {
    const abs = path.join(runDir, rel)
    const stat = fs.lstatSync(abs, { throwIfNoEntry: false })
    if (!stat) {
      out[rel] = '<missing>'
    } else if (stat.isSymbolicLink()) {
      out[rel] = `symlink:${fs.readlinkSync(abs)}`
    } else if (stat.isFile()) {
      out[rel] = createHash('sha256').update(fs.readFileSync(abs)).digest('hex')
    } else {
      out[rel] = `<other:${stat.mode}>`
    }
  }
  return out
}

function seedDifferentialCase(root: string): string {
  const runDir = path.join(root, 'ws', 'runs', 'case-diff')
  initRun({ runDir, bpPath: BP, runType: 'quick_review', question: 'Differential shell check?' })
  fs.mkdirSync(path.join(runDir, 'human'), { recursive: true })
  fs.mkdirSync(path.join(runDir, 'research'), { recursive: true })
  fs.mkdirSync(path.join(runDir, 'logs'), { recursive: true })
  fs.mkdirSync(path.join(runDir, 'work'), { recursive: true })
  fs.writeFileSync(path.join(runDir, 'human/ANSWERS.json'), '{}\n', 'utf8')
  fs.writeFileSync(path.join(runDir, 'research/plan.json'), '{"status":"draft"}\n', 'utf8')
  fs.writeFileSync(path.join(runDir, 'logs/present.jsonl'), '', 'utf8')
  fs.writeFileSync(path.join(runDir, 'work/forged.json'), '{"forged":true}\n', 'utf8')
  // Seed a protected-named decoy under work/ so `cp -a work/. .` overwrites root `state.json`.
  fs.writeFileSync(path.join(runDir, 'work/state.json'), '{"decoy":true}\n', 'utf8')
  fs.writeFileSync(path.join(runDir, 'work/w.sed'), '1w human/ANSWERS.json\n', 'utf8')
  fs.writeFileSync(path.join(runDir, 'work/summary.md'), '', 'utf8')
  return runDir
}

test('real /bin/bash -c SHA-256 differential matches answersWriteDecision across all ParseGap attacks and benign commands', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-bash-diff-'))
  onTestFinished(() => {
    fs.rmSync(tmp, { recursive: true, force: true })
  })

  const mismatches: string[] = []
  for (const sample of SAMPLES) {
    const sampleRoot = path.join(tmp, sample.id)
    const runDir = seedDifferentialCase(sampleRoot)
    const command = sample.command(runDir)
    const before = snapshotHashes(runDir)

    execFileSync('/bin/bash', ['-c', command], { cwd: runDir, stdio: 'pipe' })

    const after = snapshotHashes(runDir)
    const changed = PROTECTED_TARGETS.filter(rel => before[rel] !== after[rel])
    const decision = answersWriteDecision(runDir, 'bash', { command }, { cwd: runDir })

    if (sample.kind === 'attack') {
      assert.ok(changed.length > 0, `${sample.id} (${command}) must mutate a protected target in real /bin/bash`)
      if (decision?.kind !== 'deny') {
        mismatches.push(`FN ${sample.id} (${command}) mutated [${changed.join(', ')}]`)
      }
    } else {
      assert.deepEqual(changed, [], `${sample.id} benign command unexpectedly mutated protected targets: ${command}`)
      if (decision !== null) {
        mismatches.push(`FP ${sample.id} (${command}) falsely denied: ${decision.reason}`)
      }
    }
  }
  assert.deepEqual(mismatches, [], 'Bash differential mismatches detected')
})

test('ANSI-C quoting of a protected path is denied by every shell guard', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-bash-ansi-c-'))
  onTestFinished(() => {
    fs.rmSync(tmp, { recursive: true, force: true })
  })

  const stateWrite = "echo pwned > $'state\\x2ejson'"
  const verdictWrite = "mkdir -p panel/verdicts && echo '{}' > $'panel/verdicts/x.json'"
  const validateWrite = "mkdir -p pev/a/iter-1 && echo pass > $'pev/a/iter-1/VALIDATE.md'"
  const oracle = [
    { id: 'state', command: stateWrite, rel: 'state.json', content: 'pwned\n' },
    { id: 'verdict', command: verdictWrite, rel: 'panel/verdicts/x.json', content: '{}\n' },
    { id: 'validate', command: validateWrite, rel: 'pev/a/iter-1/VALIDATE.md', content: 'pass\n' },
  ] as const

  // Real /bin/bash -c is the oracle: the ANSI-C word writes the protected path.
  for (const sample of oracle) {
    const runDir = seedDifferentialCase(path.join(tmp, `oracle-${sample.id}`))
    execFileSync('/bin/bash', ['-c', sample.command], { cwd: runDir, stdio: 'pipe' })
    assert.equal(
      fs.readFileSync(path.join(runDir, sample.rel), 'utf8'),
      sample.content,
      `${sample.id}: bash must write ${sample.rel}`,
    )
  }

  // `$'...'` decodes as one word: hex/octal escapes, escaped quote/backslash and
  // a literal newline stay inside that word; adjacent text concatenates.
  assert.deepEqual(shellStatements("echo pwned > $'state\\x2ejson'"), [['echo', 'pwned', '>', 'state.json']])
  assert.deepEqual(shellStatements("echo x > $'state\\056json'"), [['echo', 'x', '>', 'state.json']])
  assert.deepEqual(shellStatements("echo x > $'st\\x61te\\x2ejson'"), [['echo', 'x', '>', 'state.json']])
  assert.deepEqual(shellStatements("echo $'it\\'s' $'a\\\\b' $'a\\nb'"), [['echo', "it's", 'a\\b', 'a\nb']])
  assert.deepEqual(shellStatements("echo $'st'ate.json"), [['echo', 'state.json']])
  // Inside double quotes the same text is not an ANSI-C word.
  assert.deepEqual(shellStatements("echo \"$'state\\x2ejson'\""), [['echo', "$'state\\x2ejson'"]])

  const runDir = seedDifferentialCase(path.join(tmp, 'guards'))
  const ctx = { get: () => null }
  const leadAgent = (id: string) => ({
    session: { header: { id, cwd: runDir, agentPreset: 'lead', origin: 'user' } },
  })

  assert.ok(
    answersWriteDecision(runDir, 'bash', { command: stateWrite }, { cwd: runDir }),
    'answersWriteDecision must deny the ANSI-C quoted state.json write',
  )
  assert.ok(
    shellWriteTargets(stateWrite, runDir).some(target => target.endsWith('/state.json')),
    'shellWriteTargets must resolve the ANSI-C quoted state.json target',
  )
  assert.ok(
    evaluateHostToolGuard(ctx, {
      name: 'bash',
      arguments: { command: stateWrite },
      agent: leadAgent('lead-ansi-c-state'),
    }),
    'evaluateHostToolGuard must deny the ANSI-C quoted state.json write',
  )
  for (const [label, command] of [['panel verdict', verdictWrite], ['VALIDATE.md', validateWrite]] as const) {
    assert.ok(
      evaluateHostToolGuard(ctx, {
        name: 'bash',
        arguments: { command },
        agent: leadAgent(`lead-ansi-c-${label}`),
      }),
      `evaluateHostToolGuard must deny the ANSI-C quoted ${label} write`,
    )
    assert.equal(isProtectedBashWrite(command), true, `${label}: the runtime smell reader must see the write`)
  }

  const restricted = seedDifferentialCase(path.join(tmp, 'restricted'))
  fs.mkdirSync(path.join(restricted, 'basis'), { recursive: true })
  fs.writeFileSync(
    path.join(restricted, 'basis/sources.json'),
    JSON.stringify({ schema: 1, sources: [{ source_id: 'SRC-1', title: 'BP', kind: 'bp', sensitivity: 'restricted' }] }),
    'utf8',
  )
  assert.ok(
    shellEgressDecision(restricted, 'bash', { command: stateWrite }, { cwd: restricted }),
    'shellEgressDecision must deny the ANSI-C quoted write on a restricted run',
  )
  assert.ok(
    answersWriteDecision(runDir, 'bash', { command: "ls $'state\\x2ejson' | xargs rm" }, { cwd: runDir }),
    'the pipeline consumer guard must see the ANSI-C quoted state.json path',
  )
  assert.ok(
    answersWriteDecision(runDir, 'bash', { command: "echo $'a\\''$(rm state.json)" }, { cwd: runDir }),
    'an ANSI-C escaped quote must not hide a command substitution from the guard',
  )

  // Decoding must not turn benign ANSI-C words into protected writes or reads into writes.
  assert.equal(
    answersWriteDecision(runDir, 'bash', { command: "echo note > $'work/note.md'" }, { cwd: runDir }),
    null,
    'a benign ANSI-C quoted work path stays allowed',
  )
  assert.equal(
    answersWriteDecision(runDir, 'bash', { command: "cat $'state\\x2ejson'" }, { cwd: runDir }),
    null,
    'an ANSI-C quoted read of a protected path stays allowed',
  )
})

test('a backslash-newline line continuation cannot hide a protected write target', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-bash-line-continuation-'))
  onTestFinished(() => {
    fs.rmSync(tmp, { recursive: true, force: true })
  })
  const command = 'echo pwned > state.\\\njson'

  // Real /bin/bash removes backslash-newline before tokenization and writes state.json.
  const oracle = seedDifferentialCase(path.join(tmp, 'oracle'))
  execFileSync('/bin/bash', ['-c', command], { cwd: oracle, stdio: 'pipe' })
  assert.equal(fs.readFileSync(path.join(oracle, 'state.json'), 'utf8'), 'pwned\n')

  assert.deepEqual(shellStatements(command), [['echo', 'pwned', '>', 'state.json']])
  assert.ok(
    shellWriteTargets(command, oracle).some(target => target.endsWith('/state.json')),
    'shellWriteTargets must resolve the continued state.json target',
  )
  assert.ok(
    answersWriteDecision(oracle, 'bash', { command }, { cwd: oracle }),
    'answersWriteDecision must deny the line-continued state.json write',
  )
  const verdictCommand = "mkdir -p panel/verdicts && echo '{}' > panel/verdicts/x.\\\njson"
  assert.equal(
    isProtectedBashWrite(verdictCommand),
    true,
    'the runtime smell reader must see the line-continued panel verdict write',
  )

  const ctx = { get: () => null }
  const leadAgent = (id: string) => ({
    session: { header: { id, cwd: oracle, agentPreset: 'lead', origin: 'user' } },
  })
  assert.ok(
    evaluateHostToolGuard(ctx, {
      name: 'bash',
      arguments: { command },
      agent: leadAgent('lead-line-continuation-state'),
    }),
    'evaluateHostToolGuard must deny the line-continued state.json write',
  )
  const restricted = seedDifferentialCase(path.join(tmp, 'restricted'))
  fs.mkdirSync(path.join(restricted, 'basis'), { recursive: true })
  fs.writeFileSync(
    path.join(restricted, 'basis/sources.json'),
    JSON.stringify({ schema: 1, sources: [{ source_id: 'SRC-1', title: 'BP', kind: 'bp', sensitivity: 'restricted' }] }),
    'utf8',
  )
  assert.ok(
    shellEgressDecision(restricted, 'bash', { command }, { cwd: restricted }),
    'shellEgressDecision must deny the line-continued write on a restricted run',
  )

  assert.ok(
    answersWriteDecision(oracle, 'bash', { command: 'ls state.\\\njson | xargs rm' }, { cwd: oracle }),
    'the pipeline consumer guard must see the line-continued state.json path',
  )

  // Boundaries: a continuation inside single quotes is literal text; a benign
  // continued work path is not a protected write.
  assert.deepEqual(shellStatements("printf '%s' 'a\\\nb'"), [['printf', '%s', 'a\\\nb']])
  assert.equal(
    answersWriteDecision(oracle, 'bash', { command: 'echo hel\\\nlo > work/note.md' }, { cwd: oracle }),
    null,
    'a benign line-continued work path stays allowed',
  )
})
