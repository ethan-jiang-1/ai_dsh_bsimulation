import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'vitest'
import { readSessionText } from '../../../packages/bizsim-pack/src/lib/session-log.ts'
import { KNOWN_SESSION_EVENT_TYPES } from '../../../vendor/dsh/packages/core/session/lib/index.js'
import { restoreReleasedV4Artifact } from '../../../vendor/dsh/packages/session/session-format-v3-to-v4/lib/index.js'
import { ROOT } from '../../helpers/paths.mjs'

const LOG_PATH = path.join(ROOT, 'tests/fixtures/page/session.v4.jsonl.zstd')
const CACHE_PATH = path.join(ROOT, 'tests/fixtures/page/session-cache.json')

interface SessionFixtureHeader {
  type: string
  version: number
  id: string
  cwd: string
  agentPreset: string
  createdAt: string
}

interface SessionFixtureEvent {
  type: string
  data?: { agentPreset?: string }
}

interface ProjectionCacheFixture {
  version?: number
  record?: {
    identity?: {
      formatVersion?: number
      createdAt?: string
      cwd?: string
      isSeeded?: boolean
    }
    rows?: {
      agentPreset?: { val?: string }
      workingDirectory?: { val?: string }
      sessionListMetadata?: { val?: { blank?: boolean } }
    }
  }
}

function countZstdFrames(buf: Buffer): number {
  let count = 0
  for (let i = 0; i <= buf.length - 4; i += 1) {
    if (buf[i] === 0x28 && buf[i + 1] === 0xb5 && buf[i + 2] === 0x2f && buf[i + 3] === 0xfd) {
      count += 1
    }
  }
  return count
}

test('tests/fixtures/page/session.v4.jsonl.zstd passes DSH 0.2.2 restoreReleasedV4Artifact without delivery or preset drift', () => {
  const compressed = fs.readFileSync(LOG_PATH)
  assert.ok(countZstdFrames(compressed) >= 2, 'fixture log must remain multi-frame zstd (header frame + body frame)')

  const text = readSessionText(LOG_PATH)
  const lines = text.trimEnd().split('\n').filter(Boolean)
  assert.ok(lines.length >= 6, `expected non-trivial session log lines, got ${lines.length}`)

  const rawLine0 = lines[0]
  assert.ok(rawLine0)
  const rawHeader = JSON.parse(rawLine0) as SessionFixtureHeader
  assert.equal(rawHeader.type, 'session')
  const { type: _type, ...header } = rawHeader
  const events = lines.slice(1).map(line => JSON.parse(line) as SessionFixtureEvent)
  const artifact = { header, inheritedEventCount: 0, events }

  restoreReleasedV4Artifact(artifact, KNOWN_SESSION_EVENT_TYPES)

  assert.equal(header.version, 4)
  assert.equal(header.id, 'session-p3a')
  assert.equal(header.cwd, '/fixture/case-fixture')
  assert.equal(header.agentPreset, 'lead')

  const presetSwitches = events.filter(ev => ev.type === 'agent-preset/selected' && ev.data?.agentPreset !== 'lead')
  assert.deepEqual(presetSwitches, [], 'fixture must remain on lead agentPreset rather than switching to standard')

  assert.doesNotMatch(text, /\bsession-[0-9a-f]{8}-[0-9a-f-]{10,}\b/i, 'fixture must not leak raw UUID session ids')
  assert.doesNotMatch(text, /\bsk-[A-Za-z0-9_-]{8,}\b/, 'fixture must not contain API keys')
  assert.doesNotMatch(text, /\/Users\/|\/home\//, 'fixture must not leak local machine home paths')
})

test('tests/fixtures/page/session-cache.json matches DSH 0.2.2 projection cache v7 schema and header lifecycle', () => {
  const text = readSessionText(LOG_PATH)
  const lines = text.trimEnd().split('\n').filter(Boolean)
  const rawLine0 = lines[0]
  assert.ok(rawLine0)
  const header = JSON.parse(rawLine0) as { createdAt: string }
  const cache = JSON.parse(fs.readFileSync(CACHE_PATH, 'utf8')) as ProjectionCacheFixture

  assert.equal(cache.version, 7)
  assert.equal(cache.record?.identity?.formatVersion, 4)
  assert.equal(cache.record?.identity?.createdAt, header.createdAt)
  assert.equal(cache.record?.identity?.cwd, '/fixture/case-fixture')
  assert.equal(cache.record?.identity?.isSeeded, false)
  assert.equal(cache.record?.rows?.agentPreset?.val, 'lead')
  assert.equal(cache.record?.rows?.workingDirectory?.val, '/fixture/case-fixture')
  assert.equal(cache.record?.rows?.sessionListMetadata?.val?.blank, false)
})
