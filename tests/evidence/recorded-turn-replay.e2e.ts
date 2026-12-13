import { describe, test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import {
  VOLATILE_PROMPT_MARKER,
  bootAndReplay,
  captureWorkspaceSnapshot,
} from '../helpers/snapshot-replay.ts'
import { at, tempDir } from '../helpers/paths.ts'

/**
 * Keyless runtime replay of the recorded Lead turn (`lead-short`). The driver
 * lives in `tests/helpers/snapshot-replay.ts`; this suite owns the assertions:
 * the regenerated model-visible surface read from the on-disk session log must
 * match the pin owner's three sidecars verbatim, the recorded answer must be
 * served by the replay mount (negative control: break the mount), and the
 * workspace must stay untouched (Mb = 0).
 */

const FIXTURE = at('snapshots/session/lead-short/session.v4.jsonl')
const promptSidecar = at('snapshots/session/lead-short/system-prompt.expected.md')
const schemaSidecar = at('snapshots/session/lead-short/tool-schemas.expected.json')
const catalogSidecar = at('snapshots/session/lead-short/skill-catalog.expected.md')

/** The tool faces the Lead preset must mount into the live request. */
function assertLeadSurface(tools: Array<string | undefined>) {
  for (const name of ['present', 'panelist', 'validator', 'analyst', 'critic']) {
    assert.ok(tools.includes(name), `tool face ${name} is missing from the live surface`)
  }
}

describe.concurrent('recorded turn replay', () => {
  test('the recorded turn replays through the real host with today lead preset and answer', async () => {
    const root = tempDir('bsim-replay-')
    const home = path.join(root, 'home')
    const workspace = path.join(root, 'workspace')
    const result = await bootAndReplay(home, workspace, { fixture: FIXTURE })
    const finalWorkspace: unknown = await captureWorkspaceSnapshot(workspace)

    assert.equal(result.answer, 'BIZSIM-LEAD-RECORD-OK', 'the replay must serve the recorded answer')
    assert.equal(result.agentPreset, 'lead')
    assert.equal(fs.realpathSync(result.cwd ?? ''), fs.realpathSync(workspace))
    assert.equal(result.version, 4)
    assert.equal(result.persistedVersion, 4)
    assert.equal(result.latestLogs.length, 1)
    assert.deepEqual(finalWorkspace, result.initialWorkspace, 'replay turn must leave workspace untouched (Mb = 0)')
    assert.match(result.systemText, /推演主编/)
    assert.ok(result.systemText.includes('Lead'), 'the Lead persona must be regenerated')
    assertLeadSurface(result.tools)

    // The pinned request, not a substring. The sidecar holds the stable prompt —
    // harness preamble, persona, workspace instructions, tool-use policy. Skills
    // arrive in their own user message and are pinned separately below. The tail is DSH's
    // runtime context (checkout path, GUI URL, browser facts), which is
    // environment-bound; DSH's own normalizer tokenizes exactly that class of text,
    // so pinning it here would fail on every machine for no behavioral reason.
    // Assert the boundary before slicing: `indexOf` returning -1 would otherwise
    // compare "everything but the last character" and look like a real diff.
    assert.ok(result.systemText.includes(VOLATILE_PROMPT_MARKER), 'the runtime-context block is missing from the assembled prompt')
    const stablePrompt = result.systemText.slice(0, result.systemText.indexOf(VOLATILE_PROMPT_MARKER)).trimEnd()
    if (process.env.BSIM_SNAPSHOT_REFRESH === '1') {
      // Explicit write mode, DSH's `refresh`: the recorded stream is still valid,
      // so the assembled prompt/schema sidecars are regenerated from today's run
      // and the resulting diff is reviewed before commit. Never set in CI.
      fs.writeFileSync(promptSidecar, `${stablePrompt}\n`, 'utf8')
      fs.writeFileSync(schemaSidecar, `${JSON.stringify({ initial: result.toolSchemas, changes: [] }, null, 2)}\n`, 'utf8')
      assert.ok(result.catalogText.length > 0, 'refresh cannot write an empty skill-catalog sidecar')
      fs.writeFileSync(catalogSidecar, `${result.catalogText.trimEnd()}\n`, 'utf8')
      process.stdout.write(`snapshot refresh: wrote ${[promptSidecar, schemaSidecar, catalogSidecar].join(', ')} — review the diff\n`)
      return
    }
    const expectedPrompt = fs.readFileSync(promptSidecar, 'utf8')
    assert.equal(stablePrompt, expectedPrompt.trimEnd(), 'the assembled system prompt drifted from the pinned sidecar')
    // The skill catalog is a user message, so the system prompt alone would miss
    // every skill description the model was handed.
    assert.ok(result.catalogText.length > 0, 'the skill-catalog message is missing from the live request')
    assert.equal(result.catalogText.trimEnd(), fs.readFileSync(catalogSidecar, 'utf8').trimEnd(),
      'the assembled skill catalog drifted from the pinned sidecar')
    const expectedSchemas = JSON.parse(fs.readFileSync(schemaSidecar, 'utf8')) as { initial: unknown }
    assert.deepEqual(result.toolSchemas, expectedSchemas.initial, 'the assembled tool schemas drifted from the pinned sidecar')
    assert.doesNotMatch(result.logText, /sk-[A-Za-z0-9]{20,}/, 'the live log must carry no credential-shaped string')
  })

  test('breaking the replay mount goes red (negative control)', async () => {
    const root = tempDir('bsim-replay-neg-')
    const home = path.join(root, 'home')
    const workspace = path.join(root, 'workspace')
    const result = await bootAndReplay(home, workspace, { fixture: FIXTURE, mountReplay: false })

    // With the replay mount removed and the real provider disabled, the turn has
    // no model route: the recorded answer cannot appear, so the replay test's
    // answer assertion goes red. This proves the answer is replayed, not static.
    assert.notEqual(result.answer, 'BIZSIM-LEAD-RECORD-OK', 'the recorded answer must come from the replay mount')
  })
})
