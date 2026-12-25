/**
 * Journey fixtures are built by a pack and record its identity in state.json.
 * After a pack change (source edit, version bump) an old fixture makes every
 * journey fail for the wrong reason — the UI shows "pack mismatch", not the
 * behaviour under test. Refuse to run those journeys instead of reporting fake
 * reds; rebuild the fixtures from a current run set.
 */
import fs from 'node:fs'
import path from 'node:path'
import { compareAgentPack, packIdentity, type PackIdentity } from '../../packages/bizsim-pack/src/lib/pack-id.ts'

type RecordedPack = Parameters<typeof compareAgentPack>[0]
type AcceptedPack = Parameters<typeof compareAgentPack>[2]

interface FixtureState {
  agent_pack?: RecordedPack
  pack_accept?: AcceptedPack
}

export interface StaleFixtureRun {
  readonly dir: string
  readonly recordedVersion: string | null
  readonly recordedDigest: string | null
}

/** Run directories under `<workspace>/runs` whose recorded pack identity is not the current one. */
export function staleFixtureRuns(workspace: string, current: PackIdentity = packIdentity()): StaleFixtureRun[] {
  const runs = path.join(workspace, 'runs')
  let names: string[]
  try {
    names = fs.readdirSync(runs)
  } catch {
    return []
  }
  const out: StaleFixtureRun[] = []
  for (const name of names.sort()) {
    if (name.startsWith('.') || name.startsWith('_')) continue
    const file = path.join(runs, name, 'state.json')
    let text: string
    try {
      text = fs.readFileSync(file, 'utf8')
    } catch {
      continue
    }
    let state: FixtureState
    try {
      state = JSON.parse(text) as FixtureState
    } catch {
      continue
    }
    const recorded = state.agent_pack ?? null
    const result = compareAgentPack(recorded, current, state.pack_accept ?? null)
    if (result.status !== 'mismatch') continue
    out.push({
      dir: name,
      recordedVersion: typeof recorded?.version === 'string' ? recorded.version : null,
      recordedDigest: typeof recorded?.digest === 'string' ? recorded.digest : null,
    })
  }
  return out
}

/** One-line refusal when any fixture run belongs to another pack; null when fresh. */
export function fixtureFreshnessError(workspace: string, current: PackIdentity = packIdentity()): string | null {
  const stale = staleFixtureRuns(workspace, current)
  if (stale.length === 0) return null
  const first = stale[0]
  return `journey: ${stale.length} fixture run(s) were recorded under another agent pack (${first?.dir}: ${first?.recordedVersion ?? '?'} → ${current.version}); `
    + 'rebuild the fixtures before judging the UI: tsx probes/e2e/journey.ts --fixtures-from <a current runs-dir> --fixtures'
}
