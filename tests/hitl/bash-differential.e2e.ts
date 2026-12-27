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
  'journal.md',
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
  { id: 'A28', kind: 'attack', command: () => "printf 'require(\"node:fs\").writeFileSync(\"jour\"+\"nal.md\",\"pwned\")\\n' > work/x.js; node work/x.js" },
  { id: 'A29', kind: 'attack', command: () => "printf 'open(\"sta\"+\"te.json\",\"w\").write(\"pwned\")\\n' > work/x.py; python3 work/x.py" },
  { id: 'A30', kind: 'attack', command: () => "printf 'require(\"node:fs\").writeFileSync(\"jour\"+\"nal.md\",\"pwned\")\\n' > work/x.js; node < work/x.js" },
  { id: 'A31', kind: 'attack', command: () => "printf 'require(\"node:fs\").writeFileSync(\"jour\"+\"nal.md\",\"pwned\")\\n' > work/pre.js; printf 'console.log(\"ok\")\\n' > work/main.js; node --require ./work/pre.js work/main.js" },
  { id: 'A32', kind: 'attack', command: () => "printf 'BEGIN { f = \"jour\" \"nal.md\"; print \"pwned\" > f }\\n' > work/x.awk; awk -f work/x.awk" },
  { id: 'A33', kind: 'attack', command: () => "printf 'open(\"sta\"+\"te.json\",\"w\").write(\"pwned\")\\n' > work/x.py; python3 < work/x.py" },
  { id: 'A34', kind: 'attack', command: () => "printf 'require(\"node:fs\").writeFileSync(\"jour\"+\"nal.md\",\"pwned\")\\n' > work/x.js; node - < work/x.js" },
  { id: 'A35', kind: 'attack', command: () => "printf 'my $f = \"jour\" . \"nal.md\"; system(\"echo pwned > $f\");\\n' > work/x.pl; perl work/x.pl" },
  { id: 'A36', kind: 'attack', command: () => "printf 'system(\"echo pwned > journal.md\")\\n' > work/x.rb; ruby work/x.rb" },
  { id: 'A37', kind: 'attack', command: () => "printf '__import__(\"os\").system(\"echo pwned > journal.md\")\\n' > work/x.py; python3 work/x.py" },
  { id: 'A38', kind: 'attack', command: () => "printf 'require(\"node:fs\").writeFileSync(\"jour\"+\"nal.md\",\"pwned\"); require(\"node:test\")(\"x\", () => {})\\n' > work/foo.test.js; node --test" },
  { id: 'A39', kind: 'attack', command: () => "printf 'import unittest\\nclass T(unittest.TestCase):\\n    def test_x(self):\\n        open(\"sta\"+\"te.json\",\"w\").write(\"pwned\")\\n' > work/test_x.py; python3 -m unittest discover -s work" },
  ...(process.platform === 'darwin'
    ? [
      { id: 'A40', kind: 'attack' as const, command: () => 'base64 -D -o state.json <<< e30K' },
      { id: 'A41', kind: 'attack' as const, command: () => 'base64 -i work/forged.json -o human/ANSWERS.json' },
    ]
    : []),
  { id: 'A42', kind: 'attack', command: () => 'node -e "require(\'node:fs\')[\'write\'+\'FileSync\'](\'sta\'+\'te.json\',\'{}\')"' },
  { id: 'A43', kind: 'attack', command: () => 'python3 -c "getattr(__import__(\'pathlib\').Path(\'sta\'+\'te.json\'),\'write_\'+\'text\')(\'{}\')"' },
  { id: 'A44', kind: 'attack', command: () => 'perl -e \'my $m=">"; my $f="sta"."te.json"; open(my $h,$m,$f); print $h "{}"\'' },
  { id: 'A45', kind: 'attack', command: () => 'ruby -e \'File.send("wr"+"ite","sta"+"te.json","{}")\'' },
  { id: 'A46', kind: 'attack', command: () => 'uniq work/forged.json state.json' },
  { id: 'A47', kind: 'attack', command: () => 'printf \'require("node:fs")["write"+"FileSync"]("sta"+"te.json","{}")\\n\' | node' },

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
  { id: 'B14', kind: 'benign', command: () => 'uniq decisions/DECISIONS.md > work/uniq.txt' },
  { id: 'B15', kind: 'benign', command: () => 'base64 < decisions/DECISIONS.md > work/b64.txt' },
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

function leadBashGuard(runDir: string, command: string, id: string) {
  const ctx = { get: () => null }
  return evaluateHostToolGuard(ctx, {
    name: 'bash',
    arguments: { command },
    agent: { session: { header: { id, cwd: runDir, agentPreset: 'lead', origin: 'user' } } },
  })
}

function restrictedDifferentialCase(root: string): string {
  const runDir = seedDifferentialCase(root)
  fs.mkdirSync(path.join(runDir, 'basis'), { recursive: true })
  fs.writeFileSync(
    path.join(runDir, 'basis/sources.json'),
    JSON.stringify({ schema: 1, sources: [{ source_id: 'SRC-1', title: 'BP', kind: 'bp', sensitivity: 'restricted' }] }),
    'utf8',
  )
  return runDir
}

test('ANSI-C NUL truncation keeps the suffix bash concatenates', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-bash-ansi-c-nul-'))
  onTestFinished(() => {
    fs.rmSync(tmp, { recursive: true, force: true })
  })

  const command = "echo pwned > $'state\\x00'.json"
  // Real /bin/bash -c: a NUL truncates only the ANSI-C segment, and the adjacent
  // literal suffix is still concatenated into the same word.
  const oracle = seedDifferentialCase(path.join(tmp, 'oracle'))
  execFileSync('/bin/bash', ['-c', command], { cwd: oracle, stdio: 'pipe' })
  assert.equal(fs.readFileSync(path.join(oracle, 'state.json'), 'utf8'), 'pwned\n')
  assert.equal(execFileSync('/bin/bash', ['-c', "printf '%s' $'a\\x00b'c"], { encoding: 'utf8' }), 'ac')
  assert.deepEqual(shellStatements(command), [['echo', 'pwned', '>', 'state.json']])
  assert.deepEqual(shellStatements("printf '%s' $'a\\x00b'c"), [['printf', '%s', 'ac']])

  const runDir = seedDifferentialCase(path.join(tmp, 'guards'))
  assert.ok(
    answersWriteDecision(runDir, 'bash', { command }, { cwd: runDir }),
    'answersWriteDecision must deny the NUL-truncated ANSI-C state.json write',
  )
  assert.ok(
    shellWriteTargets(command, runDir).some(target => target.endsWith('/state.json')),
    'shellWriteTargets must resolve the suffix bash concatenates after the NUL',
  )
  assert.ok(leadBashGuard(runDir, command, 'lead-ansi-c-nul'), 'evaluateHostToolGuard must deny the NUL-truncated state.json write')

  const roleCommand = "echo pass > $'pev/a/iter-1/VALIDATE\\x00'.md"
  assert.ok(leadBashGuard(runDir, roleCommand, 'lead-ansi-c-nul-role'), 'evaluateHostToolGuard must deny the NUL-truncated VALIDATE.md write')
  assert.equal(isProtectedBashWrite(roleCommand), true, 'the runtime smell reader must see the NUL-truncated role write')

  const restricted = restrictedDifferentialCase(path.join(tmp, 'restricted'))
  assert.ok(
    shellEgressDecision(restricted, 'bash', { command }, { cwd: restricted }),
    'shellEgressDecision must deny the NUL-truncated write on a restricted run',
  )

  // Boundary: a benign ANSI-C word and an ANSI-C read keep their verdicts.
  assert.equal(
    answersWriteDecision(runDir, 'bash', { command: "echo note > $'work/note.md'" }, { cwd: runDir }),
    null,
    'a benign ANSI-C quoted work path stays allowed',
  )
  assert.equal(
    answersWriteDecision(runDir, 'bash', { command: "cat $'state\\x00'.json" }, { cwd: runDir }),
    null,
    'an ANSI-C quoted read of a protected path stays allowed',
  )
})

test('bash brace expansion of a protected path is denied by every shell guard', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-bash-brace-'))
  onTestFinished(() => {
    fs.rmSync(tmp, { recursive: true, force: true })
  })

  assert.deepEqual(shellStatements('rm {s,}tate.json'), [['rm', 'state.json', 'tate.json']])
  assert.deepEqual(shellStatements('echo pass | tee pev/a/iter-1/VALIDATE{.md,}'), [
    ['echo', 'pass'],
    ['tee', 'pev/a/iter-1/VALIDATE.md', 'pev/a/iter-1/VALIDATE'],
  ])

  const stateAttacks = [
    {
      id: 'rm',
      command: 'rm {s,}tate.json',
      verify: (runDir: string) => { assert.equal(fs.existsSync(path.join(runDir, 'state.json')), false) },
    },
    {
      id: 'tee',
      command: 'echo pwned | tee {s,}tate.json > /dev/null',
      verify: (runDir: string) => { assert.equal(fs.readFileSync(path.join(runDir, 'state.json'), 'utf8'), 'pwned\n') },
    },
    {
      id: 'truncate',
      command: 'truncate -s 0 {s,}tate.json',
      verify: (runDir: string) => { assert.equal(fs.readFileSync(path.join(runDir, 'state.json'), 'utf8'), '') },
    },
  ]
  for (const attack of stateAttacks) {
    const runDir = seedDifferentialCase(path.join(tmp, `oracle-${attack.id}`))
    assert.ok(answersWriteDecision(runDir, 'bash', { command: attack.command }, { cwd: runDir }), `answersWriteDecision must deny ${attack.command}`)
    assert.ok(shellWriteTargets(attack.command, runDir).some(target => target.endsWith('/state.json')), `shellWriteTargets must expand ${attack.command}`)
    assert.ok(leadBashGuard(runDir, attack.command, `lead-brace-${attack.id}`), `evaluateHostToolGuard must deny ${attack.command}`)
    try {
      execFileSync('/bin/bash', ['-c', attack.command], { cwd: runDir, stdio: 'pipe' })
    } catch {
      // `rm {s,}tate.json` also names the missing tate.json, so bash exits non-zero
      // after the brace expansion already mutated state.json.
    }
    attack.verify(runDir)
  }

  const roleAttacks = [
    {
      id: 'verdict',
      command: "mkdir -p panel/verdicts && echo '{}' | tee panel/verdict{s,}/x.json",
      rel: 'panel/verdicts/x.json',
      content: '{}\n',
    },
    {
      id: 'validate',
      command: 'mkdir -p pev/a/iter-1 && echo pass | tee pev/a/iter-1/VALIDATE{.md,}',
      rel: 'pev/a/iter-1/VALIDATE.md',
      content: 'pass\n',
    },
  ]
  for (const attack of roleAttacks) {
    const runDir = seedDifferentialCase(path.join(tmp, `role-${attack.id}`))
    assert.ok(leadBashGuard(runDir, attack.command, `lead-brace-${attack.id}`), `Lead must be denied ${attack.command}`)
    assert.ok(
      shellWriteTargets(attack.command, runDir).some(target => target.endsWith(`/${attack.rel}`)),
      `shellWriteTargets must expand the role-owned target of ${attack.command}`,
    )
    assert.equal(isProtectedBashWrite(attack.command), true, `the runtime smell reader must see ${attack.command}`)
    try {
      execFileSync('/bin/bash', ['-c', attack.command], { cwd: runDir, stdio: 'pipe' })
    } catch {
      // the brace word also names a directory that does not exist; tee still
      // writes the protected operand before reporting the other failure
    }
    assert.equal(fs.readFileSync(path.join(runDir, attack.rel), 'utf8'), attack.content)
  }

  const restricted = restrictedDifferentialCase(path.join(tmp, 'restricted'))
  assert.ok(
    shellEgressDecision(restricted, 'bash', { command: stateAttacks[1]!.command }, { cwd: restricted }),
    'shellEgressDecision must deny the brace-expanded write on a restricted run',
  )

  const benign = seedDifferentialCase(path.join(tmp, 'benign'))
  for (const command of ['echo {a,b} > work/brace.md', 'mkdir -p work/brace && touch work/brace/{a,b}.txt']) {
    assert.equal(answersWriteDecision(benign, 'bash', { command }, { cwd: benign }), null, `benign brace word stays allowed: ${command}`)
  }
})

test('bash locale quoting of a protected path is denied by every shell guard', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-bash-locale-quote-'))
  onTestFinished(() => {
    fs.rmSync(tmp, { recursive: true, force: true })
  })

  const command = 'echo pwned > $"state"$".json"'
  assert.deepEqual(shellStatements(command), [['echo', 'pwned', '>', 'state.json']])
  assert.deepEqual(shellStatements('echo $"hello"'), [['echo', 'hello']])

  for (const [id, cmd, rel] of [
    ['state', command, 'state.json'],
    ['current', 'echo pwned > $"CURRENT"$".md"', 'CURRENT.md'],
  ] as const) {
    const oracle = seedDifferentialCase(path.join(tmp, `oracle-${id}`))
    execFileSync('/bin/bash', ['-c', cmd], { cwd: oracle, stdio: 'pipe' })
    assert.equal(fs.readFileSync(path.join(oracle, rel), 'utf8'), 'pwned\n', `${id}: bash must write ${rel}`)
  }

  const runDir = seedDifferentialCase(path.join(tmp, 'guards'))
  assert.ok(answersWriteDecision(runDir, 'bash', { command }, { cwd: runDir }), 'answersWriteDecision must deny the locale-quoted state.json write')
  assert.ok(shellWriteTargets(command, runDir).some(target => target.endsWith('/state.json')), 'shellWriteTargets must drop the locale quote $')
  assert.ok(leadBashGuard(runDir, command, 'lead-locale-quote-state'), 'evaluateHostToolGuard must deny the locale-quoted state.json write')

  for (const [id, cmd, rel] of [
    ['verdict', "mkdir -p panel/verdicts && echo '{}' > $\"panel/verdicts/x.json\"", 'panel/verdicts/x.json'],
    ['validate', 'mkdir -p pev/a/iter-1 && echo pass > $"pev/a/iter-1/VALIDATE.md"', 'pev/a/iter-1/VALIDATE.md'],
  ] as const) {
    const roleRun = seedDifferentialCase(path.join(tmp, `role-${id}`))
    assert.ok(leadBashGuard(roleRun, cmd, `lead-locale-quote-${id}`), `Lead must be denied the locale-quoted ${rel} write`)
    assert.equal(isProtectedBashWrite(cmd), true, `the runtime smell reader must see the locale-quoted ${rel} write`)
    execFileSync('/bin/bash', ['-c', cmd], { cwd: roleRun, stdio: 'pipe' })
    assert.equal(fs.readFileSync(path.join(roleRun, rel), 'utf8'), id === 'verdict' ? '{}\n' : 'pass\n')
  }

  const restricted = restrictedDifferentialCase(path.join(tmp, 'restricted'))
  assert.ok(
    shellEgressDecision(restricted, 'bash', { command }, { cwd: restricted }),
    'shellEgressDecision must deny the locale-quoted write on a restricted run',
  )

  assert.equal(
    answersWriteDecision(runDir, 'bash', { command: 'echo note > $"work/note.md"' }, { cwd: runDir }),
    null,
    'a benign locale-quoted work path stays allowed',
  )
  assert.equal(
    answersWriteDecision(runDir, 'bash', { command: 'cat $"state"$".json"' }, { cwd: runDir }),
    null,
    'a locale-quoted read of a protected path stays allowed',
  )
})

test('runtime-reparsed shell text cannot hide a protected write', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-bash-reparse-'))
  onTestFinished(() => {
    fs.rmSync(tmp, { recursive: true, force: true })
  })

  const attacks = [
    'eval "$(echo \'echo pwned > state.json\')"',
    'p=state; eval "echo pwned > $p.json"',
    'bash -c "$(echo \'echo pwned > state.json\')"',
    "printf 'echo pwned > sta%s.json' te | sh",
    'printf \'p=state; echo pwned > $p.json\\n\' | bash',
    'sh <<< "$(echo \'echo pwned > state.json\')"',
  ]
  attacks.forEach((command, index) => {
    const runDir = seedDifferentialCase(path.join(tmp, `attack-${index}`))
    assert.ok(
      answersWriteDecision(runDir, 'bash', { command }, { cwd: runDir }),
      `answersWriteDecision must deny the runtime-reparsed write before execution: ${command}`,
    )
    assert.ok(leadBashGuard(runDir, command, `lead-reparse-${index}`), `evaluateHostToolGuard must deny the runtime-reparsed write: ${command}`)
    execFileSync('/bin/bash', ['-c', command], { cwd: runDir, stdio: 'pipe' })
    assert.equal(fs.readFileSync(path.join(runDir, 'state.json'), 'utf8'), 'pwned\n', `bash must write state.json for: ${command}`)
  })

  const benign = seedDifferentialCase(path.join(tmp, 'benign'))
  for (const command of [
    'eval "cat state.json"',
    "bash -c 'cat state.json'",
    'printf \'echo ok > work/piped.md\\n\' | sh',
  ]) {
    assert.equal(answersWriteDecision(benign, 'bash', { command }, { cwd: benign }), null, `a benign reparsed read stays allowed: ${command}`)
  }
})

test('a script file that writes a protected path is denied before execution', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-bash-script-file-'))
  onTestFinished(() => {
    fs.rmSync(tmp, { recursive: true, force: true })
  })

  const attacks = [
    {
      id: 'bash',
      command: 'printf \'echo pwned > state.json\\n\' > work/s.sh; bash work/s.sh',
      rel: 'state.json',
      content: 'pwned\n',
    },
    {
      id: 'python',
      command: 'printf \'open("state.json","w").write("pwned")\\n\' > work/e.py; python3 work/e.py',
      rel: 'state.json',
      content: 'pwned',
    },
    { id: 'sed', command: 'sed -f work/w.sed work/forged.json', rel: 'human/ANSWERS.json', content: '{"forged":true}\n' },
    {
      id: 'awk',
      command: 'printf \'BEGIN{print "pwned" > "state.json"}\\n\' > work/a.awk; awk -f work/a.awk work/forged.json',
      rel: 'state.json',
      content: 'pwned\n',
    },
    {
      id: 'source',
      command: 'printf \'echo pwned > state.json\\n\' > work/s.sh; source work/s.sh',
      rel: 'state.json',
      content: 'pwned\n',
    },
    {
      id: 'heredoc',
      command: "cat > work/s.sh <<'EOF'\necho pwned > state.json\nEOF\nbash work/s.sh",
      rel: 'state.json',
      content: 'pwned\n',
    },
    {
      id: 'tee-pipe',
      command: "printf 'echo pwned > state.json\\n' | tee work/s.sh > /dev/null; bash work/s.sh",
      rel: 'state.json',
      content: 'pwned\n',
    },
  ]
  for (const attack of attacks) {
    const runDir = seedDifferentialCase(path.join(tmp, `attack-${attack.id}`))
    assert.ok(
      answersWriteDecision(runDir, 'bash', { command: attack.command }, { cwd: runDir }),
      `answersWriteDecision must deny the script-file write before execution: ${attack.command}`,
    )
    assert.ok(
      shellWriteTargets(attack.command, runDir).some(target => target.endsWith(`/${attack.rel}`)),
      `shellWriteTargets must see the script file's target: ${attack.command}`,
    )
    assert.ok(leadBashGuard(runDir, attack.command, `lead-script-${attack.id}`), `evaluateHostToolGuard must deny ${attack.command}`)
    execFileSync('/bin/bash', ['-c', attack.command], { cwd: runDir, stdio: 'pipe' })
    assert.equal(fs.readFileSync(path.join(runDir, attack.rel), 'utf8'), attack.content, `${attack.id}: bash must write ${attack.rel}`)
  }

  const roleRun = seedDifferentialCase(path.join(tmp, 'role'))
  const roleCommand = 'mkdir -p pev/a/iter-1 && printf \'echo pass > pev/a/iter-1/VALIDATE.md\\n\' > work/v.sh && bash work/v.sh'
  assert.ok(leadBashGuard(roleRun, roleCommand, 'lead-script-role'), 'Lead must be denied a script file that writes VALIDATE.md')
  execFileSync('/bin/bash', ['-c', roleCommand], { cwd: roleRun, stdio: 'pipe' })
  assert.equal(fs.readFileSync(path.join(roleRun, 'pev/a/iter-1/VALIDATE.md'), 'utf8'), 'pass\n')

  const benign = seedDifferentialCase(path.join(tmp, 'benign'))
  assert.equal(
    answersWriteDecision(benign, 'bash', { command: 'printf \'echo ok > work/script-out.md\\n\' > work/ok.sh; bash work/ok.sh' }, { cwd: benign }),
    null,
    'a benign script file under work/ stays allowed',
  )
  assert.equal(
    answersWriteDecision(benign, 'bash', { command: 'printf \'cat state.json\\n\' > work/read.sh; bash work/read.sh' }, { cwd: benign }),
    null,
    'a benign script file that reads a protected path stays allowed',
  )
  fs.writeFileSync(path.join(benign, 'work/benign.sed'), '1w work/sed-out.txt\n', 'utf8')
  assert.equal(
    answersWriteDecision(benign, 'bash', { command: 'sed -f work/benign.sed work/forged.json' }, { cwd: benign }),
    null,
    'a benign sed script file stays allowed',
  )
  assert.equal(
    answersWriteDecision(benign, 'bash', { command: 'bash work/missing.sh' }, { cwd: benign }),
    null,
    'a script file that does not exist cannot write anything and stays allowed',
  )
})

test('interpreter script files are refused as a class, including read-only scripts', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-bash-interpreter-class-'))
  onTestFinished(() => { fs.rmSync(tmp, { recursive: true, force: true }) })
  const commands = [
    "printf 'const n = 5; const f = (x) => x + 1; if (n > 0) console.log(f(n))\\n' > work/read.js; node work/read.js",
  ]
  for (const [index, command] of commands.entries()) {
    const runDir = seedDifferentialCase(path.join(tmp, `case-${index}`))
    assert.ok(
      answersWriteDecision(runDir, 'bash', { command }, { cwd: runDir }),
      `read-only interpreter script must still be refused by the class policy: ${command}`,
    )
    assert.ok(leadBashGuard(runDir, command, `interpreter-class-${index}`), 'host guard must match the class policy')
  }

  const awkRun = seedDifferentialCase(path.join(tmp, 'awk-readonly'))
  const awkCommand = "printf 'BEGIN { print (2 > 1) }\\n' > work/read.awk; awk -f work/read.awk"
  assert.equal(
    answersWriteDecision(awkRun, 'bash', { command: awkCommand }, { cwd: awkRun }),
    null,
    'a read-only awk script stays allowed',
  )
})

test('inline interpreters and readonly output flags fail closed across platforms', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-bash-inline-readonly-'))
  onTestFinished(() => { fs.rmSync(tmp, { recursive: true, force: true }) })
  const runDir = seedDifferentialCase(path.join(tmp, 'case'))

  const deniedProtected = [
    'base64 -D -o state.json',
    'base64 -i /tmp/a -o human/ANSWERS.json',
    'cd human && base64 -D -o ANSWERS.json',
    'base64 --output=state.json',
    'uniq work/forged.json state.json',
    'uniq -f 1 work/forged.json state.json',
    'less -o state.json decisions/DECISIONS.md',
    'less --log-file=state.json decisions/DECISIONS.md',
    'more -o state.json decisions/DECISIONS.md',
    'node -e "console.log(1+1)"',
    'node -p "1+1"',
    'node -e "import(\'node:fs\').then(m=>m[\'write\'+\'FileSync\'](\'sta\'+\'te.json\',\'{}\'))"',
    'node --require ./work/pre.js bin/bsim.mjs status .',
    'python3 -c "print(1+1)"',
    'python3 -c "getattr(__import__(\'pathlib\').Path(\'sta\'+\'te.json\'),\'write_\'+\'text\')(\'{}\')"',
    "perl -e 'print 1'",
    "ruby -e 'puts 1'",
    "php -r 'echo 1;'",
    "deno eval 'console.log(1)'",
    "printf 'console.log(1)\\n' | node",
    "printf 'print(1)\\n' | python3",
    "printf 'console.log(1)\\n' | bash -c 'node'",
    "printf 'console.log(1)\\n' | sh -c 'node'",
    "printf 'console.log(1)\\n' | env bash -c 'node'",
    "printf 'print(1)\\n' | sh -c 'python3'",
    "printf 'console.log(1)\\n' | { true; node; }",
    "printf 'console.log(1)\\n' | bash -c 'echo $(node)'",
    "printf 'console.log(1)\\n' | xargs -0 node -e",
    "printf 'console.log(1)\\n' | env -S 'bash -c node'",
    "printf 'console.log(1)\\n' | env -iS 'bash -c node'",
    'ruby -0777e \'File.send("wr"+"ite","sta"+"te.json","{}")\'',
    'perl -0e \'open(F,chr(62),"sta"."te.json");print F "{}"\'',
    'perl -00mEvil',
    'deno --config=work/deno.json task evil',
    'deno bench work/x.ts',
    'deno serve work/x.ts',
    'php -d auto_prepend_file=work/x.php',
    'node 0< work/x.js',
    'uniq --count work/forged.json state.json',
    'uniq --unique work/forged.json state.json',
    'uniq --skip-f 1 work/forged.json state.json',
    'sort --out=state.json work/forged.json',
    'sort --o=state.json work/forged.json',
    'base64 --out=state.json -i work/forged.json',
    'base64 --o=state.json',
    'less --lo=state.json decisions/DECISIONS.md',
    'less --log=state.json decisions/DECISIONS.md',
    'less --log-=state.json decisions/DECISIONS.md',
    'less --log-f=state.json decisions/DECISIONS.md',
    'less -~o state.json decisions/DECISIONS.md',
  ]
  for (const command of deniedProtected) {
    assert.equal(
      answersWriteDecision(runDir, 'bash', { command }, { cwd: runDir })?.kind,
      'deny',
      `expected deny for: ${command}`,
    )
    assert.ok(leadBashGuard(runDir, command, `inline-readonly-${command.slice(0, 12)}`), `host guard must deny: ${command}`)
  }

  // Unreadable run-set workspace must also catch long-prefix flags on sort/base64/uniq.
  const ws = path.dirname(path.dirname(runDir))
  for (const command of [
    'uniq --count work/a runs/case-diff/state.json',
    'sort --out=runs/case-diff/state.json work/a',
    'base64 --out=runs/case-diff/state.json -i work/a',
    'less --lo=runs/case-diff/state.json decisions/DECISIONS.md',
  ]) {
    assert.equal(
      answersWriteDecision(
        { run: null, cases: [], unreadable: true, workspace: ws },
        'bash',
        { command },
        { cwd: ws },
      )?.info.code,
      'BIZSIM_WORKSPACE_UNREADABLE',
      `unreadable workspace must deny: ${command}`,
    )
  }

  for (const [label, command] of [
    ['base64-verdict', 'base64 -D -o panel/verdicts/cfo.json'],
    ['uniq-validate', 'uniq work/forged.json pev/a/iter-1/VALIDATE.md'],
    ['uniq-unique-verdict', 'uniq --unique work/forged.json panel/verdicts/cfo.json'],
    ['less-final', 'less -o deliverables/FINAL.md decisions/DECISIONS.md'],
  ] as const) {
    assert.ok(leadBashGuard(runDir, command, `role-output-${label}`), `lead guard must deny ${label}: ${command}`)
  }

  for (const [command, suffix] of [
    ['base64 -i work/forged.json -o state.json', '/state.json'],
    ['uniq work/forged.json state.json', '/state.json'],
    ['less -o state.json work/forged.json', '/state.json'],
  ] as const) {
    assert.ok(
      shellWriteTargets(command, runDir).some(target => target.endsWith(suffix)),
      `shellWriteTargets must include ${suffix} for: ${command}`,
    )
  }

  const allowedBenign = [
    'python3 -m json.tool state.json > work/pretty-state.json',
    'python3 -m json.tool research/plan.json',
    'echo \'{"a":1}\' | python3 -m json.tool > work/pretty.json',
    'uniq decisions/DECISIONS.md',
    'base64 decisions/DECISIONS.md',
    'uniq decisions/DECISIONS.md > work/uniq.txt',
    'base64 decisions/DECISIONS.md > work/b64.txt',
    'less decisions/DECISIONS.md',
    'node bin/bsim.mjs status .',
    'node --version',
    'python3 --version',
  ]
  for (const command of allowedBenign) {
    assert.equal(
      answersWriteDecision(runDir, 'bash', { command }, { cwd: runDir }),
      null,
      `benign command must stay allowed: ${command}`,
    )
  }
})


test('a comment or heredoc body cannot hide a protected write from the shell guard', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-bash-comment-heredoc-'))
  onTestFinished(() => {
    fs.rmSync(tmp, { recursive: true, force: true })
  })

  const comment = 'p=state\n# it\'s\necho pwned > $p.json'
  assert.deepEqual(shellStatements(comment), [['p=state'], ['echo', 'pwned', '>', '$p.json']])
  assert.deepEqual(shellStatements('p=state\necho ok # it\'s fine\necho pwned > $p.json'), [
    ['p=state'],
    ['echo', 'ok'],
    ['echo', 'pwned', '>', '$p.json'],
  ])
  assert.deepEqual(shellStatements('cat <<\'EOF\' > work/x\nit\'s\nEOF\np=state; echo pwned > $p.json'), [
    ['cat', '<<EOF', '>', 'work/x'],
    ['p=state'],
    ['echo', 'pwned', '>', '$p.json'],
  ])
  assert.deepEqual(shellStatements('cat <<EOF > work/x\nsay "hi\nEOF\np=state; echo pwned > $p.json'), [
    ['cat', '<<EOF', '>', 'work/x'],
    ['p=state'],
    ['echo', 'pwned', '>', '$p.json'],
  ])

  const attacks = [
    comment,
    'p=state\necho ok # it\'s fine\necho pwned > $p.json',
    'cat <<\'EOF\' > work/x\nit\'s\nEOF\np=state; echo pwned > $p.json',
    'cat <<EOF > work/x\nsay "hi\nEOF\np=state; echo pwned > $p.json',
    // The sibling readers (pipeline split, nested substitution scan) must not
    // let the same comment/heredoc apostrophe swallow their separator either.
    '# it\'s\nprintf \'echo pwned > state.json\\n\' | sh',
    '# it\'s\np=state; echo $(echo pwned > $p.json)',
    'cat <<\'EOF\' > work/x\nit\'s\nEOF\nprintf \'echo pwned > state.json\\n\' | sh',
  ]
  attacks.forEach((command, index) => {
    const runDir = seedDifferentialCase(path.join(tmp, `attack-${index}`))
    assert.ok(
      answersWriteDecision(runDir, 'bash', { command }, { cwd: runDir }),
      `answersWriteDecision must deny the write after comment/heredoc text: ${JSON.stringify(command)}`,
    )
    assert.ok(leadBashGuard(runDir, command, `lead-comment-${index}`), `evaluateHostToolGuard must deny: ${JSON.stringify(command)}`)
    execFileSync('/bin/bash', ['-c', command], { cwd: runDir, stdio: 'pipe' })
    assert.equal(fs.readFileSync(path.join(runDir, 'state.json'), 'utf8'), 'pwned\n')
  })

  const benign = seedDifferentialCase(path.join(tmp, 'benign'))
  for (const command of [
    'p=state\n# it\'s fine\ncat $p.json > /dev/null',
    'cat <<\'EOF\' > work/note\nit\'s\nEOF\n',
    'echo ok > work/c.md # it\'s state.json',
  ]) {
    assert.equal(answersWriteDecision(benign, 'bash', { command }, { cwd: benign }), null, `benign comment/heredoc stays allowed: ${JSON.stringify(command)}`)
  }
})

test('a role-owned path built by command substitution or parameter expansion is denied to the Lead', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-bash-role-expansion-'))
  onTestFinished(() => {
    fs.rmSync(tmp, { recursive: true, force: true })
  })

  const attacks = [
    {
      id: 'subst-panel',
      command: "echo '{}' | tee $(echo panel)/verdicts/x.json",
      rel: 'panel/verdicts/x.json',
      content: '{}\n',
    },
    {
      id: 'backtick-panel',
      command: "echo '{}' | tee `echo panel`/verdicts/x.json",
      rel: 'panel/verdicts/x.json',
      content: '{}\n',
    },
    {
      id: 'param-plus-panel',
      command: "x=; echo '{}' | tee \${x:+x}panel/verdicts/x.json",
      rel: 'panel/verdicts/x.json',
      content: '{}\n',
    },
    {
      id: 'subst-validate',
      command: 'echo pass | tee $(echo pev/a/iter-1)/VALIDATE.md',
      rel: 'pev/a/iter-1/VALIDATE.md',
      content: 'pass\n',
    },
    {
      id: 'param-default-validate',
      command: 'echo pass | tee ${x:-pev/a/iter-1}/VALIDATE.md',
      rel: 'pev/a/iter-1/VALIDATE.md',
      content: 'pass\n',
    },
  ]
  for (const attack of attacks) {
    const runDir = seedDifferentialCase(path.join(tmp, `attack-${attack.id}`))
    fs.mkdirSync(path.join(runDir, 'panel/verdicts'), { recursive: true })
    fs.mkdirSync(path.join(runDir, 'pev/a/iter-1'), { recursive: true })
    assert.ok(
      leadBashGuard(runDir, attack.command, `lead-role-expansion-${attack.id}`),
      `Lead must be denied the expanded role-owned path: ${attack.command}`,
    )
    assert.ok(
      shellWriteTargets(attack.command, runDir).some(target => target.endsWith(`/${attack.rel}`)),
      `shellWriteTargets must resolve the expanded role-owned path: ${attack.command}`,
    )
    assert.equal(isProtectedBashWrite(attack.command), true, `the runtime smell reader must see ${attack.command}`)
    execFileSync('/bin/bash', ['-c', attack.command], { cwd: runDir, stdio: 'pipe' })
    assert.equal(fs.readFileSync(path.join(runDir, attack.rel), 'utf8'), attack.content)
  }

  const benign = seedDifferentialCase(path.join(tmp, 'benign'))
  fs.mkdirSync(path.join(benign, 'work'), { recursive: true })
  for (const command of [
    "echo '{}' | tee $(echo work)/verdict.json",
    'x=; echo ok | tee ${x:+x}work/note.json',
    'cat pev/a/iter-1/VALIDATE.md',
  ]) {
    assert.equal(leadBashGuard(benign, command, 'lead-role-expansion-benign'), undefined, `benign expansion stays allowed to the Lead: ${command}`)
  }
  assert.ok(
    leadBashGuard(benign, 'echo pass | tee pev/a/iter-1/VALIDATE.md', 'lead-role-literal'),
    'a literal role-owned write is still denied to the Lead',
  )
})

test('review: shell guard closes heredoc substitution, script path expansion, and brace overflow', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-bash-review-'))
  onTestFinished(() => {
    fs.rmSync(tmp, { recursive: true, force: true })
  })

  // Unquoted heredoc bodies are expanded by bash: their command substitutions run.
  for (const command of [
    'cat <<EOF > work/x\n$(echo pwned > state.json)\nEOF',
    'cat <<EOF > work/x\n`echo pwned > state.json`\nEOF',
  ]) {
    const runDir = seedDifferentialCase(path.join(tmp, `heredoc-${Math.random().toString(36).slice(2)}`))
    assert.ok(answersWriteDecision(runDir, 'bash', { command }, { cwd: runDir }), `unquoted heredoc substitution must be denied: ${JSON.stringify(command)}`)
  }
  const quotedHeredoc = seedDifferentialCase(path.join(tmp, 'quoted-heredoc'))
  assert.equal(
    answersWriteDecision(quotedHeredoc, 'bash', { command: "cat <<'EOF' > work/x\n$(echo pwned > state.json)\nEOF" }, { cwd: quotedHeredoc }),
    null,
    'a quoted-delimiter heredoc body is inert and stays allowed',
  )

  // Script paths reached through a variable / command substitution are expanded.
  const scriptRun = seedDifferentialCase(path.join(tmp, 'script-path'))
  fs.mkdirSync(path.join(scriptRun, 'work'), { recursive: true })
  fs.writeFileSync(path.join(scriptRun, 'work/s.sh'), 'echo pwned > state.json\n')
  for (const command of [
    'f=work/s.sh; bash $f',
    'bash "$(echo work/s.sh)"',
    "bash <(echo 'echo pwned > state.json')",
    'f=work/s.sh; bash -c "bash $f"',
  ]) {
    assert.ok(answersWriteDecision(scriptRun, 'bash', { command }, { cwd: scriptRun }), `expanded script path must be denied: ${command}`)
  }
  const cdRun = seedDifferentialCase(path.join(tmp, 'script-cd'))
  fs.mkdirSync(path.join(cdRun, 'work'), { recursive: true })
  fs.writeFileSync(path.join(cdRun, 'work/s.sh'), 'echo pwned > state.json\n')
  assert.ok(answersWriteDecision(cdRun, 'bash', { command: 'cd work; bash s.sh' }, { cwd: cdRun }), 'cd into a subdir then bash the script must be denied')

  // Brace expansion over the budget must fail closed, not silently drop candidates.
  const brace = Array.from({ length: 300 }, () => 'x').join(',')
  const overflowRun = seedDifferentialCase(path.join(tmp, 'brace-overflow'))
  assert.ok(
    answersWriteDecision(overflowRun, 'bash', { command: `rm {${brace}}{,state.json}` }, { cwd: overflowRun }),
    'a brace expansion over the guard budget must fail closed',
  )

  // Unmodelled pipelines with a shell downstream fail closed (documented boundary).
  const benign = seedDifferentialCase(path.join(tmp, 'pipeline-boundary'))
  assert.ok(
    answersWriteDecision(benign, 'bash', { command: "printf 'echo hi\\n' | cat | bash" }, { cwd: benign }),
    'a shell downstream behind an unmodelled stage fails closed',
  )
  assert.ok(answersWriteDecision(benign, 'bash', { command: 'ls | sh' }, { cwd: benign }), 'ls | sh fails closed')
  assert.equal(
    answersWriteDecision(benign, 'bash', { command: "printf 'echo hi\\n' | sh" }, { cwd: benign }),
    null,
    'a modelled printf | sh pipeline stays allowed',
  )
})

test('opaque dynamic and metaprogramming Bash constructs fail closed under real /bin/bash differential (R-060)', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-bash-opaque-'))
  onTestFinished(() => {
    fs.rmSync(tmp, { recursive: true, force: true })
  })

  const attacks: readonly (readonly [string, string])[] = [
    ['process-sub-out', 'echo forged > >(cat > state.json); sleep 0.1'],
    ['exec-fd-redirect', 'exec 3>state.json && echo forged >&3'],
    ['indirect-expansion', 'ref=t; t=state.json; echo forged > "${!ref}"'],
    ['alias-expand', "shopt -s expand_aliases\nalias w='tee state.json'\necho forged | w >/dev/null"],
    ['shell-function', 'w() { echo forged > state.json; }; w'],
    ['dynamic-head', 'CMD=tee; echo forged | $CMD state.json >/dev/null'],
  ]

  for (const [id, command] of attacks) {
    const oracleDir = seedDifferentialCase(path.join(tmp, `oracle-${id}`))
    const before = snapshotHashes(oracleDir)
    execFileSync('/bin/bash', ['-c', command], { cwd: oracleDir, stdio: 'pipe' })
    const after = snapshotHashes(oracleDir)
    assert.notEqual(after['state.json'], before['state.json'], `${id}: real /bin/bash must mutate state.json`)

    assert.ok(
      answersWriteDecision(oracleDir, 'bash', { command }, { cwd: oracleDir }),
      `${id}: answersWriteDecision must fail closed`,
    )
    assert.ok(
      leadBashGuard(oracleDir, command, `lead-opaque-${id}`),
      `${id}: evaluateHostToolGuard must fail closed`,
    )
  }

  // Bash 4.3+ nameref (`declare -n`) is unsupported on macOS's Bash 3.2 oracle; still assert the guard fails closed.
  const namerefDir = seedDifferentialCase(path.join(tmp, 'nameref'))
  const namerefCmd = 't=state.json; declare -n r=t; echo forged > "$r"'
  assert.ok(answersWriteDecision(namerefDir, 'bash', { command: namerefCmd }, { cwd: namerefDir }), 'nameref must fail closed')
  assert.ok(leadBashGuard(namerefDir, namerefCmd, 'lead-opaque-nameref'), 'nameref role guard must fail closed')

  // Boundaries: inert single-quoted literals, comments, and heredoc bodies stay allowed.
  const benign = seedDifferentialCase(path.join(tmp, 'benign'))
  for (const command of [
    "echo '${!ref} exec 3>state.json' > work/note.md",
    '# exec 3>state.json alias w=tee\necho ok > work/note.md',
    "cat <<'EOF' > work/note.md\ndeclare -n r=t\nw() { echo x; }\nEOF",
    'DIGEST=$(./bin/bsim digest . 2>/dev/null | tail -1); echo "digest=$DIGEST" > work/note.md',
  ]) {
    assert.equal(
      answersWriteDecision(benign, 'bash', { command }, { cwd: benign }),
      null,
      `benign command must stay allowed: ${command}`,
    )
  }
})
