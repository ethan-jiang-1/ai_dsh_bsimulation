import { describe, test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import {
  parseSnapshotManifest,
  sessionFixtureFiles,
} from '../../vendor/dsh/packages/test-support/session-snapshot/lib/index.js'
import {
  VOLATILE_PROMPT_MARKER,
  bootAndReplay,
  captureExpectedWorkspaceSnapshot,
  captureWorkspaceSnapshot,
  normalizeWorkspaceText,
  readFixture,
} from '../helpers/snapshot-replay.ts'
import { at, tempDir } from '../helpers/paths.ts'

/**
 * Every recorded-session scenario under `snapshots/session/`, replayed keylessly
 * through the real host and checked against what its manifest declares. A new
 * scenario directory with a `snapshot.yml` enters CI by existing.
 *
 * Per scenario:
 * - the turn completes and the live log carries exactly as many Assistant
 *   settlements as the fixture — the observable stand-in for llm-replay's
 *   `assertConsumed()` (unreachable from a subprocess driver);
 * - when the header class has a pin owner, the assembled stable prompt, skill
 *   catalog, and tool schemas match the OWNER's sidecars verbatim (borrowed
 *   classes are byte-identical by definition);
 * - when `workspace.final` is set, the whole harvested tree — normalized with
 *   typed tokens on both sides — equals `workspace.expected/`. `runs/.gitignore`
 *   is not committed (its `*` would make git ignore its own siblings) and is
 *   asserted inline instead, so every path is accounted for.
 *
 * unit-blind-spot: the assembled request and the landed workspace exist only
 * after a real Loader boot and a real tool execution; the spec lane can read
 * the fixtures but cannot produce either.
 */

const SESSION_DIR = at('snapshots/session')

/** One recorded scenario directory and the manifest DSH parsed from it. */
interface Scenario {
  dir: string
  name: string
  manifest: ReturnType<typeof parseSnapshotManifest>
}

/** One captured workspace entry (text or an empty directory). */
interface WorkspaceEntry {
  path: string
  kind: string
  content?: string
}

function scenarios(): Scenario[] {
  return fs.readdirSync(SESSION_DIR, { withFileTypes: true })
    .filter(entry => entry.isDirectory())
    .map(entry => path.join(SESSION_DIR, entry.name))
    .filter(dir => fs.existsSync(path.join(dir, 'snapshot.yml')))
    .map(dir => ({ dir, name: path.basename(dir), manifest: parseSnapshotManifest(fs.readFileSync(path.join(dir, 'snapshot.yml'), 'utf8'), path.basename(dir)) }))
}

function pinOwnerOf(class_: string, all: Scenario[]): Scenario {
  const owner = all.find(scenario => scenario.manifest.header?.class === class_ && scenario.manifest.header?.pin)
  assert.ok(owner, `header class "${class_}" has no pin owner`)
  return owner
}

function fixtureOf(dir: string): string {
  const files = sessionFixtureFiles(fs.readdirSync(dir)) as Array<{ name: string }>
  assert.ok(files.length > 0, `${dir} has no session[.vN].jsonl`)
  return path.join(dir, files[files.length - 1]?.name ?? '')
}

/** `workspace/` seeds are copied into the live workspace before the turn. */
function seedOf(dir: string): Array<{ src: string; dest: string }> {
  const seedRoot = path.join(dir, 'workspace')
  if (!fs.existsSync(seedRoot)) return []
  const out: Array<{ src: string; dest: string }> = []
  const visit = (rel: string): void => {
    for (const entry of fs.readdirSync(path.join(seedRoot, rel), { withFileTypes: true })) {
      const child = path.join(rel, entry.name)
      if (entry.isDirectory()) visit(child)
      else out.push({ src: path.join(seedRoot, child), dest: child })
    }
  }
  visit('')
  return out
}

/** Both trees, typed-token normalized, with `runs/.gitignore` lifted out. */
async function normalizedTrees(
  scenarioDir: string,
  workspace: string,
): Promise<{ harvested: WorkspaceEntry[]; expected: WorkspaceEntry[] }> {
  const skip = (entry: WorkspaceEntry): boolean => entry.path !== 'runs/.gitignore'
  // git cannot track an empty directory, so the committed oracle keeps one as
  // `<dir>/.gitkeep`; the live harvest reports it as an `empty-directory` entry.
  const asGitkeep = (entry: WorkspaceEntry): WorkspaceEntry => entry.kind === 'empty-directory' ? { path: `${entry.path}/.gitkeep`, kind: 'text', content: '' } : entry
  const harvested = ((await captureWorkspaceSnapshot(workspace)) as WorkspaceEntry[]).filter(skip).map(asGitkeep)
  const expected = ((await captureExpectedWorkspaceSnapshot(path.join(scenarioDir, 'workspace.expected'))) as WorkspaceEntry[]).filter(skip)
  const norm = (entries: WorkspaceEntry[], cwd: string | null): WorkspaceEntry[] => entries.map(entry => entry.kind === 'text' ? { ...entry, content: normalizeWorkspaceText(entry.content ?? '', cwd) } : entry)
  return { harvested: norm(harvested, workspace), expected: norm(expected, null) }
}

function stablePrompt(systemText: string): string {
  assert.ok(systemText.includes(VOLATILE_PROMPT_MARKER), 'the runtime-context block is missing from the assembled prompt')
  return systemText.slice(0, systemText.indexOf(VOLATILE_PROMPT_MARKER)).trimEnd()
}

describe.concurrent('recorded session snapshot scenarios', () => {
  for (const scenario of scenarios()) {
    test(`${scenario.name}: replays keylessly and satisfies its manifest`, async () => {
      const root = tempDir(`bsim-snap-${scenario.name}-`)
      const home = path.join(root, 'home')
      const workspace = path.join(root, 'workspace')
      const fixture = fixtureOf(scenario.dir)
      const recorded = readFixture(fixture)
      const result = await bootAndReplay(home, workspace, { fixture, seed: seedOf(scenario.dir) })

      assert.equal(result.agentPreset, 'lead', `${scenario.name}: the session must run on the Lead preset`)
      assert.equal(result.turnEndReason, 'completed', `${scenario.name}: the turn did not complete — ${result.logText.slice(-600)}`)
      const liveSettlements = result.events.filter(event => event.type === 'assistant/message').length
      const recordedSettlements = recorded.filter(event => event.type === 'assistant/message').length
      assert.equal(liveSettlements, recordedSettlements, `${scenario.name}: the live log must carry exactly the recorded number of Assistant settlements (consumed-script proxy)`)

      const owner = pinOwnerOf(scenario.manifest.header?.class ?? '', scenarios())
      assert.equal(stablePrompt(result.systemText).trimEnd(), fs.readFileSync(path.join(owner.dir, 'system-prompt.expected.md'), 'utf8').trimEnd(),
        `${scenario.name}: the assembled prompt drifted from the "${owner.name}" sidecar`)
      assert.equal(result.catalogText.trimEnd(), fs.readFileSync(path.join(owner.dir, 'skill-catalog.expected.md'), 'utf8').trimEnd(),
        `${scenario.name}: the skill catalog drifted from the "${owner.name}" sidecar`)
      assert.deepEqual(result.toolSchemas, (JSON.parse(fs.readFileSync(path.join(owner.dir, 'tool-schemas.expected.json'), 'utf8')) as { initial: unknown }).initial,
        `${scenario.name}: the tool schemas drifted from the "${owner.name}" sidecar`)
      assert.doesNotMatch(result.logText, /sk-[A-Za-z0-9]{20,}/, `${scenario.name}: the live log must carry no credential-shaped string`)

      if (!scenario.manifest.workspace?.final) {
        assert.deepEqual(await captureWorkspaceSnapshot(workspace), result.initialWorkspace, `${scenario.name}: a non-mutating scenario must leave the workspace untouched`)
        return
      }

      // A mutating scenario: the whole world is the oracle. Every path under the
      // harvested tree must be in `workspace.expected/` and byte-equal after typed
      // normalization; `runs/.gitignore` is asserted inline because a committed
      // `*` would make git ignore the rest of the expectation.
      assert.ok(result.toolCalls.some(call => call.name === 'bash'), `${scenario.name}: no bash tool call reached the live log`)
      const { harvested, expected } = await normalizedTrees(scenario.dir, workspace)
      assert.deepEqual(harvested, expected, `${scenario.name}: the landed workspace differs from workspace.expected/`)
      assert.equal(fs.readFileSync(path.join(workspace, 'runs/.gitignore'), 'utf8'), '*\n', `${scenario.name}: runs/.gitignore must be exactly "*\\n"`)
    })
  }

  test('the workspace comparison is byte-sensitive (negative control: one character in the expectation)', async () => {
    const scenario = scenarios().find(entry => entry.manifest.workspace?.final)
    assert.ok(scenario, 'no mutating scenario to probe')
    const root = tempDir('bsim-snap-neg-a-')
    const result = await bootAndReplay(path.join(root, 'home'), path.join(root, 'workspace'), { fixture: fixtureOf(scenario.dir), seed: seedOf(scenario.dir) })
    assert.equal(result.turnEndReason, 'completed')
    const { harvested, expected } = await normalizedTrees(scenario.dir, path.join(root, 'workspace'))
    assert.deepEqual(harvested, expected, 'the control starts green')
    const stateEntry = expected.find(entry => entry.path === 'runs/case-auth-test/state.json')
    assert.ok(stateEntry, 'the expectation must carry runs/case-auth-test/state.json')
    const tampered = expected.map(entry => entry === stateEntry
      ? { ...entry, content: (entry.content ?? '').replace('"phase": "intake"', '"phase": "intakX"') }
      : entry)
    assert.notDeepEqual(harvested, tampered, 'one changed character in the expectation must fail the whole-tree comparison')
  })

  test('a different recorded tool-call lands a different world (negative control: slug)', async () => {
    const scenario = scenarios().find(entry => entry.manifest.workspace?.final)
    assert.ok(scenario, 'no mutating scenario to probe')
    const fixture = fixtureOf(scenario.dir)
    const raw = fs.readFileSync(fixture, 'utf8')
    assert.ok(raw.includes('--slug auth-test'), 'the fixture must record the auth-test slug')
    const tamperedFixture = path.join(tempDir('bsim-snap-neg-b-'), 'session.v4.jsonl')
    fs.writeFileSync(tamperedFixture, raw.replaceAll('--slug auth-test', '--slug auth-other'))
    const root = tempDir('bsim-snap-neg-b-ws-')
    const result = await bootAndReplay(path.join(root, 'home'), path.join(root, 'workspace'), { fixture: tamperedFixture, seed: seedOf(scenario.dir) })
    assert.equal(result.turnEndReason, 'completed')
    assert.ok(fs.existsSync(path.join(root, 'workspace', 'runs/case-auth-other/state.json')), 'the tampered slug must land its own case directory')
    const { harvested, expected } = await normalizedTrees(scenario.dir, path.join(root, 'workspace'))
    assert.notDeepEqual(harvested, expected, 'a different recorded tool call must fail the comparison against the committed world')
  })
})

