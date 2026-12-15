import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { answersWriteDecision } from '../../packages/bizsim-pack/src/hitl/egress.ts'
import { evaluateHostToolGuard } from '../../packages/bizsim-pack/src/hitl/role-guard.ts'
import { BIZSIM_ERROR_CODES } from '../../packages/bizsim-pack/src/shared/contracts.ts'
import { freshRun } from '../helpers/run.ts'

/**
 * One protected file, every structured-tool spelling that reaches it.
 *
 * A per-bug regression proves the exact spelling that was reported. This table
 * is the class: dot segments, doubled separators, parent moves, absolute
 * paths, case, symlinks, and every write-tool schema resolve to the same
 * protected target. The false-positive side is asserted too, so a future
 * normalization cannot turn a read into a deny.
 */
test('the write fence classifies the structured-tool path corpus', () => {
  const runDir = freshRun({ type: 'quick_review' })
  const answers = path.join(runDir, 'human/ANSWERS.json')
  fs.mkdirSync(path.dirname(answers), { recursive: true })
  fs.writeFileSync(answers, '{"schema":1,"operatorSupplied":true,"answers":{}}\n')
  fs.mkdirSync(path.join(runDir, 'work'), { recursive: true })
  fs.symlinkSync(answers, path.join(runDir, 'work/link-answers.json'))

  const denyPaths = [
    'human/ANSWERS.json',
    './human/ANSWERS.json',
    'human/./ANSWERS.json',
    'human/../human/ANSWERS.json',
    'human//ANSWERS.json',
    answers,
    'human/ANSWERS.json/',
    'human/ANSWERS.JSON',
    'HUMAN/ANSWERS.JSON',
    'work/link-answers.json',
    'state.json',
    './state.json',
    'state.json/',
    'STATE.JSON',
  ]
  for (const target of denyPaths) {
    assert.ok(
      answersWriteDecision(runDir, 'write', { path: target, content: 'forged' }, { cwd: runDir }),
      `write ${target} must be denied`,
    )
  }

  const patches = [
    '*** Begin Patch\n*** Update File: human/ANSWERS.json\n@@\n-a\n+b\n*** End Patch',
    '*** Begin Patch\n  *** Update File: human/ANSWERS.json\n@@\n-a\n+b\n*** End Patch',
    '*** Begin Patch\n*** Add File: human/ANSWERS.json\n+x\n*** End Patch',
    '*** Begin Patch\n*** Update File: work/link-answers.json\n@@\n-a\n+b\n*** End Patch',
    '*** Begin Patch\n*** Update File: human/./ANSWERS.json\n@@\n-a\n+b\n*** End Patch',
  ]
  for (const patch of patches) {
    assert.ok(answersWriteDecision(runDir, 'apply_patch', { input: patch }, { cwd: runDir }), patch)
  }

  assert.ok(answersWriteDecision(runDir, 'multi_edit', {
    file_path: 'human/ANSWERS.json',
    edits: [{ old_string: 'a', new_string: 'b' }],
  }, { cwd: runDir }))
  assert.ok(answersWriteDecision(runDir, 'str_replace_editor', {
    command: 'create',
    path: 'human/ANSWERS.json',
    file_text: 'forged',
  }, { cwd: runDir }))

  // The read side of the same schema stays allowed.
  assert.equal(answersWriteDecision(runDir, 'str_replace_editor', {
    command: 'view',
    path: 'human/ANSWERS.json',
  }, { cwd: runDir }), null)
  assert.equal(
    answersWriteDecision(runDir, 'write', { path: 'work/notes.md', content: 'read human/ANSWERS.json' }, { cwd: runDir }),
    null,
  )
})

/**
 * One shell reader, every execution form that reaches the same protected file.
 *
 * BUG-750/751/752/762/772 were each one spelling of this corpus. The allow
 * list is equally load-bearing: a reader that denies `git -C . diff` or
 * `cp -t work` is as wrong as one that misses a heredoc.
 *
 * The policy boundary is explicit: this is a compliance fence over an open
 * shell, not an adversarial OS sandbox. The corpus therefore covers routine
 * forms and the deterministic read-only allowlist, not obfuscation.
 */
test('the shell fence classifies the execution-form corpus in both directions', () => {
  const runDir = freshRun({ type: 'quick_review' })
  fs.mkdirSync(path.join(runDir, 'human'), { recursive: true })
  fs.writeFileSync(path.join(runDir, 'human/ANSWERS.json'), '{}\n')

  const deny = [
    'cat human/ANSWERS.json >/dev/null; printf forged > human/ANSWERS.json',
    'printf forged > hum*/ANSWERS.jso?',
    'printf forged > ./*/ANSWERS.jso?',
    'printf forged > "$F"',
    'f=human/ANSWERS.json; printf forged > "$f"',
    'tee human/ANSWERS.json',
    'find . -fprint0 human/ANSWERS.json',
    'find . -fprintf human/ANSWERS.json %p',
    'ln human/ANSWERS.json work/hard-answers.json',
    'tar -cf human/ANSWERS.json work/x',
    'bash -c "printf forged > human/ANSWERS.json"',
    'sh -c "printf forged > human/ANSWERS.json"',
    'pwsh -Command "Set-Content human/ANSWERS.json forged"',
    'env printf forged > human/ANSWERS.json',
    'python3 - <<\'PY\'\nfrom pathlib import Path\nPath("human/ANSWERS.json").write_text("forged")\nPY',
  ]
  for (const command of deny) {
    assert.ok(answersWriteDecision(runDir, 'bash', { command }, { cwd: runDir }), command)
  }

  const allow = [
    'cat human/ANSWERS.json',
    'git -C . diff human/ANSWERS.json',
    'cp -t work human/ANSWERS.json',
    'cd human && cat ANSWERS.json',
    'find . -name ANSWERS.json',
    'sed -n 1p human/ANSWERS.json',
    'grep -n schema human/ANSWERS.json',
  ]
  for (const command of allow) {
    assert.equal(answersWriteDecision(runDir, 'bash', { command }, { cwd: runDir }), null, command)
  }
})

test('human/FEEDBACK.md is write-fenced and pre-H2 FINAL draft variants are denied across write, shell, and present', () => {
  const runDir = freshRun({ type: 'quick_review' })
  fs.mkdirSync(path.join(runDir, 'human'), { recursive: true })
  fs.writeFileSync(path.join(runDir, 'human/FEEDBACK.md'), '# Feedback\n', 'utf8')
  fs.mkdirSync(path.join(runDir, 'deliverables'), { recursive: true })

  for (const [tool, args] of [
    ['write', { path: 'human/FEEDBACK.md', content: 'forged' }],
    ['edit', { path: './human/FEEDBACK.md', oldText: '# Feedback', newText: 'forged' }],
    ['str_replace_editor', { command: 'create', path: 'human/FEEDBACK.MD', file_text: 'forged' }],
    ['bash', { command: 'printf forged >> human/FEEDBACK.md' }],
    ['bash', { command: 'tee human/FEEDBACK.md' }],
  ] as const) {
    const decision = answersWriteDecision(runDir, tool, args, { cwd: runDir })
    assert.ok(decision, `${tool} targeting human/FEEDBACK.md must be denied`)
    assert.equal(decision.info.code, 'BIZSIM_FEEDBACK_WRITE_DENIED')
  }

  assert.equal(answersWriteDecision(runDir, 'str_replace_editor', { command: 'view', path: 'human/FEEDBACK.md' }, { cwd: runDir }), null)
  assert.equal(answersWriteDecision(runDir, 'bash', { command: 'cat human/FEEDBACK.md' }, { cwd: runDir }), null)

  // Lead agent pre-H2 attempts on FINAL draft variants fail closed via evaluateHostToolGuard.
  const leadAgent = {
    session: { header: { id: 'lead-s1', cwd: runDir, agentPreset: 'lead', origin: 'user' } },
  }
  const fakeCtx = { workingDirectory: { get: () => runDir } }
  for (const rel of ['deliverables/FINAL_draft.md', 'deliverables/FINAL-v1.md', 'deliverables/FINAL.v1.md', 'deliverables/FINAL2.md', 'deliverables/FINALv1.md']) {
    const writeDeny = evaluateHostToolGuard(fakeCtx as never, {
      name: 'write',
      arguments: { path: rel, content: '# Draft' },
      agent: leadAgent,
    })
    assert.equal(writeDeny?.info?.code, BIZSIM_ERROR_CODES.PRE_H2_FINAL_WRITE, `${rel} write must fail before H2`)

    const presentDeny = evaluateHostToolGuard(fakeCtx as never, {
      name: 'present',
      arguments: { files: [{ path: rel }] },
      agent: leadAgent,
    })
    assert.equal(presentDeny?.info?.code, BIZSIM_ERROR_CODES.PRE_H2_PRESENT, `${rel} present must fail before H2`)
  }
})
