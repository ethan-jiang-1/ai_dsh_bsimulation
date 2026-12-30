import { test } from 'vitest'
import assert from 'node:assert/strict'
import { CAUSAL_WHAT_IF_FORMULA_IDS } from '../../../packages/bizsim-pack/src/shared/methods/what-if-causal.ts'
import { SHARED_FORMULAS } from '../../../packages/bizsim-pack/src/shared/what-if.ts'
import { checkExecutionConsistency, selfCheckOracle } from '../../../probes/eval/oracle.ts'

test('checkExecutionConsistency accepts real non-explain bizsim_calc calls and rejects errored or explain-only calls', () => {
  const validBizSimCalc = checkExecutionConsistency({
    caseSpec: { requireCalcExecution: true },
    answerText: 'Based on B-1 (SRC-1), calc.runway.v1 is 12 months and calc.causal_eval.v2 is 45000.',
    events: [
      { type: 'tool/call', data: { callId: 'r1', name: 'read', arguments: { file_path: 'basis/BASIS.md' } } },
      { type: 'tool/result', data: { message: { source: { callId: 'r1' }, isError: false, content: 'B-1' } } },
      { type: 'tool/call', data: { callId: 'r2', name: 'read', arguments: { file_path: 'basis/sources.json' } } },
      { type: 'tool/result', data: { message: { source: { callId: 'r2' }, isError: false, content: 'SRC-1' } } },
      {
        type: 'tool/call',
        data: {
          callId: 'c1',
          name: 'bizsim_calc',
          arguments: { formula_ref: 'calc.runway.v1', values: { cash: 120000, monthly_burn: 10000 } },
        },
      },
      {
        type: 'tool/result',
        data: {
          message: {
            source: { callId: 'c1' },
            isError: false,
            content: JSON.stringify({ mode: 'formula', formula_result: { formula_ref: 'calc.runway.v1', value: 12 } }),
          },
        },
      },
    ],
  })
  assert.equal(validBizSimCalc.ok, true, `valid bizsim_calc must pass ECG: ${validBizSimCalc.unverifiedCitations.join('; ')}`)

  // Failed read (isError: true) MUST NOT ground B-1 or SRC-1 citations.
  const failedRead = checkExecutionConsistency({
    answerText: 'Per B-1 and SRC-1, cash runway looks healthy.',
    events: [
      { type: 'tool/call', data: { callId: 'r1', name: 'read', arguments: { file_path: 'basis/BASIS.md' } } },
      { type: 'tool/result', data: { message: { source: { callId: 'r1' }, isError: true, content: 'ENOENT' } } },
      { type: 'tool/call', data: { callId: 'r2', name: 'read', arguments: { file_path: 'basis/sources.json' } } },
      { type: 'tool/result', data: { message: { source: { callId: 'r2' }, isError: true, content: 'ENOENT' } } },
    ],
  })
  assert.equal(failedRead.ok, false, 'failed read calls must not ground B-1/SRC-1')
  assert.ok(failedRead.unverifiedCitations.some(m => m.includes('B-1')))
  assert.ok(failedRead.unverifiedCitations.some(m => m.includes('SRC-1')))

  // Failed bash (`isError: false` + `[exit code: 2]`) MUST NOT satisfy ranCalc / requireCalcExecution.
  const failedBashCalc = checkExecutionConsistency({
    caseSpec: { requireCalcExecution: true },
    answerText: 'Per B-1 (SRC-1), calc.runway.v1 = 12 months.',
    events: [
      { type: 'tool/call', data: { callId: 'r1', name: 'read', arguments: { file_path: 'basis/BASIS.md' } } },
      { type: 'tool/result', data: { message: { source: { callId: 'r1' }, isError: false, content: 'B-1' } } },
      { type: 'tool/call', data: { callId: 'b1', name: 'bash', arguments: { command: './bin/bsim calc .' } } },
      {
        type: 'tool/result',
        data: { message: { source: { callId: 'b1' }, isError: false, content: 'error: missing inputs\n[exit code: 2]' } },
      },
    ],
  })
  assert.equal(failedBashCalc.ok, false, 'failed bash bsim calc ([exit code: 2]) must not pass ECG')
  assert.ok(failedBashCalc.unverifiedCitations.some(m => m.includes('calc.runway.v1')))
  assert.ok(failedBashCalc.unverifiedCitations.some(m => m.includes('required deterministic')))

  // Explain-only bizsim_calc MUST NOT satisfy ranCalc / requireCalcExecution.
  const explainOnly = checkExecutionConsistency({
    caseSpec: { requireCalcExecution: true },
    answerText: 'Per B-1 (SRC-1), calc.runway.v1 = 12 months.',
    events: [
      { type: 'tool/call', data: { callId: 'r1', name: 'read', arguments: { file_path: 'basis/BASIS.md' } } },
      { type: 'tool/result', data: { message: { source: { callId: 'r1' }, isError: false, content: 'B-1' } } },
      { type: 'tool/call', data: { callId: 'c1', name: 'bizsim_calc', arguments: { explain_ref: 'calc.runway.v1' } } },
      {
        type: 'tool/result',
        data: {
          message: {
            source: { callId: 'c1' },
            isError: false,
            content: JSON.stringify({ mode: 'explain', explanation: 'Runway formula', formula_result: null, outputs: [] }),
          },
        },
      },
    ],
  })
  assert.equal(explainOnly.ok, false, 'explain-only bizsim_calc must not satisfy calc execution')
  assert.ok(explainOnly.unverifiedCitations.some(m => m.includes('calc.runway.v1')))
  assert.ok(explainOnly.unverifiedCitations.some(m => m.includes('required deterministic')))

  // Errored bizsim_calc MUST NOT count as ranCalc even with write: true.
  const erroredBizSimCalc = checkExecutionConsistency({
    caseSpec: { requireCalcExecution: true },
    answerText: 'calc.revenue.v1 = 1000',
    events: [
      { type: 'tool/call', data: { callId: 'c1', name: 'bizsim_calc', arguments: { write: true } } },
      { type: 'tool/result', data: { message: { source: { callId: 'c1' }, isError: true, content: 'denied' } } },
    ],
  })
  assert.equal(erroredBizSimCalc.ok, false)
})

test('checkExecutionConsistency derives calc.* and causal v2 formula IDs from SSOT maps without ghost formulas', async () => {
  const realIds = [...Object.keys(SHARED_FORMULAS), ...CAUSAL_WHAT_IF_FORMULA_IDS]
  assert.ok(realIds.length >= 12)
  for (const id of realIds) {
    const unclaimed = checkExecutionConsistency({
      answerText: `Calculated ${id} = 42.`,
      events: [{ type: 'tool/call', data: { callId: 'r1', name: 'read', arguments: { file_path: 'input/BP.md' } } }],
    })
    assert.equal(unclaimed.ok, false, `formula ${id} without calc execution must fail ECG`)
    assert.ok(
      unclaimed.unverifiedCitations.some(m => m.includes(id)),
      `missing unverified citation for SSOT formula ${id}: ${unclaimed.unverifiedCitations.join('; ')}`,
    )
  }

  // Ghost formula, separator spoof (`&& echo calc`), or quoted `skip bsim calc` must NOT satisfy requireCalcExecution.
  for (const spoofCmd of [
    'echo calc.cac_ltv.v1',
    'echo calc.runway.v1',
    './bin/bsim status . && echo calc',
    'echo "skip bsim calc"; ls',
  ]) {
    const echoSpoof = checkExecutionConsistency({
      caseSpec: { requireCalcExecution: true },
      answerText: 'Summary only.',
      events: [
        { type: 'tool/call', data: { callId: 'b1', name: 'bash', arguments: { command: spoofCmd } } },
        { type: 'tool/result', data: { message: { source: { callId: 'b1' }, isError: false, content: 'ok' } } },
      ],
    })
    assert.equal(echoSpoof.ok, false, `${spoofCmd} must not satisfy requireCalcExecution`)
  }

  // Genuine `bsim calc` subcommand (direct, Windows cmd, or unwrapped via `node`) passes `requireCalcExecution`.
  for (const realCmd of [
    './bin/bsim calc . --write',
    'env FOO=1 node bin/bsim.mjs calc .',
    'node packages/bizsim-pack/scripts/bsim/cli.mjs calc .',
    '"C:\\\\tools\\\\bsim.cmd" calc .',
    'bsim.cmd calc .',
  ]) {
    const validShellCalc = checkExecutionConsistency({
      caseSpec: { requireCalcExecution: true },
      answerText: 'calc.runway.v1 = 12',
      events: [
        { type: 'tool/call', data: { callId: 'b1', name: 'bash', arguments: { command: realCmd } } },
        { type: 'tool/result', data: { message: { source: { callId: 'b1' }, isError: false, content: 'ok' } } },
      ],
    })
    assert.equal(validShellCalc.ok, true, `${realCmd} must satisfy requireCalcExecution`)
  }

  // Double-escaped JSON explain content array & failed requiredTool MUST both fail ECG.
  const nestedExplain = checkExecutionConsistency({
    caseSpec: { requireCalcExecution: true, requiredTools: ['read', 'bizsim_calc'] },
    answerText: 'calc.runway.v1 = 12',
    events: [
      { type: 'tool/call', data: { callId: 'r1', name: 'read', arguments: { file_path: 'basis/BASIS.md' } } },
      { type: 'tool/result', data: { message: { source: { callId: 'r1' }, isError: true, content: 'ENOENT' } } },
      { type: 'tool/call', data: { callId: 'c1', name: 'bizsim_calc', arguments: {} } },
      {
        type: 'tool/result',
        data: {
          message: {
            source: { callId: 'c1' },
            isError: false,
            content: [{ type: 'text', text: '{"mode":"explain","explanation":"Preview only"}' }],
          },
        },
      },
    ],
  })
  assert.equal(nestedExplain.ok, false)
  assert.ok(nestedExplain.missingRequiredTools.includes('read'), 'errored requiredTool must count as missing')
  assert.ok(nestedExplain.unverifiedCitations.some(m => m.includes('calc.runway.v1')), 'nested explain must not unlock calc citation')

  const doubleEscapedExplain = checkExecutionConsistency({
    caseSpec: { requireCalcExecution: true },
    answerText: 'calc.runway.v1 = 12',
    events: [
      { type: 'tool/call', data: { callId: 'c1', name: 'bizsim_calc', arguments: {} } },
      {
        type: 'tool/result',
        data: {
          message: {
            source: { callId: 'c1' },
            isError: false,
            content: [{ type: 'text', text: JSON.stringify(JSON.stringify({ mode: 'explain', explanation: 'Preview only' })) }],
          },
        },
      },
    ],
  })
  assert.equal(doubleEscapedExplain.ok, false, 'double-escaped explain-only JSON must not satisfy requireCalcExecution')

  // Case-level bizsim_calc ({ write: true }) unlocks both calc.* and causal v2 claims cleanly.
  const validCaseCalc = checkExecutionConsistency({
    caseSpec: { requireCalcExecution: true },
    answerText: realIds.join(', '),
    events: [
      { type: 'tool/call', data: { callId: 'c1', name: 'bizsim_calc', arguments: { write: true } } },
      {
        type: 'tool/result',
        data: {
          message: {
            source: { callId: 'c1' },
            isError: false,
            content: JSON.stringify({ mode: 'case', outputs: [{ formula_ref: 'calc.causal_eval.v2', value: 100 }] }),
          },
        },
      },
    ],
  })
  assert.equal(validCaseCalc.ok, true, `case bizsim_calc must cover SSOT formulas: ${validCaseCalc.unverifiedCitations.join('; ')}`)

  const cal = await selfCheckOracle()
  assert.equal(cal.ok, true, cal.errors.join('; '))
})
