import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { FRAGMENT, STORE, ensureHeadlessStore } from '../../../tools/dev/lib/headless-store.ts'
import { tempRoot, write } from '../../helpers/paths.ts'

function profile(root: string, patch: string | null = '[]\n'): string {
  write(root, 'profiles/headless/package.json', '{"name":"dsh-profile-headless"}\n')
  if (patch !== null) write(root, 'profiles/headless/cordis.patch.yml', patch)
  return root
}

test('an empty headless patch gets the store insert', () => {
  const root = profile(tempRoot())
  const first = ensureHeadlessStore(root)
  assert.equal(first.ok, true)
  assert.equal(first.changed, true)
  assert.equal(fs.readFileSync(path.join(root, 'profiles/headless/cordis.patch.yml'), 'utf8'), FRAGMENT)
})

test('the insert is idempotent', () => {
  const root = profile(tempRoot())
  ensureHeadlessStore(root)
  const second = ensureHeadlessStore(root)
  assert.equal(second.changed, false)
  const text = fs.readFileSync(path.join(root, 'profiles/headless/cordis.patch.yml'), 'utf8')
  assert.equal(text.split(STORE).length - 1, 1, 'the store must appear once')
})

test('an existing patch is preserved and the insert appended once', () => {
  const root = profile(tempRoot(), '# my patch\n- id: agent-default-model\n  config:\n    model: deepseek-flash\n')
  ensureHeadlessStore(root)
  const text = fs.readFileSync(path.join(root, 'profiles/headless/cordis.patch.yml'), 'utf8')
  assert.match(text, /agent-default-model/)
  assert.match(text, /dsh-credentials-local/)
  assert.equal(text.split(STORE).length - 1, 1)
})

test('a missing headless profile is a clear error, not a write', () => {
  const root = tempRoot()
  const result = ensureHeadlessStore(root)
  assert.equal(result.ok, false)
  assert.match(result.reason ?? '', /not installed/)
})

test('rejects dotdot and symlink escapes in BSIM_DSH_HOME', async () => {
  const { spawnSync } = await import('node:child_process')
  const { ROOT } = await import('../../helpers/paths.ts')
  const escaped = path.join(ROOT, 'runtime', '..', '..', 'escaped-home')
  const res = spawnSync('bash', [path.join(ROOT, 'tools/dev/headless.sh'), '--help'], {
    cwd: ROOT,
    env: { ...process.env, BSIM_DSH_HOME: escaped },
    encoding: 'utf8',
  })
  assert.equal(res.status, 2)
  assert.match(res.stderr, /refusing DSH_HOME/)

  // Dangling symlink inside runtime/ pointing outside runtime/ must also be rejected.
  const linkDir = path.join(ROOT, 'runtime', `bsim-dangling-link-${process.pid}`)
  const targetOutside = path.join(ROOT, '..', `nonexistent-outside-${process.pid}`)
  try {
    fs.mkdirSync(path.dirname(linkDir), { recursive: true })
    fs.symlinkSync(targetOutside, linkDir)
    const symRes = spawnSync('bash', [path.join(ROOT, 'tools/dev/headless.sh'), '--help'], {
      cwd: ROOT,
      env: { ...process.env, BSIM_DSH_HOME: path.join(linkDir, 'sub') },
      encoding: 'utf8',
    })
    assert.equal(symRes.status, 2)
    assert.match(symRes.stderr, /refusing DSH_HOME/)
  } finally {
    fs.rmSync(linkDir, { force: true })
  }
})
