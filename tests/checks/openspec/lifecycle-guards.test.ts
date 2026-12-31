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

interface LifecycleAction {
  id: string
  mode: string
  title: string
  description?: string
  instructions: string
}

interface LifecycleInstructions {
  lifecycle?: { before?: LifecycleAction[]; handling?: string }
  lifecycleError?: unknown
}

function probeRoot(): string {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-openspec-lifecycle-'))
  fs.mkdirSync(path.join(tmp, 'openspec/changes/probe'), { recursive: true })
  fs.copyFileSync(path.join(root, 'openspec/config.yaml'), path.join(tmp, 'openspec/config.yaml'))
  fs.cpSync(path.join(root, 'openspec/schemas'), path.join(tmp, 'openspec/schemas'), { recursive: true })
  fs.writeFileSync(path.join(tmp, 'openspec/changes/probe/.openspec.yaml'), 'schema: bizsim\n')
  fs.writeFileSync(path.join(tmp, 'openspec/changes/probe/proposal.md'), '# Proposal: probe\n\n## Why\n\nprobe\n')
  return tmp
}

async function json(args: readonly string[], cwd = root): Promise<unknown> {
  const { stdout } = await run(cli, [...args, '--json'], { cwd, encoding: 'utf8' })
  return JSON.parse(stdout)
}

test('the declared OpenSpec devDependency and the resolved CLI both pin 2.5.0', async () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')) as {
    devDependencies?: Record<string, string>
  }
  assert.equal(pkg.devDependencies?.['@fission-ai/openspec'], '2.5.0')
  const { stdout } = await run(cli, ['--version'], { cwd: root, encoding: 'utf8' })
  assert.equal(stdout.trim(), '2.5.0')
})

test('lifecycle actions expose both wrapper-routing hooks in auto mode', async () => {
  const out = await json(['lifecycle', 'actions']) as {
    hooks: Array<{ hook: string; actions: LifecycleAction[] }>
  }
  const byHook = new Map(out.hooks.map(entry => [entry.hook, entry.actions]))
  for (const [hook, id, needle] of [
    ['change.create.before', 'route-create-via-wrapper', 'pnpm openspec:new'],
    ['change.archive.before', 'route-archive-via-wrapper', 'pnpm openspec:archive'],
  ] as const) {
    const action = byHook.get(hook)?.find(entry => entry.id === id)
    assert.ok(action, `${hook} must expose ${id}`)
    assert.equal(action.mode, 'auto')
    assert.match(action.instructions, new RegExp(needle.replaceAll(' ', '\\s+')))
  }
})

test('instructions create and archive deliver the wrapper guards without lifecycleError', async () => {
  const tmp = probeRoot()
  try {
    const create = await json(['instructions', 'create'], tmp) as LifecycleInstructions
    assert.equal(create.lifecycleError ?? null, null)
    assert.ok(create.lifecycle?.before?.some(action => action.id === 'route-create-via-wrapper' && action.mode === 'auto'))
    const archive = await json(['instructions', 'archive', '--change', 'probe'], tmp) as LifecycleInstructions
    assert.equal(archive.lifecycleError ?? null, null)
    assert.ok(archive.lifecycle?.before?.some(action => action.id === 'route-archive-via-wrapper' && action.mode === 'auto'))
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})
