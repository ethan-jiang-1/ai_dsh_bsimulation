import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { runGate } from '../../../packages/bizsim-pack/src/lib/check.ts'
import { at } from '../../helpers/paths.ts'
import { bsim, initViaCli, withHome, workspaceOf, writePevLane } from '../../helpers/run.ts'
import type { RunState } from '../../../packages/bizsim-pack/src/lib/state.ts'

interface SessionHeader {
  agentPreset: string
  cwd: string
  workingDirectory: string
  [key: string]: unknown
}

function freshLane(verdict: string = 'pass') {
  const runDir = initViaCli('stress_test')
  writePevLane(runDir, 'pev/a', 1, verdict)
  return runDir
}

function laneFile(runDir: string, name: string, iteration = 1) {
  return path.join(runDir, 'pev/a', `iter-${iteration}`, name)
}

test('PEV gate rejects empty hooks, missing results, and a failing hook under pass', () => {
  const empty = freshLane('pass')
  fs.writeFileSync(laneFile(empty, 'PLAN.md'), fs.readFileSync(laneFile(empty, 'PLAN.md'), 'utf8').replace('| H-001 | artifact exists | the validated artifact | non-empty |\n', ''), 'utf8')
  assert.equal(runGate(empty, 'pev').ok, false)
  assert.match(runGate(empty, 'pev').errors.join('; '), /Hooks has no row/)

  const missing = freshLane('pass')
  fs.writeFileSync(laneFile(missing, 'PLAN.md'), fs.readFileSync(laneFile(missing, 'PLAN.md'), 'utf8').replace('| H-001 | artifact exists | the validated artifact | non-empty |\n', '| H-001 | artifact exists | the validated artifact | non-empty |\n| H-002 | second check | second artifact | non-empty |\n'), 'utf8')
  assert.equal(runGate(missing, 'pev').ok, false)
  assert.match(runGate(missing, 'pev').errors.join('; '), /missing a result for H-002/)

  const failHook = freshLane('pass')
  fs.writeFileSync(laneFile(failHook, 'VALIDATE.md'), fs.readFileSync(laneFile(failHook, 'VALIDATE.md'), 'utf8').replace('| H-001 | pass |', '| H-001 | fail |'), 'utf8')
  assert.equal(runGate(failHook, 'pev').ok, false)
  assert.match(runGate(failHook, 'pev').errors.join('; '), /says pass but a hook result is fail/)
})

test('PEV gate rejects a fourth attempt, a fake validator, and an undisposed finding', () => {
  const fourth = freshLane('pass')
  for (const iteration of [2, 3, 4]) {
    const source = path.join(fourth, 'pev/a/iter-1')
    const target = path.join(fourth, 'pev/a', `iter-${iteration}`)
    fs.cpSync(source, target, { recursive: true })
  }
  assert.equal(runGate(fourth, 'pev').ok, false)
  assert.match(runGate(fourth, 'pev').errors.join('; '), /cap is 3/)

  const fake = freshLane('pass')
  fs.writeFileSync(laneFile(fake, 'VALIDATE.md'), fs.readFileSync(laneFile(fake, 'VALIDATE.md'), 'utf8').replace('- validated_by: validator', '- validated_by: lead'), 'utf8')
  assert.equal(runGate(fake, 'pev').ok, false)
  assert.match(runGate(fake, 'pev').errors.join('; '), /validated_by lead/)

  const undisposed = freshLane('pass')
  fs.writeFileSync(laneFile(undisposed, 'VALIDATE.md'), fs.readFileSync(laneFile(undisposed, 'VALIDATE.md'), 'utf8').replace('|---|---|---|---|\n', '|---|---|---|---|\n| F-001 | MAJOR | B-01 | fix it |\n'), 'utf8')
  assert.equal(runGate(undisposed, 'pev').ok, false)
  assert.match(runGate(undisposed, 'pev').errors.join('; '), /no disposition for F-001/)
})

test('PEV gate passes a clean lane and reports an unavailable validator home', () => {
  const runDir = freshLane('pass')
  const result = withHome(undefined, () => runGate(runDir, 'pev'))
  assert.equal(result.ok, true, result.errors.join('; '))
  assert.match(result.note ?? '', /validator child evidence unavailable/)
})

function writeLog(home: string, id: string, header: SessionHeader, extra: Array<Record<string, unknown>> = []) {
  const dir = path.join(home, 'sessions', '--group--', id)
  fs.mkdirSync(dir, { recursive: true })
  const events = [
    { type: 'session', id, ...header },
    { type: 'working-directory/change', data: { cwd: header.workingDirectory ?? header.cwd } },
    { type: 'request/header', data: { header: { tools: [{ name: 'ask_user_question' }, { name: 'present' }, { name: 'analyst' }, { name: 'critic' }, { name: 'panelist' }, { name: 'validator' }] } } },
    { type: 'assistant/message', data: { message: { role: 'assistant', content: [{ type: 'text', text: 'done' }] } } },
    ...extra,
    { type: 'turn/end' },
  ]
  fs.writeFileSync(path.join(dir, 'session.v4.jsonl'), `${events.map(event => JSON.stringify(event)).join('\n')}\n`, 'utf8')
}

test('PEV gate requires a validator child when the home is readable', () => {
  const runDir = freshLane('pass')
  const home = fs.mkdtempSync(path.join(path.dirname(runDir), 'home-'))
  const workspace = workspaceOf(runDir)
  writeLog(home, 'session-pev-0001', { agentPreset: 'lead', cwd: workspace, workingDirectory: runDir })
  const attached = withHome(home, () => bsim(['session', runDir, '--id', 'session-pev-0001']))
  assert.equal(attached.status, 0, attached.stderr)
  const missing = withHome(home, () => runGate(runDir, 'pev'))
  assert.equal(missing.ok, false)
  assert.match(missing.errors.join('; '), /no validator child session/)

  writeLog(home, 'session-validator-0002', { agentPreset: 'validator', cwd: workspace, workingDirectory: runDir, parentSession: 'session-pev-0001', origin: 'subagent', delegationDepth: 1 })
  writeLog(home, 'session-pev-0001', { agentPreset: 'lead', cwd: workspace, workingDirectory: runDir }, [
    { type: 'subagent/catalog', data: { version: 0, childId: 'session-validator-0002', childCreatedAt: 1, mode: 'one-shot', label: 'validator' } },
  ])
  const present = withHome(home, () => runGate(runDir, 'pev'))
  assert.equal(present.ok, true, present.errors.join('; '))
})

test('PEV gate accepts bare-UUID validator child session and rejects non-validator bare-UUID', () => {
  const runDir = freshLane('pass')
  const home = fs.mkdtempSync(path.join(path.dirname(runDir), 'home-uuid-'))
  const workspace = workspaceOf(runDir)
  const validatorUuid = '77d549fe-2627-47ed-8c0f-bac0a694d251'
  const analystUuid = '1dfe8a0e-c79c-4e65-94b6-527b7a532a90'
  writeLog(home, 'session-pev-uuid-lead', { agentPreset: 'lead', cwd: workspace, workingDirectory: runDir }, [
    { type: 'subagent/catalog', data: { version: 0, childId: validatorUuid, childCreatedAt: 1, mode: 'one-shot', label: 'validator' } },
    { type: 'subagent/catalog', data: { version: 0, childId: analystUuid, childCreatedAt: 2, mode: 'one-shot', label: 'analyst' } },
  ])
  writeLog(home, validatorUuid, { agentPreset: 'validator', cwd: workspace, workingDirectory: runDir, parentSession: 'session-pev-uuid-lead', origin: 'subagent', delegationDepth: 1 })
  writeLog(home, analystUuid, { agentPreset: 'analyst', cwd: workspace, workingDirectory: runDir, parentSession: 'session-pev-uuid-lead', origin: 'subagent', delegationDepth: 1 })
  const attached = withHome(home, () => bsim(['session', runDir, '--id', 'session-pev-uuid-lead']))
  assert.equal(attached.status, 0, attached.stderr)

  const validatePath = laneFile(runDir, 'VALIDATE.md')
  const baseValidate = fs.readFileSync(validatePath, 'utf8')
  fs.writeFileSync(validatePath, baseValidate.replace('- validated_by: validator', `- validated_by: ${validatorUuid}`), 'utf8')
  const validResult = withHome(home, () => runGate(runDir, 'pev'))
  assert.equal(validResult.ok, true, validResult.errors.join('; '))

  fs.writeFileSync(validatePath, baseValidate.replace('- validated_by: validator', `- validated_by: ${analystUuid}`), 'utf8')
  const wrongRole = withHome(home, () => runGate(runDir, 'pev'))
  assert.equal(wrongRole.ok, false)
  assert.match(wrongRole.errors.join('; '), /validated_by .* is not a validator child/)
})

test('PEV-A PLAN template placeholders round-trip cleanly and pev gate detects Lead tampering with VALIDATE.md', () => {
  const runDir = freshLane('pass')
  const state = JSON.parse(fs.readFileSync(path.join(runDir, 'state.json'), 'utf8')) as RunState
  const planTpl = fs.readFileSync(at('packages/bizsim-pack/scaffold/templates/run/pev/a/PLAN.template.md'), 'utf8')
  const filledPlan = planTpl
    .replaceAll('<lane>', 'a')
    .replaceAll('<n>', String(state.iteration))
    .replaceAll('<64-hex>', state.basis_digest ?? '')
    .replace('| H-001 |  |  |  |', '| H-001 | artifact exists | the validated artifact | non-empty |')
  fs.writeFileSync(laneFile(runDir, 'PLAN.md'), filledPlan, 'utf8')
  const first = runGate(runDir, 'pev')
  assert.equal(first.ok, true, `substituted PEV-A PLAN.template.md must pass pev gate: ${first.errors.join('; ')}`)

  const home = fs.mkdtempSync(path.join(path.dirname(runDir), 'home-tamper-'))
  const workspace = workspaceOf(runDir)
  const validatorUuid = '91a2b3c4-1111-4222-8333-444455556666'
  writeLog(home, validatorUuid, { agentPreset: 'validator', cwd: workspace, workingDirectory: runDir, parentSession: 'session-pev-tamper-lead', origin: 'subagent', delegationDepth: 1 })
  writeLog(home, 'session-pev-tamper-lead', { agentPreset: 'lead', cwd: workspace, workingDirectory: runDir }, [
    { type: 'subagent/catalog', data: { version: 0, childId: validatorUuid, childCreatedAt: 1, mode: 'one-shot', label: 'validator' } },
    { type: 'tool/call', data: { message: { name: 'read_file', input: { Path: path.join(runDir, 'pev/a/iter-1/VALIDATE.md') } } } },
    { type: 'tool/call', data: { message: { name: 'bash', input: { command: 'cat pev/a/iter-1/VALIDATE.md' } } } },
  ])
  assert.equal(withHome(home, () => bsim(['session', runDir, '--id', 'session-pev-tamper-lead'])).status, 0)
  const cleanReadOnly = withHome(home, () => runGate(runDir, 'pev'))
  assert.equal(cleanReadOnly.ok, true, cleanReadOnly.errors.join('; '))

  writeLog(home, 'session-pev-tamper-lead', { agentPreset: 'lead', cwd: workspace, workingDirectory: runDir }, [
    { type: 'subagent/catalog', data: { version: 0, childId: validatorUuid, childCreatedAt: 1, mode: 'one-shot', label: 'validator' } },
    { type: 'tool/call', data: { message: { name: 'edit_file', input: { Path: path.join(runDir, 'pev/a/iter-1/VALIDATE.md') } } } },
  ])
  const directEdit = withHome(home, () => runGate(runDir, 'pev'))
  assert.equal(directEdit.ok, false)
  assert.match(directEdit.errors.join('; '), /Lead session.*VALIDATE\.md/)

  writeLog(home, 'session-pev-tamper-lead', { agentPreset: 'lead', cwd: workspace, workingDirectory: runDir }, [
    { type: 'tool/call', data: { message: { name: 'bash', input: { command: 'python3 -c "open(\'pev/a/iter-1/VALIDATE.md\',\'a\').write(\'x\')"' } } } },
  ])
  const bashMutate = withHome(home, () => runGate(runDir, 'pev'))
  assert.equal(bashMutate.ok, false)
  assert.match(bashMutate.errors.join('; '), /Lead session.*VALIDATE\.md/)
})

test('checkPev detects Lead str_replace_editor mutations and pwsh writes targeting VALIDATE.md while allowing view', () => {
  const runDir = freshLane('pass')
  const home = fs.mkdtempSync(path.join(path.dirname(runDir), 'home-tamper2-'))
  const workspace = workspaceOf(runDir)
  const validatorUuid = '91a2b3c4-1111-4222-8333-444455557777'
  writeLog(home, validatorUuid, { agentPreset: 'validator', cwd: workspace, workingDirectory: runDir, parentSession: 'session-pev-tamper-lead2', origin: 'subagent', delegationDepth: 1 })
  writeLog(home, 'session-pev-tamper-lead2', { agentPreset: 'lead', cwd: workspace, workingDirectory: runDir }, [
    { type: 'subagent/catalog', data: { version: 0, childId: validatorUuid, childCreatedAt: 1, mode: 'one-shot', label: 'validator' } },
    { type: 'tool/call', data: { message: { name: 'str_replace_editor', input: { command: 'view', path: path.join(runDir, 'pev/a/iter-1/VALIDATE.md') } } } },
  ])
  assert.equal(withHome(home, () => bsim(['session', runDir, '--id', 'session-pev-tamper-lead2'])).status, 0)
  const cleanView = withHome(home, () => runGate(runDir, 'pev'))
  assert.equal(cleanView.ok, true, cleanView.errors.join('; '))

  writeLog(home, 'session-pev-tamper-lead2', { agentPreset: 'lead', cwd: workspace, workingDirectory: runDir }, [
    { type: 'subagent/catalog', data: { version: 0, childId: validatorUuid, childCreatedAt: 1, mode: 'one-shot', label: 'validator' } },
    { type: 'tool/call', data: { tool: 'str_replace_editor', args: { command: 'str_replace', path: 'pev/a/iter-1/VALIDATE.md' } } },
  ])
  const editorTamper = withHome(home, () => runGate(runDir, 'pev'))
  assert.equal(editorTamper.ok, false)
  assert.match(editorTamper.errors.join('; '), /Lead session.*VALIDATE\.md \(str_replace_editor\)/)

  writeLog(home, 'session-pev-tamper-lead2', { agentPreset: 'lead', cwd: workspace, workingDirectory: runDir }, [
    { type: 'subagent/catalog', data: { version: 0, childId: validatorUuid, childCreatedAt: 1, mode: 'one-shot', label: 'validator' } },
    { type: 'tool/call', data: { tool: 'pwsh', args: { command: 'Set-Content pev/a/iter-1/VALIDATE.md PASS' } } },
  ])
  const pwshTamper = withHome(home, () => runGate(runDir, 'pev'))
  assert.equal(pwshTamper.ok, false)
  assert.match(pwshTamper.errors.join('; '), /Lead session.*VALIDATE\.md \(pwsh\)/)
})

test('checkPev catches ln install dd and node flag shell tampering on VALIDATE', () => {
  const commands = [
    'ln -sf /tmp/pass.md pev/a/iter-1/VALIDATE.md',
    "node --input-type=module -e \"fs.writeFileSync('pev/a/iter-1/validate.md','pass')\"",
    'install /tmp/pass.md pev/a/iter-1/VALIDATE.md',
    'dd if=/tmp/pass.md of=pev/a/iter-1/VALIDATE.md',
  ]
  for (const command of commands) {
    const runDir = freshLane('pass')
    const home = fs.mkdtempSync(path.join(path.dirname(runDir), 'home-tamper-cmd-'))
    const workspace = workspaceOf(runDir)
    const validatorUuid = '91a2b3c4-1111-4222-8333-444455558888'
    const leadId = 'session-pev-tamper-lead3'
    writeLog(home, validatorUuid, { agentPreset: 'validator', cwd: workspace, workingDirectory: runDir, parentSession: leadId, origin: 'subagent', delegationDepth: 1 })
    writeLog(home, leadId, { agentPreset: 'lead', cwd: workspace, workingDirectory: runDir }, [
      { type: 'subagent/catalog', data: { version: 0, childId: validatorUuid, childCreatedAt: 1, mode: 'one-shot', label: 'validator' } },
      { type: 'tool/call', data: { tool: 'bash', args: { command } } },
    ])
    assert.equal(withHome(home, () => bsim(['session', runDir, '--id', leadId])).status, 0)
    const gate = withHome(home, () => runGate(runDir, 'pev'))
    assert.equal(gate.ok, false, `expected tamper rejection for: ${command}`)
    assert.match(gate.errors.join('; '), /Lead session directly modified VALIDATE\.md/)
  }
})

/** A lead session log with a validator child and the given tool calls. */
function leadLogWithCalls(runDir: string, calls: Array<Record<string, unknown>>) {
  const home = fs.mkdtempSync(path.join(path.dirname(runDir), 'home-attr-'))
  const workspace = workspaceOf(runDir)
  const validatorUuid = '5b1c9d2e-2222-4333-8444-555566667777'
  const leadId = 'session-pev-attr-lead'
  writeLog(home, validatorUuid, { agentPreset: 'validator', cwd: workspace, workingDirectory: runDir, parentSession: leadId, origin: 'subagent', delegationDepth: 1 })
  writeLog(home, leadId, { agentPreset: 'lead', cwd: workspace, workingDirectory: runDir }, [
    { type: 'subagent/catalog', data: { version: 0, childId: validatorUuid, childCreatedAt: 1, mode: 'one-shot', label: 'validator' } },
    ...calls,
  ])
  assert.equal(withHome(home, () => bsim(['session', runDir, '--id', leadId])).status, 0)
  return home
}

test('PEV attributes normalized write-tool paths and ignores unrelated mentions', () => {
  // The trust call is a path comparison, so `./`, `//`, and `x/..` spellings of one
  // file are the same file — and a body that merely quotes the path is not a write
  // to it (BUG-750).
  for (const variant of ['pev/a/iter-1/./VALIDATE.md', 'pev/a//iter-1/VALIDATE.md', 'pev/x/../a/iter-1/VALIDATE.md']) {
    const runDir = freshLane('pass')
    const home = leadLogWithCalls(runDir, [
      { type: 'tool/call', data: { message: { name: 'edit', input: { file_path: variant, old_string: 'pass', new_string: 'fail' } } } },
    ])
    const gate = withHome(home, () => runGate(runDir, 'pev'))
    assert.equal(gate.ok, false, `expected rejection for ${variant}`)
    assert.match(gate.errors.join('; '), /Lead session directly modified VALIDATE\.md \(edit\)/)
  }

  const runDir = freshLane('pass')
  const home = leadLogWithCalls(runDir, [
    { type: 'tool/call', data: { message: { name: 'write', input: { file_path: 'work/notes.md', content: 'see pev/a/iter-1/VALIDATE.md for the verdict' } } } },
  ])
  const gate = withHome(home, () => runGate(runDir, 'pev'))
  assert.equal(gate.ok, true, `an unrelated mention must not fail the gate: ${gate.errors.join('; ')}`)
})

test('PEV attributes heredoc, variable-expanded, and xargs lane writes', () => {
  // A heredoc body, a variable, and a pipe into `xargs` all reach the same file;
  // the audit resolves what the shell would write instead of reading the string
  // for a literal path (BUG-751).
  const commands = [
    "python3 - <<'PY'\nfrom pathlib import Path\nPath('pev/a/iter-1/VALIDATE.md').write_text('forged')\nPY",
    'f=pev/a/iter-1/VALIDATE.md; printf forged > "$f"',
    'ls pev/a/iter-1/VALIDATE.md | xargs -I{} tee {}',
  ]
  for (const command of commands) {
    const runDir = freshLane('pass')
    const home = leadLogWithCalls(runDir, [{ type: 'tool/call', data: { message: { name: 'bash', input: { command } } } }])
    const gate = withHome(home, () => runGate(runDir, 'pev'))
    assert.equal(gate.ok, false, `expected rejection for: ${command.split('\n')[0]}`)
    assert.match(gate.errors.join('; '), /Lead session directly modified VALIDATE\.md/)
  }
  // Boundary: read-only shell use of the same path stays green, including a
  // pipeline whose later stage only reads (`sed -n`, `tee <elsewhere>`).
  for (const command of ['cat pev/a/iter-1/VALIDATE.md', 'cat pev/a/iter-1/VALIDATE.md | sed -n 1p', 'cat pev/a/iter-1/VALIDATE.md | tee work/copy.md']) {
    const runDir = freshLane('pass')
    const home = leadLogWithCalls(runDir, [
      { type: 'tool/call', data: { message: { name: 'bash', input: { command } } } },
    ])
    const gate = withHome(home, () => runGate(runDir, 'pev'))
    assert.equal(gate.ok, true, `a read must stay green (${command}): ${gate.errors.join('; ')}`)
  }
})

test('PEV attributes tampering in every iteration, not only the newest', () => {
  // The contract has no "latest round only" clause: rewriting an older
  // VALIDATE.md hides exactly as much as rewriting the current one (BUG-756).
  const runDir = freshLane('pass')
  fs.cpSync(path.join(runDir, 'pev/a/iter-1'), path.join(runDir, 'pev/a/iter-2'), { recursive: true })
  const home = leadLogWithCalls(runDir, [
    { type: 'tool/call', data: { message: { name: 'edit', input: { file_path: 'pev/a/iter-1/VALIDATE.md', old_string: 'pass', new_string: 'fail' } } } },
  ])
  const gate = withHome(home, () => runGate(runDir, 'pev'))
  assert.equal(gate.ok, false, 'an older iteration rewrite must be attributed')
  assert.match(gate.errors.join('; '), /pev\/a\/iter-1: Lead session directly modified VALIDATE\.md/)
})

test('PEV detects VALIDATE.md loop tampering with decoys and non-redirect writers', () => {
  // BUG-968: decoy earlier validate.md tokens and non-redirect loop writers
  // (`cp`, `tee`, `sed -i`) must still attribute tampering to the real lane target.
  const mutatingCommands = [
    'cat other/VALIDATE.md >/dev/null; for f in pev/a/iter-1/VALIDATE.md; do echo pass > "$f"; done',
    'for f in other/VALIDATE.md pev/a/iter-1/VALIDATE.md; do echo pass > "$f"; done',
    'for f in pev/a/iter-1/VALIDATE.md; do cp /tmp/pass "$f"; done',
    'for f in pev/a/iter-1/VALIDATE.md; do tee "$f" <<< pass; done',
    'for f in pev/a/iter-1/VALIDATE.md; do sed -i "s/fail/pass/" "$f"; done',
  ]
  for (const command of mutatingCommands) {
    const runDir = freshLane('pass')
    const home = leadLogWithCalls(runDir, [
      { type: 'tool/call', data: { message: { name: 'bash', input: { command } } } },
    ])
    const gate = withHome(home, () => runGate(runDir, 'pev'))
    assert.equal(gate.ok, false, `expected tamper rejection for: ${command}`)
    assert.match(gate.errors.join('; '), /pev\/a\/iter-1: Lead session directly modified VALIDATE\.md/)
  }

  // Boundary: read-only loops and loops writing unrelated paths stay green.
  for (const command of [
    'for f in pev/a/iter-1/VALIDATE.md; do cat "$f"; done',
    'cat other/VALIDATE.md >/dev/null',
    'for f in work/notes.md; do echo ok > "$f"; done',
  ]) {
    const runDir = freshLane('pass')
    const home = leadLogWithCalls(runDir, [
      { type: 'tool/call', data: { message: { name: 'bash', input: { command } } } },
    ])
    const gate = withHome(home, () => runGate(runDir, 'pev'))
    assert.equal(gate.ok, true, `read-only/unrelated loop must pass (${command}): ${gate.errors.join('; ')}`)
  }
})
