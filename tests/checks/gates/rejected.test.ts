import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import {
  MAX_DOMAIN_BYTES,
  REJECTED_DOMAINS,
  WARN_DOMAIN_BYTES,
  checkRejected,
  loadRejectedCorpus,
  mentionsChangeId,
  parseRejectedVolume,
} from '../../../checks/gates/rejected.ts'
import { ROOT, tempRoot, write } from '../../helpers/paths.mjs'

const CONSTITUTION = `# Rejected routes — constitution

## Four-quadrant authority

- \`openspec/specs/\`: what the product does
- \`openspec/rejected/\`: what we refuse to build and why
- \`openspec/triggers.md\`: deferred scope and reopen signals
- \`openspec/policies/\`: cross-cutting invariants

## Admission

Every entry passes the trap test, anti-duplication test, and concrete failure test.

## Reopen

Supersede explicitly in \`design.md\` and move to \`## Superseded\`.
`

interface EntryOptions {
  title?: string
  seam?: string
  rejected?: string
  why?: string
  instead?: string
  reopen?: string
  origin?: string
}

function entry(num: number, {
  title = `Refuse route ${num}`,
  seam = 'governance',
  rejected = `Doing route ${num}`,
  why = `Breaks invariant ${num}`,
  instead = 'Use canonical owner',
  reopen = 'never: invariant',
  origin = '2026-11-30-openspec-specs-controlled-rebaseline',
}: EntryOptions = {}): string {
  const pad = String(num).padStart(3, '0')
  return [
    `### <a id="r-${pad}"></a>R-${pad} — ${title}`,
    `- **Seam**: \`${seam}\``,
    `- **Rejected**: ${rejected}`,
    `- **Why**: ${why}`,
    `- **Instead**: ${instead}`,
    `- **Reopen when**: ${reopen}`,
    `- **Origin**: \`${origin}\``,
  ].join('\n')
}

function volume(domain: string, activeBlocks: readonly string[] = [], supersededRows: readonly string[] = []): string {
  const activeBody = activeBlocks.length > 0 ? activeBlocks.join('\n\n') : '- none'
  const supersededBody = supersededRows.length > 0
    ? ['| ID | Rejected route | Superseded by |', '|---|---|---|', ...supersededRows].join('\n')
    : '- none'
  return [
    `# Rejected: ${domain}`,
    '',
    '## Scope',
    '',
    `Rejected routes owned by the \`${domain}\` domain.`,
    '',
    '## Active',
    '',
    activeBody,
    '',
    '## Superseded',
    '',
    supersededBody,
    '',
  ].join('\n')
}

type RejectedDomain = (typeof REJECTED_DOMAINS)[number]
type TreeOverrides = { readme?: string } & Partial<Record<RejectedDomain, string | null>>

function validTree(overrides: TreeOverrides = {}): string {
  const root = tempRoot()
  for (const domain of ['platform', 'agent', 'run', 'artifacts', 'cockpit']) {
    write(root, `openspec/specs/${domain}/sample/spec.md`, `# ${domain}/sample\n\n## Purpose\n\nOwns ${domain} behavior.\n`)
  }
  write(root, 'openspec/rejected/README.md', overrides.readme ?? CONSTITUTION)
  let next = 1
  for (const domain of REJECTED_DOMAINS) {
    const hasOverride = Object.hasOwn(overrides, domain)
    const content = hasOverride ? overrides[domain] : volume(domain, [entry(next)])
    if (!hasOverride) next += 1
    if (content !== null && content !== undefined) write(root, `openspec/rejected/${domain}.md`, content)
  }
  return root
}

test('live repository openspec/rejected passes checkRejected with zero errors and warnings', () => {
  const result = checkRejected(ROOT)
  assert.equal(result.ok, true, result.errors.join('\n'))
  assert.deepEqual(result.warnings ?? [], [])
})

test('minimal valid rejected tree passes and parses every active R-NNN', () => {
  const root = validTree()
  const result = checkRejected(root)
  assert.equal(result.ok, true, result.errors.join('\n'))
  const corpus = loadRejectedCorpus(root)
  assert.equal(corpus.active.length, 6)
  assert.equal(corpus.byId.get('R-001')?.domain, 'platform')
})

test('resurrecting retired docs/reference/decisions.md or decision-homes.md fails closed', () => {
  for (const rel of ['docs/reference/decisions.md', 'docs/reference/decision-homes.md']) {
    const root = validTree()
    write(root, rel, '# resurrected\n')
    const result = checkRejected(root)
    assert.equal(result.ok, false, `${rel} should fail checkRejected`)
    assert.match(result.errors.join('; '), /retired.*must not reappear/i)
  }
})

test('missing domain file or unexpected extra file fails domain parity', () => {
  const missing = validTree({ cockpit: null })
  assert.match(checkRejected(missing).errors.join('; '), /missing.*cockpit\.md/i)

  const extra = validTree()
  write(extra, 'openspec/rejected/misc.md', volume('misc', [entry(7)]))
  assert.match(checkRejected(extra).errors.join('; '), /misc\.md.*unexpected/i)
})

test('duplicate, gapped, or out-of-order R-NNN IDs fail', () => {
  const dup = validTree({
    platform: volume('platform', [entry(1)]),
    agent: volume('agent', [entry(1)]),
    run: volume('run', [entry(2)]),
    artifacts: volume('artifacts', [entry(3)]),
    cockpit: volume('cockpit', [entry(4)]),
    repo: volume('repo', [entry(5)]),
  })
  assert.match(checkRejected(dup).errors.join('; '), /duplicate.*R-001/i)

  const gap = validTree({
    platform: volume('platform', [entry(1)]),
    agent: volume('agent', [entry(3)]),
    run: volume('run', [entry(4)]),
    artifacts: volume('artifacts', [entry(5)]),
    cockpit: volume('cockpit', [entry(6)]),
    repo: volume('repo', [entry(7)]),
  })
  assert.match(checkRejected(gap).errors.join('; '), /not contiguous.*R-002/i)

  const unordered = validTree({
    platform: volume('platform', [entry(2), entry(1)]),
    agent: volume('agent', [entry(3)]),
    run: volume('run', [entry(4)]),
    artifacts: volume('artifacts', [entry(5)]),
    cockpit: volume('cockpit', [entry(6)]),
    repo: volume('repo', [entry(7)]),
  })
  assert.match(checkRejected(unordered).errors.join('; '), /ascending/i)
})

test('missing required field, placeholder value, unknown seam, or _backlog origin fails', () => {
  const missingWhy = validTree({
    platform: volume('platform', [entry(1).replace(/\n- \*\*Why\*\*:[^\n]+/, '')]),
    agent: volume('agent', [entry(2)]),
    run: volume('run', [entry(3)]),
    artifacts: volume('artifacts', [entry(4)]),
    cockpit: volume('cockpit', [entry(5)]),
    repo: volume('repo', [entry(6)]),
  })
  assert.match(checkRejected(missingWhy).errors.join('; '), /R-001.*missing.*Why/i)

  const placeholder = validTree({
    platform: volume('platform', [entry(1, { why: 'TBD' })]),
    agent: volume('agent', [entry(2)]),
    run: volume('run', [entry(3)]),
    artifacts: volume('artifacts', [entry(4)]),
    cockpit: volume('cockpit', [entry(5)]),
    repo: volume('repo', [entry(6)]),
  })
  assert.match(checkRejected(placeholder).errors.join('; '), /R-001.*placeholder/i)

  const badSeam = validTree({
    platform: volume('platform', [entry(1, { seam: 'mystery-seam' })]),
    agent: volume('agent', [entry(2)]),
    run: volume('run', [entry(3)]),
    artifacts: volume('artifacts', [entry(4)]),
    cockpit: volume('cockpit', [entry(5)]),
    repo: volume('repo', [entry(6)]),
  })
  assert.match(checkRejected(badSeam).errors.join('; '), /unknown seam.*mystery-seam/i)

  const backlogOrigin = validTree({
    platform: volume('platform', [entry(1, { origin: '_backlog/issues/foo.md' })]),
    agent: volume('agent', [entry(2)]),
    run: volume('run', [entry(3)]),
    artifacts: volume('artifacts', [entry(4)]),
    cockpit: volume('cockpit', [entry(5)]),
    repo: volume('repo', [entry(6)]),
  })
  assert.match(checkRejected(backlogOrigin).errors.join('; '), /must not cite _backlog/i)
})

test('domain volume exceeding MAX_DOMAIN_BYTES fails hard cap', () => {
  const huge = validTree({
    platform: volume('platform', [entry(1, { why: 'x'.repeat(MAX_DOMAIN_BYTES + 100) })]),
    agent: volume('agent', [entry(2)]),
    run: volume('run', [entry(3)]),
    artifacts: volume('artifacts', [entry(4)]),
    cockpit: volume('cockpit', [entry(5)]),
    repo: volume('repo', [entry(6)]),
  })
  assert.match(checkRejected(huge).errors.join('; '), /exceeds.*cap/i)
})

test('superseded tombstone rows parse cleanly and reject malformed rows or full headings', () => {
  const validSup = validTree({
    platform: volume('platform', [entry(1)], ['| <a id="r-007"></a>R-007 | Old route | superseded by 2026-12-04-x: new host slot |']),
    agent: volume('agent', [entry(2)]),
    run: volume('run', [entry(3)]),
    artifacts: volume('artifacts', [entry(4)]),
    cockpit: volume('cockpit', [entry(5)]),
    repo: volume('repo', [entry(6)]),
  })
  const ok = checkRejected(validSup)
  assert.equal(ok.ok, true, ok.errors.join('\n'))
  const parsed = parseRejectedVolume(fs.readFileSync(path.join(validSup, 'openspec/rejected/platform.md'), 'utf8'), 'platform')
  assert.equal(parsed.superseded.length, 1)
  assert.equal(parsed.superseded[0]?.id, 'R-007')

  const badSupHeading = validTree({
    platform: `${volume('platform', [entry(1)])}\n### <a id="r-007"></a>R-007 — Prose under superseded\n`,
    agent: volume('agent', [entry(2)]),
    run: volume('run', [entry(3)]),
    artifacts: volume('artifacts', [entry(4)]),
    cockpit: volume('cockpit', [entry(5)]),
    repo: volume('repo', [entry(6)]),
  })
  assert.match(checkRejected(badSupHeading).errors.join('; '), /Superseded.*heading|tombstone/i)
})

test('constitution missing or missing required sections fails', () => {
  const noReadme = validTree()
  fs.rmSync(path.join(noReadme, 'openspec/rejected/README.md'))
  assert.match(checkRejected(noReadme).errors.join('; '), /missing.*openspec\/rejected\/README\.md/i)

  const thinReadme = validTree({ readme: '# Rejected\n\nJust a stub.\n' })
  assert.match(checkRejected(thinReadme).errors.join('; '), /constitution missing/i)
})

test('missing openspec/rejected directory or unexpected subdirectory fails closed', () => {
  const empty = tempRoot()
  assert.match(checkRejected(empty).errors.join('; '), /missing openspec\/rejected\//i)

  const nested = validTree()
  write(nested, 'openspec/rejected/nested/extra.md', '# nested\n')
  assert.match(checkRejected(nested).errors.join('; '), /unexpected subdirectory/i)
})

test('malformed active heading or mismatched anchor fails', () => {
  const badHeading = validTree({
    platform: volume('platform', [entry(1).replace('<a id="r-001"></a>R-001', '<a id="r-001"></a>R-009')]),
    agent: volume('agent', [entry(2)]),
    run: volume('run', [entry(3)]),
    artifacts: volume('artifacts', [entry(4)]),
    cockpit: volume('cockpit', [entry(5)]),
    repo: volume('repo', [entry(6)]),
  })
  assert.match(checkRejected(badHeading).errors.join('; '), /malformed active heading/i)
})

test('wrong section order or duplicate required heading fails', () => {
  const reordered = validTree({
    platform: `# Rejected: platform\n\n## Active\n\n${entry(1)}\n\n## Scope\n\nScope.\n\n## Superseded\n\n- none\n`,
    agent: volume('agent', [entry(2)]),
    run: volume('run', [entry(3)]),
    artifacts: volume('artifacts', [entry(4)]),
    cockpit: volume('cockpit', [entry(5)]),
    repo: volume('repo', [entry(6)]),
  })
  assert.match(checkRejected(reordered).errors.join('; '), /order Scope -> Active -> Superseded/i)
})

test('empty active corpus fails vacuity check', () => {
  const emptyActive = validTree({
    platform: volume('platform', []),
    agent: volume('agent', []),
    run: volume('run', []),
    artifacts: volume('artifacts', []),
    cockpit: volume('cockpit', []),
    repo: volume('repo', []),
  })
  assert.match(checkRejected(emptyActive).errors.join('; '), /no active R-NNN entries/i)
})

test('domain volume above WARN_DOMAIN_BYTES emits warning while staying ok below cap', () => {
  const nearCap = validTree({
    platform: volume('platform', [entry(1, { why: 'w'.repeat(WARN_DOMAIN_BYTES + 200) })]),
    agent: volume('agent', [entry(2)]),
    run: volume('run', [entry(3)]),
    artifacts: volume('artifacts', [entry(4)]),
    cockpit: volume('cockpit', [entry(5)]),
    repo: volume('repo', [entry(6)]),
  })
  const res = checkRejected(nearCap)
  assert.equal(res.ok, true, res.errors.join('\n'))
  assert.match(res.warnings.join('; '), /nearing.*domain cap/i)
})

test('parseRejectedVolume extracts legacy D-ids and ignores fenced headings and fields', () => {
  const text = volume('platform', [
    `${entry(1, { origin: '`2026-11-11-worker-topology` (Legacy: D4, D100)' })}\n\n\`\`\`md\n## Active\n### Fake heading\n- **Why**: TBD\n- **Origin**: _backlog/issues/fake.md\n\`\`\``,
  ])
  const parsed = parseRejectedVolume(text, 'platform')
  assert.equal(parsed.rawErrors.length, 0, parsed.rawErrors.join('; '))
  assert.equal(parsed.active.length, 1)
  assert.deepEqual(parsed.active[0]?.legacyIds, ['D4', 'D100'])
  assert.equal(parsed.active[0]?.why, 'Breaks invariant 1')
  assert.doesNotMatch(parsed.active[0]?.origin ?? '', /_backlog|Fake heading|```/)
})

test('malformed superseded table rows fail closed', () => {
  const badAnchor = validTree({
    platform: volume('platform', [entry(1)], ['| R-007 | Old route | superseded by x |']),
    agent: volume('agent', [entry(2)]),
    run: volume('run', [entry(3)]),
    artifacts: volume('artifacts', [entry(4)]),
    cockpit: volume('cockpit', [entry(5)]),
    repo: volume('repo', [entry(6)]),
  })
  assert.match(checkRejected(badAnchor).errors.join('; '), /Superseded first cell/i)

  const placeholderSup = validTree({
    platform: volume('platform', [entry(1)], ['| <a id="r-007"></a>R-007 | Old route | TBD |']),
    agent: volume('agent', [entry(2)]),
    run: volume('run', [entry(3)]),
    artifacts: volume('artifacts', [entry(4)]),
    cockpit: volume('cockpit', [entry(5)]),
    repo: volume('repo', [entry(6)]),
  })
  assert.match(checkRejected(placeholderSup).errors.join('; '), /placeholder Superseded by/i)
})

test('non-canonical zero-padded R-0001 and numeric ID duplicates fail closed', () => {
  const padded = entry(1).replace('r-001', 'r-0001').replace('R-001', 'R-0001')
  const root = validTree({
    platform: volume('platform', [entry(1)]),
    agent: volume('agent', [padded]),
    run: volume('run', [entry(2)]),
    artifacts: volume('artifacts', [entry(3)]),
    cockpit: volume('cockpit', [entry(4)]),
    repo: volume('repo', [entry(5)]),
  })
  const res = checkRejected(root)
  assert.equal(res.ok, false)
  assert.match(res.errors.join('; '), /non-canonical id R-0001/i)
  assert.match(res.errors.join('; '), /duplicate R-001.*conflicts with R-0001/i)
})

test('mentionsChangeId enforces whole-token boundaries without matching prefixes or doc paths', () => {
  assert.equal(mentionsChangeId('`2026-11-01-workspace-session-identity`', '2026-11-01-workspace-session'), false)
  assert.equal(mentionsChangeId('`2026-11-01-workspace-session-identity`', '2026-11-01-workspace-session-identity'), true)
  assert.equal(mentionsChangeId('`docs/distribution/pack-conformance.md`', '2026-10-26-pack-conformance'), false)
  assert.equal(mentionsChangeId('`2026-10-26-pack-conformance`', '2026-10-26-pack-conformance'), true)
  assert.equal(mentionsChangeId('`2026-12-04-my-change`', 'my-change'), true)
  assert.equal(mentionsChangeId('`2026-12-04-my-change-extra`', 'my-change'), false)
  assert.equal(mentionsChangeId('`2026-11-01-foo`', '2026-10-22-foo'), false)
  assert.equal(mentionsChangeId('`cockpit/ui/spec.md`', '2026-10-22-cockpit'), false)
  assert.equal(mentionsChangeId('`2026-12-04-my-change.MD`', 'my-change'), false)
  assert.equal(mentionsChangeId('openspec/changes/archive/2026-10-22-cockpit/proposal.md', '2026-10-22-cockpit'), true)
  assert.equal(mentionsChangeId('superseded by 2026-12-04-my-change.', 'my-change'), true)
  assert.equal(mentionsChangeId('Origin: 2026-12-04-my-change.', '2026-12-04-my-change'), true)
})

test('placeholder detection rejects CJK, ellipsis, angle-bracket, and backticked placeholders', () => {
  for (const bad of ['...', '<route>', '待定', '未定', '待补', '`TBD`', '`<origin>`']) {
    const root = validTree({
      platform: volume('platform', [entry(1, { why: bad })]),
      agent: volume('agent', [entry(2)]),
      run: volume('run', [entry(3)]),
      artifacts: volume('artifacts', [entry(4)]),
      cockpit: volume('cockpit', [entry(5)]),
      repo: volume('repo', [entry(6)]),
    })
    const res = checkRejected(root)
    assert.equal(res.ok, false, `expected placeholder ${bad} to fail`)
    assert.match(res.errors.join('; '), /placeholder/i)
  }
})
