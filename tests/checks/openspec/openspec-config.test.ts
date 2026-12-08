import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { repoRoot } from '../../../checks/gates/lib.ts'

const run = promisify(execFile)
const root = repoRoot()
const cli = path.join(root, 'node_modules/.bin/openspec')

interface ArtifactInstructions {
  context?: string
  rules?: string[]
  dependencies?: Array<{ id: string }>
  operationGuidance?: string[]
  stderr: string
}

/**
 * Render one artifact's instructions against a throwaway root that carries this
 * repo's config. `openspec instructions` only runs for an existing change, so
 * the probe builds the smallest change that resolves.
 *
 * The whole config is parsed on every load: a malformed rule list, an unknown
 * artifact key, or an oversized context warns on any artifact, not only its own.
 */
async function instructions(artifact: string): Promise<ArtifactInstructions> {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-openspec-config-'))
  try {
    const changeDir = path.join(tmp, 'openspec/changes/probe')
    fs.mkdirSync(changeDir, { recursive: true })
    fs.copyFileSync(path.join(root, 'openspec/config.yaml'), path.join(tmp, 'openspec/config.yaml'))
    fs.cpSync(path.join(root, 'openspec/schemas'), path.join(tmp, 'openspec/schemas'), { recursive: true })
    fs.writeFileSync(path.join(changeDir, '.openspec.yaml'), 'schema: bizsim\n')
    fs.writeFileSync(path.join(changeDir, 'proposal.md'), '# Proposal: probe\n\n## Why\n\nprobe\n')
    const { stdout, stderr } = await run(cli, ['instructions', artifact, '--change', 'probe', '--json'], {
      cwd: tmp,
      encoding: 'utf8',
    }).catch((error: unknown) => {
      const rec = error !== null && typeof error === 'object' ? error : {}
      const errOut = 'stderr' in rec && typeof rec.stderr === 'string' ? rec.stderr : ''
      const stdOut = 'stdout' in rec && typeof rec.stdout === 'string' ? rec.stdout : ''
      const msg = error instanceof Error ? error.message : String(error)
      throw new Error(`${artifact}: ${errOut || stdOut || msg}`)
    })
    const parsed = JSON.parse(stdout) as Omit<ArtifactInstructions, 'stderr'>
    return { ...parsed, stderr: stderr ?? '' }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
}

test('every artifact instruction carries the project context', async () => {
  const artifacts = ['proposal', 'specs', 'design', 'tasks']
  const rendered = await Promise.all(artifacts.map(instructions))
  for (const [index, out] of rendered.entries()) {
    const artifact = artifacts[index]
    assert.ok(out.context, `${artifact}: context is missing (a malformed context is dropped with only a warning)`)
    assert.match(out.context, /every OpenSpec artifact is written in English/)
    assert.match(out.context, /pnpm openspec:new/)
    assert.ok(Buffer.byteLength(out.context, 'utf8') < 8192, `${artifact}: context grew past the 8KB budget`)
  }
})

test('rules route to their own artifact and no key is dropped', async () => {
  const [proposal, specs, design, tasks] = await Promise.all(['proposal', 'specs', 'design', 'tasks'].map(instructions))
  assert.ok(proposal && specs && design && tasks)
  assert.ok(proposal.rules?.some(rule => /source_issue/.test(rule)), 'proposal rule is missing')
  assert.ok(specs.rules?.some(rule => /MODIFIED/.test(rule)), 'specs rule is missing')
  assert.ok(design.rules?.some(rule => /none:/.test(rule)), 'design rule is missing')
  assert.ok(design.dependencies?.some(dep => dep.id === 'specs'), 'design must depend on specs in bizsim DAG')
  assert.ok(tasks.rules?.some(rule => /Delivery Record/.test(rule)), 'tasks rule is missing')
  for (const out of [proposal, specs, design, tasks]) {
    assert.doesNotMatch(out.stderr, /Unknown artifact ID/)
    assert.doesNotMatch(out.stderr, /must be an array of strings/)
    assert.doesNotMatch(out.stderr, /Context too large/)
  }
})

test('operation guidance reaches apply and archive', async () => {
  const [apply, archive] = await Promise.all(['apply', 'archive'].map(instructions))
  assert.ok(apply && archive)
  assert.ok(apply.operationGuidance?.some(line => /behavior check/.test(line)), 'apply guidance is missing')
  assert.ok(archive.operationGuidance?.some(line => /triggers\.md/.test(line)), 'archive guidance is missing')
})
