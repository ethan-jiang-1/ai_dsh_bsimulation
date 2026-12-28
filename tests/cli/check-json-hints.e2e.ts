import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import {
  installBizSimTypedTools,
  type HostToolDefinitionLike,
  type HostToolRegistryLike,
} from '../../packages/bizsim-pack/src/host/typed-tools.ts'
import { deriveGateHints } from '../../packages/bizsim-pack/src/lib/gate-hints.ts'
import { mutateState } from '../../packages/bizsim-pack/src/lib/state.ts'
import { BIZSIM_ERROR_CODES } from '../../packages/bizsim-pack/src/shared/contracts.ts'
import { bsim, initViaCli } from '../helpers/run.ts'

interface CheckJsonPayload {
  gate: string
  ok: boolean
  code: string | null
  errors: string[]
  note: string | null
  digest: string | null
  parts: Array<{ name: string; ok: boolean; errors: string[] }>
  hints?: ReturnType<typeof deriveGateHints>
  legacy?: boolean | string[]
}

function captureBizSimCheckTool(runDir: string): HostToolDefinitionLike {
  const holder: { registry: HostToolRegistryLike | null } = { registry: null }
  const tools = {
    register() { return () => {} },
    include(registry: HostToolRegistryLike) {
      holder.registry = registry
      return () => { holder.registry = null }
    },
    guard() { return () => {} },
  }
  installBizSimTypedTools({
    get(name: string) {
      if (name === 'workingDirectory') return { get: () => runDir }
      if (name === 'tools') return tools
      return undefined
    },
    tools,
  })
  const tool = holder.registry?.get('bizsim_check')
  assert.ok(tool, 'bizsim_check must be registered via tools.include')
  return tool
}

test('bsim check --json matches bizsim_check hints and emits BIZSIM_GATE_FAILED while keeping audit log and default output', async () => {
  const runDir = initViaCli('quick_review')
  const workspace = path.dirname(path.dirname(runDir))
  mutateState(runDir, (s) => { s.session_id = 'session-check-parity' })
  const tool = captureBizSimCheckTool(runDir)
  const leadAgent = {
    session: {
      id: 'session-check-parity',
      header: { id: 'session-check-parity', agentPreset: 'lead', cwd: workspace },
    },
  }

  // Failing gate: CLI --json and typed tool bizsim_check must share exact deriveGateHints() output.
  const cliFail = bsim(['check', runDir, '--gate', 'basis', '--json'])
  assert.equal(cliFail.status, 1, cliFail.stderr)
  const cliPayload = JSON.parse(cliFail.stdout) as CheckJsonPayload
  assert.equal(cliPayload.gate, 'basis')
  assert.equal(cliPayload.ok, false)
  assert.equal(cliPayload.code, BIZSIM_ERROR_CODES.GATE_FAILED)
  assert.ok(cliPayload.errors.length > 0)
  assert.ok(Array.isArray(cliPayload.hints) && cliPayload.hints.length > 0)

  const toolResult = await tool.execute({ gate: 'basis' }, { agent: leadAgent }) as {
    gate: string
    ok: boolean
    errors: string[]
    hints?: ReturnType<typeof deriveGateHints>
  }
  assert.equal(toolResult.ok, false)
  assert.deepEqual(cliPayload.hints, toolResult.hints, 'CLI --json hints must equal bizsim_check hints')
  assert.deepEqual(cliPayload.hints, deriveGateHints('basis', cliPayload.errors, cliPayload.parts))

  // Failing check --json must still append an audit row to logs/checks.md.
  const auditLog = fs.readFileSync(path.join(runDir, 'logs/checks.md'), 'utf8')
  assert.match(auditLog, /check:basis\s*\|\s*FAIL/)

  // Default human output remains intact without --json, and now appends the same hints.
  const humanFail = bsim(['check', runDir, '--gate', 'basis'])
  assert.equal(humanFail.status, 1)
  assert.match(humanFail.stdout, /^FAIL basis\n/)
  assert.match(humanFail.stdout, /  hints:\n/)
  for (const hint of cliPayload.hints) {
    assert.ok(humanFail.stdout.includes(`${hint.file} :: ${hint.section_or_key}`), 'text hints must come from deriveGateHints')
  }
  assert.match(humanFail.stdout, /allowed: /)

  // A second gate's text failure (sources) also carries its own gate hints.
  const sourcesFail = bsim(['check', runDir, '--gate', 'sources'])
  assert.equal(sourcesFail.status, 1)
  assert.match(sourcesFail.stdout, /^FAIL sources\n/)
  assert.match(sourcesFail.stdout, /  hints:\n/)
  assert.match(sourcesFail.stdout, /basis\/sources\.json|basis\/BASIS\.md/)

  // Passing gate emits ok:true, code:null, and no hints array.
  const cliPass = bsim(['check', runDir, '--gate', 'structure', '--json'])
  assert.equal(cliPass.status, 0, cliPass.stderr)
  const passPayload = JSON.parse(cliPass.stdout) as CheckJsonPayload
  assert.equal(passPayload.gate, 'structure')
  assert.equal(passPayload.ok, true)
  assert.equal(passPayload.code, null)
  assert.deepEqual(passPayload.errors, [])
  assert.equal(passPayload.hints, undefined)

  // Legacy-skipped gate on unversioned legacy run emits legacy:true and ok:true cleanly in --json.
  mutateState(runDir, (s) => { delete s.run_schema_version })
  fs.rmSync(path.join(runDir, 'RUN_RECORD.md'), { force: true })
  const legacyRes = bsim(['check', runDir, '--gate', 'brief', '--json'])
  assert.equal(legacyRes.status, 0, legacyRes.stderr)
  const legacyPayload = JSON.parse(legacyRes.stdout) as CheckJsonPayload
  assert.equal(legacyPayload.ok, true)
  assert.equal(legacyPayload.legacy, true)
  assert.equal(legacyPayload.code, null)
})

test('bsim check --json supports composite gates and returns per-part errors and shared hints', () => {
  const runDir = initViaCli('quick_review')
  const res = bsim(['check', runDir, '--gate', 'basis/sources', '--json'])
  assert.equal(res.status, 1)
  const payload = JSON.parse(res.stdout) as CheckJsonPayload
  assert.equal(payload.gate, 'basis/sources')
  assert.equal(payload.ok, false)
  assert.equal(payload.code, BIZSIM_ERROR_CODES.GATE_FAILED)
  assert.deepEqual(payload.parts.map(p => p.name), ['basis', 'sources'])
  assert.deepEqual(payload.hints, deriveGateHints(payload.gate, payload.errors, payload.parts))
})
