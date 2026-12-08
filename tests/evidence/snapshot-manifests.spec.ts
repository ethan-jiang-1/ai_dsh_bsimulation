import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { at } from '../helpers/paths.ts'

/**
 * The recorded-session tree is an asset with rules (snapshots/AGENTS.md): one
 * directory per scenario, a `snapshot.yml` that DSH's own closed parser accepts,
 * a session fixture whose filename agrees with its header version, and exactly
 * one pin owner per header class carrying the request sidecars.
 *
 * This suite is the structural guard. The behavior — replaying the turn and
 * comparing the assembled request to the sidecars — is
 * `tests/evidence/recorded-turn-replay.e2e.ts`; keeping the two apart is what
 * lets this one run in milliseconds and fail with the rule that broke.
 */

const SESSION_DIR = at('snapshots/session')
interface SnapshotManifest {
  version?: number
  scenario?: string
  header?: { class?: string; pin?: boolean }
  workspace?: { final?: boolean }
}
interface FixtureFile { name: string }
const vendor = await import(at('vendor/dsh/packages/test-support/session-snapshot/lib/index.js')) as {
  parseSnapshotManifest: (yaml: string, name: string) => SnapshotManifest
  sessionFixtureFiles: (names: string[]) => FixtureFile[]
  assertSessionFixtureVersion: (name: string, raw: string) => number
  scrubSessionSnapshot: (raw: string) => string
  redactSessionSnapshotIds: (list: string[]) => string[]
}
const { parseSnapshotManifest, sessionFixtureFiles, assertSessionFixtureVersion, scrubSessionSnapshot, redactSessionSnapshotIds } = vendor

/** Every `session[.vN].jsonl` under every scenario, as `[scenario, file, raw]`. */
function committedFixtures(): Array<[string, string, string]> {
  const out: Array<[string, string, string]> = []
  for (const dir of scenarios()) {
    for (const file of sessionFixtureFiles(fs.readdirSync(dir))) {
      out.push([path.basename(dir), file.name, fs.readFileSync(path.join(dir, file.name), 'utf8')])
    }
  }
  return out
}

/**
 * The DSH fixed-point rule: a committed fixture is what `scrubSessionSnapshot`
 * and `redactSessionSnapshotIds` leave behind, so running them again changes
 * nothing. Those two idempotence checks are the whole rule — a reasoning
 * signature inside `replayState` is replay script, not an identity, and a tool
 * result may legitimately quote a path, so neither is pattern-matched here.
 * Returns the first violated rule or `null`.
 */
function fixedPointViolation(raw: string): string | null {
  if (scrubSessionSnapshot(raw) !== raw) return 'scrubSessionSnapshot is not idempotent (inline prompt/schema text or a seq/time envelope)'
  if (redactSessionSnapshotIds([raw])[0] !== raw) return 'redactSessionSnapshotIds is not idempotent (an untokenized identity)'
  return null
}

function scenarios() {
  return fs.readdirSync(SESSION_DIR, { withFileTypes: true })
    .filter(entry => entry.isDirectory())
    .map(entry => path.join(SESSION_DIR, entry.name))
    .filter(dir => fs.existsSync(path.join(dir, 'snapshot.yml')))
}

function readManifest(dir: string): SnapshotManifest {
  return parseSnapshotManifest(fs.readFileSync(path.join(dir, 'snapshot.yml'), 'utf8'), path.basename(dir))
}

test('every scenario has a manifest DSH accepts, and a session fixture it names', () => {
  const dirs = scenarios()
  assert.ok(dirs.length > 0, 'the recorded-session tree has at least one scenario')
  for (const dir of dirs) {
    const manifest = readManifest(dir)
    assert.equal(manifest.version, 1)
    assert.equal(manifest.scenario, path.basename(dir), 'the manifest repeats the directory name')
    const files = sessionFixtureFiles(fs.readdirSync(dir))
    assert.ok(files.length > 0, `${path.basename(dir)} has no session[.vN].jsonl`)
    for (const file of files) {
      const raw = fs.readFileSync(path.join(dir, file.name), 'utf8')
      assert.doesNotThrow(
        () => assertSessionFixtureVersion(file.name, raw),
        `${path.basename(dir)}/${file.name}: the filename version must equal the header version`,
      )
    }
  }
})

test('every committed fixture is a normalization fixed point', () => {
  // DSH's own guard is `redactSessionSnapshotIds(fixtures) toEqual(fixtures)`
  // (session-snapshot suite.ts). The prompt and tool schemas live once, in the
  // pin owner's sidecars; the fixture carries `{{system}}`/`{{tools}}` and typed
  // identity tokens, so a DSH tool-schema format change cannot break replay for
  // a reason unrelated to this pack.
  const fixtures = committedFixtures()
  assert.ok(fixtures.length > 0)
  for (const [scenario, file, raw] of fixtures) {
    const violation = fixedPointViolation(raw)
    assert.equal(violation, null, `${scenario}/${file}: ${violation}`)
  }
})

test('the fixed-point guard goes red on an inline prompt (negative control)', () => {
  const [[scenario, file, raw] = ['', '', '']] = committedFixtures()
  assert.ok(raw.includes('"{{system}}"'), `${scenario}/${file} carries the {{system}} token`)
  const polluted = raw.replace('"{{system}}"', JSON.stringify('You are an AI agent powered by DeepSeek Harness. 推演主编'))
  assert.match(fixedPointViolation(polluted) ?? '', /not idempotent/, 'an inline prompt must fail the guard')
  assert.equal(fixedPointViolation(raw), null, 'the committed fixture itself passes')
})

test('exactly one scenario pins each header class, and it commits the sidecars', () => {
  const pins = new Map()
  for (const dir of scenarios()) {
    const manifest = readManifest(dir)
    const headerClass = manifest.header?.class
    assert.ok(headerClass, `${path.basename(dir)} must declare a header class`)
    if (!manifest.header?.pin) continue
    assert.equal(pins.has(headerClass), false, `header class "${headerClass}" has two pin owners`)
    pins.set(headerClass, dir)
    for (const sidecar of ['system-prompt.expected.md', 'tool-schemas.expected.json', 'skill-catalog.expected.md']) {
      assert.ok(fs.existsSync(path.join(dir, sidecar)), `${path.basename(dir)} pins ${headerClass} but has no ${sidecar}`)
    }
  }
  assert.ok(pins.size > 0, 'at least one scenario owns a header class pin')
})

test('a scenario that mutates the workspace declares the independent oracle', () => {
  // `workspace.final: true` is the only way to compare a final tree; without it
  // the replay asserts the workspace is unchanged. A scenario that claims the
  // first must commit the tree, or the comparison has nothing to read.
  for (const dir of scenarios()) {
    const manifest = readManifest(dir)
    if (!manifest.workspace?.final) continue
    assert.ok(
      fs.existsSync(path.join(dir, 'workspace.expected')),
      `${path.basename(dir)} sets workspace.final but has no workspace.expected/`,
    )
  }
})

test('the manifest parser refuses an unknown key', () => {
  assert.throws(
    () => parseSnapshotManifest(`${fs.readFileSync(path.join(scenarios()[0] ?? '', 'snapshot.yml'), 'utf8')}\nnotAField: 1\n`, 'probe'),
    /unknown field/i,
    'the schema is closed: an unknown key must fail the parse',
  )
})

test('the pinned sidecars are not empty shells', () => {
  const prompt = fs.readFileSync(at('snapshots/session/lead-short/system-prompt.expected.md'), 'utf8').trim()
  assert.ok(prompt.length > 1000, `the pinned prompt is ${prompt.length} bytes; a stub is not a pin`)
  assert.match(prompt, /推演主编/, 'the pinned prompt must carry the Lead persona')
  const catalog = fs.readFileSync(at('snapshots/session/lead-short/skill-catalog.expected.md'), 'utf8')
  assert.match(catalog, /<available_skills>/, 'the catalog sidecar must carry the real skill block')
  assert.match(catalog, /- `basis`:/, 'the catalog sidecar must list the pack skills')
  const schemas = JSON.parse(fs.readFileSync(at('snapshots/session/lead-short/tool-schemas.expected.json'), 'utf8')) as {
    initial: Array<{ name?: unknown; parameters?: unknown }>
  }
  assert.ok(Array.isArray(schemas.initial) && schemas.initial.length >= 20, 'the pinned tool face must be the real one')
  for (const schema of schemas.initial) {
    assert.equal(typeof schema.name, 'string')
    assert.ok(schema.parameters, `tool ${schema.name} carries no parameter schema`)
  }
})

test('the replay composition disables the title LLM before it can race the cursor', () => {
  // `session-title-llm` fires a title request outside the turn loop. With a
  // recorded script it can claim the session's replay cursor and shift every
  // later chunk, so DSH disables it in every replay composition. The guard reads
  // the replay driver's own patch rows instead of a prose claim; the driver is
  // the shared helper every snapshot suite boots through.
  const driver = fs.readFileSync(at('tests/helpers/snapshot-replay.ts'), 'utf8')
  assert.match(driver, /- id: session-title-llm[\s\S]{0,80}disabled: true/, 'the replay patch must disable session-title-llm')
})

test('the sidecar write mode stays a local, explicit action', () => {
  // Refresh writes committed expectations. If a CI environment ever exported the
  // variable, the replay would silently rewrite the pin instead of comparing it,
  // so the mode must be (a) exact-match, (b) absent from every workflow, and
  // (c) confined to the two sidecar files.
  const driver = fs.readFileSync(at('tests/evidence/recorded-turn-replay.e2e.ts'), 'utf8')
  assert.match(driver, /process\.env\.BSIM_SNAPSHOT_REFRESH === '1'/, 'the write mode must be an exact env match, not truthiness')
  const workflows = fs.existsSync(at('.github/workflows'))
    ? fs.readdirSync(at('.github/workflows')).map(name => fs.readFileSync(at(`.github/workflows/${name}`), 'utf8')).join('\n')
    : ''
  assert.equal(workflows.includes('BSIM_SNAPSHOT_REFRESH'), false, 'no workflow may set the refresh mode')
  // The replay patch under the temp home is a different write; only the refresh
  // branch may name a committed sidecar.
  const sidecarWrites = [...driver.matchAll(/fs\.writeFileSync\(\s*(\w*[Ss]idecar)/g)].map(match => match[1])
  assert.deepEqual(sidecarWrites.sort(), ['catalogSidecar', 'promptSidecar', 'schemaSidecar'], 'refresh writes only the three sidecars')
})

test('the catalog sidecar names exactly the message shape DSH ships', () => {
  // Skills travel in one `<available_skills>` message. The replay takes the
  // first match; if a second channel ever carried the tag, the pin would silently
  // follow one of them.
  const catalog = fs.readFileSync(at('snapshots/session/lead-short/skill-catalog.expected.md'), 'utf8')
  assert.equal((catalog.match(/<available_skills>/g) ?? []).length, 1, 'one catalog block per message')
  assert.match(catalog, /^<system-reminder>/, 'the catalog is wrapped in the system-reminder user message')
})
