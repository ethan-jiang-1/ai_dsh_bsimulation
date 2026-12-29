import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { COMMANDS } from '../../packages/bizsim-pack/scripts/bsim/cli.mjs'
import { appendDecision } from '../../packages/bizsim-pack/src/lib/ledger.ts'
import { sha256 } from '../../packages/bizsim-pack/src/lib/state.ts'
import { writeTar } from '../../packages/bizsim-pack/src/lib/case-tar.ts'
import { importCase, MANIFEST_NAME } from '../../packages/bizsim-pack/src/lib/case-export.ts'
import { CORRUPT_JSON, createAdversarialWorld } from '../helpers/adversarial.ts'
import { bsim, runCliInProcess } from '../helpers/run.ts'

test('auto-enumerated CLI COMMANDS reject hostile targets without touching outside or ambient canaries', async () => {
  const world = createAdversarialWorld()
  const snap = world.snapshot()

  const emptyHome = path.join(world.root, 'empty-home')
  fs.mkdirSync(emptyHome, { recursive: true })
  const freshWs = path.join(world.root, 'fresh-ws')
  fs.mkdirSync(freshWs, { recursive: true })
  const corruptRun = path.join(world.root, 'corrupt-ws', 'runs', 'case-corrupt')
  fs.mkdirSync(corruptRun, { recursive: true })
  fs.writeFileSync(path.join(corruptRun, 'state.json'), '{"run_id":', 'utf8')

  const validTar = path.join(world.root, 'export-seed.tar')
  assert.equal(bsim(['export', world.runDir, '--out', validTar]).status, 0)

  const env = {
    DSH_HOME: world.ambientHome,
    BSIM_HOME: world.ambientHome,
    BSIM_WORKSPACE: world.ambientWs,
  }

  /** Explicit hostile test vector per registered CLI command. Adding a command requires classifying it here. */
  const HOSTILE_VECTORS = {
    init: [['init', '--workspace', path.join(world.ambientHome, 'sessions')]],
    ingest: [
      ['ingest', world.ambientHome, '--workspace', freshWs],
      ['ingest', world.outsideDir, '--workspace', world.runsSymlinkWs],
    ],
    setup: [['setup', '--workspace', path.join(world.ambientHome, 'sessions'), '--home', emptyHome]],
    doctor: [['doctor', '--home', emptyHome, '--no-port']],
    clean: [['clean', '--yes']],
    uninstall: [['uninstall']],
    status: [['status', corruptRun]],
    diff: [['diff', corruptRun]],
    digest: [['digest', '--workspace', world.runsFileWs]],
    list: [['list', '--workspace', world.runsSymlinkWs]],
    index: [['index', '--workspace', world.runsSymlinkWs]],
    calc: [['calc', corruptRun]],
    check: [['check', corruptRun, '--gate', 'all']],
    brief: [['brief', corruptRun, '--read']],
    pack: [['pack', world.runDir, '--out', path.join(world.linkParent, 'pack.md')]],
    panel: [['panel', 'brief', corruptRun, '--write'], ['panel', 'tally', corruptRun, '--write']],
    scaffold: [['scaffold', 'assessment', corruptRun, '--write'], ['scaffold', 'final', corruptRun, '--write']],
    advance: [['advance', corruptRun, '--to', 'framed']],
    decide: [['decide', corruptRun, '--type', 'frame_run', '--option', 'confirm']],
    block: [['block', corruptRun, '--reason', 'hostile']],
    rerun: [['rerun', corruptRun]],
    research: [['research', 'plan', corruptRun, '--file', path.join(world.outsideDir, 'missing.json')]],
    session: [['session', corruptRun, '--id', 'sess-1']],
    feedback: [['feedback', corruptRun, '--to', 'basis', '--note', 'hostile']],
    journal: [['journal', corruptRun, '--text', 'hostile']],
    trace: [['trace', corruptRun]],
    basis: [['basis', corruptRun, '--write']],
    publish: [['publish', corruptRun, '--summary', 'hostile']],
    'accept-pack': [['accept-pack', corruptRun]],
    method: [
      ['method', 'set', corruptRun, '--method', 'funnel-cohort'],
      ['method', 'set', world.runDir, '--method', 'nonexistent-method'],
    ],
    methods: [['methods', '--describe', 'nonexistent-method']],
    'migrate-case': [['migrate-case', world.linkCase, path.join(freshWs, 'runs', 'case-migrated')]],
    export: [['export', world.runDir, '--out', path.join(world.linkParent, 'out.tar')]],
    import: [['import', validTar, path.join(world.linkParent, 'runs', 'case-imported')]],
    archive: [['archive', '--yes'], ['archive', world.linkCase, '--yes']],
    restore: [['restore'], ['restore', world.linkCase]],
    purge: [['purge', '--id', 'case-run', '--yes']],
    adopt: [['adopt', world.runDir, '--workspace', world.linkParent]],
    start: [['start', '--workspace', world.runsSymlinkWs, '--home', emptyHome, '--dry-run']],
  }

  assert.deepEqual(
    Object.keys(HOSTILE_VECTORS).sort(),
    Object.keys(COMMANDS as Record<string, unknown>).sort(),
    'every registered CLI command in COMMANDS must have an adversarial vector',
  )

  for (const [name, invocations] of Object.entries(HOSTILE_VECTORS)) {
    for (const argv of invocations) {
      const res = await runCliInProcess(argv, env)
      assert.notEqual(res.status, 0, `${name} (${argv.join(' ')}) must fail closed on hostile input`)
      world.assertIntact(snap, `CLI ${name} (${argv.join(' ')})`)
    }
  }
  assert.equal(fs.existsSync(path.join(freshWs, 'runs')), false, 'refused migrate-case must not create target runs/')
})

test('sibling command families enforce symmetric refusal matrices and leave canaries intact', async () => {
  const world = createAdversarialWorld()
  const snap = world.snapshot()

  const validTar = path.join(world.root, 'sibling-seed.tar')
  assert.equal((await runCliInProcess(['export', world.runDir, '--out', validTar])).status, 0)

  // 1. archive vs restore vs purge on symlinked/non-dir/.archive symlink
  const archRes = await runCliInProcess(['archive', world.linkCase, '--yes'])
  const restRes = await runCliInProcess(['restore', world.linkCase])
  const purgeRes = await runCliInProcess(['purge', world.linkCase, '--id', 'case-run', '--yes'])
  assert.notEqual(archRes.status, 0)
  assert.notEqual(restRes.status, 0)
  assert.notEqual(purgeRes.status, 0)
  assert.match(archRes.stderr, /symlink/i)

  const archLinkWs = path.join(world.root, 'arch-link-ws')
  fs.mkdirSync(path.join(archLinkWs, 'runs'), { recursive: true })
  const linkArchive = path.join(archLinkWs, 'runs', '.archive')
  fs.symlinkSync(world.outsideDir, linkArchive, 'dir')
  assert.notEqual((await runCliInProcess(['restore', path.join(linkArchive, 'case-run')])).status, 0)
  assert.notEqual((await runCliInProcess(['purge', path.join(linkArchive, 'case-run'), '--id', 'case-run', '--yes'])).status, 0)

  // 2. adopt vs migrate-case vs import on symlinked workspace/parent and protected home/pack
  const protectedTarget = path.join(world.ambientHome, 'bizsim', 'case-illegal')
  const freshWs = path.join(world.root, 'sibling-fresh-ws')
  fs.mkdirSync(freshWs, { recursive: true })
  for (const [label, argv] of [
    ['adopt symlink parent', ['adopt', world.runDir, '--workspace', world.linkParent]],
    ['adopt symlink source', ['adopt', world.linkCase, '--workspace', freshWs]],
    ['migrate-case symlink parent', ['migrate-case', world.runDir, path.join(world.linkParent, 'runs', 'case-m')]],
    ['migrate-case symlink source', ['migrate-case', world.linkCase, path.join(freshWs, 'runs', 'case-m')]],
    ['import symlink parent', ['import', validTar, path.join(world.linkParent, 'runs', 'case-i')]],
    ['migrate-case protected root', ['migrate-case', world.runDir, protectedTarget]],
    ['import protected root', ['import', validTar, protectedTarget]],
  ] as [string, string[]][]) {
    const r = await runCliInProcess(argv, { DSH_HOME: world.ambientHome, BSIM_HOME: world.ambientHome })
    assert.notEqual(r.status, 0, `${label} must refuse`)
  }
  assert.equal(fs.existsSync(path.join(freshWs, 'runs')), false)

  // 3. export vs pack --out on in-case target, symlinked leaf, and symlinked parent
  for (const [label, argv] of [
    ['export inside case', ['export', world.runDir, '--out', path.join(world.runDir, 'leak.tar')]],
    ['pack inside case', ['pack', world.runDir, '--out', path.join(world.runDir, 'leak.md')]],
    ['export symlink leaf', ['export', world.runDir, '--out', world.danglingLeaf]],
    ['pack symlink leaf', ['pack', world.runDir, '--out', world.danglingLeaf]],
    ['export symlink parent', ['export', world.runDir, '--out', path.join(world.linkParent, 'out.tar')]],
    ['pack symlink parent', ['pack', world.runDir, '--out', path.join(world.linkParent, 'out.md')]],
  ] as [string, string[]][]) {
    const r = await runCliInProcess(argv)
    assert.notEqual(r.status, 0, `${label} must refuse`)
  }

  // 4. clean vs uninstall refuse ambient env fallback symmetrically (direct subprocess smoke)
  const env = {
    DSH_HOME: world.ambientHome,
    BSIM_HOME: world.ambientHome,
    BSIM_WORKSPACE: world.ambientWs,
  }
  assert.equal(bsim(['clean', '--yes'], env).status, 2)
  assert.equal((await runCliInProcess(['uninstall'], env)).status, 2)

  world.assertIntact(snap, 'sibling differential matrix')
})

test('corrupted state.json variants fail closed across state-reading commands', async () => {
  const world = createAdversarialWorld()
  const snap = world.snapshot()

  for (const [kind, body] of CORRUPT_JSON) {
    const ws = path.join(world.root, `corrupt-${kind}`, 'runs', 'case-bad')
    fs.mkdirSync(ws, { recursive: true })
    fs.writeFileSync(path.join(ws, 'state.json'), body ?? '', 'utf8')

    for (const argv of [
      ['status', ws],
      ['check', ws, '--gate', 'all'],
      ['pack', ws],
      ['export', ws, '--out', path.join(world.outsideDir, 'never.tar')],
      ['archive', ws, '--yes'],
    ]) {
      const r = await runCliInProcess(argv)
      assert.notEqual(r.status, 0, `${kind} state.json must make ${argv[0]} fail closed`)
    }
  }

  world.assertIntact(snap, 'corrupted state.json matrix')
})

test('calc, research, and import fail with explicit object-JSON errors on null JSON instead of TypeError', async () => {
  const world = createAdversarialWorld()
  const snap = world.snapshot()

  // 1. bsim calc with null scenarios/model.json
  const calcRun = path.join(world.root, 'null-calc-ws', 'runs', 'case-calc')
  fs.cpSync(world.runDir, calcRun, { recursive: true })
  fs.mkdirSync(path.join(calcRun, 'scenarios'), { recursive: true })
  fs.writeFileSync(path.join(calcRun, 'scenarios/model.json'), 'null\n', 'utf8')
  fs.mkdirSync(path.join(calcRun, 'basis'), { recursive: true })
  fs.writeFileSync(path.join(calcRun, 'basis/basis.json'), JSON.stringify({ items: [] }), 'utf8')
  const calcRes = await runCliInProcess(['calc', calcRun])
  assert.equal(calcRes.status, 2)
  assert.match(calcRes.stderr, /must be a JSON object/)
  assert.doesNotMatch(calcRes.stderr, /Cannot read properties of null/)

  // 2. bsim research record with null research/results.json
  const resRun = path.join(world.root, 'null-res-ws', 'runs', 'case-res')
  fs.cpSync(world.runDir, resRun, { recursive: true })
  fs.mkdirSync(path.join(resRun, 'research'), { recursive: true })
  // The approval is a recorded human decision; the plan file only mirrors it.
  const verifiedId = appendDecision(resRun, { type: 'research_approve', option: 'approve', owner: 'operator', note: 'plan=P-1' })
  fs.writeFileSync(path.join(resRun, 'research/plan.json'), JSON.stringify({
    schema: 1,
    plan_id: 'P-1',
    status: 'approved',
    approved_by: verifiedId,
    urls: [{ url: 'https://example.com', purpose: 'verify' }],
  }), 'utf8')
  fs.mkdirSync(path.join(resRun, 'basis'), { recursive: true })
  fs.writeFileSync(path.join(resRun, 'basis/sources.json'), JSON.stringify({ schema: 1, sources: [] }), 'utf8')
  fs.writeFileSync(path.join(resRun, 'research/results.json'), 'null\n', 'utf8')
  const recRes = await runCliInProcess([
    'research', 'record', resRun,
    '--url', 'https://example.com',
    '--sha256', 'a'.repeat(64),
    '--retrieved-at', '2026-11-23T00:00:00Z',
    '--license', 'CC0',
    '--freshness', 'current',
    '--quality', 'high',
  ])
  assert.equal(recRes.status, 2)
  assert.match(recRes.stderr, /must be a JSON object/)
  assert.doesNotMatch(recRes.stderr, /Cannot read properties of null/)

  // 3. importCase with null state.json inside tar archive
  const tarPath = path.join(world.root, 'null-state.tar')
  const stateBuf = Buffer.from('null\n', 'utf8')
  const runRecBuf = Buffer.from('# RUN RECORD\n', 'utf8')
  const manifest = {
    schema: 1,
    kind: 'bizsim-case',
    case: { run_id: 'case-null' },
    files: [
      { path: 'state.json', bytes: stateBuf.length, sha256: sha256(stateBuf) },
      { path: 'RUN_RECORD.md', bytes: runRecBuf.length, sha256: sha256(runRecBuf) },
    ],
  }
  writeTar(tarPath, [
    { path: MANIFEST_NAME, data: Buffer.from(JSON.stringify(manifest), 'utf8') },
    { path: 'state.json', data: stateBuf },
    { path: 'RUN_RECORD.md', data: runRecBuf },
  ])
  assert.throws(
    () => importCase(tarPath, path.join(world.root, 'import-null-ws', 'runs', 'case-imported')),
    /must be a JSON object/,
  )

  world.assertIntact(snap, 'calc/research/import null JSON')
})

test('bsim digest refuses corrupt state.json and non-object sources.json', async () => {
  const world = createAdversarialWorld()
  const snap = world.snapshot()

  const corruptStateRun = path.join(world.root, 'digest-bad-state', 'runs', 'case-digest-state')
  fs.cpSync(world.runDir, corruptStateRun, { recursive: true })
  fs.mkdirSync(path.join(corruptStateRun, 'basis'), { recursive: true })
  fs.writeFileSync(path.join(corruptStateRun, 'basis/BASIS.md'), '# Basis\n', 'utf8')
  fs.writeFileSync(path.join(corruptStateRun, 'basis/basis.json'), JSON.stringify({ items: [] }), 'utf8')
  fs.writeFileSync(path.join(corruptStateRun, 'state.json'), '{bad json', 'utf8')
  const stateFail = await runCliInProcess(['digest', corruptStateRun])
  assert.notEqual(stateFail.status, 0)

  const nullSourcesRun = path.join(world.root, 'digest-null-sources', 'runs', 'case-digest-sources')
  fs.cpSync(world.runDir, nullSourcesRun, { recursive: true })
  fs.mkdirSync(path.join(nullSourcesRun, 'basis'), { recursive: true })
  fs.writeFileSync(path.join(nullSourcesRun, 'basis/BASIS.md'), '# Basis\n', 'utf8')
  fs.writeFileSync(path.join(nullSourcesRun, 'basis/basis.json'), JSON.stringify({ items: [] }), 'utf8')
  fs.writeFileSync(path.join(nullSourcesRun, 'basis/sources.json'), 'null\n', 'utf8')
  const sourcesFail = await runCliInProcess(['digest', nullSourcesRun])
  assert.notEqual(sourcesFail.status, 0)
  assert.match(sourcesFail.stderr, /must be a JSON object/)

  world.assertIntact(snap, 'digest corrupt state and null sources')
})
