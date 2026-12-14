import { test, onTestFinished } from 'vitest'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { answersWriteDecision } from '../../packages/bizsim-pack/src/hitl/egress.ts'
import { initRun } from '../../packages/bizsim-pack/src/lib/init.ts'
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
